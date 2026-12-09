# quiche 0.30.1 source patches

The archive SHA-256 is `8ba5af7b73277657f07f47615a3440f6920bf1b747fecd7ca5e9957ff77c5b98`. The upstream commit is `b364fdfee3799d8c469d5cd8f5693fafb420a466`. The BSD-2-Clause license is in COPYING. [Published archive](https://static.crates.io/crates/quiche/quiche-0.30.1.crate)

Native and WASM builds share this source through the workspace Cargo patch. Two changes are carried on top of 0.30.1.

- `src/tls/mod.rs` calls the generated `boring_sys::ERR_error_string_n` binding. BoringSSL 5 returns a pointer. The upstream handwritten void declaration disagrees with that ABI. The WASI build treats linker warnings as errors.
- `src/lib.rs` and `src/pmtud.rs` cap probes and application packets at the local and peer UDP limits. The lower negotiated ceiling persists across discovery restarts and revalidation. The root tests `pmtud_peer_limit` and `pmtud_state` exercise both limits and late probe results.

Upstream 0.30.1 delivers the idle STOP_SENDING notification and preserves an unread reset after FIN. The root tests `idle_unblocked_stream_reports_peer_stop_sending` and `paused_body_reports_peer_reset_without_more_read_credit` cover these behaviors. [STOP_SENDING change](https://github.com/cloudflare/quiche/commit/d393d9c62b2e336934c5d7a1c853d8e2428b8632) · [Receive reset change](https://github.com/cloudflare/quiche/commit/2f21a5baeff294b2f0b5a3b259e97178c18746c0)

To refresh, verify the released archive checksum, apply the outstanding patches to it, update the native source manifest, then run the PMTU, cancellation, TLS and WASM gates. Remove each patch when a released upstream version passes its regression checks.
