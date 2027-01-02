# Atlas on Cloudflare Pages

Atlas can run on Cloudflare Pages without removing the Vercel setup.
Vercel still uses `vercel.json` and `api/[...path].js`. Cloudflare
Pages serves the same static `dist` build and runs
`functions/api/[[path]].js`, a small adapter around the shared API
router in `api/_router.js`.

## Create the Pages project

Use the Git integration or Wrangler direct upload.

Git integration settings:

- Framework preset: Vite, or None with the commands below.
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: the repository root, so Cloudflare finds
  `functions/` and `wrangler.toml`.
- Node.js version: 20 or newer. Set `NODE_VERSION` to `22` in the
  Pages environment if the project does not already use a current
  Node.js version.

Direct upload from a checkout:

```bash
npm ci
npm run build
npx wrangler pages deploy dist --project-name atlas-divinejay
```

For local Pages testing with the built app and Functions:

```bash
npm run build
npx wrangler pages dev dist
```

`wrangler.toml` turns on `nodejs_compat`, which the shared router
needs for `node:crypto` and `Buffer`. It also declares the Workers
AI binding named `AI`, the free Atlas Cloud brain. For a deployed
Pages project, Cloudflare also needs the binding added in the
dashboard: Workers and Pages, Atlas project, Settings, Bindings, add
Workers AI with variable name `AI` for Production and Preview, then
redeploy. No AI key is needed. Signed in users only can use it, with
per user rate limits, and Atlas falls back to a configured OpenRouter
server key or local mode if Workers AI is unavailable. Optional
server variable `CLOUDFLARE_AI_MODEL` changes the model. The default
is `@cf/meta/llama-3.1-8b-instruct-fast`. `public/_routes.json` sends
only `/api/*` to the Function. `public/_redirects` gives the single
page app its fallback route, and `public/_headers` keeps the app
shell fresh while hashed assets stay cached.

## Environment variables

Copy the values from the existing Vercel project into Cloudflare
Pages, under Settings, then Variables and Secrets. Add them to
Production, and to Preview too if preview deployments should work.
Never put a secret value in this repo, in a `VITE_` variable, or in
chat. Mark secret values as encrypted secrets in Cloudflare.

Build time variables. Vite reads these while building, so changing
one needs a new deployment:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID`, if set on Vercel
- `VITE_ATLAS_REQUIRE_AUTH`, if set on Vercel
- `VITE_ATLAS_CLOUD_URL`, only if Atlas Cloud should point at a
  separate Atlas Cloud address. Update the address if it pointed at
  the old Vercel domain and should now point at Cloudflare.
- `VITE_ATLAS_CRASH_ENDPOINT`, if set on Vercel

Server variables for sign in, accounts, and Google connections:

- `FIREBASE_WEB_API_KEY`
- `ATLAS_ADMIN_EMAILS`
- `ATLAS_ACCOUNT_HASH_SALT`
- `ATLAS_CLOUD_TOKEN`
- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URI`, with the new Cloudflare value below,
  not the copied Vercel value
- `ATLAS_CONNECTION_ENCRYPTION_KEY`, if set on Vercel. Use the same
  value as Vercel if existing encrypted Google tokens in shared KV
  storage must stay readable.
- `ATLAS_KV` Cloudflare KV binding, or `ATLAS_KV_REST_URL` and `ATLAS_KV_REST_TOKEN`. Set these for
  durable login counting, Google tokens, and beta records. Atlas
  uses the Upstash compatible REST store. A Cloudflare KV binding
  is not read by the current router. Setup and checks are in
  [OWNER_CHECKLIST.md](OWNER_CHECKLIST.md).
- `ATLAS_ADMIN_TOKEN`, if set on Vercel

Server variables for AI providers and voice, copy whichever are set
on Vercel:

- `ATLAS_PROVIDER`
- `ATLAS_MODEL`
- `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_TTS_MODEL`,
  `OPENAI_TTS_VOICE`, `OPENAI_VISION_MODEL`
- `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_VISION_MODEL`
- `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`,
  `OPENROUTER_VISION_MODEL`
- `ATLAS_VISION_MODEL`
- `ATLAS_CLOUD_URL`, if set on Vercel, updated if it pointed at the
  old Vercel domain

Microsoft connection variables stay optional until the owner Entra app exists. Without them Atlas reports coming soon:
`MICROSOFT_OAUTH_CLIENT_ID`, `MICROSOFT_OAUTH_CLIENT_SECRET`, and
`MICROSOFT_OAUTH_REDIRECT_URI` with a Cloudflare callback address if
that connection is ever finished.

Do not set `ATLAS_AUTH_ALLOW_UNVERIFIED` on a public deployment.
It is for local development only.

After adding or changing server variables, redeploy Production so
the Function picks them up. After changing a `VITE_` variable,
rebuild and redeploy, because those values are baked into the app.

## After the pages.dev address is known

The production address will look like `https://atlas.pages.dev` or
`https://<project-name>.pages.dev`. Two external settings must learn
the new domain before sign in and Google connection work there.

1. Firebase Authentication, Settings, Authorized domains: add the
   hostname only, for example `atlas.pages.dev`. No scheme, no path.
   Add a custom domain hostname the same way if one is attached.
2. Google Cloud, the existing Atlas OAuth web client: add an
   authorized JavaScript origin `https://<project-name>.pages.dev`
   and an authorized redirect URI
   `https://<project-name>.pages.dev/api/connections/google/callback`.
   Keep the Vercel origin and redirect URI on the same client if
   both hosts should keep working.
3. In Cloudflare Pages, set `GOOGLE_OAUTH_REDIRECT_URI` to that
   exact Cloudflare redirect URI, then redeploy.

Preview deployments get unique subdomains. Firebase sign in and
Google OAuth will not work on a preview subdomain until that exact
hostname and redirect URI are added too, so test sign in and Google
connection on the production domain or a custom domain.

## Check the deployment

- Open `https://<project-name>.pages.dev/api/health`. It should
  return status ok with mode cloudflare and `cloudReady` true once
  the Workers AI binding `AI` is added and Production is redeployed.
- Open `https://<project-name>.pages.dev/api/version`.
- Open the app, hard refresh once, sign in, and try the greeting,
  voice, and gestures.
- Open Settings, then Email and calendar, and connect Google.
- Confirm the old Vercel address still loads. Both hosts share the
  same code and can stay live side by side.
