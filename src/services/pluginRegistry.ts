// Plugin skills registry.
//
// A plugin skill is a declarative manifest, not code. It names a
// skill, describes it, and gives a prompt template with {input}.
// Atlas never runs arbitrary plugin code from a manifest, which
// keeps imported skills safe to share. Built in skills and imported
// skills appear together, and each can be enabled or disabled.

export interface PluginSkill {
  id: string;
  name: string;
  description: string;
  category: string;
  promptTemplate: string;
  version: string;
  author: string;
  source: 'builtin' | 'imported';
  enabled: boolean;
}

export const BUILTIN_PLUGINS: PluginSkill[] = [
  { id: 'builtin.email-draft', name: 'Email draft', description: 'Draft a reply for review. Sending always needs approval.', category: 'Email', promptTemplate: 'Draft an email about {input}. Show me the draft first, do not send it.', version: '1.0.0', author: 'Atlas', source: 'builtin', enabled: true },
  { id: 'builtin.data-clean', name: 'Data cleaning', description: 'Clean, dedupe, and validate CSV data with a preview.', category: 'Data', promptTemplate: 'Clean and validate this data, preview first: {input}', version: '1.0.0', author: 'Atlas', source: 'builtin', enabled: true },
  { id: 'builtin.study-coach', name: 'Study coach', description: 'Explain a topic, then quiz me on it.', category: 'Study', promptTemplate: 'Teach me {input} step by step, then quiz me with three questions.', version: '1.0.0', author: 'Atlas', source: 'builtin', enabled: true },
  { id: 'builtin.job-helper', name: 'Job helper', description: 'Tailor a CV and cover letter to one job description.', category: 'Jobs', promptTemplate: 'Help me apply for this job. Tailor my CV and cover letter, keep claims true: {input}', version: '1.0.0', author: 'Atlas', source: 'builtin', enabled: true },
  { id: 'builtin.market-brief', name: 'Market brief', description: 'Stocks and forex analysis with risk, never a guarantee.', category: 'Trading', promptTemplate: 'Analyze {input}. Give entry zone, stop loss, targets, reasoning, and risk. Say stay out if there is no clean setup.', version: '1.0.0', author: 'Atlas', source: 'builtin', enabled: true },
];

const KEY = 'atlas.plugins.v1';
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,63}$/;

export function validatePluginManifest(raw: unknown): PluginSkill {
  const data = (raw || {}) as Record<string, unknown>;
  const id = String(data.id || '').trim().toLowerCase();
  const name = String(data.name || '').trim().slice(0, 80);
  const promptTemplate = String(data.promptTemplate || '').trim().slice(0, 2000);
  if (!ID_PATTERN.test(id)) throw new Error('Plugin id must be lowercase letters, numbers, dots, dashes, or underscores.');
  if (!name) throw new Error('Plugin name is required.');
  if (!promptTemplate.includes('{input}')) throw new Error('Plugin promptTemplate must contain {input}.');
  if (/<script|javascript:|data:text\/html/i.test(promptTemplate)) throw new Error('Plugin prompt contains blocked content.');
  return {
    id,
    name,
    description: String(data.description || '').trim().slice(0, 240),
    category: String(data.category || 'General').trim().slice(0, 40) || 'General',
    promptTemplate,
    version: String(data.version || '1.0.0').trim().slice(0, 20),
    author: String(data.author || 'Community').trim().slice(0, 80),
    source: 'imported',
    enabled: data.enabled !== false,
  };
}

function loadImported(): PluginSkill[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((item) => {
      try { return [validatePluginManifest(item)]; } catch { return []; }
    });
  } catch {
    return [];
  }
}

function saveImported(plugins: PluginSkill[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(plugins.filter((p) => p.source === 'imported')));
  } catch { /* private window */ }
}

export function listPlugins(): PluginSkill[] {
  const imported = loadImported();
  const importedIds = new Set(imported.map((p) => p.id));
  return [...BUILTIN_PLUGINS.filter((p) => !importedIds.has(p.id)), ...imported];
}

export function importPlugin(jsonText: string): PluginSkill {
  const plugin = validatePluginManifest(JSON.parse(jsonText));
  const next = [...loadImported().filter((p) => p.id !== plugin.id), plugin];
  saveImported(next);
  return plugin;
}

export function setPluginEnabled(id: string, enabled: boolean): PluginSkill[] {
  const current = listPlugins().map((p) => (p.id === id ? { ...p, enabled } : p));
  // Persist overrides for built in skills as imported copies.
  saveImported(current.map((p) => ({ ...p, source: 'imported' as const })));
  return listPlugins();
}

export function pluginPrompt(plugin: PluginSkill, input: string): string {
  return plugin.promptTemplate.replace('{input}', input.trim() || '[describe what you need]');
}
