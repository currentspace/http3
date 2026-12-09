import assert from 'node:assert/strict';
import { once } from 'node:events';
import { connect } from 'node:http2';
import { buffer } from 'node:stream/consumers';
import { test } from 'node:test';
import { Http3SecureServer } from '../../lib/server.js';
import type { ServerHttp3Stream } from '../../lib/stream.js';
import { generateMutualTlsTestCerts } from '../support/generate-certs.js';

test('H2 GOAWAY drains an accepted, paused upload over verified TLS', { timeout: 10000 }, async t => {
  const { ca, server: identity } = generateMutualTlsTestCerts();
  const server = new Http3SecureServer({ ...identity, runtimeMode: 'portable' });
  t.after(() => server.close());
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;

  const client = connect(`https://127.0.0.1:${server.address()!.port}`, { ca: ca.cert });
  t.after(() => client.destroy());
  const incoming = new Promise<ServerHttp3Stream>(resolve => server.once('stream', resolve));
  const request = client.request({ ':method': 'POST', ':path': '/upload' });
  const payload = Buffer.alloc(1024 * 1024, 0x37);
  request.end(payload);

  const stream = await incoming;
  stream.pause();
  if (stream.readableLength === 0) await once(stream, 'readable');
  const goaway = once(client, 'goaway');
  assert.ok(stream.session);
  const closed = stream.session.close();
  const [code, lastStreamId] = await goaway;
  assert.equal(code, 0);
  assert.equal(lastStreamId, request.id);
  assert.equal(client.alpnProtocol, 'h2');

  const uploaded: Buffer[] = [];
  const uploadEnded = once(stream, 'end');
  stream.on('data', (chunk: Buffer) => { uploaded.push(chunk); });
  stream.resume();
  await uploadEnded;
  assert.deepEqual(Buffer.concat(uploaded), payload);
  stream.respond({ ':status': '200' });
  stream.end('received');
  assert.equal((await buffer(request)).toString(), 'received');
  await closed;
});
