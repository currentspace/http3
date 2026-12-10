# Quickstart

To test your application against the published npm package, start with
[Test an app or SDK over HTTP/3](../examples/testing/README.md). The steps below
build the transport library from source for contributors.

## Prerequisites

- Node.js 24+
- pnpm (use the version pinned in the root `package.json`)
- Rust toolchain (for local native builds)
- OpenSSL

## Local install and build

```bash
pnpm install --frozen-lockfile
npm run build
```

## Run test suite

```bash
npm test
npm run test:interop
```

## Run browser compatibility smoke

```bash
npx playwright install --with-deps chromium firefox webkit
sudo -v
npm run test:browser:e2e
```

To check which protocol carried an upload, see the
[Playwright example](../examples/testing/README.md#test-a-browser-upload-or-vite-hot-update-with-playwright).

## Local Docker demo

Generate the demo certificate and key with `./examples/certs/generate.sh` if
the pair is missing from `examples/certs/`. Then start the service.

```bash
npm run docker:build
npm run docker:up
```

See the [Docker demo runbook](./LOCAL_DOCKER_LOADTEST.md) for certificate setup,
published TCP and UDP ports, and load tests.
