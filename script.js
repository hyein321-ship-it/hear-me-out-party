// =====================================================================
//  HEAR ME OUT CAKE — script.js
//  Paper-collage cake topper party (solo + PeerJS / WebRTC P2P multiplayer)
// =====================================================================
import { PEER_SERVER, ICE_SERVERS } from "./p2p-config.js";
import qrcode from "./assets/vendor/qrcode.js";

// ---------------------------------------------------------------------
// constants & geometry (stage logical units)
// ---------------------------------------------------------------------
const PEER_PREFIX = "hmoc-v2-";      // PeerJS id of a room host = prefix + 6-letter code
const MAX_PLAYERS = 6;
const STAGE_W = 1100, STAGE_H = 1500;
const CAKE_NAT = { w: 1114, h: 1412 };
const CAKE_W = 820, CAKE_K = CAKE_W / CAKE_NAT.w, CAKE_H = CAKE_NAT.h * CAKE_K;
const CAKE_X = (STAGE_W - CAKE_W) / 2, CAKE_Y = STAGE_H - CAKE_H - 30;
// insertion area = the chocolate top surface of the cake (measured from the PNG)
const SURF = { cx: CAKE_X + 547 * CAKE_K, cy: CAKE_Y + 490 * CAKE_K, rx: 255, ry: 68 };
const STAND = { cx: CAKE_X + 554.5 * CAKE_K, cy: CAKE_Y + 1372 * CAKE_K, rx: 440, ry: 46 };
const STAND_BOX = { x: STAND.cx - 480, y: STAND.cy - 72, w: 960, h: 144 };
const TOPPER_BASE = 230;     // long side of a topper photo at scale 1
const STICK_MIN = 40, STICK_MAX = 460;
const ROOM_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const TAG_COLORS = ["#F4A6B8", "#A8DCC8", "#CDBBE8", "#FBE7A1", "#F9C6A0", "#B8D8F0", "#D7E8A6", "#E8B4D8", "#D9C2A7", "#9FD8D8", "#F7C59F", "#D0C4F0"];
const REACTIONS = [
  { id: "get", label: "I GET IT!", color: "#36A07F", r: -3 },
  { id: "hmo", label: "HEAR ME OUT...", color: "#8A6FC0", r: 2 },
  { id: "what", label: "WHAT?!", color: "#E05F82", r: -2 },
  { id: "valid", label: "VALID.", color: "#8C5641", r: 3 },
  { id: "noway", label: "NO WAY!", color: "#D2484F", r: -4 },
];
const CAKES = [
  { id: "choco", label: "CHOCO", tint: null, sw: "#6B3A2A" },
  { id: "berry", label: "BERRY", tint: [236, 128, 152], sw: "#EC8098" },
  { id: "ube", label: "UBE", tint: [150, 118, 196], sw: "#9676C4" },
  { id: "matcha", label: "MATCHA", tint: [118, 166, 110], sw: "#76A66E" },
  { id: "butter", label: "BUTTER", tint: [232, 186, 92], sw: "#E8BA5C" },
  { id: "midnight", label: "MIDNIGHT", tint: [70, 44, 52], sw: "#462C34" },
];
const STANDS = [
  { id: "doily", label: "DOILY" },
  { id: "plate", label: "PINK" },
  { id: "mintplate", label: "MINT" },
  { id: "none", label: "NONE" },
];
const BGS = [
  { id: "gingham", label: "GINGHAM", base: "#F6CFD9", size: 64, draw: (g, s) => gingham(g, s, "232,118,143") },
  { id: "chocodot", label: "CHOCO DOT", base: "#7A4634", size: 46, draw: (g, s) => dots(g, s, "#F9C6B4", 0.085) },
  { id: "mint", label: "MINT", base: "#D4EFE3", size: 56, draw: (g, s) => stripes(g, s, "rgba(79,191,159,.42)") },
  { id: "lav", label: "LAVENDER", base: "#E6DCF4", size: 64, draw: (g, s) => gingham(g, s, "155,132,201") },
  { id: "butter", label: "BUTTER", base: "#FBE7A1", size: 42, draw: (g, s) => dots(g, s, "#FFFFFF", 0.12) },
  { id: "rose", label: "ROSE", base: "#F8E3EA", size: 96, draw: (g, s) => roses(g, s) },
  { id: "kraft", label: "KRAFT", base: "#D8B88E", size: 64, draw: (g, s) => specks(g, s) },
];
const DEFAULT_LOOK = { cake: "choco", stand: "doily", bg: "gingham" };

// ---------------------------------------------------------------------
// small utils
// ---------------------------------------------------------------------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const localId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-5);
function throttle(fn, ms) {
  let last = 0, timer = null, lastArgs = null;
  const run = () => { timer = null; last = performance.now(); fn(...lastArgs); };
  const t = (...args) => {
    lastArgs = args;
    const now = performance.now();
    if (now - last >= ms) { last = now; fn(...args); }
    else if (!timer) timer = setTimeout(run, ms - (now - last));
  };
  t.flush = () => { if (timer) { clearTimeout(timer); run(); } };
  t.cancel = () => { if (timer) clearTimeout(timer); timer = null; };
  return t;
}
function makeCanvas(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function loadImg(src, cors = false) {
  return new Promise((res, rej) => {
    const i = new Image();
    if (cors) i.crossOrigin = "anonymous";
    i.decoding = "async";
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("image load failed"));
    i.src = src;
  });
}
function fmtDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return { stamp: `'${String(d.getFullYear()).slice(2)} ${p(d.getMonth() + 1)} ${p(d.getDate())}`, long: `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}` };
}
function toast(msg, { color, ms = 2800 } = {}) {
  const el = document.createElement("div");
  el.className = "toast";
  if (color) el.style.setProperty("--tc", color);
  el.textContent = msg;
  $("#toast-zone").append(el);
  setTimeout(() => { el.classList.add("bye"); setTimeout(() => el.remove(), 330); }, ms);
}
function veil(on, text = "잠깐만…") { $("#loading-text").textContent = text; $("#loading-veil").classList.toggle("hidden", !on); }
function canvasToBlob(c, type = "image/png", q) { return new Promise((res) => c.toBlob(res, type, q)); }
function tagColor(i) { return TAG_COLORS[((i % TAG_COLORS.length) + TAG_COLORS.length) % TAG_COLORS.length]; }
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    ta.remove(); return ok;
  }
}

// browser storage can be missing or throw (private mode, sandboxed frames)
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  remove(k) { try { localStorage.removeItem(k); } catch {} },
};

// ---------------------------------------------------------------------
// SOUND — little paper-craft noises synthesized with WebAudio (no files)
// ---------------------------------------------------------------------
const Sound = {
  ctx: null, noise: null, master: null,
  on: LS.get("hmoc:sound") !== "off",
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b;
    this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
    return true;
  },
  play(name) {
    if (!this.on) return;
    try { if (!this.init()) return; this[name]?.(this.ctx.currentTime + 0.01); } catch (e) { /* audio is optional */ }
  },
  _noise(t, dur, { type = "bandpass", f = 1500, f2, q = 1, gain = 0.4, attack = 0.005 } = {}) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise;
    const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur); flt.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.05);
  },
  _tone(t, dur, { f = 440, f2, type = "sine", gain = 0.3, attack = 0.004 } = {}) {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  flip(t) { this._noise(t, 0.24, { f: 900, f2: 3400, q: 0.8, gain: 0.32, attack: 0.04 }); this._noise(t + 0.13, 0.2, { f: 2600, f2: 1100, q: 0.7, gain: 0.2, attack: 0.02 }); },
  snip(t) { for (const dt of [0, 0.12]) { this._noise(t + dt, 0.05, { type: "highpass", f: 3600, gain: 0.45, attack: 0.002 }); this._tone(t + dt, 0.04, { f: 3000, f2: 2100, type: "triangle", gain: 0.05 }); } },
  stick(t) { this._tone(t, 0.17, { f: 200, f2: 70, gain: 0.5, attack: 0.003 }); this._noise(t, 0.07, { type: "lowpass", f: 1300, gain: 0.3, attack: 0.002 }); },
  sticker(t) { this._noise(t, 0.13, { f: 500, f2: 4200, q: 1.2, gain: 0.28, attack: 0.01 }); this._tone(t + 0.11, 0.06, { f: 240, f2: 150, gain: 0.25 }); },
  pop(t) { this._tone(t, 0.08, { f: 520, f2: 1300, type: "triangle", gain: 0.18 }); this._noise(t, 0.06, { type: "highpass", f: 1800, gain: 0.22 }); },
  confetti(t) { for (let i = 0; i < 7; i++) this.pop(t + i * 0.06 + Math.random() * 0.04); this._noise(t, 0.7, { f: 3000, f2: 6000, q: 0.5, gain: 0.08, attack: 0.05 }); },
  click(t) { this._noise(t, 0.035, { type: "highpass", f: 2500, gain: 0.22, attack: 0.001 }); this._tone(t, 0.03, { f: 170, gain: 0.14 }); },
  tada(t) { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(t + i * 0.09, 0.38, { f, type: "triangle", gain: 0.11 })); },
  rustle(t) { this._noise(t, 0.55, { f: 1800, f2: 900, q: 0.6, gain: 0.16, attack: 0.08 }); },
};

// ---------------------------------------------------------------------
// paper scissor-cut outlines & magazine ransom letters
// ---------------------------------------------------------------------
function cutPolygon(type = "soft", seed = Math.random()) {
  const rnd = mulberry32(Math.floor(seed * 1e9));
  const amp = { soft: 3.2, ticket: 4, btn: 2.4, tag: 2.6 }[type] ?? 3;
  const n = { soft: 12, ticket: 9, btn: 6, tag: 6 }[type] ?? 8;
  const j = () => (rnd() * amp).toFixed(1);
  const pts = [];
  const edge = (fn) => { for (let i = 0; i < n; i++) { const p = i === 0 ? 0 : i / n * 100 + (rnd() - 0.5) * (40 / n); pts.push(fn(+p.toFixed(2))); } };
  edge((p) => `${p}% ${j()}px`);
  edge((p) => `calc(100% - ${j()}px) ${p}%`);
  edge((p) => `${(100 - p).toFixed(2)}% calc(100% - ${j()}px)`);
  edge((p) => `${j()}px ${(100 - p).toFixed(2)}%`);
  return `polygon(${pts.join(",")})`;
}
function applyCuts(root = document) {
  $$("[data-cut]", root).forEach((el) => { if (!el.style.getPropertyValue("--cut")) el.style.setProperty("--cut", cutPolygon(el.dataset.cut)); });
}

const RANSOM_STYLES = [
  { f: "mag", bg: "#FFFDF6", c: "#3B2219" },
  { f: "block", bg: "#E8768F", c: "#FFFFFF" },
  { f: "mag", bg: "#6B3A2A", c: "#FBE7A1" },
  { f: "type", bg: "#FFFFFF", c: "#3B2219" },
  { f: "chunky", bg: "#A8DCC8", c: "#3B2219" },
  { f: "magi", bg: "#FBE7A1", c: "#D2484F" },
  { f: "block", bg: "#CDBBE8", c: "#3B2219" },
  { f: "script", bg: "#FFFFFF", c: "#E8768F" },
  { f: "mag", bg: "#F4A6B8", c: "#6B3A2A" },
  { f: "type", bg: "#3B2219", c: "#FFFFFF" },
  { f: "chunky", bg: "#F9D3B4", c: "#6B3A2A" },
];
const RANSOM_FONT = {
  mag: { fam: '"Abril Fatface", "Bagel Fat One", Georgia, serif', w: 400, it: false },
  magi: { fam: '"Abril Fatface", "Bagel Fat One", Georgia, serif', w: 400, it: true },
  block: { fam: '"Rubik Mono One", "Bagel Fat One", sans-serif', w: 400, it: false, k: 0.82 },
  type: { fam: '"Courier Prime", "Courier New", monospace', w: 700, it: false, k: 1.05 },
  chunky: { fam: '"Bagel Fat One", "Rubik Mono One", sans-serif', w: 400, it: false },
  script: { fam: 'Caveat, "Gaegu", cursive', w: 700, it: false, k: 1.18 },
};
function ransomLayout(text) {
  const rnd = mulberry32(hashStr(text) + 7);
  let last = -1;
  return text.split("|").map((line) => [...line].map((ch) => {
    if (ch === " ") return { ch };
    let si; do { si = Math.floor(rnd() * RANSOM_STYLES.length); } while (si === last);
    last = si;
    const jag = Array.from({ length: 8 }, () => (rnd() * 7).toFixed(1));
    return { ch, st: RANSOM_STYLES[si], rot: (rnd() - 0.5) * 14, scale: 0.9 + rnd() * 0.24, dy: (rnd() - 0.5) * 6, jag };
  }));
}
function buildRansom(el) {
  const text = el.dataset.text || el.textContent;
  const letter = (L) => {
    const F = RANSOM_FONT[L.st.f], k = F.k || 1, J = L.jag;
    const clip = `polygon(${J[0]}% ${J[1]}%, 50% 0, ${100 - J[2]}% ${J[3]}%, 100% 50%, ${100 - J[4]}% ${100 - J[5]}%, 50% 100%, ${J[6]}% ${100 - J[7]}%, 0 50%)`;
    return `<span class="rl" style="font-family:${F.fam.replace(/"/g, "'")};font-weight:${F.w};${F.it ? "font-style:italic;" : ""}background:${L.st.bg};color:${L.st.c};font-size:${(L.scale * k).toFixed(2)}em;transform:translateY(${L.dy.toFixed(1)}px) rotate(${L.rot.toFixed(1)}deg);clip-path:${clip}">${esc(L.ch)}</span>`;
  };
  el.innerHTML = ransomLayout(text).map((line) => {
    const words = []; let cur = [];
    for (const L of line) { if (!L.st) { if (cur.length) words.push(cur); cur = []; } else cur.push(L); }
    if (cur.length) words.push(cur);
    return `<span class="rline">${words.map((w) => `<span class="rw">${w.map(letter).join("")}</span>`).join("")}</span>`;
  }).join("");
}

// ---------------------------------------------------------------------
// textures, background tiles, stands, recolored cakes, sticker paths
// ---------------------------------------------------------------------
const TEX = { paper: null, cake: null, paperPattern: null };
async function loadTextures() {
  const [paper, cake] = await Promise.all([loadImg("assets/paper-texture.png"), loadImg("assets/cake.png")]);
  TEX.paper = paper; TEX.cake = cake;
}
function paperPattern(g) { return g.createPattern(TEX.paper, "repeat"); }
function multiplyPaper(g, x, y, w, h, alpha = 1) {
  if (!TEX.paper) return;
  g.save(); g.globalCompositeOperation = "multiply"; g.globalAlpha = alpha;
  g.fillStyle = paperPattern(g); g.fillRect(x, y, w, h); g.restore();
}
function gingham(g, s, rgb) {
  g.fillStyle = `rgba(${rgb},.24)`; g.fillRect(0, 0, s, s / 2); g.fillRect(0, 0, s / 2, s);
}
function dots(g, s, color, r) {
  g.fillStyle = color;
  for (const [x, y] of [[s / 4, s / 4], [s * 3 / 4, s * 3 / 4]]) { g.beginPath(); g.arc(x, y, s * r, 0, Math.PI * 2); g.fill(); }
}
function stripes(g, s, color) { g.fillStyle = color; g.fillRect(0, 0, s / 4, s); g.fillRect(s / 2, 0, s / 4, s); }
function roses(g, s) {
  const rose = (x, y, r) => {
    g.fillStyle = "#9FD0B5";
    g.beginPath(); g.ellipse(x - r * 1.1, y + r * 0.7, r * 0.7, r * 0.32, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + r * 1.1, y + r * 0.7, r * 0.7, r * 0.32, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#F09AB0"; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#D96D8C"; g.lineWidth = r * 0.16; g.lineCap = "round";
    g.beginPath(); for (let a = 0; a < Math.PI * 5; a += 0.2) { const rr = r * 0.82 * (1 - a / (Math.PI * 5.4)); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
  };
  rose(s * 0.25, s * 0.25, s * 0.09); rose(s * 0.75, s * 0.75, s * 0.09);
  g.fillStyle = "#FFF6E0";
  for (const [x, y] of [[s * 0.75, s * 0.25], [s * 0.25, s * 0.75]]) { g.beginPath(); g.arc(x, y, s * 0.035, 0, Math.PI * 2); g.fill(); }
}
function specks(g, s) {
  const r = mulberry32(42);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(90,55,30,${0.12 + r() * 0.2})`; g.fillRect(r() * s, r() * s, 1 + r() * 1.6, 1 + r() * 1.2); }
}
const tileCache = new Map();
function bgTile(id) {
  if (tileCache.has(id)) return tileCache.get(id);
  const B = BGS.find((b) => b.id === id) || BGS[0];
  const c = makeCanvas(B.size * 2, B.size * 2), g = c.getContext("2d");
  g.scale(2, 2); g.fillStyle = B.base; g.fillRect(0, 0, B.size, B.size); B.draw(g, B.size);
  const v = { canvas: c, url: c.toDataURL("image/png"), size: B.size, base: B.base };
  tileCache.set(id, v);
  return v;
}
function fillBackground(g, id, x, y, w, h, scale = 1) {
  const T = bgTile(id);
  g.save();
  g.fillStyle = T.base; g.fillRect(x, y, w, h);
  const p = g.createPattern(T.canvas, "repeat");
  p.setTransform(new DOMMatrix().translate(x, y).scale(0.5 * scale));
  g.fillStyle = p; g.fillRect(x, y, w, h);
  g.restore();
  multiplyPaper(g, x, y, w, h);
}

function scallopPath(g, cx, cy, rx, ry, n, depth) {
  g.beginPath();
  const steps = n * 14;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const s = 1 + depth * Math.abs(Math.sin((t * n) / 2));
    const x = cx + Math.cos(t) * rx * s, y = cy + Math.sin(t) * ry * s;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
}
const standCache = new Map();
function standCanvas(id) {
  if (id === "none") return null;
  if (standCache.has(id)) return standCache.get(id);
  const k = 2, B = STAND_BOX;
  const c = makeCanvas(B.w * k, B.h * k), g = c.getContext("2d");
  g.scale(k, k);
  const cx = B.w / 2, cy = B.h / 2 - 4, rx = STAND.rx, ry = STAND.ry;
  // soft shadow
  g.save(); g.fillStyle = "rgba(60,30,20,.22)"; g.filter = "blur(6px)";
  g.beginPath(); g.ellipse(cx + 6, cy + 12, rx * 1.02, ry * 1.05, 0, 0, Math.PI * 2); g.fill(); g.restore();
  const shape = (fill, n, d, sx = 1, sy = 1) => { scallopPath(g, cx, cy, rx * sx, ry * sy, n, d); g.fillStyle = fill; g.fill(); };
  if (id === "doily") {
    shape("#FFFDF8", 64, 0.045);
    g.save(); g.globalCompositeOperation = "destination-out";
    for (let ring = 0; ring < 2; ring++) {
      const m = ring ? 0.83 : 0.93, cnt = ring ? 40 : 52;
      for (let i = 0; i < cnt; i++) { const t = (i / cnt) * Math.PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(t) * rx * m, cy + Math.sin(t) * ry * m, ring ? 4 : 5, ring ? 2 : 2.6, 0, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
    g.strokeStyle = "rgba(210,180,160,.7)"; g.setLineDash([5, 5]); g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(cx, cy, rx * 0.74, ry * 0.74, 0, 0, Math.PI * 2); g.stroke();
  } else if (id === "plate") {
    shape("#F4A6B8", 30, 0.07);
    shape("#FBD9E1", 30, 0.0, 0.86, 0.82);
    g.strokeStyle = "#E8768F"; g.setLineDash([7, 6]); g.lineWidth = 2;
    g.beginPath(); g.ellipse(cx, cy, rx * 0.93, ry * 0.9, 0, 0, Math.PI * 2); g.stroke();
  } else if (id === "mintplate") {
    shape("#A8DCC8", 26, 0.075);
    g.fillStyle = "rgba(255,255,255,.8)";
    for (let i = 0; i < 46; i++) { const t = (i / 46) * Math.PI * 2; g.beginPath(); g.arc(cx + Math.cos(t) * rx * 0.94, cy + Math.sin(t) * ry * 0.9, 3, 0, Math.PI * 2); g.fill(); }
  }
  // paper fiber
  g.save(); g.globalCompositeOperation = "source-atop"; g.globalAlpha = 0.55; g.fillStyle = paperPattern(g); g.fillRect(0, 0, B.w, B.h); g.restore();
  const v = { canvas: c, url: c.toDataURL("image/png") };
  standCache.set(id, v);
  return v;
}

const cakeCache = new Map();
function cakeCanvas(id) {
  const C = CAKES.find((c) => c.id === id) || CAKES[0];
  if (!C.tint) return TEX.cake;
  if (cakeCache.has(id)) return cakeCache.get(id).canvas;
  try {
    const c = makeCanvas(CAKE_NAT.w, CAKE_NAT.h), g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(TEX.cake, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    const [tr, tg, tb] = C.tint, L0 = 97;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      if (r > gg && r < 200 && gg < 140 && r - b > 40 && gg > b - 6 && (r - b) / r > 0.28) {
        const L = 0.3 * r + 0.59 * gg + 0.11 * b, k = L / L0;
        d[i] = Math.min(255, tr * k); d[i + 1] = Math.min(255, tg * k); d[i + 2] = Math.min(255, tb * k);
      }
    }
    g.putImageData(im, 0, 0);
    cakeCache.set(id, { canvas: c, url: null });
    return c;
  } catch (e) {
    console.warn("cake recolor unavailable (open the site through a web server, not file://)", e);
    return null;
  }
}
async function cakeURL(id) {
  const C = CAKES.find((c) => c.id === id) || CAKES[0];
  if (!C.tint) return "assets/cake.png";
  const cv = cakeCanvas(id);
  if (!cv) return null;
  const entry = cakeCache.get(id);
  if (!entry.url) { const b = await canvasToBlob(cv); entry.url = URL.createObjectURL(b); }
  return entry.url;
}

const STICKER_PATHS = {
  star: "M50 6c3 0 5 2 6.4 5l9.8 20.4 22.3 3.2c6.6 1 8.5 6.6 3.8 11.2L76 61.6l3.8 22.2c1.2 6.6-3.6 10-9.5 6.9L50 80.2 29.8 90.8c-5.9 3.1-10.7-.3-9.5-6.9L24 61.6 7.7 45.8C3 41.2 4.9 35.6 11.5 34.6l22.3-3.2L43.6 11C45 8 47 6 50 6z",
  heart: "M50 88C30 74 6 56 6 33 6 18 17 8 30 8c9 0 16 5 20 12 4-7 11-12 20-12 13 0 24 10 24 25 0 23-24 41-44 55z",
  gem: "M26 12h48l20 24-44 54L6 36z",
  sparkle: "M50 2c4 26 12 40 48 48-36 8-44 22-48 48-4-26-12-40-48-48C38 42 46 28 50 2z",
};
const STICKER_COLORS = ["#F2CC5B", "#E8768F", "#7FCFB4", "#9B84C9", "#F4A6B8", "#F9C6A0"];
function drawSticker(g, type, x, y, size, color, rot = 0) {
  const p = new Path2D(STICKER_PATHS[type] || STICKER_PATHS.star);
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(size / 100, size / 100); g.translate(-50, -50);
  g.lineJoin = "round";
  g.shadowColor = "rgba(59,34,25,.25)"; g.shadowOffsetX = 3; g.shadowOffsetY = 4;
  g.strokeStyle = "#fff"; g.lineWidth = 16; g.stroke(p);
  g.shadowColor = "transparent"; g.fillStyle = color; g.fill(p);
  if (type === "gem") { g.fillStyle = "rgba(255,255,255,.45)"; g.fill(new Path2D("M26 12l10 24h28l10-24-10 24H36zM6 36h88L50 90 36 36")); }
  g.restore();
}
function stickerSVG(type, color) {
  const id = { star: "i-star", heart: "i-heart", gem: "i-gem", sparkle: "i-sparkle", flower: "i-flower" }[type] || "i-star";
  return `<svg viewBox="0 0 100 100" style="--c:${color}"><use href="#${id}"/></svg>`;
}

// ---------------------------------------------------------------------
// IMAGE PROCESSING — load, background removal, paper cut-out border
// ---------------------------------------------------------------------
async function blobToCanvas(blob, maxSide = 1400) {
  let img;
  try { img = await createImageBitmap(blob); }
  catch {
    const url = URL.createObjectURL(blob);
    try { img = await loadImg(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 3000); }
  }
  return imageToCanvas(img, maxSide);
}
function imageToCanvas(img, maxSide = 1400) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = makeCanvas(w * k, h * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function alphaInfo(c) {
  const w = c.width, h = c.height;
  const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let clear = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = d[(y * w + x) * 4 + 3];
    if (a < 250) clear++;
    if (a > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const hasAlpha = clear / (w * h) > 0.02;
  return { hasAlpha, bbox: x1 >= 0 ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null };
}
function cropCanvas(c, b) { const o = makeCanvas(b.w, b.h); o.getContext("2d").drawImage(c, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h); return o; }

function borderStats(c) {
  const w = c.width, h = c.height, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const px = [];
  const add = (x, y) => { const i = (y * w + x) * 4; px.push([d[i], d[i + 1], d[i + 2]]); };
  for (let x = 0; x < w; x += 3) { add(x, 0); add(x, h - 1); }
  for (let y = 0; y < h; y += 3) { add(0, y); add(w - 1, y); }
  const med = [0, 1, 2].map((k) => { const v = px.map((p) => p[k]).sort((a, b) => a - b); return v[v.length >> 1]; });
  const spread = px.reduce((s, p) => s + Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]), 0) / px.length;
  return { med, spread };
}
// flood-fill removal for flat / single-colour backgrounds (no download needed)
function removeBgSimple(src) {
  const w = src.width, h = src.height;
  const c = makeCanvas(w, h), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, w, h), d = im.data;
  const { med } = borderStats(src);
  const T = 62;
  const distRef = (i) => Math.abs(d[i] - med[0]) + Math.abs(d[i + 1] - med[1]) + Math.abs(d[i + 2] - med[2]);
  const distPx = (i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
  let sp = 0, removed = 0;
  const seed = (p) => { if (!seen[p] && distRef(p * 4) < T) { seen[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (sp) {
    const p = stack[--sp]; removed++;
    const x = p % w, y = (p / w) | 0;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of nb) {
      if (q < 0 || seen[q]) continue;
      const dr = distRef(q * 4);
      if (dr < T || (dr < T * 1.35 && distPx(q * 4, p * 4) < 14)) { seen[q] = 1; stack[sp++] = q; }
    }
  }
  for (let p = 0; p < w * h; p++) {
    if (seen[p]) { d[p * 4 + 3] = 0; continue; }
    const x = p % w, y = (p / w) | 0;
    const edge = (x > 0 && seen[p - 1]) || (x < w - 1 && seen[p + 1]) || (y > 0 && seen[p - w]) || (y < h - 1 && seen[p + w]);
    if (edge) d[p * 4 + 3] = 120;
  }
  g.putImageData(im, 0, 0);
  return { canvas: c, ratio: removed / (w * h) };
}

let imglyPromise = null;
function loadImgly() {
  if (!imglyPromise) {
    imglyPromise = (async () => {
      const urls = ["https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm", "https://esm.sh/@imgly/background-removal@1.7.0"];
      let lastErr;
      for (const u of urls) { try { return await import(u); } catch (e) { lastErr = e; } }
      imglyPromise = null;
      throw lastErr || new Error("background removal library unavailable");
    })();
  }
  return imglyPromise;
}
async function removeBgAI(src, onProgress) {
  const mod = await loadImgly();
  const fn = mod.removeBackground || mod.default?.removeBackground || mod.default;
  if (typeof fn !== "function") throw new Error("removeBackground not found");
  const blob = await canvasToBlob(src, "image/png");
  const out = await fn(blob, {
    model: "isnet_quint8",
    output: { format: "image/png" },
    progress: (key, cur, total) => onProgress?.(key, cur, total),
  });
  return blobToCanvas(out, 1400);
}

function jaggedRectPath(g, x, y, w, h, rnd) {
  const pts = [], step = 24;
  const side = (x0, y0, x1, y1, nx, ny) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = i / n + (i ? (rnd() - 0.5) * 0.25 / n : 0.012);
      const j = (rnd() - 0.5) * 3.4;
      pts.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]);
    }
  };
  side(x, y, x + w, y, 0, 1); side(x + w, y, x + w, y + h, 1, 0);
  side(x + w, y + h, x, y + h, 0, 1); side(x, y + h, x, y, 1, 0);
  g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
}
function crispFill(g, W, H, rgb) {
  const im = g.getImageData(0, 0, W, H), d = im.data, n = W * H;
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const al = d[i * 4 + 3]; a[i] = al >= 120 ? 255 : al >= 70 ? (al - 70) * 5 : 0; }
  const out = new Uint8Array(n), stack = new Int32Array(n); let sp = 0;
  const seed = (p) => { if (!out[p] && a[p] < 128) { out[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (sp) {
    const p = stack[--sp], x = p % W, y = (p / W) | 0;
    if (x > 0) seed(p - 1); if (x < W - 1) seed(p + 1); if (y > 0) seed(p - W); if (y < H - 1) seed(p + W);
  }
  for (let i = 0; i < n; i++) {
    const al = out[i] ? a[i] : 255;
    d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = al;
  }
  g.putImageData(im, 0, 0);
}
// Turn any picture into a hand-cut paper topper: ivory paper border that
// follows the outline (transparent PNG) or a scissor-cut rectangle (photo).
function makeCutout(src, seed = Math.random()) {
  const info = alphaInfo(src);
  const base = info.hasAlpha && info.bbox ? cropCanvas(src, info.bbox) : src;
  const MAX = 520;
  const k = Math.min(2, MAX / Math.max(base.width, base.height));
  const w = Math.max(8, Math.round(base.width * k)), h = Math.max(8, Math.round(base.height * k));
  const R = Math.round(clamp(Math.max(w, h) * 0.028, 9, 15)), P = R + 8;
  const W = w + 2 * P, H = h + 2 * P;
  const out = makeCanvas(W, H), g = out.getContext("2d", { willReadFrequently: true });
  const rnd = mulberry32(Math.floor(seed * 1e9));
  const IVORY = "#FFF8E8";
  if (info.hasAlpha) {
    const sil = makeCanvas(w, h), sg = sil.getContext("2d");
    sg.drawImage(base, 0, 0, w, h); sg.globalCompositeOperation = "source-in"; sg.fillStyle = IVORY; sg.fillRect(0, 0, w, h);
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    for (const m of [1, 0.66, 0.33]) {
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const rr = R * m * (1 + 0.17 * Math.sin(3 * a + ph[0]) + 0.1 * Math.sin(5 * a + ph[1]) + 0.06 * Math.sin(11 * a + ph[2]));
        g.drawImage(sil, P + Math.cos(a) * rr, P + Math.sin(a) * rr);
      }
    }
    g.drawImage(sil, P, P);
    crispFill(g, W, H, [255, 248, 232]);
  } else {
    jaggedRectPath(g, P - R, P - R, w + 2 * R, h + 2 * R, rnd);
    g.fillStyle = IVORY; g.fill();
  }
  // paper fibres only inside the paper shape
  const shape = makeCanvas(W, H); shape.getContext("2d").drawImage(out, 0, 0);
  multiplyPaper(g, 0, 0, W, H);
  g.globalCompositeOperation = "destination-in"; g.drawImage(shape, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.drawImage(base, P, P, w, h);
  return out;
}
// compress for P2P transfer (webp → png fallback); sent in small chunks over the data channel
function exportCutout(c) {
  let cur = c;
  for (let i = 0; i < 6; i++) {
    let url = cur.toDataURL("image/webp", 0.86);
    if (!url.startsWith("data:image/webp")) url = cur.toDataURL("image/png");
    if (url.length < 640_000) return { url, ar: cur.width / cur.height };
    const n = makeCanvas(cur.width * 0.8, cur.height * 0.8);
    n.getContext("2d").drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  return { url: cur.toDataURL("image/webp", 0.7), ar: cur.width / cur.height };
}

// ---------------------------------------------------------------------
// topper geometry
// ---------------------------------------------------------------------
function topperSize(t) {
  const L = TOPPER_BASE * (t.scale || 1), ar = t.ar || 1;
  return ar >= 1 ? { w: L, h: L / ar } : { w: L * ar, h: L };
}
function clampToSurface(x, y) {
  const dx = (x - SURF.cx) / SURF.rx, dy = (y - SURF.cy) / SURF.ry, d = Math.hypot(dx, dy);
  if (d <= 1) return { x, y };
  return { x: SURF.cx + (dx / d) * SURF.rx, y: SURF.cy + (dy / d) * SURF.ry };
}
function topperBounds(t) {
  const { w, h } = topperSize(t), a = (t.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const pts = [[-w / 2, -(t.stick + h)], [w / 2, -(t.stick + h)], [w / 2, 6], [-w / 2, 6]].map(([x, y]) => [t.x + x * c - y * s, t.y + x * s + y * c]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs) - 12, y0: Math.min(...ys) - 12, x1: Math.max(...xs) + 12, y1: Math.max(...ys) + 16 };
}
function photoCenter(t) {
  const { h } = topperSize(t), d = t.stick + h / 2, a = (t.angle * Math.PI) / 180;
  return { x: t.x + d * Math.sin(a), y: t.y - d * Math.cos(a) };
}
// pick a pleasing new spot: spread out on the cake top, lean outward, varied stick length
function autoPlacement(existing, ar = 1) {
  let best = null, bestScore = -1;
  for (let i = 0; i < 40; i++) {
    const r = Math.sqrt(Math.random()) * 0.92, th = Math.random() * Math.PI * 2;
    const x = SURF.cx + Math.cos(th) * r * SURF.rx, y = SURF.cy + Math.sin(th) * r * SURF.ry;
    let minD = 1e9;
    for (const t of existing) minD = Math.min(minD, Math.hypot((t.x - x) * 0.8, (t.y - y) * 2.2));
    const score = existing.length ? minD + Math.random() * 20 : Math.random();
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  const depth = clamp((best.y - (SURF.cy - SURF.ry)) / (2 * SURF.ry), 0, 1);
  const lean = ((best.x - SURF.cx) / SURF.rx) * 15 + rand(-5, 5);
  const crowd = Math.min(existing.length, 12);
  const stick = clamp(330 - depth * 170 + rand(-45, 55) + crowd * 4, 90, 420);
  // physical depth order: toppers planted further back sit behind the front ones
  return { x: best.x, y: best.y, angle: +lean.toFixed(1), scale: +rand(0.9, 1.08).toFixed(2), stick: Math.round(stick), z: Math.round(best.y * 10) + Math.floor(Math.random() * 5), ar };
}

// ---------------------------------------------------------------------
// CAKE STAGE — renders cake + toppers; drag to move (anchor stays on the cake top)
// ---------------------------------------------------------------------
let PLACEHOLDER_URL = null;
function placeholderURL() {
  if (PLACEHOLDER_URL) return PLACEHOLDER_URL;
  const c = makeCanvas(220, 260), g = c.getContext("2d");
  g.fillStyle = "#FFF8E8"; g.fillRect(8, 8, 204, 244);
  g.fillStyle = "#F4A6B8"; g.fillRect(24, 24, 172, 212);
  g.fillStyle = "#fff"; g.font = "700 140px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", 110, 136);
  PLACEHOLDER_URL = c.toDataURL();
  return PLACEHOLDER_URL;
}
class CakeStage {
  constructor(el, opts = {}) {
    this.el = el; this.opts = opts; this.readonly = !!opts.readonly;
    el.classList.toggle("stage-readonly", this.readonly);
    el.innerHTML = `<div class="stage-inner"><div class="stage-bg"></div><img class="stage-stand" alt="" hidden><img class="stage-cake" alt="케이크" src="assets/cake.png"><div class="toppers"></div><div class="fx-layer"></div></div>`;
    this.inner = $(".stage-inner", el); this.bgEl = $(".stage-bg", el); this.standEl = $(".stage-stand", el);
    this.cakeEl = $(".stage-cake", el); this.layer = $(".toppers", el); this.fx = $(".fx-layer", el);
    Object.assign(this.cakeEl.style, { left: CAKE_X + "px", top: CAKE_Y + "px", width: CAKE_W + "px", height: CAKE_H + "px" });
    Object.assign(this.standEl.style, { left: STAND_BOX.x + "px", top: STAND_BOX.y + "px", width: STAND_BOX.w + "px", height: STAND_BOX.h + "px" });
    this.items = new Map(); this.scale = 1; this.look = {}; this.selectedId = null; this.drag = null; this.dragId = null;
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(el); this.fit();
    this.bindPointer();
  }
  fit() { const w = this.el.clientWidth; if (!w) return; this.scale = w / STAGE_W; this.inner.style.transform = `scale(${this.scale})`; }
  async setLook(look) {
    const L = { ...DEFAULT_LOOK, ...look }, prev = this.look; this.look = L;
    if (L.bg !== prev.bg) {
      const T = bgTile(L.bg);
      this.bgEl.style.setProperty("--bgtile", `url(${T.url})`);
      this.bgEl.style.setProperty("--bgsize", `${T.size}px ${T.size}px`);
      this.bgEl.style.backgroundColor = T.base;
    }
    if (L.stand !== prev.stand) {
      const s = standCanvas(L.stand);
      if (s) { this.standEl.src = s.url; this.standEl.hidden = false; } else this.standEl.hidden = true;
    }
    if (L.cake !== prev.cake) {
      const url = await cakeURL(L.cake);
      if (this.look.cake !== L.cake) return;
      if (url) { this.cakeEl.style.filter = ""; this.cakeEl.src = url; }
      else { this.cakeEl.src = "assets/cake.png"; this.cakeEl.style.filter = { berry: "hue-rotate(-25deg) saturate(1.3) brightness(1.35)", ube: "hue-rotate(250deg) brightness(1.2)", matcha: "hue-rotate(70deg) brightness(1.15)", butter: "hue-rotate(25deg) brightness(1.5) saturate(1.2)", midnight: "brightness(.7)" }[L.cake] || ""; }
    }
  }
  create(t) {
    const el = document.createElement("div"); el.className = "topper"; el.dataset.id = t.id;
    const hole = document.createElement("div"); hole.className = "tp-hole";
    const swing = document.createElement("div"); swing.className = "tp-swing";
    const stick = document.createElement("div"); stick.className = "tp-stick";
    const photo = document.createElement("img"); photo.className = "tp-photo"; photo.alt = ""; photo.draggable = false;
    const tag = document.createElement("span"); tag.className = "tp-tag";
    const badge = document.createElement("span"); badge.className = "tp-badge hidden";
    swing.append(stick, photo, tag, badge); el.append(hole, swing);
    return { el, hole, swing, stick, photo, tag, badge, data: t, src: null };
  }
  upsert(t, { animate = false } = {}) {
    let it = this.items.get(t.id);
    if (!it) { it = this.create(t); this.items.set(t.id, it); this.layer.append(it.el); }
    if (this.dragId === t.id) it.data = { ...t, x: it.data.x, y: it.data.y };
    else it.data = { ...t };
    const src = this.opts.imageFor?.(t.id) || placeholderURL();
    if (src !== it.src) { it.src = src; it.photo.src = src; }
    it.tag.textContent = t.ownerName || "";
    it.tag.style.setProperty("--tag", tagColor(t.color || 0));
    it.el.classList.toggle("locked", !this.readonly && !this.opts.canEdit?.(t));
    it.el.classList.toggle("selected", this.selectedId === t.id);
    this.render(it);
    if (animate) this.dropIn(it);
    return it;
  }
  render(it) {
    const t = it.data, { w, h } = topperSize(t);
    it.el.style.transform = `translate(${t.x}px, ${t.y}px) rotate(${t.angle || 0}deg)`;
    it.el.style.zIndex = String(Math.round(t.z || 0));
    Object.assign(it.photo.style, { width: w + "px", height: h + "px", left: -w / 2 + "px", bottom: t.stick + "px" });
    it.stick.style.height = t.stick + h * 0.45 + "px";
    it.tag.style.bottom = t.stick + h + 10 + "px";
    it.badge.style.left = w / 2 - 34 + "px";
    it.badge.style.bottom = t.stick + h - 30 + "px";
  }
  remove(id) { const it = this.items.get(id); if (!it) return; it.el.remove(); this.items.delete(id); if (this.selectedId === id) this.selectedId = null; }
  clear() { for (const id of [...this.items.keys()]) this.remove(id); }
  select(id) {
    this.selectedId = id;
    for (const [k, it] of this.items) it.el.classList.toggle("selected", k === id);
  }
  setBadge(id, n) { const it = this.items.get(id); if (!it) return; it.badge.textContent = "♥" + n; it.badge.classList.toggle("hidden", !n); }
  dropIn(it) {
    it.el.classList.remove("dropping"); void it.el.offsetWidth; it.el.classList.add("dropping");
    it.hole.style.opacity = "0";
    setTimeout(() => { Sound.play("stick"); this.burst(it.data.x, it.data.y); it.hole.style.opacity = ""; }, 700);
    setTimeout(() => it.el.classList.remove("dropping"), 1750);
  }
  burst(x, y, n = 10) {
    const types = ["star", "heart", "sparkle", "heart", "star"];
    for (let i = 0; i < n; i++) {
      const b = document.createElement("span"); b.className = "bit";
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05), d = rand(80, 210);
      b.style.cssText = `left:${x - 17}px;top:${y - 17}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--rot:${rand(-200, 200)}deg;width:${rand(22, 40)}px;height:${rand(22, 40)}px`;
      b.innerHTML = stickerSVG(pick(types), pick(STICKER_COLORS));
      this.fx.append(b);
      setTimeout(() => b.remove(), 1200);
    }
  }
  popReaction(id, type) {
    const it = this.items.get(id), R = REACTIONS.find((r) => r.id === type);
    if (!it || !R) return;
    const p = photoCenter(it.data), { w, h } = topperSize(it.data);
    const el = document.createElement("span"); el.className = "react-pop";
    el.textContent = R.label;
    el.style.cssText = `left:${p.x + rand(-w * 0.35, w * 0.35)}px;top:${p.y + rand(-h * 0.35, h * 0.2)}px;--rc:${R.color};--r:${rand(-14, 14)}deg`;
    this.fx.append(el);
    setTimeout(() => el.remove(), 2500);
  }
  toStage(e) { const r = this.el.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.scale, y: (e.clientY - r.top) / this.scale }; }
  bindPointer() {
    const L = this.layer;
    L.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      const tEl = e.target.closest(".topper");
      if (!tEl) { if (!this.readonly) this.opts.onSelect?.(null); return; }
      const it = this.items.get(tEl.dataset.id); if (!it) return;
      e.preventDefault();
      if (this.readonly || !this.opts.canEdit?.(it.data)) { this.opts.onTapLocked?.(it.data.id); return; }
      const wasSelected = this.selectedId === it.data.id;
      this.opts.onSelect?.(it.data.id);
      const pt = this.toStage(e);
      this.drag = { id: it.data.id, pid: e.pointerId, sx: pt.x, sy: pt.y, ox: it.data.x, oy: it.data.y, moved: false, wasSelected };
      try { L.setPointerCapture(e.pointerId); } catch {}
    });
    L.addEventListener("pointermove", (e) => {
      const d = this.drag; if (!d || e.pointerId !== d.pid) return;
      const it = this.items.get(d.id); if (!it) return;
      const pt = this.toStage(e), dx = pt.x - d.sx, dy = pt.y - d.sy;
      if (!d.moved && Math.hypot(dx, dy) * this.scale < 5) return;
      if (!d.moved) { d.moved = true; this.dragId = d.id; it.el.classList.add("dragging"); }
      const c = clampToSurface(d.ox + dx, d.oy + dy);
      it.data.x = c.x; it.data.y = c.y; this.render(it);
      this.opts.onDrag?.(d.id, { x: c.x, y: c.y });
    });
    const end = (e) => {
      const d = this.drag; if (!d || e.pointerId !== d.pid) return;
      this.drag = null; this.dragId = null;
      const it = this.items.get(d.id); if (!it) return;
      it.el.classList.remove("dragging");
      if (d.moved) {
        this.opts.onDragEnd?.(d.id, { x: it.data.x, y: it.data.y });
        Sound.play("stick");
        it.el.classList.remove("shake"); void it.el.offsetWidth; it.el.classList.add("shake");
      } else if (d.wasSelected) this.opts.onTapSelected?.(d.id);
    };
    L.addEventListener("pointerup", end);
    L.addEventListener("pointercancel", end);
  }
}

// ---------------------------------------------------------------------
// FX — paper confetti on a full-screen canvas
// ---------------------------------------------------------------------
const FX = {
  c: null, g: null, parts: [], running: false,
  paths: { star: new Path2D(STICKER_PATHS.star), heart: new Path2D(STICKER_PATHS.heart) },
  colors: ["#F4A6B8", "#E8768F", "#A8DCC8", "#4FBF9F", "#CDBBE8", "#9B84C9", "#FBE7A1", "#F2CC5B", "#8C5641", "#FFFFFF"],
  init() { this.c = $("#fx-canvas"); this.g = this.c.getContext("2d"); this.size(); addEventListener("resize", () => this.size()); },
  size() { const dpr = Math.min(2, devicePixelRatio || 1); this.c.width = innerWidth * dpr; this.c.height = innerHeight * dpr; this.g.setTransform(dpr, 0, 0, dpr, 0, 0); },
  make(x, y, vx, vy) {
    return { x, y, vx, vy, rot: rand(0, 6.28), vr: rand(-0.25, 0.25), flip: rand(0, 6.28), vf: rand(0.08, 0.2), size: rand(9, 17), shape: pick(["rect", "rect", "rect", "star", "heart", "circle"]), color: pick(this.colors), wob: rand(0, 6.28), life: 0, ttl: rand(160, 260) };
  },
  burst(x, y, n = 90, power = 1) { for (let i = 0; i < n; i++) { const a = rand(-Math.PI * 0.92, -Math.PI * 0.08); const s = rand(5, 15) * power; this.parts.push(this.make(x, y, Math.cos(a) * s, Math.sin(a) * s)); } this.start(); },
  rain(n = 160) { for (let i = 0; i < n; i++) this.parts.push(this.make(rand(0, innerWidth), rand(-innerHeight * 0.7, -10), rand(-1, 1), rand(1, 3))); this.start(); },
  start() { if (!this.running) { this.running = true; requestAnimationFrame(() => this.tick()); } },
  tick() {
    const g = this.g, H = innerHeight;
    g.clearRect(0, 0, innerWidth, H);
    this.parts = this.parts.filter((p) => p.life < p.ttl && p.y < H + 40);
    for (const p of this.parts) {
      p.life++; p.vy = Math.min(p.vy + 0.22, 3.6); p.vx *= 0.985; p.wob += 0.08;
      p.x += p.vx + Math.sin(p.wob) * 1.1; p.y += p.vy; p.rot += p.vr; p.flip += p.vf;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.flip));
      g.globalAlpha = p.life > p.ttl - 30 ? (p.ttl - p.life) / 30 : 1;
      g.fillStyle = p.color; const s = p.size;
      if (p.shape === "rect") g.fillRect(-s / 2, -s / 4, s, s / 2);
      else if (p.shape === "circle") { g.beginPath(); g.arc(0, 0, s / 2.6, 0, 6.29); g.fill(); }
      else { g.scale(s / 90, s / 90); g.translate(-50, -50); g.fill(this.paths[p.shape]); }
      g.restore();
    }
    if (this.parts.length) requestAnimationFrame(() => this.tick());
    else { this.running = false; g.clearRect(0, 0, innerWidth, H); }
  },
};

// ---------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------
const S = {
  kind: null,           // 'solo' | 'party' | 'view'
  uid: null, name: "",
  roomId: null, room: null,
  look: { ...DEFAULT_LOOK },
  toppers: new Map(), cards: new Map(), reactions: new Map(), presence: new Map(),
  selected: null,
};
class UserError extends Error {}
function resetModel() {
  S.toppers.clear(); S.cards.clear(); S.reactions.clear(); S.presence.clear();
  S.selected = null; S.room = null; S.roomId = null;
}
const isHost = () => S.kind === "solo" || (!!S.room && S.room.hostUid === S.uid);
const isPartyMode = () => S.kind === "party" && S.room?.settings?.mode === "party";
const canEdit = (t) => S.kind === "solo" || (S.kind === "party" && S.room?.status === "open" && Party.live() && (t.owner === S.uid || isHost()));
const cardImage = (id) => { const c = S.cards.get(id); return c ? c.image || c.imageUrl || null : null; };
const api = () => (S.kind === "solo" ? Solo : Party);

// ---------------------------------------------------------------------
// SOLO — saved in this browser (IndexedDB), works offline
// ---------------------------------------------------------------------
const IDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open("hmoc", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async get(k) { const db = await this.open(); return new Promise((res, rej) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  async set(k, v) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); },
  async del(k) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").delete(k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); },
};
const Solo = {
  timer: null,
  async load() { try { return await IDB.get("solo"); } catch { return null; } },
  persist() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      IDB.set("solo", { look: S.look, name: S.name, toppers: [...S.toppers.values()], cards: Object.fromEntries(S.cards), updatedAt: Date.now() })
        .catch((e) => { console.warn(e); toast("브라우저 저장 공간이 부족해서 저장하지 못했어요"); });
    }, 350);
  },
  async enter() {
    Party.stop(); resetModel();
    S.kind = "solo"; S.uid = "me";
    const data = await this.load();
    S.name = data?.name || LS.get("hmoc:name") || "";
    S.look = { ...DEFAULT_LOOK, ...(data?.look || {}) };
    for (const t of data?.toppers || []) S.toppers.set(t.id, t);
    for (const [k, v] of Object.entries(data?.cards || {})) S.cards.set(k, v);
  },
  async addTopper(card, place) {
    const id = localId();
    if (card.addedBy) { S.name = card.addedBy; LS.set("hmoc:name", S.name); }
    const t = { id, owner: "me", ownerName: card.addedBy || S.name || "me", color: 0, revealed: true, createdAt: Date.now(), ...place };
    S.cards.set(id, { character: card.character, from: card.from, addedBy: card.addedBy, reason: card.reason, quote: card.quote, image: card.image });
    S.toppers.set(id, t);
    UI.topperAdded(t, { fresh: true });
    this.persist();
    return id;
  },
  updateTopper(id, patch) { const t = S.toppers.get(id); if (!t) return; Object.assign(t, patch); this.persist(); },
  removeTopper(id) { S.toppers.delete(id); S.cards.delete(id); UI.topperRemoved(id); this.persist(); },
  setLook(patch) { S.look = { ...S.look, ...patch }; UI.lookChanged(); this.persist(); },
  async resetAll() { for (const id of [...S.toppers.keys()]) UI.topperRemoved(id); S.toppers.clear(); S.cards.clear(); this.persist(); },
  async finish() { UI.showFinish(); },
};


// ---------------------------------------------------------------------
// P2P PARTY — PeerJS (WebRTC data channels), no database.
// The host's browser is the "server": it keeps the room state, checks every
// request (permissions, turns, limits) and relays changes to every guest.
// ---------------------------------------------------------------------
const CHUNK = 15000;                // characters per data-channel message
let UID = null;
function myUid() {
  if (UID) return UID;
  let u = LS.get("hmoc:uid");
  if (!u) { u = "u" + localId() + localId().slice(0, 4); LS.set("hmoc:uid", u); }
  return (UID = u);
}
function peerOpts() {
  const o = { debug: 1 };
  if (PEER_SERVER && typeof PEER_SERVER === "object") Object.assign(o, PEER_SERVER);
  if (Array.isArray(ICE_SERVERS) && ICE_SERVERS.length) o.config = { iceServers: ICE_SERVERS };
  return o;
}
const p2pSupported = () => typeof window.Peer === "function" && typeof window.RTCPeerConnection === "function";
// PeerJS comes from the jsDelivr CDN (index.html); if that is blocked, use the copy in assets/vendor
function ensurePeerLib() {
  if (typeof window.Peer === "function") return Promise.resolve(true);
  return new Promise((res) => {
    const s = document.createElement("script");
    s.src = "assets/vendor/peerjs.min.js";
    s.onload = () => res(typeof window.Peer === "function");
    s.onerror = () => res(false);
    document.head.append(s);
  });
}
function netError(e) {
  if (e instanceof UserError) return e.message;
  const type = String(e?.type || ""), msg = String(e?.message || e || "");
  if (type === "peer-unavailable") return "방장을 찾을 수 없어요. 방장 브라우저가 열려 있는지, 코드가 맞는지 확인해 줘!";
  if (type === "unavailable-id") return "이 파티는 이미 다른 창에서 열려 있어요.";
  if (type === "browser-incompatible") return "이 브라우저는 P2P(WebRTC)를 지원하지 않아요. 최신 크롬·사파리·엣지에서 열어 줘!";
  if (/network|server-error|socket-error|socket-closed|disconnected/.test(type)) return "연결 서버(0.peerjs.com)에 닿지 못했어요. 인터넷 연결을 확인하고 다시 시도해 줘.";
  if (/webrtc|negotiation/.test(type)) return "기기끼리 직접 연결하지 못했어요. 회사·학교 와이파이나 일부 모바일 데이터에서는 막힐 수 있어요 (README의 TURN 안내 참고).";
  return msg || "알 수 없는 오류가 생겼어요.";
}
const finalErr = (msg) => Object.assign(new UserError(msg), { final: true });

// ---- message channel: ordered queue, back-pressure, chunking ----
function makeChannel(conn) {
  const ch = { conn, q: Promise.resolve(), bufs: new Map() };
  ch.send = (msg) => { ch.q = ch.q.then(() => channelSend(ch, msg)).catch((e) => console.warn("send failed", e)); return ch.q; };
  return ch;
}
async function drain(conn) {
  let n = 0;
  while (conn.open && conn.dataChannel && conn.dataChannel.bufferedAmount > 256 * 1024 && n++ < 600) await sleep(25);
}
async function channelSend(ch, msg) {
  const c = ch.conn;
  if (!c.open) return;
  const s = JSON.stringify(msg);
  if (s.length <= CHUNK) { await drain(c); if (c.open) c.send(s); return; }
  const id = localId(), n = Math.ceil(s.length / CHUNK);
  for (let i = 0; i < n; i++) {
    await drain(c);
    if (!c.open) return;
    c.send(JSON.stringify({ t: "chunk", id, i, n, s: s.slice(i * CHUNK, (i + 1) * CHUNK) }));
  }
}
function channelReceive(ch, raw, handle) {
  if (typeof raw !== "string") return;
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (m && m.t === "chunk") {
    let b = ch.bufs.get(m.id);
    if (!b) { b = { n: m.n, parts: new Array(m.n), got: 0, at: Date.now() }; ch.bufs.set(m.id, b); }
    if (b.parts[m.i] === undefined) { b.parts[m.i] = m.s; b.got++; }
    if (b.got < b.n) { for (const [k, v] of ch.bufs) if (Date.now() - v.at > 120000) ch.bufs.delete(k); return; }
    ch.bufs.delete(m.id);
    try { m = JSON.parse(b.parts.join("")); } catch { console.warn("chunk reassembly failed"); return; }
  }
  if (m && typeof m.t === "string") handle(m);
}

// ---- input cleaning (host never trusts what guests send) ----
const str = (v, n) => String(v ?? "").slice(0, n);
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const PATCH_KEYS = ["x", "y", "angle", "scale", "stick", "z"];
function cleanPlace(p) {
  const c = clampToSurface(num(p.x, SURF.cx), num(p.y, SURF.cy));
  return { x: c.x, y: c.y, angle: clamp(num(p.angle, 0), -45, 45), scale: clamp(num(p.scale, 1), 0.5, 1.8), stick: clamp(num(p.stick, 200), STICK_MIN, STICK_MAX), z: num(p.z, 0), ar: clamp(num(p.ar, 1), 0.15, 6) };
}
function cleanPatch(t, patch) {
  const only = {};
  for (const k of PATCH_KEYS) if (k in patch) only[k] = patch[k];
  const merged = cleanPlace({ ...t, ...only }), out = {};
  for (const k of Object.keys(only)) out[k] = merged[k];
  return out;
}

// ---- cards (photo + confession) arrive separately from topper positions ----
const cardWaiters = new Map();
function ensureCard(id) {
  if (S.cards.has(id)) return Promise.resolve(S.cards.get(id));
  if (S.kind === "solo" || Party.role !== "guest") return Promise.resolve(null);
  return new Promise((res) => {
    const list = cardWaiters.get(id) || [];
    list.push(res); cardWaiters.set(id, list);
    if (list.length === 1) setTimeout(() => { if (cardWaiters.has(id) && Party.live()) Party.request("getCard", { tid: id }).catch(() => {}); }, 1500);
    setTimeout(() => { const l = cardWaiters.get(id); if (l?.includes(res)) { l.splice(l.indexOf(res), 1); res(S.cards.get(id) || null); } }, 9000);
  });
}
function cardArrived(id) {
  const l = cardWaiters.get(id); cardWaiters.delete(id);
  l?.forEach((f) => f(S.cards.get(id)));
  UI.cardArrived(id);
}

const Party = {
  peer: null, role: null, status: "idle", statusInfo: "", hostCh: null, conns: new Map(),
  pending: new Map(), retryN: 0, retryTimer: null, loop: null, lastHostMsg: 0, signalDown: false, signalTimer: null,
  leaving: false, ended: false, offlineSince: {}, saveTimer: null, connectReject: null, autoTimers: [],

  live() { return this.role === "host" || this.status === "connected"; },
  hostPeerId(code = S.roomId) { return PEER_PREFIX + code; },
  genCode() { const a = new Uint32Array(6); crypto.getRandomValues(a); return [...a].map((v) => ROOM_CHARS[v % ROOM_CHARS.length]).join(""); },
  setStatus(s, info = "") { this.status = s; this.statusInfo = info; UI.netChanged(); },
  onError(e) { console.warn(e); toast(netError(e), { color: "#D2484F", ms: 4200 }); },

  // ---------- signalling (PeerJS cloud: 0.peerjs.com) ----------
  openPeer(id) {
    return new Promise((res, rej) => {
      if (!p2pSupported()) return rej(new UserError("이 브라우저에서는 P2P 연결을 쓸 수 없어요. 최신 크롬·사파리·엣지에서 열어 줘!"));
      let p;
      try { p = id ? new Peer(id, peerOpts()) : new Peer(peerOpts()); } catch (e) { return rej(e); }
      this.peer = p;
      let opened = false;
      const to = setTimeout(() => {
        if (opened) return;
        try { p.destroy(); } catch {}
        rej(Object.assign(new UserError("연결 서버(0.peerjs.com)에 닿지 못했어요. 인터넷 연결을 확인하고 다시 시도해 줘."), { type: "network" }));
      }, 15000);
      p.on("open", () => {
        if (!opened) { opened = true; clearTimeout(to); res(p.id); }
        else if (this.peer === p) { this.signalDown = false; UI.netChanged(); }
      });
      p.on("error", (err) => {
        if (!opened) { clearTimeout(to); try { p.destroy(); } catch {} rej(err); return; }
        if (this.peer === p) this.onPeerError(err);
      });
      p.on("disconnected", () => { if (opened && this.peer === p) this.onSignalLost(); });
      p.on("connection", (conn) => {
        if (this.role === "host" && this.peer === p) this.onGuestConn(conn);
        else try { conn.close(); } catch {}
      });
    });
  },
  onPeerError(err) {
    const type = String(err?.type || "");
    console.warn("peer error:", type, err?.message);
    if (type === "peer-unavailable" || /webrtc|negotiation/.test(type)) { this.connectReject?.(err); return; }
    if (/network|server-error|socket-error|socket-closed|disconnected/.test(type)) this.onSignalLost();
  },
  onSignalLost() {
    // Data channels that are already open keep working; only new joins need the signalling server.
    if (!this.peer || this.peer.destroyed || this.leaving) return;
    this.signalDown = true; UI.netChanged();
    clearTimeout(this.signalTimer);
    this.signalTimer = setTimeout(() => {
      try { if (this.peer && !this.peer.destroyed && this.peer.disconnected) this.peer.reconnect(); } catch {}
      if (this.peer?.disconnected) this.onSignalLost();
    }, 3000);
  },

  // ======================= HOST =======================
  async host({ roomName, nickname, look, maxPlayers, maxToppers, mode, rounds }) {
    this.stop(); resetModel();
    S.kind = "party"; S.uid = myUid(); S.name = nickname; this.role = "host"; this.leaving = false; this.ended = false;
    let code = null, lastErr = null;
    for (let i = 0; i < 5 && !code; i++) {
      const c = this.genCode();
      try { await this.openPeer(this.hostPeerId(c)); code = c; }
      catch (e) { lastErr = e; if (e?.type !== "unavailable-id") { this.stop(); throw e; } }
    }
    if (!code) { this.stop(); throw lastErr; }
    S.roomId = code;
    this.setRoom({
      code, name: roomName, hostUid: S.uid, hostName: nickname, status: "open", createdAt: Date.now(), finishedAt: null,
      settings: { cake: look.cake, stand: look.stand, bg: look.bg, maxPlayers: clamp(maxPlayers, 2, MAX_PLAYERS), maxToppers, mode, rounds },
      players: { [S.uid]: { name: nickname, color: 0, joinedAt: Date.now(), online: true } },
      banned: [],
      game: { status: "lobby", order: [], turn: 0, round: 1, rounds, phase: "pick", pending: null, step: 0, revealAt: 0 },
    });
    this.setStatus("hosting");
    this.startHostLoop(); this.persist();
    return code;
  },
  async resumeHost(code, saved) {
    this.stop(); resetModel();
    S.kind = "party"; S.uid = myUid(); S.roomId = code; S.name = saved.name || saved.room.hostName;
    this.role = "host"; this.leaving = false; this.ended = false;
    for (const t of saved.toppers || []) S.toppers.set(t.id, t);
    for (const [k, v] of Object.entries(saved.cards || {})) S.cards.set(k, v);
    for (const r of saved.reactions || []) S.reactions.set(r.id, r);
    const room = JSON.parse(JSON.stringify(saved.room));
    for (const p of Object.values(room.players || {})) p.online = false;
    if (room.players[S.uid]) room.players[S.uid].online = true;
    this.setRoom(room);
    for (const t of S.toppers.values()) UI.topperAdded(t);
    UI.reactionsChanged();
    for (let i = 0; ; i++) {      // the previous tab may still hold the id for a few seconds
      try { await this.openPeer(this.hostPeerId(code)); break; }
      catch (e) {
        if (e?.type === "unavailable-id" && i < 8) { veil(true, `이전 연결을 정리하는 중… (${i + 1}/8)`); await sleep(2500); continue; }
        this.stop(); throw e;
      }
    }
    this.setStatus("hosting"); this.startHostLoop(); this.persistSoon();
  },
  startHostLoop() {
    clearInterval(this.loop);
    this.loop = setInterval(() => {
      const now = Date.now();
      for (const e of [...this.conns.values()]) {
        if (!e.ready) { if (now - e.created > 15000) { try { e.conn.close(); } catch {} this.onGuestClose(e); } continue; }
        if (now - e.lastSeen > 16000) { try { e.conn.close(); } catch {} this.onGuestClose(e); continue; }
        e.ch.send({ t: "ping" });
      }
      this.tick();
    }, 4000);
  },
  onGuestConn(conn) {
    const e = { conn, ch: makeChannel(conn), uid: null, name: "", viewer: false, ready: false, created: Date.now(), lastSeen: Date.now() };
    conn.on("open", () => this.conns.set(conn.connectionId, e));
    conn.on("data", (raw) => channelReceive(e.ch, raw, (m) => this.onGuestMsg(e, m)));
    conn.on("close", () => this.onGuestClose(e));
    conn.on("error", (err) => console.warn("guest conn error", err));
  },
  onGuestMsg(e, m) {
    e.lastSeen = Date.now();
    if (m.t === "pong") return;
    if (m.t === "hello") return this.onHello(e, m);
    if (!e.ready || m.t !== "req") return;
    let res = {}, err = null;
    try { res = this.hostApply(e.uid, m.op, m.a || {}, e) || {}; }
    catch (x) { err = x instanceof UserError ? x.message : "처리하지 못했어요"; if (!(x instanceof UserError)) console.warn(x); }
    if (m.id) e.ch.send({ t: "ack", id: m.id, ok: !err, err, res });
  },
  deny(e, reason, final = true) {
    e.ch.send({ t: "deny", reason, final });
    setTimeout(() => { try { e.conn.close(); } catch {} }, 600);
  },
  onHello(e, m) {
    const r = S.room;
    const uid = str(m.uid, 48), name = str(m.name, 14).trim() || "guest";
    if (!uid) return this.deny(e, "잘못된 접속이에요.");
    if (uid === r.hostUid) return this.deny(e, "방장과 같은 브라우저예요. 다른 기기나 시크릿 창으로 들어와 줘!");
    if ((r.banned || []).includes(uid)) return this.deny(e, "이 파티에는 다시 들어갈 수 없어요.");
    if ([...this.conns.values()].length > 16) return this.deny(e, "접속자가 너무 많아요. 잠시 후 다시 시도해 줘!", false);
    for (const o of [...this.conns.values()]) if (o !== e && o.uid === uid) { try { o.conn.close(); } catch {} this.conns.delete(o.conn.connectionId); }
    const viewer = r.status !== "open" && !r.players[uid];
    if (!viewer && !r.players[uid]) {
      const online = Object.entries(r.players).filter(([u, p]) => p.online && u !== uid).length;
      if (online >= r.settings.maxPlayers) return this.deny(e, `파티가 꽉 찼어요 (최대 ${r.settings.maxPlayers}명).`, false);
    }
    e.uid = uid; e.name = name; e.viewer = viewer;
    const isNew = !viewer && !r.players[uid];
    if (!viewer) this.mutateRoom((rr) => {
      const p = rr.players[uid];
      if (p) { p.name = name; p.online = true; }
      else {
        const used = new Set(Object.values(rr.players).map((x) => x.color));
        let color = 0; while (used.has(color)) color++;
        rr.players[uid] = { name, color, joinedAt: Date.now(), online: true };
      }
    });
    e.ch.send({ t: "welcome", you: { uid, viewer }, room: S.room, toppers: [...S.toppers.values()], reactions: [...S.reactions.values()] });
    e.ready = true;
    const have = new Set(Array.isArray(m.have) ? m.have : []);
    for (const t of S.toppers.values()) {
      if (have.has(t.id) || !(t.revealed || t.owner === uid)) continue;
      const c = S.cards.get(t.id); if (c) e.ch.send({ t: "card", id: t.id, card: c });
    }
    if (isNew) { toast(`${name}님이 들어왔어요 ♡`, { color: "#A8DCC8" }); Sound.play("sticker"); }
    else if (!viewer) toast(`${name}님이 다시 연결됐어요`);
  },
  onGuestClose(e) {
    const id = e.conn.connectionId;
    if (this.conns.get(id) !== e) return;
    this.conns.delete(id);
    if (!e.uid || e.viewer || this.leaving || !S.room?.players?.[e.uid]) return;
    if ([...this.conns.values()].some((o) => o.uid === e.uid)) return;
    this.mutateRoom((r) => { if (r.players[e.uid]) r.players[e.uid].online = false; });
    toast(`${e.name || "친구"}님 연결이 끊겼어요`);
  },
  broadcast(msg, exceptUid = null) { for (const e of this.conns.values()) if (e.ready && e.uid !== exceptUid) e.ch.send(msg); },
  setRoom(r) {
    const prev = S.room; S.room = r;
    const look = { cake: r.settings.cake, stand: r.settings.stand, bg: r.settings.bg };
    if (!prev || look.cake !== S.look.cake || look.stand !== S.look.stand || look.bg !== S.look.bg) { S.look = look; UI.lookChanged(); }
    UI.roomChanged(prev, r);
    if (r.game && JSON.stringify(prev?.game) !== JSON.stringify(r.game)) this.onGame(prev?.game, r.game);
  },
  mutateRoom(fn) {
    const r = JSON.parse(JSON.stringify(S.room));
    fn(r);
    this.setRoom(r);
    this.broadcast({ t: "room", room: r });
    this.persistSoon();
    setTimeout(() => this.hostDuties(), 0);
  },
  hSetTopper(t, { fresh = false } = {}) {
    const prev = S.toppers.get(t.id);
    S.toppers.set(t.id, t);
    if (prev) UI.topperChanged(t, prev); else UI.topperAdded(t, { fresh });
    this.broadcast({ t: "top", tp: t });
    UI.refreshPanel(); this.persistSoon();
  },
  hDelTopper(id) {
    S.toppers.delete(id); S.cards.delete(id);
    for (const [k, r] of S.reactions) if (r.topperId === id) S.reactions.delete(k);
    UI.topperRemoved(id); UI.reactionsChanged();
    this.broadcast({ t: "del", tid: id });
    const g = S.room?.game;
    if (g?.pending === id && g.phase === "ready") this.mutateRoom((r) => { r.game.phase = "pick"; r.game.pending = null; r.game.step++; });
    this.persistSoon();
  },
  hostApply(uid, op, a, e) {
    const r = S.room, isHostUid = uid === r.hostUid;
    if (e?.viewer && op !== "getCard") throw new UserError("감상 모드에서는 수정할 수 없어요");
    switch (op) {
      case "add": {
        if (r.status !== "open") throw new UserError("편집이 끝난 파티예요.");
        const card = a.card || {}, t0 = a.topper || {};
        if (typeof card.image !== "string" || !/^data:image\/(webp|png|jpeg);base64,/.test(card.image) || card.image.length > 900000) throw new UserError("이미지가 너무 크거나 올바르지 않아요.");
        const id = str(t0.id, 40).replace(/[^A-Za-z0-9_-]/g, "") || localId();
        if (S.toppers.has(id)) throw new UserError("이미 있는 토퍼예요.");
        const partyMode = r.settings.mode === "party";
        if (partyMode) {
          const g = r.game;
          if (g.status !== "playing" || g.order[g.turn] !== uid || g.phase !== "pick") throw new UserError("지금은 내 차례가 아니에요!");
        } else {
          const mine = [...S.toppers.values()].filter((t) => t.owner === uid).length;
          if (mine >= r.settings.maxToppers) throw new UserError(`1인당 ${r.settings.maxToppers}개까지 꽂을 수 있어요.`);
        }
        const name = r.players[uid]?.name || "?";
        const c = { owner: uid, character: str(card.character, 30) || "???", from: str(card.from, 40), addedBy: name, reason: str(card.reason, 140), quote: str(card.quote, 40), image: card.image, createdAt: Date.now() };
        const t = { id, owner: uid, ownerName: name, color: r.players[uid]?.color || 0, ...cleanPlace(t0), revealed: !partyMode, createdAt: Date.now() };
        S.cards.set(id, c);
        if (t.revealed) this.broadcast({ t: "card", id, card: c }, uid);
        this.hSetTopper(t, { fresh: true });
        if (partyMode) this.mutateRoom((rr) => { rr.game.phase = "ready"; rr.game.pending = id; rr.game.step++; });
        return { id };
      }
      case "upd": {
        const t = S.toppers.get(a.tid);
        if (!t) return {};
        if (r.status !== "open" || !(isHostUid || t.owner === uid)) { e?.ch.send({ t: "top", tp: t }); throw new UserError("이 토퍼는 수정할 수 없어요."); }
        const patch = cleanPatch(t, a.patch || {}), prev = { ...t };
        Object.assign(t, patch);
        if (e) UI.topperChanged(t, prev);
        this.broadcast({ t: "upd", tid: t.id, patch }, uid);
        this.persistSoon();
        return {};
      }
      case "del": {
        const t = S.toppers.get(a.tid);
        if (!t) return {};
        if (!(isHostUid || (t.owner === uid && r.status === "open"))) throw new UserError("이 토퍼는 뺄 수 없어요.");
        this.hDelTopper(t.id);
        return {};
      }
      case "react": {
        if (!r.players[uid]) throw new UserError("파티 멤버만 반응을 남길 수 있어요.");
        const t = S.toppers.get(a.tid), type = str(a.type, 10);
        if (!t || !t.revealed || !REACTIONS.some((x) => x.id === type)) throw new UserError("반응을 남길 수 없어요.");
        const id = `${t.id}_${uid}_${type}`;
        if (S.reactions.has(id)) { S.reactions.delete(id); UI.reactionsChanged(); this.broadcast({ t: "rxDel", id }); }
        else {
          const rx = { id, topperId: t.id, uid, type, name: r.players[uid].name, createdAt: Date.now() };
          S.reactions.set(id, rx); UI.reactionAdded(rx); UI.reactionsChanged();
          this.broadcast({ t: "rx", r: rx });
        }
        this.persistSoon();
        return {};
      }
      case "reveal": {
        const g = r.game;
        if (g.status !== "playing" || g.phase !== "ready" || g.order[g.turn] !== uid || !g.pending) throw new UserError("지금은 공개할 수 없어요.");
        const t0 = S.toppers.get(g.pending);
        if (!t0) throw new UserError("봉투가 비어 있어요.");
        const c = S.cards.get(t0.id);
        if (c) this.broadcast({ t: "card", id: t0.id, card: c }, uid);
        this.hSetTopper({ ...t0, revealed: true });
        this.mutateRoom((rr) => { rr.game.phase = "reveal"; rr.game.step++; rr.game.revealAt = Date.now(); });
        return {};
      }
      case "getCard": {
        const t = S.toppers.get(a.tid), c = S.cards.get(a.tid);
        if (t && c && e && (t.revealed || t.owner === uid)) e.ch.send({ t: "card", id: t.id, card: c });
        return {};
      }
    }
    throw new UserError("알 수 없는 요청이에요.");
  },
  nextState(g, order, turn) {
    let t = turn, round = g.round;
    if (t >= order.length) { t = 0; round++; }
    if (!order.length || round > g.rounds) return { ...g, order, status: "done", phase: "done", pending: null, step: g.step + 1 };
    return { ...g, order, turn: t, round, phase: "pick", pending: null, step: g.step + 1 };
  },
  onGame(prev, g) {
    UI.gameChanged(prev, g);
    if (this.role === "host" && g.status === "playing" && g.phase === "reveal" && (!prev || prev.step !== g.step)) {
      const step = g.step;
      this.autoTimers.push(setTimeout(() => {
        const cur = S.room?.game;
        if (cur && cur.status === "playing" && cur.phase === "reveal" && cur.step === step) this.mutateRoom((r) => { r.game = this.nextState(r.game, r.game.order, r.game.turn + 1); });
      }, 7600));
    }
  },
  hostDuties() {
    if (this.role !== "host" || !S.room) return;
    const r = S.room, g = r.game;
    if (g?.status === "done" && r.status === "open") { this.finish(); return; }
    if (g?.status === "playing") {
      const missing = Object.keys(r.players).filter((u) => r.players[u].online && !g.order.includes(u));
      if (missing.length) this.mutateRoom((rr) => { rr.game.order.push(...missing); });
    }
  },
  tick() {
    UI.renderGuests();
    const r = S.room;
    if (!r || r.game?.status !== "playing") return;
    const g = r.game, cur = g.order[g.turn];
    if (!cur || cur === S.uid || !["pick", "ready"].includes(g.phase)) return;
    if (this.isOnline(cur)) { delete this.offlineSince[cur]; return; }
    this.offlineSince[cur] ??= Date.now();
    if (Date.now() - this.offlineSince[cur] > 20000) {
      delete this.offlineSince[cur];
      toast(`${r.players[cur]?.name || "친구"}님이 오프라인이라 차례를 넘겼어요`);
      this.skipTurn();
    }
  },

  // ======================= GUEST =======================
  async join(code, name, { resume = false } = {}) {
    if (resume) this.stopNet(); else { this.stop(); resetModel(); }
    S.kind = "party"; S.roomId = code; S.uid = myUid(); S.name = name;
    this.role = "guest"; this.leaving = false; this.ended = false;
    this.setStatus("connecting");
    try {
      await this.openPeer(null);
      await this.connectHost();
    } catch (e) {
      if (!resume) this.stop();
      throw e;
    }
    this.retryN = 0;
    this.setStatus("connected");
    this.startGuestLoop();
    this.persistSoon();
  },
  connectHost() {
    return new Promise((res, rej) => {
      let done = false;
      const fail = (err) => { if (done) return; done = true; clearTimeout(to); this.connectReject = null; try { conn.close(); } catch {} rej(err); };
      const conn = this.peer.connect(this.hostPeerId(), { reliable: true, serialization: "raw" });
      const ch = makeChannel(conn);
      const to = setTimeout(() => fail(new UserError("방장에게 연결하지 못했어요. 방장 브라우저가 열려 있는지 확인해 줘! (네트워크가 P2P를 막는 경우도 있어요)")), 20000);
      this.connectReject = fail;
      conn.on("open", () => ch.send({ t: "hello", v: 2, uid: S.uid, name: S.name, have: [...S.cards.keys()] }));
      conn.on("data", (raw) => channelReceive(ch, raw, (m) => {
        if (!done) {
          if (m.t === "welcome") { done = true; clearTimeout(to); this.connectReject = null; this.hostCh = ch; this.lastHostMsg = Date.now(); this.onWelcome(m); res(m); return; }
          if (m.t === "deny") { fail(m.final ? finalErr(m.reason) : new UserError(m.reason)); return; }
        }
        if (this.hostCh === ch) this.onHostMsg(m);
      }));
      conn.on("close", () => { if (!done) fail(new UserError("방장과 연결이 바로 끊겼어요. 다시 시도해 줘!")); else if (this.hostCh === ch) this.onHostLost("close"); });
      conn.on("error", (err) => console.warn("conn error", err));
    });
  },
  onWelcome(m) {
    const viewer = !!m.you?.viewer;
    S.kind = viewer ? "view" : "party";
    this.setRoom(m.room);
    const incoming = new Map((m.toppers || []).map((t) => [t.id, t]));
    for (const id of [...S.toppers.keys()]) if (!incoming.has(id)) { S.toppers.delete(id); S.cards.delete(id); UI.topperRemoved(id); }
    for (const t of incoming.values()) {
      const prev = S.toppers.get(t.id);
      S.toppers.set(t.id, t);
      if (prev) UI.topperChanged(t, prev); else UI.topperAdded(t);
    }
    S.reactions.clear();
    for (const r of m.reactions || []) S.reactions.set(r.id, r);
    UI.reactionsChanged(); UI.refreshPanel();
  },
  onHostMsg(m) {
    this.lastHostMsg = Date.now();
    switch (m.t) {
      case "ping": this.hostCh?.send({ t: "pong" }); return;
      case "room": this.setRoom(m.room); break;
      case "top": {
        const t = m.tp, prev = S.toppers.get(t.id);
        S.toppers.set(t.id, t);
        if (prev) UI.topperChanged(t, prev); else UI.topperAdded(t, { fresh: true });
        UI.refreshPanel(); break;
      }
      case "upd": {
        const t = S.toppers.get(m.tid); if (!t) return;
        const prev = { ...t }; Object.assign(t, m.patch); UI.topperChanged(t, prev); break;
      }
      case "del": {
        S.toppers.delete(m.tid); S.cards.delete(m.tid);
        for (const [k, r] of S.reactions) if (r.topperId === m.tid) S.reactions.delete(k);
        UI.topperRemoved(m.tid); UI.reactionsChanged(); break;
      }
      case "card": S.cards.set(m.id, m.card); cardArrived(m.id); break;
      case "rx": S.reactions.set(m.r.id, m.r); UI.reactionAdded(m.r); UI.reactionsChanged(); break;
      case "rxDel": S.reactions.delete(m.id); UI.reactionsChanged(); break;
      case "reset": {
        for (const id of [...S.toppers.keys()]) UI.topperRemoved(id);
        S.toppers.clear(); S.cards.clear(); S.reactions.clear(); UI.reactionsChanged(); UI.refreshPanel(); break;
      }
      case "ack": {
        const p = this.pending.get(m.id);
        if (p) { this.pending.delete(m.id); clearTimeout(p.timer); m.ok ? p.res(m.res) : p.rej(new UserError(m.err || "처리하지 못했어요")); }
        return;
      }
      case "kick": this.leaving = true; this.stop(); LS.remove("hmoc:last"); UI.kickedOut("방장이 파티에서 내보냈어요 🥲"); return;
      case "away": this.onHostLost("host-away"); return;
      case "bye":
        this.ended = true; this.dropHost(); this.setStatus("ended", "방장이 파티를 끝냈어요.");
        toast("방장이 파티를 끝냈어요. 케이크는 이미지로 저장할 수 있어요 ♡", { color: "#D2484F", ms: 5000 });
        return;
    }
    this.persistSoon();
  },
  startGuestLoop() {
    clearInterval(this.loop);
    this.loop = setInterval(() => {
      if (this.status === "connected" && Date.now() - this.lastHostMsg > 11000) this.onHostLost("timeout");
    }, 4000);
  },
  dropHost() {
    const ch = this.hostCh; this.hostCh = null;
    try { ch?.conn.close(); } catch {}
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.rej(new UserError("방장과 연결이 끊겼어요.")); }
    this.pending.clear();
  },
  onHostLost(reason) {
    if (this.role !== "guest" || this.leaving || this.ended || this.status === "reconnecting") return;
    console.warn("host lost:", reason);
    this.dropHost();
    this.setStatus("reconnecting");
    this.scheduleReconnect();
  },
  scheduleReconnect() {
    clearTimeout(this.retryTimer);
    const d = Math.min(15000, 2000 * 2 ** Math.min(this.retryN, 3));
    this.retryN++;
    this.retryTimer = setTimeout(() => this.reconnectNow(), d);
  },
  async reconnectNow() {
    if (this.role !== "guest" || this.leaving) return;
    clearTimeout(this.retryTimer);
    this.ended = false;
    this.setStatus("reconnecting", `(${this.retryN + 1}번째 시도)`);
    try {
      this.dropHost();
      if (!this.peer || this.peer.destroyed || this.peer.disconnected) { try { this.peer?.destroy(); } catch {} await this.openPeer(null); }
      await this.connectHost();
      this.retryN = 0; this.setStatus("connected"); this.startGuestLoop();
      toast("방장과 다시 연결됐어요 ♡", { color: "#4FBF9F" });
    } catch (e) {
      if (e?.final) { this.ended = true; this.setStatus("ended", netError(e)); return; }
      this.setStatus("reconnecting", netError(e));
      this.scheduleReconnect();
    }
  },
  request(op, a = {}) {
    if (this.role === "host") { try { return Promise.resolve(this.hostApply(S.uid, op, a, null)); } catch (e) { return Promise.reject(e); } }
    if (this.status !== "connected" || !this.hostCh) return Promise.reject(new UserError("방장과 연결이 끊겨 있어요. 다시 연결된 뒤 시도해 줘!"));
    const id = localId();
    return new Promise((res, rej) => {
      const timer = setTimeout(() => { this.pending.delete(id); rej(new UserError("응답이 없어요. 연결 상태를 확인해 줘!")); }, a.card ? 60000 : 15000);
      this.pending.set(id, { res, rej, timer });
      this.hostCh.send({ t: "req", id, op, a });
    });
  },

  // ======================= API used by the UI =======================
  async addTopper(card, place) {
    const id = localId();
    const payload = { card: { image: card.image, character: card.character, from: card.from, reason: card.reason, quote: card.quote }, topper: { ...place, id } };
    if (this.role === "host") { this.hostApply(S.uid, "add", payload, null); return id; }
    S.cards.set(id, { ...payload.card, owner: S.uid, addedBy: S.name });
    try { await this.request("add", payload); } catch (e) { S.cards.delete(id); throw e; }
    return id;
  },
  updateTopper(id, patch) {
    if (this.role === "host") { try { this.hostApply(S.uid, "upd", { tid: id, patch }, null); } catch (e) { console.warn(e); } return; }
    if (this.status === "connected") this.hostCh?.send({ t: "req", op: "upd", a: { tid: id, patch } });
  },
  removeTopper(id) { return this.request("del", { tid: id }); },
  react(tid, type) {
    if (S.kind !== "party" || !S.room?.players?.[S.uid]) { toast("파티 멤버만 반응을 남길 수 있어요"); return Promise.resolve(); }
    return this.request("react", { tid, type });
  },
  reveal() { return this.request("reveal"); },
  setLook(patch) { if (this.role === "host") this.mutateRoom((r) => Object.assign(r.settings, patch)); },
  async resetAll() {
    if (this.role !== "host") return;
    for (const id of [...S.toppers.keys()]) UI.topperRemoved(id);
    S.toppers.clear(); S.cards.clear(); S.reactions.clear(); UI.reactionsChanged();
    this.broadcast({ t: "reset" });
    if (S.room.settings.mode === "party") this.mutateRoom((r) => { r.game = { status: "lobby", order: [], turn: 0, round: 1, rounds: r.settings.rounds, phase: "pick", pending: null, step: (r.game?.step || 0) + 1, revealAt: 0 }; });
    UI.refreshPanel(); this.persistSoon();
  },
  async finish() {
    if (this.role !== "host" || S.room?.status !== "open") return;
    this.mutateRoom((r) => { r.status = "finished"; r.finishedAt = Date.now(); if (r.game.status === "playing") r.game.status = "done"; });
  },
  async startGame() {
    if (this.role !== "host") return;
    const ids = Object.keys(S.room.players).filter((u) => this.isOnline(u));
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.mutateRoom((r) => { r.game = { status: "playing", order: ids, turn: 0, round: 1, rounds: r.settings.rounds, phase: "pick", pending: null, step: (r.game?.step || 0) + 1, revealAt: 0 }; });
  },
  async skipTurn() {
    if (this.role !== "host") return;
    const g = S.room.game;
    if (g.status !== "playing") return;
    if (g.pending && g.phase !== "reveal") this.hDelTopper(g.pending);
    this.mutateRoom((r) => { r.game = this.nextState(r.game, r.game.order, r.game.turn + 1); });
  },
  async kick(uid) {
    if (this.role !== "host" || uid === S.uid) return;
    const g = S.room.game;
    if (g.status === "playing" && g.order[g.turn] === uid && g.pending && g.phase !== "reveal") this.hDelTopper(g.pending);
    this.mutateRoom((r) => {
      delete r.players[uid];
      if (!r.banned.includes(uid)) r.banned.push(uid);
      const gg = r.game;
      if (gg.status === "playing" && gg.order.includes(uid)) {
        const idx = gg.order.indexOf(uid), order = gg.order.filter((u) => u !== uid);
        if (idx < gg.turn) r.game = { ...gg, order, turn: gg.turn - 1, step: gg.step + 1 };
        else if (idx > gg.turn) r.game = { ...gg, order, step: gg.step + 1 };
        else r.game = this.nextState(gg, order, gg.turn);
      }
    });
    for (const e of [...this.conns.values()]) if (e.uid === uid) { e.ch.send({ t: "kick" }); setTimeout(() => { try { e.conn.close(); } catch {} }, 500); }
  },
  isOnline(uid) {
    if (uid === S.uid && S.kind === "party") return this.live();
    return !!S.room?.players?.[uid]?.online;
  },
  async leave({ end = false } = {}) {
    this.leaving = true;
    if (this.role === "host") { this.persist(); if (end) { this.broadcast({ t: "bye" }); await sleep(500); } }
    this.stop();
  },
  // page is unloading (refresh or close): tell guests right away, synchronously
  notifyAway() {
    if (this.role !== "host") return;
    for (const e of this.conns.values()) { try { if (e.ready && e.conn.open) e.conn.send(JSON.stringify({ t: "away" })); } catch {} }
  },
  onVisible() {
    if (this.role === "guest" && !this.leaving) {
      if (this.status === "reconnecting") this.reconnectNow();
      else if (this.status === "connected" && Date.now() - this.lastHostMsg > 9000) { this.onHostLost("stale"); this.reconnectNow(); }
    }
    if (this.role === "host" && this.peer?.disconnected) this.onSignalLost();
  },
  stopNet() {
    clearInterval(this.loop); clearTimeout(this.retryTimer); clearTimeout(this.signalTimer);
    this.autoTimers.forEach(clearTimeout); this.autoTimers = [];
    this.dropHost();
    for (const e of this.conns.values()) { try { e.conn.close(); } catch {} }
    this.conns.clear();
    const p = this.peer; this.peer = null;
    try { p?.destroy(); } catch {}
    this.signalDown = false; this.connectReject = null;
  },
  stop() {
    clearTimeout(this.saveTimer);
    this.stopNet();
    this.role = null; this.status = "idle"; this.statusInfo = "";
  },

  // ---- local recovery (IndexedDB) ----
  persistSoon() { clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.persist(), 600); },
  persist() {
    clearTimeout(this.saveTimer);
    if (S.kind !== "party" || !S.roomId || !S.room || !this.role) return;
    const data = { role: this.role, name: S.name, room: S.room, toppers: [...S.toppers.values()], cards: Object.fromEntries(S.cards), reactions: [...S.reactions.values()], at: Date.now() };
    IDB.set("party:" + S.roomId, data).catch((e) => console.warn("local save failed", e));
    LS.set("hmoc:last", JSON.stringify({ code: S.roomId, name: S.name, roomName: S.room.name, role: this.role, at: Date.now() }));
    let rooms = {}; try { rooms = JSON.parse(LS.get("hmoc:rooms") || "{}"); } catch {}
    rooms[S.roomId] = Date.now(); LS.set("hmoc:rooms", JSON.stringify(rooms));
  },
};
async function pruneOldRooms() {
  let rooms = {}; try { rooms = JSON.parse(LS.get("hmoc:rooms") || "{}"); } catch {}
  const cut = Date.now() - 21 * 864e5;
  for (const [code, at] of Object.entries(rooms)) if (at < cut) { try { await IDB.del("party:" + code); } catch {} delete rooms[code]; }
  LS.set("hmoc:rooms", JSON.stringify(rooms));
}

// ---------------------------------------------------------------------
// NAVIGATION, MODALS, SMALL UI HELPERS
// ---------------------------------------------------------------------
let currentScreen = "cover";
function go(name) {
  const next = $(`#screen-${name}`), cur = $(`#screen-${currentScreen}`);
  if (!next) return;
  $("#page-bg").dataset.bg = next.dataset.bg;
  $("#btn-home").classList.toggle("hidden", name === "cover");
  if (name === currentScreen) { next.classList.add("is-active"); return; }
  Sound.play("flip");
  window.scrollTo({ top: 0, behavior: "instant" });
  if (cur) {
    cur.classList.remove("is-active"); cur.classList.add("page-out");
    setTimeout(() => cur.classList.remove("page-out"), 650);
  }
  next.classList.add("is-active", "page-in");
  setTimeout(() => next.classList.remove("page-in"), 650);
  currentScreen = name;
  if (name === "editor") requestAnimationFrame(fitEditorStage);
}
function setURL(params = {}) {
  const u = new URL(location.href); u.search = ""; u.hash = "";
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  try { history.replaceState(null, "", u); } catch {}
}
function linkFor(kind, code) { const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set(kind, code); return u.toString(); }
function openModal(id) { const m = $("#" + id); m.classList.remove("hidden"); m.classList.add("open"); applyCuts(m); }
function closeModal(id) { const m = $("#" + id); if (!m) return; m.classList.add("hidden"); m.classList.remove("open"); }
function confirmBox(title, text, yes = "응, 할래") {
  return new Promise((res) => {
    $("#confirm-title").textContent = title; $("#confirm-text").textContent = text; $("#confirm-yes").textContent = yes;
    openModal("modal-confirm");
    const done = (v) => { closeModal("modal-confirm"); $("#confirm-yes").onclick = $("#confirm-no").onclick = null; res(v); };
    $("#confirm-yes").onclick = () => done(true);
    $("#confirm-no").onclick = () => done(false);
  });
}
function showNetHelp(unsupported = false) {
  $("#setup-text").innerHTML = `
    ${unsupported ? '<p class="perm-note">이 브라우저에서는 P2P(WebRTC) 연결을 쓸 수 없어요. 최신 크롬·사파리·엣지·삼성 인터넷에서 열어 줘!</p>' : ""}
    <p><b>파티는 서버 없이 기기끼리 직접(P2P) 연결돼요.</b> 방장의 브라우저가 케이크를 보관하고 친구들에게 나눠 주는 역할을 해요.</p>
    <ol>
      <li>방장은 파티가 끝날 때까지 <b>창을 닫지 말아 줘</b>. (휴대폰이면 화면이 꺼지거나 다른 앱으로 가면 연결이 끊길 수 있어서 PC가 가장 안정적이에요)</li>
      <li>연결이 끊기면 친구 화면에서 <b>자동으로 다시 연결</b>을 시도해요. 방장이 새로고침해도 같은 방으로 다시 열려요.</li>
      <li>계속 연결이 안 되면 다른 네트워크(예: 와이파이 ↔ 모바일 데이터)로 바꿔 봐. 회사·학교 와이파이나 일부 통신망은 기기 간 직접 연결을 막아서 중계(TURN) 서버를 거쳐야 하는데, 무료 중계 서버는 느리거나 붐빌 수 있어요.</li>
    </ol>
    <p>자세한 내용은 <code>README.md</code>의 '연결이 안 될 때' 를 봐 줘 ✂</p>`;
  openModal("modal-setup");
}
function fitEditorStage() {
  const frame = $("#screen-editor .stage-frame"), st = $("#stage");
  if (!frame || !st || !frame.clientWidth) return;
  const main = frame.parentElement;
  const availW = main.clientWidth - (innerWidth <= 560 ? 20 : 32);
  const availH = innerWidth <= 980 ? Infinity : Math.max(420, innerHeight - 196);
  st.style.width = Math.floor(Math.min(availW, (availH * STAGE_W) / STAGE_H)) + "px";
}
function drawQR(canvas, text) {
  const qr = qrcode(0, "M"); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), size = canvas.width, cell = Math.floor(size / (n + 4)), off = Math.floor((size - cell * n) / 2);
  const g = canvas.getContext("2d");
  g.fillStyle = "#FFFDF6"; g.fillRect(0, 0, size, size); g.fillStyle = "#3B2219";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(off + c * cell, off + r * cell, cell, cell);
}

// swatch thumbnails ---------------------------------------------------
const thumbCache = new Map();
function cakeThumb(id) {
  const key = "cake:" + id; if (thumbCache.has(key)) return thumbCache.get(key);
  const C = CAKES.find((c) => c.id === id) || CAKES[0];
  const c = makeCanvas(116, 116), g = c.getContext("2d");
  g.fillStyle = "#FFF8EA"; g.fillRect(0, 0, 116, 116);
  g.fillStyle = C.sw; g.fillRect(24, 46, 68, 50);
  g.fillStyle = "#4FBF9F"; g.fillRect(24, 64, 68, 12);
  g.fillStyle = "#A8DCC8"; for (let x = 26; x < 92; x += 8) g.fillRect(x, 64, 4, 12);
  g.fillStyle = "#F9D3B4"; for (let x = 24; x <= 92; x += 11) { g.beginPath(); g.arc(x, 96, 7, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = C.sw; g.beginPath(); g.ellipse(58, 46, 36, 12, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.ellipse(52, 43, 20, 5, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#D9BE9A"; g.lineWidth = 3; g.lineCap = "round";
  for (const [x, a] of [[44, -0.25], [60, 0.05], [74, 0.3]]) { g.beginPath(); g.moveTo(x, 44); g.lineTo(x + Math.sin(a) * 30, 44 - Math.cos(a) * 30); g.stroke(); }
  multiplyPaper(g, 0, 0, 116, 116);
  const url = c.toDataURL(); thumbCache.set(key, url); return url;
}
function standThumb(id) {
  const key = "stand:" + id; if (thumbCache.has(key)) return thumbCache.get(key);
  const c = makeCanvas(116, 116), g = c.getContext("2d");
  g.fillStyle = "#FFF8EA"; g.fillRect(0, 0, 116, 116);
  if (id === "none") { g.strokeStyle = "#C9A9A0"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(36, 36); g.lineTo(80, 80); g.moveTo(80, 36); g.lineTo(36, 80); g.stroke(); }
  else {
    const fill = { doily: "#FFFFFF", plate: "#F4A6B8", mintplate: "#A8DCC8" }[id];
    g.fillStyle = "rgba(60,30,20,.15)"; g.beginPath(); g.ellipse(60, 66, 48, 20, 0, 0, Math.PI * 2); g.fill();
    scallopPath(g, 58, 60, 44, 18, id === "doily" ? 22 : 14, 0.08); g.fillStyle = fill; g.fill();
    g.strokeStyle = id === "plate" ? "#E8768F" : "rgba(180,150,130,.8)"; g.setLineDash([4, 3]); g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(58, 60, 34, 13, 0, 0, Math.PI * 2); g.stroke();
  }
  multiplyPaper(g, 0, 0, 116, 116);
  const url = c.toDataURL(); thumbCache.set(key, url); return url;
}
function renderSwatches(el, kind, value, onPick) {
  const list = kind === "cake" ? CAKES : kind === "stand" ? STANDS : BGS;
  el.innerHTML = list.map((it) => {
    let inner;
    if (kind === "bg") { const T = bgTile(it.id); inner = `<span class="sw-fill" style="background-color:${T.base};background-image:url(${T.url});background-size:${Math.round(T.size / 2.4)}px"></span>`; }
    else inner = `<img alt="" src="${kind === "cake" ? cakeThumb(it.id) : standThumb(it.id)}">`;
    return `<button type="button" class="swatch${it.id === value ? " is-on" : ""}" data-cut="btn" data-id="${it.id}" title="${it.label}">${inner}<span>${it.label}</span></button>`;
  }).join("");
  applyCuts(el);
  el.onclick = (e) => {
    const b = e.target.closest(".swatch"); if (!b) return;
    $$(".swatch", el).forEach((s) => s.classList.toggle("is-on", s === b));
    onPick(b.dataset.id);
  };
}

// ---------------------------------------------------------------------
// UI — reacts to model changes from Solo / Party
// ---------------------------------------------------------------------
const UI = {
  editorStage: null, finishStage: null, coverStage: null,
  memoId: null, memoTimer: null, finishShown: false, envState: null, pushers: new Map(),

  init() {
    this.editorStage = new CakeStage($("#stage"), {
      imageFor: cardImage,
      canEdit: (t) => canEdit(t),
      onSelect: (id) => this.select(id),
      onDrag: (id, p) => this.patchTopper(id, p, { fromStage: true }),
      onDragEnd: (id, p) => { this.patchTopper(id, p, { fromStage: true }); this.pusher(id).flush?.(); },
      onTapSelected: (id) => this.showMemo(id),
      onTapLocked: (id) => this.showMemo(id),
    });
    $("#stage-date").textContent = fmtDate().stamp;
    this.bindEditor();
    this.bindMemo();
    addEventListener("resize", () => fitEditorStage());
  },

  prepareEditor() {
    this.editorStage.clear(); this.finishStage?.clear();
    this.select(null); this.hideMemo(true); this.hideEnvelope();
    this.finishShown = false; this.envState = null;
    $("#turn-banner").classList.add("hidden");
  },

  // ---------- model events ----------
  async topperAdded(t, { fresh = false } = {}) {
    if (S.kind !== "solo" && !t.revealed) { this.updateEnvelope(); this.refreshPanel(); return; }
    if (fresh) {
      await Promise.race([ensureCard(t.id), sleep(4000)]);
      const cur = S.toppers.get(t.id); if (!cur) return;
      this.placeTopper(cur, { animate: true });
      setTimeout(() => { if (S.toppers.has(t.id)) this.showMemo(t.id, { auto: true }); }, 950);
    } else {
      this.placeTopper(t);
      ensureCard(t.id).then(() => { const cur = S.toppers.get(t.id); if (cur) this.placeTopper(cur); });
    }
    this.refreshPanel();
  },
  topperChanged(t, prev) {
    if (S.kind !== "solo" && !t.revealed) { this.updateEnvelope(); return; }
    if (prev && !prev.revealed && t.revealed) { this.revealSequence(t); return; }
    this.placeTopper(t);
    if (S.selected === t.id) this.syncControls();
  },
  topperRemoved(id) {
    this.editorStage.remove(id); this.finishStage?.remove(id);
    if (S.selected === id) this.select(null);
    if (this.memoId === id) this.hideMemo();
    this.refreshPanel();
  },
  placeTopper(t, opts = {}) {
    this.editorStage.upsert(t, opts);
    if (this.finishStage && (currentScreen === "finish" || S.kind === "view")) this.finishStage.upsert(t);
    this.updateBadge(t.id);
  },
  lookChanged() {
    this.editorStage.setLook(S.look);
    this.finishStage?.setLook(S.look);
    this.renderLookSwatches();
  },
  roomChanged(prev, r = S.room) {
    if (S.kind === "view") { if (currentScreen === "finish") this.renderFinishInfo(); return; }
    const party = S.kind === "party";
    $("#room-name").textContent = party ? r?.name || "PARTY" : S.name ? `${S.name}'s cake` : "MY CAKE";
    $("#btn-code").classList.toggle("hidden", !party);
    $("#room-code").textContent = party ? S.roomId : "";
    $("#mode-badge").classList.toggle("hidden", !party);
    if (party) $("#mode-badge").textContent = r.settings.mode === "party" ? `PARTY MODE · ${r.settings.rounds} ROUND` : `FREE MODE · ${r.settings.maxToppers}개씩`;
    $("#online-count").classList.toggle("hidden", !party);
    $("#tab-party").classList.toggle("hidden", !party);
    $("#btn-finish").classList.toggle("hidden", party && !isHost());
    $("#btn-reset").classList.toggle("hidden", party && !isHost());
    $("#btn-leave").textContent = isHost() ? "파티 끝내기" : "파티 나가기";
    if (!party && $(".tab.is-on")?.dataset.tab === "party") this.switchTab("topper");
    this.renderLookSwatches();
    this.renderTurnBanner(); this.renderGameBox(); this.renderGuests(); this.updateAddButton(); this.syncControls();
    if (party && r && (r.status === "finished" || r.game?.status === "done") && !this.finishShown) {
      this.finishShown = true;
      const justEnded = prev && prev.status === "open" && prev.game?.status !== "done";
      setTimeout(() => this.showFinish(), justEnded ? 2200 : 0);
    }
  },
  gameChanged(prev, g) {
    if (S.kind !== "party") return;
    this.renderTurnBanner(); this.renderGameBox(); this.updateAddButton(); this.renderGuests();
    if (g.phase === "ready" && g.status === "playing") this.updateEnvelope();
    else if (this.envState !== "opening") this.hideEnvelope();
    if (!prev) return;
    if (g.status === "playing" && prev.status !== "playing") { toast("파티 시작! ★ 차례대로 취향을 공개해요", { color: "#E8768F" }); Sound.play("tada"); }
    if (g.status === "playing" && g.phase === "pick" && (prev.turn !== g.turn || prev.round !== g.round || prev.status !== "playing") && g.order[g.turn] === S.uid) {
      setTimeout(() => { toast("★ YOUR TURN! ★ 사진을 골라 봉투에 넣어줘", { color: "#F2CC5B", ms: 3500 }); Sound.play("tada"); }, 600);
    }
    if (g.status === "done" && prev.status !== "done") { FX.rain(160); Sound.play("confetti"); }
  },
  reactionAdded(r) { this.editorStage.popReaction(r.topperId, r.type); if (r.uid !== S.uid) Sound.play("sticker"); },
  reactionsChanged() {
    for (const id of S.toppers.keys()) this.updateBadge(id);
    if (this.memoId) this.renderReactions();
    if (currentScreen === "finish") this.renderFinishInfo();
  },
  reactionCounts(topperId) {
    const counts = {}, mine = new Set();
    for (const r of S.reactions.values()) {
      if (r.topperId !== topperId) continue;
      counts[r.type] = (counts[r.type] || 0) + 1;
      if (r.uid === S.uid) mine.add(r.type);
    }
    return { counts, mine, total: Object.values(counts).reduce((a, b) => a + b, 0) };
  },
  updateBadge(id) {
    const n = S.kind === "solo" ? 0 : this.reactionCounts(id).total;
    this.editorStage.setBadge(id, n); this.finishStage?.setBadge(id, n);
  },
  kickedOut(msg) {
    Party.stop(); LS.remove("hmoc:last");
    setURL({}); closeModal("modal-add"); closeModal("modal-invite"); this.hideMemo(true);
    S.kind = null;
    go("cover"); renderResume();
    toast(msg, { color: "#D2484F", ms: 4500 });
  },

  netChanged() {
    const el = $("#net-banner"); if (!el) return;
    const st = Party.status, info = esc(Party.statusInfo || "");
    let html = "", cls = "";
    if (S.kind !== "party" || !Party.role) { el.classList.add("hidden"); }
    else if (Party.role === "host") {
      cls = Party.signalDown ? "warn" : "ok";
      html = Party.signalDown
        ? "⚠ 연결 서버가 잠시 끊겼어요. 이미 들어온 친구들은 계속 함께할 수 있고, 새 친구 입장은 다시 연결된 뒤에 돼요…"
        : `★ 내가 방장! 파티가 끝날 때까지 <b>이 창을 닫지 말아 줘</b> <button class="net-link" data-net="help">왜?</button>`;
    } else if (st === "connected") { cls = "ok"; html = `● 방장 <b>${esc(S.room?.hostName || "")}</b>님과 연결됨`; }
    else if (st === "connecting") { cls = "warn"; html = "방장에게 연결하는 중… ✂"; }
    else if (st === "reconnecting") { cls = "warn"; html = `⚠ 방장과 연결이 끊겼어요. 자동으로 다시 연결하는 중… <small>${info}</small> <button class="net-link" data-net="retry">지금 다시 연결</button><button class="net-link" data-net="leave">나가기</button>`; }
    else if (st === "ended") { cls = "err"; html = `${info || "파티 연결이 끝났어요."} 지금 보이는 케이크는 <b>SAVE</b> 탭에서 이미지로 저장할 수 있어요. <button class="net-link" data-net="retry">다시 연결 시도</button><button class="net-link" data-net="leave">나가기</button>`; }
    if (html) { el.innerHTML = html; el.className = "net-banner " + cls; }
    for (const t of S.toppers.values()) if (t.revealed && this.editorStage.items.has(t.id)) this.editorStage.upsert(t);
    this.updateAddButton(); this.syncControls(); this.renderGuests();
    if (this.memoId) this.renderReactions();
  },
  cardArrived(id) {
    const t = S.toppers.get(id);
    if (t && (t.revealed || S.kind === "solo") && this.editorStage.items.has(id)) this.placeTopper(t);
    if (S.selected === id) this.syncControls();
    if (this.envState === "ready") this.updateEnvelope();
  },

  // ---------- editor wiring ----------
  bindEditor() {
    $$(".tab").forEach((b) => b.addEventListener("click", () => this.switchTab(b.dataset.tab)));
    $("#btn-add").addEventListener("click", () => Add.open());
    $("#btn-finish").addEventListener("click", async () => {
      if (S.kind === "solo") return Solo.finish();
      if (!isHost()) return;
      const ok = await confirmBox("케이크 완성?", "FINISH 하면 편집이 끝나고 모두 완성 화면으로 이동해요. 이후에는 누구도 수정할 수 없어요.", "완성할래!");
      if (ok) Party.finish().catch((e) => Party.onError(e));
    });
    $("#btn-code").addEventListener("click", () => this.openInvite());
    $("#btn-invite").addEventListener("click", () => this.openInvite());
    $("#btn-reset").addEventListener("click", async () => {
      if (!isHost()) return toast("전체 초기화는 방장만 할 수 있어요");
      const ok = await confirmBox("전체 초기화?", "케이크 위 토퍼를 전부 빼고 처음부터 다시 꾸밀까? 되돌릴 수 없어요.", "전부 뺄래");
      if (!ok) return;
      veil(true, "토퍼 빼는 중…");
      try { await api().resetAll(); Sound.play("snip"); toast("깨끗한 케이크로 돌아왔어요"); } catch (e) { toast(netError(e)); } finally { veil(false); }
    });
    $("#btn-leave").addEventListener("click", () => leaveToCover());
    $("#net-banner").addEventListener("click", (e) => {
      const b = e.target.closest("[data-net]"); if (!b) return;
      if (b.dataset.net === "retry") Party.reconnectNow();
      else if (b.dataset.net === "leave") leaveToCover();
      else if (b.dataset.net === "help") showNetHelp();
    });
    $("#guest-list").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-kick]"); if (!b) return;
      const name = S.room?.players?.[b.dataset.kick]?.name || "친구";
      if (await confirmBox("내보내기?", `${name}님을 파티에서 내보낼까요? 다시 들어올 수 없어요.`, "내보낼래")) Party.kick(b.dataset.kick).catch((err) => Party.onError(err));
    });
    const gameClick = (e) => {
      if (e.target.closest("#btn-start, [data-act=start]")) Party.startGame().catch((err) => Party.onError(err));
      if (e.target.closest("#btn-skip")) Party.skipTurn().catch((err) => Party.onError(err));
    };
    $("#game-box").addEventListener("click", gameClick);
    $("#turn-banner").addEventListener("click", gameClick);
    $("#btn-reveal").addEventListener("click", () => {
      $("#btn-reveal").disabled = true;
      Party.reveal().catch((e) => { $("#btn-reveal").disabled = false; Party.onError(e); });
    });
    // topper controls
    const num = (id) => parseFloat($(id).value);
    $("#ctl-scale").addEventListener("input", () => this.patchSelected({ scale: num("#ctl-scale") }));
    $("#ctl-angle").addEventListener("input", () => this.patchSelected({ angle: num("#ctl-angle") }));
    $("#ctl-stick").addEventListener("input", () => this.patchSelected({ stick: num("#ctl-stick") }));
    $$("#ctl-scale, #ctl-angle, #ctl-stick").forEach((el) => el.addEventListener("change", () => S.selected && this.pusher(S.selected).flush?.()));
    $("#ctl-front").addEventListener("click", () => { const zs = [...S.toppers.values()].map((t) => t.z || 0); this.patchSelected({ z: Math.max(...zs) + 1 }, true); });
    $("#ctl-back").addEventListener("click", () => { const zs = [...S.toppers.values()].map((t) => t.z || 0); this.patchSelected({ z: Math.min(...zs) - 1 }, true); });
    $("#ctl-memo").addEventListener("click", () => S.selected && this.showMemo(S.selected));
    $("#ctl-delete").addEventListener("click", async () => {
      const id = S.selected, t = id && S.toppers.get(id); if (!t || !canEdit(t)) return;
      const name = S.cards.get(id)?.character || "이 토퍼";
      if (!(await confirmBox("토퍼 빼기?", `${name}를(을) 케이크에서 뺄까?`, "뺄래"))) return;
      try { await api().removeTopper(id); Sound.play("snip"); } catch (e) { toast(netError(e)); }
    });
    $$("[data-export]").forEach((b) => b.addEventListener("click", () => Exporter.run(b.dataset.export)));
  },
  switchTab(name) {
    $$(".tab").forEach((b) => b.classList.toggle("is-on", b.dataset.tab === name));
    $$(".tab-body").forEach((b) => b.classList.toggle("is-on", b.dataset.body === name));
  },
  renderLookSwatches() {
    const locked = S.kind === "party" && !isHost();
    const pickFn = (kind) => (id) => {
      if (locked) return toast("케이크 디자인은 방장만 바꿀 수 있어요");
      if (S.look[kind] === id) return;
      Sound.play("sticker");
      api().setLook({ [kind]: id });
    };
    renderSwatches($("#ed-cake"), "cake", S.look.cake, pickFn("cake"));
    renderSwatches($("#ed-stand"), "stand", S.look.stand, pickFn("stand"));
    renderSwatches($("#ed-bg"), "bg", S.look.bg, pickFn("bg"));
    $$("#ed-cake, #ed-stand, #ed-bg").forEach((el) => el.classList.toggle("locked", locked));
    $("#cake-perm").classList.toggle("hidden", !locked);
  },
  select(id) {
    S.selected = id;
    this.editorStage.select(id);
    if (id) { this.switchTab("topper"); Sound.play("click"); }
    this.syncControls();
  },
  syncControls() {
    const t = S.selected && S.toppers.get(S.selected);
    $("#topper-empty").classList.toggle("hidden", !!t);
    $("#topper-controls").classList.toggle("hidden", !t);
    if (!t) return;
    const card = S.cards.get(t.id);
    $("#sel-thumb").src = cardImage(t.id) || placeholderURL();
    $("#sel-name").textContent = card?.character || "???";
    $("#sel-by").textContent = `by ${t.ownerName || "?"}${card?.from ? " · " + card.from : ""}`;
    const editable = canEdit(t);
    for (const [sel, key] of [["#ctl-scale", "scale"], ["#ctl-angle", "angle"], ["#ctl-stick", "stick"]]) {
      const el = $(sel); el.disabled = !editable;
      if (document.activeElement !== el) el.value = t[key];
    }
    $$("#ctl-front, #ctl-back, #ctl-delete").forEach((b) => (b.disabled = !editable));
    $("#perm-note").classList.toggle("hidden", editable);
  },
  pusher(id) {
    if (!this.pushers.has(id)) {
      const fn = throttle(() => {
        const t = S.toppers.get(id); if (!t) return;
        if (S.kind === "solo") Solo.updateTopper(id, {});
        else if (S.kind === "party") Party.updateTopper(id, { x: t.x, y: t.y, angle: t.angle, scale: t.scale, stick: t.stick, z: t.z });
      }, 140);
      this.pushers.set(id, fn);
    }
    return this.pushers.get(id);
  },
  patchTopper(id, patch, { fromStage = false, flush = false } = {}) {
    const t = S.toppers.get(id); if (!t || !canEdit(t)) return;
    Object.assign(t, patch);
    if (!fromStage) this.editorStage.upsert(t);
    const p = this.pusher(id); p(); if (flush) p.flush();
  },
  patchSelected(patch, flush = false) { if (S.selected) this.patchTopper(S.selected, patch, { flush }); },

  updateAddButton() {
    const b = $("#btn-add");
    let ok = true, label = "ADD MY CRUSH";
    if (S.kind === "party" && S.room) {
      const r = S.room;
      if (!Party.live()) { ok = false; label = "연결 끊김…"; }
      else if (r.status !== "open") { ok = false; label = "완성된 케이크"; }
      else if (r.settings.mode === "party") {
        const g = r.game;
        ok = g.status === "playing" && g.order[g.turn] === S.uid && g.phase === "pick";
        label = ok ? "ADD MY CRUSH" : g.status === "playing" ? "기다리는 중…" : "파티 시작 전";
      } else {
        const mine = [...S.toppers.values()].filter((t) => t.owner === S.uid).length;
        ok = mine < r.settings.maxToppers;
        if (!ok) label = `다 꽂았어! (${mine}/${r.settings.maxToppers})`;
      }
    }
    b.disabled = !ok;
    b.innerHTML = `<svg class="ico"><use href="#i-plus"/></svg> ${esc(label)}`;
  },
  refreshPanel() { this.updateAddButton(); this.renderGameBox(); this.syncControls(); },

  renderTurnBanner() {
    const el = $("#turn-banner");
    if (!isPartyMode()) { el.classList.add("hidden"); return; }
    const r = S.room, g = r.game;
    const who = (uid) => `<span class="who" style="--tag:${tagColor(r.players?.[uid]?.color || 0)}">${esc(r.players?.[uid]?.name || "???")}</span>`;
    let html = "";
    if (g.status === "lobby") html = isHost() ? `<b>PARTY MODE</b> 친구들이 다 모이면 → <button class="btn paper small" data-cut="btn" data-act="start" style="--pc: var(--berry)">START ▶</button>` : `<b>PARTY MODE</b> 방장이 시작하면 한 명씩 차례로 취향을 공개해요`;
    else if (g.status === "playing") {
      const cur = g.order[g.turn], me = cur === S.uid, rd = `<b>ROUND ${g.round}/${g.rounds}</b>`;
      if (g.phase === "pick") html = me ? `${rd} ★ YOUR TURN! ★ 사진을 골라 봉투에 넣어줘` : `${rd} ${who(cur)} 님이 고르는 중… ✂`;
      else if (g.phase === "ready") html = me ? `${rd} 봉투 준비 완료! <b>HEAR ME OUT!</b> 을 눌러 공개해` : `${rd} ${who(cur)}의 봉투가 도착했어… 두근두근`;
      else html = `${rd} ${who(cur)}의 취향 공개!`;
    } else html = `<b>THE END</b> 모든 라운드 끝! 케이크 완성 ★`;
    el.innerHTML = html; el.classList.remove("hidden"); applyCuts(el);
  },
  renderGameBox() {
    const box = $("#game-box");
    if (S.kind !== "party" || !S.room) { box.innerHTML = ""; return; }
    const r = S.room, name = (u) => esc(r.players?.[u]?.name || "(나감)");
    if (r.settings.mode === "free") {
      const mine = [...S.toppers.values()].filter((t) => t.owner === S.uid).length;
      box.innerHTML = `<p><b>FREE MODE</b> · 다 같이 자유롭게!</p><p>내가 꽂은 토퍼: <b>${mine} / ${r.settings.maxToppers}</b></p>`;
      return;
    }
    const g = r.game;
    if (g.status === "lobby") box.innerHTML = `<p><b>PARTY MODE</b> · ${g.rounds}라운드</p><p>내 차례에 사진을 봉투에 넣고, <b>HEAR ME OUT!</b> 으로 다 같이 공개해요.</p>` +
      (isHost() ? `<button class="btn paper" data-cut="btn" id="btn-start" style="--pc: var(--berry)">START THE PARTY ▶</button>` : `<p>방장이 시작하길 기다리는 중…</p>`);
    else if (g.status === "playing") {
      const cur = g.order[g.turn];
      box.innerHTML = `<p><b>ROUND ${g.round} / ${g.rounds}</b></p><p>순서: ${g.order.map((u) => (u === cur ? `<b>▶ ${name(u)}</b>` : name(u))).join(" → ")}</p>` +
        (isHost() ? `<button class="btn paper small" data-cut="btn" id="btn-skip" style="--pc:#fff">차례 넘기기 ▶▶</button>` : "");
    } else box.innerHTML = `<p><b>THE END ★</b> 모든 라운드가 끝났어요!</p>`;
    applyCuts(box);
  },
  renderGuests() {
    if (S.kind !== "party" || !S.room) return;
    const r = S.room, ids = Object.keys(r.players || {}).sort((a, b) => (r.players[a].joinedAt || 0) - (r.players[b].joinedAt || 0));
    const online = ids.filter((u) => Party.isOnline(u)).length;
    $("#online-count").textContent = `♥ ${online} online · ${ids.length}/${r.settings.maxPlayers}`;
    $("#guest-count").textContent = `(${online} online / ${ids.length}명)`;
    const cur = r.game?.status === "playing" ? r.game.order[r.game.turn] : null;
    $("#guest-list").innerHTML = ids.map((u) => {
      const p = r.players[u];
      return `<li class="guest${Party.isOnline(u) ? " online" : ""}" style="--tag:${tagColor(p.color)}"><div><span class="hello">HELLO <small>my name is</small></span>
        <span class="nm"><i class="dot"></i>${u === r.hostUid ? '<svg class="ico"><use href="#i-crown"/></svg>' : ""}${esc(p.name)}${u === S.uid ? " <small>(나)</small>" : ""}${u === cur ? ' <span class="turn-mark">◀ NOW</span>' : ""}</span></div>
        ${isHost() && u !== S.uid ? `<button class="kick" data-kick="${u}">내보내기</button>` : ""}</li>`;
    }).join("");
  },

  // ---------- envelope (party mode) ----------
  updateEnvelope() {
    const g = S.room?.game;
    if (!isPartyMode() || !g || g.status !== "playing" || g.phase !== "ready") return;
    const cur = g.order[g.turn], me = cur === S.uid, p = S.room.players?.[cur] || {};
    const zone = $("#envelope-zone"), env = $("#envelope");
    if (this.envState !== "ready") {
      this.envState = "ready";
      zone.classList.remove("hidden"); env.classList.remove("open", "opening"); env.classList.add("shaking");
      Sound.play("rustle");
    }
    $("#env-name").textContent = p.name || "???";
    $("#env-name").style.setProperty("--tag", tagColor(p.color || 0));
    const img = $("#env-preview"), src = me ? cardImage(g.pending) : null;
    img.src = src || placeholderURL();
    $("#env-caption").textContent = me ? "봉투 준비 완료! 모두 보고 있을 때 눌러줘 ↓" : `${p.name || "친구"}의 취향이 봉투 안에… 두근두근`;
    $("#btn-reveal").classList.toggle("hidden", !me);
    $("#btn-reveal").disabled = false;
    applyCuts(zone);
  },
  hideEnvelope() { this.envState = null; $("#envelope-zone").classList.add("hidden"); $("#envelope").classList.remove("open", "opening", "shaking"); },
  async revealSequence(t) {
    const zone = $("#envelope-zone"), env = $("#envelope");
    this.envState = "opening";
    zone.classList.remove("hidden"); $("#btn-reveal").classList.add("hidden");
    $("#env-caption").textContent = "HEAR ME OUT…!";
    $("#env-name").textContent = t.ownerName || "";
    env.classList.remove("shaking", "open"); void env.offsetWidth; env.classList.add("opening");
    Sound.play("rustle");
    const cardP = ensureCard(t.id).then((c) => { if (c) $("#env-preview").src = cardImage(t.id); return c; });
    await sleep(950);
    env.classList.add("open");
    const r = $("#stage").getBoundingClientRect();
    FX.burst(r.left + r.width / 2, r.top + r.height * 0.2, 110, 1.1); Sound.play("confetti");
    await Promise.race([cardP, sleep(3500)]);
    await sleep(900);
    if (this.envState === "opening") this.hideEnvelope();
    const cur = S.toppers.get(t.id); if (!cur) return;
    this.placeTopper(cur, { animate: true });
    setTimeout(() => { if (S.toppers.has(t.id)) this.showMemo(t.id, { auto: true }); }, 950);
  },

  // ---------- invite ----------
  openInvite() {
    if (S.kind !== "party") return;
    const link = linkFor("room", S.roomId);
    $("#invite-code").textContent = S.roomId;
    $("#invite-link").value = link;
    drawQR($("#qr-canvas"), link);
    $("#btn-native-share").classList.toggle("hidden", !navigator.share);
    openModal("modal-invite");
  },

  // ---------- memo (HEAR ME OUT! note) ----------
  bindMemo() {
    $("#memo-close").addEventListener("click", () => this.hideMemo());
    $("#memo-layer").addEventListener("click", (e) => { if (e.target.id === "memo-layer") this.hideMemo(); });
    $("#memo").addEventListener("pointerenter", () => { if (this.memoTimer) { clearTimeout(this.memoTimer); this.memoTimer = null; } });
    $("#memo").addEventListener("pointerleave", () => { if (this.memoAuto && this.memoId) this.memoTimer = setTimeout(() => this.hideMemo(), 2500); });
    $("#memo-reactions").addEventListener("click", (e) => {
      const b = e.target.closest("[data-react]"); if (!b || !this.memoId) return;
      Sound.play("sticker");
      Party.react(this.memoId, b.dataset.react).catch((err) => Party.onError(err));
    });
  },
  showMemo(id, { auto = false } = {}) {
    const t = S.toppers.get(id); if (!t) return;
    const card = S.cards.get(id);
    if (!card) { ensureCard(id).then((c) => c && this.showMemo(id, { auto })); return; }
    this.memoId = id; this.memoAuto = auto;
    $("#memo-img").src = cardImage(id) || placeholderURL();
    $("#memo-character").textContent = card.character || "???";
    $("#memo-from").textContent = card.from || "—";
    $("#memo-by").textContent = card.addedBy || t.ownerName || "—";
    $("#memo-reason").textContent = card.reason || "일단 내 말을 들어봐...";
    $("#memo-quote").textContent = card.quote ? `“${card.quote}”` : "";
    this.renderReactions();
    const layer = $("#memo-layer"), memo = $("#memo");
    layer.classList.remove("hidden"); layer.classList.toggle("modal-like", !auto);
    memo.classList.remove("bye", "pop"); void memo.offsetWidth; memo.classList.add("pop");
    Sound.play(auto ? "sticker" : "click");
    clearTimeout(this.memoTimer); this.memoTimer = null;
    if (auto) this.memoTimer = setTimeout(() => this.hideMemo(), 5600);
  },
  renderReactions() {
    const wrap = $("#memo-reactions"), id = this.memoId;
    if (!id || S.kind === "solo") { wrap.classList.add("hidden"); return; }
    const { counts, mine } = this.reactionCounts(id);
    const canReact = S.kind === "party" && !!S.room?.players?.[S.uid] && Party.live();
    wrap.classList.remove("hidden");
    wrap.innerHTML = REACTIONS.map((R) => `<button class="react-btn${mine.has(R.id) ? " mine" : ""}" data-react="${R.id}" style="--rc:${R.color};--r:${R.r}deg"${canReact ? "" : " disabled"}>${R.label}<span class="cnt">${counts[R.id] || ""}</span></button>`).join("");
  },
  hideMemo(instant = false) {
    const layer = $("#memo-layer"), memo = $("#memo");
    clearTimeout(this.memoTimer); this.memoTimer = null; this.memoId = null;
    if (layer.classList.contains("hidden")) return;
    if (instant) { layer.classList.add("hidden"); return; }
    memo.classList.add("bye");
    setTimeout(() => { if (!this.memoId) { layer.classList.add("hidden"); memo.classList.remove("bye"); } }, 440);
  },

  // ---------- finish ----------
  showFinish() {
    if (!this.finishStage) this.finishStage = new CakeStage($("#finish-stage"), { readonly: true, imageFor: cardImage, onTapLocked: (id) => this.showMemo(id) });
    this.finishStage.clear(); this.finishStage.setLook(S.look);
    for (const t of S.toppers.values()) if (S.kind === "solo" || t.revealed) { this.finishStage.upsert(t); this.updateBadge(t.id); }
    this.hideMemo(true); closeModal("modal-add");
    this.renderFinishInfo();
    go("finish");
    if (S.kind !== "view") setTimeout(() => { FX.rain(170); Sound.play("confetti"); setTimeout(() => Sound.play("tada"), 250); }, 550);
  },
  topReacted() {
    let best = null;
    for (const t of S.toppers.values()) {
      if (S.kind !== "solo" && !t.revealed) continue;
      const n = this.reactionCounts(t.id).total;
      if (n && (!best || n > best.n)) best = { t, n };
    }
    return best;
  },
  renderFinishInfo() {
    const solo = S.kind === "solo", r = S.room;
    const title = $("#finish-title");
    title.dataset.text = solo ? "MY HMO CAKE" : "OUR HMO CAKE"; buildRansom(title);
    $("#finish-party").textContent = solo ? (S.name ? `${S.name}'s questionable crushes` : "my questionable crushes") : r?.name || "";
    const shown = [...S.toppers.values()].filter((t) => solo || t.revealed);
    let bakers;
    if (solo) bakers = [{ name: S.name || "me", color: 0 }];
    else {
      const map = new Map();
      for (const [u, p] of Object.entries(r?.players || {})) map.set(u, { name: p.name, color: p.color });
      for (const t of shown) if (!map.has(t.owner)) map.set(t.owner, { name: t.ownerName, color: t.color });
      bakers = [...map.values()];
    }
    $("#fin-bakers").innerHTML = bakers.map((b) => `<span class="chip-name" style="--tag:${tagColor(b.color || 0)}">${esc(b.name)}</span>`).join("");
    $("#fin-count").textContent = `${shown.length}개의 토퍼`;
    const d = r?.finishedAt ? new Date(r.finishedAt) : new Date();
    $("#fin-date").textContent = fmtDate(d).long;
    $("#finish-date").textContent = fmtDate(d).stamp;
    const top = solo ? null : this.topReacted();
    if (top) { const c = S.cards.get(top.t.id) || {}; $("#fin-top").innerHTML = `<b>${esc(c.character || "???")}</b>${c.from ? ` <small>(${esc(c.from)})</small>` : ""} · by ${esc(top.t.ownerName || "")} · ♥ ${top.n}`; }
    else $("#fin-top").textContent = solo ? "전부 다 내 최애 ♡" : "아직 반응이 없어요";
    $("#view-stamp").classList.toggle("hidden", S.kind !== "view");
    $("#btn-back-edit").classList.toggle("hidden", !solo);
    $("#btn-share-link").classList.toggle("hidden", solo);
    $("#btn-share-link").textContent = "감상 링크 복사 🔗";
    $("#btn-new-cake").textContent = S.kind === "view" ? "나도 케이크 만들기 ★" : "새 케이크 만들기 ★";
    applyCuts($("#screen-finish"));
  },
};

// ---------------------------------------------------------------------
// ADD A TOPPER — upload / URL / paste → bg removal → paper cut-out → HEAR ME OUT!
// ---------------------------------------------------------------------
const Add = {
  src: null, processed: null, cutout: null, opt: null, info: null, busy: false, seed: 0,
  msg(text, err = false) { const m = $("#proc-msg"); m.textContent = text; m.classList.toggle("err", err); },
  open() {
    if ($("#btn-add").disabled) return;
    this.src = this.processed = this.cutout = null; this.opt = null; this.busy = false;
    $("#add-form").reset();
    $("#preview-box").classList.add("hidden");
    $(".src-tabs").classList.remove("hidden");
    this.showSrc("file");
    const by = $("#add-form [name=addedBy]");
    by.value = S.name || LS.get("hmoc:name") || "";
    by.disabled = S.kind === "party";
    $("#add-msg").textContent = "";
    $("#btn-hmo").textContent = isPartyMode() ? "SEAL IT ✉" : "HEAR ME OUT!";
    $("#btn-hmo").disabled = false;
    openModal("modal-add");
  },
  showSrc(kind) {
    $$(".src-tab").forEach((b) => b.classList.toggle("is-on", b.dataset.src === kind));
    $$(".src-body").forEach((b) => b.classList.toggle("hidden", b.dataset.srcbody !== kind));
  },
  async useBlob(blob) {
    if (!blob || !(blob.type || "").startsWith("image/")) { this.msgTop("이미지 파일만 올릴 수 있어요"); return; }
    try { const c = await blobToCanvas(blob, 1400); await this.setSource(c); }
    catch (e) { console.warn(e); this.msgTop("이 이미지는 열 수 없어요. 다른 형식(JPG/PNG)으로 시도해 줘!"); }
  },
  msgTop(t) { $("#add-msg").textContent = t; },
  async setSource(c) {
    this.src = c; this.seed = Math.random(); this.info = alphaInfo(c);
    $$(".src-body").forEach((b) => b.classList.add("hidden")); $(".src-tabs").classList.add("hidden");
    $("#preview-box").classList.remove("hidden");
    $('[data-bgopt="alpha"]').classList.toggle("hidden", !this.info.hasAlpha);
    $("#add-msg").textContent = "";
    if (this.info.hasAlpha) { await this.apply("alpha"); this.msg("투명 PNG 그대로 종이 테두리를 오렸어요 ✂"); }
    else if (borderStats(c).spread < 24) await this.apply("simple", { auto: true });
    else { await this.apply("original"); this.msg("배경까지 지우려면 ✂ AI 배경 지우기 (처음 한 번 약 40MB 모델을 내려받아요)"); }
    $("#add-form [name=character]").focus({ preventScroll: true });
  },
  markChips() { $$("#bg-opts .chip").forEach((b) => { b.classList.toggle("is-on", b.dataset.bgopt === this.opt); b.disabled = this.busy; }); },
  async apply(opt, { auto = false } = {}) {
    if (!this.src) return;
    this.opt = opt; this.busy = true; this.markChips();
    try {
      if (opt === "ai") {
        this.msg("✂ AI 가위 준비 중…");
        Sound.play("snip");
        this.processed = await removeBgAI(this.src, (key, cur, total) => {
          if (total) this.msg(`✂ AI 가위 준비 중… ${Math.round((cur / total) * 100)}%`);
        });
        this.msg("배경을 오려냈어요! ✂");
      } else if (opt === "simple") {
        const r = removeBgSimple(this.src);
        if (r.ratio < 0.03 || r.ratio > 0.9) {
          this.processed = this.src; this.opt = "original";
          if (!auto) this.msg("단색 배경을 찾지 못했어요. AI 배경 지우기를 써 보거나 원본 그대로 써줘!", true);
        } else { this.processed = r.canvas; this.msg(auto ? "단색 배경을 자동으로 지웠어요 ✂ (마음에 안 들면 '원본 그대로')" : "단색 배경을 지웠어요 ✂"); }
      } else {
        this.processed = this.src;
        if (opt === "original" && !auto) this.msg("사진 모양 그대로 네모나게 오렸어요 ✂");
      }
      this.cutout = makeCutout(this.processed, this.seed);
      Sound.play("snip");
    } catch (e) {
      console.warn(e);
      this.processed = this.src; this.opt = this.info?.hasAlpha ? "alpha" : "original";
      this.cutout = makeCutout(this.src, this.seed);
      this.msg("배경 제거에 실패했어요 😢 '원본 그대로'를 쓰거나, 배경을 지운 투명 PNG를 직접 올려줘!", true);
    }
    this.busy = false; this.markChips();
    const box = $("#preview-canvas"); box.innerHTML = ""; box.append(this.cutout);
  },
  async fromURL(url) {
    url = (url || "").trim();
    if (!/^https?:\/\//i.test(url)) { this.msgTop("http(s):// 로 시작하는 이미지 주소를 넣어줘"); return; }
    this.msgTop("불러오는 중…");
    try {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) throw new Error("http " + res.status);
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) throw new Error("not image");
      await this.useBlob(blob);
    } catch {
      try {
        const im = await loadImg(url, true);
        const c = imageToCanvas(im, 1400);
        c.getContext("2d").getImageData(0, 0, 1, 1);
        await this.setSource(c);
      } catch {
        this.msgTop("이 주소의 이미지는 그 사이트의 보안 설정(CORS) 때문에 가져올 수 없어요. 이미지를 기기에 저장한 뒤 UPLOAD 탭에서 올려줘!");
      }
    }
  },
  async fromClipboard() {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const type = it.types.find((t) => t.startsWith("image/"));
        if (type) { await this.useBlob(await it.getType(type)); return; }
      }
      this.msgTop("클립보드에 이미지가 없어요. 이미지를 복사한 뒤 다시 눌러줘!");
    } catch { this.msgTop("브라우저가 클립보드 접근을 막았어요. Ctrl/⌘ + V 로 바로 붙여넣어 줘!"); }
  },
  async submit(e) {
    e.preventDefault();
    if (this.busy) return;
    if (!this.cutout) { this.msgTop("사진을 먼저 골라줘!"); return; }
    const fd = new FormData($("#add-form"));
    const character = String(fd.get("character") || "").trim();
    if (!character) { this.msgTop("캐릭터/인물 이름을 적어줘!"); return; }
    const addedBy = S.kind === "party" ? S.name : String(fd.get("addedBy") || "").trim() || S.name || "me";
    this.busy = true; $("#btn-hmo").disabled = true; this.msgTop("");
    try {
      const { url, ar } = exportCutout(this.cutout);
      const card = { image: url, character, from: String(fd.get("from") || "").trim(), addedBy, reason: String(fd.get("reason") || "").trim(), quote: String(fd.get("quote") || "").trim() };
      const place = autoPlacement([...S.toppers.values()], ar);
      await api().addTopper(card, place);
      closeModal("modal-add");
      if (isPartyMode()) toast("봉투에 넣었어! ✉ 모두 보고 있을 때 HEAR ME OUT! 으로 공개해", { ms: 4200 });
      if (S.kind === "solo") UI.roomChanged();
    } catch (err) {
      console.warn(err);
      this.msgTop(netError(err));
    } finally { this.busy = false; $("#btn-hmo").disabled = false; }
  },
  bind() {
    $$(".src-tab").forEach((b) => b.addEventListener("click", () => this.showSrc(b.dataset.src)));
    $("#file-input").addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) this.useBlob(f); });
    const dz = $("#dropzone");
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("drag"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("drag")));
    dz.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) this.useBlob(f); });
    $("#btn-url").addEventListener("click", () => this.fromURL($("#url-input").value));
    $("#url-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); this.fromURL(e.target.value); } });
    $("#btn-paste").addEventListener("click", () => this.fromClipboard());
    document.addEventListener("paste", (e) => {
      if ($("#modal-add").classList.contains("hidden")) return;
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
      if (f) { e.preventDefault(); this.useBlob(f); }
    });
    $("#bg-opts").addEventListener("click", (e) => { const b = e.target.closest("[data-bgopt]"); if (b && !this.busy) this.apply(b.dataset.bgopt); });
    $("#btn-change-photo").addEventListener("click", () => { this.src = this.cutout = null; $("#preview-box").classList.add("hidden"); $(".src-tabs").classList.remove("hidden"); this.showSrc("file"); });
    $("#add-form").addEventListener("submit", (e) => this.submit(e));
  },
};

// ---------------------------------------------------------------------
// EXPORT — high-res PNG, transparent PNG, Instagram story / feed posters
// (drawn fresh on canvas, so no edit buttons or UI ever appear in them)
// ---------------------------------------------------------------------
function drawRansom(g, text, cx, top, size) {
  let y = top;
  for (const line of ransomLayout(text)) {
    const items = line.map((L) => {
      if (!L.st) return { gap: true, w: size * 0.3 };
      const F = RANSOM_FONT[L.st.f], fs = size * L.scale * (F.k || 1);
      const font = `${F.it ? "italic " : ""}${F.w} ${fs.toFixed(1)}px ${F.fam}`;
      g.font = font;
      const tw = g.measureText(L.ch).width, pad = fs * 0.15;
      return { L, fs, font, w: tw + pad * 2, h: fs * 1.14 };
    });
    const total = items.reduce((s, i) => s + i.w, 0) + (items.length - 1) * 3;
    const lineH = Math.max(...items.map((i) => i.h || 0));
    let x = cx - total / 2;
    for (const it of items) {
      if (it.gap) { x += it.w + 3; continue; }
      const { L } = it, J = L.jag.map(Number), w = it.w, h = it.h;
      g.save(); g.translate(x + w / 2, y + lineH / 2 + L.dy); g.rotate((L.rot * Math.PI) / 180);
      const P = (px, py) => [-w / 2 + (w * px) / 100, -h / 2 + (h * py) / 100];
      const pts = [P(J[0], J[1]), P(50, 0), P(100 - J[2], J[3]), P(100, 50), P(100 - J[4], 100 - J[5]), P(50, 100), P(J[6], 100 - J[7]), P(0, 50)];
      g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath();
      g.shadowColor = "rgba(59,34,25,.28)"; g.shadowOffsetX = size * 0.03; g.shadowOffsetY = size * 0.045;
      g.fillStyle = L.st.bg; g.fill(); g.shadowColor = "transparent";
      g.fillStyle = L.st.c; g.font = it.font; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(L.ch, 0, it.fs * 0.06);
      g.restore();
      x += w + 3;
    }
    y += lineH * 1.06;
  }
  return y;
}
function wrapText(g, text, maxW) {
  const words = String(text).split(/(\s+)/), lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur + w;
    if (g.measureText(test).width <= maxW || !cur.trim()) cur = test;
    else { lines.push(cur.trim()); cur = w.trimStart(); }
    while (g.measureText(cur).width > maxW && cur.length > 1) {   // long words / Hangul without spaces
      let i = cur.length; while (i > 1 && g.measureText(cur.slice(0, i)).width > maxW) i--;
      lines.push(cur.slice(0, i)); cur = cur.slice(i);
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}
function drawWoodStick(g, x, y, w, h) {
  g.fillStyle = "#DCC29F"; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, [w / 2, w / 2, 2, 2]) : g.rect(x, y, w, h); g.fill();
  g.fillStyle = "rgba(150,110,70,.45)"; g.fillRect(x, y + 4, w * 0.2, h - 4);
  g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x + w * 0.68, y + 4, w * 0.14, h - 4);
  g.fillStyle = "rgba(140,95,60,.35)"; g.beginPath(); g.ellipse(x + w / 2, y + h * 0.46, w * 0.32, 3, 0, 0, Math.PI * 2); g.fill();
}
const Exporter = {
  imgs: new Map(),
  async fonts() {
    try {
      await Promise.race([
        Promise.all(['400 40px "Abril Fatface"', '400 40px "Rubik Mono One"', '400 40px "Bagel Fat One"', "700 40px Caveat", '700 40px "Courier Prime"', "700 40px Gaegu", "400 40px Gaegu"].map((f) => document.fonts.load(f, "AB가나"))),
        sleep(3500),
      ]);
    } catch {}
  },
  async topperImg(id) {
    const src = cardImage(id) || placeholderURL();
    if (this.imgs.has(src)) return this.imgs.get(src);
    let im;
    try { im = await loadImg(src, /^https?:/i.test(src)); } catch { im = await loadImg(placeholderURL()); }
    this.imgs.set(src, im);
    return im;
  },
  visible() { return [...S.toppers.values()].filter((t) => S.kind === "solo" || t.revealed).sort((a, b) => (a.z || 0) - (b.z || 0)); },
  bounds(list) {
    const stand = S.look.stand !== "none";
    let x0 = stand ? STAND_BOX.x + 30 : CAKE_X + 30 * CAKE_K, x1 = stand ? STAND_BOX.x + STAND_BOX.w - 30 : CAKE_X + 1080 * CAKE_K;
    let y0 = CAKE_Y + 360 * CAKE_K, y1 = stand ? STAND_BOX.y + STAND_BOX.h - 8 : CAKE_Y + 1392 * CAKE_K;
    for (const t of list) { const b = topperBounds(t); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }
    return { x: x0 - 16, y: y0 - 16, w: x1 - x0 + 32, h: y1 - y0 + 24 };
  },
  async drawScene(g, list, k = 1) {
    const sc = standCanvas(S.look.stand);
    if (sc) g.drawImage(sc.canvas, STAND_BOX.x, STAND_BOX.y, STAND_BOX.w, STAND_BOX.h);
    g.drawImage(cakeCanvas(S.look.cake) || TEX.cake, CAKE_X, CAKE_Y, CAKE_W, CAKE_H);
    for (const t of list) {
      const img = await this.topperImg(t.id), { w, h } = topperSize(t);
      g.save(); g.translate(t.x, t.y); g.rotate(((t.angle || 0) * Math.PI) / 180);
      g.fillStyle = "rgba(40,18,10,.38)"; g.beginPath(); g.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2); g.fill();
      const sh = t.stick + h * 0.45; drawWoodStick(g, -5, -sh, 10, sh);
      g.shadowColor = "rgba(50,25,15,.26)"; g.shadowBlur = 10 * k; g.shadowOffsetX = 2 * k; g.shadowOffsetY = 7 * k;
      g.drawImage(img, -w / 2, -t.stick - h, w, h);
      g.restore();
    }
  },
  async cakePNG(withBg) {
    const list = this.visible(), b = this.bounds(list);
    const R = withBg ? { x: Math.min(0, b.x), y: Math.min(0, b.y), x1: Math.max(STAGE_W, b.x + b.w), y1: Math.max(STAGE_H, b.y + b.h) } : { x: b.x, y: b.y, x1: b.x + b.w, y1: b.y + b.h };
    const k = 2, c = makeCanvas((R.x1 - R.x) * k, (R.y1 - R.y) * k), g = c.getContext("2d");
    g.scale(k, k); g.translate(-R.x, -R.y);
    if (withBg) fillBackground(g, S.look.bg, R.x, R.y, R.x1 - R.x, R.y1 - R.y);
    await this.drawScene(g, list, k);
    return c;
  },
  info() {
    const solo = S.kind === "solo", r = S.room;
    const shown = this.visible();
    let bakers;
    if (solo) bakers = [S.name || "me"];
    else { const set = new Set(Object.values(r?.players || {}).map((p) => p.name)); shown.forEach((t) => set.add(t.ownerName)); bakers = [...set].filter(Boolean); }
    const top = solo ? null : UI.topReacted();
    const tc = top ? S.cards.get(top.t.id) || {} : null;
    return {
      party: solo ? (S.name ? `${S.name}'s questionable crushes` : "my questionable crushes") : r?.name || "",
      bakers, count: shown.length, date: fmtDate(r?.finishedAt ? new Date(r.finishedAt) : new Date()),
      top: top ? { text: `${tc.character || "???"}${tc.from ? ` (${tc.from})` : ""}`, n: top.n } : null,
    };
  },
  paperCard(g, x, y, w, h, seed, fill = "#FFFBF0") {
    g.save(); g.shadowColor = "rgba(59,34,25,.3)"; g.shadowOffsetX = 5; g.shadowOffsetY = 12; g.shadowBlur = 20;
    jaggedRectPath(g, x, y, w, h, mulberry32(seed)); g.fillStyle = fill; g.fill(); g.restore();
    g.save(); jaggedRectPath(g, x, y, w, h, mulberry32(seed)); g.clip(); multiplyPaper(g, x, y, w, h); g.restore();
  },
  lace(g, x, y, w, flip = false) {
    g.save(); g.translate(0, y); if (flip) g.scale(1, -1);
    for (let cx = x + 12; cx < x + w - 6; cx += 24) {
      g.fillStyle = "#FFFDF6"; g.strokeStyle = "rgba(190,140,120,.45)"; g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx, 0, 12, 0, Math.PI); g.fill(); g.stroke();
      g.fillStyle = "rgba(232,118,143,.55)"; g.beginPath(); g.arc(cx, 4, 2.4, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  },
  tape(g, x, y, w, h, rot, color) {
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = 0.82; g.fillStyle = color;
    g.beginPath(); g.moveTo(-w / 2, -h / 2);
    for (let i = 0; i <= 6; i++) g.lineTo(-w / 2 + (w * i) / 6, -h / 2 + (i % 2 ? 3 : 0));
    for (let i = 0; i <= 4; i++) g.lineTo(w / 2 - (i % 2 ? 3 : 0), -h / 2 + (h * i) / 4);
    for (let i = 6; i >= 0; i--) g.lineTo(-w / 2 + (w * i) / 6, h / 2 - (i % 2 ? 3 : 0));
    for (let i = 4; i >= 0; i--) g.lineTo(-w / 2 + (i % 2 ? 3 : 0), -h / 2 + (h * i) / 4);
    g.closePath(); g.fill();
    g.globalAlpha = 0.45; g.fillStyle = "#fff"; for (let i = -w / 2 + 6; i < w / 2; i += 16) g.fillRect(i, -h / 2, 7, h);
    g.restore();
  },
  stamp(g, text, x, y, size) {
    g.save(); g.font = `700 ${size}px "Courier Prime", monospace`; g.textAlign = "right"; g.textBaseline = "alphabetic";
    g.shadowColor = "rgba(255,110,0,.85)"; g.shadowBlur = size * 0.35; g.fillStyle = "#FF8A1E";
    g.fillText(text.split("").join(String.fromCharCode(8202)), x, y); g.shadowBlur = size * 0.12; g.fillText(text.split("").join(String.fromCharCode(8202)), x, y);
    g.restore();
  },
  async poster(W, H) {
    await this.fonts();
    const story = H / W > 1.6, I = this.info();
    const c = makeCanvas(W, H), g = c.getContext("2d");
    fillBackground(g, S.look.bg, 0, 0, W, H, 1.35);
    const card = story ? { x: 54, y: 118, w: W - 108, h: H - 236 } : { x: 38, y: 38, w: W - 76, h: H - 76 };
    this.paperCard(g, card.x, card.y, card.w, card.h, 11);
    this.lace(g, card.x + 8, card.y + 2, card.w - 16);
    this.lace(g, card.x + 8, card.y + card.h - 2, card.w - 16, true);
    g.save(); g.strokeStyle = "rgba(232,118,143,.8)"; g.setLineDash([16, 11]); g.lineWidth = 4;
    g.strokeRect(card.x + 24, card.y + 30, card.w - 48, card.h - 60); g.restore();
    this.tape(g, card.x + 40, card.y + 8, 150, 40, -0.5, "#A8DCC8");
    this.tape(g, card.x + card.w - 40, card.y + 8, 150, 40, 0.5, "#F4A6B8");

    // title + party name
    let y = drawRansom(g, story ? "HEAR ME OUT|CAKE" : "HEAR ME OUT CAKE", W / 2, card.y + (story ? 70 : 54), story ? 96 : 62);
    g.font = `700 ${story ? 54 : 42}px Caveat, Gaegu, cursive`; g.fillStyle = "#E8768F"; g.textAlign = "center"; g.textBaseline = "top";
    g.fillText(I.party, W / 2, y + (story ? 6 : 0));
    y += story ? 76 : 54;

    // cake
    const infoH = story ? 330 : 190;
    const box = { x: card.x + 40, y, w: card.w - 80, h: card.y + card.h - 44 - infoH - y };
    const list = this.visible(), b = this.bounds(list);
    const k = Math.min(box.w / b.w, box.h / b.h);
    const sx = box.x + (box.w - b.w * k) / 2, sy = box.y + (box.h - b.h * k);
    g.save(); g.translate(sx, sy); g.scale(k, k); g.translate(-b.x, -b.y);
    await this.drawScene(g, list, k);
    g.restore();
    this.stamp(g, I.date.stamp, box.x + box.w - 24, box.y + box.h - (story ? 26 : 18), story ? 44 : 36);

    // info note (lined memo paper)
    const nx = card.x + (story ? 70 : 56), ny = card.y + card.h - 40 - infoH, nw = card.w - (story ? 140 : 112), nh = infoH - 6;
    g.save(); g.translate(nx + nw / 2, ny + nh / 2); g.rotate(-0.018); g.translate(-nw / 2, -nh / 2);
    this.paperCard(g, 0, 0, nw, nh, 23, "#FFFEF6");
    g.save(); jaggedRectPath(g, 0, 0, nw, nh, mulberry32(23)); g.clip();
    g.strokeStyle = "rgba(232,118,143,.35)"; g.lineWidth = 2;
    const lh = story ? 62 : 44;
    for (let ly = lh + 6; ly < nh; ly += lh) { g.beginPath(); g.moveTo(0, ly); g.lineTo(nw, ly); g.stroke(); }
    g.restore();
    const rows = [["BAKERS", I.bakers.join(", ")], ["TOPPERS", `${I.count}`], ["MOST REACTED", I.top ? `${I.top.text}  ♥ ${I.top.n}` : S.kind === "solo" ? "전부 다 내 최애 ♡" : "—"]];
    if (!story) rows.splice(1, 1, ["TOPPERS · DATE", `${I.count} · ${I.date.long}`]);
    else rows.push(["DATE", I.date.long]);
    let ry = story ? 20 : 12;
    for (const [lab, val] of rows) {
      g.font = `700 ${story ? 22 : 18}px "Courier Prime", monospace`; g.fillStyle = "#6E4A3C"; g.textAlign = "left"; g.textBaseline = "alphabetic";
      g.fillText(lab, 26, ry + lh * 0.62);
      const lw = g.measureText(lab).width + 18;
      g.font = `700 ${story ? 36 : 28}px Gaegu, Caveat, cursive`; g.fillStyle = "#4A2518";
      const lines = wrapText(g, val, nw - 52 - lw).slice(0, 1);
      g.fillText(lines[0] + (wrapText(g, val, nw - 52 - lw).length > 1 ? "…" : ""), 26 + lw, ry + lh * 0.66);
      ry += lh;
    }
    g.restore();

    // stickers
    const st = story
      ? [["star", 128, 196, 84, "#F2CC5B", -0.2], ["heart", W - 120, 300, 74, "#E8768F", 0.25], ["gem", 110, H - 470, 62, "#9B84C9", -0.1], ["sparkle", W - 104, 760, 58, "#7FCFB4", 0.2], ["heart", W / 2 + 330, H - 150, 46, "#F4A6B8", -0.3]]
      : [["star", 92, 104, 64, "#F2CC5B", -0.2], ["heart", W - 92, 220, 56, "#E8768F", 0.25], ["gem", 80, H - 250, 50, "#9B84C9", -0.1], ["sparkle", W - 80, 560, 46, "#7FCFB4", 0.2]];
    for (const [type, x, yy, s, col, rot] of st) drawSticker(g, type, x, yy, s, col, rot);

    if (story) {
      g.font = '700 26px "Courier Prime", monospace'; g.textAlign = "center"; g.textBaseline = "middle";
      const foot = "hear me out cake · everyone has a questionable crush.";
      const fw = g.measureText(foot).width + 30;
      g.fillStyle = "rgba(255,253,246,.92)"; g.fillRect(W / 2 - fw / 2, H - 82, fw, 40);
      g.fillStyle = "#6E4A3C"; g.fillText(foot, W / 2, H - 61);
    }
    return c;
  },
  async download(c, name) {
    const blob = await canvasToBlob(c, "image/png");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async run(kind) {
    if (!S.kind) return;
    veil(true, "케이크 굽는 중… ✂");
    try {
      await this.fonts();
      let c;
      if (kind === "bg") c = await this.cakePNG(true);
      else if (kind === "transparent") c = await this.cakePNG(false);
      else if (kind === "story") c = await this.poster(1080, 1920);
      else c = await this.poster(1080, 1350);
      const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
      await this.download(c, `hear-me-out-cake-${kind}-${stamp}.png`);
      Sound.play("pop"); toast("저장했어요! ★", { color: "#4FBF9F" });
    } catch (e) {
      console.error(e);
      toast(e?.name === "SecurityError" ? "이미지 보안(CORS) 설정 때문에 저장하지 못했어요. README의 'Storage CORS 설정'을 확인해 줘." : "저장하지 못했어요: " + (e?.message || e), { color: "#D2484F", ms: 5000 });
    } finally { veil(false); }
  },
};

// ---------------------------------------------------------------------
// COVER, FORMS, ROUTING, BOOT
// ---------------------------------------------------------------------
function demoArt(kind) {
  const c = makeCanvas(300, 340), g = c.getContext("2d");
  g.textAlign = "center"; g.textBaseline = "middle";
  if (kind === "mystery") {
    g.fillStyle = "#9B84C9";
    g.beginPath(); g.arc(150, 112, 74, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(22, 340); g.bezierCurveTo(30, 228, 92, 200, 150, 200); g.bezierCurveTo(208, 200, 270, 228, 278, 340); g.closePath(); g.fill();
    g.fillStyle = "#FFF8E8"; g.font = '400 118px "Abril Fatface", Georgia, serif'; g.fillText("?", 150, 120);
  } else if (kind === "heart") {
    g.save(); g.translate(150, 170); g.scale(2.9, 2.9); g.translate(-50, -50); g.fillStyle = "#E8768F"; g.fill(new Path2D(STICKER_PATHS.heart)); g.restore();
    g.fillStyle = "#fff"; g.font = '400 40px "Rubik Mono One", sans-serif'; g.fillText("XOXO", 150, 150);
  } else if (kind === "star") {
    g.save(); g.translate(150, 170); g.scale(3, 3); g.translate(-50, -50); g.fillStyle = "#F2CC5B"; g.fill(new Path2D(STICKER_PATHS.star)); g.restore();
    g.fillStyle = "#6B3A2A"; g.font = '400 70px "Abril Fatface", Georgia, serif'; g.fillText("#1", 150, 182);
  } else {
    g.fillStyle = "#A8DCC8";
    g.beginPath(); g.ellipse(150, 150, 140, 110, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(90, 230); g.lineTo(60, 320); g.lineTo(150, 248); g.fill();
    g.fillStyle = "#3B2219"; g.font = '400 50px "Bagel Fat One", "Rubik Mono One", sans-serif';
    g.fillText("HEAR", 150, 118); g.fillText("ME OUT", 150, 178);
  }
  return c;
}
async function initCover() {
  const demo = new Map();
  UI.coverStage = new CakeStage($("#cover-stage"), {
    readonly: true, imageFor: (id) => demo.get(id),
    onTapLocked: (id) => { const it = UI.coverStage.items.get(id); if (!it) return; it.el.classList.remove("shake"); void it.el.offsetWidth; it.el.classList.add("shake"); Sound.play("sticker"); },
  });
  UI.coverStage.setLook({ cake: "choco", stand: "doily", bg: "rose" });
  try { await Promise.race([document.fonts.ready, sleep(1600)]); await Exporter.fonts(); } catch {}
  const plan = [
    ["mystery", { x: SURF.cx - 150, y: SURF.cy - 22, angle: -13, stick: 300, scale: 1.0 }],
    ["bubble", { x: SURF.cx + 30, y: SURF.cy - 46, angle: 3, stick: 400, scale: 1.08 }],
    ["star", { x: SURF.cx + 175, y: SURF.cy + 8, angle: 15, stick: 250, scale: 0.86 }],
    ["heart", { x: SURF.cx - 40, y: SURF.cy + 38, angle: -5, stick: 140, scale: 0.8 }],
  ];
  plan.forEach(([kind, p], i) => {
    const cut = makeCutout(demoArt(kind), 0.13 + i * 0.21);
    demo.set(kind, cut.toDataURL());
    setTimeout(() => UI.coverStage.upsert({ id: kind, ...p, z: Math.round(p.y * 10), ar: cut.width / cut.height, revealed: true }, { animate: currentScreen === "cover" }), 380 + i * 360);
  });
}
async function renderResume() {
  const box = $("#resume-notes"); box.innerHTML = "";
  const solo = await Solo.load();
  if (solo?.toppers?.length) {
    const b = document.createElement("button"); b.className = "resume-note";
    b.innerHTML = `✂ 이어서 꾸미기 · <b>내 케이크</b> (${solo.toppers.length}개)`;
    b.onclick = () => startSolo(); box.append(b);
  }
  try {
    const last = JSON.parse(LS.get("hmoc:last") || "null");
    if (last?.code && Date.now() - last.at < 14 * 864e5) {
      const b = document.createElement("button"); b.className = "resume-note";
      b.innerHTML = `${last.role === "host" ? "★ 내 파티 다시 열기" : "♥ 다시 입장"} · <b>${esc(last.roomName || "party")}</b> (${esc(last.code)})`;
      b.onclick = () => handleRoomLink(last.code); box.append(b);
    }
  } catch {}
}
async function startSolo() {
  veil(true, "케이크 꺼내는 중…");
  try {
    UI.prepareEditor();
    await Solo.enter();
    UI.lookChanged();
    for (const t of S.toppers.values()) UI.topperAdded(t);
    UI.roomChanged();
    setURL({}); go("editor");
    if (!S.toppers.size) setTimeout(() => toast("ADD MY CRUSH 를 눌러 첫 번째 토퍼를 꽂아봐! ✂", { ms: 3600 }), 800);
  } finally { veil(false); }
}
async function resumeHosting(code, saved) {
  veil(true, "내 파티를 다시 여는 중…");
  try {
    UI.prepareEditor();
    await Party.resumeHost(code, saved);
    setURL({ room: code });
    if (S.room?.status !== "finished") { go("editor"); UI.switchTab("party"); }
    toast("파티를 다시 열었어요! 친구들 화면이 자동으로 다시 연결돼요 ♡", { ms: 4200 });
  } catch (e) { toast(netError(e), { color: "#D2484F", ms: 5200 }); Party.stop(); S.kind = null; setURL({}); go("cover"); }
  finally { veil(false); }
}
async function resumeGuest(code, saved) {
  UI.prepareEditor(); Party.stop(); resetModel();
  S.kind = "party"; S.roomId = code; S.uid = myUid(); S.name = saved.name; Party.role = "guest";
  for (const t of saved.toppers || []) S.toppers.set(t.id, t);
  for (const [k, v] of Object.entries(saved.cards || {})) S.cards.set(k, v);
  for (const r of saved.reactions || []) S.reactions.set(r.id, r);
  Party.status = "connecting";
  Party.setRoom(saved.room);
  for (const t of S.toppers.values()) UI.topperAdded(t);
  UI.reactionsChanged();
  setURL({ room: code });
  if (saved.room?.status !== "finished") go("editor");
  veil(true, "방장에게 다시 연결하는 중…");
  try {
    await Party.join(code, saved.name, { resume: true });
    if (S.kind === "view") UI.showFinish();
  } catch (e) {
    if (e?.final) { Party.stop(); UI.kickedOut(netError(e)); }
    else { toast(netError(e), { color: "#D2484F", ms: 4200 }); Party.status = "connecting"; Party.onHostLost("resume-failed"); }
  } finally { veil(false); }
}
async function handleRoomLink(code) {
  if (!p2pSupported()) { showNetHelp(true); return; }
  let saved = null;
  try { saved = await IDB.get("party:" + code); } catch {}
  if (saved?.room?.hostUid && saved.room.hostUid === myUid()) return resumeHosting(code, saved);
  if (saved?.role === "guest" && saved.name && saved.room) return resumeGuest(code, saved);
  fillCode(code); go("join");
  toast("파티에 초대받았어요! 닉네임만 적어줘 ♡", { ms: 3600 });
}
async function leaveToCover() {
  if (S.kind === "party" && Party.role === "host" && S.room?.status === "open") {
    const ok = await confirmBox("파티 끝내기?", "방장이 나가면 친구들 연결이 모두 끊겨요. 케이크는 이 브라우저에 저장돼서 처음 화면의 '내 파티 다시 열기'로 다시 열 수 있어요.", "끝낼래");
    if (!ok) return;
    await Party.leave({ end: true });
  } else if (S.kind === "party" && Party.role === "guest") {
    await Party.leave(); LS.remove("hmoc:last");
  } else if (S.kind === "party" || S.kind === "view") await Party.leave();
  S.kind = null; setURL({}); UI.hideMemo(true); UI.netChanged(); go("cover"); renderResume();
}
function fillCode(code) {
  const boxes = $$("#code-boxes input");
  const chars = [...String(code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)];
  boxes.forEach((b, i) => (b.value = chars[i] || ""));
  boxes[Math.min(chars.length, 5)].focus({ preventScroll: true });
}
function initHostForm() {
  const f = $("#host-form"), look = { ...DEFAULT_LOOK };
  renderSwatches($("#host-cake"), "cake", look.cake, (id) => (look.cake = id));
  renderSwatches($("#host-stand"), "stand", look.stand, (id) => (look.stand = id));
  renderSwatches($("#host-bg"), "bg", look.bg, (id) => (look.bg = id));
  $$("[data-step]").forEach((b) => b.addEventListener("click", () => {
    const inp = (b.closest("form") || document).querySelector(`[name=${b.dataset.for}]`);
    inp.value = clamp((parseInt(inp.value, 10) || 0) + parseInt(b.dataset.step, 10), +inp.min, +inp.max);
  }));
  const syncMode = () => {
    const party = f.elements.mode.value === "party";
    $("#field-rounds").classList.toggle("hidden", !party);
    $("#field-max-toppers").classList.toggle("hidden", party);
  };
  $$("input[name=mode]", f).forEach((r) => r.addEventListener("change", syncMode)); syncMode();
  f.elements.nickname.value = LS.get("hmoc:name") || "";
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!p2pSupported()) return showNetHelp(true);
    const fd = new FormData(f);
    const roomName = String(fd.get("roomName")).trim(), nickname = String(fd.get("nickname")).trim();
    if (!roomName || !nickname) return toast("방 이름과 닉네임을 적어줘!");
    const num = (k, a, b, d) => clamp(parseInt(fd.get(k), 10) || d, a, b);
    veil(true, "파티 여는 중… ✂");
    try {
      LS.set("hmoc:name", nickname);
      UI.prepareEditor();
      const code = await Party.host({ roomName, nickname, look: { ...look }, maxPlayers: num("maxPlayers", 2, MAX_PLAYERS, MAX_PLAYERS), maxToppers: num("maxToppers", 1, 10, 3), mode: fd.get("mode") === "party" ? "party" : "free", rounds: num("rounds", 1, 5, 2) });
      setURL({ room: code }); go("editor"); UI.switchTab("party");
      setTimeout(() => UI.openInvite(), 750);
    } catch (err) { console.warn(err); toast(netError(err), { color: "#D2484F", ms: 5200 }); }
    finally { veil(false); }
  });
}
function initJoinForm() {
  const boxes = $$("#code-boxes input"), f = $("#join-form");
  boxes.forEach((inp, i) => {
    inp.setAttribute("autocapitalize", "characters"); inp.setAttribute("autocomplete", "off");
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("beforeinput", (e) => { if (e.data && e.data.length === 1 && inp.value) inp.value = ""; });
    inp.addEventListener("input", () => {
      const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (v.length > 1) { fillCode(v); return; }
      inp.value = v; if (v && i < 5) boxes[i + 1].focus();
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Backspace" && !inp.value && i > 0) { e.preventDefault(); boxes[i - 1].value = ""; boxes[i - 1].focus(); } });
    inp.addEventListener("paste", (e) => { const t = (e.clipboardData?.getData("text") || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (t) { e.preventDefault(); fillCode(t); } });
  });
  f.elements.nickname.value = LS.get("hmoc:name") || "";
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = boxes.map((b) => b.value).join("").toUpperCase(), nickname = f.elements.nickname.value.trim();
    const msg = $("#join-msg"); msg.textContent = "";
    if (code.length !== 6) { msg.textContent = "6자리 코드를 모두 넣어줘!"; return; }
    if (!nickname) { msg.textContent = "닉네임을 적어줘!"; return; }
    if (!p2pSupported()) return showNetHelp(true);
    veil(true, "방장에게 연결하는 중… ♡");
    try {
      LS.set("hmoc:name", nickname);
      UI.prepareEditor();
      await Party.join(code, nickname);
      setURL({ room: code });
      if (S.kind === "view") { toast("이미 완성된 케이크예요! 감상 모드로 볼게요"); UI.showFinish(); }
      else if (S.room?.status !== "finished") { go("editor"); UI.switchTab("party"); }
    } catch (err) { console.warn(err); msg.textContent = netError(err); }
    finally { veil(false); }
  });
}
function initGlobal() {
  const sb = $("#btn-sound");
  const syncSound = () => { sb.setAttribute("aria-pressed", String(Sound.on)); sb.querySelector("use").setAttribute("href", Sound.on ? "#i-sound-on" : "#i-sound-off"); sb.querySelector("span").textContent = Sound.on ? "SOUND ON" : "SOUND OFF"; };
  sb.addEventListener("click", () => { Sound.on = !Sound.on; LS.set("hmoc:sound", Sound.on ? "on" : "off"); syncSound(); Sound.play("click"); });
  syncSound();
  const chip = $("#fb-chip");
  if (p2pSupported()) { chip.textContent = "● P2P PARTY"; chip.className = "fb-chip on"; chip.title = "서버 없이 기기끼리 직접 연결돼요 (눌러서 도움말)"; }
  else { chip.textContent = "P2P 미지원 브라우저"; chip.className = "fb-chip off"; chip.title = "이 브라우저는 WebRTC를 지원하지 않아요"; }
  chip.style.cursor = "pointer"; chip.onclick = () => showNetHelp(!p2pSupported());
  document.addEventListener("pointerdown", (e) => {
    if (Sound.on) Sound.init();
    if (e.target.closest(".btn, .menu-ticket, .chip, .src-tab, .swatch, .mode-card, .stepper button")) Sound.play("click");
  }, { capture: true });
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-close]"); if (c) closeModal(c.closest(".modal").id);
    if (e.target.classList?.contains("modal") && e.target.id !== "modal-confirm") closeModal(e.target.id);
    const g = e.target.closest("[data-go]"); if (g) go(g.dataset.go);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#memo-layer").classList.contains("hidden")) return UI.hideMemo();
    const open = $$(".modal:not(.hidden)").pop(); if (open && open.id !== "modal-confirm") closeModal(open.id);
  });
  $("#btn-solo").addEventListener("click", () => startSolo());
  $("#btn-host").addEventListener("click", () => (p2pSupported() ? go("host") : showNetHelp(true)));
  $("#btn-join").addEventListener("click", () => { if (!p2pSupported()) return showNetHelp(true); $$("#code-boxes input").forEach((b) => (b.value = "")); $("#join-msg").textContent = ""; go("join"); setTimeout(() => $("#code-boxes input").focus({ preventScroll: true }), 650); });
  $("#btn-home").addEventListener("click", () => leaveToCover());
  $("#btn-copy-link").addEventListener("click", async () => { if (await copyText($("#invite-link").value)) toast("초대 링크를 복사했어요 ♡"); });
  $("#btn-copy-code").addEventListener("click", async () => { if (await copyText(S.roomId)) toast("입장 코드를 복사했어요"); });
  $("#btn-native-share").addEventListener("click", () => navigator.share?.({ title: "HEAR ME OUT CAKE", text: `내 취향 케이크 파티에 와줘! 코드: ${S.roomId}`, url: $("#invite-link").value }).catch(() => {}));
  $("#btn-back-edit").addEventListener("click", () => go("editor"));
  $("#btn-share-link").addEventListener("click", async () => {
    if (!S.roomId) return;
    if (await copyText(linkFor("room", S.roomId))) toast("링크를 복사했어요! 방장 창이 열려 있는 동안 완성된 케이크를 볼 수 있어요 ♡", { ms: 4200 });
  });
  $("#btn-new-cake").addEventListener("click", async () => {
    if (S.kind === "solo") {
      const ok = await confirmBox("새 케이크?", "지금 케이크를 비우고 새로 시작할까? (필요하면 먼저 이미지로 저장해 줘!)", "새로 시작");
      if (!ok) return;
      await Solo.resetAll();
    }
    await leaveToCover();
  });
  addEventListener("pagehide", () => { if (S.kind === "party") { Party.persist(); Party.notifyAway(); } });
  addEventListener("beforeunload", (e) => {
    if (S.kind === "party" && Party.role === "host" && S.room?.status === "open" && Party.conns.size) { e.preventDefault(); e.returnValue = ""; }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && (S.kind === "party" || S.kind === "view")) Party.onVisible(); });
}

async function boot() {
  applyCuts();
  $$(".ransom[data-text]").forEach(buildRansom);
  $("#cover-date").textContent = fmtDate().stamp;
  FX.init();
  await ensurePeerLib();
  initGlobal();
  try { await loadTextures(); } catch (e) { console.warn("texture load failed", e); }
  UI.init(); Add.bind(); initHostForm(); initJoinForm();
  initCover(); renderResume();
  const q = new URLSearchParams(location.search);
  const room = (q.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (room.length === 6) handleRoomLink(room);
  pruneOldRooms();
}
boot();
