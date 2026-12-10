# Next.js and NestJS with Express on one HTTP/3 listener

One Node process runs Next.js, Nest's `ExpressAdapter`, and an Express sub-app.
The shared listener serves HTTP/3 over UDP and HTTP/2 or HTTP/1.1 over TCP at
`https://localhost:3443`. It does not start a second backend listener or proxy
process. Nest allocates its usual internal server object, but never binds it.

This example installs **`@currentspace/http3@1.0.1`** and uses its Express
handler and support for split Cookie headers.

## Run with the released package

Copy this example directory to a project outside the library's pnpm workspace:

```sh
npm ci --include=optional --ignore-scripts --no-audit --no-fund
npm run certs
npm run dev
```

## Run a source candidate from this repository

Use Node 24+ on a supported native platform. The example CI builds the library
from source and packs the root and matching native sidecar. To reproduce it,
start at the repository root. Install the committed example in a temporary
directory, then replace its published transport with those two local tarballs.
This keeps Turbopack's dependencies inside the example directory.

```sh
pnpm install --frozen-lockfile
pnpm run build
candidate_dir=$(mktemp -d)
mkdir "$candidate_dir/packages" "$candidate_dir/example"
npm pack --ignore-scripts --pack-destination "$candidate_dir/packages"
node scripts/pack-host-native.mjs "$candidate_dir/packages"
git archive HEAD:examples/nextjs-nestjs | tar -x -C "$candidate_dir/example"
cd "$candidate_dir/example"
npm ci --include=optional --ignore-scripts --no-audit --no-fund
npm install --include=optional --no-save --package-lock=false --ignore-scripts --no-audit --no-fund "$candidate_dir"/packages/*.tgz
npm run certs
npm run dev
```

The certificate helper only creates local files; it does not change system
trust. For manual browser use, supply a locally trusted certificate with
`TLS_KEY_FILE` and `TLS_CERT_FILE`. `TLS_CA_FILE` sets the CA trusted by the
example's internal H3 client (defaults to the certificate). The hostname is
`localhost`; configure it consistently if adapting this example.

For a built application:

```sh
npm run build
npm start
```

`PORT` defaults to 3443. Both UDP and TCP must be available. Ordinary browsers
first use TCP, learn the `Alt-Svc` advertisement, and can then switch to H3.
Next's development HMR WebSocket uses the HTTP/1.1 upgrade path on the same TLS
listener. It is not an H3 WebSocket.

## Request ownership

The entry point routes `/bff` and `/bff/*` to Nest/Express, and `/express` and
`/express/*` to the Express sub-app. All other paths go directly to Next,
including `/_next`, Route Handlers, RSC navigation, and Server Actions. Dispatch
happens before Express's parsers or prototype decoration, preserving Next's
request bodies. A missing BFF route stays a Nest 404.

Nest uses its normal controllers, dependency injection, guards, pipes, exception
filters, JSON parsing, raw-body access, `StreamableFile`, and SSE. The upload route
reads an octet-stream incrementally; it does not buffer the complete upload.
The guard and cookies are demonstrations, not a complete authentication system.

The homepage and `/api/bff` explicitly use this library's H3 client to call
`/bff/identity` through the same listener, forwarding the incoming Cookie string.
This demonstrates SSR and a Next-to-BFF network call without another process.
Node's built-in `fetch` does not automatically become an H3 client. In a real
application, direct calls to shared services can avoid this network round trip;
the example opens a session per call to keep ownership and cleanup explicit.

Next and Nest see the same secure, HttpOnly session cookie. Chromium may split
Cookie into several H3 fields. The Node facade combines them with `; ` before
either framework sees them; `rawHeaders` retains the original fields.
Separate `Set-Cookie` response fields remain separate.

On SIGINT or SIGTERM, the example gives the listener two seconds to drain,
then closes both frameworks within a five-second overall deadline. The
protocol test sends SIGTERM during an upload and checks that both frameworks
close. All responses carry the process ID for verification.

## Verify

```sh
npm run build:server
npx playwright install chromium
npm run test:protocols
npm run test:browser
HTTP3_TEST_PROTOCOL=h2 npm run test:browser
npm run build
NODE_ENV=production npm run test:protocols
NODE_ENV=production npm run test:browser
NODE_ENV=production HTTP3_TEST_PROTOCOL=h2 npm run test:browser
```

The API suite checks H3, H2, and HTTP/1.1. The browser suite checks Alt-Svc
negotiation, shared PID, hydration, Server Actions, split cookies, SSR and BFF
forwarding, an 8 MiB upload with server progress before producer EOF, SSE,
repeated RSC navigation, shutdown, and development Fast Refresh preserving state.
`HTTP3_TEST_REPORT` writes the protocol evidence as JSON. Tests use port 3457
unless `HTTP3_TEST_PORT` is set, and restore the source edited for Fast Refresh.

The browser test pins the generated certificate for its own Chromium process.
Its unused `localhost:1` QUIC flag enables Chromium's local certificate exception;
the application port is learned through Alt-Svc, not forced to QUIC. These tests
do not establish public certificate trust or qualify other browsers. The pinned
Chromium 159 test build also avoids the older Chromium RSC issue documented in
the [standalone Next example](../nextjs/README.md).

In December 2026 the published 1.0.0 and 1.0.1 packages each passed the eight
macOS arm64 browser combinations across Node 24.24.0 and 26.15.0, Chromium
159.0.8154.6, development and production builds, and H2 and H3. The protocol suite passed
29 checks per Node version and build mode, including split Cookie fields,
cancellation, and all three HTTP versions.

This uses Next's custom-server mode, not its generated standalone server. The
Node facade supports a subset of Node's HTTP APIs; plugins needing raw sockets,
informational responses, or HTTP/3 WebSockets need separate support. See
[the facade contract](../../docs/NODE_SERVER.md) and
[Next's custom-server guidance](https://nextjs.org/docs/app/guides/custom-server).

## Local trust and IPv6

The source example now binds dual-stack `::` (all interfaces) by default, so
Chromium's localhost QUIC attempt to ::1 can reach it. `HTTP3_HOST` selects an
explicit bind address. The certificate SANs include IPv4 and IPv6 loopback;
browser tests do not force localhost to IPv4. For strictly local IPv4 use, bind
127.0.0.1 and use that IP consistently in URLs.

The `http3 dev-cert` CLI provides a constrained CA and explicit trust
installation/removal. See [local development](../../docs/LOCAL_DEVELOPMENT.md).
Set `TLS_KEY_FILE`, `TLS_CERT_FILE`, and (for internal clients) `TLS_CA_FILE`;
set `NODE_EXTRA_CA_CERTS` before starting Node's ordinary HTTPS clients. The
existing `npm run certs` helper still only writes self-signed test certificates.
