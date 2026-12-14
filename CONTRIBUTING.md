# Contributing to AeroDesk Pro

Thank you for your interest in contributing to **AeroDesk Pro** (`https://github.com/amr-dev-git`).

## Development Workflow

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies and start the development server:
   ```bash
   npm install
   npm run dev
   ```
3. Follow these engineering standards:
   - Keep TypeScript types strict (`npm run lint` must pass with zero errors).
   - Never hardcode fake metrics, mock telemetry, or unsupported codec claims.
   - Validate all WebSocket signaling messages and file transfer bounds in `server.ts` and `src/services/webrtc.ts`.
   - Test both desktop and mobile/touch viewports.
4. Verify production build before opening a pull request:
   ```bash
   npm run lint
   npm run build
   ```

## License

By contributing, you agree that your contributions will be licensed under the **Apache-2.0 License**.
