import assert from 'node:assert';
import { ATLAS_DOWNLOADS, detectDownloadPlatform, recommendedDownload } from '../src/services/downloads';

assert.equal(ATLAS_DOWNLOADS.length, 5);
for (const download of ATLAS_DOWNLOADS) {
  assert.equal(
    download.url,
    `https://github.com/DivineJay-254/Atlas/releases/latest/download/${download.assetName}`,
  );
  assert.ok(!download.assetName.includes(' '));
}
assert.deepEqual(
  ATLAS_DOWNLOADS.map((download) => download.assetName),
  [
    'Atlas-Windows-Setup.exe',
    'Atlas-macOS-arm64.dmg',
    'Atlas-macOS-x64.dmg',
    'Atlas-Linux-x86_64.AppImage',
    'Atlas-Linux-amd64.deb',
  ],
);
assert.equal(detectDownloadPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
assert.equal(detectDownloadPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'macos');
assert.equal(detectDownloadPlatform('Mozilla/5.0 (X11; CrOS x86_64)'), 'chromebook');
assert.equal(detectDownloadPlatform('Mozilla/5.0 (X11; Linux x86_64)'), 'linux');
assert.equal(recommendedDownload('windows')?.assetName, 'Atlas-Windows-Setup.exe');
assert.equal(recommendedDownload('chromebook'), null);
console.log('Download tests passed.');
