import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createDevTls } from '@currentspace/http3';
import { createNodeServerFactory } from '@currentspace/http3/node';
import { createServer as createViteServer } from 'vite';

const webRoot = fileURLToPath(new URL('./web/', import.meta.url));
const certDirectory = fileURLToPath(new URL('./.certs/', import.meta.url));

export async function startDevServer({ root = webRoot, port = 5173, tls = createDevTls({ directory: certDirectory }) } = {}) {
  const host = '127.0.0.1';
  const server = createNodeServerFactory({
    key: tls.key,
    cert: tls.cert,
    runtimeMode: 'portable',
    allowHTTP1: true, // Vite's HMR WebSocket uses an HTTP/1.1 upgrade.
  })((req, res) => vite.middlewares(req, res));

  const vite = await createViteServer({
    root,
    server: {
      middlewareMode: true,
      ws: { server, protocol: 'wss' },
      fs: { allow: [root] },
    },
  });
  async function close() {
    try {
      await vite.close();
    } finally {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
  try {
    const listening = once(server, 'listening');
    server.listen(port, host);
    await listening;
  } catch (error) {
    await close();
    throw error;
  }
  // The development certificate covers the hostname localhost.
  return { url: `https://localhost:${server.address().port}`, close };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const app = await startDevServer({ port: Number(process.env.PORT ?? 5173) });
  console.log(`Vite dev server: ${app.url}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close());
}
