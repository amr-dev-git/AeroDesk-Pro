# AeroDesk Pro

**AeroDesk Pro** is an open-source, peer-to-peer WebRTC remote screen & application window streaming, remote input relay, clipboard sync, and file transfer web application.

Maintained by [@amr-dev-git](https://github.com/amr-dev-git) under the **Apache-2.0** license.

---

## Features

- **Peer-to-Peer WebRTC Media Streaming**: Stream full screens, individual OS application windows, or browser tabs using `navigator.mediaDevices.getDisplayMedia` over `RTCPeerConnection`.
- **Secure WebSocket Signaling & PIN Protection**:
  - Strict JSON schema & payload size validation (`ws` maxPayload 256 KB).
  - Optional room PINs hashed server-side with `crypto.scryptSync` + random salt and verified with `crypto.timingSafeEqual`.
  - Brute-force PIN rate limiting and server-enforced Host room permissions (`allowControl`, `allowFileTransfer`, `allowClipboard`).
- **Low-Latency Remote Input & Mobile/Android Touch Controls**:
  - Desktop mouse movement, clicks, scroll wheel, and keyboard forwarding over `RTCDataChannel`.
  - Android/mobile browser touch-to-mouse gestures (drag, tap, double-tap, long-press right-click), toggleable Virtual Trackpad, and on-screen keyboard input bar.
- **Chunked P2P File Transfer**:
  - Drag-and-drop or file picker upload over `RTCDataChannel` (with WebSocket fallback), 50 MB size validation, filename sanitization, real-time progress, cancel support, and Blob download.
- **Permission-Controlled Clipboard Sync**:
  - Bidirectional text snippet sharing with explicit browser permission handling and manual fallback.
- **Real-Time Diagnostics & Audit Logs**:
  - Live `RTCPeerConnection` & `ICE` state inspection, measured RTP bitrate/FPS/RTT stats, dynamic `RTCRtpSender.getCapabilities('video')` codec discovery, and exportable JSON event logs.
- **Browser Workspace (Virtual Desktop)**:
  - Windowed stream view with Picture-in-Picture pop-out (`requestPictureInPicture`) and explicit documentation of browser sandbox boundaries.

---

## Platform & Browser Capabilities (Truthful Scope)

| Capability | Desktop Browsers (Chrome, Edge, Firefox) | Android Mobile Browsers | Native OS Agent (Not Included) |
| --- | --- | --- | --- |
| View remote screen/window stream | Supported | Supported | Supported |
| Host/share screen or window | Supported (`getDisplayMedia`) | Not supported by mobile browsers | Supported |
| Pointer & touch control relay | Mouse & keyboard events | Touch-to-mouse, Virtual Trackpad, Soft Keyboard | Global OS cursor injection |
| File transfer & Clipboard sync | Supported | Supported | Supported |
| Unattended access / `Ctrl+Alt+Del` | Not supported in browser sandbox | Not supported | Requires native companion service |

---

## Architecture

```
+-----------------------+         WebSocket /ws          +-----------------------+
|   Host Browser PC     | <============================> |   Express + WS        |
| (getDisplayMedia +    |   join_room, PIN verify,       |   Signaling Server    |
|  RTCPeerConnection)   |   SDP offer/answer, ICE        |   (server.ts)         |
+-----------------------+                                +-----------------------+
            ^                                                        ^
            |         Direct Peer-to-Peer WebRTC (DTLS/SRTP)         |
            +--------------------------------------------------------+
                     Video/Audio Media + SCTP RTCDataChannel
                 (Remote Input, Chunked Files, Clipboard Snippets)
```

### Key Files

- `server.ts` — Express server, Vite dev/prod static serving, `/api/health`, `/api/ice-servers`, `/api/diagnostic/echo`, and validated WebSocket signaling (`/ws`).
- `src/services/signaling.ts` — WebSocket client with RTT ping, reconnect backoff, and permission/PIN messaging.
- `src/services/webrtc.ts` — `WebRTCManager` handling `getDisplayMedia`, `RTCPeerConnection`, adaptive bitrate (`setParameters`), codec detection, and chunked file transfers.
- `src/components/` — Modular React UI (`Header`, `Sidebar`, `DashboardHome`, `RemoteSessionView`, `DevicesPanel`, `FileTransferPanel`, `ClipboardPanel`, `VirtualDesktop`, `DiagnosticsPanel`, `LogsPanel`, `SettingsPanel`, `FooterBar`).

---

## Installation & Local Development

### Prerequisites

- Node.js 20+ (or Bun)
- npm / pnpm / bun

### 1. Clone & Install

```bash
git clone https://github.com/amr-dev-git/aerodesk-pro.git
cd aerodesk-pro
npm install
```

### 2. Configure Environment (Optional)

Copy `.env.example` to `.env` if you want to configure a TURN server for strict corporate NATs:

```bash
cp .env.example .env
```

Available optional server-side variables:

- `PORT` (defaults to `3000`)
- `TURN_URL`
- `TURN_USERNAME`
- `TURN_CREDENTIAL`

### 3. Run Development Server

```bash
npm run dev
```

Open `http://localhost:3000` in two browser windows or two devices on the same network (note: `getDisplayMedia` requires `localhost` or `HTTPS` in production browsers).

### 4. Type Check & Production Build

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

---

## License

Licensed under the [Apache License 2.0](./LICENSE).
