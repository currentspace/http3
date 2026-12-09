# HTTP/3 client in workerd

The fixture instantiates the production WASM module, checks its exports, and generates a QUIC Initial packet using an in-memory datagram transport. It runs under local Wrangler without Node compatibility flags. Workers gained UDP ingress on November 26. The fixture exercises the client and still requires a host transport to exchange packets with a remote server. [Cloudflare UDP ingress](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#udp-ingress) · [HTTP/3 WASM runtime](../../docs/WASM_RUNTIME.md)

## What this is

`worker.ts` is a real Cloudflare Worker that imports this package's `"./wasm"`
export (`@currentspace/http3/wasm`, resolved through a real `workspace:*`
dependency — see `package.json` — exactly like an npm-installed consumer would
resolve it) and:

1. Loads the precompiled `dist/wasm/http3_client.wasm` module (built by
   `pnpm run build:wasm` at the repo root) the same way Wrangler bundles any
   `.wasm` dependency — as a precompiled `WebAssembly.Module`, never
   compiled from raw bytes at runtime.
2. Instantiates it via `loadHttp3WasmCore` and checks the expected `h3c_*`/
   `qc_*` exports resolve.
3. Constructs `WasmH3ClientEventLoop` (the exact same class
   `lib/client.ts` uses on Node) against a purely in-memory mock
   `DatagramTransport` (no sockets at all) and calls `connect()`.
4. Asserts the mock transport captured a real, well-formed QUIC Initial
   packet (1200 bytes, long-header form).

Every request runs this whole sequence fresh and returns a JSON summary.

## Local verification

Wrangler 4.172.1 passed all three checks using compatibility date 2026-12-08.
The first datagram was a 1,200-byte QUIC Initial. Local bundling with
`wrangler deploy --dry-run` passed.

Wrangler's bundled workerd 1.20261207.1 and the directly pinned workerd
1.20261208.1 each instantiated the WASI SDK 34 artifact with no
`nodejs_compat` flag. The bundle measured 765.36 KiB gzipped. The mock
transport supplies no peer response, so outbound UDP and handshake completion
still need an end-to-end test when an outbound datagram API becomes available.

To inspect the package export resolution, run
`node --conditions=workerd -p "require.resolve('@currentspace/http3/wasm')"`
in this directory. The result ends in `dist/wasm/index.workerd.js`. The
`typecheck:workerd` script at the root checks the corresponding type declarations.

## Running it yourself

```bash
# From the repo root: build the wasm artifact first (needs WASI_SDK_PATH).
export WASI_SDK_PATH=/path/to/wasi-sdk-34
pnpm run build:wasm
pnpm run build:dist   # produces dist/wasm/index.workerd.js / index.d.ts

# Then, from this directory:
cd examples/workerd-client
pnpm install           # symlinks @currentspace/http3 -> the repo root (workspace:*)
npx wrangler dev       # or: npx wrangler deploy --dry-run
```
