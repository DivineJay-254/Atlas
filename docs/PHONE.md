# Atlas on phones

Atlas should live on the phone as well as the computer. The phone version
must be useful now, honest about its limits, and ready for deeper help
later without pretending that a web page can control a phone.

## Available now: installable companion

Atlas is an installable progressive web app.

- Android: open Atlas in Chrome, tap **Install Atlas** when offered, or
  use the browser menu and choose **Install app** or **Add to Home
  screen**.
- iPhone: open Atlas in Safari, tap **Share**, choose **Add to Home
  Screen**, then tap **Add**.
- After install, Atlas opens from the home screen, keeps the signed in
  account flow, and can be used for voice, chat, plans, approvals,
  reminders, connected email and calendar, and data work that fits a
  phone screen.
- The desktop app remains the place for mouse, keyboard, local files,
  terminal, and full computer control.

The phone companion cannot control the phone or other apps today. Atlas
must say that plainly whenever a request needs phone control.

## Next: native companion apps

The next step is a native Android app and a native iOS app built around
the same Atlas account.

Planned companion features:

- Secure device pairing with a short code or QR flow.
- Push notifications for approval requests, reminders, and finished work.
- Share sheet intake, so a user can send a link, photo, document, or text
  to Atlas on purpose.
- Home screen widgets and shortcuts for talk, reminders, and approvals.
- A device list where the user can rename, pause, or revoke each phone.
- Approval requests that show the exact desktop or phone action, the
  device asking, the expiry, and a clear approve or deny choice.

Pairing a phone must not silently grant control. Pairing only proves that
the phone belongs to the signed in account.

## Later: permission based phone help

Phone control has hard operating system limits.

- Android may allow limited automation through accessibility services,
  intents, share targets, notifications, and user selected files. Any
  accessibility use must follow Google Play policy, explain itself in
  plain language, and stay narrow.
- iOS does not allow one app to generally tap, type, or read inside
  other apps. Atlas on iPhone should use Shortcuts, widgets, share
  extensions, notifications, App Intents where available, and guided
  steps. It must not promise Android style control on iPhone.
- Neither platform should be bypassed. Atlas must never enter passwords,
  approve biometrics, confirm payments, defeat lock screens, hide its
  activity, or work around a system security prompt.

## Permission model

Phone permissions are separate grants, not one blanket switch.

| Capability | Risk | Approval |
| --- | --- | --- |
| Notifications | Low | At pairing |
| Receive shared items | Low | Each shared item |
| Read phone calendar | Medium | At pairing |
| Open user selected files | Medium | Each file selection |
| Open another app | Medium | Each action |
| Read contacts | High | Each session |
| Location while Atlas is open | High | Each session |
| See the phone screen | High | Each session |
| Tap, type, or scroll | High | Each action |

Every future phone action must pass all of these gates:

1. The exact phone is paired to the signed in Atlas account.
2. The user granted only the capability needed for the action.
3. The grant is short lived and shows its expiry.
4. Atlas shows a plain language summary before acting.
5. High risk actions ask approval every time.
6. The phone shows that Atlas is active while it works.
7. The user can stop the session immediately on the phone.
8. The user can revoke the device or capability without deleting Atlas.
9. Atlas writes the request, approval, result, and stop event to the
   audit log.
10. Passwords, biometrics, payment confirmation, and system security
    prompts stay with the user.

The shared policy hook is `src/services/phoneCompanion.ts`. Its
`assessPhoneControlRequest` function returns `canExecute: false` until a
real native bridge exists. Do not replace that with a simulated success
path.

## Build order

1. Keep the PWA install flow reliable on Android and iPhone.
2. Add native companion shells with account sign in and device pairing.
3. Add notifications, share intake, widgets, and approval requests.
4. Add Android intents and user selected file flows.
5. Prototype Android accessibility actions behind the permission model,
   with store policy review before release.
6. Add iOS Shortcuts and App Intents where they genuinely help.
7. Run clean phone tests for install, pairing, revoke, expiry, stop,
   audit history, and denied permission recovery.

## Release checks

- Install from the production site on a real Android phone.
- Add to Home Screen from Safari on a real iPhone.
- Sign in, talk, send a plan, approve a desktop step, and sign out.
- Confirm the app says phone control is not available yet.
- Confirm no phone permission is requested just for installing Atlas.
- Confirm microphone permission is requested only when the user chooses
  voice.
