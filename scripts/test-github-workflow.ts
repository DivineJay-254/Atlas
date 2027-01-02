import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  buildGithubWorkflowPlan,
  checkCommitMessage,
  conflictHelpPlan,
  githubWorkflowPrompt,
  parseGitStatus,
  secretRiskForPath,
  slugifyBranch,
} from '../src/services/githubWorkflow';

const review = parseGitStatus([
  '## fix/downloads...origin/fix/downloads [ahead 1, behind 2]',
  ' M src/services/downloads.ts',
  'A  scripts/test-downloads.ts',
  '?? .env',
  '?? notes.txt',
].join('\n'));
assert.equal(review.branch, 'fix/downloads');
assert.equal(review.upstream, 'origin/fix/downloads');
assert.equal(review.ahead, 1);
assert.equal(review.behind, 2);
assert.equal(review.files.length, 4);
assert.equal(review.secretFiles.length, 1);
assert.equal(review.secretFiles[0].path, '.env');
assert.ok(secretRiskForPath('.env.example') === '');
assert.ok(secretRiskForPath('keys/id_rsa') !== '');
assert.ok(secretRiskForPath('certs/app.pem') !== '');
assert.ok(secretRiskForPath('src/App.tsx') === '');

assert.equal(slugifyBranch('fix', 'Fix Linux Download Links!'), 'fix/fix-linux-download-links');
assert.equal(slugifyBranch('feat', ''), 'feat/small-change');

assert.equal(checkCommitMessage('Fix Linux download links to match release assets').ok, true);
assert.equal(checkCommitMessage('wip').ok, false);
assert.equal(checkCommitMessage('fixed stuff.').ok, false);
assert.ok(checkCommitMessage('x'.repeat(80)).problems.some((p) => p.includes('72')));

const blocked = buildGithubWorkflowPlan({
  statusText: '## main...origin/main\n M src/App.tsx\n?? .env',
  branchKind: 'fix', branchPurpose: 'sign in config',
  commitMessage: 'Fix sign in config on Cloudflare',
  testCommand: 'npm test', diffReviewed: false, testsPassed: false,
});
assert.equal(blocked.branchName, 'fix/sign-in-config');
assert.equal(blocked.readyToCommit, false);
assert.equal(blocked.readyToPush, false);
assert.ok(blocked.blockers.some((b) => b.includes('Secret risk blocked')));
assert.ok(blocked.blockers.some((b) => b.includes('Review the diff')));
assert.ok(blocked.warnings.some((w) => w.includes('direct pushes')));
assert.ok(blocked.steps.every((s) => !s.command.includes('git add .')));
assert.ok(blocked.steps.some((s) => s.command.startsWith('git add -- src/App.tsx')));
assert.ok(!blocked.steps.some((s) => s.command.includes('.env')));
assert.ok(blocked.steps.some((s) => s.title.includes('Tests before push')));
assert.ok(blocked.pullRequestBody.includes('## Test plan'));

const ready = buildGithubWorkflowPlan({
  statusText: '## fix/downloads...origin/fix/downloads\n M src/services/downloads.ts',
  branchKind: 'fix', branchPurpose: 'downloads',
  commitMessage: 'Fix Linux download links to match release assets',
  testCommand: 'npm test', diffReviewed: true, testsPassed: true,
});
assert.equal(ready.readyToCommit, true);
assert.equal(ready.readyToPush, true);
assert.equal(ready.pushCommand, 'git push -u origin fix/downloads');
assert.ok(ready.steps.some((s) => s.command.includes('gh pr create')));
assert.ok(githubWorkflowPrompt(ready).includes('Never suggest git add .'));

const bulkFiles = Array.from({ length: 20 }, (_, i) => ` M src/file${i}.ts`).join('\n');
const bulk = buildGithubWorkflowPlan({
  statusText: `## feat/big...origin/feat/big\n${bulkFiles}`,
  branchKind: 'feat', branchPurpose: 'big',
  commitMessage: 'Add the whole feature in one go',
  testCommand: 'npm test', diffReviewed: true, testsPassed: true,
});
assert.equal(bulk.readyToCommit, false);
assert.ok(bulk.blockers.some((b) => b.includes('Bulk commit blocked')));
assert.ok(bulk.review.bulkWarning.includes('small bits'));

const conflicts = conflictHelpPlan('fix/downloads');
assert.ok(conflicts.some((s) => s.command.includes('git merge origin/main')));
assert.ok(conflicts.every((s) => !s.command.includes('--force')));
assert.ok(conflicts.some((s) => s.gate.includes('Never --force')));

const panel = readFileSync(new URL('../src/components/DeveloperPanel.tsx', import.meta.url), 'utf8');
assert.ok(panel.includes('GitHub workflow, exact software engineer flow'));
assert.ok(panel.includes('No secrets, no bulk commits, no force push'));
assert.ok(panel.includes('Tests passed. Push stays blocked'));

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
assert.ok(readme.includes('exact software engineer GitHub workflow'));
assert.ok(!readme.includes('\u2014'), 'no long dashes in README');

console.log('GitHub workflow tests passed.');
