// Career modes: Atlas as a full software engineer, and as a daily
// work partner for every other career too.
//
// Default stays simple. A person who never picks a career mode gets
// ordinary Atlas. Picking one only changes the playbook Atlas plans
// with: the tools it expects, the workflow steps it follows, and the
// approval gates it respects. Nothing runs from here. These helpers
// build prompts and visible plans that the person reviews first.

export type CareerModeId =
  | 'everyday'
  | 'software-engineer'
  | 'editor-writer'
  | 'data'
  | 'office'
  | 'design'
  | 'business'
  | 'student'
  | 'support';

export type DailyToolId =
  | 'vscode'
  | 'github'
  | 'browser'
  | 'docs'
  | 'sheets'
  | 'email'
  | 'calendar'
  | 'terminal';

export interface DailyTool {
  id: DailyToolId;
  label: string;
  use: string;
  approval: string;
  keywords: string[];
}

// The daily tools Atlas is aware of across careers. Awareness means
// Atlas plans around the tool a person already uses, names the exact
// step inside it, and knows which actions need approval first.
export const DAILY_TOOLS: DailyTool[] = [
  { id: 'vscode', label: 'VS Code and editors', use: 'Read, write, and refactor code, run tasks, use the integrated terminal and debugger.', approval: 'Show diffs before saving. Never overwrite without showing what changes.', keywords: ['vs code', 'vscode', 'editor', 'ide', 'cursor', 'intellij', 'pycharm', 'webstorm'] },
  { id: 'github', label: 'GitHub', use: 'Branches, small commits, pull requests, issues, actions checks, and releases.', approval: 'Exact approval before push, merge, or release. No secrets, no bulk commits, no force push.', keywords: ['github', 'git', 'pull request', 'pr ', 'commit', 'branch', 'repo'] },
  { id: 'browser', label: 'Browser', use: 'Research, compare, fill forms, and work in web apps like a person would.', approval: 'Pause before submitting, paying, or sending anything on a site.', keywords: ['browser', 'website', 'web', 'chrome', 'online', 'search'] },
  { id: 'docs', label: 'Docs and documents', use: 'Draft, edit, format, and summarize documents, reports, and letters.', approval: 'Show the draft first. The person sends or shares it.', keywords: ['doc', 'docs', 'document', 'word', 'report', 'letter', 'resume', 'cv'] },
  { id: 'sheets', label: 'Sheets and spreadsheets', use: 'Clean, validate, label, total, chart, and reconcile spreadsheet and CSV data.', approval: 'Preview changes and totals before writing back to the file.', keywords: ['sheet', 'spreadsheet', 'excel', 'csv', 'table', 'budget'] },
  { id: 'email', label: 'Email', use: 'Triage the inbox, draft replies, and follow up on threads.', approval: 'Draft only. Atlas never sends email without the person.', keywords: ['email', 'inbox', 'gmail', 'outlook', 'mail'] },
  { id: 'calendar', label: 'Calendar', use: 'Plan the day, prepare for meetings, and track deadlines and reminders.', approval: 'Confirm before creating, moving, or cancelling events with other people.', keywords: ['calendar', 'meeting', 'schedule', 'deadline', 'reminder', 'appointment'] },
  { id: 'terminal', label: 'Terminal', use: 'Build, test, lint, run scripts, and inspect the system.', approval: 'Preview the exact command and its risk. Approval clears if the command is edited.', keywords: ['terminal', 'command', 'cli', 'shell', 'npm', 'build', 'test', 'deploy'] },
];

export function dailyTool(id: DailyToolId): DailyTool {
  return DAILY_TOOLS.find((tool) => tool.id === id) || DAILY_TOOLS[2];
}

export function detectDailyTools(text: string): DailyTool[] {
  const clean = ` ${String(text || '').toLowerCase()} `;
  return DAILY_TOOLS.filter((tool) => tool.keywords.some((word) => clean.includes(word)));
}

export interface CareerWorkflow {
  id: string;
  title: string;
  hint: string;
  tools: DailyToolId[];
  steps: string[];
  prompt: (goal: string) => string;
}

export interface CareerMode {
  id: CareerModeId;
  label: string;
  tagline: string;
  tools: DailyToolId[];
  keywords: string[];
  workflows: CareerWorkflow[];
}

function goalOr(goal: string, fallback: string): string {
  const clean = String(goal || '').trim();
  return clean || fallback;
}

function workflow(
  id: string,
  title: string,
  hint: string,
  tools: DailyToolId[],
  steps: string[],
  lead: string,
): CareerWorkflow {
  return {
    id,
    title,
    hint,
    tools,
    steps,
    prompt: (goal) => `${lead}\n\nMy goal: ${goalOr(goal, '[describe the goal]')}\n\nWork like a careful professional. Show me the plan first, name the tool for each step (${tools.map((t) => dailyTool(t).label).join(', ')}), pause for my approval before anything that sends, publishes, deletes, pays, or changes other people's work, and report what you verified at the end. No long dashes.`,
  };
}

export const CAREER_MODES: CareerMode[] = [
  {
    id: 'everyday',
    label: 'Everyday',
    tagline: 'Simple Atlas for anybody. No career setup needed.',
    tools: ['browser', 'email', 'calendar', 'docs'],
    keywords: [],
    workflows: [
      workflow('plan-day', 'Plan my day', 'Calendar, email, priorities', ['calendar', 'email'], ['Check calendar and important email', 'List priorities in order', 'Block focus time and reminders'], 'Help me plan my day in plain language.'),
      workflow('get-it-done', 'Get a task done', 'Any everyday computer task', ['browser', 'docs'], ['Understand the goal', 'Show the plan', 'Do it step by step with approval', 'Report the result'], 'Help me get this done on my computer, step by step, with my approval.'),
    ],
  },
  {
    id: 'software-engineer',
    label: 'Software engineer',
    tagline: 'Atlas works as a software engineer, not just a code helper.',
    tools: ['vscode', 'github', 'terminal', 'browser', 'docs'],
    keywords: ['code', 'software', 'developer', 'engineer', 'bug', 'feature', 'app', 'api', 'deploy', 'refactor', 'programming'],
    workflows: [
      workflow('build-feature', 'Build a feature end to end', 'Requirements to release', ['vscode', 'terminal', 'github'], ['Clarify requirements and acceptance checks', 'Design the smallest safe change', 'Implement in the editor with diffs shown', 'Run lint, tests, and build in the terminal', 'Review the diff like a senior engineer', 'Small commits with proper messages, tests before push', 'Push only with exact approval, then open a pull request', 'Verify checks and deployment, then report'], 'Act as my software engineer partner and build this feature end to end, the exact way a professional engineer works. No shortcuts, no exceptions.'),
      workflow('fix-bug', 'Fix a bug properly', 'Reproduce, root cause, regression test', ['vscode', 'terminal', 'github'], ['Reproduce the bug and restate the symptom', 'Find the root cause with evidence', 'Write a failing test first', 'Make the smallest fix', 'Run the full checks', 'Commit small and push with approval'], 'Act as my software engineer partner and fix this bug properly. Reproduce first, prove the root cause, and add a regression test.'),
      workflow('ship-release', 'Ship a release', 'Checks, version, notes, verify live', ['terminal', 'github', 'browser'], ['Run secrets scan, lint, tests, build, and audit', 'Bump the version and write honest release notes', 'Tag and publish only with approval', 'Verify downloads and the live site after deploy'], 'Act as my software engineer partner and ship this release safely, verifying everything a user will touch.'),
      workflow('review-project', 'Review a whole project', 'Architecture, security, quality', ['vscode', 'github', 'docs'], ['Scan the project structure', 'Review architecture, security, and tests', 'Rank findings by risk', 'Fix in small approved commits'], 'Act as my software engineer partner and review this whole project like a senior engineer joining the team.'),
    ],
  },
  {
    id: 'editor-writer',
    label: 'Editor and writer',
    tagline: 'Drafts, edits, publishing prep, and deadlines.',
    tools: ['docs', 'browser', 'email', 'calendar'],
    keywords: ['write', 'writing', 'edit', 'article', 'blog', 'story', 'book', 'copy', 'newsletter', 'journalist', 'content'],
    workflows: [
      workflow('draft-piece', 'Draft a piece', 'Outline, draft, polish', ['docs', 'browser'], ['Agree audience and angle', 'Research with sources', 'Outline, then draft', 'Edit for clarity and voice'], 'Work with me as an editor and writer. Keep my voice, tighten the writing, and show changes before finalizing.'),
      workflow('edit-copy', 'Edit my copy', 'Clarity, grammar, tone', ['docs'], ['Read for meaning first', 'Flag unclear claims', 'Suggest line edits with reasons', 'Deliver a clean final version'], 'Edit my copy like a professional editor. Explain the important changes instead of silently rewriting my voice.'),
    ],
  },
  {
    id: 'data',
    label: 'Data worker',
    tagline: 'Cleaning, labelling, validation, and QA, done carefully.',
    tools: ['sheets', 'browser', 'docs', 'terminal'],
    keywords: ['data', 'csv', 'annotation', 'labelling', 'labeling', 'clean', 'validate', 'spreadsheet', 'qa', 'dataset'],
    workflows: [
      workflow('clean-dataset', 'Clean a dataset', 'Preview, clean, validate', ['sheets'], ['Preview rows and columns', 'Remove duplicates and fix formats', 'Validate required fields and emails', 'Report issues before writing back'], 'Work with me as a data specialist. Preview everything first and never change the original without my approval.'),
      workflow('annotation-queue', 'Build a labelling queue', 'Annotation and AI evaluation', ['sheets', 'browser'], ['Define labels and rules', 'Build the queue with status columns', 'Check a sample for quality', 'Export ready for work'], 'Help me prepare annotation or AI evaluation work with clear labels, examples, and quality checks.'),
    ],
  },
  {
    id: 'office',
    label: 'Office and admin',
    tagline: 'Email, calendar, documents, and follow ups.',
    tools: ['email', 'calendar', 'docs', 'sheets'],
    keywords: ['office', 'admin', 'meeting', 'report', 'schedule', 'inbox', 'document', 'minutes'],
    workflows: [
      workflow('inbox-zero', 'Triage my inbox', 'Sort, draft, follow up', ['email', 'calendar'], ['Group mail by urgency', 'Draft replies for approval', 'Turn commitments into calendar items', 'List what still needs a decision'], 'Help me run my office day. Draft, never send. Flag decisions instead of guessing.'),
      workflow('meeting-followup', 'Meeting follow up', 'Notes to actions', ['docs', 'email', 'calendar'], ['Extract decisions and owners', 'Set deadlines', 'Draft the recap', 'Track open actions'], 'Turn this meeting into decisions, owned actions, deadlines, and a draft recap I approve before sending.'),
    ],
  },
  {
    id: 'design',
    label: 'Designer',
    tagline: 'Briefs, concepts, assets, and handoff.',
    tools: ['browser', 'docs', 'vscode'],
    keywords: ['design', 'logo', 'brand', 'ui', 'ux', 'figma', 'poster', 'image', 'layout'],
    workflows: [
      workflow('design-brief', 'Design from a brief', 'Concept to handoff', ['browser', 'docs'], ['Clarify audience and constraints', 'Research references', 'Propose directions with reasons', 'Prepare assets and handoff notes'], 'Work with me as a design partner. Show directions before final assets, and explain the choices.'),
      workflow('review-design', 'Review a design', 'Usability and polish', ['browser'], ['Check hierarchy and readability', 'Check contrast and mobile layout', 'List fixes by impact'], 'Review this design like a senior designer, with fixes ranked by user impact.'),
    ],
  },
  {
    id: 'business',
    label: 'Business owner',
    tagline: 'Customers, money, marketing, and operations.',
    tools: ['email', 'sheets', 'browser', 'calendar'],
    keywords: ['business', 'customer', 'sales', 'marketing', 'invoice', 'shop', 'client', 'price', 'order'],
    workflows: [
      workflow('grow-sales', 'Grow sales', 'Offer, post, follow up', ['browser', 'email', 'sheets'], ['Clarify the offer and audience', 'Draft posts and messages for approval', 'Track replies and orders', 'Report what worked'], 'Help me grow my business with honest marketing. Draft everything for my approval and track results in a sheet.'),
      workflow('money-check', 'Check the money', 'Income, costs, next steps', ['sheets'], ['Reconcile income and costs', 'Flag late payments', 'Summarize profit plainly', 'Suggest the next money move'], 'Help me check my business money from my records. Show your working and flag anything that does not add up.'),
    ],
  },
  {
    id: 'student',
    label: 'Student',
    tagline: 'Learn faster, with practice and honest feedback.',
    tools: ['docs', 'browser', 'calendar'],
    keywords: ['study', 'learn', 'exam', 'school', 'class', 'homework', 'quiz', 'lesson', 'student'],
    workflows: [
      workflow('study-plan', 'Study plan and lessons', 'Teach, practice, quiz', ['docs', 'calendar'], ['Set the goal and schedule', 'Teach in small lessons', 'Practice with feedback', 'Quiz and track progress'], 'Teach me like a real lecturer at a faster rate, with examples, exercises, and quizzes. Do my learning with me, not instead of me.'),
      workflow('assignment-help', 'Assignment help', 'Understand, outline, draft', ['docs', 'browser'], ['Break down the question', 'Research with sources', 'Outline in my words', 'Review my draft'], 'Help me understand and structure this assignment. Guide me, cite sources, and do not submit anything for me.'),
    ],
  },
  {
    id: 'support',
    label: 'Customer support',
    tagline: 'Calm replies, clear answers, tracked issues.',
    tools: ['email', 'browser', 'docs'],
    keywords: ['support', 'customer', 'ticket', 'complaint', 'help desk', 'refund', 'issue'],
    workflows: [
      workflow('resolve-ticket', 'Resolve a ticket', 'Understand, fix, reply', ['email', 'browser', 'docs'], ['Restate the problem plainly', 'Check facts before promising', 'Draft a calm reply for approval', 'Log the resolution'], 'Help me resolve this customer issue calmly and honestly. Draft the reply, never send it, and never promise what we cannot do.'),
      workflow('support-playbook', 'Build a support playbook', 'Answers people reuse', ['docs'], ['Collect common questions', 'Write short approved answers', 'Flag escalation cases'], 'Help me build a support playbook of short, honest answers my team can reuse.'),
    ],
  },
];

export function careerMode(id: string): CareerMode {
  return CAREER_MODES.find((mode) => mode.id === id) || CAREER_MODES[0];
}

export const CAREER_MODE_KEY = 'atlas.careerMode.v1';

export function loadCareerMode(storage?: Pick<Storage, 'getItem'> | null): CareerModeId {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    return careerMode(store?.getItem(CAREER_MODE_KEY) || 'everyday').id;
  } catch {
    return 'everyday';
  }
}

export function saveCareerMode(id: CareerModeId, storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(CAREER_MODE_KEY, id);
  } catch {
    // Blocked storage. The choice still works for this session.
  }
}

// Suggest a career mode from a goal, so Atlas can offer the right
// playbook without making the person configure anything.
export function suggestCareerMode(goal: string): CareerMode {
  const clean = ` ${String(goal || '').toLowerCase()} `;
  let best = CAREER_MODES[0];
  let bestScore = 0;
  for (const mode of CAREER_MODES.slice(1)) {
    const score = mode.keywords.filter((word) => clean.includes(word)).length;
    if (score > bestScore) {
      best = mode;
      bestScore = score;
    }
  }
  return best;
}

export interface CareerPlanStep {
  step: number;
  action: string;
  tools: string[];
  approval: string;
}

export interface CareerPlan {
  mode: CareerModeId;
  workflowId: string;
  title: string;
  goal: string;
  steps: CareerPlanStep[];
  prompt: string;
}

export function buildCareerPlan(modeId: string, workflowId: string, goal: string): CareerPlan {
  const mode = careerMode(modeId);
  const flow = mode.workflows.find((item) => item.id === workflowId) || mode.workflows[0];
  const tools = flow.tools.map((id) => dailyTool(id));
  return {
    mode: mode.id,
    workflowId: flow.id,
    title: `${mode.label}: ${flow.title}`,
    goal: goalOr(goal, '[describe the goal]'),
    steps: flow.steps.map((action, index) => ({
      step: index + 1,
      action,
      tools: tools.map((tool) => tool.label),
      approval: tools.map((tool) => tool.approval).join(' '),
    })),
    prompt: flow.prompt(goal),
  };
}

export function buildCareerPrompt(modeId: string, workflowId: string, goal: string): string {
  return buildCareerPlan(modeId, workflowId, goal).prompt;
}
