// Starter templates for anybody who uses the internet. A template
// fills the message box with a clear goal. The person edits the
// bracketed parts, then sends. Nothing runs without that send.

import type { AtlasLanguage } from './i18n';

export interface AtlasTemplate {
  id: string;
  category: string;
  title: Record<AtlasLanguage, string>;
  prompt: Record<AtlasLanguage, string>;
}

export const TEMPLATES: AtlasTemplate[] = [
  {
    id: 'email-reply',
    category: 'Email',
    title: { en: 'Draft an email reply', sw: 'Andaa jibu la barua pepe' },
    prompt: {
      en: 'Draft a polite email reply to [name] about [topic]. Tone: [friendly and professional]. Key points: [point 1, point 2]. Show me the draft first, do not send it.',
      sw: 'Andaa jibu la barua pepe la heshima kwa [jina] kuhusu [mada]. Sauti: [rafiki na kitaalamu]. Mambo muhimu: [jambo 1, jambo 2]. Nionyeshe rasimu kwanza, usiitume.',
    },
  },
  {
    id: 'job-application',
    category: 'Jobs',
    title: { en: 'Tailor a job application', sw: 'Andaa maombi ya kazi' },
    prompt: {
      en: 'Help me apply for [job title] at [company]. Here is the job description: [paste it]. Tailor my CV summary and cover letter to this job, keep every claim true, and show me both before anything is submitted.',
      sw: 'Nisaidie kuomba kazi ya [cheo] katika [kampuni]. Maelezo ya kazi ni: [bandika]. Rekebisha muhtasari wa CV yangu na barua ya maombi kwa kazi hii, weka kila dai kuwa la kweli, na nionyeshe vyote kabla ya kutuma chochote.',
    },
  },
  {
    id: 'study-plan',
    category: 'Study',
    title: { en: 'Make a study plan', sw: 'Tengeneza mpango wa masomo' },
    prompt: {
      en: 'Make me a [7 day] study plan for [subject]. I have [1 hour] a day. Include practice questions each day and a short quiz at the end of the week.',
      sw: 'Nitengenezee mpango wa masomo wa [siku 7] kwa [somo]. Nina [saa 1] kwa siku. Weka maswali ya mazoezi kila siku na jaribio fupi mwishoni mwa wiki.',
    },
  },
  {
    id: 'business-post',
    category: 'Business',
    title: { en: 'Write a business post', sw: 'Andika chapisho la biashara' },
    prompt: {
      en: 'Write a short social media post for my business [name] selling [product]. Audience: [who]. Include price [price], how to order, and one clear call to action. Give me three versions.',
      sw: 'Andika chapisho fupi la mitandao ya kijamii kwa biashara yangu [jina] inayouza [bidhaa]. Walengwa: [nani]. Weka bei [bei], jinsi ya kuagiza, na wito mmoja wazi wa kuchukua hatua. Nipe matoleo matatu.',
    },
  },
  {
    id: 'clean-data',
    category: 'Data',
    title: { en: 'Clean and check my data', sw: 'Safisha na hakiki data yangu' },
    prompt: {
      en: 'Clean this CSV data, remove duplicates, validate emails and required fields, and build a labelling queue. Show me a preview and the issues first, before changing any file: [paste or attach the CSV]',
      sw: 'Safisha data hii ya CSV, ondoa nakala, hakiki barua pepe na sehemu zinazohitajika, na tengeneza foleni ya kuweka lebo. Nionyeshe hakikisho na matatizo kwanza, kabla ya kubadili faili lolote: [bandika au ambatisha CSV]',
    },
  },
  {
    id: 'meeting-notes',
    category: 'Work',
    title: { en: 'Turn notes into actions', sw: 'Badili maelezo kuwa hatua' },
    prompt: {
      en: 'Turn these meeting notes into decisions, action items with owners, and deadlines. Flag anything unclear instead of guessing: [paste notes]',
      sw: 'Badili maelezo haya ya mkutano kuwa maamuzi, hatua zenye wahusika, na tarehe za mwisho. Onyesha kisichoeleweka badala ya kukisia: [bandika maelezo]',
    },
  },
  {
    id: 'research-brief',
    category: 'Research',
    title: { en: 'Research a topic for me', sw: 'Nifanyie utafiti wa mada' },
    prompt: {
      en: 'Research [topic] for me. Give me a short brief with the key facts, different views, prices or dates if relevant, and links to sources. Tell me what you could not verify.',
      sw: 'Nifanyie utafiti kuhusu [mada]. Nipe muhtasari mfupi wenye mambo muhimu, mitazamo tofauti, bei au tarehe kama zinahusika, na viungo vya vyanzo. Niambie usichoweza kuhakiki.',
    },
  },
  {
    id: 'organize-files',
    category: 'Computer',
    title: { en: 'Organize my files', sw: 'Panga faili zangu' },
    prompt: {
      en: 'Preview how you would organize my [Downloads] folder by type and date. Show me every move first and wait for my approval. Do not delete anything.',
      sw: 'Nionyeshe hakikisho la jinsi ungepanga folda yangu ya [Downloads] kwa aina na tarehe. Nionyeshe kila uhamisho kwanza na usubiri idhini yangu. Usifute chochote.',
    },
  },
  {
    id: 'build-feature',
    category: 'Software engineer',
    title: { en: 'Build a feature like an engineer', sw: 'Jenga kipengele kama mhandisi' },
    prompt: {
      en: 'Act as my software engineer partner. Build [feature] end to end: requirements, design, implementation in my editor, lint, tests and build, code review, small commits, and push to GitHub only with my exact approval. No shortcuts.',
      sw: 'Kuwa mshirika wangu wa uhandisi wa programu. Jenga [kipengele] kuanzia mwanzo hadi mwisho: mahitaji, muundo, ujenzi, majaribio, ukaguzi, na kusukuma GitHub kwa idhini yangu tu.',
    },
  },
  {
    id: 'edit-my-copy',
    category: 'Editor and writer',
    title: { en: 'Edit my writing', sw: 'Hariri maandishi yangu' },
    prompt: {
      en: 'Edit this like a professional editor. Keep my voice, tighten clarity, flag weak claims, and explain the important changes: [paste text]',
      sw: 'Hariri hii kama mhariri mtaalamu. Weka sauti yangu, imarisha uwazi, na eleza mabadiliko muhimu: [bandika maandishi]',
    },
  },
  {
    id: 'support-reply',
    category: 'Customer support',
    title: { en: 'Draft a support reply', sw: 'Andaa jibu la huduma' },
    prompt: {
      en: 'Draft a calm support reply to this customer. Check facts before promising anything, show me the draft, and do not send it: [paste message]',
      sw: 'Andaa jibu la utulivu kwa mteja huyu. Hakiki ukweli kabla ya kuahidi, nionyeshe rasimu, usiitume: [bandika ujumbe]',
    },
  },
  {
    id: 'design-brief',
    category: 'Design',
    title: { en: 'Start a design brief', sw: 'Anza muhtasari wa muundo' },
    prompt: {
      en: 'Help me design [thing] for [audience]. Ask about constraints, research references, propose directions with reasons, and prepare handoff notes.',
      sw: 'Nisaidie kubuni [kitu] kwa [walengwa]. Uliza vikwazo, tafuta mifano, pendekeza mwelekeo wenye sababu, na andaa maelezo ya kukabidhi.',
    },
  },
];
