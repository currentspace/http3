import { RpcTarget, WorkerEntrypoint } from 'cloudflare:workers';
import { loadHttp3WasmCore, WasmH3ServerEventLoop, WasmQuicServerEventLoop } from '@currentspace/http3/wasm';
import type { DatagramServerTransport } from '@currentspace/http3/wasm';
import wasm from '@currentspace/http3/wasm/http3_client.wasm';
import { alpn, checkBatch, clientAddr, encode, endpoint, event, Packets, serverAddr, type Protocol } from './packets.js';

interface Env { TLS_CERT: string; TLS_KEY: string }

// One capability per connection. No cross-request state or peer lookup.
class Session extends RpcTarget {
  #server: WasmH3ServerEventLoop | WasmQuicServerEventLoop;
  #out = new Packets();
  #receive!: Parameters<DatagramServerTransport['onMessage']>[0];
  #closed = false;
  #failure?: Error;

  constructor(protocol: Protocol, env: Env) {
    super();
    const transport: DatagramServerTransport = {
      localAddress: () => serverAddr,
      onMessage: cb => { this.#receive = cb; },
      send: (packet, dest) => {
        if (dest !== endpoint(clientAddr)) throw new Error('Unexpected QUIC peer');
        if (!this.#closed) this.#out.send(packet);
      },
      close: async () => {},
    };
    const options = {
      core: loadHttp3WasmCore({ module: wasm }),
      transportFactory: async () => transport,
      cert: encode(env.TLS_CERT), key: encode(env.TLS_KEY),
      maxConnections: 1, maxUdpPayloadSize: 1200, maxIdleTimeoutMs: 3000,
      disableActiveMigration: true,
    };
    if (protocol === 'h3') {
      const h3 = new WasmH3ServerEventLoop(options, events => {
        for (const e of events) {
          if (e.eventType !== event.headers) continue;
          const path = e.headers?.find(h => h.name === ':path')?.value;
          if (!path) continue;
          try {
            h3.sendResponse(e.connHandle, e.streamId, [{ name: ':status', value: '200' }], encode(path), true);
          } catch (err) { this.#failure = new Error(String(err)); }
        }
      });
      this.#server = h3;
    } else {
      const quic = new WasmQuicServerEventLoop({ ...options, alpn }, events => {
        for (const e of events) {
          if ((e.eventType !== event.stream && e.eventType !== event.data) || !e.data?.length) continue;
          try {
            const sent = quic.streamSend(e.connHandle, e.streamId, e.data, !!e.fin);
            if (sent !== e.data.length) throw new Error('Partial QUIC echo');
          } catch (err) { this.#failure = new Error(String(err)); }
        }
      });
      this.#server = quic;
    }
  }

  static async open(protocol: Protocol, env: Env) {
    const session = new Session(protocol, env);
    await session.#server.listen(serverAddr.port, serverAddr.address);
    return session;
  }

  async exchange(packets: Uint8Array[]) {
    if (this.#closed) throw new Error('Session closed');
    checkBatch(packets);
    for (const packet of packets) this.#receive(packet, endpoint(clientAddr));
    // The WASM event loops dispatch application callbacks in microtasks.
    await Promise.resolve();
    if (this.#failure) throw this.#failure;
    return this.#out.drain();
  }

  async close() {
    if (this.#closed) return;
    this.#closed = true;
    await this.#server.close();
  }
}

export default class Peer extends WorkerEntrypoint<Env> {
  // Cloudflare's upload validator requires a registered event handler.
  // The peer has no public route. Only the RPC method serves sessions.
  async fetch() {
    return new Response(null, { status: 404 });
  }

  openSession(protocol: Protocol) {
    if (protocol !== 'quic' && protocol !== 'h3') throw new Error('Invalid protocol');
    return Session.open(protocol, this.env);
  }
}
