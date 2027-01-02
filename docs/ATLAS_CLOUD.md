# Atlas Cloud deployment

Atlas Cloud lets anybody install Atlas, sign in, and use full AI answers without handling a key. On Cloudflare Pages the brain is free Cloudflare Workers AI through the `AI` binding. No provider key is needed for that path. Never embed a provider key in the app, the repo, or a `VITE_` variable. Anything shipped to a browser or desktop app can be extracted.

## Free brain on Cloudflare Pages, recommended

1. Deploy Atlas to Cloudflare Pages from this repo. `wrangler.toml` already declares the Workers AI binding named `AI`.
2. In the Cloudflare dashboard, open Workers and Pages, then the Atlas Pages project, then Settings, then Bindings. Add a Workers AI binding named exactly `AI` for Production, and for Preview too if previews should answer. Cloudflare requires this dashboard step for Pages Functions.
3. Make sure sign in works: Firebase variables and `FIREBASE_WEB_API_KEY` are set as server variables, as in [CLOUDFLARE.md](CLOUDFLARE.md). Atlas Cloud chat verifies the signed in Firebase user on the server. Guests cannot use the free brain.
4. Redeploy Production after adding the binding.
5. Optional: set `CLOUDFLARE_AI_MODEL` to another Workers AI text model. The default is `@cf/meta/llama-3.1-8b-instruct-fast`. Leave `ATLAS_PROVIDER` unset, or set it to `cloudflare`.
6. Check `GET /api/health` and `GET /api/cloud/health`. Healthy output shows the Cloudflare provider and `cloudReady` or `readyForUsers` true. It never returns a key or token.

Limits and fallback:

- Per signed in user: 20 Atlas Cloud chats per minute and 300 per day in server memory, plus the shared route rate limits. These protect the free daily Workers AI allowance. For many public users, add Cloudflare rate limiting or AI Gateway limits too.
- If Workers AI is unavailable or the free allowance is spent, Atlas falls back to a configured server OpenRouter, OpenAI, or Claude key if one exists, then to honest local mode. Local Atlas can also use Ollama on the user computer.
- No key belongs in the repo, the app, or a `VITE_` variable for the Workers AI path.

## Deploy checklist

1. Deploy Atlas to a host with HTTPS, for example Vercel or a small server. On Cloudflare Pages, use the free brain steps above instead of a provider key.
2. In server environment variables only, set one provider and key:
   - `ATLAS_PROVIDER=openai` and `OPENAI_API_KEY` (default), or
   - Claude (`anthropic`) or OpenRouter equivalents.
3. Set `ATLAS_CLOUD_TOKEN` to a long random secret in the server environment. Cloud endpoints fail closed without it.
4. Put an auth gateway in front of `/api/cloud/*`. The gateway verifies the signed in user, applies per user rate limits, then forwards with the cloud token. Do not give the cloud token to end users in a public release.
5. Set a hard billing cap and usage alerts in the provider console.
6. Publish the app with `VITE_ATLAS_CLOUD_URL` set to the public Atlas Cloud address. The address is public information, not a key.
7. Check health:

```bash
curl https://your-atlas-cloud.example/api/cloud/health
npm run cloud:health
```

Healthy output reports `status: ok`, the selected provider, whether the cloud token is configured, and `readyForUsers`. It never returns key or token values.

## Endpoints

```text
GET  /api/cloud/health  Configuration status only. Safe for uptime checks
POST /api/cloud/chat    Signed in chat through the server provider
POST /api/cloud/tts     Signed in voice through the server provider
GET  /api/health        General Atlas health, provider, connections
```

## Operator rules

- Rotate provider keys and `ATLAS_CLOUD_TOKEN` if either may have leaked.
- Keep logs free of keys, tokens, email bodies, and screenshots.
- Rate limit by user and by address. Alert on unusual spend.
- Tell users plainly what Atlas Cloud can and cannot do. A hosted copy cannot control a user computer. Local Atlas can, with approval gates.
