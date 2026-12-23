import { loadHttp3WasmCore, WasmH3ServerEventLoop } from '@currentspace/http3/wasm';
import wasmModule from '@currentspace/http3/wasm/http3_client.wasm';
import { runUdpFlow } from './flow.js';

interface Env {
  TLS_CERT: string;
  TLS_KEY: string;
}

const encoder = new TextEncoder();
const body = encoder.encode('HTTP/3 over Workers UDP ingress\n');
const EVENT_HEADERS = 3;

export default {
  async connect(socket, env) {
    if (!env.TLS_CERT || !env.TLS_KEY) throw new Error('TLS_CERT and TLS_KEY PEM bindings are required');
    await runUdpFlow(socket, transport => {
      const server = new WasmH3ServerEventLoop({
        core: loadHttp3WasmCore({ module: wasmModule }),
        transportFactory: async () => transport,
        cert: encoder.encode(env.TLS_CERT),
        key: encoder.encode(env.TLS_KEY),
        // Multiple QUIC connection IDs can share a peer's UDP socket.
        maxConnections: 8,
        disableActiveMigration: true,
        maxIdleTimeoutMs: 5000,
        maxUdpPayloadSize: 1200,
        initialMaxStreamsBidi: 16,
        initialMaxData: 256 * 1024,
        initialMaxStreamDataBidiLocal: 16 * 1024,
      }, events => {
        for (const { eventType, connHandle, streamId, headers } of events) {
          if (eventType !== EVENT_HEADERS) continue;
          const method = headers?.find(h => h.name === ':method')?.value;
          if (!method) continue; // Trailers
          const path = headers?.find(h => h.name === ':path')?.value;
          if (method !== 'GET' || path !== '/') {
            server.sendResponseHeaders(connHandle, streamId, [{ name: ':status', value: '404' }], true);
            continue;
          }
          server.sendResponse(connHandle, streamId, [
            { name: ':status', value: '200' },
            { name: 'content-type', value: 'text/plain' },
            { name: 'cache-control', value: 'no-store' },
          ], body, true);
        }
      });
      return server;
    });
  },
} satisfies ExportedHandler<Env>;
