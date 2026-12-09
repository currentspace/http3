# qlog 0.18.2 formatter backport

This copy uses the qlog 0.18.2 release archive with SHA-256 `1a2a344e91e2b69996227f8cbc7c7a37b29498d8e7ea5fe394170a55fb31c381` and upstream commit `dff31c45cfdc6db754f3b25dbf2d915d9bee878f`. The BSD-2-Clause license is in COPYING. [Published archive](https://static.crates.io/crates/qlog/qlog-0.18.2.crate)

The source and manifests carry Cloudflare's merged switch from humantime to jiff. It formats the optional wall-clock timestamp for native qlog traces. This removes the dependency named in RUSTSEC-2026-0542 while preserving the RFC 3339 field covered by `reference_time_new_monotonic_serialization`. Remove this workspace patch once the formatter change appears in a compatible release. [Upstream commit](https://github.com/cloudflare/quiche/commit/499e8a28828880b43b9c1b4d4a8f9a85c5a98e39) · [RustSec advisory](https://rustsec.org/advisories/RUSTSEC-2026-0542.html)
