# Atlas voice

Atlas speaks with Kokoro by default. Kokoro is free, needs no account,
no payment, and no server key. It runs locally in the browser through
kokoro-js, lazy loaded on first speech so it never slows first open.

First use downloads the quantized model, about 90 MB, from Hugging Face.
The browser cache keeps it after that. If the download or playback
fails, Atlas falls back to the best browser voice, so speech never
breaks. Swahili replies use the browser voice, because Kokoro voices
here are English.

## Woman and man voices

Settings, AI Provider and Your Key, Atlas voice: choose Woman voice or
Man voice anytime, then pick a named voice. Default woman is Heart.
Default man is Michael. You can also say or type: change your voice to
a man, or change your voice to a woman.

The choice sticks per signed in account. It is saved to the account
profile in Firestore when signed in, plus an account keyed copy in
local storage on the device, keyed by a hash so no raw email or id is
in the key. Guest keeps a separate choice. Signing back in restores
that account voice.

## Hosting notes

Works on Cloudflare Pages and Vercel with no server change. Content
Security Policy allows wasm evaluation for the local model and https
connections for the one time model download. No voice audio or text is
sent to a voice server.

## Voice ducking

While Atlas speaks with Kokoro, a provider voice, or the browser
voice, Atlas can lower its own volume when you start talking or noise
rises, pause if the sound stays loud, then resume smoothly when things
go quiet. Clear sustained speech stops Atlas so you can take over.
Loud non speech noise pauses Atlas but does not stop it.

Ducking only uses the microphone when permission is already granted.
It never asks for microphone permission just to duck. Echo
cancellation is on, and Atlas learns how loud its own voice is in the
microphone so it does not duck for itself. Turn it off anytime in
Settings, AI Provider and Your Key, Lower Atlas voice when I talk.

Kokoro and provider audio duck by volume. Browsers do not reliably
change a browser voice volume after speech starts, so the browser
voice pauses and resumes instead.

## Fast natural conversation

Atlas streams replies from the brain. Text appears as it is written,
and Atlas starts speaking the first complete sentence while the rest
is still arriving. Ordinary conversation uses a smaller, faster
generation budget. Detail, code, teaching, and writing requests get
more room automatically.

The microphone stays armed while Atlas speaks when voice is on.
Atlas ducks quickly when you start talking, then stops speaking and
listens to your interruption. It filters out transcripts that match
its own current words so it does not interrupt itself. Saying stop,
wait, or simply starting a new thought is enough. No wake word is
needed mid conversation.
