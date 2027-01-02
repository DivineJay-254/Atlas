# Atlas live test checklist

Run after every production deploy, before telling users. Automated
part first, then the human part on a real device.

## Automated

```bash
npm run test:live
# or another host:
node scripts/live-smoke.mjs https://atlas-divinejay.pages.dev
```

Checks health, build version, cloud brain readiness, beta store,
Google connection state, homepage, privacy, terms, warm greeting
with no honorific, and a clean 404 for unknown routes. Read only,
no sign in, no secrets.

## Human, hosted Atlas

Voice:
- [ ] Hard refresh. Atlas greets warmly by first name, no sir or
      madam, avatar waves.
- [ ] Settings, Test voice. Kokoro woman voice plays. First load
      may download the model, then it is cached.
- [ ] Switch to man voice, test again. Say "change your voice to
      a woman" and confirm Atlas replies in the new voice.
- [ ] Sign out and back in. The account voice choice sticks.
- [ ] While Atlas speaks, talk over it. Volume ducks, then Atlas
      pauses or stops for clear speech, and resumes when quiet.
- [ ] Gestures: listening, thinking, speaking states all show.

Sign in and accounts:
- [ ] Continue with Google works, no sign in not configured error.
- [ ] Consent shows before counting. Sign in twice, admin stats
      show 1 user and 2 logins for that account.
- [ ] Guest demo works and is not counted. Guest gets no cloud
      brain and no computer control.

Brain:
- [ ] Signed in chat answer comes from Atlas Cloud, Cloudflare
      Workers AI, with no key entered by the user.
- [ ] Teach me JavaScript starts a lesson. Quiz me works.
- [ ] Remind me in 2 minutes to stretch. Reminder speaks on time
      while Atlas stays open.

Email and calendar:
- [ ] Settings, Email and calendar, Connect Google completes.
      Unverified app warning is expected until Google verification.
- [ ] Latest email shows. Next events shows.
- [ ] Draft an email, approve it, draft appears in Gmail, nothing
      was sent. There is no send button in Atlas.
- [ ] Disconnect Google. Status shows disconnected, reconnect
      works after redeploy, tokens survive with KV configured.

Download:
- [ ] Get Atlas on your laptop section shows Windows, Mac Apple
      silicon, Mac Intel, Linux AppImage, Linux deb.
- [ ] Buttons download from the latest GitHub release. Unsigned
      beta warning is clear.

## Human, desktop app, each operating system

- [ ] Clean machine install, open, sign in, tap mic, talk.
- [ ] System check shows real CPU and RAM. Morning briefing works.
- [ ] Focus timer starts, counts, and speaks at the end.
- [ ] Vision: camera or screen capture, Atlas describes it.
- [ ] Organize preview on a test folder, approve, files move,
      say undo, files return.
- [ ] Open browser to a safe site. Type into a blank note with
      approval. Emergency stop blocks actions. Resume restores.
- [ ] Check Ollama in Settings lists models or gives plain setup
      steps. Offline guidance is honest about limits.
- [ ] Chromebook: hosted Atlas or web app only, no fake desktop
      control claims.

Record date, build version from `/api/version`, device, and any
failure with exact words said and exact error shown. Fix, push in
a small commit, redeploy, rerun this list.
