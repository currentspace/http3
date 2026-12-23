/**
 * Worker entry point for the shared WASM core. A connect() handler can
 * supply a DatagramServerTransport for one inbound UDP flow. The Node
 * filesystem loader and node:dgram adapters stay in index.ts.
 *
 * The client loops require an independent outbound transport. The
 * in-memory client example can generate an Initial without opening a socket.
 */

export { WasmMemoryError, ERR_HTTP3_WASM_MEMORY_LIMIT } from './memory-error.js';
export { loadHttp3WasmCore } from './core-loader.js';
export type { Http3WasmCore, Http3WasmExports, WasmCoreSource } from './core-loader.js';

export { makePreview1Imports } from './wasi-shim.js';
export type { ShimOptions } from './wasi-shim.js';

export type { WasmEvent } from './events.js';

export type { CommonWasmClientOptions, CommonWasmServerOptions } from './wasm-options.js';

export { WasmH3ClientEventLoop } from './h3-client-event-loop.js';
export type { WasmH3ClientEventLoopOptions } from './h3-client-event-loop.js';

export { WasmQuicClientEventLoop } from './quic-client-event-loop.js';
export type { WasmQuicClientEventLoopOptions } from './quic-client-event-loop.js';

export { WasmH3ServerEventLoop } from './h3-server-event-loop.js';
export type { WasmH3ServerEventLoopOptions } from './h3-server-event-loop.js';

export { WasmQuicServerEventLoop } from './quic-server-event-loop.js';
export type { WasmQuicServerEventLoopOptions } from './quic-server-event-loop.js';

export type { DatagramServerTransport, DatagramServerTransportAddress } from './datagram-server-transport.js';

export type { DatagramTransport, DatagramTransportAddress } from './datagram-transport.js';
import type { DatagramTransport } from './datagram-transport.js';

function workerdUdpUnavailableError(): Error {
  return new Error(
    'workerd outbound UDP client sockets do not exist yet ' +
    '(see cloudflare/workerd#4463: https://github.com/cloudflare/workerd/discussions/4463). ' +
    'createUnavailableDatagramTransport() is a loud-failure placeholder, never a working ' +
    "transport — supply a real DatagramTransport once workerd ships one. Do not trust " +
    "node:dgram's mere presence under nodejs_compat as a sign that UDP works: it is an " +
    'import-compatible stub that silently drops sends.',
  );
}

/**
 * A {@link DatagramTransport} that throws a descriptive error from every
 * method. **Not a working transport** — see the module doc comment for
 * when this is (and is not) an appropriate thing to pass around. Every
 * method throws (or rejects) synchronously/immediately on first use, so a
 * caller who wires this in by mistake gets an unmissable failure at the
 * first `send`/`onMessage`/`localAddress`/`close` call rather than a
 * silently-inert connection.
 */
export function createUnavailableDatagramTransport(): DatagramTransport {
  return {
    send(): void {
      throw workerdUdpUnavailableError();
    },
    onMessage(): void {
      throw workerdUdpUnavailableError();
    },
    localAddress(): never {
      throw workerdUdpUnavailableError();
    },
    async close(): Promise<void> {
      // The `await` is a no-op (nothing here is genuinely asynchronous) —
      // present only so this satisfies both `promise-function-async` (must
      // be `async`) and `require-await` (an `async` function must contain
      // an `await`). Functionally identical to an immediately-rejected
      // promise.
      await Promise.resolve();
      throw workerdUdpUnavailableError();
    },
  };
}
