# Atlas

Atlas is all of Iron Man's AIs in one. JARVIS for voice, house, and desktop control. Vision for reasoning and computer vision. FRIDAY for fast help while you work. Workshop helpers for small background tasks. One brain, many hands.

Speak to the desktop mic. Atlas listens, sees the screen, uses mouse and keyboard like a person, does the work, and talks back. No Chrome extension.

## Use Atlas right away

Download the release for your system and open Atlas. No account, no setup screens, and no API key are needed to start. Atlas opens in local mode with sensible defaults.

Tap the mic button or press Alt plus Space, then speak. Tap again to stop. You can also type. Turn on Wake only if you want hands free wake word listening.

Optional later: add a Gemini API key for full AI answers, or sign in for cloud sync. Neither blocks first use.

## Run from source

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Atlas is usable immediately in local mode.

Desktop app:

```bash
npm run start:desktop
```

Press Alt plus Shift plus A to show or hide Atlas. Press Alt plus Space for push to talk.

## Optional settings

Copy `.env.example` to `.env` only if you want optional features.

```bash
GEMINI_API_KEY=your_key_here
```

Never commit `.env` or real keys. If a key was ever committed, rotate it in the provider console. Removing it from the current files does not remove it from Git history.

## Build and package

```bash
npm run lint
npm run build
npm run package
```

`npm run package` creates an unpacked desktop build in `release/`. `npm run dist` creates an installer for your current system.

## What Atlas does

- Voice in and voice out at the desktop, with push to talk and optional wake word.
- Computer use: screen capture, mouse move and click, keyboard typing and keys, open apps and browser. Atlas acts like a person at the computer.
- Files: organize preview first, then approved moves into category folders. Nothing is deleted by organize.
- Email: draft helper with a mailto link. Atlas does not send email without your approval in your mail app.
- Data jobs: CSV clean, dedupe, validation, and annotation queue export for processing, cleaning, labelling, entry, AI evaluation, and QA work.
- Code help in any language, system controls, briefing, focus timer, and computer vision.
- Market analysis help. You approve every trade. Atlas does not place trades for you.
- Local first use. Cloud sign in and AI keys are optional.

## Architecture

Atlas has three parts. The face is this app, hosted on Vercel or run locally. The brain is the local server in `server.ts`, with optional Gemini for full AI answers. The hands are the local computer use core in `src/services/computerUse.ts`.

Permission tiers keep you in control. Read actions, like status, file preview, data checks, and email drafts, need no approval. Act actions, like screen capture, mouse, keyboard, and opening apps, need your approval. Destructive actions, like moving files, need approval and a preview first. Every action is written to an audit log at `~/.atlas/audit.jsonl`. Say emergency stop, or tap Emergency Stop, to block computer actions at once. Say resume Atlas to release it.

Honest platform limits. Full computer control needs Atlas running locally on Windows, macOS, or full Linux. On Linux, install `xdotool` for mouse and keyboard, plus `scrot` or `grim` for screen capture. On macOS, install `cliclick` for mouse control and allow accessibility and screen recording. ChromeOS blocks a Linux container from controlling the whole desktop, so files, data tools, and drafts work there, but full mouse, keyboard, and screen control does not. The hosted Vercel copy cannot see or control your computer at all. Atlas says this plainly instead of faking it.

## Computer and data API

Local server endpoints:

```text
GET  /api/computer/status
POST /api/computer/action   { "action": "mouse_click", "args": { "x": 100, "y": 200 }, "approved": true }
POST /api/computer/stop     { "stop": true }
GET  /api/computer/audit
POST /api/email/draft       { "to": "a@b.com", "subject": "Hello", "purpose": "Thank them and confirm Friday." }
POST /api/data/csv          { "operation": "clean", "csv": "name,email\nDivine,divine@example.com" }
```

CSV operations are `clean`, `validate`, and `annotate`. Validate accepts `requiredColumns`. Annotate accepts `labels` and exports `atlas_label` and `atlas_status` columns.

## Hosted on Vercel

The Vercel copy works in the browser for briefing, focus timer, and vision capture. CPU and RAM for your computer need Atlas running locally on that computer, because Vercel cannot see your Chromebook. Hosted mode shows browser core count, device memory estimate, battery if available, and online status instead of faking CPU or RAM.
