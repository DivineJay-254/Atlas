# Plugin skills

Atlas plugin skills are declarative manifests, not code. A plugin
names a skill and gives a prompt template. Atlas fills in the
person's input and sends it as a normal message, with the same
approval gates as everything else. Atlas never runs arbitrary
plugin code, so manifests are safe to share.

## Manifest format

```json
{
  "id": "my.skill",
  "name": "My skill",
  "description": "What this skill does, in one line.",
  "category": "General",
  "promptTemplate": "Help me with {input}. Show me a preview first.",
  "version": "1.0.0",
  "author": "Your name"
}
```

Rules:

- `id` is lowercase letters, numbers, dots, dashes, or underscores.
- `promptTemplate` must contain `{input}`.
- Script and HTML payloads are rejected.

## Using plugins

Open More, Plugin skills. Built in skills and imported skills are
listed together. Use fills the message box. Enable and disable
control which skills are offered. Import takes a manifest JSON
pasted into the box. Imported skills are stored on that device.

`GET /api/plugins` lists the built in registry. `GET /api/templates`
lists starter templates, with full English and Swahili text in the
app.

## Templates

Templates are the same idea for everyday goals: email, job
applications, study plans, business posts, data cleaning, meeting
notes, research, and organizing files. A template fills the
message box. The person edits the bracketed parts, then sends.
Nothing runs without that send.
