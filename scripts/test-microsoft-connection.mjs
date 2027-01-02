// Microsoft connection must stay safe with no owner env configured:
// coming_soon status, start refuses, no send scope, draft approval gate.
import assert from 'node:assert/strict';

delete process.env.MICROSOFT_OAUTH_CLIENT_ID;
delete process.env.MICROSOFT_OAUTH_CLIENT_SECRET;
delete process.env.MICROSOFT_OAUTH_REDIRECT_URI;

const ms = await import('../api/_microsoft.js');
const { hostedRoutePaths } = await import('../api/_router.js');

assert.equal(ms.microsoftConfig().configured, false);
assert.ok(!ms.MICROSOFT_SCOPES.some((s) => /send/i.test(s)), 'no send scope');
assert.ok(ms.MICROSOFT_SCOPES.includes('Mail.ReadWrite'));
assert.ok(ms.MICROSOFT_SCOPES.includes('Calendars.Read'));

const status = await ms.microsoftStatusFor({ headers: {} });
assert.equal(status.state, 'coming_soon');
assert.equal(status.configured, false);
assert.equal(status.connected, false);
assert.match(status.setupNote, /coming soon/i);
assert.match(status.redirectUri, /\/api\/connections\/microsoft\/callback$/);

const start = await ms.startMicrosoftConnection({ headers: {} });
assert.equal(start.status, 501);
assert.equal(start.body.status, 'coming_soon');
assert.ok(!JSON.stringify(start).includes('authUrl'), 'no auth url without config');

const draft = await ms.outlookDraft({ headers: {}, body: { to: 'a@example.com', subject: 'Hi', body: 'Hello' } });
assert.equal(draft.status, 400);
assert.equal(draft.body.status, 'approval_needed');

const callback = await ms.microsoftCallback({ code: 'x', state: 'y' });
assert.equal(callback.ok, false);

for (const route of [
  '/api/connections/microsoft/start',
  '/api/connections/microsoft/callback',
  '/api/connections/microsoft/disconnect',
  '/api/connections/microsoft/mail',
  '/api/connections/microsoft/mail/message',
  '/api/connections/microsoft/mail/draft',
  '/api/connections/microsoft/calendar',
]) assert.ok(hostedRoutePaths.includes(route), `route ${route}`);
assert.ok(!hostedRoutePaths.some((r) => /microsoft.*send/.test(r)), 'no microsoft send route');

console.log('microsoft connection ok, coming soon without env, no send path');
