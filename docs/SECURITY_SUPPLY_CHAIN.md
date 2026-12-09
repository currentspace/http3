# Security And Supply-Chain Controls

## CI Controls

- Independent pnpm and Rust audit jobs. The workspace npm advisory check fails at high severity. Rust runs both cargo-audit and cargo-deny.
- Dependency review on pull requests
- CodeQL static analysis
- A separate SBOM job produces CycloneDX inventories from the pnpm lock and a Syft source scan, annotated with the resolved Cargo and native source versions.
- Lint + typecheck gate
- Browser compatibility smoke (Chromium, Firefox, and WebKit)
- Rust clippy gate

## Release Controls

- Required checks before publish:
  - full tests
  - interop lanes
  - concurrency gate
  - install smoke from packed tarball
- npm provenance enabled during publish

## Runtime Controls

- Default `allowHTTP1: false`
- TLS key/cert from secret management flow only
- No plaintext fallback listeners in production
- Principle of least privilege IAM for task role

## Secrets Handling

- Never commit PEM material or secret JSON
- Use scoped IAM permissions (`secretsmanager:GetSecretValue` to specific ARNs)
- Rotate credentials and certs on a fixed schedule
