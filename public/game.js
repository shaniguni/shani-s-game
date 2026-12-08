// Pure Snake game logic: no DOM, no Firebase. Testable in Node.

export const GRID = 20;
export const POINTS_PER_APPLE = 10;
const START_DELAY = 150; // ms per step
const MIN_DELAY = 70;
const SPEEDUP_EVERY = 5; // apples
const SPEEDUP_MS = 10;

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function createGame(rand = Math.random) {
  const mid = Math.floor(GRID / 2);
  const state = {
    snake: [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ],
    dir: 'right',
    queue: [],
    apple: null,
    score: 0,
    apples: 0,
    over: false,
    rand,
  };
  state.apple = placeApple(state);
  return state;
}

export function delayFor(state) {
  const steps = Math.floor(state.apples / SPEEDUP_EVERY);
  return Math.max(MIN_DELAY, START_DELAY - steps * SPEEDUP_MS);
}

// Queue a turn; ignores reversals and duplicates relative to the last queued direction.
export function turn(state, dir) {
  if (!DIRS[dir] || state.over) return;
  const last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
  if (dir === last || dir === OPPOSITE[last]) return;
  if (state.queue.length < 3) state.queue.push(dir);
}

// Advance one step. Returns 'ate', 'moved' or 'over'.
export function step(state) {
  if (state.over) return 'over';
  if (state.queue.length) state.dir = state.queue.shift();
  const d = DIRS[state.dir];
  const head = state.snake[0];
  const next = { x: head.x + d.x, y: head.y + d.y };

  if (next.x < 0 || next.y < 0 || next.x >= GRID || next.y >= GRID) {
    state.over = true;
    return 'over';
  }
  const eating = state.apple && next.x === state.apple.x && next.y === state.apple.y;
  // The tail moves away this step unless we grow, so it is not an obstacle.
  const body = eating ? state.snake : state.snake.slice(0, -1);
  if (body.some((p) => p.x === next.x && p.y === next.y)) {
    state.over = true;
    return 'over';
  }

  state.snake.unshift(next);
  if (eating) {
    state.score += POINTS_PER_APPLE;
    state.apples += 1;
    state.apple = placeApple(state);
    if (!state.apple) state.over = true; // board full: you win, game ends
    return 'ate';
  }
  state.snake.pop();
  return 'moved';
}

export function placeApple(state) {
  const taken = new Set(state.snake.map((p) => p.x + ',' + p.y));
  const free = [];
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) if (!taken.has(x + ',' + y)) free.push({ x, y });
  if (!free.length) return null;
  return free[Math.floor(state.rand() * free.length)];
}
