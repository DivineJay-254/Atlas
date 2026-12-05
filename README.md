# ATLAS - Autonomous Windows Desktop AI Co-Pilot
> Full-system Windows AI workstation co-pilot powered by Google AI Studio, `@google/genai` (Node.js & Python SDKs), Playwright browser automation, Gmail/SMTP integration, hardware/window orchestration, and full-duplex wake-word voice control.

---

## ⚡ Architecture Overview

1. **Full-Duplex Always-On Voice & Wake-Word (`"Atlas"`)** with immediate speech barge-in interruption and pitch-based (`Sir`/`Madam`) detection.
2. **Browser & Media Automation** (`browser_control`, `play_youtube_music`, `media_control`) using `webbrowser`, Playwright, and `pyautogui` media keys.
3. **Autonomous Email Management** (`email_assistant`) via Gmail API (`google-api-python-client`) or IMAP/SMTP with a mandatory confirmation gate before sending.
4. **Complete Laptop & Window Orchestration** (`os_control`) for launching/snapping/closing apps (`pygetwindow`), brightness (`screen-brightness-control`), volume (`pycaw`), lock/sleep, Wi-Fi/Bluetooth toggles, and file organization in Desktop/Documents/Downloads.
5. **Composite Workflow Protocols (`run_protocol`) & FastAPI/WebSocket Bridge** (`http://localhost:8765`) linking the React HUD directly to `atlas_desktop_agent.py`.

---

## 🚀 Quick Start on Windows

```bash
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt
playwright install chromium
python launch_atlas.py
```

Or run the standalone FastAPI/WebSocket bridge directly so the web HUD connects to your laptop on port `8765`:
```bash
python atlas_desktop_agent.py
```
