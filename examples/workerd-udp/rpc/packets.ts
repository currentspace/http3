import type { DatagramServerTransportAddress } from '@currentspace/http3/wasm';

export type Protocol = 'h3' | 'quic';
export const alpn = ['rpc-echo-v1'];
export const encode = (value: string) => new TextEncoder().encode(value);

// Quiche needs a stable path for the duration of the connection. These
// documentation addresses are labels only. Neither Worker binds a socket.
export const clientAddr = { address: '192.0.2.1', family: 'IPv4', port: 50000 };
export const serverAddr = { address: '192.0.2.2', family: 'IPv4', port: 443 };
export const endpoint = (addr: DatagramServerTransportAddress) => addr.address + ':' + addr.port;

// Event numbers match the shared WASM ABI.
export const event = { stream: 2, headers: 3, data: 4, finished: 5, reset: 6, closed: 7, error: 10, ready: 11 };

export class Packets {
  #pending: Uint8Array[] = [];
  get size() { return this.#pending.length; }
  send(packet: Uint8Array) {
    if (this.#pending.length >= 64) throw new Error('RPC send queue full');
    this.#pending.push(packet);
  }
  drain() {
    return this.#pending.splice(0);
  }
}

export function checkBatch(packets: Uint8Array[]) {
  if (!Array.isArray(packets) || packets.length > 64 || packets.some(packet =>
    !(packet instanceof Uint8Array) || !packet.length || packet.length > 1200)) {
    throw new Error('Invalid QUIC packet batch');
  }
}
