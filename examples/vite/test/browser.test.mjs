import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createDevTls } from '@currentspace/http3';
import { chromium } from 'playwright';
import { startDevServer } from '../server.mjs';

for (const protocol of ['h3', 'h2']) {
  test(`Vite serves modules over ${protocol} and hot-updates through WSS`, async t => {
    // Edit a disposable copy so the developer's working files are never touched.
    const directory = await mkdtemp(join(tmpdir(), 'vite-http3-'));
    const root = join(directory, 'web');
    let app;
    let browser;
    t.after(async () => {
      await browser?.close();
      await app?.close();
      await rm(directory, { recursive: true, force: true });
    });
    await cp(new URL('../web/', import.meta.url), root, { recursive: true });
    const tls = createDevTls({ directory: join(directory, 'certs') });
    app = await startDevServer({ root, port: 0, tls });
    const leaf = new X509Certificate(tls.cert);
    const { hostname } = new URL(app.url);
    assert.equal(leaf.checkHost(hostname), hostname);
    const spki = leaf.publicKey.export({ type: 'spki', format: 'der' });
    const pin = createHash('sha256').update(spki).digest('base64');
    browser = await chromium.launch({ channel: 'chromium', args: [
      `--ignore-certificate-errors-spki-list=${pin}`,
      '--host-resolver-rules=MAP localhost 127.0.0.1',
      // Permit this local QUIC certificate on the host. Only the unused port
      // is forced; the application port must be discovered through Alt-Svc.
      protocol === 'h3' ? '--origin-to-force-quic-on=localhost:1' : '--disable-quic',
    ] });
    const page = await browser.newPage();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const responses = [];
    const errors = [];
    cdp.on('Network.responseReceived', ({ response }) => responses.push(response));
    page.on('pageerror', error => errors.push(error.message));

    async function navigate() {
      const connected = page.waitForEvent('websocket', socket =>
        new URL(socket.url()).origin === app.url.replace('https:', 'wss:'),
      ).then(socket => socket.waitForEvent('framereceived', ({ payload }) =>
        JSON.parse(payload).type === 'connected',
      ));
      const [response] = await Promise.all([page.goto(app.url), connected]);
      await page.getByText('Hello from Vite', { exact: true }).waitFor();
      return response;
    }
    const first = await navigate();
    assert.match(await first.headerValue('alt-svc'), new RegExp(`h3=":${new URL(app.url).port}"`));
    assert.equal(responses.find(r => r.url === app.url + '/').protocol, 'h2');
    for (let attempt = 0; attempt < 12; attempt++) {
      if (await page.locator('#protocol').textContent() === protocol) break;
      await delay(200);
      await navigate();
    }
    assert.equal(await page.locator('#protocol').textContent(), protocol);
    assert.ok(responses.some(r => r.url === app.url + '/main.js' && r.protocol === protocol));

    const input = page.getByRole('textbox');
    await input.fill('keep this draft');
    await page.evaluate(() => { window.viteDocument = 'original'; });
    await writeFile(join(root, 'message.js'), "export const greeting = 'Edited in Vite';\n");
    await page.getByText('Edited in Vite', { exact: true }).waitFor({ timeout: 10000 });
    assert.equal(await input.inputValue(), 'keep this draft');
    assert.equal(await page.evaluate(() => window.viteDocument), 'original');
    assert.ok(responses.some(r => r.url.startsWith(app.url + '/message.js?t=') && r.protocol === protocol));
    assert.deepEqual(errors, []);
  });
}
