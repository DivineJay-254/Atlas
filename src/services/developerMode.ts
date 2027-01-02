// Developer mode helpers. Pure logic, easy to test.
// Atlas stays simple for ordinary users. Developer mode is opt in.

export const DEVELOPER_MODE_KEY = 'atlas.developerMode.v1';

export function loadDeveloperMode(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    return store?.getItem(DEVELOPER_MODE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveDeveloperMode(enabled: boolean, storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(DEVELOPER_MODE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Private window or blocked storage. The toggle still works for this session.
  }
}

export type DeveloperPromptId = 'review' | 'debug' | 'test' | 'git' | 'docs' | 'explain';

export interface DeveloperPrompt {
  id: DeveloperPromptId;
  label: string;
  hint: string;
  build: (context: string) => string;
}

function withContext(base: string, context: string): string {
  const clean = context.trim();
  return clean ? `${base}\n\nContext from me:\n${clean}` : base;
}

export const DEVELOPER_PROMPTS: DeveloperPrompt[] = [
  {
    id: 'review',
    label: 'Code review',
    hint: 'Bugs, security, small fixes',
    build: (context) => withContext(
      'Review my code like a careful senior developer. Lead with real bugs and security risks, then smaller improvements. Give exact file and line references when you can, suggest small safe fixes, and say what you would test before merging.',
      context,
    ),
  },
  {
    id: 'debug',
    label: 'Debug',
    hint: 'Find the root cause',
    build: (context) => withContext(
      'Help me debug this. First restate the symptom in plain words, then list the most likely causes in order, what evidence would prove each one, and the smallest next check. Do not guess a fix before we know the cause.',
      context,
    ),
  },
  {
    id: 'test',
    label: 'Tests',
    hint: 'Plan and write tests',
    build: (context) => withContext(
      'Help me test this properly. Name the risky paths, the unit and integration tests that matter most, edge cases people forget, and exact commands to run. Keep the test plan small enough to finish today.',
      context,
    ),
  },
  {
    id: 'git',
    label: 'Git and GitHub',
    hint: 'Commits, branches, PRs',
    build: (context) => withContext(
      'Help me with Git and GitHub hygiene. Suggest small commits with clear messages, a safe branch and pull request plan, checks to run before pushing, and anything that must never be committed, like secrets. Ask before any push, merge, or history rewrite.',
      context,
    ),
  },
  {
    id: 'docs',
    label: 'Docs',
    hint: 'README and guides',
    build: (context) => withContext(
      'Help me write clear developer docs. Start with what this does and who it is for, then quick start, examples that actually run, configuration, and troubleshooting. Plain language, no hype, no long dashes.',
      context,
    ),
  },
  {
    id: 'explain',
    label: 'Explain code',
    hint: 'Teach, do not just answer',
    build: (context) => withContext(
      'Explain this code like a good lecturer. Start with the big picture, walk through the flow step by step, name the tricky parts, then give me one small exercise and one interview style question to check I understood.',
      context,
    ),
  },
];

export type CommandRisk = 'low' | 'medium' | 'high' | 'blocked';

export interface CommandPreview {
  command: string;
  risk: CommandRisk;
  summary: string;
  warnings: string[];
  canRunFromAtlas: boolean;
}

const BLOCKED_PATTERNS: Array<[RegExp, string]> = [
  [/\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\s+(\/|~|\$HOME|\*)/i, 'Recursive force delete of a root, home, or wildcard path.'],
  [/\b(mkfs|format|diskpart)\b/i, 'Disk formatting can erase a drive.'],
  [/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh)\b/i, 'Piping a download straight into a shell runs unreviewed code.'],
  [/:\(\)\s*\{\s*:\|:&\s*\}\s*;/, 'Fork bomb pattern.'],
  [/\bdd\b[^;]*\bof=\/dev\//i, 'Writing raw data to a device.'],
  [/\b(shutdown|reboot|halt|poweroff)\b/i, 'This powers off or restarts the computer.'],
];

const HIGH_PATTERNS: Array<[RegExp, string]> = [
  [/\b(rm|rmdir|del|erase|remove-item)\b/i, 'Deletes files or folders.'],
  [/\bsudo\b/i, 'Runs with administrator rights.'],
  [/\b(chmod|chown|icacls|takeown)\b/i, 'Changes file permissions or ownership.'],
  [/\bgit\s+(push|reset\s+--hard|clean\s+-[a-z]*f|rebase|filter-branch)\b/i, 'Git action that can publish or rewrite work.'],
  [/\b(npm|pnpm|yarn|pip|brew|apt|apt-get|winget|choco)\s+(install|add|remove|uninstall|update|upgrade)\b/i, 'Installs, removes, or updates software.'],
  [/\b(kill|taskkill|pkill|killall|stop-process)\b/i, 'Stops running processes.'],
  [/(^|\s)(>|>>)\s*\S+/, 'Redirects output into a file, which can overwrite it.'],
  [/\b(mv|move|ren|rename-item)\b/i, 'Moves or renames files.'],
];

const LOW_PATTERNS: RegExp[] = [
  /^(pwd|whoami|hostname|date|echo|ls|dir|cat|type|head|tail|wc|which|where|node\s+--version|npm\s+--version|git\s+(status|log|diff|branch|show)|npm\s+(test|run\s+(lint|build|test))|npx\s+tsc\s+--noEmit)\b/i,
];

export function previewTerminalCommand(raw: string): CommandPreview {
  const command = raw.trim();
  if (!command) {
    return { command, risk: 'low', summary: 'Type a command to preview it.', warnings: [], canRunFromAtlas: false };
  }
  const blocked = BLOCKED_PATTERNS.filter(([re]) => re.test(command)).map(([, why]) => why);
  if (blocked.length) {
    return {
      command,
      risk: 'blocked',
      summary: 'Atlas will not run this from the panel. If you truly need it, review it yourself in your own terminal.',
      warnings: blocked,
      canRunFromAtlas: false,
    };
  }
  const high = HIGH_PATTERNS.filter(([re]) => re.test(command)).map(([, why]) => why);
  if (high.length) {
    return {
      command,
      risk: 'high',
      summary: 'High impact command. Read every word, then approve the exact command if it is right.',
      warnings: high,
      canRunFromAtlas: true,
    };
  }
  if (LOW_PATTERNS.some((re) => re.test(command)) && !/[;&|]/.test(command)) {
    return {
      command,
      risk: 'low',
      summary: 'Looks read only or like a normal project check. Still approve the exact command before it runs.',
      warnings: [],
      canRunFromAtlas: true,
    };
  }
  return {
    command,
    risk: 'medium',
    summary: 'Atlas does not recognise this as read only. Check the program, flags, and paths before approving.',
    warnings: ['Unknown command shape, so Atlas treats it with care.'],
    canRunFromAtlas: true,
  };
}

export interface ProjectScan {
  fileCount: number;
  languages: string[];
  frameworks: string[];
  packageManager: string;
  scripts: string[];
  hasGit: boolean;
  hasReadme: boolean;
  hasTests: boolean;
  hasEnvExample: boolean;
  risks: string[];
  suggestedCommands: string[];
  summary: string;
}

const LANGUAGE_BY_EXT: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript',
  py: 'Python', rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', swift: 'Swift',
  c: 'C', h: 'C', cpp: 'C++', cs: 'C#', php: 'PHP', html: 'HTML', css: 'CSS', sql: 'SQL',
};

export function scanProject(fileNames: string[], packageJsonText = ''): ProjectScan {
  const names = fileNames.map((n) => n.replace(/\\/g, '/')).filter(Boolean);
  const lower = names.map((n) => n.toLowerCase());
  const base = lower.map((n) => n.split('/').pop() || n);

  const languages = new Set<string>();
  for (const name of base) {
    const ext = name.includes('.') ? name.split('.').pop() || '' : '';
    if (LANGUAGE_BY_EXT[ext]) languages.add(LANGUAGE_BY_EXT[ext]);
  }

  let scripts: string[] = [];
  let deps: string[] = [];
  if (packageJsonText.trim()) {
    try {
      const pkg = JSON.parse(packageJsonText);
      scripts = Object.keys(pkg?.scripts || {}).sort();
      deps = [...Object.keys(pkg?.dependencies || {}), ...Object.keys(pkg?.devDependencies || {})];
    } catch {
      // A broken package.json is itself a finding, handled in risks below.
    }
  }

  const frameworks = new Set<string>();
  const depSet = new Set(deps);
  if (depSet.has('react') || base.some((n) => n.endsWith('.tsx'))) frameworks.add('React');
  if (depSet.has('next') || base.includes('next.config.js') || base.includes('next.config.ts')) frameworks.add('Next.js');
  if (depSet.has('vite') || base.some((n) => n.startsWith('vite.config.'))) frameworks.add('Vite');
  if (depSet.has('express')) frameworks.add('Express');
  if (depSet.has('electron')) frameworks.add('Electron');
  if (depSet.has('@angular/core')) frameworks.add('Angular');
  if (depSet.has('vue')) frameworks.add('Vue');
  if (base.includes('requirements.txt') || base.includes('pyproject.toml')) frameworks.add('Python project');
  if (base.includes('cargo.toml')) frameworks.add('Cargo');
  if (base.includes('go.mod')) frameworks.add('Go modules');

  const packageManager = base.includes('pnpm-lock.yaml')
    ? 'pnpm'
    : base.includes('yarn.lock')
      ? 'yarn'
      : base.includes('package-lock.json')
        ? 'npm'
        : base.includes('bun.lockb') || base.includes('bun.lock')
          ? 'bun'
          : packageJsonText.trim()
            ? 'npm (no lockfile seen)'
            : 'not detected';

  const hasGit = lower.some((n) => n.includes('.git/') || n.endsWith('/.git') || n === '.git');
  const hasReadme = base.some((n) => n.startsWith('readme'));
  const hasTests = lower.some((n) => /(^|\/)(test|tests|__tests__|spec)\//.test(n) || /\.(test|spec)\.[a-z]+$/.test(n))
    || scripts.some((s) => /test/.test(s));
  const hasEnvExample = base.includes('.env.example');

  const risks: string[] = [];
  if (base.includes('.env')) risks.push('A real .env file is in the selection. Never commit it or share it.');
  if (packageJsonText.trim() && !scripts.length) risks.push('package.json was selected but no scripts were read. Check it is valid JSON.');
  if (!hasReadme) risks.push('No README seen. New users and future you need a quick start.');
  if (!hasTests) risks.push('No tests seen. Add at least one check for the riskiest path.');
  if (packageJsonText.trim() && packageManager.includes('no lockfile')) risks.push('No lockfile seen, so installs may not be repeatable.');

  const suggestedCommands: string[] = [];
  if (scripts.includes('lint')) suggestedCommands.push('npm run lint');
  if (scripts.includes('test')) suggestedCommands.push('npm test');
  if (scripts.includes('build')) suggestedCommands.push('npm run build');
  if (!suggestedCommands.length && packageJsonText.trim()) suggestedCommands.push('npm install', 'npm run dev');
  if (hasGit) suggestedCommands.push('git status');

  const summaryParts = [
    `${names.length} files scanned by name only. Nothing was uploaded.`,
    languages.size ? `Languages: ${[...languages].sort().join(', ')}.` : 'No known language files seen.',
    frameworks.size ? `Stack: ${[...frameworks].sort().join(', ')}.` : '',
    `Package manager: ${packageManager}.`,
    scripts.length ? `Scripts: ${scripts.join(', ')}.` : '',
    hasGit ? 'Git repository detected.' : 'No .git folder in the selection.',
  ].filter(Boolean);

  return {
    fileCount: names.length,
    languages: [...languages].sort(),
    frameworks: [...frameworks].sort(),
    packageManager,
    scripts,
    hasGit,
    hasReadme,
    hasTests,
    hasEnvExample,
    risks,
    suggestedCommands,
    summary: summaryParts.join(' '),
  };
}

export function projectScanPrompt(scan: ProjectScan): string {
  return [
    'I scanned my project in Atlas developer mode. File names only, nothing uploaded.',
    scan.summary,
    scan.risks.length ? `Risks Atlas flagged: ${scan.risks.join(' ')}` : 'No obvious risks flagged.',
    scan.suggestedCommands.length ? `Suggested checks: ${scan.suggestedCommands.join(', ')}.` : '',
    'Tell me the next three developer steps, in order, smallest first. Ask before running commands, editing files, or pushing anything.',
  ].filter(Boolean).join('\n');
}
