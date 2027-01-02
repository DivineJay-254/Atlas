// GitHub workflow helpers for Atlas developer mode. Pure logic, easy to test.
// Exact software engineer flow: review status and diff, branch, small commits,
// proper messages, tests before push, exact push approval, pull request, no
// secrets, no bulk commits, conflict help without force pushing.

export type BranchKind = 'feat' | 'fix' | 'docs' | 'test' | 'refactor' | 'chore';

export interface ChangedFile {
  status: string;
  path: string;
  secretRisk: string;
}

export interface GitStatusReview {
  branch: string;
  upstream: string;
  ahead: number;
  behind: number;
  files: ChangedFile[];
  secretFiles: ChangedFile[];
  bulkWarning: string;
  splitSuggestion: string[];
  summary: string;
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/(^|\/)\.env($|\.(?!example|sample|template)[^/]+$)/i, 'Environment file can hold real keys. Commit .env.example only.'],
  [/(^|\/)(id_rsa|id_ed25519|.*\.pem|.*\.key|.*\.p12|.*\.pfx)$/i, 'Private key or certificate file. Never commit it.'],
  [/(^|\/)(credentials|secrets?|tokens?)(\.|$)/i, 'Name looks like credentials or secrets. Review before any commit.'],
  [/(^|\/)\.aws\/|(^|\/)\.ssh\//i, 'Cloud or SSH credential folder. Never commit it.'],
  [/(^|\/)service-account.*\.json$/i, 'Service account key file. Never commit it.'],
];

export function secretRiskForPath(path: string): string {
  const clean = path.trim().replace(/\\/g, '/');
  for (const [re, why] of SECRET_PATTERNS) {
    if (re.test(clean)) return why;
  }
  return '';
}

export function parseGitStatus(raw: string): GitStatusReview {
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
  let branch = '';
  let upstream = '';
  let ahead = 0;
  let behind = 0;
  const files: ChangedFile[] = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      const head = line.slice(3).trim();
      const match = head.match(/^([^.\s]+)(?:\.\.\.(\S+))?(?:\s+\[(.+)\])?/);
      if (match) {
        branch = match[1] === 'HEAD' ? '' : match[1];
        upstream = match[2] || '';
        const extra = match[3] || '';
        ahead = Number(extra.match(/ahead (\d+)/)?.[1] || 0);
        behind = Number(extra.match(/behind (\d+)/)?.[1] || 0);
      }
      continue;
    }
    // Porcelain v1: two status chars, a space, then path. Rename: old -> new.
    const porcelain = line.match(/^(.{2})\s+(.+)$/);
    // Friendly fallback: "modified: path" from plain git status.
    const friendly = line.match(/^\s*(modified|new file|deleted|renamed|untracked(?: files)?):\s+(.+)$/i);
    let status = '';
    let path = '';
    if (porcelain && /^[ MADRCU?!]{2}$/.test(porcelain[1])) {
      status = porcelain[1].trim() || 'modified';
      path = porcelain[2].trim();
    } else if (friendly) {
      status = friendly[1].toLowerCase();
      path = friendly[2].trim();
    } else {
      continue;
    }
    if (path.includes(' -> ')) path = path.split(' -> ').pop() || path;
    path = path.replace(/^"|"$/g, '');
    files.push({ status, path, secretRisk: secretRiskForPath(path) });
  }

  const secretFiles = files.filter((f) => f.secretRisk);
  const groups = new Map<string, number>();
  for (const file of files) {
    const top = file.path.includes('/') ? file.path.split('/')[0] : 'root files';
    groups.set(top, (groups.get(top) || 0) + 1);
  }
  const splitSuggestion = [...groups.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([group, count]) => `${group}: ${count} file${count === 1 ? '' : 's'}`);
  const bulkWarning = files.length > 12
    ? `${files.length} changed files is a bulk commit risk. Split by one logical change at a time, review each diff, and commit in small bits.`
    : files.length > 1 && groups.size > 3
      ? 'Changes span many areas. Check they are one logical change, or split into small commits.'
      : '';

  const summary = [
    branch ? `Branch: ${branch}${upstream ? ` tracking ${upstream}` : ''}.` : 'Branch not detected. Run git status --branch first.',
    ahead || behind ? `Ahead ${ahead}, behind ${behind}.` : '',
    `${files.length} changed file${files.length === 1 ? '' : 's'}.`,
    secretFiles.length ? `${secretFiles.length} secret risk file${secretFiles.length === 1 ? '' : 's'} blocked from commit.` : 'No secret shaped file names detected. Still review the diff for keys.',
    bulkWarning,
  ].filter(Boolean).join(' ');

  return { branch, upstream, ahead, behind, files, secretFiles, bulkWarning, splitSuggestion, summary };
}

export function slugifyBranch(kind: BranchKind, purpose: string): string {
  const slug = purpose.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/g, '');
  return `${kind}/${slug || 'small-change'}`;
}

export interface CommitMessageCheck {
  ok: boolean;
  problems: string[];
  suggestion: string;
}

const WEAK_MESSAGES = /^(wip|fix|fixes|update|updates|changes|stuff|misc|temp|test|asdf|final|done|commit)\.?$/i;

export function checkCommitMessage(raw: string): CommitMessageCheck {
  const message = raw.trim().replace(/\s+/g, ' ');
  const problems: string[] = [];
  if (!message) problems.push('Write a commit message that says what changed and why it matters.');
  if (message.length > 72) problems.push('Keep the subject at 72 characters or less. Put detail in the body.');
  if (message && message.split(' ').length < 3) problems.push('Too vague. Name the change, for example: Fix Linux download links.');
  if (WEAK_MESSAGES.test(message)) problems.push('Weak message. A future developer should understand this commit without opening it.');
  if (/^(fixed|fixes|fixing|added|adding|updated|updating|changed|changing)\b/i.test(message)) {
    problems.push('Use imperative mood, like Fix, Add, Update, Remove.');
  }
  if (message.endsWith('.')) problems.push('Drop the full stop at the end of the subject.');
  if (/\u2014/.test(message)) problems.push('No long dashes. Use a comma or a colon.');
  const suggestion = message
    ? message.replace(/\u2014/g, ',').replace(/\.$/, '').replace(/^(fixed|fixes|fixing)\b/i, 'Fix')
      .replace(/^(added|adding)\b/i, 'Add').replace(/^(updated|updating)\b/i, 'Update')
      .replace(/^(changed|changing)\b/i, 'Change')
    : 'Describe the one logical change';
  return { ok: problems.length === 0, problems, suggestion };
}

function quotePath(path: string): string {
  return /^[A-Za-z0-9._/-]+$/.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`;
}

export interface GithubWorkflowInput {
  statusText: string;
  branchKind: BranchKind;
  branchPurpose: string;
  commitMessage: string;
  testCommand: string;
  diffReviewed: boolean;
  testsPassed: boolean;
  selectedPaths?: string[];
}

export interface WorkflowStep {
  title: string;
  command: string;
  gate: string;
}

export interface GithubWorkflowPlan {
  review: GitStatusReview;
  branchName: string;
  commitCheck: CommitMessageCheck;
  selectedFiles: ChangedFile[];
  blockers: string[];
  warnings: string[];
  steps: WorkflowStep[];
  pushCommand: string;
  pullRequestTitle: string;
  pullRequestBody: string;
  readyToCommit: boolean;
  readyToPush: boolean;
}

export function buildGithubWorkflowPlan(input: GithubWorkflowInput): GithubWorkflowPlan {
  const review = parseGitStatus(input.statusText);
  const branchName = review.branch && !['main', 'master'].includes(review.branch)
    ? review.branch
    : slugifyBranch(input.branchKind, input.branchPurpose || input.commitMessage);
  const commitCheck = checkCommitMessage(input.commitMessage);
  const wanted = input.selectedPaths?.length ? new Set(input.selectedPaths) : null;
  const selectedFiles = review.files.filter((f) => !wanted || wanted.has(f.path));
  const selectedSecrets = selectedFiles.filter((f) => f.secretRisk);
  const testCommand = input.testCommand.trim() || 'npm test';

  const blockers: string[] = [];
  if (!review.files.length) blockers.push('No changed files found. Run git status --branch and paste the result, or check you are in the right repo.');
  if (!selectedFiles.length && review.files.length) blockers.push('No files selected for this commit.');
  if (selectedSecrets.length) blockers.push(`Secret risk blocked: ${selectedSecrets.map((f) => f.path).join(', ')}. Remove from staging, add to .gitignore, rotate the key if it was ever shared.`);
  if (!commitCheck.ok) blockers.push(...commitCheck.problems);
  if (!input.diffReviewed) blockers.push('Review the diff first: git diff, then git diff --cached after staging. No blind commits.');
  if (selectedFiles.length > 12) blockers.push('Bulk commit blocked. Split into small logical commits, one improvement at a time.');

  const warnings: string[] = [];
  if (['main', 'master'].includes(review.branch)) warnings.push(`You are on ${review.branch}. Atlas recommends a feature branch and a pull request, not direct pushes, unless the owner explicitly wants direct to main.`);
  if (review.behind > 0) warnings.push(`Branch is behind by ${review.behind}. Fetch and update before pushing, then re-run tests.`);
  if (review.bulkWarning) warnings.push(review.bulkWarning);
  if (!input.testsPassed) warnings.push(`Tests not marked passed yet. Run ${testCommand} before push. No exceptions.`);

  const addCommand = selectedFiles.length
    ? `git add -- ${selectedFiles.filter((f) => !f.secretRisk).map((f) => quotePath(f.path)).join(' ')}`
    : 'git add -- <exact files only>';
  const pushCommand = `git push -u origin ${branchName}`;

  const steps: WorkflowStep[] = [
    { title: '1. Status review', command: 'git status --branch', gate: 'Know branch, upstream, ahead/behind, and every changed file.' },
    { title: '2. Diff review', command: 'git diff --stat && git diff', gate: 'Read the actual changes. Look for secrets, debug code, and unrelated edits.' },
    { title: '3. Secret check', command: 'git diff | grep -iE "(api[_-]?key|secret|token|password|private key)" || true', gate: 'Any real secret stops the commit. Rotate it if it leaked.' },
    { title: '4. Branch', command: review.branch === branchName ? `git branch --show-current` : `git switch -c ${branchName}`, gate: 'One branch per logical change. Never work blind on main.' },
    { title: '5. Stage exact files', command: addCommand, gate: 'Never git add . in Atlas workflow. Stage only the files for this one commit.' },
    { title: '6. Staged diff review', command: 'git diff --cached --stat && git diff --cached', gate: 'This exact diff is what history will keep. Approve it consciously.' },
    { title: '7. Small commit', command: `git commit -m "${commitCheck.suggestion.replace(/"/g, '\\"')}"`, gate: 'One logical change, imperative message, no bulk.' },
    { title: '8. Tests before push', command: testCommand, gate: 'Lint, tests, and build as the project requires. Fix red checks before push.' },
    { title: '9. Push with exact approval', command: pushCommand, gate: 'Approve this exact command. No force push. No push without tests passing.' },
    { title: '10. Pull request', command: `gh pr create --base main --head ${branchName} --title "${commitCheck.suggestion.replace(/"/g, '\\"')}"`, gate: 'Or open GitHub and create the PR. Summary, test plan, risk, screenshots if UI changed.' },
  ];

  const pullRequestBody = [
    '## Summary',
    commitCheck.suggestion + '.',
    '',
    '## Changes',
    ...(selectedFiles.length ? selectedFiles.map((f) => `- ${f.path}`) : ['- Describe the exact files changed.']),
    '',
    '## Test plan',
    `- [ ] ${testCommand}`,
    '- [ ] Diff reviewed, no secrets, no unrelated files',
    '',
    '## Risk',
    'Small, focused change. Rollback is reverting this commit.',
  ].join('\n');

  return {
    review,
    branchName,
    commitCheck,
    selectedFiles,
    blockers,
    warnings,
    steps,
    pushCommand,
    pullRequestTitle: commitCheck.suggestion,
    pullRequestBody,
    readyToCommit: blockers.length === 0,
    readyToPush: blockers.length === 0 && input.testsPassed && review.behind === 0,
  };
}

export function conflictHelpPlan(branchName: string): WorkflowStep[] {
  const branch = branchName.trim() || 'your-branch';
  return [
    { title: 'Stop and read', command: 'git status', gate: 'Name every conflicted file before touching anything. Do not force push.' },
    { title: 'See both sides', command: 'git diff --name-only --diff-filter=U', gate: 'Open each file and read the conflict markers. Understand intent on both sides.' },
    { title: 'Update safely', command: `git fetch origin && git merge origin/main`, gate: `On ${branch}, merging main in is safer than rewriting shared history. Rebase only if the branch is yours alone and unshared.` },
    { title: 'Resolve one file at a time', command: 'git add -- <resolved file>', gate: 'Remove markers, keep correct behaviour from both sides, stage that one file.' },
    { title: 'Prove it', command: 'npm test', gate: 'Run the project tests and build after resolving. A clean merge that breaks tests is not resolved.' },
    { title: 'Finish', command: 'git status && git commit', gate: 'Commit the merge with a clear message, then push with exact approval. Never --force to escape a conflict.' },
  ];
}

export function githubWorkflowPrompt(plan: GithubWorkflowPlan): string {
  return [
    'Act as my software engineer pair for GitHub. Exact workflow, no exceptions.',
    plan.review.summary,
    `Branch: ${plan.branchName}. Commit: ${plan.commitCheck.suggestion}.`,
    plan.blockers.length ? `Blockers: ${plan.blockers.join(' ')}` : 'No blockers in the plan.',
    plan.warnings.length ? `Warnings: ${plan.warnings.join(' ')}` : '',
    'Walk me step by step: status, diff review, secret check, branch, stage exact files only, staged diff, small commit, tests before push, exact push approval, pull request.',
    'Never suggest git add ., bulk commits, committing secrets, or force push. Ask before push, merge, or history rewrite.',
  ].filter(Boolean).join('\n');
}
