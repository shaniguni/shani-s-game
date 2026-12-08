// Run with: node tests/game.test.mjs
import assert from 'node:assert/strict';
import { createGame, step, turn, delayFor, GRID } from '../public/game.js';

const fixed = (v) => () => v;
let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

t('starts with 3 segments moving right', () => {
  const g = createGame(fixed(0));
  assert.equal(g.snake.length, 3);
  assert.equal(g.dir, 'right');
});

t('moves one cell per step', () => {
  const g = createGame(fixed(0));
  g.apple = { x: 0, y: 0 };
  const head = { ...g.snake[0] };
  assert.equal(step(g), 'moved');
  assert.deepEqual(g.snake[0], { x: head.x + 1, y: head.y });
  assert.equal(g.snake.length, 3);
});

t('eating grows and scores', () => {
  const g = createGame(fixed(0));
  const h = g.snake[0];
  g.apple = { x: h.x + 1, y: h.y };
  assert.equal(step(g), 'ate');
  assert.equal(g.snake.length, 4);
  assert.equal(g.score, 10);
});

t('cannot reverse', () => {
  const g = createGame(fixed(0));
  turn(g, 'left');
  assert.equal(g.queue.length, 0);
});

t('queues quick turns', () => {
  const g = createGame(fixed(0));
  g.apple = { x: 0, y: 0 };
  turn(g, 'up');
  turn(g, 'left');
  step(g); step(g);
  assert.equal(g.dir, 'left');
});

t('hitting a wall ends the game', () => {
  const g = createGame(fixed(0));
  g.apple = { x: 0, y: 0 };
  let r;
  for (let i = 0; i < GRID; i++) r = step(g);
  assert.equal(r, 'over');
  assert.equal(g.over, true);
});

t('hitting itself ends the game', () => {
  const g = createGame(fixed(0));
  g.apple = { x: 0, y: 0 };
  g.snake = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }];
  g.dir = 'up'; // moving up; turn down-left into body
  turn(g, 'left');
  step(g); // to 4,5? that's body -> over
  assert.equal(g.over, true);
});

t('moving into the tail cell is allowed', () => {
  const g = createGame(fixed(0));
  g.apple = { x: 0, y: 0 };
  g.snake = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
  g.dir = 'left';
  turn(g, 'down');
  assert.equal(step(g), 'moved');
});

t('apple never appears on the snake', () => {
  for (let i = 0; i < 200; i++) {
    const g = createGame(Math.random);
    assert.ok(!g.snake.some((p) => p.x === g.apple.x && p.y === g.apple.y));
  }
});

t('gets faster every 5 apples, with a limit', () => {
  const g = createGame(fixed(0));
  const d0 = delayFor(g);
  g.apples = 5;
  assert.ok(delayFor(g) < d0);
  g.apples = 1000;
  assert.equal(delayFor(g), 70);
});

console.log(`\n${passed} tests passed`);
