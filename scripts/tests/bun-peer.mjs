import assert from 'node:assert/strict';
import { join } from 'node:path';

const [origin, tlsDirectory] = process.argv.slice(2);
const response = await fetch(origin + '/from-bun', {
  protocol: 'http3',
  signal: AbortSignal.timeout(10_000),
});
assert.equal(response.status, 200);
assert.equal(await response.text(), 'node over h3');

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  http3: true,
  http1: false,
  tls: {
    key: Bun.file(join(tlsDirectory, 'key.pem')),
    cert: Bun.file(join(tlsDirectory, 'cert.pem')),
  },
  fetch(request) {
    return new URL(request.url).pathname === '/from-node'
      ? new Response('bun over h3') : new Response(null, { status: 404 });
  },
});
process.send({ port: server.port });
process.on('disconnect', () => server.stop(true));
