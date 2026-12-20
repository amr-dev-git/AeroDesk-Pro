<!-- AeroDesk Pro repository landing page -->

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:07111F,45:123B5D,100:06B6D4&height=190&section=header&text=AERODESK%20PRO&fontSize=42&fontColor=FFFFFF&fontAlignY=36&desc=REMOTE%20DESKTOP%20%E2%80%A2%20WINDOW%20STREAMING%20%E2%80%A2%20FILE%20TRANSFER&descSize=15&descAlignY=59" width="100%" alt="AeroDesk Pro remote desktop banner" />

<h1>🖥️ AeroDesk Pro</h1>
<h3>Connect two PCs with peer-to-peer screen streaming, remote input, and file sharing.</h3>

<p>
  <a href="https://github.com/amr-dev-git/AeroDesk-Pro"><img src="https://img.shields.io/badge/GitHub-AeroDesk%20Pro-181717?style=for-the-badge&logo=github" alt="AeroDesk Pro on GitHub" /></a>
  <img src="https://img.shields.io/badge/Open%20Source-Apache--2.0-0EA5E9?style=for-the-badge" alt="Apache 2.0 open source" />
  <img src="https://img.shields.io/badge/Streaming-WebRTC-06B6D4?style=for-the-badge&logo=webrtc" alt="WebRTC streaming" />
  <img src="https://img.shields.io/badge/Stack-React%20%2B%20TypeScript-3178C6?style=for-the-badge&logo=typescript" alt="React and TypeScript" />
</p>

<p>
  <a href="#why-aerodesk">Overview</a> •
  <a href="#features">Features</a> •
  <a href="#quick-start">Quick start</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#platform-scope">Platform scope</a>
</p>

</div>

---

## ✨ Why AeroDesk

AeroDesk Pro is an open-source browser app for sharing a screen or individual application window between PCs. WebRTC carries media and real-time data directly between peers, while a small WebSocket server handles room discovery and connection setup.

Use it to view another desktop, relay pointer and keyboard actions, exchange files, and sync clipboard snippets from one workspace.

<div align="center">
  <img src="https://github.com/amr-dev-git/AeroDesk-Pro/blob/main/public/assets/aistudio/AeroDesk_Pro_Neon_Remote_Dashboard_56588356.png?raw=true" width="100%" alt="AeroDesk Pro neon remote desktop dashboard" />
</div>

## 🚀 Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>📺 Screen and app streaming</h3>
      <p>Share a full display, browser tab, or supported application window with WebRTC peer-to-peer media.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🖱️ Remote input</h3>
      <p>Relay mouse, keyboard, scroll, and mobile touch gestures over a low-latency data channel.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📁 File transfer</h3>
      <p>Send files with chunking, progress feedback, cancellation, and filename checks.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📋 Clipboard sync</h3>
      <p>Share text snippets with explicit permission handling and a manual fallback.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔐 Room controls</h3>
      <p>Protect rooms with optional PINs and configure host permissions for control, files, and clipboard.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📊 Diagnostics</h3>
      <p>Inspect connection states, measured stream stats, codec support, and exportable session logs.</p>
    </td>
  </tr>
</table>

## 🧭 Quick start

### Requirements

- Node.js 20+ or Bun
- A modern desktop browser
- HTTPS in production for browser screen capture (localhost works for local development)

### Run locally

```bash
git clone https://github.com/amr-dev-git/AeroDesk-Pro.git
cd AeroDesk-Pro
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in two browser windows or on two devices on the same network.

### Connect two PCs

1. On the host, open **Sessions**, choose the host role, then select a display, window, or tab to share.
2. Copy the room link or room ID and optional PIN.
3. On the client, open the link or enter the room details and connect.
4. During the session, use the controls to manage input, clipboard, files, and stream settings.

## 🏗️ Architecture

```text
 Host browser  ───── WebSocket signaling ─────  Express + WS server
      │                                               │
      └────────── Direct WebRTC peer connection ──────┘
                    Media + RTCDataChannel
             input · files · clipboard · session data
```

- **Signaling server:** Express and WebSocket manage rooms, PIN checks, peer discovery, SDP, and ICE exchange.
- **Peer connection:** WebRTC carries screen media and SCTP data directly between connected browsers.
- **Frontend:** React and TypeScript provide dashboard, session, device, file, clipboard, diagnostics, and settings panels.

## 🌐 Platform scope

| Capability | Desktop browser | Android browser |
| --- | --- | --- |
| View a remote stream | Supported | Supported |
| Host a display or window | Supported where browser capture is available | Not supported by mobile browsers |
| Remote pointer and keyboard relay | Supported | Touch controls and virtual trackpad |
| File transfer and clipboard snippets | Supported | Supported |

A browser sandbox does not provide unattended OS access or global system control such as Ctrl+Alt+Del. Those features require a separate native companion service, which is not included.

## 🧰 Built with

<p>
  <img src="https://skillicons.dev/icons?i=react,ts,nodejs,vite,html,css&perline=6" alt="React, TypeScript, Node.js, Vite, HTML, and CSS" />
</p>

**Core technologies:** WebRTC · WebSocket · Express · React · TypeScript

## 📄 License

AeroDesk Pro is released under the [Apache License 2.0](./LICENSE).

## 🤝 Maintainer

Created and maintained by [@amr-dev-git](https://github.com/amr-dev-git).

<div align="center">

**Connect clearly. Share securely. Keep work moving.**

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:06B6D4,50:123B5D,100:07111F&height=100&section=footer" width="100%" alt="AeroDesk Pro footer banner" />

</div>
