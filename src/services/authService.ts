import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  isFirebaseConfigured,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { AtlasPermissions, AtlasUserProfile, AuthSession } from '../types';
import { DEFAULT_PERMISSIONS } from '../types';
import { sanitizeVoicePreference, type VoicePreference } from './kokoroVoice';

export interface StoredUserSettings {
  permissions: AtlasPermissions;
  onboardingCompleted: boolean;
  safeMode: boolean;
  voicePreference?: VoicePreference;
}

function sanitizeDisplayName(user: User): string {
  const base = (user.displayName || user.email?.split('@')[0] || 'Atlas User').trim();
  return base.slice(0, 80) || 'Atlas User';
}

function sanitizePhotoUrl(url: string | null): string {
  if (!url || !url.startsWith('https://')) return '';
  return url.slice(0, 500);
}

function sanitizePermissions(raw?: Partial<AtlasPermissions>): AtlasPermissions {
  return {
    apps: raw?.apps !== undefined ? Boolean(raw.apps) : DEFAULT_PERMISSIONS.apps,
    files: raw?.files !== undefined ? Boolean(raw.files) : DEFAULT_PERMISSIONS.files,
    systemSettings:
      raw?.systemSettings !== undefined
        ? Boolean(raw.systemSettings)
        : DEFAULT_PERMISSIONS.systemSettings,
    terminal:
      raw?.terminal !== undefined ? Boolean(raw.terminal) : DEFAULT_PERMISSIONS.terminal,
    screenCapture:
      raw?.screenCapture !== undefined
        ? Boolean(raw.screenCapture)
        : DEFAULT_PERMISSIONS.screenCapture,
  };
}

function userToProfile(user: User): AtlasUserProfile {
  return {
    id: user.uid,
    email: user.email || '',
    displayName: sanitizeDisplayName(user),
    avatarUrl: sanitizePhotoUrl(user.photoURL) || undefined,
    provider: 'google',
    createdAt: user.metadata.creationTime || new Date().toISOString(),
    lastSignInAt: user.metadata.lastSignInTime || new Date().toISOString(),
  };
}

async function userToSession(user: User): Promise<AuthSession> {
  const accessToken = await user.getIdToken().catch(() => '');
  return {
    user: userToProfile(user),
    accessToken,
    expiresAt: Date.now() + 1000 * 60 * 60,
  };
}

export async function loadOrCreateUserSettings(
  user: User
): Promise<StoredUserSettings> {
  if (!isFirebaseConfigured || !db) return { permissions: { ...DEFAULT_PERMISSIONS }, onboardingCompleted: true, safeMode: true };
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const defaults: StoredUserSettings = {
    permissions: { ...DEFAULT_PERMISSIONS },
    onboardingCompleted: false,
    safeMode: true,
  };

  if (!user.emailVerified || !user.email) {
    return defaults;
  }

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data();
    return {
      permissions: sanitizePermissions(data.permissions),
      onboardingCompleted: Boolean(data.onboardingCompleted),
      safeMode: data.safeMode !== false,
      voicePreference: data.voicePreference ? sanitizeVoicePreference(data.voicePreference) : undefined,
    };
  }

  try {
    await setDoc(ref, {
      uid: user.uid,
      email: user.email,
      displayName: sanitizeDisplayName(user),
      photoURL: sanitizePhotoUrl(user.photoURL),
      permissions: defaults.permissions,
      safeMode: defaults.safeMode,
      onboardingCompleted: defaults.onboardingCompleted,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return defaults;
}

export async function saveUserSettings(
  userId: string,
  next: StoredUserSettings
): Promise<void> {
  if (!isFirebaseConfigured || !auth || !db) return;
  const current = auth.currentUser;
  if (!current || current.uid !== userId || !current.emailVerified) return;

  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  try {
    await updateDoc(ref, {
      permissions: sanitizePermissions(next.permissions),
      safeMode: Boolean(next.safeMode),
      onboardingCompleted: Boolean(next.onboardingCompleted),
      ...(next.voicePreference ? { voicePreference: sanitizeVoicePreference(next.voicePreference) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export const authService = {
  getCurrentUser(): User | null {
    return auth?.currentUser || null;
  },

  async signInWithGoogle(): Promise<AuthSession> {
    if (!isFirebaseConfigured || !auth) throw new Error('Cloud sign in is not configured. Atlas local mode is ready without it.');
    const credential = await signInWithPopup(auth, googleProvider);
    return userToSession(credential.user);
  },

  async signOut(): Promise<void> {
    if (auth) await firebaseSignOut(auth);
  },

  onAuthStateChange(
    callback: (session: AuthSession | null, firebaseUser: User | null) => void
  ): () => void {
    if (!isFirebaseConfigured || !auth) { callback(null, null); return () => {}; }
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        callback(null, null);
        return;
      }
      const session = await userToSession(user);
      callback(session, user);
    });
  },
};

export function getUserInitials(user: AtlasUserProfile): string {
  const source = user.displayName || user.email || 'A';
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
