// Natural conversation layer for Atlas.
//
// People should not need exact commands. This module turns everyday
// speech into a clear intent, keeps a small context summary across
// tasks, resolves short follow ups like "run it" or "approve that",
// and gives the interface plain working status text. It is pure and
// shared by the browser app and the local server. Anybody who uses
// the internet should be able to talk to Atlas in normal words.

export type AtlasIntent =
  | 'greeting' | 'thanks' | 'time' | 'date' | 'help' | 'demo' | 'briefing'
  | 'system' | 'focus' | 'vision' | 'plan' | 'run-plan' | 'approve'
  | 'remember' | 'recall' | 'task-add' | 'task-list' | 'organize'
  | 'open' | 'email' | 'data' | 'status' | 'context' | 'retry'
  | 'emergency-stop' | 'resume' | 'teach' | 'reminder' | 'undo' | 'offline' | 'chat';

export interface ConversationTurn { role?: string; content?: string }
export interface ConversationContext {
  lastUserGoal: string;
  lastAssistantReply: string;
  lastIntent: AtlasIntent | '';
  recentTopics: string[];
  summary: string;
}
export interface UnderstoodMessage {
  original: string;
  normalized: string;
  command: string;
  intent: AtlasIntent;
  confidence: number;
  statusLabel: string;
  statusDetail: string;
  needsScreen: boolean;
  isFollowUp: boolean;
}

const STATUS: Record<AtlasIntent, [string, string]> = {
  greeting: ['Replying', 'Saying hello.'],
  thanks: ['Replying', 'Wrapping up.'],
  time: ['Checking the time', 'Reading your local clock.'],
  date: ['Checking the date', 'Reading your local calendar.'],
  help: ['Listing what I can do', 'Gathering Atlas skills.'],
  demo: ['Running the demo', 'Cleaning sample data and building the queue.'],
  briefing: ['Preparing your briefing', 'Gathering time, system, focus, and notes.'],
  system: ['Checking your computer', 'Reading CPU, memory, disk, and battery.'],
  focus: ['Setting your focus timer', 'Starting or checking the countdown.'],
  vision: ['Looking', 'Preparing camera or screen vision.'],
  plan: ['Making a plan', 'Breaking your goal into safe steps.'],
  'run-plan': ['Running the plan', 'Working step by step. Approval gates will pause.'],
  approve: ['Continuing the plan', 'Running the step you approved.'],
  remember: ['Saving to memory', 'Keeping that note on this computer.'],
  recall: ['Checking memory', 'Finding what you asked Atlas to remember.'],
  'task-add': ['Adding your task', 'Putting it in the task queue.'],
  'task-list': ['Checking your tasks', 'Reading the task queue.'],
  organize: ['Previewing your files', 'Showing moves first. Nothing moves yet.'],
  open: ['Opening that for you', 'Waiting for approval where needed.'],
  email: ['Drafting your email', 'Writing a draft for your review. Nothing sends.'],
  data: ['Preparing data tools', 'Getting cleaning, validation, and labelling ready.'],
  status: ['Checking status', 'Confirming what Atlas can do here.'],
  context: ['Checking our context', 'Recalling what we were working on.'],
  retry: ['Trying again', 'Retrying the last request.'],
  'emergency-stop': ['Stopping Atlas actions', 'Blocking computer actions now.'],
  resume: ['Resuming Atlas', 'Releasing the emergency stop.'],
  teach: ['Starting teach mode', 'Preparing your lesson, example, exercise, and quiz.'],
  reminder: ['Saving your reminder', 'Keeping it on this device. Atlas will speak up when it is time.'],
  undo: ['Undoing that', 'Putting files or data back the way they were.'],
  offline: ['Checking offline brain', 'Looking for Ollama on this computer.'],
  chat: ['Thinking', 'Understanding your request and preparing a reply.'],
};

export function normalizeSpeech(input: string): string {
  let text = String(input || '').trim().replace(/\s+/g, ' ');
  text = text.replace(/^(hey|hi|hello|okay|ok)\s+atlas[\s,]+/i, '');
  text = text.replace(/^(um+|uh+|erm+|well|so)[\s,]+/i, '');
  text = text.replace(/^(please\s+)?(can|could|would|will)\s+you\s+(please\s+)?/i, '');
  text = text.replace(/^i\s+(want|need|would like)\s+you\s+to\s+/i, '');
  text = text.replace(/^help\s+me\s+(to\s+)?/i, '');
  const swaps: Array<[RegExp, string]> = [
    [/\bwhat'?s\b/gi, 'what is'],
    [/\bhow'?s\b/gi, 'how is'],
    [/\bi'?m\b/gi, 'i am'],
    [/\bdon'?t\b/gi, 'do not'],
    [/\bcan'?t\b/gi, 'cannot'],
    [/\btidy up\b/gi, 'organize'],
    [/\bclean up\b/gi, 'organize'],
    [/\bsort out\b/gi, 'organize'],
    [/\bmy downloads folder\b/gi, 'my Downloads'],
    [/\bdownloads folder\b/gi, 'Downloads'],
    [/\bcheck (how )?(my )?(computer|machine|laptop|pc)( is doing| health)?\b/gi, 'run a system check'],
    [/\bhow is my (computer|machine|laptop|pc)( doing)?\b/gi, 'run a system check'],
    [/\bgive me (a |the )?(morning |daily )?briefing\b/gi, 'activate morning briefing'],
    [/\bstart (a )?(focus|deep work)( session)?\b/gi, 'focus'],
    [/\bshow me (a |the )?demo\b/gi, 'run demo'],
    [/\bmake a plan for\b/gi, 'make a plan to'],
    [/\bplan for\b/gi, 'make a plan to'],
    [/\badd (this )?to my (list|tasks)\b/gi, 'add task'],
    [/\bremind me that\b/gi, 'remember that'],
    [/\bdo not forget that\b/gi, 'remember that'],
    [/\bwhat did i ask you to remember\b/gi, 'what do you remember'],
    [/\bwhat are we (doing|working on)\b/gi, 'where were we'],
    [/\bwhere did we (leave off|stop)\b/gi, 'where were we'],
  ];
  for (const [re, value] of swaps) text = text.replace(re, value);
  return text.replace(/\s+/g, ' ').trim();
}

function cleanTopic(text: string): string {
  return text.replace(/^(make a plan to|plan to|add task:?|remember that)\s+/i, '').slice(0, 90);
}

export function buildConversationContext(
  turns: ConversationTurn[] = [],
  extras: { notes?: string[]; tasks?: string[]; lastIntent?: string } = {},
): ConversationContext {
  const recent = turns.filter((t) => String(t.content || '').trim()).slice(-12);
  const userTurns = recent.filter((t) => t.role !== 'assistant');
  const assistantTurns = recent.filter((t) => t.role === 'assistant');
  const lastUserGoal = cleanTopic(normalizeSpeech(String(userTurns[userTurns.length - 1]?.content || '')));
  const lastAssistantReply = String(assistantTurns[assistantTurns.length - 1]?.content || '').slice(0, 280);
  const topics = Array.from(new Set(userTurns.map((t) => cleanTopic(normalizeSpeech(String(t.content || '')))).filter(Boolean))).slice(-5);
  const parts: string[] = [];
  if (lastUserGoal) parts.push(`Current goal: ${lastUserGoal}.`);
  if (topics.length > 1) parts.push(`Recent topics: ${topics.join('; ')}.`);
  if (extras.notes?.length) parts.push(`Remembered notes: ${extras.notes.slice(0, 5).join('; ')}.`);
  if (extras.tasks?.length) parts.push(`Open tasks: ${extras.tasks.slice(0, 5).join('; ')}.`);
  if (lastAssistantReply) parts.push(`Last Atlas reply: ${lastAssistantReply}`);
  return {
    lastUserGoal,
    lastAssistantReply,
    lastIntent: (extras.lastIntent as AtlasIntent) || '',
    recentTopics: topics,
    summary: parts.join(' ').slice(0, 1200),
  };
}

export function understandMessage(input: string, context?: Partial<ConversationContext>): UnderstoodMessage {
  const original = String(input || '').trim();
  const normalized = normalizeSpeech(original);
  const lower = normalized.toLowerCase().replace(/[.!?]+$/, '');
  let command = normalized;
  let intent: AtlasIntent = 'chat';
  let confidence = 0.55;
  let isFollowUp = false;

  const followUps: Array<[RegExp, string, AtlasIntent]> = [
    [/^(run|start|do|execute) (it|that|the plan)$/, 'run the plan', 'run-plan'],
    [/^(approve|approved|yes|yes please|go ahead|do it|continue|keep going)$/, 'approve', 'approve'],
    [/^(try again|retry|once more|again)$/, context?.lastUserGoal || 'try again', 'retry'],
    [/^(what about|and) (tomorrow|later|next)$/, context?.lastUserGoal ? `make a plan to ${context.lastUserGoal}` : normalized, 'plan'],
    [/^(make it|keep it) (shorter|brief|simple)$/, 'feedback: keep answers shorter and simpler', 'chat'],
  ];
  for (const [re, next, nextIntent] of followUps) {
    if (re.test(lower)) { command = next; intent = nextIntent; confidence = 0.9; isFollowUp = true; break; }
  }

  if (!isFollowUp) {
    const rules: Array<[RegExp, AtlasIntent, number]> = [
      [/^(hi|hello|hey|good morning|good afternoon|good evening)\b/, 'greeting', 0.95],
      [/^(thank you|thanks|great|perfect|nice one)\b/, 'thanks', 0.9],
      [/\b(what time|current time|time is it)\b/, 'time', 0.95],
      [/\b(what date|what day|today'?s date|date today)\b/, 'date', 0.95],
      [/\b(where were we|what were we doing|our context|what is the plan so far)\b/, 'context', 0.95],
      [/\b(emergency stop|stop atlas|halt atlas)\b/, 'emergency-stop', 0.98],
      [/\b(resume atlas|release the stop)\b/, 'resume', 0.95],
      [/\b(run demo|demo mode|try a demo)\b/, 'demo', 0.95],
      [/\b(morning briefing|daily briefing|brief me)\b/, 'briefing', 0.95],
      [/\b(system check|check my system|system status|system health|cpu|ram|battery)\b/, 'system', 0.9],
      [/\b(focus|deep work|pomodoro|work protocol)\b/, 'focus', 0.9],
      [/\b(computer vision|screen vision|camera|what do you see|look at (my )?screen|analyze (the )?screen)\b/, 'vision', 0.9],
      [/^(make a plan|create a plan|plan)\b/, 'plan', 0.92],
      [/\b(run the plan|start the plan|execute the plan)\b/, 'run-plan', 0.95],
      [/^remember\b/, 'remember', 0.95],
      [/\b(what do you remember|show my memory|recall)\b/, 'recall', 0.95],
      [/^(add task|queue task|new task)\b/, 'task-add', 0.95],
      [/\b(my tasks|task queue|show tasks|list tasks)\b/, 'task-list', 0.92],
      [/\b(organize|tidy|sort)\b.*\b(downloads|files|folder)\b/, 'organize', 0.9],
      [/^open (youtube|gmail|google|github)\b/, 'open', 0.92],
      [/\b(draft|write|reply to).*\b(email|mail)\b|\bemail draft\b/, 'email', 0.88],
      [/\b(csv|spreadsheet|data tools|clean data|annotate|labelling|labeling)\b/, 'data', 0.85],
      [/\b(computer control|control status|what can you control)\b/, 'status', 0.9],
      [/^(teach me|teach mode|lesson on|class on|tutor me|quiz me|next lesson|stop teach)/, 'teach', 0.95],
      [/^(remind me|set a reminder|my reminders|show reminders)/, 'reminder', 0.95],
      [/^(undo|undo that|undo last action|put it back)$/, 'undo', 0.98],
      [/\b(offline brain|work offline|ollama|no internet)\b/, 'offline', 0.92],
      [/\b(what can you do|your skills|list skills|help)\b/, 'help', 0.9],
    ];
    for (const [re, nextIntent, score] of rules) {
      if (re.test(lower)) { intent = nextIntent; confidence = score; break; }
    }
    if (intent === 'organize' && !/preview/i.test(lower)) command = 'Preview organize Downloads';
    if (intent === 'plan' && !/^make a plan/i.test(command)) command = command.replace(/^plan\s+/i, 'make a plan to ');
  }

  const [statusLabel, statusDetail] = STATUS[intent];
  return {
    original, normalized, command, intent, confidence, statusLabel, statusDetail,
    needsScreen: intent === 'vision' || /\b(screen|see|look at|this page|this window)\b/i.test(lower),
    isFollowUp,
  };
}

export function firstNameFromDisplayName(displayName?: string | null): string {
  const clean = String(displayName || '').trim();
  if (!clean || /^(atlas user|local guest|guest)$/i.test(clean)) return '';
  return clean.split(/\s+/)[0].replace(/[^\p{L}'-]/gu, '');
}

export function atlasGreeting(firstName = '', seed = Date.now()): string {
  const name = firstName ? ` ${firstName}` : '';
  const greetings = [
    `Hey${name}, good to see you. What are we doing today?`,
    `Hey${name}, I'm glad you're here. What can I help with?`,
    `Hi${name}, good to see you again. What's on your mind?`,
    `Hey${name}, I'm here with you. What would you like to get done?`,
  ];
  return greetings[Math.abs(Math.floor(seed)) % greetings.length];
}

export function instantReply(understood: UnderstoodMessage, firstName = '', now = new Date()): string | null {
  const words = understood.original.trim().split(/\s+/).filter(Boolean);
  // Instant basics only. A greeting with a real question after it
  // goes to the brain, so Atlas answers the person, not a script.
  if (understood.intent === 'greeting' && words.length <= 4) return atlasGreeting(firstName, now.getDate() + now.getHours());
  if (understood.intent === 'thanks' && words.length <= 5) return `You're welcome. What's next?`;
  if (understood.intent === 'time') return `The time is ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
  if (understood.intent === 'date') return `Today is ${now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}.`;
  return null;
}

export function contextReply(context: ConversationContext, firstName = ''): string {
  if (!context.summary) return `We're starting fresh${firstName ? `, ${firstName}` : ''}, and that's fine. Tell me what you're hoping to get done, and we'll plan it together.`;
  return `Here's where we left off. ${context.summary} Want me to run it, or is there something you'd like to change first?`;
}

export function conversationSuggestions(context?: Partial<ConversationContext>): string[] {
  if (context?.lastIntent === 'plan') return ['Run the plan', 'What can you do?', 'Morning briefing'];
  if (context?.lastUserGoal) return ['Where were we?', 'Make a plan for that', 'Run demo'];
  return ['Morning briefing', 'Make a plan to organize my Downloads', 'What can you do?'];
}

export function isRetryableStatus(status: number): boolean {
  return status === 0 || [408, 425, 429, 500, 502, 503, 504].includes(status);
}

export function retryDelayMs(attempt: number): number {
  return Math.min(4000, 350 * 2 ** Math.max(0, attempt)) + Math.floor(Math.random() * 180);
}
