import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { createDevTls } from '../dist/dev-cert.js';
import { connectAsync, createSecureServer } from '../dist/index.js';

const directory = mkdtempSync(join(tmpdir(), 'http3-bun-'));
let server;
let peer;
let session;
try {
  const { key, cert, ca } = createDevTls({ directory });
  server = createSecureServer({ key, cert, runtimeMode: 'portable' }, (stream, headers) => {
    const ok = headers[':path'] === '/from-bun' && stream.session.alpnProtocol === 'h3';
    stream.respond({ ':status': ok ? '200' : '400' });
    stream.end(ok ? 'node over h3' : 'expected Bun over HTTP/3');
  });
  const listening = once(server, 'listening', { signal: AbortSignal.timeout(10_000) });
  server.listen(0, '::1');
  await listening;
  peer = fork(new URL('./tests/bun-peer.mjs', import.meta.url), [
    'https://localhost:' + server.address().port, directory,
  ], {
    execPath: process.env.BUN_BIN || 'bun',
    execArgv: [],
    serialization: 'json',
    env: {
      ...process.env,
      NODE_EXTRA_CA_CERTS: join(directory, 'ca.pem'),
      SSL_CERT_FILE: join(directory, 'ca.pem'),
      BUN_FEATURE_FLAG_EXPERIMENTAL_HTTP3_CLIENT: '1',
    },
  });
  const stopped = once(peer, 'exit').then(([code, signal]) => {
    throw new Error('Bun exited before interoperability checks completed: ' + (signal || code));
  });
  const [ready] = await Promise.race([
    once(peer, 'message', { signal: AbortSignal.timeout(15_000) }), stopped,
  ]);
  assert.ok(Number.isInteger(ready.port) && ready.port > 0);
  session = await connectAsync('127.0.0.1:' + ready.port, {
    ca, servername: 'localhost', runtimeMode: 'portable', connectTimeoutMs: 10_000,
  });
  const request = await session.requestAsync({
    ':method': 'GET', ':scheme': 'https', ':authority': 'localhost:' + ready.port, ':path': '/from-node',
  }, { endStream: true });
  const [headers, body] = await Promise.race([
    Promise.all([once(request, 'response'), text(request)]),
    stopped,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Bun response timed out')), 10_000).unref()),
  ]);
  assert.equal(String(headers[0][':status']), '200');
  assert.equal(body, 'bun over h3');
  console.log('PASS: Bun client → Node server and Node client → Bun server over HTTP/3');
} finally {
  await session?.close();
  if (peer?.connected) peer.disconnect();
  peer?.kill();
  await server?.close();
  rmSync(directory, { recursive: true, force: true });
}
