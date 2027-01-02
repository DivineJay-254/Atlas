import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ShieldCheck, ArrowRight } from 'lucide-react';
import { AtlasRobotAvatar } from './AtlasRobotAvatar';
import { DownloadAtlas } from './DownloadAtlas';
import { authService } from '../services/authService';
import { authConfigured, hasAccountConsent, saveAccountConsent } from '../services/accounts';
import { t, type AtlasLanguage } from '../services/i18n';
import type { AuthSession } from '../types';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void;
  onGuestDemo?: () => void;
  language?: AtlasLanguage;
  onLanguageChange?: (language: AtlasLanguage) => void;
  required?: boolean;
}

const GoogleLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated, onGuestDemo, language = 'en', onLanguageChange, required = false }) => {
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [consent, setConsent] = useState(() => hasAccountConsent());
  const configured = authConfigured();

  const handleGoogleSignIn = async () => {
    if (!consent) {
      setError(language === 'sw' ? 'Tafadhali kubali kwanza, ili Atlas iweze kuhesabu kuingia kwako.' : 'Please agree first, so Atlas can count your login.');
      return;
    }
    saveAccountConsent();
    setError('');
    setIsSubmitting(true);
    try {
      const session = await authService.signInWithGoogle();
      onAuthenticated(session);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in was cancelled. Click the button again to continue.');
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site.');
      } else {
        setError(err?.message || 'Unable to sign in with Google. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full obsidian-grid-canvas flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-x-hidden">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md glass-surface rounded-3xl p-7 sm:p-8 flex flex-col items-center text-center relative z-10"
        role="main"
      >
        {onLanguageChange && (
          <div className="self-end flex gap-1 text-[11px] font-mono">
            {(['en', 'sw'] as AtlasLanguage[]).map((lang) => (
              <button key={lang} type="button" aria-pressed={language === lang} onClick={() => onLanguageChange(lang)}
                className={`px-2 py-1 rounded-lg border cursor-pointer ${language === lang ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>
                {lang === 'en' ? 'English' : 'Kiswahili'}
              </button>
            ))}
          </div>
        )}
        <AtlasRobotAvatar
          status="IDLE"
          isMicActive={false}
          isAwakeWindow={false}
          audioLevel={0}
          waveformBars={[0.2, 0.35, 0.28, 0.42, 0.3, 0.22, 0.38, 0.26]}
          gesture={error ? 'concerned' : 'wave'}
          compact
        />
        <h1 className="mt-3 font-cyber text-3xl font-bold tracking-wider text-white">Atlas</h1>
        <p className="mt-2 text-base font-semibold text-slate-100">{t(language, 'signInTitle')}</p>
        <p className="mt-1.5 text-sm text-slate-400 max-w-sm leading-relaxed">{t(language, 'signInBody')}</p>

        {!configured && (
          <div className="mt-5 w-full flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-950/50 border border-amber-500/35 text-xs text-amber-200 text-left" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t(language, 'authNotConfigured')}</span>
          </div>
        )}
        {error && (
          <div className="mt-5 w-full flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-red-950/50 border border-red-500/35 text-xs text-red-200 text-left" role="alert">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <label className="mt-5 flex items-start gap-2.5 text-left text-xs leading-relaxed text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-cyan-400 shrink-0"
          />
          <span>{t(language, 'consent')}</span>
        </label>

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={isSubmitting || !configured || !consent}
          className="mt-5 w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-lg"
        >
          <GoogleLogo className="w-5 h-5 shrink-0" />
          <span>{isSubmitting ? 'Signing in...' : t(language, 'continueGoogle')}</span>
          {!isSubmitting && <ArrowRight className="w-4 h-4 text-slate-500 ml-auto" />}
        </button>

        {onGuestDemo && (
          <>
            <button
              type="button"
              onClick={onGuestDemo}
              className="mt-3 w-full py-2.5 px-4 rounded-xl border border-slate-600 hover:border-cyan-400/60 text-slate-200 font-medium text-sm cursor-pointer"
            >
              {t(language, 'guestDemo')}
            </button>
            <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">{t(language, 'guestNote')}</p>
          </>
        )}

        <p className="mt-4 text-[11px] text-slate-500">
          <a href="/privacy.html" className="underline hover:text-cyan-300">Privacy Policy</a>
          {' · '}
          <a href="/terms.html" className="underline hover:text-cyan-300">Terms</a>
        </p>

        <div className="mt-3 flex items-center gap-2 text-[11px] font-mono text-cyan-300/80">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
          <span>{required ? 'Account required for hosted Atlas' : 'Optional cloud sync'}</span>
        </div>
      </motion.div>
      <DownloadAtlas />
    </div>
  );
};
