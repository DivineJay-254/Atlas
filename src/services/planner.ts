// Atlas planner, task queue, memory notes, skills registry, and demo mode.
//
// The planner follows a simple loop a person can follow and approve:
// observe the screen, decide the next step, act only inside the permission
// tier for that step, then verify and report. Steps that move the mouse,
// type, open apps, or change files pause for explicit approval. Read only
// steps, like a file preview or a data check, run without a gate.
//
// State lives in ~/.atlas by default, next to the audit log. Set
// ATLAS_STATE_DIR to move it, which also keeps tests isolated.
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  annotateQueue,
  cleanCsv,
  computerUseStatus,
  emailDraft,
  executeComputerAction,
  recordAudit,
  validateCsv,
  type PermissionTier,
} from './computerUse.ts';

function stateDir(): string {
  return process.env.ATLAS_STATE_DIR || path.join(os.homedir(), '.atlas');
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(stateDir(), file), 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(file: string, value: unknown): void {
  try {
    fs.mkdirSync(stateDir(), { recursive: true });
    fs.writeFileSync(path.join(stateDir(), file), JSON.stringify(value, null, 2), 'utf8');
  } catch {
    // State files are best effort. In memory state still works for the session.
  }
}

// ---------------------------------------------------------------------------
// Skills registry
// ---------------------------------------------------------------------------

export interface AtlasSkill {
  id: string;
  name: string;
  category: string;
  description: string;
  tier: PermissionTier;
  example: string;
  availability: 'local' | 'hosted' | 'both';
  endpoint: string;
}

export const SKILLS_REGISTRY: AtlasSkill[] = [
  { id: 'voice', name: 'Voice conversation', category: 'Core', description: 'Push to talk at the desktop mic, with spoken replies. Typing always works as a fallback.', tier: 'read', example: 'Tap the mic, or press Alt plus Space, and speak.', availability: 'both', endpoint: 'POST /api/chat' },
  { id: 'system-check', name: 'System check', category: 'Core', description: 'Live CPU, memory, disk, battery, uptime, and top process from the machine Atlas runs on.', tier: 'read', example: 'Run a system check.', availability: 'local', endpoint: 'GET /api/system-check' },
  { id: 'morning-briefing', name: 'Morning briefing', category: 'Core', description: 'Date, time, system health, focus status, and recent notes in one spoken summary.', tier: 'read', example: 'Activate morning briefing.', availability: 'both', endpoint: 'GET /api/briefing/morning' },
  { id: 'focus-timer', name: 'Focus timer', category: 'Productivity', description: 'A real countdown for deep work, started and stopped by voice or button.', tier: 'read', example: 'Focus for 50 minutes.', availability: 'both', endpoint: 'POST /api/focus' },
  { id: 'computer-vision', name: 'Computer vision', category: 'Perception', description: 'Camera or screen capture with a live preview. Local mode confirms capture honestly. Object naming and text reading use any configured vision capable provider.', tier: 'act', example: 'Tap Computer Vision, allow permission, then tap Analyze.', availability: 'both', endpoint: 'POST /api/vision/analyze' },
  { id: 'computer-control', name: 'Computer control', category: 'Action', description: 'Screen capture, mouse, keyboard, and opening apps or the browser, like a person at the computer. Every action is approval gated and audited.', tier: 'act', example: 'Open YouTube. Computer control status.', availability: 'local', endpoint: 'POST /api/computer/action' },
  { id: 'file-organize', name: 'File organizer', category: 'Action', description: 'Preview first, then approved moves into category folders. Organize never deletes.', tier: 'destructive', example: 'Preview organize Downloads.', availability: 'local', endpoint: 'POST /api/computer/action' },
  { id: 'email-draft', name: 'Email drafts', category: 'Productivity', description: 'Drafts an email and opens it in your mail app. Atlas never sends without you.', tier: 'read', example: 'Draft an email to thank them and confirm Friday.', availability: 'both', endpoint: 'POST /api/email/draft' },
  { id: 'data-clean', name: 'Data cleaning', category: 'Data work', description: 'Trims fields, drops empty rows, and removes duplicate records from CSV data.', tier: 'read', example: 'Clean this CSV.', availability: 'local', endpoint: 'POST /api/data/csv' },
  { id: 'data-validate', name: 'Data validation', category: 'Data work', description: 'Checks required columns, missing values, column counts, and email format, row by row.', tier: 'read', example: 'Validate this CSV.', availability: 'local', endpoint: 'POST /api/data/csv' },
  { id: 'data-annotate', name: 'Annotation queue', category: 'Data work', description: 'Exports a labelling queue with atlas_label and atlas_status columns for annotation and QA work.', tier: 'read', example: 'Make an annotation queue.', availability: 'local', endpoint: 'POST /api/data/csv' },
  { id: 'planner', name: 'Task planner', category: 'Action', description: 'Turns a goal into visible steps, then runs observe, decide, act, and verify, pausing at approval gates.', tier: 'act', example: 'Make a plan to organize my Downloads.', availability: 'local', endpoint: 'POST /api/planner/plan' },
  { id: 'task-queue', name: 'Task queue', category: 'Productivity', description: 'A persistent queue of tasks with status, so work is tracked instead of forgotten.', tier: 'read', example: 'Add task: clean the client list. Show my tasks.', availability: 'local', endpoint: 'GET /api/tasks' },
  { id: 'memory', name: 'Memory notes', category: 'Core', description: 'Notes you ask Atlas to remember, stored locally and searchable by voice.', tier: 'read', example: 'Remember that the client call is on Friday.', availability: 'local', endpoint: 'GET /api/atlas/memory' },
  { id: 'wake-word', name: 'Hey Atlas wake word', category: 'Core', description: 'Optional hands free wake word, off by default. Push to talk always works.', tier: 'read', example: 'Turn on Hey Atlas in Settings, then say Hey Atlas.', availability: 'both', endpoint: 'Settings' },
  { id: 'connections', name: 'Email and calendar connections', category: 'Productivity', description: 'Google and Microsoft OAuth with read and draft scopes. Sending always needs approval.', tier: 'read', example: 'Connect email. Connect calendar.', availability: 'both', endpoint: 'GET /api/connections' },
  { id: 'learning-loop', name: 'Learning loop', category: 'Core', description: 'Feedback, corrections, and preferences become local lessons Atlas uses next time.', tier: 'read', example: 'Feedback: keep answers shorter. What have you learned?', availability: 'both', endpoint: 'POST /api/learning/feedback' },
  { id: 'beta', name: 'Beta testers', category: 'Core', description: 'A beta page for anybody who uses the internet: try Atlas, run the demo, send feedback.', tier: 'read', example: 'Open the Beta tab. Say beta testers.', availability: 'both', endpoint: 'GET /api/beta' },
  { id: 'software-engineer', name: 'Software engineer partner', category: 'Careers', description: 'Full engineering workflow: requirements, design, implementation, tests, review, small commits, approved push, pull request, verified deployment.', tier: 'act', example: 'Build this feature end to end and push it properly.', availability: 'both', endpoint: 'More tools, Career modes' },
  { id: 'career-modes', name: 'Career modes', category: 'Careers', description: 'Daily playbooks for editors and writers, data, office, design, business, students, and support, planned around VS Code, GitHub, browser, Docs, Sheets, email, calendar, and terminal.', tier: 'read', example: 'Open Career modes and pick your work.', availability: 'both', endpoint: 'More tools, Career modes' },
  { id: 'demo', name: 'Demo mode', category: 'Core', description: 'A complete sample data task, start to finish, with no setup and no key. The fastest way to see Atlas work.', tier: 'read', example: 'Run demo.', availability: 'both', endpoint: 'POST /api/demo/run' },
];

export function listSkills(): AtlasSkill[] {
  return SKILLS_REGISTRY;
}

// ---------------------------------------------------------------------------
// Task queue
// ---------------------------------------------------------------------------

export type TaskStatus = 'queued' | 'running' | 'awaiting_approval' | 'done' | 'failed' | 'cancelled';

export interface AtlasTask {
  id: string;
  title: string;
  detail: string;
  status: TaskStatus;
  priority: 'low' | 'normal' | 'high';
  planId: string | null;
  result: string | null;
  createdAt: string;
  updatedAt: string;
}

let tasks: AtlasTask[] | null = null;

function loadTasks(): AtlasTask[] {
  if (!tasks) tasks = readJson<AtlasTask[]>('tasks.json', []);
  return tasks;
}

function saveTasks(): void {
  writeJson('tasks.json', loadTasks().slice(-200));
}

export function listTasks(status?: string): AtlasTask[] {
  const all = [...loadTasks()].reverse();
  return status ? all.filter((t) => t.status === status) : all;
}

export function createTask(title: string, detail = '', priority: AtlasTask['priority'] = 'normal', planId: string | null = null): AtlasTask {
  const clean = String(title || '').trim().slice(0, 200);
  if (!clean) throw new Error('Task title is required.');
  const now = new Date().toISOString();
  const task: AtlasTask = {
    id: crypto.randomUUID(),
    title: clean,
    detail: String(detail || '').slice(0, 1000),
    status: 'queued',
    priority: ['low', 'normal', 'high'].includes(priority) ? priority : 'normal',
    planId,
    result: null,
    createdAt: now,
    updatedAt: now,
  };
  loadTasks().push(task);
  saveTasks();
  recordAudit('task_create', 'read', true, true, clean);
  return task;
}

export function updateTask(id: string, patch: Partial<Pick<AtlasTask, 'status' | 'result' | 'detail'>>): AtlasTask {
  const task = loadTasks().find((t) => t.id === id);
  if (!task) throw new Error(`Task not found: ${id}`);
  if (patch.status) task.status = patch.status;
  if (patch.result !== undefined) task.result = patch.result;
  if (patch.detail !== undefined) task.detail = patch.detail;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  return task;
}

// ---------------------------------------------------------------------------
// Memory notes
// ---------------------------------------------------------------------------

export interface MemoryNote {
  id: string;
  text: string;
  tags: string[];
  createdAt: string;
}

let notes: MemoryNote[] | null = null;

function loadNotes(): MemoryNote[] {
  if (!notes) notes = readJson<MemoryNote[]>('memory-notes.json', []);
  return notes;
}

export function rememberNote(text: string, tags: string[] = []): MemoryNote {
  const clean = String(text || '').trim().slice(0, 1000);
  if (!clean) throw new Error('Tell Atlas what to remember.');
  const note: MemoryNote = {
    id: crypto.randomUUID(),
    text: clean,
    tags: tags.map(String).slice(0, 10),
    createdAt: new Date().toISOString(),
  };
  loadNotes().push(note);
  writeJson('memory-notes.json', loadNotes().slice(-500));
  recordAudit('memory_remember', 'read', true, true, clean.slice(0, 200));
  return note;
}

export function listNotes(query = ''): MemoryNote[] {
  const all = [...loadNotes()].reverse();
  const q = query.trim().toLowerCase();
  return q ? all.filter((n) => n.text.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q))) : all;
}

export function forgetNote(id: string): boolean {
  const before = loadNotes().length;
  notes = loadNotes().filter((n) => n.id !== id);
  writeJson('memory-notes.json', notes);
  return notes.length < before;
}

// ---------------------------------------------------------------------------
// Planner: observe, decide, act, verify, with approval gates
// ---------------------------------------------------------------------------

export type StepStatus = 'pending' | 'awaiting_approval' | 'done' | 'skipped' | 'blocked' | 'failed';

export interface PlanStep {
  id: string;
  title: string;
  action: string;
  tier: PermissionTier;
  requiresApproval: boolean;
  status: StepStatus;
  detail: string;
  result?: unknown;
}

export interface AtlasPlan {
  id: string;
  goal: string;
  status: 'planned' | 'running' | 'awaiting_approval' | 'done' | 'failed';
  steps: PlanStep[];
  trace: Array<{ at: string; event: string; detail: string }>;
  taskId: string;
  createdAt: string;
  updatedAt: string;
}

const plans = new Map<string, AtlasPlan>();

function step(title: string, action: string, tier: PermissionTier, detail: string): PlanStep {
  return {
    id: crypto.randomUUID(),
    title,
    action,
    tier,
    requiresApproval: tier !== 'read',
    status: 'pending',
    detail,
  };
}

function trace(plan: AtlasPlan, event: string, detail: string): void {
  plan.trace.push({ at: new Date().toISOString(), event, detail });
  plan.updatedAt = new Date().toISOString();
}

export function makePlan(goalInput: string, contextSummary = ''): AtlasPlan {
  const goal = String(goalInput || '').trim().slice(0, 500);
  if (!goal) throw new Error('Tell Atlas the goal to plan.');
  const lower = goal.toLowerCase();
  const steps: PlanStep[] = [
    step('Observe the screen', 'screen_capture', 'act', 'Take a screenshot so Atlas decides from what is actually on screen. Skipped honestly where screen capture is not available.'),
    step('Decide the next step', 'decide', 'read', `Match the goal to a skill and confirm the safest next action: ${goal}`),
  ];

  if (/(organize|tidy|clean up).*(download|file|folder)|downloads/.test(lower)) {
    steps.push(step('Preview file moves', 'organize_preview', 'read', 'List Downloads and show where each file would go. Nothing moves yet.'));
    steps.push(step('Apply file moves', 'organize_apply', 'destructive', 'Move files into category folders. Needs your approval after the preview. Nothing is deleted.'));
  } else if (/(csv|data|annotate|label|spreadsheet|clean)/.test(lower)) {
    steps.push(step('Run the data task', 'data_task', 'read', 'Clean, validate, and queue the data for labelling. Uses the demo sample unless CSV data is supplied.'));
  } else if (/(email|mail|reply|write to)/.test(lower)) {
    steps.push(step('Draft the email', 'email_draft', 'read', 'Draft the message for your review. Atlas does not send it.'));
  } else if (/(open|go to|visit).*(youtube|gmail|google|github|browser|website)/.test(lower)) {
    const site = lower.match(/(youtube|gmail|google|github)/)?.[1] || 'google';
    steps.push(step(`Open ${site} in the browser`, 'open_browser', 'act', `Open ${site} like a person would. Needs your approval.`));
  } else if (/(study|learn|homework|exam|research|compare|shop|buy|form|apply|job|application|write|essay|code|debug|calendar|schedule|youtube|video)/.test(lower)) {
    steps.push(step('Gather what is needed', 'status', 'read', 'Use conversation context and memory so the goal is not treated as isolated.'));
    steps.push(step('Draft the next result', 'email_draft', 'read', 'Prepare a draft, outline, comparison, or checklist for review. Nothing is sent, bought, or submitted without approval.'));
  } else if (/(system|cpu|ram|memory|battery)/.test(lower)) {
    steps.push(step('Check the system', 'status', 'read', 'Read live CPU, memory, disk, and battery from this machine.'));
  } else {
    steps.push(step('Check computer control status', 'status', 'read', 'Confirm what Atlas can control on this machine before acting.'));
    steps.push(step('Save the goal to memory', 'memory_remember', 'act', 'Keep the goal in local memory so it is not lost. Needs your approval.'));
  }

  steps.push(step('Verify the result', 'verify', 'read', 'Confirm the outcome and check for errors before reporting back.'));
  steps.push(step('Report back', 'report', 'read', 'Summarize what was done, what was skipped, and what needs you.'));

  const task = createTask(goal, contextSummary ? `Planner goal. Context: ${contextSummary.slice(0, 500)}` : 'Planner goal', 'normal');
  const plan: AtlasPlan = {
    id: crypto.randomUUID(),
    goal,
    status: 'planned',
    steps,
    trace: [],
    taskId: task.id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  task.planId = plan.id;
  saveTasks();
  trace(plan, 'planned', `${steps.length} steps. ${steps.filter((s) => s.requiresApproval).length} step(s) need approval.`);
  plans.set(plan.id, plan);
  recordAudit('planner_plan', 'read', true, true, goal);
  return plan;
}

export function getPlan(id: string): AtlasPlan {
  const plan = plans.get(id);
  if (!plan) throw new Error(`Plan not found: ${id}. Plans live for the current Atlas session. Make a new plan to continue.`);
  return plan;
}

async function executeStep(plan: AtlasPlan, current: PlanStep, args: any): Promise<void> {
  switch (current.action) {
    case 'decide':
      current.result = { goal: plan.goal, decision: 'Proceed step by step inside permission tiers. Pause at every approval gate.' };
      return;
    case 'verify': {
      const done = plan.steps.filter((s) => s.status === 'done').length;
      const blocked = plan.steps.filter((s) => s.status === 'blocked' || s.status === 'skipped').length;
      current.result = { stepsDone: done, stepsBlockedOrSkipped: blocked, note: 'Verification is based on step results and the audit log.' };
      return;
    }
    case 'report':
      current.result = { summary: summarizePlan(plan) };
      return;
    case 'data_task': {
      const csv = typeof args?.csv === 'string' && args.csv.trim() ? args.csv : DEMO_CSV;
      current.result = runDataPipeline(csv, typeof args?.csv === 'string' && args.csv.trim() ? 'supplied' : 'demo sample');
      return;
    }
    case 'email_draft':
      current.result = emailDraft({ to: args?.to || '', subject: args?.subject || 'Hello', purpose: args?.purpose || plan.goal });
      return;
    case 'memory_remember':
      current.result = rememberNote(plan.goal, ['planner']);
      return;
    case 'status':
      current.result = await computerUseStatus();
      return;
    default: {
      const browserUrls: Record<string, string> = {
        youtube: 'https://www.youtube.com',
        gmail: 'https://mail.google.com',
        google: 'https://www.google.com',
        github: 'https://github.com',
      };
      const actionArgs = current.action === 'open_browser'
        ? { url: args?.url || browserUrls[plan.goal.toLowerCase().match(/(youtube|gmail|google|github)/)?.[1] || 'google'] }
        : args || {};
      const out = await executeComputerAction(current.action as any, actionArgs, true);
      current.result = out;
      if (out.status === 'blocked') {
        current.status = 'blocked';
        trace(plan, 'blocked', `${current.title}: ${out.message}`);
      } else if (out.status === 'error') {
        // A missing screenshot tool must not kill the whole plan. Atlas
        // says so plainly and keeps working on the steps it can do.
        if (current.action === 'screen_capture') {
          current.status = 'blocked';
          trace(plan, 'blocked', `${current.title}: ${out.message}`);
        } else {
          throw new Error(out.message || `${current.title} failed.`);
        }
      }
      return;
    }
  }
}

export function summarizePlan(plan: AtlasPlan): string {
  const done = plan.steps.filter((s) => s.status === 'done').map((s) => s.title);
  const waiting = plan.steps.filter((s) => s.status === 'awaiting_approval').map((s) => s.title);
  const blocked = plan.steps.filter((s) => s.status === 'blocked').map((s) => s.title);
  const parts = [`Goal: ${plan.goal}.`];
  if (done.length) parts.push(`Done: ${done.join(', ')}.`);
  if (waiting.length) parts.push(`Waiting for your approval: ${waiting.join(', ')}.`);
  if (blocked.length) parts.push(`Could not do here: ${blocked.join(', ')}. Atlas reported the limit instead of faking it.`);
  if (plan.status === 'done') parts.push('Plan complete.');
  return parts.join(' ');
}

export async function runPlan(planId: string, options: { approveAll?: boolean; approvedStepIds?: string[]; args?: any } = {}): Promise<AtlasPlan> {
  const plan = getPlan(planId);
  const approved = new Set(options.approvedStepIds || []);
  plan.status = 'running';
  updateTask(plan.taskId, { status: 'running' });
  trace(plan, 'run', options.approveAll ? 'Running with approval for gated steps.' : 'Running. Gated steps will pause for approval.');

  for (const current of plan.steps) {
    if (['done', 'skipped', 'blocked'].includes(current.status)) continue;
    if (current.requiresApproval && !options.approveAll && !approved.has(current.id)) {
      current.status = 'awaiting_approval';
      plan.status = 'awaiting_approval';
      updateTask(plan.taskId, { status: 'awaiting_approval', result: `Waiting for approval: ${current.title}` });
      trace(plan, 'approval_gate', `${current.title} needs approval (${current.tier} tier). Plan paused.`);
      recordAudit('planner_gate', current.tier, false, true, `${plan.goal} :: ${current.title}`);
      return plan;
    }
    try {
      trace(plan, 'act', current.title);
      await executeStep(plan, current, options.args || {});
      if (current.status !== 'blocked') current.status = 'done';
      trace(plan, current.status, current.title);
    } catch (err: any) {
      const message = String(err?.message || err);
      // Recovery: retry read only steps once. If a step still fails,
      // mark it blocked and keep going to verify and report, instead
      // of abandoning the whole plan. Gated steps are never retried
      // silently, because they need a person.
      if (current.tier === 'read' && !(current as any).retried) {
        (current as any).retried = true;
        trace(plan, 'retry', `${current.title} failed once (${message}). Retrying once.`);
        try {
          await executeStep(plan, current, options.args || {});
          if (current.status !== 'blocked') current.status = 'done';
          trace(plan, 'recovered', `${current.title} succeeded on retry.`);
          continue;
        } catch (retryErr: any) {
          current.status = 'blocked';
          current.result = { error: String(retryErr?.message || retryErr), recovered: true, note: 'Step failed twice. Atlas continued with the remaining steps.' };
          trace(plan, 'blocked', `${current.title}: ${String(retryErr?.message || retryErr)}. Continuing plan.`);
          continue;
        }
      }
      current.status = 'blocked';
      current.result = { error: message, recovered: true, note: 'Atlas continued with the remaining steps and will report this limit.' };
      trace(plan, 'blocked', `${current.title}: ${message}. Continuing plan.`);
      continue;
    }
  }

  plan.status = 'done';
  updateTask(plan.taskId, { status: 'done', result: summarizePlan(plan) });
  trace(plan, 'done', summarizePlan(plan));
  recordAudit('planner_done', 'read', true, true, plan.goal);
  return plan;
}

export async function approveStep(planId: string, stepId: string, args: any = {}): Promise<AtlasPlan> {
  const plan = getPlan(planId);
  const current = plan.steps.find((s) => s.id === stepId);
  if (!current) throw new Error(`Step not found: ${stepId}`);
  if (current.status === 'awaiting_approval') current.status = 'pending';
  trace(plan, 'approved', `${current.title} approved by user.`);
  return runPlan(planId, { approvedStepIds: [stepId], args });
}

// ---------------------------------------------------------------------------
// Demo mode: one complete sample data task, no setup, no key
// ---------------------------------------------------------------------------

export const DEMO_CSV = [
  'name,email,city,signup_date',
  'Amara Osei,amara@example.com,Halifax,2027-01-02',
  '  Ben Carter , ben@example.com ,Dartmouth,2027-01-02',
  'Amara Osei,amara@example.com,Halifax,2027-01-02',
  'Chidi Nwosu,chidi-at-example.com,,2027-01-03',
  'Dana Lee,dana@example.com,Halifax,2027-01-03',
  ',,,,',
].join('\n');

function runDataPipeline(csv: string, source: string) {
  const cleaned = cleanCsv(csv);
  const validation = validateCsv(cleaned.csv, { requiredColumns: ['name', 'email', 'city'] });
  const queue = annotateQueue(cleaned.csv, { labels: ['new', 'returning', 'needs_review'] });
  return {
    source,
    rowsIn: cleaned.rowsIn,
    rowsOut: cleaned.rowsOut,
    duplicatesRemoved: cleaned.duplicatesRemoved,
    cleanedCsv: cleaned.csv,
    validation: { valid: validation.valid, issueCount: validation.issueCount, issues: validation.issues },
    annotationQueue: { rows: queue.rows, labels: queue.labels, instructions: queue.instructions, csv: queue.csv },
  };
}

export function runDemo() {
  const task = createTask('Demo: clean, validate, and queue sample signup data', 'Demo mode sample task', 'normal');
  updateTask(task.id, { status: 'running' });
  const result = runDataPipeline(DEMO_CSV, 'demo sample');
  const summary = `Demo complete. Atlas cleaned ${result.rowsIn} sample rows down to ${result.rowsOut}, removed ${result.duplicatesRemoved} duplicate, found ${result.validation.issueCount} data issue(s) to review, and built a labelling queue with ${result.annotationQueue.rows} rows. That is the same pipeline Atlas runs on real client data.`;
  updateTask(task.id, { status: 'done', result: summary });
  rememberNote('Demo data task completed. Sample signup data cleaned, validated, and queued for labelling.', ['demo']);
  recordAudit('demo_run', 'read', true, true, summary);
  return {
    status: 'success',
    demo: true,
    taskId: task.id,
    sampleCsv: DEMO_CSV,
    ...result,
    summary,
    nextSteps: [
      'Send real CSV data to POST /api/data/csv with operation clean, validate, or annotate.',
      'Say make a plan to organize my Downloads to see approval gates in action.',
      'Say what can you do to hear the full skills list.',
    ],
  };
}
