# Hono Example

Run a Hono application over HTTP/3 using `serveFetch`. The workspace targets
Hono 4.13.24. On December 9, 2026 the same example also passed greeting,
route-parameter, and POST echo requests over HTTP/3 with Hono 5.0.0 on
Node 24.24.0, macOS arm64.

## Setup

```bash
pnpm install --frozen-lockfile
pnpm run build
./examples/certs/generate.sh
```

## Run

```bash
node examples/hono/server.ts
```

## Test

```bash
node examples/raw-api/client.ts localhost:4433 /
node examples/raw-api/client.ts localhost:4433 /json
node examples/raw-api/client.ts localhost:4433 /hello/world
```
