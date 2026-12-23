# Changelog

## Unreleased

- Expose the WASM server event loops and precompiled module for Workers.
  The UDP ingress example supports eight concurrent QUIC connections
  on a shared client socket and includes a Wrangler regression test.

## 1.0.1

- Update the native and WASM QUIC stack to quiche 0.30.1 and BoringSSL bindings
  5.6.1. Adopt upstream stream cancellation and reset handling, retain the
  peer MTU ceiling and TLS error binding, and enable the upstream default
  outstanding-packet limit.
- Rebuild the WASM core with Rust 1.100.1 and WASI SDK 34. Refresh serde_json,
  the native allocator, Node-API bridge and build dependencies.
- Restore periodic jemalloc purging on macOS. Verify that a paused reader
  receives a peer reset when the sender cancels before its FIN is acknowledged.
- Update CI and container runtimes to Node 24.24.0 and 26.15.0, which include
  HTTP/2 and TLS security fixes. Applications that supply Node themselves
  should upgrade their runtime to a patched release on their supported line.
- Refresh the published-package Next.js and NestJS examples and browser checks.
  Add two-way Bun HTTP/3 interoperability and an end-to-end client quickstart.

Manual latest-stable Safari and Windows browser trust qualification remain
open. The 1.0.1 release carries the maintainer-approved Safari limitation.
Windows x64 package support uses the bundled WASM runtime.

## 1.0.0

- Select the bundled WASM runtime automatically when the native addon cannot
  load. Preserve strict fallback policy and explicit native modes, and expose
  the selected runtime through `Http3NodeServer.runtimeInfo` and runtime events.
- Add native packages for Linux musl x64/arm64 and Intel macOS. Qualify native
  and no-addon consumers on Node 24/26, including Windows x64 through WASM.
- Admit large WASM stream writes in bounded slices so single-buffer responses
  through 128 MiB work without raising the 64 MiB WASM heap limit. Preserve
  callbacks, trailers, backpressure, cancellation, and raw QUIC half-close.
- Preserve the exact native driver setup failure and apply fallback policy in
  JavaScript. Linux hosts that restrict io_uring select native poll with an
  accurate warning; explicit fast and strict auto do not silently fall back.
- Release sockets and native callbacks after cancelled startup or failed binds,
  and allow raw QUIC servers to restart safely from their close event.

- Report native binding startup failures with `ERR_HTTP3_RUNTIME_UNSUPPORTED`,
  the OS/architecture and Linux libc. Distinguish unpublished prebuild targets
  from missing optional platform packages and binaries that fail to load.
  Preserve loader causes, local source builds and explicit WASM selection.

Manual Safari and Windows browser trust qualification remain incomplete. This
release retains the explicitly approved documented Safari limitation; automated
WebKit checks are not represented as manual Safari qualification. Windows Node
WASM runtime qualification is separate from browser trust qualification.

## 0.9.9

- Bound WASM server packet batches and allocate packet pools on demand, so
  large single-buffer responses do not exhaust memory through packet staging.
  Return `ERR_HTTP3_WASM_MEMORY_LIMIT` for rejected payload allocations through
  stream errors and write callbacks on H3 and raw QUIC clients and servers.
- Cancel unfinished raw server streams on `destroy()`, including the H2 adapter,
  while preserving half-close behavior and response bytes queued after normal
  completion. Preserve explicit close codes and settle pending writes once.
- Remove H3 server streams from tracking on close even before request FIN, and
  ignore late trailers for closed streams.

- Release completed bodyless Node/Express facade requests on persistent
  connections instead of retaining their transport streams until disconnect.
- Cache Express descriptor enumeration and memory-growth-aware WASI views,
  coalesce H3 client/server receive credits, and allocate native H3/raw QUIC
  packet pools on demand. Preserve compatibility descriptors, clock values,
  receive windows and write-admission limits.
- Export `WasmMemoryError` from the root and Node/Worker WASM entry points,
  including typed `code` and `requestedBytes`. Complete exports for Fetch
  body-limit errors, receive-buffer error codes, runtime fallback details,
  Fetch handler options and shared WASM server options.
- Add installed-package consumer checks across TypeScript resolution modes,
  Worker conditions without Node types, and reproducible profiling workloads.

Manual Safari and Windows browser trust qualification remain incomplete.

## 0.9.8

- Apply receive-credit flow control to native and WASM client response bodies,
  so paused downloads stop reading from QUIC and resume without buffering the
  entire response in JavaScript.
- Cancel unfinished client H3 streams on `destroy()`, including idle SSE and
  blocked uploads/downloads, and remove closed streams from session tracking.
- Withhold producer drain events while a client or server still owns queued
  writes. This prevents WASM producers from running ahead of a paused peer.
- Clear the proxy inactivity timeout after SSE response headers so quiet event
  streams stay open. Preserve connection deadlines and non-SSE inactivity limits.
- Clarify H3 request-body flow control and the distinction between the unread
  buffer safety cap and total upload size.

## 0.9.7

- Bound native and WASM H3 request reads with per-stream receive credit so paused
  uploads resume without overflowing the facade's default buffer limit.
- Preserve cancellation notifications when a reset follows FIN on an unread
  request body, including Fetch handlers paused by backpressure. Keep Fetch
  cancellation signals alive during async handlers and error guards until close.
- Keep peer H2 session errors from becoming unhandled server exceptions; expose
  optional `sessionError` diagnostics. Cancel unfinished responses on bare
  `res.destroy()` and propagate upstream proxy aborts to downstream clients.
- Bound proxy DNS/TCP/TLS setup separately from SSE inactivity. Support stock
  macOS LibreSSL certificate verification, serialize concurrent certificate
  generation, create keys with private permissions and scope macOS trust to SSL.

- Propagate peer STOP_SENDING for idle H3 responses so disconnected SSE/proxy
  clients release upstream work without waiting for the next write.

- Default Node facade Alt-Svc to one day, with `altSvc: { maxAge }` or `false`.
- Add `listenNest` for Express-backed Nest applications, a streaming HTTP(S)
  `proxy` handler, and opt-in `server.closeOnSignals` lifecycle cleanup.
- Add shared-CA project certificates, automatic leaf renewal and `createDevTls`.
  Add read-only `http3 doctor`, `HTTP3_DEBUG=1` handshake-close observations,
  and guidance for cache/revalidation protocol evidence in HARs and NetLog.

- Export the Node server factory and Express bridge at the root and publish
  `typesVersions` for legacy TypeScript subpath resolution.
- Add chainable `setKeepAlive`, `setNoDelay` and `setTimeout` no-ops to H2/H3 request sockets
  for framework compatibility, including older Nest SSE implementations.
- Accept positional and object `listen` arguments on both HTTP servers; validate
  arguments before native startup. Retry UDP/TCP port collisions for `listen(0)`
  with a bounded attempt count; explicit ports retain their bind errors. Default omitted hosts to dual-stack `::`
  (all interfaces), update the Next/Nest examples, and fix IPv6 URL parsing.
- Add `http3 dev-cert` with constrained localhost certificates, explicit trust
  and untrust commands, and Node/Chromium local-development instructions.
- Remove native binary duplicates, docs, and examples from the root tarball.
  Native installs use optional platform packages; docs/examples remain on GitHub.

Manual Safari and Windows browser trust qualification remain incomplete.

## 0.9.6

- Join split HTTP/3 Cookie fields with `; ` in the Node request facade, matching
  the string expected by cookie-parser and Next.js. Preserve the original raw
  fields and separate response `Set-Cookie` values.
- Add `createExpressHandler` under `@currentspace/http3/express` to preserve
  facade transport methods when Express replaces request/response prototypes.
  Support mounted apps and request bodies without Content-Length, and reuse
  the same bridge in the stream-level Express adapter.
- Add a Next.js and NestJS Express example sharing one Node process and one
  HTTP/3, HTTP/2, and HTTP/1.1 listener, with SSR-to-BFF H3 calls, cookies,
  Server Actions, streamed uploads, SSE, Fast Refresh, and browser verification.
- Add regressions for mixed-protocol Express requests, redirects, and streaming
  through http-proxy-middleware, plus candidate-package CI for the combined app.

## 0.9.5

- Preserve explicit native UDP payload limits through H3 and raw QUIC worker
  startup, and bound PMTUD probes by the peer's receive limit, including restart
  and revalidation.
- Make the Node facade compatible with Next.js header checks, static file
  serving and streaming compression, including explicit header flushing and
  preserving middleware write wrappers when Node 26 pipes response data.
- Forward HTTP/1 TLS upgrade events and keep upgraded sockets subject to the
  Node facade's shutdown deadline.
- Wait for HTTP/2 write completion before releasing response buffers, preventing
  corruption when streaming producers reuse their buffers.

## 0.9.4

- Add an experimental `@currentspace/http3/node` server factory for Fastify and
  other Node-style handlers, with HTTP/3, HTTP/2 and optional HTTP/1.1 fallback,
  bounded request buffering, peer metadata, streaming and bounded shutdown.
- Fix HTTP/2 HEAD responses and trailer delivery when Node's compatibility
  response owns the underlying stream's trailer event.

## 0.9.3

- Refresh JavaScript and Rust dependencies, including quiche 0.30, BoringSSL 5,
  and napi 3, while retaining Node 24+ and Rust 1.96+ compatibility.
- Use the same patched quiche source for native and WASM builds, remove obsolete
  TLS patches, and reject WASM linker warnings. Retain WASI SDK 33 for compatibility
  with the stable Rust toolchain.
- Update the TypeScript 7 compiler, browsers, Workers tooling, and examples;
  retain the TypeScript 6 API compatibility package for ESLint and napi.
- Preserve QUIC test connections across split Initial packets and isolate
  Firefox certificate/app data during HTTP/3 browser verification.
- Pin Node 24/26, Rust, pnpm, safety tools, GitHub Actions, and Debian Trixie
  container inputs. Bundle verified acme.sh and AWS CLI releases in the
  production image instead of downloading the certificate client at startup.
- Add dependency audits, complete source/container SBOM tooling, bounded
  maintenance-advisory handling, automated update configuration, and storage
  monitoring for local builds.

## 0.9.2

- Ignore retired EventSource session events so closing the old connection
  cannot schedule another reconnect and interrupt a slow replacement.
- Bound SSE heartbeat writes while a client is backpressured, resume on drain,
  and stop the heartbeat when the underlying writable finishes.
- Clean up EventSource/SSE test resources even on assertion failures. Emit
  immediate test failure diagnostics and bound the combined Node test process
  to five minutes (`HTTP3_NODE_TEST_TIMEOUT_MS` can override the deadline).
- Allocate per-client packet buffers on demand, avoiding an unused 16 MiB
  allocation per HTTP/3 or QUIC client on macOS shared workers.
- Close concurrency-test clients after failed handshakes or assertions so
  later tests start without leftover connections.
- Avoid scheduler-yield backoff when waiting for native worker replies on
  macOS, preventing repeated 10 ms waits from stalling the Node event loop.
- Measure event-loop latency over sustained traffic with at least 40 timer
  samples after warm-up, retaining the existing p95 and maximum-gap limits.
- Allow up to ten minutes for npm dist-tags to reflect accepted publications.

## 0.9.1

### Streaming and lifecycle fixes

- Stream Fetch request bodies across HTTP/1, HTTP/2, and HTTP/3, with
  backpressure and a configurable `maxBodyBytes` limit (default: 16 MiB).
  Oversized declared or consumed bodies receive HTTP 413 before response
  headers are sent. Upload endpoints needing larger bodies should configure
  a higher limit.
- Bound unread HTTP/3 Fetch data to 1 MiB across the Node receive buffer and
  pending-read queue; reset overflowing streams with
  `ERR_HTTP3_RECEIVE_BUFFER_LIMIT`.
- Propagate disconnects to `Request.signal` and cancel response readers;
  discard unconsumed upload tails after responses finish. Clean up SSE
  drain waits and heartbeats on close or abort.
- Observe errors thrown by detached-task error reporters, and safely cancel
  WASM UDP startup when close races with socket setup.

### WASM and flow-control fixes

- Respect peer connection credit when tuning quiche send capacity, preventing
  `FLOW_CONTROL_ERROR` during uploads through small receive windows.
- Report queued WASM writes as accepted, preventing duplicate bytes and FIN
  retries across HTTP/3 and raw QUIC clients and servers.
- Probe send capacity without repeatedly emitting `DATA_BLOCKED` notifications,
  preventing an ACK feedback loop that could exhaust WASM memory.
- Share WASM deadline and bounded-shutdown helpers, and remove handshake-order
  assumptions from server-pair tests.

### Maintenance and verification

- Extract HTTP/3 and QUIC pending-write helpers and worker unit tests into
  dedicated modules.
- Consolidate native CI verification in `verify.yml` and report passed,
  failed, and skipped verification stages accurately.
- Add regressions for request-body limits, cancellation, delayed handshakes,
  queued data and FIN, exact byte delivery, and packet amplification.

## 0.9.0

### WASM runtime (client and server)

- Added `runtimeMode: 'wasm'` for HTTP/3 and raw QUIC clients
  (`connect()`/`connectAsync()`/`connectQuic()`/`connectQuicAsync()`),
  backed by a `wasm32-wasip1` build of the same quiche + BoringSSL
  protocol core used natively (`crates/http3-wasm`'s `h3c_*`/`qc_*`
  extern-C ABI) — no native `.node` addon required in the process.
- Added Node-only server-side `runtimeMode: 'wasm'` support
  (`Http3SecureServer.listen()`/`QuicServer.listen()`), via the same
  crate's `hs_*`/`qs_*` ABI. `ConnectionMap`/`QuicConnectionMap`'s
  retry-token HMAC moved from `ring` to `boring::hash::hmac_sha256` so
  the server-side connection-routing/token logic compiles for wasm too.
- Verified the full native x wasm x client x server x QUIC x HTTP/3
  matrix (8 cells), including a wasm client talking to a wasm server
  over real loopback UDP with no native code involved at all.
- Verified the client build running inside real Cloudflare workerd
  (`wrangler dev` and `wrangler deploy --dry-run`) — see
  `examples/workerd-client`. The only remaining blocker to a real
  workerd deployment is outside this package: Workers has no outbound
  UDP client socket API yet ([cloudflare/workerd#4463](https://github.com/cloudflare/workerd/issues/4463)).
- See [`docs/WASM_RUNTIME.md`](./docs/WASM_RUNTIME.md) for the usage
  guide and current Node/workerd support matrix, and
  [`docs/WASM_CLIENT_PLAN.md`](./docs/WASM_CLIENT_PLAN.md) for the
  design and decision log.

### Correctness

- Fixed `buffer_pool.rs`'s right-sized pool checkin bucketing: it
  reused the checkout-side "smallest class `>=` request" classification
  instead of "largest class `<=` capacity," so a buffer whose capacity
  fell strictly between two class thresholds was filed into a bucket
  whose declared capacity it didn't meet — the same bug class as an
  earlier `chunk_pool.rs` fix, now caught by a Kani proof of the
  general property rather than by inspection.
- Fixed a retry-token validation panic: the clock-skew check cast a
  parsed (attacker/corruption-controlled) timestamp to `i64` and took
  `.saturating_sub(..).abs()`, which can panic on `i64::MIN` for a
  hostile byte pattern. Replaced with `u64::abs_diff`, proven correct
  over the entire `u64` domain.
- Fixed `Http3EventSource`'s reconnect path (`_startConnection()`)
  having no internal error handling, unlike its sibling
  `_finalizeClose()` — a `_closeSession()` rejection or a synchronous
  `connect()` throw would have escaped as an unhandled promise
  rejection instead of triggering the class's own reconnect/error flow.
- Replaced `void asyncCall()` throughout `lib/` (constructors,
  event-handler callbacks, timers kicking off background work) with a
  drainable task registry (`lib/run-detached.ts`): every detached
  operation's rejection is now observed, and `Http3ClientSession`,
  `QuicClientSession`, and `Http3SecureServer` await all of theirs
  before their own `close()`/`destroy()` completes, instead of leaving
  background work to finish unobserved after shutdown.

### Formal verification and fuzzing

- Added Kani proofs for `chunk_pool`/`buffer_pool` size-class
  arithmetic (largest-class-`<=`-capacity, and that every checkout
  allocation is accepted back on checkin) and for retry-token
  mint/parse (round-trip correctness, no panic on arbitrary bytes, and
  the clock-skew regression above, all proven rather than just
  example-tested).
- Extracted the retry-token payload build/parse logic (previously
  duplicated verbatim between `connection_map.rs` and
  `quic_worker.rs`) into a single shared `proof_core` model.
- Added a `retry_token_roundtrip` fuzz target exercising the real
  HMAC-integrated `ConnectionMap` mint/validate path under libFuzzer's
  coverage-guided mutation.

### CI and infrastructure

- Fixed a Linux-only Rust compile failure (`TxDatagram`'s `data`/
  `payload_len` fields needed `pub(crate)` visibility after their
  extraction into an always-compiled module).
- Fixed the `npm-audit-and-sbom` CI job choking on optional
  dependencies that are fully resolved in the lockfile but skipped via
  `--no-optional` (`pnpm licenses list` needs them actually installed
  to inspect).
- Fixed the Docker build contexts (`Dockerfile`, `Dockerfile.test`,
  `Dockerfile.runtime-test`) missing `crates/` after
  `crates/http3-wasm` became a Cargo workspace member.
- Fixed a flaky high-connection-count interop test
  (`quic-high-conn.test.ts`): it connected clients strictly
  sequentially, so under CI thread-scheduling contention a handful of
  slow handshakes serialized into a very long stall instead of racing
  concurrently; connections are now established concurrently, matching
  the test's own stream-handling phase.

## 0.8.6

### Dependencies and toolchain

- Updated quiche from `0.29.1` to `0.29.2`: corrects stream send-buffer accounting so the congestion controller's app-limited detection and `Stats::tx_buffered_state` track the bytes actually buffered. (The release also fixes use-after-frees in quiche's C FFI API, which this package does not use — it links the Rust API with the `ffi` feature disabled.)
- Updated napi from `3.9.0` to `3.9.4` and napi-derive from `3.5.6` to `3.5.7`: ThreadsafeFunction weak-reference flag sync, Reference finalize-callback Arc/Rc unification, and zero-copy external strings — all on FFI paths this package exercises (TSFN event delivery and recyclable external buffers).
- Refreshed the compatible Rust dependency graph, including bytes `1.12.0`, io-uring `0.7.13`, log `0.4.33`, and env_logger `0.11.11`.
- Updated build/dev tooling: `@napi-rs/cli` to `3.7.2` (regenerates the native loader with corrected tri-state `NAPI_RS_FORCE_WASI` handling), `@types/node` to `^26` (aligning the type baseline with the Node 26 runtime), eslint to `10.6.0`, typescript-eslint to `8.62.1`, and playwright to `1.61.1`.

### Testing

- Fixed the browser HTTP/3 e2e Chromium case on Linux. Chromium's certificate verifier on Linux reads the per-user NSS database (`~/.pki/nssdb`), not the launch-profile NSS db, so the prior profile-only CA import left Chromium's forced-QUIC handshake failing with `CERTIFICATE_VERIFY_FAILED`. The test now also imports the CA into the user NSS database (with matching teardown), so Chromium completes the HTTP/3 handshake on Linux.

## 0.8.5

### Dependencies and toolchain

- Updated quiche to `0.29.1` and refreshed the compatible Rust dependency graph, including the jemalloc wrapper stack.
- Raised the Rust minimum version to `1.96`.
- Updated the Docker build, test, runtime test, and verification image toolchains to Rust `1.96.0`.

### HTTP/3 stream lifecycle

- Used quiche's closed-stream signal to prune H3 stream bookkeeping after finished/reset streams, preventing stale drain and trailer-FIN state from surviving terminal stream cleanup.
- Dropped queued H3 pending writes and pending responses when quiche reports the stream closed, releasing outbound admission instead of retrying work that can no longer flush.
- Added a direct quiche/H3 regression covering closed-stream cleanup after a headers-only response.

### Formal verification

- Added a pure stream-tracking model for H3 and worker per-stream cleanup state.
- Added Kani harnesses proving closed-stream cleanup removes all target stream state, preserves unrelated streams, and is idempotent, while non-closed cleanup is a no-op.

### Release metadata

- Bumped the package line to `0.8.5`, including Cargo metadata, native sidecar package manifests, and root optional sidecar pins.

## 0.8.4

### Rust safety and formal verification

- Refactored unsafe-adjacent Rust logic into proof-friendly pure models for outbound admission, pending writes, connection IDs, recv-buffer accounting, cmsg cursor walking, and io_uring provided-buffer layout.
- Added Kani contracts and bounded harnesses for admission accounting, pending-write release accounting, cmsg cursor bounds, recv-buffer capacity, QUIC-LB CID encoding, and provided-buffer range validation.
- Added standalone Verus sidecar proofs with a bootstrap/smoke path that installs and verifies against the latest Verus binary locally.
- Added structured fuzz targets, Miri smoke coverage, sanitizer scripts, and a Rust safety CI workflow for the new proof/fuzz lanes.

### Correctness

- Fixed deferred-FIN outbound admission accounting so a full payload write whose FIN is not accepted keeps one admission unit held until the FIN is accepted.
- Fixed the Docker curl interop harness so header capture no longer depends on `/dev/stderr` being openable by a spawned curl process.

### Release metadata

- Bumped the package line to `0.8.4`, including Cargo metadata, native sidecar package manifests, and root optional sidecar pins.
- Updated the minimum supported Rust version and Clippy MSRV setting to `1.95`.
- Hardened npm release publishing so the latest/canary dist-tag mirror can use either `NPM_TOKEN` or `NODE_AUTH_TOKEN`.

## 0.8.3

### Node runtime support

- Added release validation for the same N-API prebuilds on Node.js 24, 25, and 26.
- Kept prebuild output split by supported OS/arch/libc instead of Node major ABI.
- Added a Node-API boundary guard so release checks fail if direct Node, V8, NAN, or libuv addon APIs are introduced.

### Release automation

- Bumped the package line to `0.8.3`, including Cargo metadata, native sidecar package manifests, and root optional sidecar pins.
- Updated the release workflow so npm publishing runs only after prebuild creation and Node 24/25/26 validation complete.
- Preserved the publish order of native sidecar packages first and the root `@currentspace/http3` package last.

## 0.8.1

### Browser H3 and fallback close-race fixes

- Fixed H2 fallback response close races where a browser-side reset or early close could surface as an unhandled `ERR_STREAM_WRITE_AFTER_END` from `ServerHttp2StreamAdapter`.
- Hardened Fetch/SSE response streaming so expected peer-close and abort paths cancel response readers quietly instead of crashing the server process.
- Added a regression test for browser-like H2 response cancellation followed by a healthy follow-up request.
- Expanded Playwright browser coverage to validate Chromium, Firefox, and WebKit page navigation, Fetch, and SSE traffic over `h3` with trusted localhost certificates.
- Updated browser E2E certificate setup to use one sudo-backed macOS System keychain trust install/remove flow, avoiding repeated `security` credential prompts.

### Release metadata

- Bumped the package line to `0.8.1`, including Cargo metadata, native sidecar package manifests, and root optional sidecar pins.
- Fixed the version bump helper so the Linux x64 native sidecar pin is updated with the rest of the release metadata.

## 0.8.0

### Correctness and overload behavior

- Fixed shutdown and close paths so H3/raw QUIC workers emit a real shutdown-complete sentinel, reject pending drains on close/destroy, and no longer rely on test timeouts to terminate cleanly.
- Hardened connection-close, reset, and abandoned-write handling so overload and peer-close paths degrade through protocol-visible errors/events instead of leaving sessions in failed or hung states.
- Fixed H3 GOAWAY largest-request-id handling, empty-FIN writes, response `:status` injection, retry-token skew validation, send-response error propagation, and late stream lifecycle handling after `EVENT_FINISHED`.
- Added structured N-API error mapping with `fromNapiError()` and broader JS coverage for connect aborts, async race cleanup, stream finalization, native write windows, protocol correctness, and API parity.

### Backpressure and event delivery

- Added native write admission, bounded outbound queues, pending-write accounting, and stream-blocked event propagation so JS sees backpressure without waiting for far-end ACKs.
- Added flow-control replenishment and pressure telemetry for sustained H3 and raw QUIC loads.
- Added TSFN outstanding-event acknowledgements plus RX pause/resume thresholds so native workers can reduce inbound pressure when JS event delivery falls behind.
- Reduced native-to-JS object and `Buffer` churn by coalescing compatible event delivery and avoiding unnecessary event materialization.

### Transport hardening

- macOS/kqueue now receives through `recvmsg` with Darwin pktinfo/IP_RECVDSTADDR handling so per-connection local addresses are preserved.
- Linux/io_uring now has deeper TX submission capacity, safer multishot receive rearming, retryable-send/SQ telemetry, and hardened TX drain behavior under pressure.
- poll transport now distinguishes retryable `WouldBlock` from permanent send errors.
- Consolidated cmsg parsing and sockaddr conversion, added inbound ECN telemetry, threaded quiche PMTU through TX datagrams, and unified client/server socket-buffer tuning.

### Memory, copies, and unsafe boundaries

- Added jemalloc as the native allocator with static Rust-side configuration and dlopen-safe Linux handling so npm consumers do not need allocator environment variables.
- Reduced outbound Node-to-native copies by using `ChunkPool`/buffer-pool paths at N-API copy boundaries and avoiding final flattening where native code can consume chunks directly.
- Added right-sized external buffer recycling, reusable readable-stream scratch buffers, recycled TX packet buffers, and receive-buffer reuse without hot-path zeroing.
- Introduced narrow safe wrappers around unsafe Rust boundaries, including initialized packet buffers, external vector leases, and provided-buffer/cmsg identifiers.
- Added direct Miri, loom, and fuzz coverage for unsafe wrappers and pending-write state.

### Benchmarks, profiling, and docs

- Added and expanded H3, raw QUIC, cross-host echo, Docker/Linux, macOS, native Rust loopback, direct quiche, and Node mock-transport benchmark/profiler harnesses.
- Defaulted macOS benchmark profiling to the higher-resolution Instruments Time Profiler path through `xctrace`; Linux wrappers support `perf stat`, `perf record`, and strace.
- Added implementation direction, remediation plan, hardening plan, test strategy, support/runtime docs, native write-lease research, performance profiling notes, and threading/buffer-management Mermaid diagrams.
- Improved clean loopback throughput with zero benchmark errors: macOS/kqueue H3 1.515 -> 1.976 Gbps, macOS/kqueue QUIC 1.622 -> 2.179 Gbps, Linux/io_uring H3 4.609 -> 5.435 Gbps, and Linux/io_uring QUIC 5.907 -> 6.875 Gbps.

### Dependencies and release metadata

- Bumped the package line to `0.8.0`, including Cargo/package metadata and native sidecar package pins.
- Updated quiche from 0.26.x to published `quiche` 0.28.0 with `qlog`.
- Removed the accidental vendored `vendor/quiche-0.28.0` patch override after confirming it matched the published upstream 0.28.0 source/tag and carried no project-specific patch.

## 0.7.1

- Fixed `optionalDependencies` in the root package to reference the matching `0.7.1` native sidecar versions instead of the stale `0.6.0` references shipped in 0.7.0.

## 0.7.0

### Memory leak and correctness fixes

- Fixed a heap leak where `ServerHttp3Stream` and `QuicStream` readable sides were never consumed on GET requests, preventing the `'close'` event from firing and streams from being GC'd. Heap dropped from 358MB to 5.4MB after 1M requests.
- Fixed silent data loss at 8 call sites where `.unwrap_or(0)` swallowed fatal send errors (`InvalidStreamState`, `StreamLimit`, `FinalSize`); these now emit `EVENT_ERROR` to JS instead of retrying forever in `pending_writes`.
- Fixed partial-write data loss where `into_vec()` consumed the send buffer before confirming the write succeeded; now uses borrow-based `stream_send`.
- Fixed io_uring RX buffer ring exhaustion and implemented a stop-and-wait cross-thread echo protocol for reliable buffer recycling.

### Performance (+21.8% H3 sustained throughput)

- Added `RecyclableBuffer` for inbound data using `napi_create_external_buffer` with finalize callbacks that return buffers to the worker pool via crossbeam, eliminating malloc fragmentation.
- Added `ChunkPool` with 1KB/2KB/4KB size classes for outbound `WorkerCommand::StreamSend` and `PendingWrite`, with auto-recycle on drop.
- Added zero-copy H3 send via `send_body_owned()` wrapping `Vec` in `ArcBuf` without copying, matching the QUIC zero-copy path.
- Normalized `JsH3Event` object shapes so all events present the same set of JS properties (`headers`, `fin`, `meta`, `metrics`), reducing V8 hidden classes from 6-8 to 2 and eliminating megamorphic inline-cache misses in the hot event dispatch path.
- Added lazy `BackpressureState` allocation: the per-stream backpressure state and its two internal arrays are no longer created eagerly, saving ~69K object allocations per second under sustained load.
- Added combined `sendResponse` NAPI method (`respondWithBody` on `ServerHttp3Stream`) that sends response headers, body, and FIN in a single FFI boundary crossing instead of three separate NAPI calls.

### Shutdown lifecycle fix

- Fixed a deadlock where `close()` on all four event loop types (H3 server/client, QUIC server/client) would block the JS event loop by synchronously joining the native worker thread, preventing the TSFN shutdown sentinel callback from ever firing.
- Split the native `shutdown()` into `requestShutdown()` (non-blocking command send) and `joinWorker()` (thread join), exposed via NAPI on all native binding structs.
- Switched QUIC client/server TSFN ownership to `Arc<EventTsfn>` to keep the threadsafe function alive during the shutdown-to-join window, matching the H3 server's existing pattern.

### Transport drivers

- Improved io_uring driver reliability: RX buffer ring exhaustion fix, waker resubmit, `sendmsg` EAGAIN handling, `recv_from` fallback.
- Improved kqueue driver with pending-write drain fixes and waker reliability.
- Added driver-tracing feature gate for optional per-event diagnostic logging.

### Test infrastructure

- Added 545 tests (161 Rust unit, 53 integration, 8 packet loss, 325 TypeScript), all passing.
- Added comprehensive e2e scenario suites for both H3 and raw QUIC covering echo, streaming, datagrams, server push, concurrent sessions, connection churn, and mixed workloads (34 tests).
- Added 5-minute longhaul tests: sustained H3 at 24.6K req/s (0 errors), sustained QUIC at 45.6K streams/s (0 errors), H3 mix at 197 req/s, QUIC mix at 2.4K ops/s, idle connection stability, and connection churn.
- Added FFI boundary stress tests validating rapid lifecycle, large buffer transfers (256KB), concurrent sessions, and telemetry integrity.
- Added packet loss simulation tests at 5%, 10%, and 20% loss rates.
- Added heap profiling scripts (`heap-profile-h3-sustained.mjs`, `analyze-heap-snapshot.mjs`).

### Dependencies

- Rust 1.94, napi-rs 3.8, quiche 0.26.1 (BoringSSL).
- Migrated to pnpm for workspace management.

## 0.6.0

- Added first-class raw QUIC client mTLS support through the public `connectQuic()` and `connectQuicAsync()` options, including `cert`/`key` validation and explicit `ERR_HTTP3_TLS_CONFIG_ERROR` failures for invalid TLS input.
- Added raw QUIC server-side client certificate policy control with `clientAuth: 'none' | 'request' | 'require'`, defaulting to `require` whenever a client-verification `ca` is configured.
- Added peer-certificate inspection on `QuicServerSession` with `peerCertificatePresented`, `getPeerCertificate()`, and `getPeerCertificateChain()` so applications can pin exact client certificates after CA verification.
- Updated the raw QUIC API contract, configuration reference, and QUIC guide with explicit mTLS examples, server policy semantics, and a documented certificate-pinning pattern.

## 0.5.0

- Aligned fast raw-QUIC and HTTP/3 client ownership so high-connection client lanes now reuse one worker and one local UDP port per bind family instead of scaling setup work with session count.
- Reduced `runtimeMode: 'auto'` fallback churn by caching fast-path unavailability for the life of a process, so restricted Linux environments stop re-probing `io_uring` on every new connection attempt.
- Added a repeatable cross-platform performance workflow with persisted host and Docker artifacts, Linux/macOS profiler wrappers, and attribution harnesses for quiche-direct, loopback, and Node mock-transport analysis.
- Fixed the raw-QUIC timeout/reap regression captured in the committed `quic-bottlenecks` artifact set, returning the affected 1000-stream lane from `950/1000` completions with timeouts to `1000/1000` with lower tail latency.
- Kept one important limit explicit: like-for-like HTTP/3 lanes still trail raw QUIC controls, so this release should be read as transport hardening and observability work rather than as proof that higher-layer overhead is gone.

## 0.4.0

- Added explicit QUIC runtime selection with `runtimeMode: 'auto' | 'fast' | 'portable'`, structured fallback reporting, and runtime metadata on client/server objects.
- Fixed hostname/service-name endpoint support for HTTP/3 and raw QUIC clients, including clean `connect*Async()` rejection without early unhandled session errors.
- Added a portable Linux QUIC driver for ordinary containers while preserving the `io_uring` fast path, plus Linux Docker runtime-matrix coverage and documentation for capability/seccomp requirements.

## 0.3.1

- Fixed the root npm package layout so published tarballs always include the built `dist/` JS/types surface referenced by `main`, `types`, and the export map.
- Added the dedicated `@currentspace/http3-linux-x64-gnu` native sidecar package and wired it into automated release publishing for Linux x64 glibc installs.

## 0.3.0

- Refreshed the published documentation set with configuration and error-handling guides, example READMEs, and contributor testing/release notes.
- Expanded automated coverage for adapters, EventSource/SSE behavior, keylog/error mapping, graceful shutdown, and raw QUIC prebuild validation.
- Fixed fallback adapter regressions around synchronous handler throws and HTTP/1.1 POST response abortion.
- Added release-time validation for native prebuild exports and clearer runtime errors when raw QUIC bindings are missing from a published artifact.

## 0.2.1

- Added comprehensive raw QUIC guide (`docs/QUIC_GUIDE.md`).
- Added QUIC API surface to `docs/API_CONTRACT.md` (server, client, stream, options, error constants).
- Added raw QUIC and transport layer entries to `docs/SUPPORT_MATRIX.md`.
- Added QUIC quick-start examples and features section to root `README.md`.
- Added CHANGELOG entries for 0.1.3 and 0.2.0.

## 0.2.0

- Replaced mio with platform-native I/O drivers: kqueue on macOS, io_uring on Linux.
- Upgraded quiche from 0.24 to 0.26.1 (fixes MAX_DATA retransmission under sustained throughput).
- Added adaptive optimizations: blocked-stream queue, batch size 2048, loopback MTU 8192, TX buffer pool, event coalescing, adaptive high-water mark, proactive stream shutdown.
- Fixed io_uring: VecDeque for unsent packets, waker resubmit, sendmsg EAGAIN, recv_from fallback.

## 0.1.3

- Added raw QUIC server and client APIs (`createQuicServer`, `connectQuic`, `connectQuicAsync`, `QuicStream`).
- Added QUIC error constants (`QUIC_NO_ERROR` through `QUIC_CRYPTO_ERROR`).
- Added datagram support (`sendDatagram`, `'datagram'` event) and session resumption (`'sessionTicket'` event).
- Added QUIC protocol verification and stress test suites.

## 0.1.2

- Republish the `0.1.1` release contents under a new npm version after `0.1.1` became unavailable for reuse on npm.

## 0.1.1

- Documented how to share `sessionTicketKeys` across instances for resumption and 0-RTT continuity.
- Added the shared `sessionTicketKeys` pattern to the Hono production example.
- Included the docs and Hono example assets in the published npm package so downstream consumers can inspect them directly.

## 0.1.0

- Initial production-oriented HTTP/3 package for Node.js 24+.
- Unified H3/H2 server surface, client session/stream APIs, fetch/SSE/EventSource adapters.
- Rust worker-thread transport powered by quiche with observability and operational helpers.
