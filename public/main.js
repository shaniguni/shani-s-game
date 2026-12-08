// Screens, input, drawing and the game loop.
import { createGame, step, turn, delayFor, GRID } from "./game.js";

const $ = (id) => document.getElementById(id);
if ("ontouchstart" in window || navigator.maxTouchPoints > 0) document.documentElement.classList.add("touch");

const NICK_RE = /^[\p{L}\p{N} _-]{2,16}$/u;

// ---------- storage (optional, may be unavailable) ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// ---------- Firebase (loaded lazily; the game still works offline) ----------
let fb = null;
let myId = null;
let serverBest = null; // best saved in Firestore, null = none yet
const fbReady = import("./firebase.js")
  .then(async (mod) => {
    fb = mod;
    myId = await fb.uid();
    const me = await fb.loadMe();
    serverBest = me ? me.best : null;
    if (me && !store.get("snake.nick")) $("nick").value = me.nickname;
    setBest(Math.max(best, serverBest || 0));
    $("conn").textContent = "Connected — scores go to the shared leaderboard.";
  })
  .catch((e) => {
    console.warn("Firebase unavailable:", e);
    fb = null;
    $("conn").textContent = "Offline mode — scores are not saved to the leaderboard.";
  });

// ---------- screens ----------
function show(name) {
  for (const s of document.querySelectorAll(".screen")) s.classList.remove("active");
  $(name).classList.add("active");
  if (name !== "game") stopLoop();
  if (name === "board-screen") renderLeaderboard();
}
document.addEventListener("click", (e) => {
  const go = e.target.closest("[data-go]");
  if (!go) return;
  show(go.dataset.go === "board" ? "board-screen" : go.dataset.go);
});

// ---------- nickname ----------
let nickname = store.get("snake.nick") || "";
$("nick").value = nickname;

$("nick-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = $("nick").value.trim().replace(/\s+/g, " ");
  if (!NICK_RE.test(v)) {
    $("nick").classList.add("bad");
    $("nick-msg").classList.add("err");
    $("nick-msg").textContent = "Please use 2–16 letters, numbers, spaces, _ or -.";
    $("nick").focus();
    return;
  }
  $("nick").classList.remove("bad");
  $("nick-msg").classList.remove("err");
  const changed = v !== nickname;
  nickname = v;
  store.set("snake.nick", v);
  // Keep the leaderboard name in step if the player renamed themselves.
  if (changed && fb && serverBest !== null) fb.saveBest(nickname, serverBest).catch(console.warn);
  startGame();
});

// ---------- best score ----------
let best = Number(store.get("snake.best")) || 0;
function setBest(v) {
  best = v;
  store.set("snake.best", String(v));
  $("best").textContent = v;
}
setBest(best);

// ---------- drawing ----------
const canvas = $("board");
const ctx = canvas.getContext("2d");
let cell = 20;

function resize() {
  const size = canvas.clientWidth;
  if (!size) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  cell = canvas.width / GRID;
  if (game) draw();
}
new ResizeObserver(resize).observe(canvas);

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw() {
  // grass
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#2a7038" : "#2f7a3e";
      ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
    }

  // apple
  if (game.apple) {
    const ax = (game.apple.x + 0.5) * cell, ay = (game.apple.y + 0.55) * cell;
    ctx.fillStyle = "rgba(0,0,0,.2)";
    ctx.beginPath(); ctx.ellipse(ax, ay + cell * 0.36, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e0432f";
    ctx.beginPath(); ctx.arc(ax, ay, cell * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.45)";
    ctx.beginPath(); ctx.arc(ax - cell * 0.12, ay - cell * 0.12, cell * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#5bbd3a";
    ctx.beginPath(); ctx.ellipse(ax + cell * 0.12, ay - cell * 0.38, cell * 0.14, cell * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
  }

  // snake (tail first so the head is on top)
  const n = game.snake.length;
  for (let i = n - 1; i >= 0; i--) {
    const p = game.snake[i];
    const pad = cell * (i === 0 ? 0.04 : 0.1);
    const t = i / Math.max(1, n - 1);
    ctx.fillStyle = `hsl(${92 - t * 20}, 68%, ${58 - t * 14}%)`;
    roundRect(p.x * cell + pad, p.y * cell + pad, cell - pad * 2, cell - pad * 2, cell * 0.32);
    ctx.fill();
  }

  // eyes
  const h = game.snake[0];
  const dx = { up: 0, down: 0, left: -1, right: 1 }[game.dir];
  const dy = { up: -1, down: 1, left: 0, right: 0 }[game.dir];
  const cx = (h.x + 0.5) * cell, cy = (h.y + 0.5) * cell;
  for (const s of [-1, 1]) {
    const ex = cx + dx * cell * 0.18 + dy * s * cell * 0.2;
    const ey = cy + dy * cell * 0.18 + dx * s * cell * 0.2;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(ex, ey, cell * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#14200f";
    ctx.beginPath(); ctx.arc(ex + dx * cell * 0.04, ey + dy * cell * 0.04, cell * 0.065, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- game loop ----------
let game = null;
let raf = 0;
let last = 0;
let acc = 0;
let paused = false;

function startGame() {
  game = createGame();
  paused = false;
  $("score").textContent = "0";
  $("overlay").hidden = true;
  $("pause-btn").textContent = "Pause";
  show("game");
  resize();
  draw();
  last = performance.now();
  acc = 0;
  raf = requestAnimationFrame(tick);
}

function stopLoop() {
  cancelAnimationFrame(raf);
  raf = 0;
}

function tick(now) {
  raf = requestAnimationFrame(tick);
  if (paused) { last = now; return; }
  acc += Math.min(now - last, 250);
  last = now;
  const d = delayFor(game);
  while (acc >= d) {
    acc -= d;
    const r = step(game);
    if (r === "ate") $("score").textContent = game.score;
    if (r === "over") { draw(); endGame(); return; }
  }
  draw();
}

function setPaused(p) {
  if (!game || game.over || !$("game").classList.contains("active")) return;
  paused = p;
  $("overlay").textContent = "Paused";
  $("overlay").hidden = !p;
  $("pause-btn").textContent = p ? "Resume" : "Pause";
}

async function endGame() {
  stopLoop();
  const score = game.score;
  $("final").textContent = score;
  const isBest = score > best;
  $("newbest").hidden = !isBest;
  if (isBest) setBest(score);
  $("save-msg").textContent = "";
  setTimeout(() => show("over"), 450);

  await fbReady;
  if (!fb) { $("save-msg").textContent = "Offline — score not saved to the leaderboard."; return; }
  if (serverBest !== null && score <= serverBest) {
    $("save-msg").textContent = `Your leaderboard best is ${serverBest}.`;
    return;
  }
  if (score === 0) return;
  $("save-msg").textContent = "Saving…";
  try {
    await fb.saveBest(nickname, score);
    serverBest = score;
    $("save-msg").textContent = "Saved to the leaderboard!";
  } catch (e) {
    console.warn(e);
    $("save-msg").textContent = "Couldn't save your score. Check your connection.";
  }
}

$("again-btn").addEventListener("click", startGame);
$("pause-btn").addEventListener("click", () => setPaused(!paused));
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });

// ---------- input ----------
const KEYS = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
};
document.addEventListener("keydown", (e) => {
  if (!$("game").classList.contains("active") || !game) return;
  if (KEYS[e.key]) {
    e.preventDefault();
    if (paused) setPaused(false);
    turn(game, KEYS[e.key]);
  } else if (e.key === " " || e.key === "p" || e.key === "P") {
    e.preventDefault();
    setPaused(!paused);
  }
});

for (const b of document.querySelectorAll(".pad-btn")) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!game) return;
    if (paused) setPaused(false);
    turn(game, b.dataset.dir);
  });
}

let sx = 0, sy = 0, swiping = false;
canvas.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; swiping = true; });
canvas.addEventListener("pointermove", (e) => {
  if (!swiping || !game) return;
  const dx = e.clientX - sx, dy = e.clientY - sy;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  turn(game, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  if (paused) setPaused(false);
  sx = e.clientX; sy = e.clientY; // allow chained swipes without lifting the finger
});
canvas.addEventListener("pointerup", () => { swiping = false; });
canvas.addEventListener("pointercancel", () => { swiping = false; });

// ---------- leaderboard ----------
async function renderLeaderboard() {
  const list = $("lb"), msg = $("lb-msg");
  list.replaceChildren();
  msg.textContent = "Loading…";
  await fbReady;
  if (!fb) { msg.textContent = "The leaderboard needs an internet connection."; return; }
  try {
    const rows = await fb.loadTop10();
    for (const r of rows) {
      const li = document.createElement("li");
      if (r.id === myId) li.className = "me";
      const n = document.createElement("span");
      n.className = "n";
      n.textContent = r.nickname;
      const s = document.createElement("span");
      s.className = "s";
      s.textContent = r.best;
      li.append(n, s);
      list.append(li);
    }
    msg.textContent = rows.length ? "" : "No scores yet — be the first!";
  } catch (e) {
    console.warn(e);
    msg.textContent = "Couldn't load the leaderboard.";
  }
}
