# HTTP/3 over Workers UDP ingress

This example terminates QUIC and TLS inside a Worker with the package's WASM
server. A successful `GET /` returns `HTTP/3 over Workers UDP ingress`.
Other methods and paths return 404.

## Run the local test

From a checkout with the native addon and WASM already built, run
`pnpm run test:workerd` at the repository root. Leave UDP port 9443 free.
The test starts local Wrangler, generates a temporary localhost certificate,
and sends requests from both native and WASM clients with certificate
verification enabled. It also tests eight simultaneous native sessions,
peer isolation, empty packets, failed writes and cleanup. No Cloudflare
login or system trust change is required.

For a fresh checkout, install the [WASM build prerequisites](../../docs/WASM_RUNTIME.md)
and set `WASI_SDK_PATH` to the SDK 34 directory first.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run build:wasm
pnpm run test:workerd
```

To check the upload bundle locally, run
`pnpm exec wrangler deploy --dry-run --config examples/workerd-udp/wrangler.jsonc`.
The example uses the workspace dependency. For a separate Worker project,
install a candidate tarball that exports both `@currentspace/http3/wasm`
and `@currentspace/http3/wasm/http3_client.wasm`, then copy `worker.ts`,
`flow.ts`, `wasm.d.ts`, and the Wrangler configuration. The published 1.0.1
package predates these Worker server exports.

## Test through Spectrum

1. Select the intended account and a dedicated test hostname and UDP port.
   Review the [Spectrum requirements and setup](https://developers.cloudflare.com/spectrum/how-to/route-traffic-to-a-worker/).
   Use a unique Worker name if the example name is already in use.
2. Deploy the test Worker and provide `TLS_CERT` (PEM chain, leaf first)
   and `TLS_KEY` (matching PEM private key) as Worker secrets before routing
   traffic. The certificate must cover the test hostname. Keep the key out
   of source, Wrangler configuration and command arguments.
3. Create a Spectrum UDP application with that Worker as its origin. The
   `connect` trigger in `wrangler.jsonc` sets the local development port.
   Spectrum sets the public port. A normal HTTP request to a Workers URL
   does not exercise this handler.
4. Use an HTTP/3-capable curl and substitute the public hostname and port.
   For a private test CA add `--cacert /path/to/test-ca.pem`.

```sh
curl --http3-only --fail --show-error --max-time 10 \
  --write-out 'HTTP/%{http_version} %{response_code}\n' \
  https://udp.example.com:9443/
```

Expect the greeting followed by `HTTP/3 200`. Confirm a different path returns
404. Record the Worker version, hostname, port and negotiated protocol for
the trial. A local success leaves Spectrum routing and edge limits unverified.

If the handshake times out, check that the first datagram reaches the Worker
intact. [Spectrum drops fragmented UDP packets](https://developers.cloudflare.com/spectrum/how-to/route-traffic-to-a-worker/).
[QUIC requires at least 1200 bytes](https://datatracker.ietf.org/doc/html/rfc9000#section-14)
for client Initials and server datagrams carrying ack-eliciting Initials.
The example caps its own sends at that minimum. A client can send a larger
Initial. A small UDP echo alone cannot establish that this path supports QUIC.

## Flow lifetime and limits

[Cloudflare's connect handler](https://developers.cloudflare.com/workers/runtime-apis/handlers/connect/)
delivers one UDP flow per source IP and port. Each read or write represents
one datagram. The example keeps the handler alive until EOF, bounds the
number of pending writes and replies only to that peer. It instantiates
one WASM core per eligible flow, allows up to eight QUIC connections on
that flow and caps outgoing UDP payloads at 1200 bytes. Native clients on
macOS share a UDP socket per address family. A limit of one would block
their concurrent handshakes even though each uses its own QUIC connection ID.
A port change or NAT rebinding starts a new flow
and requires a new handshake. The test covers HTTP/3 on a small number of
flows. Check memory, CPU and flow idle behavior on the edge before load testing.

This example does not initiate outbound UDP, offer TCP fallback or use
`nodejs_compat`. The [client fixture](../workerd-client/) generates a QUIC
Initial using an in-memory transport.
