# Snake 🐍 — Shani's Game

Classic Snake for PC and phones with a **shared leaderboard**. Pick a nickname, eat apples, grow longer, and don't crash into the walls or your own tail.

**Play:** _link coming after the first deploy_

## How to play
- Each apple is **+10 points** and makes the snake longer. The snake speeds up every 5 apples.
- Game over if you hit a wall or yourself.
- **PC:** arrow keys or W A S D, Space or P to pause.
- **Phone:** swipe on the board or use the arrow buttons.

## Screens
Home (instructions + nickname) → Game → Game over → Leaderboard (top 10).

## Tech
- HTML, CSS and JavaScript, no build step (`public/`)
- **Firebase Authentication** (anonymous): no email or name, just a nickname
- **Cloud Firestore**: one document per player `players/{uid}` = `{ nickname, best, updatedAt }`
- **Security rules** (`firestore.rules`): players can only write their own document, only those 3 fields, a valid nickname and a score that never goes down
- **Firebase Hosting**
- Built with Claude Code in the cloud; the plan is in [`PRD.md`](PRD.md)

## Develop
```bash
node tests/game.test.mjs   # game logic tests
npx firebase-tools deploy --only hosting,firestore:rules
```
