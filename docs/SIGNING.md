# Installer signing prep

Beta installers are unsigned on purpose, with a clear warning in the
app, README, download doc, and release notes. No fake certificates,
ever. Signing turns on only when real owner certificates exist as
GitHub Actions secrets. The release workflow checks for those
secrets, validates them with `scripts/check-signing.mjs`, and patches the build config on the runner only. Partial secret setup fails the release instead of silently shipping a build that looks signed. Signed Windows builds are verified with Authenticode and signed macOS builds with stapler validation before upload. The repo
defaults stay unsigned, so a build with no secrets can never pick
up a stray identity.

## Windows

Owner steps:

1. Get an Authenticode code signing certificate from a certificate
   authority, or use Azure Trusted Signing if eligible. Expect
   identity verification and a yearly cost.
2. Export the certificate as a `.pfx` file with a password.
3. In GitHub repo Settings, Secrets and variables, Actions, add:
   - `WIN_CSC_LINK`: base64 of the `.pfx`, or a secure URL to it.
   - `WIN_CSC_KEY_PASSWORD`: the `.pfx` password.
4. Run the release workflow as a draft first. The workflow detects
   `WIN_CSC_LINK`, sets `signAndEditExecutable` on the runner, and
   electron-builder signs and timestamps the installer.
5. Verify on a clean Windows machine: download, check Properties,
   Digital Signatures shows the publisher, install with no unknown
   publisher warning, sign in, test mic and voice.

## macOS

Owner steps:

1. Join the Apple Developer Program. Expect a yearly cost and
   identity verification.
2. Create a Developer ID Application certificate and export it as
   a `.p12` file with a password.
3. Create an app specific password for notarization.
4. In GitHub Actions secrets, add:
   - `CSC_LINK`: base64 of the `.p12`, or a secure URL to it.
   - `CSC_KEY_PASSWORD`: the `.p12` password.
   - `APPLE_ID`: the Apple ID email.
   - `APPLE_APP_SPECIFIC_PASSWORD`: the app specific password.
   - `APPLE_TEAM_ID`: the developer team id.
5. Run the release workflow as a draft first. The workflow detects
   `CSC_LINK`, removes the unsigned identity, turns on hardened
   runtime with `electron/entitlements.mac.plist`, and
   electron-builder signs, notarizes, and staples.
6. Verify on a clean Mac: download, open with no right click trick,
   sign in, allow microphone, allow Accessibility and Screen
   Recording when Atlas asks, test one approved desktop action and
   emergency stop.

## Linux

AppImage and deb need no signing for beta. Keep `SHA256SUMS.txt`
in every release so users can verify downloads.

## Rules

- Certificates and passwords live only in GitHub Actions secrets.
  Never commit them, never paste them in chat or issues.
- `.gitignore` blocks keystores, `.p12`, `.pfx`, and private keys,
  and the secret scan fails if credential files are tracked.
- Until signed builds are verified on clean machines, keep the
  unsigned beta warning everywhere users download Atlas.
- After signed builds verify, update the warning text in the app,
  README, `docs/DOWNLOAD.md`, and release notes in one small push.
