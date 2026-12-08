# PRD — Snake with a shared leaderboard (Step B plan)

## Context
Class assignment: build a simple standalone game with Claude Code in the cloud, use GitHub for versions and Firebase for login, data and hosting, then share it. The repo `shaniguni/shani-s-game` only has a README right now. We chose **Snake**, with **English** text, published **from this session** to an **existing Firebase project**.

## The game
- **Idea:** "Snake": steer a snake around a grid, eat apples, grow longer, and don't crash.
- **Rules**
  - 20×20 grid. The snake starts with 3 segments in the middle, moving right.
  - Each apple adds +10 points and 1 segment. A new apple appears on a random free cell.
  - The game gets a bit faster every 5 apples, up to a speed limit.
  - The game ends if the snake hits a wall or its own body.
  - The snake can't turn straight back on itself. Quick key presses are queued so fast turns aren't lost.
- **Controls**
  - **PC:** arrow keys or WASD, with Space/P to pause.
  - **Mobile:** swipe on the board, or tap the on-screen arrow pad. A pause button is shown on screen.

## Screens (one page, sections shown and hidden)
1. **Home:** title, short instructions (goal, controls, scoring), a nickname field (2–16 characters, letters/numbers/spaces/`_-`), and Play and Leaderboard buttons. The nickname is remembered on the device.
2. **Game:** the board (a canvas that resizes to fit PC and phone screens), the current score, your best score, a pause button, and the arrow pad on touch screens.
3. **Game over:** final score, "New best!" if it is one, a message when the score has been saved, and Play again, Leaderboard and Home buttons.
4. **Leaderboard:** top 10 players by best score with rank, nickname and score. Your own row is highlighted.

## Firebase
- **Auth:** anonymous sign-in when the page loads. No email or name is collected, only the nickname.
- **Firestore:** one document per player, `players/{uid}` = `{ nickname, best, updatedAt }`.
  - The document is written only when you beat your own best score, which keeps one row per player on the leaderboard.
  - The leaderboard reads `players` ordered by `best` (highest first), top 10. This needs no custom index.
- **Security rules (`firestore.rules`)**
  - Anyone signed in can read `players`.
  - You can create or update only your own document (`request.auth.uid == uid`).
  - Only the fields `nickname`, `best` and `updatedAt` are allowed.
  - `nickname` must be text of 2–16 characters.
  - `best` must be a whole number from 0 to 10000 and can't be lower than the stored value.
  - `updatedAt` must be `request.time`.
  - Deleting is not allowed, and every other path is denied.
- **SDK:** the Firebase modular JS SDK, loaded as ES modules from the official CDN. There is no build step.

## Files
| File | Contents |
|---|---|
| `README.md` | What the game is, how to play, live link, tech used, how to deploy |
| `PRD.md` | This plan (Step B): game, rules, screens, data model, security |
| `CLAUDE.md` | Agent defaults: project layout, no build step, no personal data, commit small, deploy command |
| `public/index.html` | The four screens |
| `public/style.css` | Responsive layout, styles for the screens, board and buttons |
| `public/game.js` | Game logic only (grid, movement, collisions, score, speed). No page or Firebase code, so it can be tested on its own |
| `public/main.js` | Screen switching, drawing on the canvas, keyboard/swipe/arrow-pad input, game loop |
| `public/firebase.js` | Firebase setup, anonymous sign-in, `saveBest()`, `loadTop10()` |
| `public/firebase-config.js` | The project's web config (these keys are public by design) |
| `firebase.json` | Hosting (`public/`) plus Firestore rules settings |
| `.firebaserc` | Default project ID |
| `firestore.rules` | The rules above |

## Steps
1. **You do in the Firebase console** (I'll give click-by-click steps):
   - Turn on **Authentication → Anonymous**.
   - Create the **Firestore database** in production mode.
   - Add a **Web app** and paste its config object here. It isn't secret.
   - Tell me the project ID.
2. Write `PRD.md`, `CLAUDE.md`, `README.md` and the Firebase config files. Save to GitHub with commit "Add plan and project setup".
3. Build the game logic and screens without Firebase, and test them. Save to GitHub.
4. Add Firebase (sign-in, saving scores, leaderboard) and the rules. Save to GitHub.
5. Install `firebase-tools` here with npm. You sign in once with `firebase login --no-localhost`: you open the link and paste the code. Then deploy hosting and Firestore rules with `firebase deploy --only hosting,firestore:rules`. Save to GitHub with the live link in the README.
6. **You do for Step D:**
   - Add your teacher to the GitHub repo (Settings → Collaborators).
   - Post the game name, description, live link and repo link on the Padlet.
   - Play two classmates' games.

Commits go straight to `main`. It's a solo class repo, and the assignment asks for versions saved there as you go.

## Verification
- **Game logic:** a small Node test script for `game.js` that checks movement, growing, wall and self collisions, the no-reverse rule, and that apples never appear on the snake.
- **Screens:** Playwright here at desktop and phone sizes, with Firebase replaced by a stub, because this container can't load the Firebase CDN. It checks the flow Home → play → game over → leaderboard and takes screenshots.
- **After deploy:**
  - Check that the live URL returns the page.
  - You test on your phone and PC: sign in with a nickname, play, and see your score on the leaderboard.
  - Firestore rules are checked when they deploy (`firebase deploy` rejects invalid rules).
