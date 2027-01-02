// Atlas language option. English and Swahili for the main surfaces:
// sign in, onboarding, templates, settings, and status messages.
// Chat itself works in whatever language the person writes or speaks.

export type AtlasLanguage = 'en' | 'sw';

const KEY = 'atlas.language.v1';

export function loadLanguage(): AtlasLanguage {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === 'sw' || saved === 'en') return saved;
    if (window.navigator.language?.toLowerCase().startsWith('sw')) return 'sw';
  } catch { /* private window */ }
  return 'en';
}

export function saveLanguage(language: AtlasLanguage): void {
  try { window.localStorage.setItem(KEY, language); } catch { /* private window */ }
  document.documentElement.lang = language === 'sw' ? 'sw' : 'en';
}

export function speechLanguage(language: AtlasLanguage): string {
  return language === 'sw' ? 'sw-KE' : 'en-CA';
}

const STRINGS = {
  en: {
    signInTitle: 'Sign in to Atlas',
    signInBody: 'Atlas hosted copy needs an account, so your work, memory, and settings stay yours.',
    consent: 'I agree that Atlas records my account email, sign in times, and last active time, so the Atlas team can count users and keep the service safe. Atlas does not sell this data. I can ask for it to be deleted.',
    continueGoogle: 'Continue with Google',
    guestDemo: 'Try the local guest demo',
    guestNote: 'Guest demo is limited: demo, briefing, focus timer, and templates on this device only. No cloud, no computer control, nothing is counted.',
    authNotConfigured: 'Sign in is not configured on this deployment yet. Guest demo is available. The operator needs to set the Firebase web config and server auth variables, see docs/ACCOUNTS_AND_PRIVACY.md.',
    more: 'More',
    templates: 'Templates',
    plugins: 'Plugin skills',
    accessibility: 'Accessibility',
    language: 'Language',
    largeText: 'Large text',
    highContrast: 'High contrast',
    reduceMotion: 'Reduce motion',
    crashConsent: 'Share crash reports',
    crashNote: 'Off by default. When on, Atlas sends the error message, app version, and browser type after a crash. No chat content, no files, no keys.',
    account: 'Account',
    adminStats: 'Admin stats',
    totalUsers: 'Total users',
    totalLogins: 'Total logins',
    activeNow: 'Active now',
    active30: 'Active in 30 days',
    offlineQueued: 'Saved offline. Atlas will send it when you are back online.',
    tourRestart: 'Restart onboarding tour',
    tourNext: 'Next',
    tourBack: 'Back',
    tourSkip: 'Skip tour',
    tourDone: 'Start using Atlas',
    useTemplate: 'Use template',
    enable: 'Enable',
    disable: 'Disable',
    importPlugin: 'Import plugin manifest JSON',
    guestBanner: 'Guest demo mode. Sign in for full Atlas.',
    signIn: 'Sign in',
  },
  sw: {
    signInTitle: 'Ingia kwenye Atlas',
    signInBody: 'Atlas ya mtandaoni inahitaji akaunti, ili kazi yako, kumbukumbu, na mipangilio ibaki yako.',
    consent: 'Nakubali Atlas irekodi barua pepe ya akaunti yangu, nyakati za kuingia, na wakati wa mwisho wa matumizi, ili timu ya Atlas ihesabu watumiaji na kulinda huduma. Atlas haiuzi data hii. Naweza kuomba ifutwe.',
    continueGoogle: 'Endelea na Google',
    guestDemo: 'Jaribu demo ya mgeni',
    guestNote: 'Demo ya mgeni ina mipaka: demo, muhtasari, kipima muda cha umakini, na violezo kwenye kifaa hiki tu. Hakuna wingu, hakuna udhibiti wa kompyuta, hakuna kinachohesabiwa.',
    authNotConfigured: 'Kuingia bado hakujasanidiwa kwenye tovuti hii. Demo ya mgeni inapatikana. Msimamizi anahitaji kuweka usanidi wa Firebase na vigezo vya uthibitishaji, angalia docs/ACCOUNTS_AND_PRIVACY.md.',
    more: 'Zaidi',
    templates: 'Violezo',
    plugins: 'Ujuzi wa programu-jalizi',
    accessibility: 'Ufikivu',
    language: 'Lugha',
    largeText: 'Maandishi makubwa',
    highContrast: 'Utofauti mkubwa',
    reduceMotion: 'Punguza mwendo',
    crashConsent: 'Shiriki ripoti za hitilafu',
    crashNote: 'Imezimwa kwa chaguo-msingi. Ikiwashwa, Atlas hutuma ujumbe wa hitilafu, toleo la programu, na aina ya kivinjari baada ya hitilafu. Hakuna mazungumzo, faili, wala funguo.',
    account: 'Akaunti',
    adminStats: 'Takwimu za msimamizi',
    totalUsers: 'Jumla ya watumiaji',
    totalLogins: 'Jumla ya kuingia',
    activeNow: 'Wanaotumia sasa',
    active30: 'Waliotumia ndani ya siku 30',
    offlineQueued: 'Imehifadhiwa bila mtandao. Atlas itaituma ukirudi mtandaoni.',
    tourRestart: 'Anzisha tena ziara ya kuanza',
    tourNext: 'Inayofuata',
    tourBack: 'Rudi',
    tourSkip: 'Ruka ziara',
    tourDone: 'Anza kutumia Atlas',
    useTemplate: 'Tumia kiolezo',
    enable: 'Washa',
    disable: 'Zima',
    importPlugin: 'Ingiza JSON ya programu-jalizi',
    guestBanner: 'Hali ya demo ya mgeni. Ingia kwa Atlas kamili.',
    signIn: 'Ingia',
  },
} as const;

export type StringKey = keyof typeof STRINGS.en;

export function t(language: AtlasLanguage, key: StringKey): string {
  return STRINGS[language][key] || STRINGS.en[key];
}

export const TOUR_STEPS: Record<AtlasLanguage, Array<{ title: string; body: string }>> = {
  en: [
    { title: 'Talk in normal words', body: 'Type or tap the mic and say your goal, for example: help me apply for jobs, tidy my downloads, or plan my study week.' },
    { title: 'Atlas plans, you approve', body: 'Atlas breaks work into steps. Anything that sends, deletes, pays, or changes your computer waits for your approval first.' },
    { title: 'Templates save time', body: 'Open More, then Templates, for email, CV, study, business, and data work starters. Edit the words, then send.' },
    { title: 'Your account and privacy', body: 'Hosted Atlas needs sign in. With your consent, Atlas counts users and logins for the admin. Guest demo stays on this device and is limited.' },
    { title: 'Works offline too', body: 'If your connection drops, Atlas keeps your message and sends it when you are back. Local mode, briefing, focus, and demo keep working.' },
  ],
  sw: [
    { title: 'Ongea kwa maneno ya kawaida', body: 'Andika au gusa kipaza sauti na sema lengo lako, kwa mfano: nisaidie kuomba kazi, panga vipakuliwa vyangu, au panga wiki yangu ya masomo.' },
    { title: 'Atlas hupanga, wewe huidhinisha', body: 'Atlas hugawanya kazi katika hatua. Chochote kinachotuma, kufuta, kulipa, au kubadili kompyuta yako husubiri idhini yako kwanza.' },
    { title: 'Violezo huokoa muda', body: 'Fungua Zaidi, kisha Violezo, kwa barua pepe, CV, masomo, biashara, na kazi za data. Hariri maneno, kisha tuma.' },
    { title: 'Akaunti na faragha yako', body: 'Atlas ya mtandaoni inahitaji kuingia. Kwa idhini yako, Atlas huhesabu watumiaji na kuingia kwa msimamizi. Demo ya mgeni hubaki kwenye kifaa hiki na ina mipaka.' },
    { title: 'Hufanya kazi bila mtandao pia', body: 'Muunganisho ukikatika, Atlas huhifadhi ujumbe wako na kuutuma ukirudi. Hali ya ndani, muhtasari, umakini, na demo huendelea kufanya kazi.' },
  ],
};
