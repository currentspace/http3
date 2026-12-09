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
The same fixture also ran with the explicitly pinned workerd 1.20261208.1.
The first datagram was a 1,200-byte QUIC Initial. Local bundling with
`wrangler deploy --dry-run` passed.

The package resolution itself was also verified independently of Wrangler,
using Node's own conditional-exports algorithm and TypeScript's
`customConditions`:

```
$ node --conditions=workerd -e "console.log(require.resolve('@currentspace/http3/wasm'))"
/…/dist/wasm/index.workerd.js
```

— and with a `customConditions: ["workerd"]` tsconfig, `dist/wasm/index.d.ts`'s
Node-only exports (`connectNodeUdp`, `loadHttp3WasmCoreFromFile`) correctly
fail to resolve against `dist/wasm/index.workerd.d.ts`, proving the nested
per-condition `types` in `package.json`'s `"./wasm"` export avoids the
`workers-sdk#2805`-class shadowing bug the plan warns about (a flat,
single top-level `"types"` key would have "won" regardless of which
runtime condition matched — checked and fixed during this phase, not just
theorized about).

## What this does NOT prove

- **No real network handshake.** There is no outbound UDP client socket API
  in workerd today (tracked at
  [cloudflare/workerd#4463](https://github.com/cloudflare/workerd/discussions/4463)).
  The mock transport here never sends a byte anywhere; `connect()` never
  receives a real Server Hello, so no full handshake ever completes. A
  from-scratch offline "replay" of a captured handshake isn't practical
  either: quiche generates a fresh random SCID and X25519 keypair per
  connection (by design — that's real security-relevant randomness this
  library correctly never lets you pin down), so a pre-recorded server
  response encrypted for a different client's ephemeral keys won't decrypt
  against this run's.
- **No `nodejs_compat` surface tested.** `dist/wasm/index.d.ts` (the
  Node-facing entry, with `connectNodeUdp`/`loadHttp3WasmCoreFromFile`) is
  intentionally not reachable here — see the shadowing-bug check above for
  why that's the *point*, but it does mean this fixture has nothing to say
  about `node:stream`/`node:events`/`Buffer` fidelity under
  `nodejs_compat` (C15 remains open for anything that *does* need it).
- **Not a deployed, Cloudflare-hosted worker.** Only exercised locally
  (`wrangler dev`, `wrangler deploy --dry-run`) — a real `wrangler deploy`
  to a Cloudflare account was intentionally never run (out of scope for
  this repo/session, and would not exercise anything `--dry-run` doesn't
  already cover, since the missing piece is outbound UDP either way).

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
