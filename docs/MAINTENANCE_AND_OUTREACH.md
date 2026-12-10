# Updating dependencies and responding upstream

## Prepare a release

1. Start with the published root version, its six exact optional dependencies,
   the tagged commit, and the current upstream main. Read the open security
   workflow run and the previous release evidence. Check the npm version is
   free for every package before choosing the candidate.
2. Run `pnpm audit`, `cargo audit` and `cargo deny check` against the committed
   locks. Inspect the actual parent and code path for each finding. Run
   `npm audit` in each example directory that has a tracked `package-lock.json`. Record the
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

After npm accepts the uploads, fetch each exact version's `dist.tarball` URL
and compare the bytes to `dist.integrity` before dispatching registry tests.
During the 1.0.1 rollout several canonical URLs returned HTTP 404 after the
version metadata and `latest` tags were visible. npm can finish a normal
install while omitting the unavailable optional native package. Record the
affected URL and time, retry the read, and repeat the clean install with a
fresh cache once the byte check passes. Verify the selected runtime as well
as the response body. A temporary tarball 404 after publication calls for
registry verification before any further upload.

## Decide whether a public reply helps

Read the thread again on the day of the reply, including reviews, the original
question, later replies and the project's decision. Disclose that you maintain
the package. Answer the specific question with the smallest tested example,
the published version and the versioned source link. Include any deployment
constraint that changes the answer. Re-read the submitted comment for correct
formatting, record its permalink, and check for an existing reply before a retry.

1. Open the original permalink. For a PR, inspect the description, conversation,
   **Files changed** and **Reviews**. For a Discussion, expand replies under
   the original comment. Record the latest question, author, date and URL.
2. Edit your existing comment when its install command, link or factual claim
   has gone stale. Add a dated update so earlier replies retain their context.
   A new reviewer question belongs in a reply to that reviewer. Update example
   code on its existing PR branch and re-run its tests against npm.
3. Draft the response below with the release number, an immutable example link
   and the smallest test result that answers the question. Check a link in a
   signed-out browser to confirm a reader can open it.
4. The requested disposition for the 1.0.1 outreach is **draft**. For a future
   authorized post, compare the thread again just before sending. Read back
   its final body and save the permalink, date and test revision here.

For example, these read-only commands show the current Fastify branch, review
and conversation. GitHub returns review summaries and inline comments separately.

```sh
gh pr view 7172 --repo fastify/fastify --json state,headRefOid,reviews,comments
gh api --paginate repos/fastify/fastify/pulls/7172/comments
```

| Thread | When a follow-up helps |
| --- | --- |
| [Fastify server factory](https://github.com/fastify/fastify/pull/7172#pullrequestreview-6086823889) | The reviewer invited an alternative alongside other examples. Update the existing branch, retain the built-in example first, run the example against the published package, and point the reviewer to the verified commit and tests. |
| [Next streaming uploads](https://github.com/vercel/next.js/discussions/85001#discussioncomment-19278860) | Reply if someone still needs an answer or a change materially affects it. Give the streamed upload size and digest result, negotiated H2/H3, and tested Next and Node versions. The October reaction records interest only. |
| [Next custom servers](https://github.com/vercel/next.js/discussions/19653#discussioncomment-19278856) | For self-hosting questions link the custom-server example and its HMR and deployment limits. The framework's own dev/start listener has a different setup. |
| [webpack-dev-server](https://github.com/webpack/webpack-dev-server/pull/5785) | The maintainers closed the proposal. Revisit only on a new invitation or a relevant change to their stated standards direction. |
| [Workers outbound UDP](https://github.com/cloudflare/workerd/discussions/4463#discussioncomment-17539241) | Check the compatibility date and API direction. Post a positive result once an outbound socket completes a verified handshake against a real peer. Record the runtime and endpoint used. |

### Draft replies for the 1.0.1 update

These drafts reflect the published 1.0.1 release. Re-read each thread before
deciding whether to post. The existing Fastify example PR was updated on
December 9, 2026. Its reviewer reply and the discussion replies remain drafts.

**Fastify, in response to the reviewer**

> I updated the PR to keep the core server factory first and show HTTP/3 as an
> optional alternative. I maintain the external transport. All ten example
> tests passed against the published 1.0.1 package on macOS arm64, on Node
> 24.24.0 and 26.15.0. They include H3, H2, HTTP/1.1 fallback, cancellation and
> shutdown. Does this placement work alongside the other examples?
> [Tested example commit](https://github.com/brianathere/fastify/commit/e692f04f3c41eb00c738f6c7e6887a4ea5c81d5d)

**Next.js, if the streamed-upload question is still open**

> I maintain the custom-server example linked above. We retested the same
> streamed upload on Next 16.5.1 in development and production on Node
> 24.24.0 and 26.15.0. The 8 MiB upload arrived intact over H2 and H3.
> The server confirmed the first chunk before the upload finished, and the
> final digest matched. The example includes its own listener and localhost
> certificate setup. [Tested 1.0.1 example and results](https://github.com/currentspace/http3/tree/e148be6190ce61891c23a41356389b76615ef17d/examples/nextjs)

**Next.js, if someone asks how to use this with a custom server**

> I maintain the example. For a self-hosted app, start Next through the
> example's custom server and expose TCP and UDP on the same port. Next still
> handles the routes. The example's development command also handles the
> HTTP/1.1 WebSocket upgrade for hot reload. Next's standalone output uses
> its own server and cannot be combined with this setup.
> [Custom server, development commands and deployment limits](https://github.com/currentspace/http3/tree/e148be6190ce61891c23a41356389b76615ef17d/examples/nextjs)

**Workers, if someone asks about the November compatibility flag**

> The new UDP ingress flag lets a Worker receive an incoming datagram flow
> and reply to that peer. Our client still needs to choose an origin and send
> the first QUIC packet. We exercised the WASM core on the December workerd
> release using an in-memory transport. A real outbound handshake remains our
> acceptance test. [Workers UDP ingress](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#udp-ingress)

For webpack the maintainer has already explained their decision. Recheck the
standards or invitation mentioned in the table before drafting a new reply.

If a user reports a problem, first ask for their runtime mode, Node and package versions,
OS/architecture and negotiated protocol. A minimal local reproduction with
test certificates usually suffices. Keep production keys and private traffic
out of the thread.

## Check whether people are using it

Inspect public downstream source for actual imports and calls. Separate a
working integration, a sample, an unfinished adapter and a design mention.
Compare its first relevant commit to the date of the outreach. A link, like,
or download alone cannot attribute an installation to a comment. Record
what can be verified and the date checked.

### December 9, 2026 findings

The npm root had **8,422 downloads** across the 60 completed UTC dates
October 10–December 8, including 3,345 in the last 30 days and 976 in the
last seven. The independent per-version weekly snapshot counted 48 for
1.0.0, 378 for 0.9.2 and 359 for 0.8.5. CI, repeat installs and mirrors can
all contribute. [Dated npm series](https://api.npmjs.org/downloads/range/2026-10-10:2026-12-08/@currentspace/http3)

- A broker's sidecar imports the client, and an independent Express sample and
  benchmark use the server. Both are public source-level adoption predating
  our October outreach. [Broker sidecar](https://github.com/veltmanj/nextend-broker-platform/blob/015d987271449ce128e7c8810e44ec9106fff2d1/sidecar/src/server.mjs) · [Express example](https://github.com/wtasg/samples/blob/b169cfe8efbb333bf2429a6c302db7e70f9868d9/node-express-http3-example/server.js)
- An October adapter probes for a top-level `request()` and always returns
  an unsupported error. The README now demonstrates the actual public client
  sequence, from `connectAsync()` through `session.requestAsync()` and cleanup.
  Another project discussed the library in a design note. [Adapter source](https://github.com/erikwang2013/tools/blob/263c2b2f6201c7a8c1ebd61121a29a024291e1c4/agent/adapters/http3.js) · [Design note](https://github.com/kaetemi/switchboard_ts/blob/af6b417e7b2a590530bcefcddc5bfbd0ebb5b607/docs/notes/quic.md)
- A Fastify maintainer invited an alternative example, and an independent
  reader reacted positively on the Next upload thread. We found no public
  report tying a deployment or an install to one of those comments. The
  thread table above links the original feedback.

For npm, query a completed UTC date range for the root package and compare
with per-version downloads. Optional sidecars can download during the same
install, so count them separately. For GitHub, compare the short traffic
window with issues, PRs, discussion replies and public dependent code. Review
prior comments before proposing another post. [npm daily downloads](https://api.npmjs.org/downloads/range/last-month/@currentspace/http3) · [npm downloads by version](https://api.npmjs.org/versions/@currentspace%2Fhttp3/last-week)
