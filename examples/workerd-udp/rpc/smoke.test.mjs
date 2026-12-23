import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { unstable_dev } from 'wrangler';
import { generateMutualTlsTestCerts } from '../../../dist-test/test/support/generate-certs.js';

function start(name, vars) {
  return unstable_dev(join(import.meta.dirname, name + '.ts'), {
    config: join(import.meta.dirname, name + '.jsonc'),
    local: true, persist: false, vars, logLevel: 'error',
    experimental: { disableExperimentalWarning: true, watch: false },
  });
}

test('two local Workers carry QUIC and HTTP/3 over RPC', { timeout: 30000 }, async t => {
  const { ca, server } = generateMutualTlsTestCerts();
  const peer = await start('server', { TLS_CERT: server.cert.toString(), TLS_KEY: server.key.toString() });
  t.after(() => peer.stop());
  const wrongCA = generateMutualTlsTestCerts().ca;
  const untrusted = await start('client', { TLS_CA: wrongCA.cert.toString() });
  try {
    const response = await untrusted.fetch('/h3');
    const message = await response.text();
    assert.equal(response.status, 502, message.slice(0, 500));
    assert.equal(message, 'QUIC handshake failed');
    t.diagnostic('untrusted test certificate rejected');
  } finally {
    await untrusted.stop();
  }
  const client = await start('client', { TLS_CA: ca.cert.toString() });
  t.after(() => client.stop());
  const probes = await Promise.all(['h3', 'quic'].map(async protocol => {
    const response = await client.fetch('/' + protocol);
    const text = await response.text();
    assert.equal(response.status, 200, text.slice(0, 500));
    const result = JSON.parse(text);
    assert.equal(result.protocol, protocol);
    assert.equal(result.status, protocol === 'h3' ? '200' : '');
    assert.match(result.echo, /^\/[a-f0-9-]{36}$/);
    assert.ok(result.sent > 0 && result.received > 0 && result.exchanges > 1);
    t.diagnostic(protocol + ' packets sent ' + result.sent + ', received ' + result.received +
      ', RPC exchanges ' + result.exchanges);
    return result;
  }));
  assert.notEqual(probes[0].echo, probes[1].echo);
});
