# Atlas security checklist

Atlas can see screens, move a mouse, type, organize files, draft email, and learn from feedback. That power needs clear rules. This checklist is for the publisher and for anybody deploying Atlas for other people.

## Secrets

- [ ] No provider key, OAuth secret, cloud token, or refresh token in the repo, app bundle, screenshots, issues, or chat.
- [ ] `.env` is ignored by Git. `.env.example` contains names only, no values.
- [ ] Atlas Cloud provider key and `ATLAS_CLOUD_TOKEN` exist only in server environment variables.
- [ ] OAuth client secrets exist only in server environment variables. Client ids are public, secrets are not.
- [ ] Any key that was ever committed is rotated in the provider console. Removing a file does not clean Git history.
- [ ] Git history is checked for exposed secrets before a public release, and history is rewritten or the repo is replaced if needed.
- [ ] Provider billing caps and spend alerts are set.

## User control

- [ ] Read actions need no approval. Mouse, keyboard, screen capture, and opening apps need approval.
- [ ] File moves show a preview first. Organize never deletes.
- [ ] Email is draft first. Sending needs explicit approval.
- [ ] Calendar changes need explicit approval.
- [ ] Emergency stop blocks computer actions at once.
- [ ] Audit log records actions, plans, tasks, and demo runs.
- [ ] Wake word is optional and off by default. Push to talk always works.

## Connections

- [ ] OAuth scopes are the smallest useful set: mail read and draft, calendar read.
- [ ] OAuth state is verified against the signed in session.
- [ ] Refresh tokens are encrypted at rest on the server and never returned to the browser.
- [ ] Users can disconnect a provider and delete stored tokens.
- [ ] Logs never contain tokens, email bodies, screenshots, or private feedback text beyond what the user chose to save locally.

## Release

- [ ] Installers are built from a clean checkout.
- [ ] Windows installer is code signed before wide release.
- [ ] macOS app is signed and notarized before wide release.
- [ ] Linux AppImage and deb package open on a clean machine.
- [ ] First run works with no account and no key.
- [ ] Hosted copy honestly says it cannot control the user computer.
- [ ] Beta feedback page explains where feedback is stored.

## Reporting a problem

If you find a security problem in Atlas, contact the publisher privately with steps to reproduce. Do not post keys, tokens, or private user data in a public issue.

## Hardening now enforced in code

- Hosted API responses carry security headers, and both hosted
  copies set a content security policy, frame denial, referrer
  policy, permissions policy, and transport security.
- Public hosted chat, vision, and voice never spend a publisher
  server provider key. Server keys run only behind the authorized
  Atlas Cloud routes. Bring your own key requests use that key only.
- Hosted routes validate methods, JSON object bodies, message size,
  focus actions, provider names, email shape, and vision image type
  and size. Strict, work, and general routes have rate limit brakes.
- Hosted errors recover with a calm retry message. Logs keep route,
  method, status, and timing only, never bodies or secrets.
- Local Atlas listens on loopback by default. Cross site posts to
  the local API are refused, so a random website cannot drive the
  desktop through the local server. Approval gates and the computer
  audit log still apply to every action.
- The interface has an error boundary with try again and reload.
  Electron restarts a crashed local server a few times, reloads a
  crashed renderer, and keeps outside links out of the HUD window.
- `npm test` runs the secret scan, Cloudflare adapter tests, and
  hardening tests. CI also runs lint, build, and dependency audit.

## Still needs the owner

Step by step owner guidance for KV storage, secret rotation, Google
verification, signing, desktop testing, and the beta loop lives in
[docs/OWNER_CHECKLIST.md](docs/OWNER_CHECKLIST.md).

- Rotate every key that was ever committed, including anything in
  the December 2026 GitHub secret alert. Deleting files does not
  clean Git history. Rewrite history or replace the repo before a
  wide public release if the alert named real keys.
- Set provider billing caps and spend alerts. Rate limits in code
  are per server instance, so use the host rate limiter or a KV
  backed limiter before many public users.
- Complete Google OAuth verification for restricted Gmail scopes
  before public launch.
- Sign Windows installers, sign and notarize macOS builds, and test
  installers on clean machines.
- Bring your own keys live in browser local storage on that device.
  The content security policy lowers script injection risk, but a
  shared or compromised device is still a risk. Remove keys in
  Settings on shared computers.
