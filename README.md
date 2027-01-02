# Atlas

**Atlas is a desktop AI assistant you talk to at your computer. It listens, sees the screen, plans the work step by step, and does the task like a person would, with your approval at every step that matters.**

Most assistants answer questions. Atlas does work. Ask it to organize your Downloads, clean a client spreadsheet, draft an email, check your system, or open your browser and get started. Atlas shows you the plan first, pauses before it clicks, types, or moves a file, and reports back what it did. Nothing happens behind your back. Every action is written to an audit log you can read.

Atlas is for anybody who uses the internet and needs help: students, creators, small business owners, freelancers, newcomers, job seekers, parents, busy people at home, and developers who want a voice first pair programmer on their own desktop. It was built by Divine Akena, founder of Avan Makerspace, from real data work, so data tools are first class too. Data is one strength, not the limit. Atlas has a brain that thinks, plans, learns from feedback, and improves.

## What Atlas does

- **Voice in, voice out.** Tap the mic or press Alt plus Space and speak to your desktop. Atlas talks back. Typing always works.
- **Computer control.** Screen capture, mouse, keyboard, opening apps and the browser, done locally on your machine, like a person sitting at the computer. No browser extension.
- **Planning with approval gates.** Give Atlas a goal. It turns the goal into visible steps, then runs a simple loop: observe the screen, decide the next step, act inside its permission tier, verify, and report. Steps that click, type, open apps, or move files pause for your approval.
- **Data work.** Clean CSV data, remove duplicates, validate required fields and email formats row by row, and export a labelling queue for annotation and QA.
- **Files without fear.** The organizer previews every move first. You approve, then files move into category folders. Organize never deletes.
- **Email drafts.** Atlas drafts the message and opens it in your mail app. You review and send. Atlas never sends on its own.
- **Memory and a task queue.** Tell Atlas what to remember. Queue tasks and track their status, so work is managed instead of forgotten.
- **Learning loop.** Rate a result, correct Atlas, or state a preference. Feedback becomes local lessons Atlas uses next time. Ask: **what have you learned**.
- **Optional Hey Atlas wake word.** Off by default for privacy. Turn it on in Settings if you want hands free start, or keep push to talk.
- **Email and calendar connections.** Real Google Gmail and Calendar OAuth, server side, with encrypted tokens. Atlas reads and drafts. There is no send endpoint, so sending stays your action.
- **Daily essentials.** System check with live CPU, memory, disk, and battery. Morning briefing. Focus timer. Computer vision with camera or screen capture.
- **Code help in any language**, market analysis help where you approve every trade, and a skills registry that lists exactly what Atlas can do.
- **Developer mode, off by default.** Turn it on in Settings for code review, debugging, test planning, Git and GitHub hygiene, docs help, a local project scan by file name only, and terminal commands that show a risk preview and need approval of the exact command before Atlas runs anything. Ordinary users never need to see it.

## Talk normally. Atlas keeps context and recovers.

You do not need exact commands or a wall of buttons. Say it the way you would say it to a person: "can you tidy my downloads", "give me a briefing", "make a plan for my job applications", then "run it" or "approve". Atlas understands natural speech, keeps a small context summary across tasks, and remembers notes and open tasks, so follow ups make sense.

The interface is conversation first. Three contextual suggestions sit under the message box. The full tool set is tucked under **More tools**. While Atlas works, one clear status pill says what it is doing, for example checking your computer, making a plan, trying again, or waiting for your approval.

If a step fails, Atlas does not just stop. Transient provider and network failures retry once or twice with your context kept. Planner steps that fail are marked blocked and the plan continues to verify and report, so you still get a result and an honest limit. Approval gated steps are never retried silently. They wait for you.

Providers are only **OpenAI, Atlas Cloud, OpenRouter, Claude, Ollama, and local mode**. OpenAI is the default server provider. Atlas Cloud is the recommended path for non technical users: sign in, no key to handle. Local mode works instantly with no key.

## Who Atlas is for

- **Data workers and freelancers** who clean, label, validate, and enter data all day, and want those repetitive steps handled carefully.
- **Small business owners and solo operators** buried in email, files, and spreadsheets.
- **Creators and students** who want a voice first helper that can actually operate the computer.
- **Newcomers and learners** who want guidance while the work gets done, with clear approvals instead of silent automation.
- **Developers** who want review, debugging, tests, Git, docs, and approved terminal checks by voice or typing, on their own machine, without giving up control.
- **Anyone who cannot afford mistakes.** Atlas previews, asks, logs, and stops on command. That is the point.

## Atlas for developers, and for everybody else

Atlas is not only a developer tool, and it is not only for non technical users. The same Atlas that helps a parent organize files or a freelancer clean a spreadsheet can help a developer review code, find a bug, plan tests, write docs, and keep Git history clean.

Developer mode is opt in and off by default, so the first run stays simple: install, sign in, talk. When a developer turns it on in Settings, Atlas adds:

- Prompt shortcuts for code review, debugging, tests, Git and GitHub, docs, and explaining code like a lecturer.
- A project scan that reads file names only, plus package.json script and dependency names when present. Code files are not read or uploaded by the scan.
- An exact software engineer GitHub workflow: status and diff review, branch naming, small commits with proper messages, secret and bulk commit blocking, tests before push, exact push approval, pull request title and body, and conflict help without force pushing.
- Terminal command preview with a plain risk label. The exact command must be approved before it runs, editing clears approval, dangerous patterns are blocked from the panel, and local permissions plus Safe Mode still apply.
- The same approval gates, audit log, undo where available, and emergency stop as the rest of Atlas.

That is the advantage: one assistant for everyday computer work and serious building, with control staying with the person at the keyboard.

## Atlas for every career

Atlas is a software engineer completely, not only a GitHub helper. In software engineer mode Atlas follows the whole job: clarify requirements, design the smallest safe change, implement in your editor with diffs shown, run lint, tests, and build in the terminal, review like a senior engineer, commit small with proper messages, push only with your exact approval, open the pull request, and verify checks and deployment before reporting. Bug fixes reproduce first, prove the root cause, and add a regression test. No shortcuts, no exceptions.

The same Atlas works the daily tools of almost every career. Career modes live under **More tools** and Everyday is the simple default, so nobody has to configure anything. Pick a mode and Atlas plans with that profession's playbook:

- **Software engineer:** VS Code and editors, GitHub, terminal, browser, docs.
- **Editor and writer:** drafts, line edits that keep your voice, research with sources, publishing prep.
- **Data worker:** cleaning, validation, labelling queues, annotation, and QA in Sheets and CSV.
- **Office and admin:** inbox triage with draft only replies, calendar, meeting notes into owned actions.
- **Designer:** briefs, concept directions, design review, assets, and handoff notes.
- **Business owner:** offers, honest marketing drafts, customer follow up, orders, and money checks.
- **Student:** lecturer style lessons, study plans, practice, quizzes, and assignment guidance.
- **Customer support:** calm ticket resolution, draft replies, and a reusable support playbook.

Atlas is tool aware across VS Code, GitHub, the browser, Docs, Sheets, email, calendar, and the terminal. It names the tool for each step and pauses for approval before anything that sends, publishes, pushes, deletes, or pays. Describe a goal in your own words and Atlas can suggest the right career mode for it.

## Quick start: download Atlas

Atlas is made for people who do not want technical setup. On the hosted Atlas page, use **Get Atlas on your laptop**, or pick your computer here:

| Your computer | Download |
| --- | --- |
| Windows 10 or 11 | [Atlas for Windows](https://github.com/DivineJay-254/Atlas/releases/latest/download/Atlas-Windows-Setup.exe) |
| Mac with Apple silicon, M1 to M4 | [Atlas for Mac, Apple silicon](https://github.com/DivineJay-254/Atlas/releases/latest/download/Atlas-macOS-arm64.dmg) |
| Mac with Intel | [Atlas for Mac, Intel](https://github.com/DivineJay-254/Atlas/releases/latest/download/Atlas-macOS-x64.dmg) |
| Linux, most computers | [Atlas for Linux, AppImage](https://github.com/DivineJay-254/Atlas/releases/latest/download/Atlas-Linux-x86_64.AppImage) |
| Ubuntu or Debian | [Atlas for Linux, Debian package](https://github.com/DivineJay-254/Atlas/releases/latest/download/Atlas-Linux-amd64.deb) |

1. Download the file for your computer.
2. Install it. On Windows, open the installer and follow the steps. On Mac, open the file and drag Atlas into Applications. On Linux, open the AppImage, or install the Debian package.
3. Open Atlas and sign in with Google.
4. Tap the mic button or press Alt plus Space, then talk in normal words.

That is the whole setup. You do not need an API key, a terminal, or any other account. Atlas is already set up for you.

Chromebook users should use the hosted Atlas in the browser, or install it as a web app from the browser menu. The desktop files above are for Windows, Mac, and Linux computers.

### Atlas on your phone

Open the hosted Atlas page on your phone and install it as a companion app. On Android, tap **Install Atlas** when offered or use the browser menu. On iPhone, open Atlas in Safari, tap **Share**, then **Add to Home Screen**. The phone companion lets you sign in, talk, plan, and approve work. It cannot control your phone or other apps yet. Native companion apps and permission based phone help are planned, with pairing, short lived grants, visible activity, revocation, and audit history. See [docs/PHONE.md](docs/PHONE.md).

Beta installers are not code signed yet, so Windows or Mac may warn that the publisher is unknown. Only continue if you downloaded Atlas from the hosted Atlas page or the official Atlas GitHub release. On Windows choose **More info**, then **Run anyway**. On Mac, right click Atlas, choose **Open**, then confirm. See [docs/DOWNLOAD.md](docs/DOWNLOAD.md) for plain install help and release notes for maintainers.

Try this first:

1. Say: **Run demo.**
2. Watch Atlas clean, validate, and queue a sample data task, start to finish.
3. Then say: **Make a plan to organize my Downloads.** Review the steps. Say **run the plan**, and approve each gated step.

Run from source, with Node.js 20 or newer:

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

## Demo mode

Demo mode is the fastest way to see Atlas work. One command runs a complete sample data task with no setup and no key:

- Voice: say **run demo**, or tap **Run Demo** in the app.
- API: `POST /api/demo/run`

Atlas takes sample signup data with duplicates, stray spaces, a bad email, and a missing city. It cleans the data, validates it and lists every issue by row, then builds a labelling queue with `atlas_label` and `atlas_status` columns. You get the before data, the cleaned data, the issue list, and the queue, plus a plain summary. That is the same pipeline Atlas runs on real client data.

## How planning works

Atlas plans in the open. The loop is always the same:

1. **Observe.** Take a screenshot, where the platform allows it, so decisions come from what is on screen. Where capture is not available, Atlas says so and continues with the steps it can do. It never fakes a screenshot.
2. **Decide.** Match the goal to a skill and pick the safest next step.
3. **Act.** Run the step inside its permission tier. Read only steps run at once. Action and destructive steps wait for your approval.
4. **Verify.** Check the result and look for errors.
5. **Report.** Summarize what was done, what was skipped, and what needs you.

Try it:

```text
Make a plan to organize my Downloads
Run the plan
Approve
```

Or through the API:

```bash
curl -X POST http://localhost:3000/api/planner/plan \
  -H "Content-Type: application/json" \
  -d '{"goal":"organize my Downloads"}'

curl -X POST http://localhost:3000/api/planner/run \
  -H "Content-Type: application/json" \
  -d '{"planId":"<plan id from the step above>"}'
```

The run pauses at the first approval gate and tells you which step is waiting. Approve that step with `POST /api/planner/approve`, or approve the whole plan up front with `"approveAll": true` when you trust the plan you just read.

## Safety and control

You stay in charge. That is a design rule, not a setting.

- **Permission tiers.** Read actions, like status, previews, data checks, and drafts, need no approval. Act actions, like screen capture, mouse, keyboard, and opening apps, need your approval. Destructive actions, like moving files, need approval and a preview first.
- **Approval gates.** The planner pauses before gated steps and names the step waiting for you. Nothing gated runs on a guess.
- **Audit log.** Every computer action, plan, task, and demo run is recorded at `~/.atlas/audit.jsonl`.
- **Emergency stop.** Say **emergency stop**, or tap Emergency Stop, to block computer actions at once. Say **resume Atlas** to release it.
- **Drafts, not sends.** Email is drafted for your review. Market analysis is advice for your decision. Atlas does not send email or place trades for you.
- **Local first.** Your files, tasks, memory notes, and audit log live on your machine. Cloud sign in and AI keys are optional and never block first use.

## Platform truth

Atlas is honest about what each platform allows. No fake CPU numbers, no fake screenshots, no silent failures.

| Where Atlas runs | What works | What does not |
| --- | --- | --- |
| Windows, local | Full computer control, files, data tools, voice, planning | Nothing material. Allow the permissions Atlas asks for. |
| macOS, local | Full computer control with accessibility and screen recording allowed, files, data tools, voice, planning | Mouse control needs `cliclick`: `brew install cliclick` |
| Full Linux, local | Full computer control with `xdotool` plus `scrot` or `grim`, files, data tools, voice, planning | Install the tools above if they are missing. Atlas reports what it finds. |
| Chromebook, Linux container | Voice, files, data tools, drafts, planning, task queue, memory | ChromeOS blocks the container from controlling the whole desktop, so full mouse, keyboard, and screen control does not work there. |
| Hosted web copy, for example Vercel | Briefing, focus timer, vision capture, demo, skills list | A hosted copy cannot see or control your computer, your CPU, or your RAM. It shows browser information instead and says so plainly. |

For real computer control, run Atlas locally on the computer you want it to operate.

## Choose your AI provider

Atlas is set up like other desktop apps: install it, open it, use it. Most people never handle a key. There are three easy paths, and one advanced path.

### 1. Local mode, no key, works now

First run needs nothing. Voice uses your browser speech. Planning, data tools, files, tasks, memory, system check, briefing, focus, and demo all work with no account and no key.

### 2. Atlas Cloud, sign in, no key (recommended)

For full AI answers with zero setup, choose **Atlas Cloud** in Settings and sign in. That is it. The provider key lives only in the Atlas Cloud server environment. You never see it, paste it, or manage it.

Atlas never embeds a provider key in the app or the repo. An embedded key gets extracted from the app, shared, and abused, and the bill lands on whoever published it. That is why serious apps keep keys on a server, behind sign in, rate limits, and billing caps. Atlas Cloud does exactly that.

### 3. Ollama, on your computer, no key

Choose **Ollama** in Settings for answers that stay on your machine. Install Ollama, pull a model, for example `ollama pull llama3.1`, and Atlas talks to it locally. No key, no cloud.

### 4. Advanced: bring your own key

Technical users can paste their own key in Settings for OpenAI, Claude, or OpenRouter. The key is stored only in that browser, on that device. It is sent only with your own chat, test, and voice requests. Atlas does not store or log it, and it is never committed or synced. Use **Test key** to check it, and **Remove key** to delete it from the browser. Server operators can instead set keys in the local `.env` file, see `.env.example`.

Voice works in every path. With no key, Atlas speaks with browser speech. With Atlas Cloud or OpenAI, provider voice is used when available, with browser speech as the fallback. Use **Test voice** in Settings to hear it.

Check the active provider any time by asking Atlas **which AI provider**, or with `GET /api/providers`, which reports configuration status only, never key values. Honest scope: every provider powers chat answers. Local skills, the planner with approval gates, data tools, tasks, memory, and demo work with any provider, and with none. Screen vision works through any configured vision capable provider: OpenAI, Claude, OpenRouter, or local Ollama with a vision model such as llava. Set `ATLAS_VISION_MODEL` to choose a specific vision model. If a provider is missing its key, or a request fails, Atlas says why and falls back to local mode instead of going silent.

### Deploying Atlas Cloud

Atlas Cloud is this same server, deployed once by the publisher, so users just sign in:

1. Deploy Atlas to your host, for example Vercel or a small server.
2. In the server environment only, set the provider and key, for example `ATLAS_PROVIDER=openai` and `OPENAI_API_KEY`, or Claude or OpenRouter equivalents. Never put these in the app, the repo, or any `VITE_` variable. Anything shipped to the browser is public.
3. Set `ATLAS_CLOUD_TOKEN` to a long random secret in the server environment. The cloud endpoints fail closed without it, so nobody can spend your bill through an open endpoint.
4. Put the deployment behind an auth gateway that verifies the user sign in, for example Firebase ID tokens, then forwards requests with the cloud token. The app sends the signed in user token to your gateway. Rate limits are built in. Also set a hard billing cap in the provider console.
5. Publish the app with `VITE_ATLAS_CLOUD_URL` set to your Atlas Cloud address. That address is public information, not a key. Users open Atlas, choose Atlas Cloud, sign in, and talk.

Self hosting for one person is simpler: deploy, set the provider key and `ATLAS_CLOUD_TOKEN`, then enter the cloud address and that token as the access code in Settings.

On Vercel, Atlas deploys as one serverless function. `api/[...path].js` routes every hosted `/api/*` endpoint through `api/_router.js`, so the hosted copy fits the Hobby plan function limit. Installs use `npm ci` with the committed `package-lock.json` as the only lockfile, so native optional dependencies such as lightningcss resolve for the Linux build machine instead of the machine that last edited the project.

Atlas also deploys to Cloudflare Pages. The static build output is `dist`, and `functions/api/[[path]].js` adapts the same `api/_router.js` for Pages Functions, so both hosts serve the same endpoints and can stay live side by side. Build settings, the environment variable names to copy from Vercel, and the Firebase and Google domain steps for the new pages.dev address are in `docs/CLOUDFLARE.md`.

## Accounts, onboarding, and everyday help

Hosted Atlas requires sign in. Guest access is a limited local demo only: demo, briefing, focus timer, help, and templates on that device, with no cloud and no computer control. Local and desktop copies keep the instant start.

With clear consent at sign in, Atlas counts every login, so the admin can see total users, total logins, and who is active, in More, Account, Admin stats. The server verifies the provider token before counting. Stored fields are hashed account id, email, provider, first seen, last login, last active, login count, and consent version. No chat content, no files, no keys. Full setup and privacy notes are in `docs/ACCOUNTS_AND_PRIVACY.md`.

First run shows a short onboarding tour. More also holds starter templates in English and Swahili, plugin skills, accessibility options (large text, high contrast, reduce motion), language choice, and crash reporting consent, which is off by default. Swahili covers sign in, the tour, templates, and settings, and voice recognition follows the chosen language.

Teach mode, undo for file and data actions, offline Ollama guidance, and proactive local reminders are covered in [docs/TEACH_UNDO_OFFLINE_REMINDERS.md](docs/TEACH_UNDO_OFFLINE_REMINDERS.md). Say teach me JavaScript, remind me in 20 minutes to take a break, how does the offline brain work, or undo.

Offline, Atlas loads from cache, read only answers fall back to the last good copy, and messages sent offline queue on the device and send when the connection returns.

Plugin skills are declarative prompt manifests, never arbitrary code. See `docs/PLUGINS.md`.

## Installers and releases

For users, the download links in Quick start always point to the newest GitHub release. The hosted Atlas page shows the same choices, marks the file for the visitor computer, and explains install, Google sign in, and the unsigned beta warning in plain words.

For maintainers, `.github/workflows/release.yml` builds the Windows, macOS, and Linux installers. Push a tag that matches `package.json`, for example `v1.1.0`, to publish a release. Or run the workflow by hand with that tag. Manual runs create a draft unless **publish** is ticked. The workflow checks the tag, runs lint and tests, builds on Windows, macOS, and Linux runners, checks the five expected installer names, adds `SHA256SUMS.txt`, and writes plain download notes.

Stable installer names are set in `package.json` and listed in `src/services/downloads.ts`. Keep both in step, or the latest download links will break.

```bash
npm run dist:win    # Windows NSIS installer, choose folder, desktop shortcut
npm run dist:mac    # macOS DMG for Intel and Apple silicon
npm run dist:linux  # Linux AppImage and deb package
npm run package     # Unpacked build for testing
```

Beta installers are unsigned on purpose until certificates are ready. The workflow sets `CSC_IDENTITY_AUTO_DISCOVERY=false`, Windows executable signing is off in `package.json`, and macOS identity is null. Release builds should be code signed on Windows and signed plus notarized on macOS before wide release. See `SECURITY.md`.

Packaged builds check GitHub releases for updates, ask before downloading, and ask again before restarting to install. Publish configuration lives in `package.json` under `build.publish`, and the release workflow uploads the update metadata files beside the installers. Set `ATLAS_AUTO_UPDATE=off` to disable update checks.

## Atlas Cloud health

Operators can check a deployment without exposing secrets:

```bash
curl https://your-atlas-cloud.example/api/cloud/health
```

The health response reports provider, model, cloud token configured or not, and ready for users. It never returns key or token values. Full deployment steps are in `docs/ATLAS_CLOUD.md`.

## Email and calendar

Atlas connects to Google Gmail and Calendar through OAuth, tied to your signed in Atlas account. The app contains no secrets. An operator sets the Google client id, client secret, and redirect address in the server environment. Tokens stay on the server, encrypted at rest. Microsoft Outlook and Calendar routes are built and stay coming soon until the owner Entra app values are set on the server. Full setup is in docs/CONNECTIONS.md. The production redirect URI is https://atlas-divinejay.pages.dev/api/connections/google/callback.

Scopes are read and draft only. Atlas can read mail and calendar to help plan, and draft replies for review. Sending mail and changing calendar events always need your approval.

```text
GET  /api/connections
POST /api/connections/google/start
GET  /api/connections/google/callback
POST /api/connections/google/disconnect
GET  /api/connections/google/gmail
GET  /api/connections/google/gmail/message?id=...
POST /api/connections/google/gmail/draft
GET  /api/connections/google/calendar
```

Until an operator configures OAuth, Atlas says setup needed and keeps working with drafts and local skills.

## Learning loop

Atlas improves from feedback, in the open:

- Say **feedback: keep answers shorter**, or use the Beta tab form.
- Corrections and preferences become lessons stored locally in `~/.atlas/feedback.json`.
- Ask **what have you learned** to review lessons.
- Lessons guide future answers and plans. Nothing is uploaded by this loop, and Atlas does not rewrite its own code.

## Beta testers

Open the **Beta** tab in Atlas. Run the demo, try one real goal, then send feedback. Beta guidance is in `docs/BETA_TESTERS.md`. Owner steps for durable KV storage, secret rotation, Google verification, installer signing, and the beta loop are in `docs/OWNER_CHECKLIST.md`. The first goal is simple: ten real people, ten real tasks, fix what breaks, then grow.

## Data work

Send CSV data to the local API. Operations are `clean`, `validate`, and `annotate`.

```bash
curl -X POST http://localhost:3000/api/data/csv \
  -H "Content-Type: application/json" \
  -d '{"operation":"clean","csv":"name,email\nDivine,divine@example.com"}'
```

- **Clean** trims fields, drops empty rows, and removes duplicates.
- **Validate** checks required columns, missing values, column counts, and email format. Pass `requiredColumns` to set the rules.
- **Annotate** exports a labelling queue. Pass `labels` for the allowed answers. Each row gets `atlas_label` and `atlas_status` columns, ready for annotation, AI evaluation, and QA.

## API reference

Local server endpoints:

```text
GET  /api/providers           Active AI provider and configuration status. Never returns key values
POST /api/providers/test      Test Atlas Cloud, Ollama, or a bring your own key. Key used once, never stored
POST /api/cloud/chat          Atlas Cloud proxy. Sign in required, key lives in server environment only
POST /api/cloud/tts           Atlas Cloud voice. Sign in required
GET  /api/atlas/skills        Skills registry, with tier and example for each skill
GET  /api/tasks               Task queue, newest first. Filter with ?status=queued
POST /api/tasks               { "title": "Clean the client list", "priority": "high" }
POST /api/tasks/:id/status    { "status": "done", "result": "Cleaned and sent back." }
GET  /api/atlas/memory        Memory notes. Search with ?q=client
POST /api/atlas/memory        { "text": "Client call is on Friday.", "tags": ["client"] }
DELETE /api/atlas/memory/:id  Forget one note
POST /api/planner/plan        { "goal": "organize my Downloads" }
GET  /api/planner/:id         One plan, with steps, trace, and summary
POST /api/planner/run         { "planId": "...", "approveAll": false }
POST /api/planner/approve     { "planId": "...", "stepId": "..." }
GET  /api/demo                What demo mode does
POST /api/demo/run            Run the sample data task
GET  /api/computer/status     Platform, capabilities, tools, emergency stop state
POST /api/computer/action     { "action": "mouse_click", "args": { "x": 100, "y": 200 }, "approved": true }
POST /api/computer/stop       { "stop": true }
GET  /api/computer/audit      Recent audit log entries
POST /api/email/draft         { "to": "a@b.com", "subject": "Hello", "purpose": "Thank them and confirm Friday." }
POST /api/data/csv            { "operation": "clean", "csv": "name,email\nDivine,divine@example.com" }
GET  /api/cloud/health        Atlas Cloud status, never returns secrets
GET  /api/connections         Email and calendar connection status
POST /api/connections/:id/start  Start Google or Microsoft OAuth
POST /api/learning/feedback   Save feedback as a local lesson
GET  /api/learning/summary    Lessons, ideas, ratings, recent feedback
GET  /api/beta                Beta tester information
POST /api/beta/interest       Save beta interest locally
GET  /api/system-check        Live system health
GET  /api/briefing/morning    Morning briefing
POST /api/focus               { "durationMinutes": 50, "task": "Client data" }
```

Voice commands that work in local mode include: run demo, what can you do, beta testers, connect email, feedback keep answers shorter, what have you learned, make a plan to organize my Downloads, run the plan, approve, remember that the client call is on Friday, what do you remember, add task clean the client list, show my tasks, system check, morning briefing, focus for 50 minutes, preview organize Downloads, open YouTube, emergency stop, and resume Atlas.

## Architecture

Atlas has three parts. The **face** is this app, run locally or hosted on the web. The **brain** is the local server in `server.ts`, with the planner in `src/services/planner.ts`, provider choice in `src/services/providers.ts`, and an optional AI provider key for full AI answers. The **hands** are the local computer use core in `src/services/computerUse.ts`, which captures the screen, moves the mouse, types, opens apps, organizes files, drafts email, and runs the data tools, all inside permission tiers with an audit log.

State is local and simple: tasks, memory notes, and the audit log live in `~/.atlas`. Set `ATLAS_STATE_DIR` to move them.

## Optional settings

Copy `.env.example` to `.env` only if you want optional features, like an AI provider key from the section above. The example file contains names only, no values. Local mode stays useful with no `.env` at all. Never commit `.env` or real keys. If a key was ever committed, rotate it in the provider console. Removing it from the current files does not remove it from Git history.

## Build and package

```bash
npm run lint
npm run build
npm run package
```

`npm run package` creates an unpacked desktop build in `release/`. Use `npm run dist:win`, `npm run dist:mac`, or `npm run dist:linux` for installers. Sign Windows builds and notarize macOS builds before wide release.

## About

Atlas is built by Divine Akena, founder of Avan Makerspace, a community makerspace in Kakuma refugee camp, Kenya, helping people learn technology. Atlas carries that same idea to the desktop: powerful tools, explained plainly, with the person always in control.

Download Atlas, open it, sign in with Google, and say **run demo**. Then give it a real goal.
