import assert from 'node:assert/strict';
import { checkSigningFiles, signingStatus } from './check-signing.mjs';

assert.deepEqual(signingStatus({}), { windows: 'unsigned', macos: 'unsigned', errors: [] });

const winPartial = signingStatus({ WIN_CSC_LINK: 'x' });
assert.equal(winPartial.windows, 'partial');
assert.match(winPartial.errors[0], /WIN_CSC_KEY_PASSWORD/);

const macPartial = signingStatus({ CSC_LINK: 'x', CSC_KEY_PASSWORD: 'x' });
assert.equal(macPartial.macos, 'partial');
assert.match(macPartial.errors[0], /APPLE_TEAM_ID/);

const full = signingStatus({
  WIN_CSC_LINK: 'x', WIN_CSC_KEY_PASSWORD: 'x',
  CSC_LINK: 'x', CSC_KEY_PASSWORD: 'x', APPLE_ID: 'x',
  APPLE_APP_SPECIFIC_PASSWORD: 'x', APPLE_TEAM_ID: 'x',
});
assert.deepEqual(full, { windows: 'signed', macos: 'signed', errors: [] });

assert.deepEqual(checkSigningFiles(), []);
console.log('signing tests ok, partial secrets fail, unsigned beta stays honest');
