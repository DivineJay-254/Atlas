// Public installer downloads after the GitHub repo went private.
// Installers belong in a public bucket, for example Cloudflare R2
// with a public custom domain. Set ATLAS_DOWNLOAD_BASE_URL in
// Cloudflare Pages to that base, for example
// https://downloads.example.com/atlas/latest
// Atlas then redirects /api/downloads/<asset> to <base>/<asset>.
// Without that setting Atlas says downloads are being moved instead
// of sending people to a private GitHub release that returns 404.
export const ATLAS_DOWNLOAD_ASSETS = [
  'Atlas-Windows-Setup.exe',
  'Atlas-macOS-arm64.dmg',
  'Atlas-macOS-x64.dmg',
  'Atlas-Linux-x86_64.AppImage',
  'Atlas-Linux-amd64.deb',
  'SHA256SUMS.txt',
];
export function downloadTarget(asset, env = process.env) {
  if (!ATLAS_DOWNLOAD_ASSETS.includes(asset)) return null;
  const base = String(env.ATLAS_DOWNLOAD_BASE_URL || '').trim().replace(/\/$/, '');
  if (!base || !/^https:\/\//.test(base)) return '';
  return `${base}/${asset}`;
}
export function downloadStatus(env = process.env) {
  const configured = Boolean(downloadTarget(ATLAS_DOWNLOAD_ASSETS[0], env));
  return { configured, store: configured ? 'public-bucket' : 'not-configured', note: configured ? 'Installers are served from the configured public download bucket.' : 'Set ATLAS_DOWNLOAD_BASE_URL to a public Cloudflare R2 or Pages download base. Private GitHub releases cannot serve public downloads.' };
}
