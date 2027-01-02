import assert from 'node:assert/strict';
import {
  CAREER_MODES,
  DAILY_TOOLS,
  buildCareerPlan,
  buildCareerPrompt,
  careerMode,
  detectDailyTools,
  loadCareerMode,
  saveCareerMode,
  suggestCareerMode,
} from '../src/services/careerModes.ts';

// Every career Divine named is present, plus the simple default.
const ids = CAREER_MODES.map((mode) => mode.id);
for (const id of ['everyday', 'software-engineer', 'editor-writer', 'data', 'office', 'design', 'business', 'student', 'support']) {
  assert.ok(ids.includes(id as never), `missing career mode ${id}`);
}
assert.equal(CAREER_MODES[0].id, 'everyday', 'simple default first');

// Daily tool awareness covers the tools people actually use.
const toolIds = DAILY_TOOLS.map((tool) => tool.id);
for (const id of ['vscode', 'github', 'browser', 'docs', 'sheets', 'email', 'calendar', 'terminal']) {
  assert.ok(toolIds.includes(id as never), `missing daily tool ${id}`);
}
for (const tool of DAILY_TOOLS) {
  assert.ok(tool.use.length > 20 && tool.approval.length > 20, `${tool.id} needs use and approval guidance`);
}
assert.deepEqual(
  detectDailyTools('open VS Code, run tests in the terminal, then push to GitHub').map((t) => t.id).sort(),
  ['github', 'terminal', 'vscode'],
);
assert.ok(detectDailyTools('check my email and calendar').length >= 2);

// Software engineer mode is the full job, not just GitHub.
const engineer = careerMode('software-engineer');
const build = buildCareerPlan('software-engineer', 'build-feature', 'add login');
assert.ok(build.steps.length >= 7, 'feature workflow covers the full lifecycle');
const planText = JSON.stringify(build).toLowerCase();
for (const word of ['requirements', 'implement', 'tests', 'review', 'commits', 'pull request', 'verify']) {
  assert.ok(planText.includes(word), `engineer plan missing ${word}`);
}
assert.ok(build.prompt.includes('software engineer'), 'prompt names the role');
assert.ok(build.prompt.includes('add login'), 'prompt carries the goal');
assert.ok(engineer.tools.includes('vscode') && engineer.tools.includes('github') && engineer.tools.includes('terminal'));

// Every mode has real workflows with steps, tools, and approval gates.
for (const mode of CAREER_MODES) {
  assert.ok(mode.workflows.length >= 2, `${mode.id} needs workflows`);
  for (const flow of mode.workflows) {
    const plan = buildCareerPlan(mode.id, flow.id, 'test goal');
    assert.ok(plan.steps.length >= 3, `${mode.id}/${flow.id} needs steps`);
    assert.ok(plan.steps.every((step) => step.approval.length > 10), `${mode.id}/${flow.id} steps need approval gates`);
    assert.ok(!plan.prompt.includes('\u2014'), 'no long dashes');
  }
}

// Routing suggests the right playbook from plain words.
assert.equal(suggestCareerMode('fix this bug in my code and deploy').id, 'software-engineer');
assert.equal(suggestCareerMode('clean this csv dataset and validate it').id, 'data');
assert.equal(suggestCareerMode('help me study for my exam').id, 'student');
assert.equal(suggestCareerMode('write a blog article').id, 'editor-writer');
assert.equal(suggestCareerMode('hello there').id, 'everyday');

// Choice persists, bad values fall back to simple.
const store = new Map<string, string>();
const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
assert.equal(loadCareerMode(fake), 'everyday');
saveCareerMode('data', fake);
assert.equal(loadCareerMode(fake), 'data');
store.set('atlas.careerMode.v1', 'nonsense');
assert.equal(loadCareerMode(fake), 'everyday');
assert.ok(buildCareerPrompt('business', 'grow-sales', '').includes('[describe the goal]'));

console.log('career modes ok');
