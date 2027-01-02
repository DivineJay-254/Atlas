// Email and calendar connections. Google OAuth runs in api/_google.js.
//
// Atlas is for anybody who uses the internet, not only data workers.
// This module prepares safe OAuth connections for Google and Microsoft
// mail and calendar. It contains no secrets. Client ids are public
// identifiers. Client secrets, refresh tokens, and access tokens must
// live only in a server environment or an operating system keychain,
// never in this repo, never in the browser bundle, and never in chat.
//
// Until an operator configures a client id and redirect address, Atlas
// reports setup needed and keeps working with drafts and local skills.

import crypto from 'crypto';

export type ConnectionProviderId = 'google' | 'microsoft';

interface ConnectionDef {
  id: ConnectionProviderId;
  label: string;
  services: string[];
  clientIdEnv: string;
  clientSecretEnv: string;
  redirectEnv: string;
  authEndpoint: string;
  tokenEndpoint: string;
  scopes: string[];
  setupNote: string;
}

export const CONNECTION_PROVIDERS: ConnectionDef[] = [
  {
    id: 'google',
    label: 'Google Gmail and Calendar',
    services: ['Gmail read and draft', 'Google Calendar read'],
    clientIdEnv: 'GOOGLE_OAUTH_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_OAUTH_CLIENT_SECRET',
    redirectEnv: 'GOOGLE_OAUTH_REDIRECT_URI',
    authEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    scopes: [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.compose',
      'https://www.googleapis.com/auth/calendar.readonly',
    ],
    setupNote: 'Create a Google Cloud OAuth web client. Add the exact redirect URI for this Atlas domain, ending in /api/connections/google/callback. Then set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and GOOGLE_OAUTH_REDIRECT_URI in the server environment. The secret stays on the server.',
  },
  {
    id: 'microsoft',
    label: 'Microsoft Outlook and Calendar',
    services: ['Outlook mail read and draft', 'Microsoft calendar read'],
    clientIdEnv: 'MICROSOFT_OAUTH_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_OAUTH_CLIENT_SECRET',
    redirectEnv: 'MICROSOFT_OAUTH_REDIRECT_URI',
    authEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['openid', 'email', 'profile', 'offline_access', 'Mail.Read', 'Mail.ReadWrite', 'Calendars.Read'],
    setupNote: 'Register an app in Microsoft Entra, add the Atlas callback address, then set the client id and redirect address in the server environment. The secret stays on the server.',
  },
];

function env(name: string): string {
  return String(process.env[name] || '').trim();
}

export function connectionDef(id: string): ConnectionDef | null {
  return CONNECTION_PROVIDERS.find((p) => p.id === id) || null;
}

export function connectionStatus() {
  return {
    status: 'success',
    note: 'Google Gmail and Calendar connect with your approval. Atlas reads and drafts only, with no send endpoint.',
    providers: CONNECTION_PROVIDERS.map((def) => {
      const clientIdConfigured = Boolean(env(def.clientIdEnv));
      const redirectConfigured = Boolean(env(def.redirectEnv));
      const secretConfigured = Boolean(env(def.clientSecretEnv));
      return {
        id: def.id,
        label: def.label,
        services: def.services,
        scopes: def.scopes,
        configured: def.id !== 'microsoft' && clientIdConfigured && secretConfigured,
        clientIdConfigured,
        redirectConfigured,
        serverSecretConfigured: secretConfigured,
        connected: false,
        state: def.id === 'microsoft' ? 'coming_soon' : clientIdConfigured && secretConfigured ? 'ready_to_connect' : 'setup_needed',
        setupNote: def.setupNote,
        envNames: {
          clientId: def.clientIdEnv,
          clientSecret: def.clientSecretEnv,
          redirectUri: def.redirectEnv,
        },
      };
    }),
  };
}

export function startConnection(id: string) {
  const def = connectionDef(id);
  if (!def) throw new Error('Choose google or microsoft.');
  const clientId = env(def.clientIdEnv);
  const redirectUri = env(def.redirectEnv);
  if (!clientId || !redirectUri) {
    return {
      status: 'setup_needed',
      provider: def.id,
      label: def.label,
      authUrl: null,
      message: `${def.label} is not configured yet. ${def.setupNote} No secret is needed in the app.`,
      envNames: { clientId: def.clientIdEnv, redirectUri: def.redirectEnv },
    };
  }
  const state = crypto.randomBytes(24).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: def.scopes.join(' '),
    state,
    access_type: 'offline',
    prompt: 'consent',
  });
  if (def.id === 'microsoft') params.set('response_mode', 'query');
  return {
    status: 'ready',
    provider: def.id,
    label: def.label,
    authUrl: `${def.authEndpoint}?${params.toString()}`,
    state,
    message: `Open the ${def.label} sign in page, review the permissions, and approve only if they look right. Atlas asks for read and draft access, not send access.`,
  };
}

export function connectionCallback(id: string, query: Record<string, unknown>) {
  const def = connectionDef(id);
  if (!def) throw new Error('Choose google or microsoft.');
  const code = String(query.code || '').trim();
  const state = String(query.state || '').trim();
  const error = String(query.error || '').trim();
  if (error) {
    return { status: 'cancelled', provider: def.id, message: `${def.label} connection was cancelled or denied. Atlas still works without it.` };
  }
  if (!code || !state) {
    return { status: 'waiting', provider: def.id, message: 'Waiting for the provider callback with a code and state value.' };
  }
  // Token exchange is intentionally not faked here. A production server
  // verifies state against the signed in session, exchanges the code at
  // def.tokenEndpoint with the server secret, encrypts refresh tokens at
  // rest, and never returns tokens to the browser.
  return {
    status: 'callback_received',
    provider: def.id,
    message: 'Callback received. Production token exchange must run on the server with the client secret from the server environment, then store refresh tokens encrypted. Atlas did not store or return any token.',
    tokenEndpoint: def.tokenEndpoint,
    nextSteps: [
      'Verify state against the signed in session.',
      'Exchange the code on the server only.',
      'Encrypt refresh tokens at rest and rotate them.',
      'Ask approval before sending mail or changing calendar events.',
    ],
  };
}
