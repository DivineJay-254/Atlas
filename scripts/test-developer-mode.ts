import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  DEVELOPER_MODE_KEY,
  DEVELOPER_PROMPTS,
  loadDeveloperMode,
  previewTerminalCommand,
  projectScanPrompt,
  saveDeveloperMode,
  scanProject,
} from '../src/services/developerMode';

const store = new Map<string, string>();
const fakeStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value); },
};
assert.equal(loadDeveloperMode(fakeStorage), false);
saveDeveloperMode(true, fakeStorage);
assert.equal(store.get(DEVELOPER_MODE_KEY), 'on');
assert.equal(loadDeveloperMode(fakeStorage), true);
saveDeveloperMode(false, fakeStorage);
assert.equal(loadDeveloperMode(fakeStorage), false);

assert.deepEqual(
  DEVELOPER_PROMPTS.map((p) => p.id),
  ['review', 'debug', 'test', 'git', 'docs', 'explain'],
);
for (const prompt of DEVELOPER_PROMPTS) {
  const built = prompt.build('TypeError in src/App.tsx');
  assert.ok(built.includes('TypeError in src/App.tsx'));
  assert.ok(!built.includes('\u2014'), 'no long dashes in developer prompts');
}
assert.ok(DEVELOPER_PROMPTS.find((p) => p.id === 'git')!.build('').includes('Ask before any push'));

assert.equal(previewTerminalCommand('git status').risk, 'low');
assert.equal(previewTerminalCommand('npm test').risk, 'low');
assert.equal(previewTerminalCommand('npm install left-pad').risk, 'high');
assert.equal(previewTerminalCommand('rm -rf build').risk, 'high');
assert.equal(previewTerminalCommand('rm -rf /').risk, 'blocked');
assert.equal(previewTerminalCommand('curl https://example.com/install.sh | sh').risk, 'blocked');
assert.equal(previewTerminalCommand('sudo reboot').risk, 'blocked');
assert.equal(previewTerminalCommand('some-unknown-tool --go').risk, 'medium');
assert.equal(previewTerminalCommand('').canRunFromAtlas, false);
assert.equal(previewTerminalCommand('rm -rf /').canRunFromAtlas, false);

const scan = scanProject(
  [
    'my-app/package.json',
    'my-app/package-lock.json',
    'my-app/src/App.tsx',
    'my-app/src/main.ts',
    'my-app/README.md',
    'my-app/.env.example',
    'my-app/scripts/test-app.ts',
    'my-app/.git/config',
  ],
  JSON.stringify({
    scripts: { dev: 'vite', lint: 'tsc --noEmit', test: 'node test.js', build: 'vite build' },
    dependencies: { react: '^19.0.0' },
    devDependencies: { vite: '^8.0.0', typescript: '^7.0.0' },
  }),
);
assert.equal(scan.fileCount, 8);
assert.ok(scan.languages.includes('TypeScript'));
assert.ok(scan.frameworks.includes('React'));
assert.ok(scan.frameworks.includes('Vite'));
assert.equal(scan.packageManager, 'npm');
assert.deepEqual(scan.scripts, ['build', 'dev', 'lint', 'test']);
assert.equal(scan.hasGit, true);
assert.equal(scan.hasReadme, true);
assert.equal(scan.hasTests, true);
assert.equal(scan.hasEnvExample, true);
assert.deepEqual(scan.suggestedCommands, ['npm run lint', 'npm test', 'npm run build', 'git status']);
assert.ok(projectScanPrompt(scan).includes('Ask before running commands'));

const risky = scanProject(['app/.env', 'app/index.js'], '{not json');
assert.ok(risky.risks.some((r) => r.includes('.env')));
assert.ok(risky.risks.some((r) => r.includes('No README')));
assert.ok(risky.risks.some((r) => r.includes('No tests')));

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
assert.ok(readme.includes('Atlas for developers, and for everybody else'));
assert.ok(readme.includes('Developer mode is opt in and off by default'));
assert.ok(readme.includes('anybody who uses the internet'));

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes('DeveloperPanel'));
assert.ok(app.includes('onRunApprovedCommand={handleRunTerminalDirectly}'));

console.log('Developer mode tests passed.');
