/**
 * A Node listener can serve many peers. A Workers UDP flow has one peer
 * and must only send to that destination. Both hosts deliver a complete
 * datagram and its sender to the same WASM server event loops.
 */

export interface DatagramServerTransportAddress {
  address: string;
  family: string;
  port: number;
}

export interface DatagramServerTransport {
  /**
   * Send one datagram to `dest` — a `"ip:port"`/`"[v6]:port"` string in the
   * exact format `hs_next_send_dest`/`qs_next_send_dest` return (Rust's
   * `SocketAddr::to_string()`), matching `lib/wasm/wasm-options.ts`'s
   * `parseSocketAddress` parser.
   */
  send(datagram: Uint8Array, dest: string): void;
  /**
   * Register the (single) receive callback for inbound datagrams from any
   * peer. `peerAddr` is that datagram's sender address, in the same
   * `"ip:port"`/`"[v6]:port"` format `hs_recv`/`qs_recv` expect.
   */
  onMessage(cb: (datagram: Uint8Array, peerAddr: string) => void): void;
  /** The transport's local bound address. */
  localAddress(): DatagramServerTransportAddress;
  /** Release the underlying socket/resource. Idempotent. */
  close(): Promise<void>;
}
