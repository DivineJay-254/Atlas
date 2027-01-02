# Download and install Atlas

Atlas should feel like any other desktop app. Download, install, open,
sign in with Google, and talk. Ordinary users never add an API key.

## For users

Use the **Get Atlas on your laptop** section on the hosted Atlas page.
It marks the file for your computer when it can tell. The same files are
in the newest GitHub release:

- Windows 10 or 11: `Atlas-Windows-Setup.exe`
- Mac with Apple silicon: `Atlas-macOS-arm64.dmg`
- Mac with Intel: `Atlas-macOS-x64.dmg`
- Linux, most computers: `Atlas-Linux-x86_64.AppImage`
- Ubuntu or Debian: `Atlas-Linux-amd64.deb`

Install steps:

1. Windows: open the downloaded installer and follow the steps. Atlas
   adds a desktop shortcut.
2. Mac: open the downloaded file and drag Atlas into Applications. If
   you are not sure which Mac file to pick, open the Apple menu, choose
   About This Mac, and look for Apple silicon or Intel.
3. Linux AppImage: open the downloaded file. If Linux asks, allow it to
   run as a program in the file properties.
4. Linux Debian package: open the package and choose Install.
5. Open Atlas, sign in with Google, tap the mic, and talk.

Chromebook users should use hosted Atlas in the browser or install it as
a web app from the browser menu.

## Unsigned beta warning

Beta installers are not code signed yet. Windows or macOS may say the
publisher is unknown. That warning is expected for now, but it is also a
reason to be careful. Only continue if the file came from the hosted
Atlas page or the official Atlas GitHub release.

- Windows: choose More info, then Run anyway.
- Mac: right click Atlas, choose Open, then confirm.

Each release includes `SHA256SUMS.txt`, a fingerprint list for checking
that an installer matches the release file.

## For maintainers

The release workflow is `.github/workflows/release.yml`.

1. Set the version in `package.json`.
2. Push a matching tag, for example `v1.1.0`, or run the workflow by
   hand with that tag.
3. Manual runs create a draft release unless publish is ticked. Tag
   pushes publish and mark the release as latest.
4. Check the release page, download one installer, install it, sign in
   with Google, and test the mic and voice before telling users.

The workflow builds on Windows, macOS, and Linux runners. It runs lint
and tests first, checks the five stable installer names, adds checksums,
and uploads the electron-updater metadata files. Stable names matter:
the hosted page links to `releases/latest/download/<name>`, so renaming
an installer in `package.json` without updating
`src/services/downloads.ts` breaks the download buttons.

Auto update stays consistent with this flow. `package.json` publish
config points at GitHub owner `DivineJay-254`, repo `Atlas`, and
`electron/main.cjs` asks before downloading an update and again before
restarting. Set `ATLAS_AUTO_UPDATE=off` to disable update checks.

Signing is still open work. Until Windows signing and macOS signing
plus notarization are added, keep the unsigned warning on the download
page, in the README, and in release notes. The owner steps for real
certificates, notarization, and clean machine tests are in
[OWNER_CHECKLIST.md](OWNER_CHECKLIST.md).

## Private repo download hosting

The GitHub repo is private, so GitHub release links no longer work for
the public. Host installers in Cloudflare R2 or another public bucket:

1. Create an R2 bucket, for example `atlas-downloads`.
2. Upload the five installers plus `SHA256SUMS.txt` under `latest/`.
3. Give the bucket a public custom domain, for example
   `downloads.example.com`.
4. In Cloudflare Pages project `atlas-divinejay`, set
   `ATLAS_DOWNLOAD_BASE_URL=https://downloads.example.com/latest`
   for Production and Preview, then redeploy.
5. Test every button on the hosted page. Until the variable is set,
   `/api/downloads/<asset>` returns a clear 503 message instead of a
   private GitHub 404.

Auto update from a private GitHub repo also needs a public update feed
or a token. Do not put a GitHub token in the desktop app. Point
electron-updater at the same public bucket in a later release.
