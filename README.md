# ATLAS — Cross-Platform Floating AI Co-Pilot

A compact, always-on-top AI co-pilot for **Windows**, **macOS**, and **Chromebook / Linux** powered by `@google/genai`, Node.js/TypeScript, WebSockets, Document Picture-in-Picture, PWA, and Electron.

---

## Key Features

- **Compact Floating HUD & Collapsible Drawer**: Sleek ~348px translucent glassmorphism widget with an interactive voice orb, waveform visualizer, quick directive input, and a smooth drawer for conversation feed, dynamic OS hardware controls, custom skills, and settings.
- **Pop-Out Mini Window (Document Picture-in-Picture)**: Keeps an interactive Atlas orb floating above browser tabs and other desktop apps on Windows, macOS, and Chromebook.
- **Cross-Platform Local Bridge (`http://127.0.0.1:8765`)**: Consolidated directly inside `server.ts` using `src/services/osControl.ts` — no separate Python agent setup required.
  - **Windows (`win32`)**: PowerShell / native controls for volume, display brightness, lock/sleep, window focus/snap, app launch allowlist, and Downloads/Desktop/Documents organization.
  - **macOS (`darwin`)**: AppleScript (`osascript`), `pmset`, and `open -a` for volume, lock/sleep, window activation, app launch, and file organization.
  - **Chromebook / Linux (`linux` / ChromeOS)**: Automatically hides unsupported hardware sliders and preserves `~/Downloads` organization, browser actions, telemetry, email confirmation gate, and cloud workflows.
- **Security Controls**:
  - `Origin` allowlist + cryptographic session token (`ATLAS_BRIDGE_TOKEN`) enforced on HTTP & WebSocket endpoints on port `8765`.
  - Configurable **Security PIN Gate** protecting outbound emails, mutating terminal commands, and file modifications.
  - Full-duplex `"Atlas"` wake-word voice engine with `"shut up"` / `"mic on"` mute control and pitch-based (`Sir` / `Madam`) detection.

---

## Quick Start (Windows, macOS & Linux/Chromebook)

### 1. Prerequisites
- **Node.js 20+** and **npm** (or **bun**)
- Copy `.env.example` to `.env` (or `atlas_memory.example.json` to `atlas_memory.json` if customizing defaults) and set `GEMINI_API_KEY`.

### 2. Run the Floating HUD + Consolidated Local Bridge
```bash
npm install
npm run dev
```
This starts:
- **Floating HUD Web App & API**: `http://localhost:3000`
- **Authenticated Local OS Bridge (HTTP + WebSocket)**: `http://127.0.0.1:8765`

### 3. Always-On-Top Modes

#### Chromebook (PWA + Document Picture-in-Picture)
1. Open `http://localhost:3000` in Chrome on ChromeOS.
2. Click **Install App** in the Atlas header (or Chrome's address bar install icon) to install Atlas as a standalone Chromebook app.
3. Click the **Pop-Out Mini Window (PiP)** button to keep the floating Atlas orb pinned above Chrome tabs and Android/Linux apps.

#### Windows & macOS (Frameless Transparent Electron Window)
Install Electron locally once (`npm install -D electron`) and launch:
```bash
npm run electron
```
Atlas opens as a frameless, transparent, always-on-top floating overlay. Press **`Alt+Shift+A`** anytime to toggle visibility.

---

## Production Build & Typecheck

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```
