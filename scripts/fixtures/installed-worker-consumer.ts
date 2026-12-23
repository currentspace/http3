import {
  WasmMemoryError, ERR_HTTP3_WASM_MEMORY_LIMIT, createUnavailableDatagramTransport,
  loadHttp3WasmCore, WasmH3ClientEventLoop, WasmQuicClientEventLoop,
  WasmH3ServerEventLoop, WasmQuicServerEventLoop,
  type WasmH3ServerEventLoopOptions, type WasmQuicServerEventLoopOptions,
  type CommonWasmServerOptions, type DatagramServerTransport, type DatagramServerTransportAddress,
  type WasmH3ClientEventLoopOptions, type WasmQuicClientEventLoopOptions,
  type CommonWasmClientOptions, type DatagramTransport, type WasmEvent, type ShimOptions,
} from '@currentspace/http3/wasm';

const transport: DatagramTransport = createUnavailableDatagramTransport();
void transport; void loadHttp3WasmCore; void WasmH3ClientEventLoop; void WasmQuicClientEventLoop;
void WasmH3ServerEventLoop; void WasmQuicServerEventLoop;
export function requestedBytes(error: unknown): number | undefined {
  if (error instanceof WasmMemoryError) {
    const code: typeof ERR_HTTP3_WASM_MEMORY_LIMIT = error.code;
    void code;
    return error.requestedBytes;
  }
  return undefined;
}
// @ts-expect-error The Worker entry must not expose Node's UDP adapter.
import { connectNodeUdp } from '@currentspace/http3/wasm';
void connectNodeUdp;
// @ts-expect-error A Worker receives flows from its host.
import { bindNodeUdpServer } from '@currentspace/http3/wasm';
void bindNodeUdpServer;
export type WorkerTypes = [WasmH3ClientEventLoopOptions, WasmQuicClientEventLoopOptions,
  WasmH3ServerEventLoopOptions, WasmQuicServerEventLoopOptions,
  CommonWasmServerOptions, DatagramServerTransport, DatagramServerTransportAddress,
  CommonWasmClientOptions, WasmEvent, ShimOptions];
