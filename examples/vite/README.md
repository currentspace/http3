# Vite over HTTP/3

Run a Vite app on one localhost port with HTTP/3 over UDP and HTTP/2 over
TLS/TCP. Vite serves the HTML and transforms JavaScript modules. Its hot
module replacement (HMR) client receives update notifications over a secure
HTTP/1.1 WebSocket and fetches the changed module over the negotiated HTTP
protocol. This example uses Vite 8.4.2 and the published `@currentspace/http3` 1.0.1.

## Run it

Use Node 24 or later and OpenSSL. From this directory:

```sh
npm ci --include=optional
npm run dev
```

Open **https://localhost:5173**. Type something in the text field, then edit
the greeting in `web/message.js`. The greeting updates while your text stays
in place. Set `PORT=5174` to use a different port. Press Ctrl+C to stop the
listener and Vite's file watcher.

Use the hostname `localhost` from the printed URL so the certificate name matches.
The server generates its certificate in `.certs/`, outside the served
`web/` directory. It leaves system trust unchanged. The page shows the protocol
used for that navigation. A browser may use H2 first, discover the UDP listener
through `Alt-Svc`, and use H3 on a later navigation. Accepting a certificate
warning alone may leave Chromium on H2.

With the server running, a curl build that supports HTTP/3 can verify each path
independently:

```sh
curl -4 --http3-only --cacert .certs/ca.pem -sS -o /dev/null -w '%{http_version}\n' https://localhost:5173/
curl -4 --http2 --cacert .certs/ca.pem -sS -o /dev/null -w '%{http_version}\n' https://localhost:5173/
```

To see H3 in an interactive Chromium session, start the dev server first,
then run this from the example directory. Substitute the path to your Chrome
or Chromium executable for `chromium`.

```sh
pin=$(openssl x509 -in .certs/cert.pem -pubkey -noout |
  openssl pkey -pubin -outform DER | openssl dgst -sha256 -binary | openssl base64 -A)
chromium --user-data-dir="$(mktemp -d)" \
  --host-resolver-rules="MAP localhost 127.0.0.1" \
  --ignore-certificate-errors-spki-list="$pin" \
  --origin-to-force-quic-on=localhost:1 https://localhost:5173/
```

Reload after the first visit and check **Page protocol**. The test profile
pins the example certificate. The unused port 1 enables Chromium's localhost
QUIC certificate exception so the app port can use ordinary Alt-Svc discovery.

## Use it with an existing Vite app

Install `@currentspace/http3@1.0.1` alongside Vite 8.4.2. Copy
[`server.mjs`](./server.mjs), set `webRoot` to your Vite project directory
(the one containing `index.html`), and choose a certificate directory outside
that root. Run `node server.mjs` as your dev command. Vite loads the project's
config and plugins from that root.

The integration uses `vite.middlewares` as the request handler and passes the
same listener to `server.ws.server` for HMR. Keep `allowHTTP1: true` for the
WebSocket upgrade. The example binds only to IPv4 loopback and restricts Vite's
file serving to the project root. If your app imports sibling workspace
packages, add their directories to `server.fs.allow`. [Vite server options](https://vite.dev/config/server-options#server-ws)

`npm run build` writes the static site to `dist/`. In production, the host
serving those files determines the protocol.

## Browser check

```sh
npx playwright install chromium
npm test
```

The tests open isolated Chromium profiles, pin a disposable certificate, and
check the actual protocol reported for the page, its entry module, and the
hot-updated module. They exercise H3 discovery and an H2 control with QUIC
disabled. Both must receive a Vite WebSocket message and apply an edit without
reloading the document. Test edits happen in a temporary copy of the app.

For a streamed file upload, use the [Next.js Playwright example](../nextjs/README.md#streaming-file-uploads).
For SDK and staging checks that can run without a browser, see
[Test an app or SDK over HTTP/3](../testing/README.md).
