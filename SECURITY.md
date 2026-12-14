# Security Policy

## Supported Versions

Security updates are maintained on the active `main` branch of AeroDesk Pro (`https://github.com/amr-dev-git`).

## Security Controls Implemented

- **WebSocket Signaling Validation**: All incoming JSON payloads on `/ws` are capped at 256 KB, checked against an explicit message type allowlist, and sanitized for room IDs (`^[A-Za-z0-9_-]{3,32}$`) and peer metadata.
- **Session PIN Protection**: Optional Host PINs are salted and hashed on the server using `crypto.scryptSync` and verified via constant-time comparison (`crypto.timingSafeEqual`). Failed PIN attempts are rate-limited.
- **Permission Enforcement**: Host-configured flags (`allowControl`, `allowFileTransfer`, `allowClipboard`) are enforced both on the signaling server and on the receiving peer.
- **File Transfer Safeguards**: Filenames are sanitized against path traversal characters and capped at 50 MB per transfer.
- **Secret Isolation**: Optional TURN credentials (`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`) are read strictly from server-side environment variables and never exposed in client source bundles.

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories at `https://github.com/amr-dev-git` rather than opening a public issue. Include steps to reproduce and potential impact.
