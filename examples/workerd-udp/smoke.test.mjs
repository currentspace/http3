import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { test } from 'node:test';
import { unstable_dev } from 'wrangler';
import { connect } from '@currentspace/http3';
import { generateMutualTlsTestCerts } from '../../dist-test/test/support/generate-certs.js';

async function request(session, path) {
  const stream = session.request({
    ':method': 'GET', ':scheme': 'https', ':authority': 'localhost:9443', ':path': path,
  }, { endStream: true });
  const [[headers], body] = await Promise.all([once(stream, 'response'), text(stream)]);
  return [String(headers[':status']), body];
}

async function runSessions(t, modes) {
  const { ca, server } = generateMutualTlsTestCerts();
  const dev = await unstable_dev(join(import.meta.dirname, 'worker.ts'), {
    config: join(import.meta.dirname, 'wrangler.jsonc'),
    local: true,
    persist: false,
    vars: { TLS_CERT: server.cert.toString(), TLS_KEY: server.key.toString() },
    logLevel: 'error',
    experimental: { disableDevRegistry: true, disableExperimentalWarning: true },
  });
  t.after(() => dev.stop());
  const sessions = [];
  try {
    // Keep all sessions open together until every handshake has completed.
    await Promise.all(modes.map(async runtimeMode => {
      const session = connect('https://127.0.0.1:9443', {
        runtimeMode, fallbackPolicy: 'error', ca: ca.cert, servername: 'localhost',
        connectTimeoutMs: 5000, maxIdleTimeoutMs: 5000,
      });
      sessions.push(session);
      await session.ready();
      assert.equal(session.runtimeInfo.selectedMode, runtimeMode);
      assert.equal(session.alpnProtocol, 'h3');
    }));
    await Promise.all(sessions.map(async session => {
      assert.deepEqual(await request(session, '/'), ['200', 'HTTP/3 over Workers UDP ingress\n']);
      assert.deepEqual(await request(session, '/missing'), ['404', '']);
    }));
  } finally {
    await Promise.all(sessions.map(session => session.close()));
  }
}

test('Workers UDP ingress serves verified HTTP/3 on two independent client flows', { timeout: 30000 }, t =>
  runSessions(t, ['portable', 'wasm']));

// macOS native clients share one socket per address family. On Linux this
// also exercises the same number of concurrent sessions on dedicated flows.
test('Workers UDP ingress serves eight concurrent native HTTP/3 sessions', { timeout: 30000 }, t =>
  runSessions(t, Array(8).fill('portable')));
