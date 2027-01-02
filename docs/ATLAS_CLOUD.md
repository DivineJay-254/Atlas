# Atlas Cloud deployment

Atlas Cloud lets anybody install Atlas, sign in, and use full AI answers without handling a key. The provider key lives only in the server environment. Never embed a provider key in the app, the repo, or a `VITE_` variable. Anything shipped to a browser or desktop app can be extracted.

## Deploy checklist

1. Deploy Atlas to a host with HTTPS, for example Vercel or a small server.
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
