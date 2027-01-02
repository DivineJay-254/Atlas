// Public desktop downloads. Asset names stay stable from release to
// release, so these GitHub "latest" links always get the newest build.
// The release workflow in .github/workflows/release.yml must keep the
// electron-builder artifact names in package.json in step with this file.

export const ATLAS_RELEASES_URL = 'https://github.com/DivineJay-254/Atlas/releases';
export const ATLAS_LATEST_RELEASE_URL = `${ATLAS_RELEASES_URL}/latest`;

const latestAsset = (assetName: string) => `${ATLAS_RELEASES_URL}/latest/download/${assetName}`;

export type DownloadPlatform = 'windows' | 'macos' | 'linux' | 'chromebook' | 'unknown';

export interface AtlasDownload {
  id: string;
  platform: Exclude<DownloadPlatform, 'chromebook' | 'unknown'>;
  label: string;
  detail: string;
  assetName: string;
  url: string;
  installStep: string;
}

export const ATLAS_DOWNLOADS: AtlasDownload[] = [
  {
    id: 'windows',
    platform: 'windows',
    label: 'Download for Windows',
    detail: 'Windows 10 or 11, 64 bit',
    assetName: 'Atlas-Windows-Setup.exe',
    url: latestAsset('Atlas-Windows-Setup.exe'),
    installStep: 'Open the downloaded file and follow the installer. Atlas adds a desktop shortcut.',
  },
  {
    id: 'macos-arm64',
    platform: 'macos',
    label: 'Download for Mac, Apple silicon',
    detail: 'Mac with M1, M2, M3, or M4 chip',
    assetName: 'Atlas-macOS-arm64.dmg',
    url: latestAsset('Atlas-macOS-arm64.dmg'),
    installStep: 'Open the downloaded file, then drag Atlas into Applications.',
  },
  {
    id: 'macos-x64',
    platform: 'macos',
    label: 'Download for Mac, Intel',
    detail: 'Older Mac with an Intel chip',
    assetName: 'Atlas-macOS-x64.dmg',
    url: latestAsset('Atlas-macOS-x64.dmg'),
    installStep: 'Open the downloaded file, then drag Atlas into Applications.',
  },
  {
    id: 'linux-appimage',
    platform: 'linux',
    label: 'Download for Linux, AppImage',
    detail: 'Most Linux computers, 64 bit',
    assetName: 'Atlas-Linux-x86_64.AppImage',
    url: latestAsset('Atlas-Linux-x86_64.AppImage'),
    installStep: 'Open the downloaded file. If Linux asks, allow it to run as a program in the file properties.',
  },
  {
    id: 'linux-deb',
    platform: 'linux',
    label: 'Download for Linux, Debian package',
    detail: 'Ubuntu, Debian, and similar, 64 bit',
    assetName: 'Atlas-Linux-amd64.deb',
    url: latestAsset('Atlas-Linux-amd64.deb'),
    installStep: 'Open the downloaded package and choose Install.',
  },
];

export function detectDownloadPlatform(userAgent = '', platform = ''): DownloadPlatform {
  const text = `${userAgent} ${platform}`.toLowerCase();
  if (text.includes('cros')) return 'chromebook';
  if (text.includes('windows') || text.includes('win32') || text.includes('win64')) return 'windows';
  if (text.includes('macintosh') || text.includes('mac os') || text.includes('darwin')) return 'macos';
  if (text.includes('linux') || text.includes('x11')) return 'linux';
  return 'unknown';
}

export function recommendedDownload(platform: DownloadPlatform): AtlasDownload | null {
  if (platform === 'windows') return ATLAS_DOWNLOADS[0];
  if (platform === 'macos') return ATLAS_DOWNLOADS[1];
  if (platform === 'linux') return ATLAS_DOWNLOADS[3];
  return null;
}
