// Atlas on phones, honest by design.
//
// Today Atlas can be installed as a PWA companion: sign in, talk, plan,
// approve desktop work, and use connected email and calendar features.
// It cannot control a phone yet. Native phone control is a later phase
// and must arrive through the operating system permission systems, a
// paired device record, short lived grants, visible activity, revocation,
// and an audit log. This module is the shared policy hook for that work.
// It deliberately has no execution path.

export type PhonePlatform = 'ios' | 'android' | 'other';

export type PhoneInstallStatus =
  | 'installed'
  | 'prompt_available'
  | 'manual_ios'
  | 'manual_android'
  | 'browser_only';

export interface PhoneInstallGuidance {
  platform: PhonePlatform;
  status: PhoneInstallStatus;
  title: string;
  steps: string[];
  note: string;
}

export const PHONE_COMPANION_NOTE =
  'Atlas on your phone is a companion today. It cannot control your phone or other apps yet.';

export function detectPhonePlatform(userAgent = ''): PhonePlatform {
  const text = userAgent.toLowerCase();
  if (/iphone|ipod/.test(text)) return 'ios';
  // iPadOS can report a Mac user agent, so touch support is checked by
  // the caller when that distinction matters. Do not guess here.
  if (text.includes('android')) return 'android';
  return 'other';
}

export function isPhoneUserAgent(userAgent = ''): boolean {
  return detectPhonePlatform(userAgent) !== 'other';
}

export function getPhoneInstallGuidance(input: {
  userAgent?: string;
  isInstalled?: boolean;
  canPrompt?: boolean;
}): PhoneInstallGuidance {
  const platform = detectPhonePlatform(input.userAgent);

  if (input.isInstalled) {
    return {
      platform,
      status: 'installed',
      title: 'Atlas is installed on this device',
      steps: ['Open Atlas from your home screen and sign in.'],
      note: PHONE_COMPANION_NOTE,
    };
  }

  if (input.canPrompt) {
    return {
      platform,
      status: 'prompt_available',
      title: 'Install Atlas on this phone',
      steps: ['Tap Install Atlas.', 'Confirm the install prompt.', 'Open Atlas from your home screen.'],
      note: PHONE_COMPANION_NOTE,
    };
  }

  if (platform === 'ios') {
    return {
      platform,
      status: 'manual_ios',
      title: 'Add Atlas to your iPhone home screen',
      steps: [
        'Open Atlas in Safari.',
        'Tap Share.',
        'Choose Add to Home Screen.',
        'Tap Add, then open Atlas from the new icon.',
      ],
      note: PHONE_COMPANION_NOTE,
    };
  }

  if (platform === 'android') {
    return {
      platform,
      status: 'manual_android',
      title: 'Install Atlas on your Android phone',
      steps: [
        'Open the browser menu.',
        'Choose Install app or Add to Home screen.',
        'Confirm, then open Atlas from the new icon.',
      ],
      note: PHONE_COMPANION_NOTE,
    };
  }

  return {
    platform,
    status: 'browser_only',
    title: 'Use Atlas in this browser',
    steps: ['Sign in and talk to Atlas here, or install the desktop app for computer control.'],
    note: PHONE_COMPANION_NOTE,
  };
}

export const PHONE_ROADMAP = [
  {
    phase: 'now',
    title: 'Installable phone companion',
    status: 'available',
    detail:
      'PWA install, sign in, voice and chat, plans, approvals, reminders, connected email and calendar, and desktop download guidance.',
  },
  {
    phase: 'next',
    title: 'Native companion apps',
    status: 'planned',
    detail:
      'Android and iOS apps with secure pairing, push notifications, share sheet intake, widgets, shortcuts, and approval requests from the desktop.',
  },
  {
    phase: 'later',
    title: 'Permission based phone help',
    status: 'planned',
    detail:
      'Only actions the phone operating system allows, granted per device and per capability, with expiry, visible activity, revocation, and audit history.',
  },
] as const;

export type PhonePermissionScope =
  | 'notifications'
  | 'share_intake'
  | 'calendar_read'
  | 'contacts_read'
  | 'files_selected'
  | 'location_when_in_use'
  | 'open_app'
  | 'accessibility_actions'
  | 'screen_view';

export interface PhonePermissionDefinition {
  scope: PhonePermissionScope;
  label: string;
  risk: 'low' | 'medium' | 'high';
  confirmation: 'pairing' | 'each_session' | 'each_action';
  availableNow: false;
  note: string;
}

// Every scope is unavailable until a native bridge exists. Listing the
// model now prevents a future integration from quietly inheriting broad
// desktop permissions or treating phone access as one blanket grant.
export const PHONE_PERMISSION_MODEL: PhonePermissionDefinition[] = [
  {
    scope: 'notifications',
    label: 'Send Atlas notifications',
    risk: 'low',
    confirmation: 'pairing',
    availableNow: false,
    note: 'Used for approvals and reminders, never for silent control.',
  },
  {
    scope: 'share_intake',
    label: 'Receive items you share to Atlas',
    risk: 'low',
    confirmation: 'each_action',
    availableNow: false,
    note: 'The user chooses each item in the system share sheet.',
  },
  {
    scope: 'calendar_read',
    label: 'Read phone calendar',
    risk: 'medium',
    confirmation: 'pairing',
    availableNow: false,
    note: 'Separate from Google or Microsoft calendar connections.',
  },
  {
    scope: 'contacts_read',
    label: 'Read phone contacts',
    risk: 'high',
    confirmation: 'each_session',
    availableNow: false,
    note: 'Never upload the full address book by default.',
  },
  {
    scope: 'files_selected',
    label: 'Open files you select',
    risk: 'medium',
    confirmation: 'each_action',
    availableNow: false,
    note: 'System file picker only, no broad storage access.',
  },
  {
    scope: 'location_when_in_use',
    label: 'Use location while Atlas is open',
    risk: 'high',
    confirmation: 'each_session',
    availableNow: false,
    note: 'No background location in the first phone control release.',
  },
  {
    scope: 'open_app',
    label: 'Open another app',
    risk: 'medium',
    confirmation: 'each_action',
    availableNow: false,
    note: 'Opening an app does not grant control inside that app.',
  },
  {
    scope: 'accessibility_actions',
    label: 'Tap, type, or scroll for you',
    risk: 'high',
    confirmation: 'each_action',
    availableNow: false,
    note: 'Android accessibility only where policy allows. iOS does not offer general app control.',
  },
  {
    scope: 'screen_view',
    label: 'See the phone screen',
    risk: 'high',
    confirmation: 'each_session',
    availableNow: false,
    note: 'Visible indicator, short session, immediate stop, and no recording by default.',
  },
];

export interface PhoneControlRequest {
  scope: PhonePermissionScope;
  pairedDeviceId?: string;
  grantExpiresAt?: string;
  userPresent?: boolean;
  actionSummary?: string;
}

export interface PhoneControlAssessment {
  canExecute: false;
  status: 'not_available';
  scope: PhonePermissionScope;
  blockers: string[];
  requiredGates: string[];
  message: string;
}

export function assessPhoneControlRequest(
  request: PhoneControlRequest,
  now = new Date(),
): PhoneControlAssessment {
  const definition = PHONE_PERMISSION_MODEL.find((item) => item.scope === request.scope);
  const blockers = ['Native phone control is not available in Atlas yet.'];

  if (!request.pairedDeviceId) blockers.push('This phone is not paired as a trusted Atlas device.');
  if (!request.grantExpiresAt) {
    blockers.push('No short lived permission grant exists for this action.');
  } else if (Number.isNaN(Date.parse(request.grantExpiresAt)) || Date.parse(request.grantExpiresAt) <= now.getTime()) {
    blockers.push('The permission grant is expired or invalid.');
  }
  if (!request.userPresent) blockers.push('The user must be present and able to stop the session.');
  if (!request.actionSummary?.trim()) blockers.push('Atlas needs a plain language action summary before approval.');

  return {
    canExecute: false,
    status: 'not_available',
    scope: request.scope,
    blockers,
    requiredGates: [
      'Pair this exact phone to the signed in Atlas account.',
      `Grant only ${definition?.label.toLowerCase() || request.scope}, not blanket phone access.`,
      'Use a short lived grant with a visible expiry.',
      definition?.confirmation === 'each_action'
        ? 'Ask approval for this exact action.'
        : 'Ask approval for this session and show that Atlas is active.',
      'Provide an immediate stop and revoke control on the phone.',
      'Write the request, approval, result, and stop event to the audit log.',
      'Never bypass passwords, biometrics, payment confirmation, or system security prompts.',
    ],
    message:
      'Atlas can guide you on this phone today, but it cannot perform that phone action for you yet.',
  };
}
