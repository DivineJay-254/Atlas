import React, { useMemo } from 'react';
import { Apple, Download, Laptop, Monitor, ShieldAlert, Smartphone, Terminal } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  ATLAS_DOWNLOADS,
  ATLAS_LATEST_RELEASE_URL,
  detectDownloadPlatform,
  recommendedDownload,
  type AtlasDownload,
} from '../services/downloads';

const platformIcon = (download: AtlasDownload) => {
  if (download.platform === 'windows') return <Monitor className="w-5 h-5" aria-hidden="true" />;
  if (download.platform === 'macos') return <Apple className="w-5 h-5" aria-hidden="true" />;
  return <Terminal className="w-5 h-5" aria-hidden="true" />;
};

export const DownloadAtlas: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const platform = useMemo(
    () => detectDownloadPlatform(navigator.userAgent, navigator.platform),
    [],
  );
  const recommended = recommendedDownload(platform);
  const phoneInstall = usePWAInstall();

  return (
    <section
      aria-labelledby="download-atlas-title"
      className={compact
        ? 'bg-slate-900/70 border border-cyan-500/25 rounded-xl p-3 space-y-3 text-left'
        : 'w-full max-w-3xl glass-surface rounded-3xl p-6 sm:p-8 mt-5 text-left relative z-10'}
    >
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 shrink-0">
          <Laptop className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="download-atlas-title" className={compact ? 'text-sm font-semibold text-white' : 'text-2xl font-bold text-white'}>
            Get Atlas on your laptop
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">
            Choose your computer, install Atlas, open it, and sign in with Google. That is it.
            You do not need an API key or any technical setup.
          </p>
          {platform === 'chromebook' && (
            <p className="mt-2 text-sm leading-relaxed text-cyan-200">
              You are on a Chromebook, so keep using Atlas in this browser or install it as an app
              from the browser menu. The Windows, Mac, and Linux files below are for those computers.
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-4">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 shrink-0">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">Atlas on your phone</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-300">
              {phoneInstall.isInstalled
                ? 'Atlas is installed on this device. Open it from your home screen to talk, plan, and approve work.'
                : phoneInstall.isPhone
                  ? phoneInstall.guidance.steps.join(' ')
                  : 'Open this page on your phone. On Android, install Atlas from the prompt or browser menu. On iPhone, use Safari, tap Share, then Add to Home Screen.'}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-amber-200">
              Phone Atlas is a companion today. It cannot control your phone or other apps yet.
              Native apps and permission based phone help are planned.
            </p>
            {phoneInstall.canInstall && !phoneInstall.isInstalled && (
              <button
                type="button"
                onClick={() => void phoneInstall.promptInstall()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/50 bg-cyan-400/15 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25 focus:outline-none focus:ring-2 focus:ring-cyan-300"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> Install Atlas on this phone
              </button>
            )}
          </div>
        </div>
      </div>

      <div className={compact ? 'grid gap-2' : 'grid sm:grid-cols-2 gap-3 mt-5'}>
        {ATLAS_DOWNLOADS.map((download) => {
          const isRecommended = recommended?.id === download.id;
          return (
            <a
              key={download.id}
              href={download.url}
              className={`rounded-2xl border p-4 flex gap-3 items-start transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-300 ${
                isRecommended
                  ? 'bg-cyan-500/15 border-cyan-300/60 hover:bg-cyan-500/25 text-white'
                  : 'bg-slate-950/50 border-slate-700 hover:border-cyan-400/50 text-slate-100'
              }`}
            >
              <span className="text-cyan-300 shrink-0 mt-0.5">{platformIcon(download)}</span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 font-semibold text-sm">
                  {download.label}
                  {isRecommended && (
                    <span className="text-[10px] uppercase tracking-wide bg-cyan-300 text-slate-950 rounded-full px-2 py-0.5">
                      For this computer
                    </span>
                  )}
                </span>
                <span className="block mt-1 text-xs text-slate-400">{download.detail}</span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-200">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /> {download.assetName}
                </span>
              </span>
            </a>
          );
        })}
      </div>

      <ol className="mt-5 grid sm:grid-cols-4 gap-3 text-sm text-slate-300 list-none">
        {[
          'Download the file for your computer.',
          'Install it, then open Atlas.',
          'Sign in with Google.',
          'Tap the mic and talk. No keys to add.',
        ].map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-200 flex items-center justify-center shrink-0 text-xs font-bold">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      {!compact && (
        <div className="mt-5 space-y-2 text-sm leading-relaxed text-slate-400">
          {ATLAS_DOWNLOADS.filter((download, index, all) => all.findIndex((item) => item.platform === download.platform) === index).map((download) => (
            <p key={download.platform}>
              <strong className="text-slate-200 capitalize">{download.platform === 'macos' ? 'Mac' : download.platform}:</strong>{' '}
              {download.installStep}
            </p>
          ))}
        </div>
      )}

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-amber-950/50 border border-amber-500/35 px-3.5 py-3 text-xs leading-relaxed text-amber-100" role="note">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Atlas beta installers are not code signed yet, so Windows or Mac may show an unknown
          publisher warning. Only continue if you downloaded Atlas from this page or the official
          Atlas GitHub release. On Windows choose More info, then Run anyway. On Mac, right click
          Atlas, choose Open, then confirm.
        </span>
      </div>

      <p className="mt-4 text-xs text-slate-400">
        Need an older version or the release notes?{' '}
        <a className="text-cyan-300 underline underline-offset-2" href={ATLAS_LATEST_RELEASE_URL} target="_blank" rel="noreferrer">
          See the latest Atlas release on GitHub
        </a>
        .
      </p>
    </section>
  );
};
