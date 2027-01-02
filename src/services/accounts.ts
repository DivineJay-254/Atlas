// Accounts, consent, and login counting.
//
// Hosted Atlas requires sign in. Guest access is a limited local
// demo only. With clear consent at sign in, the client tells the
// server about each login and a light heartbeat, so the admin can
// see total users, total logins, and who is active. The server
// verifies the provider token before counting anything. See
// docs/ACCOUNTS_AND_PRIVACY.md.

import { isFirebaseConfigured } from '../lib/firebase';
import type { AuthSession } from '../types';

export const CONSENT_VERSION = '2027-01-02';
const CONSENT_KEY = 'atlas.accountConsent.v1';
const GUEST_KEY = 'atlas.guestDemo.v1';

export function hasAccountConsent(): boolean {
  try { return window.localStorage.getItem(CONSENT_KEY) === CONSENT_VERSION; } catch { return false; }
}

export function saveAccountConsent(): void {
  try { window.localStorage.setItem(CONSENT_KEY, CONSENT_VERSION); } catch { /* private window */ }
}

export function isGuestDemoChosen(): boolean {
  try { return window.sessionStorage.getItem(GUEST_KEY) === '1'; } catch { return false; }
}

export function chooseGuestDemo(): void {
  try { window.sessionStorage.setItem(GUEST_KEY, '1'); } catch { /* private window */ }
}

export function clearGuestDemo(): void {
  try { window.sessionStorage.removeItem(GUEST_KEY); } catch { /* private window */ }
}

export function isLocalHost(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local');
}

/**
 * Hosted copies require an account. Local and desktop copies keep
 * the instant guest start, and guest demo is always limited.
 * Operators can force the gate anywhere with
 * VITE_ATLAS_REQUIRE_AUTH=true, or relax it with false.
 */
export function authRequiredHere(): boolean {
  const flag = String(import.meta.env.VITE_ATLAS_REQUIRE_AUTH || '').trim().toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return !isLocalHost();
}

export function authConfigured(): boolean {
  return isFirebaseConfigured;
}

async function postJson(path: string, body: unknown, token = ''): Promise<any> {
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(data.message || data.error || `Request failed (${res.status}).`));
  return data;
}

/** Record one login after provider sign in. Consent must be given. */
export async function recordLogin(session: AuthSession): Promise<void> {
  if (!hasAccountConsent() || !session.accessToken) return;
  await postJson('/api/auth/session', {
    provider: session.user.provider,
    consentVersion: CONSENT_VERSION,
    consentGiven: true,
  }, session.accessToken).catch(() => {
    // Counting must never block sign in. The server response is
    // surfaced in admin stats setup instead.
  });
}

export async function sendHeartbeat(session: AuthSession): Promise<void> {
  if (!hasAccountConsent() || !session.accessToken) return;
  await postJson('/api/auth/heartbeat', { consentVersion: CONSENT_VERSION }, session.accessToken).catch(() => {});
}

export interface AdminStats {
  totalUsers: number;
  totalLogins: number;
  activeNow: number;
  active30Days: number;
  loginsToday: number;
  newUsers30Days: number;
  store: string;
  durable: boolean;
  note?: string;
  recentLogins?: Array<{ email: string; provider: string; at: string }>;
}

export async function fetchAdminStats(session: AuthSession, adminToken = ''): Promise<AdminStats> {
  const token = adminToken.trim() || session.accessToken || '';
  const res = await fetch('/api/admin/stats', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(data.message || data.error || `Request failed (${res.status}).`));
  return data.stats as AdminStats;
}
