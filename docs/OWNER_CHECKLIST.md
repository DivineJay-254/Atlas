# Atlas owner checklist

Work only the owner can finish, in the order that unblocks users.
Code side items are already in the repo. Nothing here needs a secret
pasted into chat, an issue, or the repo. Secrets go straight into the
host environment settings.

## 1. Durable storage, KV

Without KV, hosted login counting, Google tokens, and beta records
live in memory on one server instance and can vanish on restart.
Atlas says so plainly in the interface and in `/api/health`
(`betaStore` is `cloudflare-kv`, `kv`, or `none`, and `downloads.configured` is true).

1. In Cloudflare, create a KV namespace, for example `atlas-store`.
2. In Pages project `atlas-divinejay`, Settings, Bindings, add a KV
   namespace binding named exactly `ATLAS_KV` for Production and
   Preview. Atlas code prefers this native binding. The old Upstash
   REST names `ATLAS_KV_REST_URL` and `ATLAS_KV_REST_TOKEN` still work
   as a fallback.
3. Create a public R2 bucket for installers, upload the five files
   plus `SHA256SUMS.txt` under `latest/`, add a public custom domain,
   and set `ATLAS_DOWNLOAD_BASE_URL` in Pages to that `latest` address.
   The GitHub repo is private, so public downloads cannot use GitHub
   release links.
4. Also confirm these names exist in Production, values never in
   the repo: `FIREBASE_WEB_API_KEY`, `ATLAS_ADMIN_EMAILS`,
   `ATLAS_ACCOUNT_HASH_SALT`, `ATLAS_CLOUD_TOKEN`,
   `ATLAS_CONNECTION_ENCRYPTION_KEY`, `GOOGLE_OAUTH_CLIENT_ID`,
   `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`.
5. Redeploy, then check `/api/health`, sign in twice with the same
   account, and confirm admin stats show 1 user and 2 logins.
6. Connect Google, restart or redeploy, and confirm the connection
   is still there. Send beta feedback and confirm the reply says it
   was saved.

Keep `ATLAS_CONNECTION_ENCRYPTION_KEY` stable. Changing it makes
stored Google tokens unreadable and forces everyone to reconnect.
Changing `ATLAS_ACCOUNT_HASH_SALT` recounts users as new people.

## 2. Secret rotation and history

GitHub flagged possible secrets in this repo in December 2026.
Deleting a file does not clean history. Treat every key that was
ever committed as exposed until it is rotated.

Audit on 2 January 2027 scanned all 129 commits then on GitHub
main plus local history, types only, no values printed. The only
credential shaped item ever committed was the Firebase web config
in `firebase-applet-config.json`, since removed and now blocked by
the secret scan. No OpenAI, Anthropic, OpenRouter, Google OAuth
client secret, GitHub token, or private key pattern was found in
history. Still check the December 2026 GitHub alert itself, since
only the alert names the exact item GitHub saw.

1. Firebase web API key, the one item found. A Firebase web key is
   an identifier, not a server secret, but it was public. In Google
   Cloud Console, APIs and Services, Credentials, restrict that key
   to the Atlas production domains and only the APIs Atlas uses, or
   create a replacement key, update `VITE_FIREBASE_API_KEY` and
   `FIREBASE_WEB_API_KEY` in Cloudflare, redeploy, test sign in,
   then delete the old key. Restricting first is the safe order.
2. Google OAuth client secret. Create a new secret for the AtlasWeb
   client, paste it straight into Cloudflare as
   `GOOGLE_OAUTH_CLIENT_SECRET`, redeploy, test Connect Google,
   then disable the old secret.
3. Any provider key ever used with Atlas, OpenAI, Anthropic, or
   OpenRouter, even if not found in history. If it was ever pasted
   into a file, screenshot, or chat, create a new key, update the
   host environment, redeploy, test, then revoke the old key. Set
   billing caps and spend alerts in each console.
4. Rotate `ATLAS_CLOUD_TOKEN` and `ATLAS_ADMIN_TOKEN` the same way, in Cloudflare variables and secrets only.
5. Turn on provider billing caps and spend alerts before inviting
   the public.
6. Decide with care before any history rewrite. Rewriting history
   breaks clones and links, and it does not unexpose a key. Rotation
   first, always. Rewrite or replace the repo only after rotation,
   and only with a clear plan for collaborators.
7. Keep `npm run check:secrets` in CI. It scans tracked files for
   common key shapes and tracked env files.

## 3. Google verification

Gmail read and compose are restricted scopes. Until Google verifies
Atlas, users see an unverified app warning and a user cap applies.

1. OAuth consent screen: app name Atlas, support email, logo,
   homepage on the production domain, privacy policy page, and
   terms page. The privacy page must say what Atlas reads, why,
   how tokens are stored encrypted, and how to disconnect.
2. Scopes, smallest useful set only: openid, email, profile,
   Gmail read, Gmail compose for drafts, Calendar read. No send
   scope, because Atlas has no send endpoint.
3. Authorized domains: every production host, for example
   `atlas-divinejay.pages.dev`. Add a custom domain here too when
   one exists, and update the redirect URI in Google Cloud, in
   Firebase authorized domains, and in `GOOGLE_OAUTH_REDIRECT_URI`
   at the same time.
4. Prepare the verification video: sign in, connect Google, show
   latest email, show next events, create a draft only after
   approval, show that sending stays in Gmail, then disconnect.
5. Submit for verification before a wide public launch. Keep test
   users working while review runs. Full checklist, paste ready
   scope justifications, and demo video script:
   [GOOGLE_VERIFICATION.md](GOOGLE_VERIFICATION.md). Privacy and
   terms pages ship in `public/privacy.html` and
   `public/terms.html`.

## 4. Installer signing

Beta installers are unsigned on purpose, with a clear warning. No
fake certificates. Real signing needs owner accounts.

Windows:
1. Get an Authenticode code signing certificate, or use a cloud
   signing service such as Azure Trusted Signing if eligible.
2. Store the certificate and password only as GitHub Actions
   secrets, for example `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD`.
3. In the release workflow, remove `signAndEditExecutable: false`
   handling for signed runs and let electron-builder sign and
   timestamp. Keep unsigned builds clearly labelled beta.

macOS:
1. Join the Apple Developer Program and create a Developer ID
   Application certificate.
2. Store the certificate, password, Apple ID, app specific
   password, and team id only as GitHub Actions secrets.
3. Set hardened runtime on, add entitlements for microphone and
   accessibility prompts, sign, then notarize and staple.
4. Test on a clean Mac: download, open with no right click trick,
   sign in, allow microphone, allow accessibility and screen
   recording when Atlas asks, then test mouse and keyboard actions
   with approval.

Linux: AppImage and deb need no signing for beta. Keep
`SHA256SUMS.txt` in every release so users can verify downloads.

Clean machine test, every release, before telling users:
- Windows, Mac Apple silicon, Mac Intel if available, Linux.
- Install, open, sign in with Google, tap mic, hear Kokoro voice,
  switch woman and man voice, run demo, approve one desktop action,
  press emergency stop, confirm actions block, resume.

## 5. Desktop control readiness

Automated tests cover validation, approval gates, emergency stop,
hosted honesty, and audit privacy. Real mouse and keyboard control
still needs a person on each operating system.

- Linux X11: install `xdotool` plus `scrot` or `grim`.
- Linux Wayland: `grim` captures, but `xdotool` cannot drive other
  apps. Atlas must keep saying so instead of faking control.
- macOS: install `cliclick`, grant Accessibility and Screen
  Recording to Atlas in System Settings, Privacy and Security.
- Windows: no extra tool. PowerShell drives cursor and keys.
- Chromebook: hosted Atlas or the web app. The Linux container
  cannot control the whole ChromeOS desktop.

Test script for a person: status, screen capture, move mouse to a
safe corner, click a harmless target, type into a blank note, press
ctrl+s, open browser, emergency stop, confirm blocked, resume.

## 6. Beta feedback loop

Goal: ten real people, ten real tasks, fix what breaks, then grow.

1. Invite testers with one link, the hosted Atlas page, and one
   clear ask: try one real task and send feedback in the Beta tab.
2. With KV configured, hosted beta interest and feedback are stored
   durably, capped at 500 records each, deduplicated by email hash
   for interest. Without KV, Atlas tells the tester it was not
   saved. Never claim storage that did not happen.
3. Each week: read feedback, group by theme, fix the top break,
   ship, and tell testers what changed. Ask the same people to try
   again. A tester who returns is worth more than a new signup.
4. Track only what matters: sign ins, unique users, tasks tried,
   tasks finished, feedback sent, and crashes reported with consent.
5. Do not post the marketing video or invite the public until the
   owner approves the exact place and words.

## 7. Before wide public release

- [ ] KV durable storage verified on production.
- [ ] Every exposed key rotated, billing caps on.
- [ ] Google verification submitted or approved.
- [ ] Windows signed, macOS signed and notarized, clean machine
      tests passed.
- [ ] Host rate limiter or KV backed limiter in front of hosted
      routes, because in code limits are per instance.
- [ ] Privacy and terms pages live on the production domain.
- [ ] One real beta round finished and fixes shipped.
