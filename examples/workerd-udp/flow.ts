import type { DatagramServerTransport, DatagramServerTransportAddress } from '@currentspace/http3/wasm';

interface FlowServer {
  listen(port: number, host: string): Promise<DatagramServerTransportAddress>;
  close(): Promise<void>;
}

// SocketInfo uses ip:port or [ipv6]:port. Normalize IPv6 spelling before
// comparing quiche's SocketAddr output with the original peer.
function endpoint(value: string | undefined) {
  if (!value || !/^(?:[\d.]+|\[[\da-f:.]+\]):\d+$/i.test(value)) {
    throw new Error('UDP ingress requires IP and port metadata');
  }
  const url = new URL('udp://' + value);
  const v6 = url.hostname.startsWith('[');
  return {
    address: v6 ? url.hostname.slice(1, -1) : url.hostname,
    family: v6 ? 'IPv6' : 'IPv4',
    port: Number(url.port),
    peer: url.host,
  };
}

// A single connect() invocation owns this transport, the WASM instance,
// its timers and the socket locks. Only the precompiled module is shared.
export async function runUdpFlow(socket: Socket, create: (transport: DatagramServerTransport) => FlowServer) {
  if (socket.protocol !== 'udp') throw new Error('Expected UDP ingress');
  const info = await socket.opened;
  const local = endpoint(info.localAddress);
  const remote = endpoint(info.remoteAddress);
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  let receive: Parameters<DatagramServerTransport['onMessage']>[0] | undefined;
  let server: FlowServer | undefined;
  let ended = false;
  let failure: Error | undefined;
  const pending = new Set<Promise<void>>();

  function fail(cause: unknown) {
    if (failure) return;
    failure = cause instanceof Error ? cause : new Error(String(cause));
    // Wake the read loop even if a retransmission timer triggered the write.
    void reader.cancel().catch(() => {});
  }

  const transport: DatagramServerTransport = {
    localAddress: () => local,
    onMessage(cb) { receive = cb; },
    send(packet, dest) {
      if (ended || failure) return;
      if (dest !== remote.peer && endpoint(dest).peer !== remote.peer) {
        return fail(new Error('Refusing to send outside the inbound UDP flow'));
      }
      // The WASM pump is synchronous. Bound outstanding writes even while a
      // timer is firing, and let QUIC recover dropped packets under pressure.
      if (pending.size >= 64) return;
      const write = writer.write(packet).catch(fail).finally(() => pending.delete(write));
      pending.add(write);
    },
    async close() { await Promise.all(pending); },
  };

  try {
    while (!failure) {
      const { done, value } = await reader.read();
      if (done) break;
      // Empty datagrams are not EOF. A new QUIC flow starts with a long
      // header in a datagram of at least 1200 bytes (RFC 9000 section 14).
      if (!value.length || value.length > 65535) continue;
      if (!server) {
        if (value.length < 1200 || !(value[0] & 0x80)) continue;
        server = create(transport);
        await server.listen(local.port, local.address);
      }
      if (!receive) throw new Error('Server did not register a UDP receiver');
      receive(value, remote.peer);
      await Promise.all(pending);
    }
  } finally {
    ended = true;
    try {
      await server?.close();
    } finally {
      reader.releaseLock();
      writer.releaseLock();
    }
  }
  if (failure) throw failure;
}
