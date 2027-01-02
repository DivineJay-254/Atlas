# Accounts, login counting, and privacy

Atlas hosted copy requires an account. Guest access is a limited
local demo only: demo, briefing, focus timer, help, and templates
on that device. Guests get no cloud, no provider keys, and no
computer control, and guests are not counted.

Local and desktop copies keep the instant start. Operators can
force the sign in gate anywhere with `VITE_ATLAS_REQUIRE_AUTH=true`,
or relax it with `false`.

## Consent

Before sign in, Atlas shows this in plain words, in English or
Swahili:

> I agree that Atlas records my account email, sign in times, and
> last active time, so the Atlas team can count users and keep the
> service safe. Atlas does not sell this data. I can ask for it to
> be deleted.

No consent, no counted login. The consent version is stored with
the account record.

## What is stored

For each account, Atlas stores only:

- A hashed account id. The provider subject is hashed with
  `ATLAS_ACCOUNT_HASH_SALT` before storage.
- Email and provider name, for example Google.
- First seen time, last login time, last active time.
- Login count and consent version.
- A recent login list, capped at the last 1000 logins.

Atlas does not store chat content, files, keys, or passwords in the
account record. Passwords stay with the identity provider.

## How counting works

1. The person signs in with the provider, for example Google
   through Firebase Authentication.
2. The app sends the provider ID token to `POST /api/auth/session`
   with the consent flag.
3. The server verifies the token with Firebase Identity Toolkit.
   It never trusts a profile sent by the browser.
4. The server creates or updates the account record and adds one
   login. Every login is counted, including repeat logins.
5. While signed in, the app sends a heartbeat every five minutes
   to `POST /api/auth/heartbeat`, so active users can be counted.

## Admin stats

`GET /api/admin/stats` returns total users, total logins, logins
today, active now (seen in the last 15 minutes), active in 30
days, new users in 30 days, and recent logins.

Access needs one of:

- A signed in email listed in `ATLAS_ADMIN_EMAILS`, or
- The `ATLAS_ADMIN_TOKEN` bearer token, server environment only.

The app shows these numbers in More, Account, Admin stats.

## Operator setup

Client, public Firebase web config:

```text
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
```

Server environment only:

```text
FIREBASE_WEB_API_KEY
ATLAS_ADMIN_EMAILS
ATLAS_ADMIN_TOKEN
ATLAS_ACCOUNT_HASH_SALT
```

Storage:

- Local server: `~/.atlas/accounts.json`, durable on that computer.
- Hosted serverless: set `ATLAS_KV_REST_URL` and
  `ATLAS_KV_REST_TOKEN` (Upstash compatible REST) for durable
  totals across instances. Without them, counting is in memory per
  instance and admin stats say so plainly.

`ATLAS_AUTH_ALLOW_UNVERIFIED=1` exists for local development only.
Never set it on a public deployment. It lets a development profile
be counted without token verification.

## Deletion

A person can ask for their account record to be deleted. The
operator removes their entry from the account store and the recent
login list. Deleting the identity provider account itself happens
in Firebase Authentication.

## Crash reporting

Crash reporting is separate and off by default. It needs its own
consent toggle in More, Accessibility. With consent and
`VITE_ATLAS_CRASH_ENDPOINT` set, Atlas sends the scrubbed error
message, app version, page path, and browser type. No chat
content, no files, no keys, no email addresses.
