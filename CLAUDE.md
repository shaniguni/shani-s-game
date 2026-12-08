# CLAUDE.md — agent defaults for this repo

## What this is
A Snake game (class assignment) with a shared leaderboard. Plain HTML/CSS/JS, **no build step**, hosted on Firebase Hosting, data in Cloud Firestore, players signed in with Firebase **anonymous** auth. The plan is in `PRD.md`.

## Layout
- `public/` — everything that is served
  - `game.js` — pure game logic (no DOM, no Firebase). Keep it that way so it stays testable.
  - `main.js` — screens, input, canvas drawing, game loop
  - `firebase.js` — sign-in, `saveBest()`, `loadTop10()`; loaded lazily so the game still runs offline
  - `firebase-config.js` — public web config
- `firestore.rules` — security rules; `firebase.json`, `.firebaserc` — Firebase settings
- `tests/game.test.mjs` — run with `node tests/game.test.mjs`

## Rules for changes
- Collect **no personal data**: only the nickname, best score and a server timestamp. No emails, names, locations or analytics.
- Any new Firestore field must also be allowed in `firestore.rules` (`hasOnly`) and validated.
- Render user text (nicknames) with `textContent`, never `innerHTML`.
- Must work on PC (keyboard) and phones (swipe + arrow pad); check both sizes.
- Run the tests before committing. Small commits with clear messages, pushed to `main`.
- Keep UI text in English.

## Deploy
```bash
npx firebase-tools deploy --only hosting,firestore:rules
```
