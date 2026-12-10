import { createHash } from 'node:crypto';
import { createSecureServer as createH2Server } from 'node:http2';
import { createDevTls } from '@currentspace/http3';
import { createNodeServerFactory } from '@currentspace/http3/node';

async function handle(req, res) {
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  const httpVersion = req.httpVersion;
  if (req.method === 'GET' && req.url === '/protocol') {
    res.end(JSON.stringify({ httpVersion }));
  } else if (req.method === 'POST' && req.url === '/upload') {
    const hash = createHash('sha256');
    let received = 0;
    try {
      for await (const chunk of req) {
        received += chunk.length;
        hash.update(chunk);
      }
      res.end(JSON.stringify({ httpVersion, received, sha256: hash.digest('hex') }));
    } catch {
      res.destroy();
    }
  } else {
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Unknown fixture route' }));
  }
}

const tls = createDevTls();
const h2Only = process.argv.includes('--h2-only');
const server = h2Only
  ? createH2Server(tls, handle)
  : createNodeServerFactory({ ...tls, runtimeMode: 'portable' })(handle);
server.listen(Number(process.env.PORT ?? (h2Only ? 8444 : 8443)), '127.0.0.1', () => {
  console.log(`Testing fixture ready at https://localhost:${server.address().port}/protocol`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
