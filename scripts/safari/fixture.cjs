const { appendFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { serveFetch } = require('../../dist/fetch-adapter.js');
const { generateMutualTlsTestCerts } = require('../../dist-test/test/support/generate-certs.js');

const output = process.argv[2];
const certs = generateMutualTlsTestCerts();
writeFileSync(join(output, 'ca.pem'), certs.ca.cert);
let port;
const html = `<!doctype html><meta charset="utf-8"><title>Safari HTTP/3 qualification</title>
<style>body{font:18px system-ui;margin:3rem}section{margin:1rem 0}pre{white-space:pre-wrap}</style>
<h1>Safari HTTP/3 qualification</h1><section id="fetch">Waiting for fetch</section>
<section id="events">Waiting for EventSource</section><pre id="network"></pre>
<script>
const token = crypto.randomUUID();
window.result = {token, ids: [], ok: false};
function showNetwork() {
  result.network = performance.getEntriesByType('resource').map(entry => ({
    path: new URL(entry.name).pathname, protocol: entry.nextHopProtocol, duration: entry.duration
  }));
  document.querySelector('#network').textContent = JSON.stringify(result.network, null, 2);
}
fetch('/ping?token=' + token).then(async response => {
  result.ok = response.ok && (await response.json()).token === token;
  document.querySelector('#fetch').textContent = result.ok ? 'Fetch returned the expected token' : 'Unexpected response';
  showNetwork();
});
const source = new EventSource('/events?token=' + token);
source.onmessage = event => {
  if (event.data !== token) return;
  result.ids.push(event.lastEventId);
  document.querySelector('#events').textContent = 'Received EventSource IDs ' + result.ids.join(', ');
  if (result.ids.length === 2) { source.close(); showNetwork(); }
};
</script>`;

const server = serveFetch({
  port: 0, host: '127.0.0.1', cert: certs.server.cert, key: certs.server.key, runtimeMode: 'portable',
  fetch(request) {
    const url = new URL(request.url);
    const headers = { 'alt-svc': `h3=":${port}"; ma=60`, 'cache-control': 'no-store' };
    const token = url.searchParams.get('token');
    if (url.pathname === '/ping') return Response.json({ token }, { headers });
    if (url.pathname === '/events') {
      const previous = request.headers.get('last-event-id');
      const id = previous === '1' ? '2' : '1';
      return new Response(`retry: 300\nid: ${id}\ndata: ${token}\n\n`, {
        headers: { ...headers, 'content-type': 'text/event-stream' },
      });
    }
    if (url.pathname !== '/') return new Response(null, { status: 404, headers });
    return new Response(html, { headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
  },
});
server.on('stream', (stream, headers) => {
  appendFileSync(join(output, 'requests.jsonl'), JSON.stringify({
    path: headers[':path'], protocol: stream.session.alpnProtocol,
  }) + '\n');
});
server.on('listening', () => {
  port = server.address().port;
  writeFileSync(join(output, 'endpoint.txt'), `https://127.0.0.1:${port}`);
});
process.on('SIGTERM', () => { void server.close(); });
