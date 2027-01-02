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
