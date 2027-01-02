# Google verification prep

Atlas uses restricted Gmail scopes, so Google verification is needed
before a wide public launch. This file is the submission checklist.
It contains no secrets. Client secrets go only in the host
environment, never in the repo or chat.

## Production values to use

- App name: Atlas
- Homepage: `https://atlas-divinejay.pages.dev/`
- Privacy policy: `https://atlas-divinejay.pages.dev/privacy.html`
- Terms: `https://atlas-divinejay.pages.dev/terms.html`
- Authorized JavaScript origin: `https://atlas-divinejay.pages.dev`
- Authorized redirect URI:
  `https://atlas-divinejay.pages.dev/api/connections/google/callback`
- Firebase authorized domain: `atlas-divinejay.pages.dev`

If a custom domain replaces the pages.dev host, update every value
above, the Google Cloud client, Firebase authorized domains, and
`GOOGLE_OAUTH_REDIRECT_URI` in Cloudflare at the same time, then
redeploy and retest sign in and Connect Google.

## Scopes, smallest useful set

- `openid`
- `https://www.googleapis.com/auth/userinfo.email`
- `https://www.googleapis.com/auth/userinfo.profile`
- `https://www.googleapis.com/auth/gmail.readonly`
- `https://www.googleapis.com/auth/gmail.compose`
- `https://www.googleapis.com/auth/calendar.readonly`

No Gmail send scope. Atlas has no send endpoint. No Calendar write
scope. Atlas cannot change events. Do not add scopes for features
Atlas does not have, because each scope needs its own justification.

## Scope justification text, ready to paste

Gmail read: Atlas shows the signed in user their latest email when
they ask, for briefings and follow up. Atlas reads only after the
user connects Google and asks. Atlas does not sell email data.

Gmail compose: Atlas creates a Gmail draft only after the user
approves the exact recipient, subject, and body in Atlas. Atlas has
no send endpoint, so sending stays in Gmail under the user control.

Calendar read: Atlas shows the signed in user their next events
when they ask, for briefings and planning. Atlas cannot create,
edit, or delete events.

Token storage: Google tokens are encrypted with AES-256-GCM before
storage. Disconnect deletes stored tokens and asks Google to revoke
access.

## Demo video script for Google review

Record one continuous video on the production domain:

1. Open Atlas and sign in with Google.
2. Open Settings, Email and calendar, choose Connect Google, and
   show the Google consent screen with the Atlas name and scopes.
3. Approve consent and show the connected email in Atlas.
4. Ask for latest email and show the result.
5. Ask for next events and show the result.
6. Ask Atlas to draft an email, show the approval step, approve,
   and show the draft exists in Gmail and was not sent.
7. Disconnect Google in Atlas and show the disconnected state.
8. Show the privacy policy page and point to the Google section.

Use a test account with sample mail and events. Do not show real
private email, tokens, client secrets, or host environment values.

## Before submitting

- [ ] Privacy and terms pages load on the production domain.
- [ ] Homepage loads without sign in and names Atlas clearly.
- [ ] OAuth consent screen name, logo, support email, homepage,
      privacy, and terms match the production values above.
- [ ] Scopes match the list above exactly, nothing extra.
- [ ] Connect Google works end to end on production.
- [ ] Draft approval gate verified, no send path exists.
- [ ] Disconnect and revoke verified.
- [ ] Demo video recorded with a test account.
- [ ] Domain ownership verified in Google Search Console if asked.
- [ ] Security assessment ready if Google asks for one for
      restricted scopes. Budget time and cost for this step.

Until verification is approved, expect an unverified app warning
and a user cap. Keep beta testers informed and do not promise
public Gmail access before approval.
