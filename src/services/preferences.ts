// Accessibility and privacy preferences. Stored on this device only.

export interface AtlasPreferences {
  largeText: boolean;
  highContrast: boolean;
  reduceMotion: boolean;
  crashReportingConsent: boolean;
  onboardingTourDone: boolean;
}

export const DEFAULT_PREFERENCES: AtlasPreferences = {
  largeText: false,
  highContrast: false,
  reduceMotion: false,
  crashReportingConsent: false,
  onboardingTourDone: false,
};

const KEY = 'atlas.preferences.v1';

export function loadPreferences(): AtlasPreferences {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    return {
      ...DEFAULT_PREFERENCES,
      ...saved,
      // Respect the operating system motion setting on first run.
      reduceMotion: saved.reduceMotion ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: AtlasPreferences): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window */ }
  applyPreferences(prefs);
}

export function applyPreferences(prefs: AtlasPreferences): void {
  const root = document.documentElement;
  root.classList.toggle('atlas-large-text', prefs.largeText);
  root.classList.toggle('atlas-high-contrast', prefs.highContrast);
  root.classList.toggle('atlas-reduce-motion', prefs.reduceMotion);
}
