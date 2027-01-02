import { useEffect, useMemo, useState } from 'react';
import {
  detectPhonePlatform,
  getPhoneInstallGuidance,
  isPhoneUserAgent,
} from '../services/phoneCompanion';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as any).standalone)
    );
  });

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => {
      setIsInstalled(media.matches || Boolean((window.navigator as any).standalone));
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    media.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return choice.outcome === 'accepted';
  };

  const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const canInstall = Boolean(deferredPrompt) && !isInstalled;
  const guidance = useMemo(
    () => getPhoneInstallGuidance({ userAgent, isInstalled, canPrompt: canInstall }),
    [userAgent, isInstalled, canInstall],
  );

  return {
    canInstall,
    isInstalled,
    promptInstall,
    isPhone: isPhoneUserAgent(userAgent),
    phonePlatform: detectPhonePlatform(userAgent),
    guidance,
  };
}
