# Test an app or SDK over HTTP/3

| What do you want to test? | What to run |
| --- | --- |
| Does my browser upload a file or fetch a changed Vite module over H3? | [Playwright with Next.js or Vite](#test-a-browser-upload-or-vite-hot-update-with-playwright) |
| Does my HTTP client send the expected bytes over QUIC and handle TCP fallback? | [Local fixture and Hurl](#test-an-sdk-or-api-client-with-hurl) |
| Does the route my users reach still serve H3 and H2 after deployment? | [curl and GitHub Actions](#check-a-staging-or-cdn-route-after-deployment) |
| Which protocol did my iOS request actually use? | [URLSession metrics in Simulator](#verify-urlsession-http3-on-ios-simulator) |

## Start a local endpoint

From a checkout, run the following with Node 24+, OpenSSL, and a supported
native platform (macOS or Linux, arm64 or x64). This example installs the
published `@currentspace/http3@1.0.1` package.

```sh
cd examples/testing
npm ci --include=optional
npm start
```

Keep that terminal open. The fixture listens on IPv4 loopback, with QUIC/UDP
and TLS/TCP on port 8443. Use **localhost** in the URL so the certificate name
matches. It generates its CA and keys in `.certs/`. Each client below receives
the public CA explicitly. From a second terminal in the same directory, use a
curl build that lists both `HTTP2` and `HTTP3` under `curl -V`.

```sh
CURL_CA_BUNDLE="$PWD/.certs/ca.pem" sh check-route.sh https://localhost:8443/protocol
```

Expect `3 200` and `2 200`. Each pair is the protocol curl negotiated and the
status the route returned. The fixture also returns its own view of the request
as JSON, for example `{"httpVersion":"3.0"}`. Stop it with Ctrl+C.

## Test a browser upload or Vite hot update with Playwright

For a streaming `fetch()` upload, use the Next.js example. From the repository
root, run the same test twice with a fresh Chromium session each time.

```sh
cd examples/nextjs
npm ci --include=optional
npm run certs
npx playwright install chromium
HTTP3_TEST_REPORT=/tmp/uploads-h3.json npm run smoke
HTTP3_TEST_REPORT=/tmp/uploads-h2.json HTTP3_TEST_PROTOCOL=h2 npm run smoke
```

Chromium first loads the page over H2 and learns the H3 port from `Alt-Svc`.
After discovery the test sends four uploads and records the protocol of each
`POST /api/upload` in `uploadProtocols`. The H2 run disables QUIC. Both runs
check the upload length and SHA-256 digest. One 8 MiB upload pauses after the
first 64 KiB until the server confirms receipt, so buffering the whole file
before handing it to the application would fail the test. The same commands
work with a built app after `npm run build` and `NODE_ENV=production`.
[Next.js upload and local certificate setup](../nextjs/README.md#streaming-file-uploads)

In your own Playwright test, wait for the response to the action you care about.
This example assumes the page is already open, H3 discovery has completed and
a file is selected. The expected values in the pinned Chromium example are
`h3` for QUIC and `HTTP/2.0` for the control.

```js
const uploadUrl = new URL('/api/upload', page.url()).href;
const uploaded = page.waitForResponse(response =>
  response.url() === uploadUrl && response.request().method() === 'POST');
await page.getByRole('button', { name: 'Upload file', exact: true }).click();
const response = await uploaded;
expect(response.fromServiceWorker()).toBe(false);
expect(response.status()).toBe(200);
expect(await response.httpVersion()).toBe('h3');
```

For manual checks, enable **Protocol** in DevTools Network, disable the cache,
then inspect the upload POST. A 200, a padlock, or an `Alt-Svc` header can
also appear on an H2 response. An H2 success and an H3 failure on the same
upload narrows the next check to QUIC reachability, certificate trust, and
browser discovery. [Playwright response.httpVersion](https://playwright.dev/docs/api/class-response#response-http-version)
· [Chromium streaming fetch](https://developer.chrome.com/docs/capabilities/web-apis/fetch-streaming-requests)

For a Vite app, run `npm ci --include=optional`, `npx playwright install chromium`,
and `npm test` from `examples/vite`. The test edits a module and checks which
protocol fetched the updated JavaScript while the page keeps its state. The
HMR notification itself uses an HTTP/1.1 WebSocket in both runs.
[Run Vite against your own app](../vite/README.md#use-it-with-an-existing-vite-app)

## Test an SDK or API client with Hurl

Start the local endpoint above. Give your client the base URL
`https://localhost:8443` and trust `.certs/ca.pem`. Use the same calls below
when adding a protocol check to your SDK's own integration suite.

| Request | Assert |
| --- | --- |
| `GET /protocol` on H3 | Status 200 and JSON `httpVersion` equal to `3.0` |
| `POST /upload` on H3 | Send the three bytes `abc`. Check status 200, `received: 3`, the SHA-256 digest, and `httpVersion` |
| `GET /protocol` on H2 | Status 200 and JSON `httpVersion` equal to `2.0` |

The Hurl file asserts both the wire version reported by the client and the
values returned by the handler. Check that **Hurl's** libcurl lists `HTTP3`
and `HTTP2` in `hurl --version`. Then run from `examples/testing`.

```sh
hurl --test --cacert .certs/ca.pem --variable base=https://localhost:8443 protocol.hurl
```

To run this in CI, install the example dependencies and run the following in
one shell step on a runner with Hurl, curl and OpenSSL. The TCP request waits
for startup. Hurl's separate assertions gate the result.

```sh
set -eu
npx --no-install http3 dev-cert --out .certs
node server.mjs &
fixture_pid=$!
trap 'kill "$fixture_pid" 2>/dev/null || true' EXIT
curl --silent --show-error --fail --http2 --retry 8 --retry-connrefused \
  --retry-delay 1 --max-time 3 --cacert .certs/ca.pem \
  --output /dev/null https://localhost:8443/protocol
hurl --test --cacert .certs/ca.pem --variable base=https://localhost:8443 protocol.hurl
```

For clients that select transport automatically, run `npm run start:h2` in
a second terminal and repeat your SDK call against `https://localhost:8444`.
That endpoint runs the same handler on Node's TCP-only HTTP/2 server. For
stream cancellation, the NestJS suite reads the first SSE event, cancels the
stream, then requests another route on the same H3 or H2 session. Run
`npm ci --include=optional`, `npm run certs`, and `npm test` in `examples/nestjs`.
[Hurl protocol assertions](./protocol.hurl) · [Hurl HTTP/3 support](https://hurl.dev/blog/2024/01/12/hurl-4.2.0-the-http3-edition.html)
· [NestJS cancellation test](../nestjs/scripts/smoke.test.mjs)

## Check a staging or CDN route after deployment

Choose a read-only HTTPS URL you operate that should return 200 directly.
From the repo root run the following with an HTTP/3-capable curl. No Node
server is needed for this check.

```sh
sh examples/testing/check-route.sh "$STAGING_URL"
```

The script makes two independent GETs with certificate verification enabled.
`--http3-only` requires QUIC. The TCP request uses `--http2` and checks
the **actual** version, so an HTTP/1.1 fallback fails. Both requests must
return 200 on the supplied URL. A redirect, an error page, or a failure to
connect exits nonzero. For a private CA, set `CURL_CA_BUNDLE` to its PEM file.
[curl HTTP/3 support](https://curl.se/docs/http3.html)

To use this in GitHub Actions, copy [the workflow](./check-deployment.yml) to
`.github/workflows/check-deployment.yml` in your repository and keep
[the shell script](./check-route.sh) at `examples/testing/check-route.sh` (or
adjust the workflow path). Set the repository Actions variable `HTTP3_TEST_URL`
to the full route URL. Run the workflow manually, or call it from a job in
your existing deployment workflow after staging succeeds:

```yaml
  check-protocols:
    needs: deploy-staging
    uses: ./.github/workflows/check-deployment.yml
```

The job records both results in its log and uploads `protocol-result.txt`.
A public CDN hostname measures the connection from the runner to the edge.
To check the origin hop, use the origin's request-protocol log for a correlated
request. A separate direct origin probe from a runner with access can verify
the origin listener's capability. Use a hostname covered by its certificate.

## Verify URLSession HTTP/3 on iOS Simulator

Run `npm start` and `npm run start:h2` in separate terminals in
`examples/testing`. The XCTest package makes the same `GET /protocol` on both
ports with an ephemeral URLSession. It checks the network transaction's
`networkProtocolName`, status, and server-reported version. Both requests set
`assumesHTTP3Capable` to try QUIC on first contact. The expected results are
`h3` on 8443 and `h2` on TCP-only 8444. This exercises first-contact QUIC
and fallback. The Playwright workflow above exercises Alt-Svc discovery.
[URLRequest.assumesHTTP3Capable](https://developer.apple.com/documentation/foundation/urlrequest/assumeshttp3capable)
· [URLSession transaction metrics](https://developer.apple.com/documentation/foundation/urlsessiontasktransactionmetrics/networkprotocolname)

From `examples/testing` on a Mac with Xcode, create a disposable simulator.
These identifiers were tested with Xcode 27.2 and the iOS 26.5 runtime.
Substitute an installed device type and runtime from `xcrun simctl list`
if needed. Install the fixture's public CA into that simulator.

```sh
SIM_ID=$(xcrun simctl create HTTP3-Testing com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro \
  com.apple.CoreSimulator.SimRuntime.iOS-26-5)
xcrun simctl boot "$SIM_ID"
xcrun simctl bootstatus "$SIM_ID" -b
openssl x509 -in .certs/ca.pem -outform DER -out .certs/simulator-ca.cer
xcrun simctl keychain "$SIM_ID" add-root-cert .certs/simulator-ca.cer
(cd ios && xcodebuild -scheme HTTP3Fixture-Package \
  -destination "platform=iOS Simulator,id=$SIM_ID" -parallel-testing-enabled NO test)
```

Expect two passing tests. To exercise your app's networking code, copy the
[XCTest and metrics delegate](./ios/Tests/HTTP3ProtocolTests.swift) into its
test target and issue the request through your client. After testing, remove
the disposable simulator and its trust entry:

```sh
xcrun simctl shutdown "$SIM_ID"
xcrun simctl delete "$SIM_ID"
```

## Tested configurations

On December 10, 2026, the published 1.0.1 package passed the Next.js upload
checks in development and production on macOS arm64 with Node 24.24.0,
Playwright 1.65.2, and Chromium 159.0.8154.6. The Vite hot-update checks
passed on H3 and H2. The iOS 26.5 Simulator passed both URLSession tests.

On Debian 13 arm64, Hurl 8.1.0 passed all three requests. Using curl 8.14.1,
the deployment script passed on the dual-protocol route and failed for both
a 404 route and a TCP-only listener. The GitHub Actions example passed
`actionlint`. Its route checks ran locally in the Debian container.
