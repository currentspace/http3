# Deployment Examples

## AWS ECS/Fargate dual-listener mode

- Use `deploy/ecs/task-definition.template.json`.
- Use `deploy/ecs/nlb-dual-443.template.yaml` for UDP/TCP 443.
- Run readiness endpoint on port `8080`.
- Build/push container image: `bash scripts/build-push-ecr.sh <region> <account-id> <tag>`.
- Prefer `runtimeMode: 'portable'` unless your environment explicitly allows the
  Linux fast path.

## AWS EC2 QUIC-LB mode

- Use `deploy/ecs/nlb-tcp-quic-443.template.yaml`.
- Enable app options:
  - `quicLb: true`
  - `serverId: <8-byte-id>`
- Register each target with matching `QuicServerId`.
- `runtimeMode: 'fast'` is appropriate when the host/kernel policy allows
  `io_uring`.

## Container runtime recommendations

- Ordinary Docker/Kubernetes container: `runtimeMode: 'portable'`
- Native Linux or seccomp-unconfined container: `runtimeMode: 'fast'` or `auto`
- Mixed fleets: `runtimeMode: 'auto'` with `fallbackPolicy: 'warn-and-fallback'`
- Explicit compatibility-first services: `runtimeMode: 'portable'` with `fallbackPolicy: 'error'`

## Post-deploy checks

Run the two transport checks against a public HTTPS route that should return
200. Set `STAGING_URL` to the full URL. The script verifies the certificate and
reports the negotiated HTTP version and status on both UDP and TCP. A CDN URL
tests the connection to the edge. For the readiness probes, set `TASK_IP` to
the task's private address and run them from inside the VPC.

```bash
sh examples/testing/check-route.sh "$STAGING_URL"
curl -sf "http://${TASK_IP}:8080/healthz"
curl -sf "http://${TASK_IP}:8080/readyz"
```

See the [GitHub Actions example and origin checks](../examples/testing/README.md#check-a-staging-or-cdn-route-after-deployment).

