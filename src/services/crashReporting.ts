// Crash reporting with consent. Off by default.
//
// With consent on and VITE_ATLAS_CRASH_ENDPOINT set by the operator,
// Atlas sends the error message, app version, page path, and browser
// type. It never sends chat content, files, keys, or form values.
// Without consent or an endpoint, crashes are only kept in a small
// local log on this device that the person can clear.

const LOG_KEY = 'atlas.crashLog.v1';

interface CrashEntry {
  message: string;
  at: string;
  path: string;
}

function scrub(message: string): string {
  return message
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b(sk|pk|api|key|token)[-_][A-Za-z0-9_-]{8,}\b/gi, '[secret]')
    .slice(0, 500);
}

export function loadCrashLog(): CrashEntry[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(saved) ? saved.slice(-10) : [];
  } catch {
    return [];
  }
}

export function clearCrashLog(): void {
  try { window.localStorage.removeItem(LOG_KEY); } catch { /* private window */ }
}

let installed = false;

export function installCrashReporting(getConsent: () => boolean): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const record = (raw: string) => {
    const entry: CrashEntry = { message: scrub(raw), at: new Date().toISOString(), path: window.location.pathname };
    try {
      window.localStorage.setItem(LOG_KEY, JSON.stringify([...loadCrashLog(), entry].slice(-10)));
    } catch { /* private window */ }
    const endpoint = String(import.meta.env.VITE_ATLAS_CRASH_ENDPOINT || '').trim();
    if (!getConsent() || !endpoint) return;
    const payload = JSON.stringify({
      ...entry,
      app: 'atlas',
      version: '1.1.0',
      userAgent: window.navigator.userAgent.slice(0, 200),
    });
    try {
      if (window.navigator.sendBeacon) {
        window.navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }));
      } else {
        void fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
      }
    } catch { /* reporting must never break Atlas */ }
  };
  window.addEventListener('error', (event) => record(event.message || 'Unknown error'));
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason || 'Unhandled rejection');
    record(reason);
  });
}
