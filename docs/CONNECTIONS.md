# Email and calendar connections

Atlas can connect to Google Gmail and Google Calendar with the signed in
person's approval. Atlas can read Gmail, read Calendar, and create Gmail
drafts after explicit approval. Atlas has no send endpoint and cannot
change calendar events.

Microsoft Outlook and Calendar remain a setup scaffold for now.

## Google setup for the operator

1. In Google Cloud, enable the Gmail API and the Google Calendar API.
2. Configure the OAuth consent screen. Add the scopes for Gmail read,
   Gmail compose, and Calendar read. While the app is in testing, add
   each tester as a test user.
3. Create an OAuth client of type Web application.
4. Add this exact authorized redirect URI:

   `https://atlas-divinejay.pages.dev/api/connections/google/callback`

5. In Cloudflare Pages project `atlas-divinejay`, Settings, Variables and Secrets, Production, set:

   - `GOOGLE_OAUTH_CLIENT_ID`
   - `GOOGLE_OAUTH_CLIENT_SECRET`
   - `GOOGLE_OAUTH_REDIRECT_URI` with the exact redirect URI above
   - `ATLAS_CONNECTION_ENCRYPTION_KEY` with a long random value
   - `ATLAS_KV` Cloudflare KV binding, or `ATLAS_KV_REST_URL` and `ATLAS_KV_REST_TOKEN` for durable storage
   - `FIREBASE_WEB_API_KEY`, already used to verify Atlas sign in

6. Redeploy. Open Atlas, sign in with Google, open Settings, then
   Email and calendar, and tap Connect Google.

Never put the client secret or the encryption key in the repo, in a
VITE_ variable, or in chat. Server environment only.

## How it works

- Connecting starts from a signed in Atlas session. The server stores a
  one time state value tied to that user for ten minutes.
- Google redirects to `/api/connections/google/callback`. The server
  checks the state, exchanges the code with the client secret, and
  confirms the Google account matches the Atlas sign in email.
- Refresh and access tokens are encrypted with AES-256-GCM before
  storage. With KV configured they survive restarts. Without KV they
  live encrypted in memory on one instance only, and the status panel
  says so plainly.
- Disconnect deletes the stored tokens and asks Google to revoke
  access.

## Endpoints

All endpoints except the callback need the Atlas sign in token.

- `GET /api/connections` for status
- `POST /api/connections/google/start` to begin consent
- `GET /api/connections/google/callback` for the Google redirect
- `POST /api/connections/google/disconnect`
- `GET /api/connections/google/gmail?maxResults=10&q=...`
- `GET /api/connections/google/gmail/message?id=...`
- `POST /api/connections/google/gmail/draft` with `approved: true`,
  `to`, `subject`, and `body`. Draft only. Nothing is sent.
- `GET /api/connections/google/calendar?maxResults=20`

Everything runs through the shared router in `api/_router.js`, served
by the Cloudflare Pages Function in `functions/api/[[path]].js`.
Google verification prep, scope justifications, and the demo video
script are in [GOOGLE_VERIFICATION.md](GOOGLE_VERIFICATION.md).
Public privacy and terms pages live at `/privacy.html` and
`/terms.html` on the production domain.

## Microsoft status

Microsoft Outlook and Calendar are coming soon, not live. Atlas reports
`coming_soon` even if Microsoft environment values exist, because the
callback, encrypted token storage, Outlook routes, and Calendar routes
are not built yet. Owner setup for later: register a Microsoft Entra
app, add redirect
`https://atlas-divinejay.pages.dev/api/connections/microsoft/callback`,
request `openid`, `email`, `profile`, `offline_access`, `Mail.Read`,
`Mail.ReadWrite`, and `Calendars.Read`, set the three
`MICROSOFT_OAUTH_*` server values, then implement and test the routes
with the same approval gates as Google. No send endpoint.
