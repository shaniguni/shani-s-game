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

// Crayon grain, made once and laid over the whole board.
const grainCanvas = document.createElement("canvas");
grainCanvas.width = grainCanvas.height = 128;
{
  const g = grainCanvas.getContext("2d");
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random();
    const light = v > 0.5;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = light ? 255 : 90;
    img.data[i + 3] = Math.random() < 0.35 ? (light ? 46 : 22) : 0;
  }
  g.putImageData(img, 0, 0);
}
let grain = null;

const DIR_V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function face(cx, cy, r, dx, dy, smile = true) {
  // eyes looking in the direction (dx, dy); px/py is the sideways axis
  const px = -dy, py = dx;
  const fx = cx + dx * r * 0.25, fy = cy + dy * r * 0.25;
  ctx.fillStyle = "#f7a1c4";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + px * s * r * 0.58 - dx * r * 0.18, fy + py * s * r * 0.58 - dy * r * 0.18, r * 0.2, r * 0.14, Math.atan2(py, px), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#3a2a20";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(fx + px * s * r * 0.34 + dx * r * 0.08, fy + py * s * r * 0.34 + dy * r * 0.08, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  if (smile) {
    ctx.strokeStyle = "#3a2a20";
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.lineCap = "round";
    const mx = fx + dx * r * 0.32, my = fy + dy * r * 0.32;
    const a = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.arc(mx - dx * r * 0.12, my - dy * r * 0.12, r * 0.16, a - 1.0, a + 1.0);
    ctx.stroke();
  }
}

function drawOrange(gx, gy, now) {
  const bob = Math.sin(now / 260) * cell * 0.04;
  const x = (gx + 0.5) * cell, y = (gy + 0.55) * cell + bob, r = cell * 0.44;
  ctx.fillStyle = "rgba(160,110,40,.18)";
  ctx.beginPath(); ctx.ellipse(x, (gy + 0.95) * cell, r * 0.8, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ff8a2b";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffa95a";
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, Math.PI * 2); ctx.fill();
  // leaf star
  ctx.fillStyle = "#4fae5a";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.12 : r * 0.34;
    ctx.lineTo(x + Math.cos(a) * rr, y - r * 0.92 + Math.sin(a) * rr * 0.7);
  }
  ctx.closePath(); ctx.fill();
  face(x, y + r * 0.08, r * 0.9, 0, 1);
}

function draw(now = performance.now()) {
  // paper board
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#fff4d8" : "#fffaec";
      ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
    }

  if (game.apple) drawOrange(game.apple.x, game.apple.y, now);

  // snake body: one soft tube through the segment centres
  const pts = game.snake.map((p) => [(p.x + 0.5) * cell, (p.y + 0.5) * cell]);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const tube = (w, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.01, pts[0][1]);
    ctx.stroke();
  };
  ctx.save();
  ctx.translate(cell * 0.04, cell * 0.1);
  tube(cell * 0.86, "rgba(200,140,30,.22)"); // shadow
  ctx.restore();
  tube(cell * 0.86, "#ffcb2f");
  tube(cell * 0.34, "#ffe27a"); // light belly stripe

  // soft pink stripes every few segments
  ctx.fillStyle = "#f7a1c4";
  for (let i = 2; i < pts.length - 1; i += 3) {
    const [x, y] = pts[i];
    const prev = game.snake[i - 1], cur = game.snake[i];
    const horiz = prev.y === cur.y;
    ctx.beginPath();
    ctx.ellipse(x, y, horiz ? cell * 0.14 : cell * 0.43, horiz ? cell * 0.43 : cell * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // head
  const [hx, hy] = pts[0];
  const [dx, dy] = DIR_V[game.dir];
  ctx.fillStyle = "#ffcb2f";
  ctx.beginPath(); ctx.arc(hx, hy, cell * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe27a";
  ctx.beginPath(); ctx.arc(hx - dx * cell * 0.25 - dy * cell * 0.2, hy - dy * cell * 0.25 + dx * cell * 0.2 - cell * 0.1, cell * 0.12, 0, Math.PI * 2); ctx.fill();
  face(hx, hy, cell * 0.58, dx, dy, !game.over);
  if (game.over) {
    // little "oops" mouth
    ctx.fillStyle = "#3a2a20";
    ctx.beginPath(); ctx.arc(hx + dx * cell * 0.22, hy + dy * cell * 0.22, cell * 0.07, 0, Math.PI * 2); ctx.fill();
  }

  // crayon grain over everything
  if (!grain) grain = ctx.createPattern(grainCanvas, "repeat");
  ctx.fillStyle = grain;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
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
