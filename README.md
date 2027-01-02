# Atlas

Atlas is a desktop AI assistant you talk to at your computer. Speak to the desktop mic. Atlas listens, does the work, and talks back.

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
- File organization, app launching, system controls, and code help.
- Market analysis help. You approve every trade. Atlas does not place trades for you.
- Safe mode approvals before risky actions.
- Local first use. Cloud sign in and AI keys are optional.

## Hosted on Vercel

The Vercel copy works in the browser for briefing, focus timer, and vision capture. CPU and RAM for your computer need Atlas running locally on that computer, because Vercel cannot see your Chromebook. Hosted mode shows browser core count, device memory estimate, battery if available, and online status instead of faking CPU or RAM.
