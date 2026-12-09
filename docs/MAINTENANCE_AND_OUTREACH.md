# Updating dependencies and responding upstream

## Prepare a release

1. Start with the published root version, its six exact optional dependencies,
   the tagged commit, and the current upstream main. Read the open security
   workflow run and the previous release evidence. Check the npm version is
   free for every package before choosing the candidate.
2. Run `pnpm audit`, `cargo audit` and `cargo deny check` against the committed
   locks. Inspect the actual parent and code path for each finding. Audit the
   three standalone npm example locks from their own directories. Record the
   affected package, fixed version, scope, and results separately for each
   ecosystem.
3. Update ordinary workspace dependencies through the pnpm catalog, manifests
   and lock. Keep Node types on the oldest supported major. Exercise the
   TypeScript compiler and the compatibility API through lint and binding
   generation. Review release-age exceptions by version. Update the pnpm pin
   wherever CI or a container selects it.
4. For quiche or TLS updates, compare the new release against the pristine
   source and every entry in the vendor patch ledger. Keep only corrections
   still needed by regression tests. Update native source hashes, rebuild
   BoringSSL, link the WASI spike and production core, and run native and WASM
   tests. Check PMTU, idle cancellation, unread reset, TLS failures and
   performance under load. Qualify allocator changes with native RSS and
   purging measurements. [Patch inventory](../vendor/quiche/PATCHES.md)
5. Update Node security patches in workflows and glibc/musl images, including
   both architectures and image digests. Check paused H2 streams, GOAWAY,
   certificate validation, native and WASM H3, and the Bun peer. Update each
   independently installable framework example and its npm lock. Run the
   published-package fixture with optional binaries enabled and record Node,
   framework and browser versions, protocol, and development/production mode.
6. Run the packed-consumer, platform and browser gates, then the versioned
   publication dry run. Follow the release runbook for OIDC publication and
   the GitHub release. Read back the root and six package integrities and
   latest tags, run the registry consumer matrix, and record the release SHA
   and run links. An interrupted publish may have uploaded some packages;
   inspect each registry version before retrying. [Release runbook](./RELEASE_RUNBOOK.md)

## Decide whether a public reply helps

Read the thread again on the day of the reply, including reviews, the original
question, later replies and the project's decision. Disclose that you maintain
the package. Answer the specific question with the smallest tested example,
the published version and the versioned source link. Include any deployment
constraint that changes the answer. Re-read the submitted comment for correct
formatting, record its permalink, and check for an existing reply before a retry.

| Thread | When a follow-up helps |
| --- | --- |
| [Fastify server factory](https://github.com/fastify/fastify/pull/7172#pullrequestreview-6086823889) | The reviewer invited an alternative alongside other examples. Update the existing branch, retain the built-in example first, run the example against the published package, and point the reviewer to the verified commit and tests. |
| [Next streaming uploads](https://github.com/vercel/next.js/discussions/85001#discussioncomment-19278860) | Reply if someone still needs an answer or a change materially affects it. Give the streamed upload size and digest result, negotiated H2/H3, and tested Next and Node versions. The October reaction records interest only. |
| [Next custom servers](https://github.com/vercel/next.js/discussions/19653#discussioncomment-19278856) | For self-hosting questions link the custom-server example and its HMR and deployment limits. The framework's own dev/start listener has a different setup. |
| [webpack-dev-server](https://github.com/webpack/webpack-dev-server/pull/5785) | The maintainers closed the proposal. Revisit only on a new invitation or a relevant change to their stated standards direction. |
| [Workers outbound UDP](https://github.com/cloudflare/workerd/discussions/4463#discussioncomment-17539241) | Check the compatibility date and API direction. Post a positive result once an outbound socket completes a verified handshake against a real peer. Record the runtime and endpoint used. |

A Fastify response after qualification can read:

> Thanks for the direction on keeping the core example first. I maintain the
> external transport and updated the optional example in this PR. I ran its
> protocol tests against the published package on [Node versions and platform].
> [Commit and test results.] Would this placement work alongside the other
> server-factory examples?

Replace bracketed details with verified results before posting. If a user
reports a problem, first ask for their runtime mode, Node and package versions,
OS/architecture and negotiated protocol. A minimal local reproduction with
test certificates usually suffices. Keep production keys and private traffic
out of the thread.

## Check whether people are using it

Inspect public downstream source for actual imports and calls. Separate a
working integration, a sample, an unfinished adapter and a design mention.
Compare its first relevant commit to the date of the outreach. A link, like,
or download alone cannot attribute an installation to a comment. Record
what can be verified and the date checked.

For npm, query a completed UTC date range for the root package and compare
with per-version downloads. Optional sidecars can download during the same
install, so count them separately. For GitHub, compare the short traffic
window with issues, PRs, discussion replies and public dependent code. Review
prior comments before proposing another post. [npm daily downloads](https://api.npmjs.org/downloads/range/last-month/@currentspace/http3) · [npm downloads by version](https://api.npmjs.org/versions/@currentspace%2Fhttp3/last-week)
