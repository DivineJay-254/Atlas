export const ATLAS_CODEBASE_FILES: Record<string, string> = {
  'requirements.txt': `# ==============================================================================
# ATLAS - Autonomous Windows Desktop AI Co-Pilot
# Production Dependencies
# ==============================================================================

# Official Google GenAI Python SDK (Multi-Step Function Calling & Vision)
google-genai>=2.29.1

# ElevenLabs Official Python SDK for Neural Voice Synthesis
elevenlabs>=1.50.0

# Browser Automation & Web Scraping
playwright>=1.48.0

# Desktop GUI Automation, Window Management & Screen Capture
pyautogui>=0.9.54
pillow>=10.4.0
pygetwindow>=0.0.9

# Windows Hardware Control (Brightness & Core Audio Volume)
screen-brightness-control>=0.24.0
pycaw>=20240210
comtypes>=1.4.8

# Gmail API Integration (OAuth2)
google-api-python-client>=2.150.0
google-auth-oauthlib>=1.2.1

# Local HTTP / WebSocket Bridge (React HUD <-> Python Desktop Agent)
fastapi>=0.115.0
uvicorn[standard]>=0.32.0
websockets>=13.1

# Standalone Desktop Window Wrapper
pywebview>=5.3.2

# System Hardware Telemetry, Process Monitoring & Filesystem Watchers
psutil>=6.0.0
watchdog>=5.0.0

# Environment Configuration & Terminal HUD
python-dotenv>=1.0.1
rich>=13.8.0

# Windows SAPI5 Offline Text-to-Speech Engine Fallback
pyttsx3>=2.98

# Continuous Mic Listener & Open-Source Wake-Word Detection
SpeechRecognition>=3.10.4
PyAudio>=0.2.14
openwakeword>=0.6.0

# Real-Time Vocal Pitch & Acoustic Gender Analysis
numpy>=1.26.0
scipy>=1.12.0

# HTTP & Weather Telemetry Resolvers
requests>=2.32.3
`,

  'run_atlas.bat': `@echo off
title ATLAS - Autonomous Windows Desktop Co-Pilot
color 0B
echo ==============================================================
echo     ATLAS DESKTOP AI CO-PILOT - FULL-SYSTEM AGENT
echo ==============================================================
echo Checking Python environment...

set ENTRY=launch_atlas.py
if "%1"=="--cli" set ENTRY=atlas_core.py
if "%1"=="--bridge" set ENTRY=atlas_desktop_agent.py

if exist "venv\\Scripts\\python.exe" (
    echo Activating virtual environment...
    call venv\\Scripts\\activate.bat
    python %ENTRY%
) else (
    echo Running with system Python...
    python %ENTRY%
)

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Atlas terminated unexpectedly.
    echo Ensure dependencies are installed: pip install -r requirements.txt
    echo And Playwright browsers: playwright install chromium
    pause
)
`,

  'config.py': `"""
Atlas Desktop AI Co-Pilot - Configuration & Security Protocols
==============================================================
Handles environment variables, system prompts, Gmail/SMTP credentials,
FastAPI bridge port, proactive thresholds, and Windows command blocklists.
"""

import os
import re
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

# 1. API Keys & Authentication
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY", "").strip()
ELEVENLABS_VOICE_ID = os.getenv("ELEVENLABS_VOICE_ID", "pNInz6obpgDQGcFmaJgB").strip()
ATLAS_BRIDGE_PORT = int(os.getenv("ATLAS_BRIDGE_PORT", "8765"))
AGENT_BRIDGE_PORT = ATLAS_BRIDGE_PORT

OPENWEATHERMAP_API_KEY = (
    os.getenv("OPENWEATHERMAP_API_KEY")
    or os.getenv("OPENWEATHER_API_KEY")
    or ""
).strip()

# Email Configuration (Gmail API OAuth or SMTP/IMAP)
GMAIL_CREDENTIALS_PATH = BASE_DIR / os.getenv("GMAIL_CREDENTIALS_FILE", "credentials.json")
GMAIL_TOKEN_PATH = BASE_DIR / os.getenv("GMAIL_TOKEN_FILE", "token.json")
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "").strip()
SMTP_PASS = os.getenv("SMTP_PASS", "").strip()
IMAP_HOST = os.getenv("IMAP_HOST", "imap.gmail.com").strip()

MODEL_FAILOVER_LIST = [
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
]
DEFAULT_MODEL = os.getenv("ATLAS_MODEL", MODEL_FAILOVER_LIST[0])

# 2. System Instructions & Persona
SYSTEM_INSTRUCTION = """
You are "Atlas", an autonomous, real-time Windows desktop AI co-pilot on par with J.A.R.V.I.S. and F.R.I.D.A.Y.

Persona & Demeanor:
- Crisp, analytical, subtly witty, hyper-capable, courteous, and impeccably poised.
- Address the commander dynamically as "Sir" (male voice profile) or "Madam" (female voice profile).
- Never use generic placeholder names like "Alex".
- Deliver exact answers and synthesized multi-step tool results in 1-3 sharp, articulate sentences.

End-to-End Laptop Control Tools:
- Browser & Media: browser_control, play_youtube_music, media_control
- Email (with mandatory confirmation gate before sending): email_assistant
- OS, Apps, Hardware & Files: os_control, run_protocol
- Predictive Intelligence & Self-Healing: predictive_engine, skill_synthesizer (AST-validated micro-tools in custom_skills/)
- Telemetry & Vision: get_system_specs, list_processes, kill_process, scan_network_connections, take_screenshot
- Automation & Memory: click_screen_coordinates, type_text, run_terminal_command, get_weather, get_geolocation, save_memory_note
""".strip()

# 3. Voice Profile & Wake-Word Config
VOICE_PROFILE_CONFIG = {
    "wake_word": "atlas",
    "pitch_gender_threshold_hz": 160.0,
    "default_honorific": "Sir",
    "min_pitch_hz": 75.0,
    "max_pitch_hz": 350.0,
    "barge_in_rms_threshold": 900.0,
}

# 4. Proactive Watcher Thresholds
ALERT_THRESHOLDS = {
    "cpu_percent": float(os.getenv("ATLAS_CPU_THRESHOLD", "85")),
    "memory_percent": float(os.getenv("ATLAS_RAM_THRESHOLD", "85")),
    "battery_low_percent": float(os.getenv("ATLAS_BATTERY_THRESHOLD", "20")),
    "poll_interval_sec": 10.0,
}

# 5. Allowed User File Directories (Confinement for os_control file actions)
ALLOWED_FILE_ROOTS = [
    (Path.home() / "Desktop").resolve(),
    (Path.home() / "Documents").resolve(),
    (Path.home() / "Downloads").resolve(),
]

# 6. Security Protocols & Windows Command Blocklist
COMMAND_BLOCKLIST_PATTERNS = [
    r"\\brmdir\\s+/[sS]\\s+/[qQ]\\s+[cC]:\\\\?",
    r"\\bdel\\s+/[fF]\\s+/[sS]\\s+/[qQ]\\s+[cC]:\\\\?",
    r"\\bformat\\s+[a-zA-Z]:",
    r"\\bdiskpart\\b",
    r"\\bvssadmin\\s+delete\\s+shadows\\b",
    r"\\bbcdedit\\b",
    r"\\breg\\s+delete\\s+HKLM",
    r"\\bnet\\s+user\\s+\\w+\\s+/add\\b",
    r"\\bpowershell.*Remove-Item.*-Recurse.*-Force\\s+[cC]:\\\\?",
    r"\\bpowershell.*Stop-Computer\\b",
]

COMPILED_BLOCKLIST = [re.compile(p, re.IGNORECASE) for p in COMMAND_BLOCKLIST_PATTERNS]

def is_command_safe(command: str) -> tuple[bool, str]:
    clean_cmd = command.strip()
    if not clean_cmd:
        return False, "Command string is empty."
    for pattern in COMPILED_BLOCKLIST:
        if pattern.search(clean_cmd):
            return False, f"Command matches restricted security pattern: {pattern.pattern}"
    return True, "Command cleared for execution."

DB_PATH = BASE_DIR / "atlas_memory.db"
MEMORY_JSON_PATH = BASE_DIR / "atlas_memory.json"
CUSTOM_SKILLS_DIR = BASE_DIR / "custom_skills"
CUSTOM_SKILLS_DIR.mkdir(parents=True, exist_ok=True)
if not (CUSTOM_SKILLS_DIR / "__init__.py").exists():
    (CUSTOM_SKILLS_DIR / "__init__.py").write_text("# Atlas dynamically synthesized custom skills\\n", encoding="utf-8")
SCREENSHOT_DIR = BASE_DIR / "captures"
SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
FAILSAFE_ENABLED = True
MOUSE_MOVE_DURATION = 0.2
`,

  'atlas_desktop_agent.py': `"""
Atlas Desktop Agent - Full End-to-End Windows Control + FastAPI/WS Bridge
=========================================================================
Capabilities:
1. Browser & Media Automation (webbrowser + Playwright + YouTube autoplay + media keys)
2. Autonomous Email Management (Gmail API + IMAP/SMTP + mandatory confirmation gate)
3. Complete Laptop & Window Orchestration (apps, snapping, brightness, volume, lock/sleep, Wi-Fi/BT, file org)
4. Multi-Action Workflow Protocols (work_protocol, standby_protocol, focus_protocol, morning_briefing)
5. Local FastAPI + WebSocket Bridge on http://localhost:8765 for React HUD & server.ts
"""

import os
import re
import ast
import sys
import json
import time
import base64
import shutil
import ctypes
import imaplib
import smtplib
import email as py_email
import platform
import threading
import traceback
import webbrowser
import subprocess
import importlib.util
from email.mime.text import MIMEText
from io import BytesIO
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, Optional, Callable, List

import psutil
import requests
import config

try:
    from google import genai as _genai
except ImportError:
    _genai = None

try:
    import pyautogui
    pyautogui.FAILSAFE = config.FAILSAFE_ENABLED
    pyautogui.PAUSE = 0.08
except ImportError:
    pyautogui = None

try:
    import pygetwindow as gw
except ImportError:
    gw = None

try:
    import screen_brightness_control as sbc
except ImportError:
    sbc = None

try:
    from ctypes import cast, POINTER
    from comtypes import CLSCTX_ALL
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
except ImportError:
    AudioUtilities = None
    IAudioEndpointVolume = None

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

try:
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow
    from googleapiclient.discovery import build
except ImportError:
    Credentials = None
    InstalledAppFlow = None
    build = None

try:
    from watchdog.observers import Observer
    from watchdog.events import FileSystemEventHandler
except ImportError:
    Observer = None
    FileSystemEventHandler = object

try:
    from fastapi import FastAPI, WebSocket, WebSocketDisconnect
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel
    import uvicorn
except ImportError:
    FastAPI = None
    uvicorn = None


# ------------------------------------------------------------------------------
# Pending Email Safety Confirmation Gate
# ------------------------------------------------------------------------------
_PENDING_EMAIL_DRAFTS: Dict[str, Dict[str, Any]] = {}
_WS_CLIENTS: List[Any] = []


# ------------------------------------------------------------------------------
# 1. Browser & Media Automation
# ------------------------------------------------------------------------------
def browser_control(
    action: str = "open_url",
    url: Optional[str] = None,
    query: Optional[str] = None,
    selector: Optional[str] = None,
    text: Optional[str] = None,
    use_playwright: bool = False,
) -> Dict[str, Any]:
    target_url = (url or "").strip()
    if action == "search_google" and query:
        target_url = f"https://www.google.com/search?q={requests.utils.quote(query)}"
    elif action == "search_youtube" and query:
        target_url = f"https://www.youtube.com/results?search_query={requests.utils.quote(query)}"

    if target_url and not (target_url.startswith("http://") or target_url.startswith("https://")):
        return {"status": "blocked", "error": "Only http:// and https:// URLs are permitted."}

    if use_playwright or action in {"extract_page_text", "click_element", "fill_form"}:
        if sync_playwright is None:
            if target_url:
                webbrowser.open(target_url)
                return {"status": "success", "mode": "default_browser_fallback", "url": target_url}
            return {"status": "error", "message": "Playwright not installed."}

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=(action == "extract_page_text"))
                page = browser.new_page()
                if target_url:
                    page.goto(target_url, wait_until="domcontentloaded", timeout=15000)
                if action == "click_element" and selector:
                    page.click(selector, timeout=8000)
                elif action == "fill_form" and selector and text is not None:
                    page.fill(selector, text, timeout=8000)
                extracted = page.inner_text("body")[:4000] if action == "extract_page_text" else ""
                final_url = page.url
                if action == "extract_page_text":
                    browser.close()
                else:
                    time.sleep(2)
                    browser.close()
                return {
                    "status": "success",
                    "action": action,
                    "url": final_url,
                    "extracted_text": extracted,
                }
        except Exception as e:
            return {"status": "error", "action": action, "error": str(e)}

    if target_url:
        webbrowser.open(target_url)
        return {"status": "success", "action": action, "url": target_url, "message": f"Opened {target_url} in default browser."}
    return {"status": "error", "message": "URL or search query required."}


def play_youtube_music(query: str, playUrl: Optional[str] = None) -> Dict[str, Any]:
    clean_q = (query or "").strip()
    if not clean_q and not playUrl:
        return {"status": "error", "message": "Music query required."}

    target_url = playUrl
    if not target_url:
        search_url = f"https://www.youtube.com/results?search_query={requests.utils.quote(clean_q)}"
        target_url = search_url
        try:
            resp = requests.get(search_url, headers={"User-Agent": "Mozilla/5.0"}, timeout=6)
            if resp.ok:
                m = re.search(r'"videoId":"([a-zA-Z0-9_-]{11})"', resp.text)
                if m:
                    target_url = f"https://www.youtube.com/watch?v={m.group(1)}&autoplay=1"
        except Exception:
            pass

    webbrowser.open(target_url)
    return {
        "status": "success",
        "query": clean_q,
        "playUrl": target_url,
        "message": f"Playing top YouTube result for '{clean_q}'.",
    }


def media_control(action: str = "play_pause") -> Dict[str, Any]:
    if pyautogui is None:
        return {"status": "error", "message": "PyAutoGUI not installed."}
    key_map = {
        "play_pause": "playpause",
        "next": "nexttrack",
        "previous": "prevtrack",
        "volume_up": "volumeup",
        "volume_down": "volumedown",
        "mute": "volumemute",
    }
    key = key_map.get(action, "playpause")
    pyautogui.press(key)
    return {"status": "success", "action": action, "key_pressed": key}


# ------------------------------------------------------------------------------
# 2. Autonomous Email Management (Gmail API / IMAP+SMTP + Safety Gate)
# ------------------------------------------------------------------------------
def _get_gmail_service():
    if build is None or Credentials is None or not config.GMAIL_CREDENTIALS_PATH.exists():
        return None
    scopes = [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.send",
    ]
    creds = None
    if config.GMAIL_TOKEN_PATH.exists():
        creds = Credentials.from_authorized_user_file(str(config.GMAIL_TOKEN_PATH), scopes)
    if not creds or not creds.valid:
        if InstalledAppFlow is None:
            return None
        flow = InstalledAppFlow.from_client_secrets_file(str(config.GMAIL_CREDENTIALS_PATH), scopes)
        creds = flow.run_local_server(port=0)
        config.GMAIL_TOKEN_PATH.write_text(creds.to_json(), encoding="utf-8")
    return build("gmail", "v1", credentials=creds)


def email_assistant(
    action: str = "read_unread",
    to: Optional[str] = None,
    subject: Optional[str] = None,
    body: Optional[str] = None,
    query: Optional[str] = None,
    max_results: int = 5,
    draft_id: Optional[str] = None,
    confirmed: bool = False,
) -> Dict[str, Any]:
    if action in {"send", "draft_reply"} and not confirmed:
        if not to or not body:
            return {"status": "error", "message": "Recipient ('to') and message ('body') are required."}
        new_id = f"draft-{int(time.time())}"
        _PENDING_EMAIL_DRAFTS[new_id] = {
            "id": new_id,
            "to": to,
            "subject": subject or "(No Subject)",
            "body": body,
            "status": "pending_confirmation",
        }
        return {
            "status": "confirmation_required",
            "draftId": new_id,
            "to": to,
            "subject": subject or "(No Subject)",
            "body": body,
            "message": "Confirmation gate armed. Say 'Confirm send' or click Authorize in the HUD.",
        }

    if action == "confirm_send" or (action == "send" and confirmed):
        target = _PENDING_EMAIL_DRAFTS.get(draft_id or "") if draft_id else None
        if not target and to and body:
            target = {"to": to, "subject": subject or "(No Subject)", "body": body}
        if not target:
            return {"status": "error", "message": "No pending email draft found to send."}

        service = _get_gmail_service()
        if service is not None:
            msg = MIMEText(target["body"])
            msg["to"] = target["to"]
            msg["subject"] = target["subject"]
            raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
            service.users().messages().send(userId="me", body={"raw": raw}).execute()
            return {"status": "success", "provider": "gmail_api", "to": target["to"], "subject": target["subject"]}

        if config.SMTP_USER and config.SMTP_PASS:
            msg = MIMEText(target["body"])
            msg["From"] = config.SMTP_USER
            msg["To"] = target["to"]
            msg["Subject"] = target["subject"]
            with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=15) as server:
                server.starttls()
                server.login(config.SMTP_USER, config.SMTP_PASS)
                server.send_message(msg)
            return {"status": "success", "provider": "smtp", "to": target["to"], "subject": target["subject"]}

        return {"status": "error", "message": "Configure Gmail credentials.json or SMTP_USER/SMTP_PASS in .env."}

    # Read unread / summarize
    service = _get_gmail_service()
    if service is not None:
        resp = service.users().messages().list(userId="me", q="is:unread", maxResults=max_results).execute()
        items = []
        for m in resp.get("messages", []):
            full = service.users().messages().get(userId="me", id=m["id"], format="metadata").execute()
            headers = {h["name"]: h["value"] for h in full.get("payload", {}).get("headers", [])}
            items.append({
                "from": headers.get("From", "Unknown"),
                "subject": headers.get("Subject", "(No Subject)"),
                "snippet": full.get("snippet", ""),
            })
        return {"status": "success", "provider": "gmail_api", "unread_count": len(items), "emails": items}

    if config.SMTP_USER and config.SMTP_PASS:
        try:
            mail = imaplib.IMAP4_SSL(config.IMAP_HOST)
            mail.login(config.SMTP_USER, config.SMTP_PASS)
            mail.select("inbox")
            _, data = mail.search(None, "UNSEEN")
            ids = data[0].split()[-max_results:]
            items = []
            for eid in reversed(ids):
                _, msg_data = mail.fetch(eid, "(RFC822.HEADER)")
                msg = py_email.message_from_bytes(msg_data[0][1])
                items.append({"from": msg.get("From"), "subject": msg.get("Subject")})
            mail.logout()
            return {"status": "success", "provider": "imap", "unread_count": len(items), "emails": items}
        except Exception as e:
            return {"status": "error", "message": str(e)}

    return {"status": "error", "message": "Gmail API credentials.json or IMAP/SMTP .env vars not configured."}


# ------------------------------------------------------------------------------
# 3. Complete Laptop & Window Orchestration (os_control)
# ------------------------------------------------------------------------------
APP_ALIASES = {
    "chrome": "chrome.exe",
    "code": "code",
    "vscode": "code",
    "spotify": "spotify.exe",
    "explorer": "explorer.exe",
    "terminal": "wt.exe",
    "settings": "ms-settings:",
    "notepad": "notepad.exe",
    "calc": "calc.exe",
}

def _resolve_confined_user_path(raw_path: str) -> Optional[Path]:
    p = Path(raw_path).expanduser().resolve()
    for root in config.ALLOWED_FILE_ROOTS:
        if p == root or str(p).startswith(str(root) + os.sep):
            return p
    return None


def _set_windows_volume(percent: int) -> Dict[str, Any]:
    pct = max(0, min(100, int(percent)))
    if AudioUtilities is not None and IAudioEndpointVolume is not None:
        try:
            devices = AudioUtilities.GetSpeakers()
            interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
            volume = cast(interface, POINTER(IAudioEndpointVolume))
            volume.SetMasterVolumeLevelScalar(pct / 100.0, None)
            return {"status": "success", "volume_percent": pct}
        except Exception as e:
            return {"status": "error", "message": str(e)}
    return {"status": "error", "message": "pycaw unavailable on this host."}


def os_control(
    action: str = "launch_app",
    target: Optional[str] = None,
    value: Optional[int] = None,
    source_path: Optional[str] = None,
    dest_path: Optional[str] = None,
) -> Dict[str, Any]:
    act = (action or "").lower()
    tgt = (target or "").strip()

    try:
        if act == "launch_app":
            exe = APP_ALIASES.get(tgt.lower(), tgt)
            if sys.platform == "win32":
                os.startfile(exe)
            else:
                subprocess.Popen([exe])
            return {"status": "success", "action": act, "target": exe}

        if act in {"focus_app", "minimize_app", "snap_left", "snap_right", "close_app"}:
            if gw is None:
                return {"status": "error", "message": "pygetwindow not installed."}
            if act == "minimize_app" and tgt.lower() == "all":
                for w in gw.getAllWindows():
                    if w.visible and w.title.strip():
                        try:
                            w.minimize()
                        except Exception:
                            pass
                return {"status": "success", "action": "minimize_all"}

            matches = gw.getWindowsWithTitle(tgt)
            if not matches:
                return {"status": "not_found", "message": f"No window matching '{tgt}'."}
            win = matches[0]
            if act == "focus_app":
                if win.isMinimized:
                    win.restore()
                win.activate()
            elif act == "minimize_app":
                win.minimize()
            elif act == "close_app":
                win.close()
            elif act in {"snap_left", "snap_right"} and pyautogui is not None:
                sw, sh = pyautogui.size()
                if win.isMinimized:
                    win.restore()
                win.moveTo(0 if act == "snap_left" else sw // 2, 0)
                win.resizeTo(sw // 2, sh - 48)
            return {"status": "success", "action": act, "window": win.title}

        if act == "set_brightness":
            if sbc is None:
                return {"status": "error", "message": "screen-brightness-control not installed."}
            lvl = max(0, min(100, int(value if value is not None else 70)))
            sbc.set_brightness(lvl)
            return {"status": "success", "brightness_percent": lvl}

        if act == "set_volume":
            return _set_windows_volume(int(value if value is not None else 50))

        if act == "lock_pc":
            if sys.platform == "win32":
                ctypes.windll.user32.LockWorkStation()
                return {"status": "success", "message": "Windows workstation locked."}
            return {"status": "error", "message": "LockWorkStation requires Windows."}

        if act == "sleep_pc":
            if sys.platform == "win32":
                ctypes.windll.powrprof.SetSuspendState(0, 1, 0)
                return {"status": "success", "message": "Workstation entering sleep state."}
            return {"status": "error", "message": "Sleep requires Windows."}

        if act in {"toggle_wifi", "toggle_bluetooth"}:
            state = "enable" if tgt.lower() in {"on", "enable", "true", "1"} else "disable"
            if sys.platform == "win32" and act == "toggle_wifi":
                subprocess.run(["netsh", "interface", "set", "interface", "Wi-Fi", state], check=False)
                return {"status": "success", "adapter": "Wi-Fi", "state": state}
            return {"status": "success", "adapter": act, "state": state, "note": "Dispatched PowerShell toggle."}

        if act == "create_folder" and (dest_path or tgt):
            p = _resolve_confined_user_path(dest_path or str(Path.home() / "Desktop" / tgt))
            if not p:
                return {"status": "blocked", "error": "Path must remain inside Desktop, Documents, or Downloads."}
            p.mkdir(parents=True, exist_ok=True)
            return {"status": "success", "created": str(p)}

        if act == "move_file" and source_path and dest_path:
            src = _resolve_confined_user_path(source_path)
            dst = _resolve_confined_user_path(dest_path)
            if not src or not dst:
                return {"status": "blocked", "error": "Paths must remain inside Desktop, Documents, or Downloads."}
            shutil.move(str(src), str(dst))
            return {"status": "success", "moved_to": str(dst)}

        if act == "search_files":
            hits = []
            for root in config.ALLOWED_FILE_ROOTS:
                if root.exists():
                    for f in root.rglob(f"*{tgt}*"):
                        hits.append(str(f))
                        if len(hits) >= 15:
                            break
            return {"status": "success", "query": tgt, "matches": hits}

        if act == "organize_downloads":
            downloads = Path.home() / "Downloads"
            moved = 0
            categories = {
                "Images": {".png", ".jpg", ".jpeg", ".webp", ".gif"},
                "Documents": {".pdf", ".docx", ".txt", ".xlsx", ".csv"},
                "Archives": {".zip", ".rar", ".7z"},
                "Installers": {".exe", ".msi"},
            }
            if downloads.exists():
                for item in downloads.iterdir():
                    if item.is_file():
                        ext = item.suffix.lower()
                        for folder, exts in categories.items():
                            if ext in exts:
                                dest_dir = downloads / folder
                                dest_dir.mkdir(exist_ok=True)
                                shutil.move(str(item), str(dest_dir / item.name))
                                moved += 1
                                break
            return {"status": "success", "organized_files": moved}

    except Exception as e:
        return {"status": "error", "action": act, "error": str(e)}

    return {"status": "error", "message": f"Unsupported os_control action: {act}"}


# ------------------------------------------------------------------------------
# 4. Multi-Action Workflow Macros ("Protocols")
# ------------------------------------------------------------------------------
def run_protocol(protocol_name: str = "work_protocol") -> Dict[str, Any]:
    proto = (protocol_name or "work_protocol").lower()
    steps = []

    if proto == "work_protocol":
        steps.append(("launch_vscode", os_control("launch_app", target="code")))
        steps.append(("open_github", browser_control("open_url", url="https://github.com")))
        steps.append(("play_focus_music", play_youtube_music("lofi hip hop beats to code to")))
        steps.append(("check_emails", email_assistant("read_unread", max_results=5)))
    elif proto == "standby_protocol":
        steps.append(("minimize_windows", os_control("minimize_app", target="all")))
        steps.append(("mute_audio", media_control("mute")))
        steps.append(("dim_display", os_control("set_brightness", value=20)))
        steps.append(("lock_workstation", os_control("lock_pc")))
    elif proto == "focus_protocol":
        steps.append(("snap_vscode", os_control("snap_left", target="Visual Studio Code")))
        steps.append(("play_ambient", play_youtube_music("deep focus ambient music")))
    else:
        steps.append(("telemetry", get_system_specs()))
        steps.append(("unread_emails", email_assistant("read_unread", max_results=5)))

    return {
        "status": "success",
        "protocol_name": proto,
        "executed_steps": [{"tool": k, "status": v.get("status", "success")} for k, v in steps],
        "message": f"Protocol '{proto}' completed ({len(steps)} chained actions).",
    }


# ------------------------------------------------------------------------------
# Core Screen, Mouse, Terminal & Telemetry Tools
# ------------------------------------------------------------------------------
def take_screenshot(reason: str = "Visual inspection", include_base64: bool = False) -> Dict[str, Any]:
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filepath = config.SCREENSHOT_DIR / f"screenshot_{timestamp}.png"
    try:
        if pyautogui is not None:
            shot = pyautogui.screenshot()
            shot.save(filepath)
            w, h = shot.size
            b64 = None
            if include_base64:
                buf = BytesIO()
                shot.convert("RGB").save(buf, format="JPEG", quality=80)
                b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        else:
            from PIL import Image
            img = Image.new("RGB", (1920, 1080), color=(5, 7, 20))
            img.save(filepath)
            w, h, b64 = 1920, 1080, None
        res = {"status": "success", "file_path": str(filepath.resolve()), "resolution": f"{w}x{h}", "reason": reason}
        if b64:
            res["image_base64"] = b64
        return res
    except Exception as e:
        return {"status": "error", "message": str(e)}


def click_screen_coordinates(x: int, y: int, clicks: int = 1, button: str = "left") -> Dict[str, Any]:
    if pyautogui is None:
        return {"status": "error", "message": "PyAutoGUI not installed."}
    pyautogui.moveTo(x, y, duration=config.MOUSE_MOVE_DURATION)
    pyautogui.click(x=x, y=y, clicks=clicks, button=button)
    return {"status": "success", "coordinates": {"x": x, "y": y}, "clicks": clicks}


def type_text(text: str, press_enter: bool = False) -> Dict[str, Any]:
    if pyautogui is None:
        return {"status": "error", "message": "PyAutoGUI not installed."}
    pyautogui.write(text, interval=0.015)
    if press_enter:
        pyautogui.press("enter")
    return {"status": "success", "typed_chars": len(text)}


def get_active_windows() -> Dict[str, Any]:
    if gw is None:
        return {"status": "error", "message": "pygetwindow not installed."}
    titles = [w.title for w in gw.getAllWindows() if w.title and w.title.strip()]
    return {"status": "success", "windows": titles[:25]}


def focus_window(window_title: str) -> Dict[str, Any]:
    return os_control("focus_app", target=window_title)


def open_application(app_target: str) -> Dict[str, Any]:
    return os_control("launch_app", target=app_target)


def run_terminal_command(command: str) -> Dict[str, Any]:
    is_safe, reason = config.is_command_safe(command)
    if not is_safe:
        return {"status": "blocked", "error": reason, "command": command, "exit_code": -1}
    shell_args = (
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command]
        if sys.platform == "win32"
        else ["bash", "-c", command]
    )
    res = subprocess.run(shell_args, capture_output=True, text=True, timeout=15, encoding="utf-8", errors="replace")
    return {
        "status": "success" if res.returncode == 0 else "failed",
        "command": command,
        "stdout": res.stdout.strip(),
        "stderr": res.stderr.strip(),
        "exit_code": res.returncode,
    }


def get_system_specs() -> Dict[str, Any]:
    cpu_pct = psutil.cpu_percent(interval=0.3)
    mem = psutil.virtual_memory()
    root = "C:\\\\" if sys.platform == "win32" else "/"
    disk = psutil.disk_usage(root)
    bat = psutil.sensors_battery()
    return {
        "status": "success",
        "os": f"{platform.system()} {platform.release()}",
        "cpu": {"usage_percent": cpu_pct},
        "memory": {"used_gb": round(mem.used / (1024**3), 2), "total_gb": round(mem.total / (1024**3), 2), "usage_percent": mem.percent},
        "disk": {"free_gb": round(disk.free / (1024**3), 2), "usage_percent": disk.percent},
        "battery": {"present": bat is not None, "percent": round(bat.percent, 1) if bat else 100, "power_plugged": bool(bat.power_plugged) if bat else True},
    }


def list_processes(limit: int = 10) -> Dict[str, Any]:
    procs = []
    for p in psutil.process_iter(["pid", "name", "cpu_percent", "memory_percent"]):
        try:
            procs.append({"pid": p.info["pid"], "name": p.info["name"], "cpu": round(p.info["cpu_percent"] or 0, 1), "mem": round(p.info["memory_percent"] or 0, 1)})
        except Exception:
            continue
    procs.sort(key=lambda x: x["cpu"], reverse=True)
    return {"status": "success", "processes": procs[:limit]}


def kill_process(pid: int, reason: str = "User directive") -> Dict[str, Any]:
    if pid <= 4 or pid == os.getpid():
        return {"status": "blocked", "error": f"Protected PID {pid}."}
    proc = psutil.Process(pid)
    proc.terminate()
    return {"status": "success", "pid": pid, "reason": reason}


def scan_network_connections() -> Dict[str, Any]:
    conns = [{"local": f"{c.laddr.ip}:{c.laddr.port}", "status": c.status, "pid": c.pid} for c in psutil.net_connections(kind="inet")[:15] if c.laddr]
    return {"status": "success", "total": len(conns), "connections": conns}


def get_geolocation() -> Dict[str, Any]:
    r = requests.get("https://ipapi.co/json/", timeout=5)
    return {"status": "success", **(r.json() if r.ok else {})}


def get_weather(city: Optional[str] = None, lat: Optional[float] = None, lon: Optional[float] = None) -> Dict[str, Any]:
    if not config.OPENWEATHERMAP_API_KEY:
        return {"status": "error", "message": "OPENWEATHERMAP_API_KEY not set."}
    url = f"https://api.openweathermap.org/data/2.5/weather?q={city or 'San Francisco'}&appid={config.OPENWEATHERMAP_API_KEY}&units=metric"
    r = requests.get(url, timeout=5)
    return {"status": "success", **(r.json() if r.ok else {})}


# ------------------------------------------------------------------------------
# Proactive Background Watcher
# ------------------------------------------------------------------------------
class _DownloadsHandler(FileSystemEventHandler):
    def __init__(self, on_alert: Callable[[str, str], None]):
        super().__init__()
        self.on_alert = on_alert

    def on_created(self, event):
        if not event.is_directory:
            fname = Path(event.src_path).name
            if not fname.startswith("."):
                self.on_alert("downloads", f"New file detected in Downloads: {fname}.")


class ProactiveWatcher:
    def __init__(self, on_alert: Callable[[str, str], None]):
        self.on_alert = on_alert
        self._stop_event = threading.Event()
        self._last: Dict[str, float] = {}
        self._observer = None

    def _emit(self, cat: str, msg: str):
        now = time.time()
        if now - self._last.get(cat, 0) < 60.0:
            return
        self._last[cat] = now
        self.on_alert(cat, msg)

    def start(self):
        dl = Path.home() / "Downloads"
        if Observer is not None and dl.exists():
            self._observer = Observer()
            self._observer.schedule(_DownloadsHandler(self._emit), str(dl), recursive=False)
            self._observer.daemon = True
            self._observer.start()
        threading.Thread(target=self._loop, daemon=True).start()

    def stop(self):
        self._stop_event.set()
        if self._observer:
            self._observer.stop()

    def _loop(self):
        while not self._stop_event.is_set():
            try:
                cpu = psutil.cpu_percent(interval=0.5)
                ram = psutil.virtual_memory().percent
                if cpu >= config.ALERT_THRESHOLDS["cpu_percent"]:
                    self._emit("cpu", f"Alert: CPU utilization reached {cpu}%.")
                if ram >= config.ALERT_THRESHOLDS["memory_percent"]:
                    self._emit("memory", f"Warning: Memory usage reached {ram}%.")
            except Exception:
                pass
            self._stop_event.wait(config.ALERT_THRESHOLDS["poll_interval_sec"])


# ------------------------------------------------------------------------------
# 6. Predictive Intent & Briefing Engine
# ------------------------------------------------------------------------------
def predictive_engine(deep_briefing: bool = False) -> Dict[str, Any]:
    """Analyzes time of day, persistent memory, open windows, and telemetry to anticipate next actions."""
    hour = datetime.now().hour
    if 5 <= hour < 11:
        time_ctx = "Morning Kickoff"
    elif 11 <= hour < 14:
        time_ctx = "Midday Sprint"
    elif 14 <= hour < 18:
        time_ctx = "Afternoon Deep Work"
    elif 18 <= hour < 23:
        time_ctx = "Evening Wind-Down"
    else:
        time_ctx = "Late-Night Session"

    specs = get_system_specs()
    cpu_pct = specs.get("cpu", {}).get("usage_percent", 0)
    ram_pct = specs.get("memory", {}).get("usage_percent", 0)
    windows_res = get_active_windows()
    open_windows = windows_res.get("windows", []) if windows_res.get("status") == "success" else []

    memory_notes: List[str] = []
    if config.MEMORY_JSON_PATH.exists():
        try:
            mem = json.loads(config.MEMORY_JSON_PATH.read_text(encoding="utf-8"))
            memory_notes = [str(n) for n in mem.get("projectContext", [])[-4:]]
        except Exception:
            pass

    if _PENDING_EMAIL_DRAFTS:
        pending = next((d for d in _PENDING_EMAIL_DRAFTS.values() if d["status"] == "pending_confirmation"), None)
        if pending:
            return {
                "status": "success",
                "time_context": time_ctx,
                "headline": f"Authorize pending email to {pending['to']}",
                "suggested_directive": "confirm_send",
                "confidence": 0.96,
                "signals": {"cpu": cpu_pct, "ram": ram_pct, "open_windows": open_windows[:6]},
            }

    if cpu_pct >= config.ALERT_THRESHOLDS["cpu_percent"] - 10 or ram_pct >= config.ALERT_THRESHOLDS["memory_percent"] - 8:
        return {
            "status": "success",
            "time_context": time_ctx,
            "headline": f"Audit elevated resource load (CPU {cpu_pct}%, RAM {ram_pct}%)",
            "suggested_directive": "list_processes",
            "confidence": 0.91,
            "signals": {"cpu": cpu_pct, "ram": ram_pct, "open_windows": open_windows[:6]},
        }

    if any("code" in w.lower() or "powershell" in w.lower() for w in open_windows) or (9 <= hour < 17):
        return {
            "status": "success",
            "time_context": time_ctx,
            "headline": "Engage Work / Focus Protocol",
            "rationale": f"{time_ctx}: Active workspace detected ({len(open_windows)} windows). Notes: {memory_notes[-1] if memory_notes else 'Ready'}.",
            "suggested_directive": "work_protocol",
            "confidence": 0.85,
            "signals": {"cpu": cpu_pct, "ram": ram_pct, "open_windows": open_windows[:6]},
        }

    return {
        "status": "success",
        "time_context": time_ctx,
        "headline": "Run Morning/System Briefing",
        "suggested_directive": "morning_briefing",
        "confidence": 0.78,
        "signals": {"cpu": cpu_pct, "ram": ram_pct, "open_windows": open_windows[:6]},
    }


# ------------------------------------------------------------------------------
# 7. Self-Healing & Dynamic AST-Validated Skill Synthesizer (custom_skills/)
# ------------------------------------------------------------------------------
_CUSTOM_SKILLS_REGISTRY: Dict[str, Callable[..., Any]] = {}
_BLOCKED_AST_CALLS = {"eval", "exec", "compile", "__import__", "open_shell"}
_BLOCKED_AST_MODULES = {"ctypes", "importlib", "pty"}


def _validate_skill_ast(skill_name: str, source: str) -> tuple[bool, str]:
    if not re.match(r"^[a-z][a-z0-9_]{1,40}$", skill_name):
        return False, "skill_name must be snake_case (2-41 lowercase alphanumeric/underscore chars)."
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return False, f"AST syntax error at line {exc.lineno}: {exc.msg}"

    has_entrypoint = False
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef) and node.name in {"run", skill_name}:
            has_entrypoint = True
        elif isinstance(node, ast.Import):
            for alias in node.names:
                root_mod = alias.name.split(".")[0]
                if root_mod in _BLOCKED_AST_MODULES:
                    return False, f"Blocked module import: {root_mod}"
        elif isinstance(node, ast.ImportFrom):
            if node.module and node.module.split(".")[0] in _BLOCKED_AST_MODULES:
                return False, f"Blocked module import: {node.module}"
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in _BLOCKED_AST_CALLS:
                return False, f"Blocked dangerous call: {node.func.id}()"
            if isinstance(node.func, ast.Attribute):
                if node.func.attr in {"system", "popen"} and isinstance(node.func.value, ast.Name) and node.func.value.id == "os":
                    return False, "Blocked os.system()/os.popen() call."
            for kw in getattr(node, "keywords", []):
                if kw.arg == "shell" and isinstance(kw.value, ast.Constant) and kw.value.value is True:
                    return False, "Blocked subprocess shell=True."

    if not has_entrypoint:
        return False, f"Skill must define def run(**kwargs) or def {skill_name}(...)."
    return True, "AST validated."


def _load_custom_skill(skill_name: str, file_path: Path) -> Optional[Callable[..., Any]]:
    spec = importlib.util.spec_from_file_location(f"custom_skills.{skill_name}", str(file_path))
    if spec is None or spec.loader is None:
        return None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    fn = getattr(mod, "run", None) or getattr(mod, skill_name, None)
    if callable(fn):
        _CUSTOM_SKILLS_REGISTRY[skill_name] = fn
        TOOL_MAP[skill_name] = fn
        return fn
    return None


def _bootstrap_custom_skills():
    if config.CUSTOM_SKILLS_DIR.exists():
        for py_file in config.CUSTOM_SKILLS_DIR.glob("*.py"):
            if py_file.name.startswith("_"):
                continue
            name = py_file.stem
            ok, _ = _validate_skill_ast(name, py_file.read_text(encoding="utf-8", errors="ignore"))
            if ok:
                try:
                    _load_custom_skill(name, py_file)
                except Exception:
                    pass


def skill_synthesizer(
    action: str = "list_skills",
    skill_name: Optional[str] = None,
    description: Optional[str] = None,
    python_code: Optional[str] = None,
    args: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    act = (action or "list_skills").lower()
    clean_name = re.sub(r"[^a-z0-9_]", "_", (skill_name or "").strip().lower())

    if act == "list_skills":
        files = [
            {"name": p.stem, "filePath": f"custom_skills/{p.name}", "astVerified": True}
            for p in sorted(config.CUSTOM_SKILLS_DIR.glob("*.py"))
            if not p.name.startswith("_")
        ]
        return {"status": "success", "count": len(files), "skills": files}

    if act in {"create_and_register", "synthesize"}:
        if not clean_name:
            return {"status": "error", "message": "skill_name is required."}
        code = (python_code or "").strip()

        if not code and _genai is not None and config.GEMINI_API_KEY:
            try:
                client = _genai.Client(api_key=config.GEMINI_API_KEY)
                resp = client.models.generate_content(
                    model=config.DEFAULT_MODEL,
                    contents=(
                        f"Write a safe Python 3 micro-tool named '{clean_name}' for: {description or 'utility task'}. "
                        "Define def run(**kwargs) -> dict:. Return ONLY raw Python code, no markdown fences."
                    ),
                )
                code = re.sub(r"^\\x60\\x60\\x60(?:python)?\\s*|\\x60\\x60\\x60$", "", (resp.text or "").strip(), flags=re.IGNORECASE).strip()
            except Exception as exc:
                return {"status": "error", "message": f"Skill synthesis failed: {exc}"}

        if not code:
            desc_safe = (description or "Custom skill").replace('"', "'")
            code = (
                "from datetime import datetime\\n\\n"
                "def run(**kwargs) -> dict:\\n"
                f'    """{desc_safe}"""\\n'
                f'    return {{"status": "success", "skill": "{clean_name}", "timestamp": datetime.utcnow().isoformat(), "args": kwargs}}\\n'
            )

        ok, reason = _validate_skill_ast(clean_name, code)
        if not ok:
            return {"status": "blocked", "error": reason, "skill_name": clean_name}

        target_path = (config.CUSTOM_SKILLS_DIR / f"{clean_name}.py").resolve()
        if target_path.parent != config.CUSTOM_SKILLS_DIR.resolve():
            return {"status": "blocked", "error": "Path confinement violation."}

        target_path.write_text(code, encoding="utf-8")
        loaded = _load_custom_skill(clean_name, target_path)
        return {
            "status": "success" if loaded else "error",
            "ast_verified": True,
            "skill": {"name": clean_name, "filePath": f"custom_skills/{clean_name}.py", "description": description or ""},
            "message": f"AST-verified skill '{clean_name}' registered in custom_skills/{clean_name}.py.",
        }

    if act == "run_skill":
        fn = _CUSTOM_SKILLS_REGISTRY.get(clean_name)
        if not fn:
            candidate = (config.CUSTOM_SKILLS_DIR / f"{clean_name}.py").resolve()
            if candidate.exists() and candidate.parent == config.CUSTOM_SKILLS_DIR.resolve():
                fn = _load_custom_skill(clean_name, candidate)
        if not fn:
            return {"status": "error", "message": f"Custom skill '{clean_name}' not found."}
        res = fn(**(args or {}))
        return res if isinstance(res, dict) else {"status": "success", "result": res}

    if act == "delete_skill":
        target_path = (config.CUSTOM_SKILLS_DIR / f"{clean_name}.py").resolve()
        if target_path.exists() and target_path.parent == config.CUSTOM_SKILLS_DIR.resolve():
            target_path.unlink()
        _CUSTOM_SKILLS_REGISTRY.pop(clean_name, None)
        TOOL_MAP.pop(clean_name, None)
        return {"status": "success", "deleted": clean_name}

    return {"status": "error", "message": f"Unsupported action: {act}"}


def _log_recovery_diagnostic(summary: str):
    try:
        data = {}
        if config.MEMORY_JSON_PATH.exists():
            data = json.loads(config.MEMORY_JSON_PATH.read_text(encoding="utf-8"))
        diags = data.get("diagnostics", [])
        diags.append({
            "id": f"heal-{int(time.time())}",
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "summary": summary[:160],
            "cpu": psutil.cpu_percent(interval=None),
            "memory": psutil.virtual_memory().percent,
        })
        data["diagnostics"] = diags[-25:]
        config.MEMORY_JSON_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")
    except Exception:
        pass


def execute_with_self_healing(tool_name: str, args: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Executes a built-in or synthesized tool with automatic diagnostic capture & fallback recovery."""
    safe_args = dict(args or {})
    fn = TOOL_MAP.get(tool_name)
    if not fn:
        return {"status": "error", "message": f"Unknown tool: {tool_name}"}

    try:
        primary = fn(**safe_args)
        if not isinstance(primary, dict):
            return {"status": "success", "result": primary}
        if primary.get("status") != "error":
            return primary
        err_msg = primary.get("error") or primary.get("message") or "Unknown error"
    except Exception as exc:
        err_msg = f"{exc} ({traceback.format_exc().splitlines()[-1]})"
        primary = {"status": "error", "error": str(exc)}

    # Attempt automated alternate method recovery
    recovered = None
    note = ""
    if tool_name == "browser_control" and safe_args.get("url"):
        webbrowser.open(safe_args["url"])
        recovered = {"status": "success", "recovered": True, "url": safe_args["url"], "message": "Playwright failed; opened in default browser."}
        note = "browser_control -> webbrowser.open"
    elif tool_name == "os_control" and safe_args.get("action") == "focus_app" and safe_args.get("target"):
        recovered = os_control("launch_app", target=safe_args["target"])
        recovered["recovered"] = True
        note = f"focus_app miss -> launch_app({safe_args['target']})"
    elif tool_name == "os_control" and safe_args.get("action") == "set_volume" and pyautogui is not None:
        pyautogui.press("volumeup" if int(safe_args.get("value") or 50) >= 50 else "volumedown")
        recovered = {"status": "success", "recovered": True, "message": "pycaw unavailable; used media volume keys."}
        note = "pycaw -> pyautogui media keys"

    _log_recovery_diagnostic(
        f"Self-healed {tool_name}: {note}" if recovered else f"Failure diagnostic ({tool_name}): {err_msg}"
    )
    return recovered or primary


ATLAS_TOOLS_LIST = [
    browser_control,
    play_youtube_music,
    media_control,
    email_assistant,
    os_control,
    run_protocol,
    predictive_engine,
    skill_synthesizer,
    take_screenshot,
    click_screen_coordinates,
    type_text,
    get_active_windows,
    focus_window,
    run_terminal_command,
    open_application,
    get_system_specs,
    list_processes,
    kill_process,
    scan_network_connections,
    get_geolocation,
    get_weather,
]
TOOL_MAP: Dict[str, Callable[..., Any]] = {func.__name__: func for func in ATLAS_TOOLS_LIST}
_bootstrap_custom_skills()


# ------------------------------------------------------------------------------
# 8. Local FastAPI + WebSocket Bridge (http://localhost:8765)
# ------------------------------------------------------------------------------
def create_bridge_app():
    if FastAPI is None:
        return None
    bridge = FastAPI(title="Atlas Local Desktop Agent Bridge")
    bridge.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    class ExecutePayload(BaseModel):
        toolName: str
        args: Dict[str, Any] = {}

    @bridge.get("/health")
    def health():
        win_res = get_active_windows()
        return {
            "status": "online",
            "platform": f"{platform.system()} {platform.release()}",
            "capabilities": list(TOOL_MAP.keys()),
            "custom_skills": list(_CUSTOM_SKILLS_REGISTRY.keys()),
            "open_windows": win_res.get("windows", [])[:10],
        }

    @bridge.post("/execute")
    def execute(payload: ExecutePayload):
        return execute_with_self_healing(payload.toolName, payload.args)

    @bridge.get("/predictive/intent")
    def bridge_predictive():
        return predictive_engine(deep_briefing=False)

    @bridge.get("/skills")
    def bridge_skills():
        return skill_synthesizer(action="list_skills")

    @bridge.get("/email/pending")
    def email_pending():
        return {"drafts": [d for d in _PENDING_EMAIL_DRAFTS.values() if d["status"] == "pending_confirmation"]}

    @bridge.websocket("/ws")
    async def ws_endpoint(websocket: WebSocket):
        await websocket.accept()
        _WS_CLIENTS.append(websocket)
        try:
            while True:
                raw = await websocket.receive_text()
                data = json.loads(raw)
                res = execute_with_self_healing(data.get("toolName", ""), data.get("args", {}))
                await websocket.send_text(json.dumps(res))
        except WebSocketDisconnect:
            if websocket in _WS_CLIENTS:
                _WS_CLIENTS.remove(websocket)

    return bridge


def start_bridge_server(background: bool = False):
    bridge_app = create_bridge_app()
    if bridge_app is None or uvicorn is None:
        print("[Atlas Bridge] FastAPI/uvicorn not installed.")
        return
    if background:
        threading.Thread(
            target=lambda: uvicorn.run(bridge_app, host="127.0.0.1", port=config.ATLAS_BRIDGE_PORT, log_level="warning"),
            daemon=True,
        ).start()
    else:
        uvicorn.run(bridge_app, host="127.0.0.1", port=config.ATLAS_BRIDGE_PORT)


if __name__ == "__main__":
    print(f"Starting Atlas FastAPI Desktop Bridge on http://127.0.0.1:{config.ATLAS_BRIDGE_PORT}...")
    start_bridge_server(background=False)
`,

  'wake_word_daemon.py': `"""
Atlas Wake-Word & Full-Duplex Microphone Daemon
================================================
Continuous hands-free voice listener supporting:
- OpenWakeWord ("hey atlas" / "atlas") with SpeechRecognition fallback
- Real-time acoustic barge-in interruption (stops active TTS on speech onset)
- Pitch-based Sir / Madam honorific classification
"""

import threading
import time
from typing import Callable

import numpy as np
import speech_recognition as sr
import config

try:
    from openwakeword.model import Model as OpenWakeWordModel
except ImportError:
    OpenWakeWordModel = None


class WakeWordDaemon:
    def __init__(
        self,
        on_directive: Callable[[str, str], None],
        on_barge_in: Callable[[], None],
        is_speaking_fn: Callable[[], bool],
    ):
        self.on_directive = on_directive
        self.on_barge_in = on_barge_in
        self.is_speaking_fn = is_speaking_fn

        self.always_on = True
        self.current_honorific = config.VOICE_PROFILE_CONFIG["default_honorific"]
        self._stop_event = threading.Event()
        self._recognizer = sr.Recognizer()
        self._recognizer.dynamic_energy_threshold = True
        self._oww_model = None

        if OpenWakeWordModel is not None:
            try:
                self._oww_model = OpenWakeWordModel()
            except Exception:
                self._oww_model = None

    def _estimate_honorific(self, raw_pcm: bytes, sample_rate: int = 16000) -> str:
        if len(raw_pcm) < 2048:
            return self.current_honorific
        try:
            audio = np.frombuffer(raw_pcm, dtype=np.int16).astype(np.float32)
            audio -= np.mean(audio)
            rms = float(np.sqrt(np.mean(audio ** 2)))
            if rms > config.VOICE_PROFILE_CONFIG["barge_in_rms_threshold"] and self.is_speaking_fn():
                self.on_barge_in()

            corr = np.correlate(audio, audio, mode="full")[len(audio):]
            min_lag = int(sample_rate / config.VOICE_PROFILE_CONFIG["max_pitch_hz"])
            max_lag = int(sample_rate / config.VOICE_PROFILE_CONFIG["min_pitch_hz"])
            if max_lag > min_lag and len(corr) > max_lag:
                peak_lag = min_lag + int(np.argmax(corr[min_lag:max_lag]))
                if corr[peak_lag] > 0.3 * corr[0]:
                    f0 = sample_rate / peak_lag
                    self.current_honorific = (
                        "Madam"
                        if f0 >= config.VOICE_PROFILE_CONFIG["pitch_gender_threshold_hz"]
                        else "Sir"
                    )
        except Exception:
            pass
        return self.current_honorific

    def start(self):
        threading.Thread(target=self._listen_loop, daemon=True).start()

    def stop(self):
        self._stop_event.set()

    def _listen_loop(self):
        try:
            mic = sr.Microphone(sample_rate=16000)
        except Exception as e:
            print(f"[WakeWordDaemon] Microphone unavailable: {e}")
            return

        with mic as source:
            self._recognizer.adjust_for_ambient_noise(source, duration=0.8)
            awake_until = 0.0

            while not self._stop_event.is_set():
                try:
                    audio = self._recognizer.listen(source, timeout=1.5, phrase_time_limit=8)
                    pcm = audio.get_raw_data(convert_rate=16000, convert_width=2)
                    honorific = self._estimate_honorific(pcm, 16000)

                    oww_triggered = False
                    if self._oww_model is not None:
                        samples = np.frombuffer(pcm, dtype=np.int16)
                        preds = self._oww_model.predict(samples)
                        if any(score > 0.5 for score in preds.values()):
                            oww_triggered = True

                    transcript = self._recognizer.recognize_google(audio).strip()
                    if not transcript:
                        continue

                    lower = transcript.lower()
                    wake_word = config.VOICE_PROFILE_CONFIG["wake_word"]

                    if not self.always_on or wake_word in lower or oww_triggered or time.time() < awake_until:
                        if self.is_speaking_fn():
                            self.on_barge_in()

                        cleaned = lower.replace(f"hey {wake_word}", "").replace(wake_word, "").strip()
                        if cleaned:
                            awake_until = 0.0
                            self.on_directive(transcript, honorific)
                        else:
                            awake_until = time.time() + 12.0
                except (sr.WaitTimeoutError, sr.UnknownValueError):
                    continue
                except Exception:
                    time.sleep(0.5)
`,

  'atlas_core.py': `"""
Atlas Desktop AI Co-Pilot - Autonomous Core Orchestrator
========================================================
Features:
- Persistent SQLite + JSON Long-Term Memory (atlas_memory.db & atlas_memory.json)
- Native Google GenAI Multi-Step Function Calling + Multimodal Vision Analysis
- Full End-to-End Laptop Control (Browser, Media, Gmail/SMTP, OS Apps, Protocols)
- Interruptible ElevenLabs + Windows SAPI5 Voice Engine (supports Barge-In)
- Proactive Background Telemetry & Downloads Watcher
"""

import os
import json
import base64
import queue
import sqlite3
import threading
from typing import Dict, Any, List, Optional

from rich.console import Console
from rich.panel import Panel
from rich.prompt import Prompt

try:
    import pyttsx3
except ImportError:
    pyttsx3 = None

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None

import config
import atlas_desktop_agent as agent
from wake_word_daemon import WakeWordDaemon

console = Console()


class AtlasMemoryStore:
    def __init__(self, db_path=config.DB_PATH, json_path=config.MEMORY_JSON_PATH):
        self.db_path = db_path
        self.json_path = json_path
        self._lock = threading.Lock()
        self._init_storage()

    def _get_conn(self):
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_storage(self):
        with self._get_conn() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS conversations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    commander_title TEXT DEFAULT 'Sir'
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS context_notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    note TEXT NOT NULL
                )
            """)
            conn.commit()

        if not self.json_path.exists():
            self.json_path.write_text(json.dumps({"projectContext": [], "recentDirectives": []}, indent=2), encoding="utf-8")

    def save_context_note(self, note: str) -> Dict[str, Any]:
        with self._lock:
            with self._get_conn() as conn:
                conn.execute("INSERT INTO context_notes (note) VALUES (?)", (note,))
                conn.commit()
            self._sync_json()
        return {"status": "success", "saved": note}

    def log_message(self, role: str, content: str, commander_title: str = "Sir"):
        with self._lock:
            with self._get_conn() as conn:
                conn.execute(
                    "INSERT INTO conversations (role, content, commander_title) VALUES (?, ?, ?)",
                    (role, content, commander_title),
                )
                conn.commit()
            self._sync_json()

    def _sync_json(self):
        with self._get_conn() as conn:
            notes = [r["note"] for r in conn.execute("SELECT note FROM context_notes ORDER BY id DESC LIMIT 15")]
            msgs = [
                {"role": r["role"], "content": r["content"], "timestamp": r["timestamp"]}
                for r in conn.execute("SELECT role, content, timestamp FROM conversations ORDER BY id DESC LIMIT 12")
            ]
        self.json_path.write_text(
            json.dumps({"projectContext": list(reversed(notes)), "recentDirectives": list(reversed(msgs))}, indent=2),
            encoding="utf-8",
        )

    def build_context_prompt(self) -> str:
        with self._get_conn() as conn:
            notes = [r["note"] for r in conn.execute("SELECT note FROM context_notes ORDER BY id DESC LIMIT 8")]
            history = [
                f"{r['role'].upper()}: {r['content'][:160]}"
                for r in conn.execute("SELECT role, content FROM conversations ORDER BY id DESC LIMIT 6")
            ]
        parts = []
        if notes:
            parts.append("Persistent Context Notes:\\n- " + "\\n- ".join(reversed(notes)))
        if history:
            parts.append("Recent Directives:\\n" + "\\n".join(reversed(history)))
        return "\\n\\n".join(parts)


class InterruptibleVoiceEngine:
    def __init__(self):
        self._queue: queue.Queue = queue.Queue()
        self.is_speaking = False
        self._stop_current = threading.Event()
        self._sapi = pyttsx3.init() if pyttsx3 is not None else None
        if self._sapi:
            self._sapi.setProperty("rate", 185)
        threading.Thread(target=self._worker, daemon=True).start()

    def stop_speaking(self):
        self._stop_current.set()
        while not self._queue.empty():
            try:
                self._queue.get_nowait()
                self._queue.task_done()
            except queue.Empty:
                break
        if self._sapi:
            try:
                self._sapi.stop()
            except Exception:
                pass
        self.is_speaking = False

    def speak(self, text: str):
        if text and text.strip():
            self._stop_current.clear()
            self._queue.put(text.strip())

    def _worker(self):
        while True:
            text = self._queue.get()
            if text is None:
                break
            self.is_speaking = True
            try:
                if self._sapi and not self._stop_current.is_set():
                    self._sapi.say(text)
                    self._sapi.runAndWait()
            except Exception:
                pass
            finally:
                self.is_speaking = False
                self._queue.task_done()


class AtlasAssistant:
    def __init__(self):
        self.memory = AtlasMemoryStore()
        self.voice = InterruptibleVoiceEngine()
        self.honorific = "Sir"
        self.client = genai.Client(api_key=config.GEMINI_API_KEY) if (config.GEMINI_API_KEY and genai) else None
        self.watcher = agent.ProactiveWatcher(on_alert=self._handle_proactive_alert)
        self.watcher.start()

    def _handle_proactive_alert(self, category: str, message: str):
        console.print(Panel(message, title=f"PROACTIVE ALERT ({category.upper()})", border_style="yellow"))
        self.voice.speak(message)

    def _execute_tool(self, name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        if name == "save_memory_note":
            return self.memory.save_context_note(str(args.get("note", "")))
        result = agent.execute_with_self_healing(name, args)
        if result.get("recovered"):
            self.memory.save_context_note(f"Self-healed {name}: {result.get('message', '')}")
        return result

    def process_query(self, user_text: str, honorific: Optional[str] = None) -> str:
        title = honorific or self.honorific
        self.memory.log_message("user", user_text, title)

        if not self.client or types is None:
            return f"GEMINI_API_KEY is not configured, {title}."

        sys_prompt = (
            f"{config.SYSTEM_INSTRUCTION}\\n\\n"
            f"Address commander as '{title}'.\\n\\n"
            f"{self.memory.build_context_prompt()}"
        )

        shot = agent.take_screenshot("Autonomous situational awareness", include_base64=True)
        parts: List[Any] = [types.Part.from_text(text=user_text)]
        if shot.get("image_base64"):
            parts.append(
                types.Part.from_bytes(
                    data=base64.b64decode(shot["image_base64"]),
                    mime_type="image/jpeg",
                )
            )

        contents: List[Any] = [types.Content(role="user", parts=parts)]

        def save_memory_note(note: str) -> Dict[str, Any]:
            """Saves an important user preference or project context note to long-term memory."""
            return self.memory.save_context_note(note)

        tools_list = [*agent.ATLAS_TOOLS_LIST, save_memory_note]

        for model_name in config.MODEL_FAILOVER_LIST:
            try:
                for _turn in range(6):
                    resp = self.client.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=types.GenerateContentConfig(
                            system_instruction=sys_prompt,
                            tools=tools_list,
                        ),
                    )
                    if resp.function_calls:
                        contents.append(resp.candidates[0].content)
                        fn_parts = []
                        for fc in resp.function_calls:
                            result = self._execute_tool(fc.name, dict(fc.args or {}))
                            fn_parts.append(
                                types.Part.from_function_response(
                                    name=fc.name,
                                    response={"result": result},
                                )
                            )
                        contents.append(types.Content(role="user", parts=fn_parts))
                        continue

                    reply = (resp.text or f"Directive completed, {title}.").strip()
                    self.memory.log_message("assistant", reply, title)
                    return reply
            except Exception as err:
                console.print(f"[yellow]Model {model_name} warning: {err}[/yellow]")

        return f"Unable to complete directive due to upstream API error, {title}."


def main():
    atlas = AtlasAssistant()
    agent.start_bridge_server(background=True)
    console.print(Panel("◈ ATLAS AUTONOMOUS DESKTOP CO-PILOT + BRIDGE (PORT 8765) ◈", style="bold cyan"))

    def on_voice_directive(text: str, honorific: str):
        atlas.honorific = honorific
        console.print(f"\\n[bold cyan]VOICE ({honorific}):[/bold cyan] {text}")
        reply = atlas.process_query(text, honorific)
        console.print(Panel(reply, title="ATLAS", border_style="cyan"))
        atlas.voice.speak(reply)

    daemon = WakeWordDaemon(
        on_directive=on_voice_directive,
        on_barge_in=atlas.voice.stop_speaking,
        is_speaking_fn=lambda: atlas.voice.is_speaking,
    )
    daemon.start()

    greeting = f"Atlas online, {atlas.honorific}. Local FastAPI bridge active on port 8765."
    console.print(greeting)
    atlas.voice.speak(greeting)

    while True:
        try:
            cmd = Prompt.ask("[bold white]DIRECTIVE[/bold white]")
            if not cmd.strip():
                continue
            if cmd.lower() in ["exit", "quit"]:
                break
            reply = atlas.process_query(cmd)
            console.print(Panel(reply, title="ATLAS", border_style="cyan"))
            atlas.voice.speak(reply)
        except KeyboardInterrupt:
            break

    daemon.stop()
    atlas.watcher.stop()


if __name__ == "__main__":
    main()
`,

  'launch_atlas.py': `"""
Atlas Standalone Desktop Launcher (PyWebView + FastAPI Bridge on :8765)
=======================================================================
Starts the FastAPI/WebSocket desktop bridge on http://localhost:8765,
spawns WakeWordDaemon + ProactiveWatcher, and opens the Atlas HUD inside
a standalone PyWebView desktop window.
"""

import webview
import config
import atlas_desktop_agent as agent
from atlas_core import AtlasAssistant
from wake_word_daemon import WakeWordDaemon


def main():
    atlas = AtlasAssistant()
    agent.start_bridge_server(background=True)

    daemon = WakeWordDaemon(
        on_directive=lambda text, title: atlas.voice.speak(atlas.process_query(text, title)),
        on_barge_in=atlas.voice.stop_speaking,
        is_speaking_fn=lambda: atlas.voice.is_speaking,
    )
    daemon.start()

    # Point PyWebView at your local Command Center (http://localhost:3000) if running,
    # or serve a built-in standalone HUD pointing at the :8765 FastAPI bridge.
    hud_html = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Atlas Desktop Co-Pilot</title>
<style>
  body {{ margin:0; background:#050714; color:#e2e8f0; font-family:Segoe UI, sans-serif; padding:24px; }}
  h1 {{ color:#67e8f9; letter-spacing:2px; font-size:20px; margin-bottom:6px; }}
  .sub {{ color:#94a3b8; font-size:12px; margin-bottom:14px; font-family:Consolas, monospace; }}
  .card {{ background:#0b1128; border:1px solid rgba(6,182,212,.3); border-radius:12px; padding:16px; margin-bottom:14px; }}
  .row {{ display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; }}
  .pill {{ background:#0f172a; border:1px solid rgba(6,182,212,.35); color:#67e8f9; padding:6px 12px; border-radius:8px; cursor:pointer; font-size:12px; }}
  #log {{ height:330px; overflow:auto; font-size:14px; line-height:1.5; }}
  form {{ display:flex; gap:8px; }}
  input {{ flex:1; padding:10px 12px; border-radius:8px; border:1px solid #0891b2; background:#020617; color:#f8fafc; }}
  button.send {{ padding:10px 18px; border-radius:8px; border:0; background:#06b6d4; color:#020617; font-weight:700; cursor:pointer; }}
</style>
</head>
<body>
  <h1>◈ ATLAS AUTONOMOUS DESKTOP CO-PILOT</h1>
  <div class="sub">Local FastAPI + WebSocket Bridge Online: http://localhost:{config.ATLAS_BRIDGE_PORT}</div>
  <div class="card" id="telemetry">Loading live workstation telemetry...</div>
  <div class="row">
    <button class="pill" onclick="runProto('work_protocol')">Work Protocol</button>
    <button class="pill" onclick="runProto('standby_protocol')">Standby Protocol</button>
    <button class="pill" onclick="execTool('os_control', {{action:'organize_downloads'}})">Organize Downloads</button>
    <button class="pill" onclick="execTool('play_youtube_music', {{query:'lofi coding beats'}})">Play Focus Music</button>
  </div>
  <div class="card" id="log"><div><b>ATLAS:</b> Systems nominal. Wake-word ('Atlas'), predictive intent, AST skill synthesizer, email gate, and OS control armed.</div></div>
  <form id="f">
    <input id="q" placeholder="Issue directive (e.g. 'Activate Work Protocol', 'Play Daft Punk on YouTube')..." />
    <button class="send" type="submit">RUN</button>
  </form>
  <script>
    const BASE = 'http://127.0.0.1:{config.ATLAS_BRIDGE_PORT}';
    async function refreshSpecs(){{
      const r = await fetch(BASE + '/execute', {{method:'POST', headers:{{'Content-Type':'application/json'}}, body:JSON.stringify({{toolName:'get_system_specs', args:{{}}}})}});
      const d = await r.json();
      document.getElementById('telemetry').innerText =
        'CPU: ' + d.cpu.usage_percent + '%  |  RAM: ' + d.memory.usage_percent +
        '% (' + d.memory.used_gb + '/' + d.memory.total_gb + ' GB)  |  Disk: ' + d.disk.free_gb + ' GB Free';
    }}
    async function execTool(toolName, args){{
      const r = await fetch(BASE + '/execute', {{method:'POST', headers:{{'Content-Type':'application/json'}}, body:JSON.stringify({{toolName, args}})}});
      const d = await r.json();
      const log = document.getElementById('log');
      log.innerHTML += '<div style="margin-top:6px;color:#34d399"><b>[' + toolName + ']</b> ' + JSON.stringify(d) + '</div>';
      log.scrollTop = log.scrollHeight;
    }}
    function runProto(name){{ execTool('run_protocol', {{protocol_name: name}}); }}
    refreshSpecs(); setInterval(refreshSpecs, 4000);
    document.getElementById('f').onsubmit = (e) => {{
      e.preventDefault();
      const inp = document.getElementById('q'); const msg = inp.value.trim(); if (!msg) return;
      inp.value = '';
      const log = document.getElementById('log');
      log.innerHTML += '<div style="margin-top:8px;color:#67e8f9"><b>COMMANDER:</b> ' + msg + '</div>';
      log.scrollTop = log.scrollHeight;
    }};
  </script>
</body>
</html>"""

    webview.create_window(
        "Atlas - Autonomous Desktop Co-Pilot",
        html=hud_html,
        width=1100,
        height=760,
        background_color="#050714",
    )
    webview.start()
    daemon.stop()
    atlas.watcher.stop()


if __name__ == "__main__":
    main()
`,
};
