# Teach mode, undo, offline brain, and reminders

Atlas should feel complete for ordinary users, with no keys and no
technical setup. These four features work in plain words.

## Teach mode

Say or type:

- `Teach me JavaScript`
- `Teach me data cleaning`
- `Next lesson`
- `Quiz me`
- `Teach progress`
- `Stop teach mode`

Atlas saves the topic, level, and lesson step on the device. The
lesson itself comes from the active brain: Atlas Cloud when signed in
online, Ollama when chosen locally, or another configured provider.
Each lesson teaches one idea in plain words, gives a real example, a
tiny exercise, and one check question. Quiz mode asks three questions
and waits for answers in your own words. The More panel has Teach me
and Quiz me buttons and shows progress.

Honest limit: in pure local mode with no brain, Atlas can keep the
lesson plan and progress, but full teaching needs Atlas Cloud or
Ollama.

## Undo everything for file and data actions

Say `undo`, `undo that`, or tap Undo last action in the More panel.

Local Atlas records a durable undo journal at
`~/.atlas/undo-journal.json` for:

- Organize Downloads and category folder moves
- Move file
- Delete file, which goes to reversible Atlas Trash first
- Create folder, removed on undo only while still empty
- Clean CSV and annotation queue creation, with the original CSV
  restored in the undo result

Undo never overwrites a file that returned in the meantime. If the
original name is taken, Atlas restores with a restored suffix and
says so. Hosted Atlas cannot undo files on your computer, because it
cannot see them. API routes: `POST /api/undo` and
`GET /api/undo/list` on local Atlas.

## Offline brain and Ollama detection

Say `How does the offline brain work?` or tap Check Ollama in
Settings.

Atlas checks `http://localhost:11434/api/tags` on local Atlas, or
from the browser where allowed, and reports the models it finds.
Setup is one time:

1. Install Ollama from ollama.com.
2. Pull a small model: `ollama pull llama3.1`
3. Keep Ollama running.
4. In Atlas Settings choose Ollama, on this computer, no key.
5. Tap Check Ollama, then Test provider.

After the model download, Ollama answers stay on the computer and
work offline. On a Chromebook, Ollama may run in the Linux container
if memory allows. If it is too slow, use Atlas Cloud online and
local mode offline. Offline, Atlas still loads from cache, queues
cloud messages, and keeps briefing, focus, reminders, teach plans,
files, and data tools working.

## Proactive reminders, local

Say or type:

- `Remind me in 20 minutes to drink water`
- `Remind me tomorrow at 9am to call home`
- `Remind me every day at 7pm to study`
- `My reminders`

Reminders stay in local storage on the device. While Atlas is open,
Atlas checks every 20 seconds, adds the reminder to chat, speaks it,
and repeats daily or weekly reminders. Tap Reminder alerts in the
More panel to allow browser notifications on that device. Atlas does
not send reminder data to a server.

Honest limit: if Atlas and the browser are fully closed, a web page
cannot wake itself. Keep Atlas open, install it as an app, or allow
notifications and keep the browser running for the closest result.
