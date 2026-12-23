# QUIC and HTTP/3 between two local Workers

This prototype runs both ends of a QUIC connection in WASM. The client
Worker calls a second Worker through the `PEER` RPC service binding. The
binding carries batches of QUIC packets in both directions. Neither Worker
opens a UDP socket, and the test needs no Spectrum app or Cloudflare login.

## Run locally

Use the [WASM build prerequisites](../../../docs/WASM_RUNTIME.md) and set
`WASI_SDK_PATH` to the SDK 34 installation. From the repository root, run
the following commands. The first four prepare a fresh checkout.

```sh
pnpm install --frozen-lockfile
pnpm run build:dist
pnpm run build:test
pnpm run build:wasm
pnpm exec tsc -p examples/workerd-udp/rpc
node --test --test-timeout=40000 examples/workerd-udp/rpc/smoke.test.mjs
```

The test starts local Wrangler sessions and generates temporary certificates.
It supplies the server certificate and private key only to the peer. With an
unrelated CA the client must reject the handshake. With the correct CA it
runs two checks concurrently and verifies an independently generated random
value on each connection.

| Client path | Request carried over RPC | Expected result |
| --- | --- | --- |
| `/h3` | HTTP/3 GET with a random path | Status 200 and that path in the response body |
| `/quic` | Bidirectional QUIC stream with ALPN `rpc-echo-v1` | Matching stream payload |

## How it works

1. The client calls `PEER.openSession(protocol)`. The peer returns an
   [RPC target](https://developers.cloudflare.com/workers/runtime-apis/rpc/lifecycle/)
   with its own WASM instance, TLS state, timers and packet queue.
2. The client starts the QUIC handshake. Both transports use documentation
   IP addresses as stable identifiers for quiche. The addresses never
   reach a network socket.
3. Each `exchange()` call transfers an array of whole datagrams to the
   peer and returns its queued datagrams. An empty batch can collect
   timer-driven output. Each side processes application data inside
   its own protocol engine.
4. The client closes both event loops and disposes of the RPC stub.

The test prints packet counts and exchange calls, excluding session setup
and cleanup. Local runs took three exchange calls for each protocol. This
is a short request-response experiment with up to 64 packets per batch,
1,200 bytes per packet and 64 exchanges per request. It does not measure
deployed latency, sustained throughput, subrequest limits or cost. The
binding carries the packets over Cloudflare RPC, so these results do not
establish direct Worker-to-Worker UDP connectivity.
