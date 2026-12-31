# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `4.0.x` | Yes |
| `3.0.x` | Yes |
| `< 3.0.0` | No |

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through [GitHub Security Advisories](https://github.com/bhatiaayan30/ClaudeVault/security/advisories/new). Include:

- A clear description of the issue and potential impact.
- Steps to reproduce (browser, version, OS, and target build such as `chromium`, `firefox`, `safari`, or `orion`).
- A sanitized proof of concept if applicable (**never** include real session cookies or private `claude.ai` conversations).

If you prefer, you can also sanitize raw captures with `pnpm fixture:sanitize` before sharing reproduction data.

## Security model

Claude Vault runs entirely inside the browser with no backend server, telemetry, or external network requests:

- Network access is restricted to `https://claude.ai/*` using the user's existing session.
- Page-world bridge messages (`extension/src/lib/bridge.ts`) are re-validated in the isolated content script before storage.
- Exported HTML forbids scripts via a strict `<meta>` CSP and escapes conversation content; unsafe link schemes are stripped; CSV/Notion cells neutralize formula prefixes; RTF and Markdown destinations are escaped.
- Optional attachment fetching is off by default, limited to same-origin `https://claude.ai/*` URLs, and capped at 10 MB per file / 50 MB per export.
- Vault ZIP imports reject path traversal and enforce entry-count and decompression size limits; inline previews render inside `<iframe sandbox="">`.
- Production extension bundles are intentionally left unminified (`minify: false`) so anyone can audit them.

See the [Privacy policy](../docs/policies/privacy.md) for full details on permissions and local storage.
