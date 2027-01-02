// App update flow.
//
// Why this exists: a service worker can keep serving the previous
// Atlas bundle, so a deployed voice fix may not reach the person
// until the browser happens to check for a new worker. Atlas now
// checks for a new worker on load, when the tab becomes visible,
// and every minute. When a new worker takes control, the page
// reloads once. Atlas also compares its bundled version with
// /api/version, fetched with no cache, and offers a clear update
// action that clears cached app files and reloads.

import { ATLAS_BUILD_VERSION } from './naturalSpeech';

export { ATLAS_BUILD_VERSION };

const RELOAD_GUARD_KEY = 'atlas.updateReloadFor.v1';
let reloading = false;

export function reloadForUpdate(version = ATLAS_BUILD_VERSION): void {
  if (reloading) return;
  try {
    if (window.sessionStorage.getItem(RELOAD_GUARD_KEY) === version) return;
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, version);
  } catch { /* private window, still reload once below */ }
  reloading = true;
  window.location.reload();
}

export async function clearAppCachesAndReload(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.update().catch(() => undefined)));
    }
  } catch { /* reload anyway, fresh files matter more */ }
  try { window.sessionStorage.removeItem(RELOAD_GUARD_KEY); } catch { /* ignore */ }
  const url = new URL(window.location.href);
  url.searchParams.set('atlas_update', String(Date.now()));
  window.location.replace(url.toString());
}

export function installServiceWorkerUpdates(onUpdateReady?: () => void): void {
  if (!('serviceWorker' in navigator)) return;
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    onUpdateReady?.();
    reloadForUpdate(`sw-${Date.now()}`);
  });
  const register = async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      const check = () => { void registration.update().catch(() => {}); };
      check();
      window.setInterval(check, 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) onUpdateReady?.();
        });
      });
    } catch { /* Atlas still works without a service worker */ }
  };
  if (document.readyState === 'complete') void register();
  else window.addEventListener('load', () => void register(), { once: true });
}

export async function fetchServerVersion(): Promise<string | null> {
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return typeof data.version === 'string' ? data.version : null;
  } catch {
    return null;
  }
}

export function isNewerVersion(serverVersion: string | null): boolean {
  return Boolean(serverVersion && serverVersion !== ATLAS_BUILD_VERSION);
}
