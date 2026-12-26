// Draws a World. Reads simulation state, never writes it.
// Two pictures are made: the world on a 960x540 grid (this.ctx) and the HUD and menus on a
// 640x360 grid (this.ui). present() puts them together at whatever size the window has.

import { VIEW_W as W, VIEW_H as H } from '../game/camera.js';
import { zoneIndexAt, corruptionAt } from '../game/level.js';
import { CHUNK, preparePieces, paintChunk, paintLoop } from './terrain.js';
import { buildBackground } from './background.js';
import { buildSprites, paintDecor, glitch, DECOR } from './sprites.js';
import { Effects } from './effects.js';
import { text, UI_W, UI_H } from './text.js';
import { fill } from '../core/hints.js';
import { css, mix } from '../core/pixels.js';
import { drawWeather, drawRifts } from './weather.js';
import { HEAL_AT } from '../game/world.js';
import { clamp, lerp, mod, hash2, TAU } from '../core/math.js';

const WIDE = new Set(['tide', 'laser', 'goo', 'meteor', 'lightning']); // drawn far from where they stand
const U = UI_W / W; // world pixels to HUD pixels
const GHOSTS = ['#22d3ee', '#ffc52e'];
export function toCanvas(buf) {
  const c = document.createElement('canvas'); c.width = buf.w; c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  if (buf.pad) c.pad = buf.pad;
  return c;
}
const surface = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const each = (o, fn) => (Array.isArray(o) ? o.map(fn) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, each(v, fn)])));

export class Renderer {
  constructor(canvas, { themes, animations, sheets }) {
    this.canvas = canvas; this.view = surface(W, H); this.hud = surface(UI_W, UI_H);
    this.ctx = this.view.getContext('2d', { alpha: false }); this.ui = this.hud.getContext('2d');
    this.ctx.imageSmoothingEnabled = this.ui.imageSmoothingEnabled = false;
    this.device = 'keys'; // whose button names the signs use
    this.themes = themes; this.animData = animations; this.sheets = sheets;
    this.S = {};
    for (const [k, v] of Object.entries(buildSprites())) this.S[k] = each(v, toCanvas);
    this.fx = new Effects();
    this.bgs = new Map(); this.decorCache = new Map(); this.chunks = new Map(); this.loopCache = new Map(); this.tinted = {};
    this.glitchFx = true; this.t = 0; this.vw = W; this.vh = H; this.maxChunks = 320;
    this.scratch = surface(W, H);
    this.level = null; this.healed = new Map(); this.wet = 0; this.boltT = 400; this.thunder = 0;
  }

  /** Put the world and the HUD on a canvas of any size. */
  present(out = this.canvas) {
    const q = out.getContext('2d', { alpha: false });
    for (const src of [this.view, this.hud]) {
      const k = out.width / src.width, n = Math.ceil(k - 0.01); let from = src;
      if (n > 1 && Math.abs(k - n) > 0.01) { // between whole sizes: enlarge with square pixels first, then shrink softly, so no pixel ends up wider than its neighbour
        const big = (this.big ??= new Map()), b = big.get(src) ?? surface(1, 1); big.set(src, b); if (b.width !== src.width * n) { b.width = src.width * n; b.height = src.height * n; }
        const c = b.getContext('2d'); c.imageSmoothingEnabled = false; c.globalCompositeOperation = 'copy'; c.drawImage(src, 0, 0, b.width, b.height); from = b;
      }
      q.imageSmoothingEnabled = from !== src || k < 1; q.imageSmoothingQuality = 'medium'; q.drawImage(from, 0, 0, out.width, out.height);
    }
    return out;
  }
  /** Start a frame: an empty HUD over whatever the world draws. */
  begin() { this.t++; this.ui.globalAlpha = 1; this.ui.clearRect(0, 0, UI_W, UI_H); }

  setLevel(level) { this.level = level; this.pieces = preparePieces(level); this.chunks.clear(); this.loopCache.clear(); this.fx.clear(); this.asked?.clear(); this.healed.clear(); this.gen = (this.gen ?? 0) + 1; this.told = false; }

  /** Ask the paint worker for something it has not been asked for yet. */
  ask(key, msg) {
    if (this.asked?.has(key)) return;
    if (!this.worker) { this.asked = new Set(); this.worker = new Worker(new URL('./paint-worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = (e) => this.painted(e.data); this.worker.onerror = (e) => console.error('paint worker: ' + e.message); }
    if (!this.told) { this.told = true; this.worker.postMessage({ gen: this.gen, level: this.level, themes: this.themes }); }
    this.asked.add(key); this.worker.postMessage({ gen: this.gen, ...msg });
  }
  painted(m) {
    if (m.gen !== this.gen) return;
    if (m.loop != null) { const l = this.level.loops[m.loop]; this.asked.delete('loop' + m.loop); if (l && !this.loopCache.has(l)) this.loopCache.set(l, { sig: this.loopSig(l), back: m.back, front: m.front, R: m.R }); return; }
    if (m.heal) { this.healed.set(m.cx * 10000 + m.cy, m.img); return; }
    const k = m.cx * 10000 + m.cy; this.asked.delete(k); if (!this.chunks.has(k)) this.keep(k, { cx: m.cx, cy: m.cy, img: m.img });
  }
  /** Have everything near the camera painted before it comes into view, nearest first. */
  lookAhead(cx, cy, dir) {
    const i0 = Math.floor(cx / CHUNK), i1 = Math.floor((cx + W) / CHUNK), j0 = Math.floor((cy - 130) / CHUNK), j1 = Math.floor((cy + H + 130) / CHUNK), col = (i) => { for (let j = j0; j <= j1; j++) { const k = i * 10000 + j; if (!this.chunks.has(k)) this.ask(k, { cx: i, cy: j }); } };
    for (let i = i0; i <= i1; i++) col(i); for (let q = 1; q <= 7; q++) { col(dir > 0 ? i1 + q : i0 - q); if (q < 3) col(dir > 0 ? i0 - q : i1 + q); }
    this.level.loops.forEach((l, i) => { if (!this.loopCache.has(l) && Math.abs(l.x - cx - W / 2) < 2600) this.ask('loop' + i, { loop: i }); });
  }
  /** Do the slow one-off work before play starts: backdrops, sprite sheet decoding, ghost colours. */
  warm() { for (const z of this.level.zones) this.background(z.theme); for (const left of [false, true]) { this.ctx.drawImage(left ? this.sheets.left : this.sheets.right, 0, 0, 1, 1); for (const c of GHOSTS) this.ctx.drawImage(this.tintedSheet(left, c), 0, 0, 1, 1); } }
  /** Editor: the level changed inside this box, repaint only what it touches. */
  refresh(level, box) {
    this.level = level; this.pieces = preparePieces(level);
    if (!box) { this.chunks.clear(); this.loopCache.clear(); return; }
    for (const [k, c] of this.chunks) if ((c.cx + 1) * CHUNK > box.x0 - 40 && c.cx * CHUNK < box.x1 + 40 && (c.cy + 1) * CHUNK > box.y0 - 40 && c.cy * CHUNK < box.y1 + 60) this.chunks.delete(k);
  }
  themesChanged() { this.bgs.clear(); this.decorCache.clear(); this.chunks.clear(); this.loopCache.clear(); }

  theme(x) { return this.themes[this.level.zones[zoneIndexAt(this.level, x)].theme] ?? Object.values(this.themes)[0]; }

  background(name) {
    let b = this.bgs.get(name);
    if (!b) {
      const raw = buildBackground(this.themes[name] ?? Object.values(this.themes)[0], name.length + 3);
      b = { sky: toCanvas(raw.sky), th: raw.th, layers: raw.layers.map((l) => ({ ...l, c: toCanvas(l.buf), w: l.buf.w, h: l.buf.h, below: l.buf.get(3, l.buf.h - 1), buf: null })) };
      this.bgs.set(name, b);
    }
    return b;
  }

  chunk(cx, cy) {
    const k = cx * 10000 + cy; let c = this.chunks.get(k);
    if (!c) {
      const buf = paintChunk(this.level, this.pieces, this.themes, cx, cy);
      c = { cx, cy, img: buf && toCanvas(buf) };
    } else this.chunks.delete(k);
    this.keep(k, c);
    return c;
  }
  /** Map order doubles as least-recently-used order. */
  keep(k, c) { if (this.chunks.size > this.maxChunks) for (const [q] of this.chunks) { this.chunks.delete(q); if (this.chunks.size < this.maxChunks * 0.8) break; } this.chunks.set(k, c); }

  loopSig(l) { return `${l.x},${l.y},${l.r},${l.theme},${this.level.zones[zoneIndexAt(this.level, l.x)].theme}`; }
  loopArt(l) { const sig = this.loopSig(l); let a = this.loopCache.get(l); if (a?.sig !== sig) { const p = paintLoop(this.level, l, this.themes); a = { sig, back: toCanvas(p.back), front: toCanvas(p.front), R: p.R }; this.loopCache.set(l, a); } return a; }

  decorArt(d) {
    const zi = zoneIndexAt(this.level, d.x), name = d.theme ?? this.level.zones[zi].theme, corr = corruptionAt(this.level, d.x), v = (Math.abs(d.x * 7 + d.y) | 0) % 6, g = corr > 0.3 && hash2(d.x, d.y, 3) < corr ? Math.ceil(corr * 4) : 0, k = `${d.type}|${name}|${v}|${g}`;
    let a = this.decorCache.get(k);
    if (!a) { let b = paintDecor(d.type, this.themes[name] ?? Object.values(this.themes)[0], v); if (g) b = glitch(b, g / 5, v); a = toCanvas(b); this.decorCache.set(k, a); }
    return a;
  }

  /** alpha interpolates between the last two simulation steps. */
  render(w, alpha = 1, { hud = true, card = true, overlay = false, cam = null } = {}) {
    const ctx = this.ctx, ui = this.ui, c = w.camera;
    this.begin();
    let cx = cam ? cam.x : lerp(c.px, c.x, alpha), cy = cam ? cam.y : lerp(c.py, c.y, alpha);
    if (c.shakeT > 0 && !cam) { cx += (hash2(this.t, 1) - 0.5) * Math.min(12, c.shakeT); cy += (hash2(this.t, 2) - 0.5) * Math.min(12, c.shakeT); }
    cx = Math.round(cx); cy = Math.round(cy);
    this.cx = cx; this.cy = cy; this.alpha = alpha;
    const mid = cx + W / 2;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    this.drawBackground(ctx, mid, cx, cy);
    const inView = (x, y, m = 120) => x > cx - m && x < cx + W + m && y > cy - m && y < cy + H + m;
    for (const d of this.level.decor) if (d.layer !== 'front' && inView(d.x, d.y, 150)) this.drawDecor(ctx, d);
    for (const l of this.level.loops) if (inView(l.x, l.y - l.r, l.r + 40)) { const a = this.loopArt(l); ctx.drawImage(a.back, l.x - a.R - cx, l.y - l.r - a.R - cy); }
    for (const e of w.entities) if (e.type === 'fan') this.drawFan(ctx, e); else if (e.type === 'gust') this.drawGust(ctx, e);
    for (let i = Math.floor(cx / CHUNK); i * CHUNK < cx + W; i++) for (let j = Math.floor(cy / CHUNK); j * CHUNK < cy + H; j++) { const k = this.chunk(i, j); if (k.img) ctx.drawImage(k.img, i * CHUNK - cx, j * CHUNK - cy); }
    if (w.finished && w.level.restore) this.healGround(ctx, w, cx, cy);
    for (const e of w.entities) if (e.type !== 'fan' && inView(e.x, e.y, WIDE.has(e.type) ? 2200 : 200)) this.drawEntity(ctx, e, w);
    this.drawPlayer(ctx, w);
    for (const e of w.entities) if (e.type === 'goo' && inView(e.x, e.y, 2200)) this.drawGoo(ctx, e);
    for (const l of this.level.loops) if (inView(l.x, l.y - l.r, l.r + 40)) { const a = this.loopArt(l); ctx.drawImage(a.front, l.x - a.R - cx, l.y - l.r - a.R - cy); }
    for (const d of this.level.decor) if (d.layer === 'front' && inView(d.x, d.y, 150)) this.drawDecor(ctx, d);
    for (const e of w.entities) if (e.type === 'tide') this.drawTide(ctx, e);
    drawWeather(this, ctx, this.theme(mid).weather, cx, cy);
    this.fx.draw(ctx, cx, cy);
    for (const q of w.popups) text(ui, q.text, (q.x - cx) * U, (q.y - cy) * U - q.t * 0.5, q.t > 45 && q.t % 4 < 2 ? '#ffe23a' : '#ffffff', { align: 0.5, shadow: '#1a1030' });
    this.post(ctx, corruptionAt(this.level, mid), w);
    if (overlay) this.drawOverlay(ctx, w);
    if (hud) this.drawHud(ui, w, card);
    this.lookAhead(cx, cy, Math.sign(c.x - c.px) || 1);
  }

  /** After a win: a ring rolls out from the gate and the ground behind it is clean again. */
  healGround(ctx, w, cx, cy) {
    const r = (w.finished - HEAL_AT) * 12, g = w.goal, i0 = Math.floor(cx / CHUNK), i1 = Math.floor((cx + W) / CHUNK), j0 = Math.floor(cy / CHUNK), j1 = Math.floor((cy + H) / CHUNK), save = r > 0;
    if (save) { ctx.save(); ctx.beginPath(); ctx.arc(g.x - cx, g.y - cy, r, 0, 7); ctx.clip(); }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 10000 + j; if (!this.healed.has(k)) this.ask('h' + k, { cx: i, cy: j, heal: w.level.restore }); else if (save && this.healed.get(k)) ctx.drawImage(this.healed.get(k), i * CHUNK - cx, j * CHUNK - cy); }
    if (!save) return;
    ctx.restore(); if (r > 1300) return;
    ctx.globalAlpha = clamp(1.3 - r / 1000, 0, 0.9); for (const [q, c, l] of [[0, '#ffffff', 3], [-7, '#8dffb0', 4], [-18, '#7dffd0', 2]]) { if (r + q <= 0) continue; ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); ctx.arc(g.x - cx, g.y - cy, r + q, 0, 7); ctx.stroke(); } ctx.globalAlpha = 1;
  }

  /**
   * Level Editor view: any canvas size, any zoom, no camera and no effects.
   * v = { x, y, zoom, w, h }, with w and h in screen pixels. Returns false when some
   * terrain is still a flat preview because this frame's painting budget ran out.
   */
  renderEditor(ctx, w, v, { backdrop = 1, decor = true, ms = 14 } = {}) {
    const z = v.zoom, L = this.level, all = Object.values(this.themes), themeOf = (zone) => this.themes[zone?.theme] ?? all[0];
    this.t++; this.alpha = 1; this.vw = v.w / z + 2; this.vh = v.h / z + 2; this.cx = Math.floor(v.x); this.cy = Math.floor(v.y);
    const cx = this.cx, cy = this.cy, x1 = cx + this.vw, y1 = cy + this.vh, X = (x) => (x - v.x) * z;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#0e0b1c'; ctx.fillRect(0, 0, v.w, v.h);
    if (backdrop) L.zones.forEach((zone, i) => {
      const a = i ? Math.max(0, X(zone.x)) : 0, b = L.zones[i + 1] ? Math.min(v.w, X(L.zones[i + 1].x)) : v.w; if (b <= a) return;
      const g = ctx.createLinearGradient(0, 0, 0, v.h); themeOf(zone).sky.forEach((c, q) => g.addColorStop(q / 3, c));
      ctx.globalAlpha = backdrop; ctx.fillStyle = g; ctx.fillRect(a, 0, b - a, v.h);
    });
    ctx.globalAlpha = 1;
    ctx.setTransform(z, 0, 0, z, (cx - v.x) * z, (cy - v.y) * z);
    const near = (x, y, m) => x > cx - m && x < x1 + m && y > cy - m && y < y1 + m, props = (front) => { if (decor) for (const d of L.decor) if ((d.layer === 'front') === front && near(d.x, d.y, 160)) this.drawDecor(ctx, d); };
    props(false);
    const loops = L.loops.filter((l) => near(l.x, l.y - l.r, l.r + 40));
    for (const l of loops) { const a = this.loopArt(l); ctx.drawImage(a.back, l.x - a.R - cx, l.y - l.r - a.R - cy); }
    for (const e of w.entities) if (e.type === 'fan') this.drawFan(ctx, e); else if (e.type === 'gust') this.drawGust(ctx, e);
    const flat = (p) => {
      const th = this.themes[p.t.theme] ?? themeOf(L.zones[p.zone]); ctx.beginPath(); p.pts.forEach((q, i) => (i ? ctx.lineTo(q.x - cx, q.y - cy) : ctx.moveTo(q.x - cx, q.y - cy)));
      if (p.kind === 'solid') { ctx.closePath(); ctx.fillStyle = css(th.body[1]); ctx.fill(); }
      ctx.lineWidth = Math.max(p.kind === 'solid' ? 3 : 6, 1.5 / z); ctx.strokeStyle = css(p.kind === 'solid' ? th.cap[1] : th.trim[1]); ctx.stroke();
    };
    let done = true;
    if (z < 0.2) { for (const p of this.pieces) if (p.x1 > cx && p.x0 < x1 && p.y1 > cy && p.y0 < y1) flat(p); } else {
      const end = performance.now() + ms, i0 = Math.floor(cx / CHUNK), j0 = Math.floor(cy / CHUNK), todo = [];
      for (let i = i0; i * CHUNK < x1; i++) for (let j = j0; j * CHUNK < y1; j++) {
        if (!this.chunks.has(i * 10000 + j) && performance.now() > end) { todo.push([i, j]); continue; }
        const k = this.chunk(i, j); if (k.img) ctx.drawImage(k.img, i * CHUNK - cx, j * CHUNK - cy);
      }
      if (todo.length) {
        done = false; ctx.save(); ctx.beginPath(); for (const [i, j] of todo) ctx.rect(i * CHUNK - cx, j * CHUNK - cy, CHUNK, CHUNK); ctx.clip();
        for (const p of this.pieces) if (p.x1 > cx && p.x0 < x1 && p.y1 > cy && p.y0 < y1) flat(p);
        ctx.restore();
      }
    }
    for (const e of w.entities) if (e.type !== 'fan' && near(e.x, e.y, WIDE.has(e.type) ? 2200 : 200)) this.drawEntity(ctx, e, w);
    for (const e of w.entities) if (e.type === 'goo') this.drawGoo(ctx, e);
    for (const l of loops) { const a = this.loopArt(l); ctx.drawImage(a.front, l.x - a.R - cx, l.y - l.r - a.R - cy); }
    props(true);
    this.vw = W; this.vh = H; ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
    return done;
  }

  // ---- background ------------------------------------------------------------

  drawBackground(ctx, mid, cx, cy) {
    const z = this.level.zones, i = zoneIndexAt(this.level, mid);
    // crossfade across zone borders
    let a = i, b = -1, t = 0;
    if (z[i + 1] && mid > z[i + 1].x - 420) { b = i + 1; t = (mid - z[i + 1].x + 420) / 900; } else if (i > 0 && mid < z[i].x + 480) { a = i - 1; b = i; t = (mid - z[i].x + 420) / 900; }
    if (b >= 0 && z[a].theme === z[b].theme) b = -1;
    const c = corruptionAt(this.level, mid); this.stormSky(this.theme(mid));
    this.drawBg(ctx, this.background(z[a].theme), cx, cy, 1, c);
    if (b >= 0) { ctx.globalAlpha = clamp(t, 0, 1); this.drawBg(ctx, this.background(z[b].theme), cx, cy, ctx.globalAlpha, c); ctx.globalAlpha = 1; }
  }

  /** Distant lightning: a soft glow in the clouds every few seconds. The game plays `thunder` when it is set. */
  stormSky(th) {
    this.wet = clamp(this.wet + (th.weather === 'rain' ? 0.012 : -0.02), 0, 1); this.flash = Math.max(0, (this.flash ?? 0) - 0.045);
    if (th.weather !== 'rain') return;
    if (--this.boltT <= 0) { this.boltT = 420 + hash2(this.t, 3) * 520; this.boltX = 90 + hash2(this.t, 4) * (W - 180); this.boltSeed = this.t; this.flash = 1; this.thunder = 30 + Math.floor(hash2(this.t, 5) * 40); }
  }

  drawBg(ctx, bg, cx, cy, alpha, corruption = 0) {
    ctx.drawImage(bg.sky, 0, 0);
    if (corruption > 0) drawRifts(ctx, corruption, cx, cy, this.t, alpha);
    if (bg.th.weather === 'rain' && this.flash > 0 && this.glitchFx) this.drawBolt(ctx, alpha);
    bg.layers.forEach((l, i) => {
      if (i === 3) this.drawTraffic(ctx, bg, cx, cy, alpha);
      const y = Math.round(l.y - clamp((cy - 1450) * l.py * 0.63, -75, 90));
      const x0 = -mod(Math.round(cx * l.px + this.t * l.drift), l.w);
      for (let x = x0; x < W; x += l.w) ctx.drawImage(l.c, x, y);
      if (l.below >>> 24 && y + l.h < H) { ctx.fillStyle = css(l.below); ctx.fillRect(0, y + l.h, W, H); }
    });
  }

  drawBolt(ctx, alpha) {
    const k = this.flash, x = this.boltX; ctx.fillStyle = '#c8dcff'; for (const [r, a] of [[340, 0.05], [220, 0.07], [120, 0.09]]) { ctx.globalAlpha = alpha * a * k; ctx.beginPath(); ctx.ellipse(x, 225, r, r * 0.6, 0, 0, 7); ctx.fill(); }
    if (k > 0.55) { ctx.globalAlpha = alpha * (k - 0.4); ctx.fillStyle = '#fff6c0'; let q = x; for (let y = 90; y < 375; y += 6) { const n = q + (hash2(y, this.boltSeed) - 0.5) * 18; ctx.fillRect(Math.round(Math.min(q, n)), y, Math.max(2, Math.abs(Math.round(n - q))), 2); ctx.fillRect(Math.round(n), y, 2, 6); q = n; } }
    ctx.globalAlpha = alpha;
  }

  /** Air traffic while the city lives; embers and falling wreckage once it does not. */
  drawTraffic(ctx, bg, cx, cy, alpha) {
    const th = bg.th, t = this.t, dead = th.capStyle === 'rust' || th.capStyle === 'crystal';
    if (!dead) for (let i = 0; i < 24; i++) {
      const lane = i % 4, dir = lane & 1 ? -1 : 1, x = mod(i * 167 + dir * t * (0.7 + lane * 0.22) - cx * 0.14, W + 80) - 40, y = 168 + lane * 38 + Math.sin(i * 9 + t * 0.01) * 3;
      ctx.fillStyle = css(th.mid[1]); ctx.fillRect(x | 0, y | 0, 7, 2); ctx.fillRect((x | 0) + 2, (y | 0) - 1, 3, 1); ctx.fillStyle = dir > 0 ? '#ffffff' : '#ff5a4a'; ctx.fillRect((x | 0) + 7, y | 0, 1, 1); ctx.fillStyle = dir > 0 ? '#ff5a4a' : '#ffffff'; ctx.fillRect((x | 0) - 1, y | 0, 1, 1);
    } else if (th.capStyle === 'rust') {
      for (let i = 0; i < 9; i++) { const k = mod(t * 0.9 + i * 137, H + 60), x = mod(i * 211 + W - k * 0.8 - cx * 0.1, W + 60) - 20, y = k - 40; for (let q = 0; q < 14; q++) { ctx.globalAlpha = alpha * (1 - q / 14); ctx.fillStyle = q < 2 ? '#fff0c0' : '#ff7a3a'; ctx.fillRect((x + q * 1.6) | 0, (y - q * 2) | 0, 2, 2); } } ctx.globalAlpha = alpha;
    } else for (let i = 0; i < 52; i++) { const s = 2 + (i % 4) * 3, x = mod(i * 97 - cx * 0.12 + Math.sin(t * 0.01 + i) * 12, W + 40) - 20, y = mod(i * 61 - t * (0.12 + (i % 3) * 0.1), H); ctx.globalAlpha = alpha * (0.35 + 0.3 * Math.sin(t * 0.07 + i * 2)); ctx.fillStyle = i % 3 ? '#ff3df0' : '#41f0ff'; ctx.fillRect(x | 0, y | 0, s, i % 2 ? 1 : s); ctx.globalAlpha = alpha; }
  }

  drawDecor(ctx, d) {
    const a = this.decorArt(d), x = Math.round(d.x - a.width / 2 - this.cx), y = Math.round((d.type === 'thruster' ? d.y : d.y - a.height + 1) - this.cy);
    if (d.flip && d.type !== 'billboard') { ctx.save(); ctx.translate(x + a.width, y); ctx.scale(-1, 1); ctx.drawImage(a, 0, 0); ctx.restore(); } else ctx.drawImage(a, x, y);
    if (d.type === 'turbine') { const hx = x + a.width / 2 + 1, hy = y + 56, a0 = this.t * 0.035 + d.x; for (let i = 0; i < 3; i++) { const q = a0 + (i / 3) * TAU, c = Math.cos(q), s = Math.sin(q); ctx.fillStyle = '#2b4456'; ctx.beginPath(); ctx.moveTo(hx - s * 5, hy + c * 5); ctx.lineTo(hx + c * 58, hy + s * 58); ctx.lineTo(hx + s * 4, hy - c * 4); ctx.fill(); ctx.fillStyle = '#f4fbff'; ctx.beginPath(); ctx.moveTo(hx - s * 3.6, hy + c * 3.6); ctx.lineTo(hx + c * 56, hy + s * 56); ctx.lineTo(hx + s * 2.4, hy - c * 2.4); ctx.fill(); } ctx.fillStyle = '#8fa6b8'; ctx.fillRect(hx - 4, hy - 4, 8, 8); }
  }

  // ---- entities --------------------------------------------------------------

  sprite(ctx, img, x, y, { flip = false, rot = 0, flash = false } = {}) {
    if (flash) { const s = this.scratch2 ??= document.createElement('canvas'); s.width = img.width; s.height = img.height; const q = s.getContext('2d'); q.drawImage(img, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = '#ffffff'; q.fillRect(0, 0, s.width, s.height); img = s; }
    x = Math.round(x - this.cx); y = Math.round(y - this.cy);
    if (!flip && !rot) { ctx.drawImage(img, x - (img.width >> 1), y - (img.height >> 1)); return; }
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (flip) ctx.scale(-1, 1); ctx.drawImage(img, -(img.width >> 1), -(img.height >> 1)); ctx.restore();
  }

  drawEntity(ctx, e, w) {
    const S = this.S, t = w.frame, x = lerp(e.px, e.x, this.alpha), y = lerp(e.py, e.y, this.alpha), cx = this.cx, cy = this.cy, flash = e.flash > 0 && e.flash % 6 < 3;
    switch (e.type) {
      case 'volt': this.sprite(ctx, S.volt[(t >> 2) % 8], e.x, e.y + Math.round(Math.sin(t * 0.06 + e.x * 0.03) * 2)); break;
      case 'loosevolt': if (e.life > 60 || e.life % 4 < 2) this.sprite(ctx, S.volt[(t >> 1) % 8], e.x, e.y); break;
      case 'capsule': this.sprite(ctx, S.capsule[e.item][(t >> 4) % 2], x, y); break;
      case 'checkpoint': this.sprite(ctx, S.checkpoint[e.on ? 1 : 0], x, y - 3); if (e.on && t % 40 < 20) { ctx.globalAlpha = 0.5 - (t % 40) / 40; ctx.strokeStyle = '#8dffb0'; ctx.beginPath(); ctx.arc(x - cx, y - 28 - cy, 8 + (t % 40) * 0.8, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } break;
      case 'goal': this.drawGoal(ctx, e, w); break;
      case 'sign': this.sprite(ctx, S.sign[0], x, y); if (e.near > 0) this.bubble(this.ui, fill(e.get('text'), this.device), (x - cx) * U, (y - 44 - cy) * U, e.near); break;
      case 'spring': this.sprite(ctx, S.spring[e.fire > 8 ? 1 : 0], e.x + Math.sin(e.a) * 1, e.y - Math.cos(e.a) * 1 - (Math.abs(Math.cos(e.a)) > 0.9 ? 11 : 0), { rot: e.a }); break;
      case 'booster': this.sprite(ctx, S.booster[(t >> 2) % 4], e.x + Math.sin(e.angle) * 4, e.y - Math.cos(e.angle) * 4, { rot: e.angle, flip: +e.get('dir') < 0 }); break;
      case 'cannon': { const r = e.held ? Math.sin(t * 1.4) * 1.4 : 0, k = e.kick * 0.9; this.sprite(ctx, S.cannonBase[0], e.x, e.y + 26); this.sprite(ctx, S.cannon[0], e.x - Math.sin(e.a) * k + r, e.y + Math.cos(e.a) * k, { rot: e.a }); break; }
      case 'bumper': this.sprite(ctx, S.bumper[e.hit > 6 ? 1 : 0], e.x, e.y + Math.round(Math.sin(t * 0.05 + e.x) * 2)); break;
      case 'lightning': this.drawLightning(ctx, e, t); break;
      case 'ray': this.sprite(ctx, S.ray[(t >> 3) % 4], x, y, { flip: e.dir < 0, flash }); break;
      case 'lancer': { const low = e.state === 'tired', jig = e.state === 'wind' ? (t % 4 < 2 ? 1 : -1) : 0; this.sprite(ctx, low ? S.lancerLow[0] : S.lancer[(t >> (e.state === 'thrust' ? 1 : 3)) % 4], x + jig + e.dir * 10, y - 4, { flip: e.dir < 0, rot: e.angle, flash: flash || (e.state === 'wind' && t % 8 < 3) }); if (low) for (let i = 0; i < 3; i++) { const a = t * 0.12 + i * 2.1; ctx.fillStyle = '#ffe23a'; ctx.fillRect(Math.round(x - cx + Math.cos(a) * 14), Math.round(y - cy - 34 + Math.sin(a) * 4), 3, 3); } break; }
      case 'tempest': if (e.state !== 'sleep') this.drawTempest(ctx, e, x, y, w, flash); break;
      case 'board': if (e.cool === 0) this.sprite(ctx, S.board[0], x, y + 8 + Math.sin(t * 0.08) * 3); break;
      case 'board_end': this.sprite(ctx, S.board_end[0], x, y + 16); break;
      case 'platform': case 'crumble': case 'phase': this.drawPlatform(ctx, e, x, y, t); break;
      case 'breakable': this.drawBreakable(ctx, e); break;
      case 'spikes': this.drawSpikes(ctx, e); break;
      case 'laser': this.drawLaser(ctx, e, t); break;
      case 'meteor': for (const r of e.rocks) { if (r.warn > 0) { if (r.warn % 10 < 6) { ctx.fillStyle = '#ff5a36'; ctx.fillRect(r.x - cx - 12, r.ey - cy - 2, 24, 2); text(ctx, '!', r.x - cx, r.ey - cy - 18, '#ffe23a', { align: 0.5, scale: 2, shadow: '#5a0a18' }); } } else { ctx.fillStyle = '#ff7a3a88'; ctx.fillRect(r.x - cx - 6, r.y - cy - 44, 12, 34); ctx.fillStyle = '#ffd08a88'; ctx.fillRect(r.x - cx - 3, r.y - cy - 34, 6, 26); this.sprite(ctx, S.rock[(t >> 2) % 4], r.x, r.y); } } break;
      case 'skitter': this.sprite(ctx, S.skitter[(t >> (e.state === 'rush' ? 1 : 3)) % 4], x + (e.state === 'wind' ? (t % 4 < 2 ? 1 : -1) : 0), y - 3, { flip: e.dir < 0, rot: e.angle, flash: flash || (e.state === 'wind' && t % 8 < 3) }); break;
      case 'urchin': this.sprite(ctx, S.urchin[(t >> 3) % 4], x, y - 3, { flip: e.dir < 0, rot: e.angle, flash }); break;
      case 'gazer': { this.sprite(ctx, S.gazer[(t >> 2) % 3], x, y + 3, { flash }); const p = w.player, a = Math.atan2(p.y - e.y, p.x - e.x), r = e.charge > 0 ? 5 + (e.charge % 6 < 3 ? 1 : 0) : 5, ex = Math.round(x - cx + Math.cos(a) * 5), ey = Math.round(y - cy + Math.sin(a) * 5); ctx.fillStyle = e.charge > 0 ? '#ff3b3b' : '#7a1fb0'; ctx.fillRect(ex - r + 1, ey - r + 2, r * 2 - 2, r * 2 - 4); ctx.fillRect(ex - r + 2, ey - r + 1, r * 2 - 4, r * 2 - 2); ctx.fillStyle = '#0b0818'; ctx.fillRect(ex - 2, ey - 2, 4, 4); ctx.fillStyle = '#fff'; ctx.fillRect(ex - 3, ey - 3, 2, 2); break; }
      case 'bat': this.sprite(ctx, S.bat[e.state === 'swoop' && e.vy > 1 ? 3 : (t >> 2) % 4], x, y, { flip: e.dir > 0, flash }); break;
      case 'turret': this.sprite(ctx, S.barrel[0], x + Math.cos(e.aim) * (13 - (e.recoil ?? 0) * 0.6), y + Math.sin(e.aim) * (13 - (e.recoil ?? 0) * 0.6), { rot: e.aim, flash }); this.sprite(ctx, S.turret[0], x, y, { rot: e.up > 0 ? Math.PI : e.angle ?? 0, flash }); break;
      case 'wraith': if (e.vis > 0) { ctx.globalAlpha = e.vis * (t % 5 === 0 ? 0.5 : 1); this.sprite(ctx, S.wraith[(t >> 3) % 4], x + (e.vis < 1 ? (hash2(t, 3) - 0.5) * 16 : 0), y, { flip: e.dir < 0, flash }); ctx.globalAlpha = 1; } break;
      case 'shot': if (e.kind === 'debris') { this.sprite(ctx, S.rock[(t >> 2) % 4], x, y); break; } this.sprite(ctx, e.kind === 'bolt' ? S.bolt[(t >> 1) % 2] : S.orb[(t >> 1) % 4], x, y, { rot: e.kind === 'bolt' ? Math.atan2(e.vy, e.vx) : 0 }); break;
      case 'wave': for (let i = 0; i < 4; i++) { const h = 8 + ((t * 3 + i * 7) % 14); ctx.fillStyle = ['#ff3df0', '#ffffff', '#41f0ff', '#ff3df0'][i]; ctx.fillRect(Math.round(x - cx - 10 + i * 5), Math.round(y - cy + 12 - h), 4, h); } break;
      case 'warden': if (e.state !== 'sleep') this.drawWarden(ctx, e, x, y, w, flash); break;
    }
  }

  drawWarden(ctx, e, x, y, w, flash) {
    const t = w.frame, cx = this.cx, cy = this.cy;
    if (e.state === 'slam' && e.t > 30 && !e.down) { ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 0.6); ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x - cx - 36, y - cy + 40, 72, e.floor - y - 40); ctx.globalAlpha = 1; }
    if (e.state === 'sweep' && e.t < 50 && t % 8 < 5) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#ff3b3b'; ctx.fillRect(e.x0 - cx, e.floor - 92 - cy, e.x1 - e.x0, 60); ctx.globalAlpha = 1; }
    this.sprite(ctx, this.S.warden[(t >> (e.phase2 ? 2 : 3)) % 2], x + (e.state === 'dying' ? (hash2(t, 9) - 0.5) * 10 : 0), y + 8, { flash, rot: e.state === 'sweep' && e.t > 50 ? -e.side * 0.2 : 0 });
    if (e.eye > 0.1) { const p = w.player, a = Math.atan2(p.y - e.y, p.x - e.x); this.sprite(ctx, this.S.wardenEye[0], x + Math.cos(a) * 8, y + Math.sin(a) * 8, { flash: e.phase2 && t % 20 < 4 }); }
  }

  drawTempest(ctx, e, x, y, w, flash) {
    const t = w.frame, cx = this.cx, cy = this.cy;
    if (e.state === 'sweep' && e.t < 52 && t % 8 < 5) { ctx.globalAlpha = 0.3; ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 26; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20, px = e.x0 + 60 + (e.x1 - e.x0 - 120) * u - cx, py = e.floor - 46 - 150 * Math.abs(u * 2 - 1) ** 2.4 - cy; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); ctx.globalAlpha = 1; }
    if (e.wind) { ctx.globalAlpha = 0.45; ctx.fillStyle = '#d8ecff'; for (let i = 0; i < 56; i++) { const s = 9 + hash2(i, 5) * 9, l = 18 + hash2(i, 6) * 46, q = mod(e.wind * t * s + hash2(i, 7) * (W + 120), W + 120) - 60; ctx.fillRect(Math.round(q), Math.round(hash2(i, 8) * H), l, 1); } ctx.globalAlpha = 1; }
    this.sprite(ctx, this.S.tempest[(t >> (e.phase2 ? 1 : 2)) % 4], x + (e.state === 'dying' ? (hash2(t, 9) - 0.5) * 10 : 0), y + 6, { flash, rot: e.state === 'sweep' && e.t > 52 ? -e.side * 0.22 : Math.sin(t * 0.04) * 0.04 });
    if (e.eye > 0.1) { const p = w.player, a = Math.atan2(p.y - e.y, p.x - e.x); this.sprite(ctx, this.S.tempestEye[0], x + Math.cos(a) * 7, y + Math.sin(a) * 7, { flash: e.phase2 && t % 20 < 4 }); }
    if (e.state === 'bolts' && t % 6 < 3) for (let i = 0; i < 4; i++) { const a = hash2(t >> 1, i) * TAU; ctx.fillStyle = i % 2 ? '#ffe98a' : '#ffffff'; ctx.fillRect(Math.round(x - cx + Math.cos(a) * 52), Math.round(y - cy + Math.sin(a) * 46), 6, 2); }
  }

  /** A column that crackles while it charges and then strikes. Also drawn for strikes called by a boss. */
  drawLightning(ctx, e, t) {
    const x = Math.round(e.x - this.cx), y = Math.round(e.y - this.cy), h = e.get('height'), hw = e.hw;
    if (e.warn > 0) {
      const k = e.warn; ctx.globalAlpha = 0.1 + 0.16 * k; ctx.fillStyle = '#ffe98a'; ctx.fillRect(x - hw, y - h, hw * 2, h); ctx.globalAlpha = 1;
      ctx.fillStyle = t % 6 < 3 ? '#ffd84a' : '#ffffff'; ctx.fillRect(x - hw, y - 3, hw * 2, 3); const g = Math.round(hw * k); ctx.fillRect(x - g, y - 6, g * 2, 2);
      for (let i = 0; i < 3 + k * 7; i++) ctx.fillRect(Math.round(x + (hash2(t >> 1, i) - 0.5) * hw * 2), Math.round(y - hash2(t >> 1, i, 2) * 60 * k - 4), 2, 4);
      if (t % 20 < 12) text(ctx, '!', x, y - 34, '#ffe23a', { align: 0.5, scale: 2, shadow: '#3a2a08' });
    } else if (e.live) for (const [w, c, s] of [[14, '#ffd84a66', 1], [7, '#ffe98a', 1], [3, '#ffffff', 1], [2, '#ffffff', 2]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x + (s - 1) * 10, y - h); for (let q = h - 26, i = 0; q > 0; q -= 26, i++) ctx.lineTo(x + (hash2(i, t >> 1, s) - 0.5) * hw * 1.3, y - q); ctx.lineTo(x, y); ctx.stroke(); }
    else { ctx.fillStyle = '#ffd84a55'; ctx.fillRect(x - hw, y - 2, hw * 2, 2); }
  }

  /** An arrow at the edge of the screen while a boss is outside it. */
  bossMarker(ctx, b, t) {
    const x = (b.x - this.cx) * U, side = x < -20 ? -1 : x > UI_W + 20 ? 1 : 0; if (!side || b.state === 'sleep') return;
    const y = Math.round(clamp((b.y - this.cy) * U, 60, UI_H - 60)), X = side < 0 ? 8 : UI_W - 9, c = (t >> 3) % 2 ? '#ffe23a' : '#ff5a5a';
    for (let k = 0; k < 9; k++) { ctx.fillStyle = '#1a1030'; ctx.fillRect(X - side * (k - 4) - 2, y - k - 1, 5, k * 2 + 3); }
    for (let k = 0; k < 8; k++) { ctx.fillStyle = c; ctx.fillRect(X - side * (k - 4), y - k, 1, k * 2 + 1); }
  }

  drawGust(ctx, e) {
    const w = e.get('width'), h = e.get('height'), d = +e.get('dir'), x0 = e.x - w / 2 - this.cx, y0 = e.y - h / 2 - this.cy, t = this.t; if (x0 > this.vw || x0 + w < 0 || y0 > this.vh || y0 + h < 0) return;
    const a0 = Math.max(0, x0), a1 = Math.min(this.vw, x0 + w); const tint = ctx.createLinearGradient(x0, 0, x0 + w, 0), soft = Math.min(0.5, 110 / w); for (const [q, c] of [[0, '#1f7fd000'], [soft, '#1f7fd0'], [1 - soft, '#1f7fd0'], [1, '#1f7fd000']]) tint.addColorStop(q, c); ctx.fillStyle = tint; for (let k = 0; k < 4; k++) { ctx.globalAlpha = 0.05; ctx.fillRect(a0, Math.round(y0 + k * h * 0.07), a1 - a0, Math.round(h * (1 - k * 0.14))); } // tint, so the streaks show on a pale sky
    for (let i = 0; i < (w * h) / 2600; i++) {
      const s = hash2(i, 15), q = mod(d * t * (6 + s * 9) + s * 5000, w), l = 24 + hash2(i, 16) * 60, a = Math.min(1, q / 90, (w - q) / 90); if (x0 + q > this.vw || x0 + q + l < 0) continue;
      ctx.globalAlpha = clamp(a, 0, 1) * 0.65; ctx.fillStyle = i % 3 === 0 ? '#2f7fc4' : i % 3 === 1 ? '#ffffff' : '#9af4ff'; ctx.fillRect(Math.round(x0 + q), Math.round(y0 + hash2(i, 17) * h + Math.sin(q * 0.02 + i) * 6), Math.round(l), 1 + (i % 4 === 0 ? 1 : 0));
    }
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff'; for (let q = mod(d * t * 5, 64); q < w; q += 64) { const X = Math.round(x0 + q); if (X > -20 && X < this.vw + 20) for (const y of [y0 + 4, y0 + h - 6]) for (let k = 0; k < 5; k++) ctx.fillRect(X - d * k * 2, Math.round(y) + k - 2, 3, 1); } ctx.globalAlpha = 1;
  }

  drawGoal(ctx, e, w) {
    const t = w.frame, x = e.x - this.cx, y = e.y - this.cy;
    ctx.globalAlpha = w.finished ? 0.9 : 0.55; for (let i = 0; i < 12; i++) { const h = 100; ctx.fillStyle = i % 2 ? '#22d3ee' : '#9af4ff'; const q = mod(i * 9 + t * 0.8, h); ctx.fillRect(Math.round(x - 40), Math.round(y - 34 + q), 80, 3); } ctx.globalAlpha = 1;
    this.sprite(ctx, this.S.goal[(t >> 3) % 4], e.x, e.y - 6);
  }

  bubble(ctx, s, x, y, k) {
    const words = s.split(' '), lines = ['']; for (const q of words) { const l = lines[lines.length - 1]; if ((l + ' ' + q).length > 26) lines.push(q); else lines[lines.length - 1] = l ? l + ' ' + q : q; }
    const w = Math.max(...lines.map((l) => l.length)) * 6 + 13, h = lines.length * 11 + 9; x = clamp(Math.round(x - w / 2), 4, UI_W - w - 4); y = Math.max(4, Math.round(y - h + (1 - k) * 8));
    ctx.globalAlpha = k; ctx.fillStyle = '#9af4ff'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#0b1c30'; ctx.fillRect(x + 1, y + 1, w - 2, h - 2); lines.forEach((l, i) => text(ctx, l, x + 7, y + 6 + i * 11, '#ffffff')); ctx.globalAlpha = 1;
  }

  drawPlatform(ctx, e, x, y, t) {
    const th = this.theme(e.d.x), w = Math.round(e.hw * 2), X = Math.round(x - e.hw - this.cx), Y = Math.round(y - this.cy), B = th.body.map(css), g = css(th.glow), jig = e.type === 'crumble' && e.state === 1 ? (t % 4 < 2 ? 1 : -1) : 0;
    if (e.type === 'phase') {
      const near = e.solid ? e.left : e.back; ctx.globalAlpha = e.solid ? (e.left < 30 && t % 8 < 4 ? 0.45 : 1) : near < 24 ? 0.4 : 0.14;
      ctx.fillStyle = '#ff3df0'; ctx.fillRect(X - 1, Y - 1, w + 2, 20); ctx.fillStyle = '#160a30'; ctx.fillRect(X, Y, w, 18); ctx.fillStyle = '#f6b8ff'; ctx.fillRect(X, Y, w, 2);
      for (let i = 0; i < w - 6; i += 8) { ctx.fillStyle = hash2(i, t >> 3) > 0.6 ? '#41f0ff' : '#5b3a96'; ctx.fillRect(X + i + 2, Y + 6 + Math.floor(hash2(i, t >> 4, 2) * 6), 5, 3); }
      ctx.globalAlpha = 1; return;
    }
    ctx.fillStyle = '#0b0818'; ctx.fillRect(X - 1 + jig, Y - 1, w + 2, 18); ctx.fillStyle = B[2]; ctx.fillRect(X + jig, Y, w, 16); ctx.fillStyle = css(th.trim[1]); ctx.fillRect(X + jig, Y, w, 3); ctx.fillStyle = B[1]; ctx.fillRect(X + jig, Y + 11, w, 5);
    if (e.type === 'crumble') { ctx.fillStyle = '#0b0818'; for (let i = 14; i < w - 6; i += 22) { const o = Math.floor(hash2(i, e.d.x) * 8); ctx.fillRect(X + i + jig, Y + 3, 1, 6); ctx.fillRect(X + i + 1 + jig, Y + 8, 1, 7); ctx.fillRect(X + i - o + jig, Y + 8, o, 1); } ctx.fillStyle = css(th.accent); for (let i = 4; i < w - 8; i += 16) ctx.fillRect(X + i + jig, Y + 12, 8, 2); }
    else { ctx.fillStyle = B[3]; for (let i = 6; i < w - 4; i += 18) ctx.fillRect(X + i, Y + 6, 10, 2); for (const s of [0.2, 0.8]) { const q = Math.round(X + w * s); ctx.fillStyle = '#0b0818'; ctx.fillRect(q - 8, Y + 16, 16, 6); ctx.fillStyle = g; ctx.fillRect(q - 6, Y + 17, 12, 3); ctx.globalAlpha = 0.5; const h = 6 + ((t >> 2) % 3) * 3; ctx.fillRect(q - 4, Y + 22, 8, h); ctx.globalAlpha = 1; } }
  }

  drawBreakable(ctx, e) {
    const th = this.theme(e.d.x), b = e.box, B = th.body.map(css), X = Math.round(b.x - this.cx), Y = Math.round(b.y - this.cy);
    ctx.fillStyle = '#0b0818'; ctx.fillRect(X, Y, b.w, b.h); ctx.fillStyle = B[2]; ctx.fillRect(X + 1, Y + 1, b.w - 2, b.h - 2);
    for (let y = 0; y < b.h; y += 24) for (let x = 0; x < b.w; x += 24) { const q = Math.min(24, b.w - x), h = Math.min(24, b.h - y); ctx.fillStyle = B[1]; ctx.fillRect(X + x + 2, Y + y + 2, q - 4, h - 4); ctx.fillStyle = B[3]; ctx.fillRect(X + x + 2, Y + y + 2, q - 4, 1); ctx.fillStyle = '#0b0818'; for (let k = 0; k < 12; k++) ctx.fillRect(X + x + 5 + k, Y + y + 6 + ((k * 7 + x + y) % 5) + (k >> 1), 1, 2); }
    ctx.fillStyle = css(th.accent); for (let x = 0; x < b.w - 6; x += 12) ctx.fillRect(X + x + 2, Y + b.h - 5, 7, 3);
  }

  drawSpikes(ctx, e) {
    const w = e.get('width'), s = e.get('side'), n = Math.floor(w / 16); ctx.save(); ctx.translate(Math.round(e.x - this.cx), Math.round(e.y - this.cy)); ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[s]);
    for (let i = 0; i < n; i++) { const x = -w / 2 + i * 16; for (let y = 0; y < 20; y++) { const q = Math.ceil(y * 0.4); ctx.fillStyle = '#0b0818'; ctx.fillRect(x + 7 - q, y - 20, q * 2 + 2, 1); ctx.fillStyle = y < 4 ? '#ffffff' : '#b9c7d6'; ctx.fillRect(x + 8 - q, y - 20, q, 1); ctx.fillStyle = '#5c6b7e'; ctx.fillRect(x + 8, y - 20, q, 1); } }
    ctx.fillStyle = '#ff5a36'; ctx.fillRect(-w / 2, -3, w, 3); ctx.restore();
  }

  drawLaser(ctx, e, t) {
    const x0 = e.x - this.cx, y0 = e.y - this.cy, x1 = e.ex - this.cx, y1 = e.ey - this.cy;
    if (e.live || e.warn) for (const [w, c] of e.live ? [[9, '#ff3b3b55'], [5, '#ff3b3b'], [2 + (t % 4 < 2 ? 1 : 0), '#fff0d8']] : t % 6 < 3 ? [[1, '#ff3b3b']] : []) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    for (const [x, y] of [[x0, y0], [x1, y1]]) { ctx.fillStyle = '#0b0818'; ctx.fillRect(x - 9, y - 6, 18, 12); ctx.fillStyle = '#7c8ca1'; ctx.fillRect(x - 8, y - 5, 16, 10); ctx.fillStyle = '#f1f7fb'; ctx.fillRect(x - 8, y - 5, 16, 1); ctx.fillStyle = e.live ? '#ff3b3b' : e.warn ? '#ffc52e' : '#5a0a18'; ctx.fillRect(x - 4, y - 2, 8, 4); }
  }

  drawFan(ctx, e) {
    const w = e.get('width'), h = e.get('height'), x = e.x - this.cx, y = e.y - this.cy, t = this.t; if (x < -w || x > this.vw + w || y < -20 || y - h > this.vh) return;
    for (let i = 0; i < w / 5; i++) { const s = hash2(i, 5), q = mod(t * (3 + s * 4) + s * 900, h), a = Math.min(1, q / 50, (h - q) / 160); ctx.globalAlpha = clamp(a, 0, 1) * 0.55; ctx.fillStyle = i % 3 ? '#ffffff' : '#9af4ff'; ctx.fillRect(Math.round(x - w / 2 + hash2(i, 6) * w), Math.round(y - q), 1 + (i % 2), 10 + s * 16); }
    ctx.globalAlpha = 1; for (let q = -w / 2 + 36; q <= w / 2 - 34; q += 72) this.sprite(ctx, this.S.fan[(t >> 1) % 3], e.x + q, e.y - 4);
  }

  drawGoo(ctx, e) {
    const w = e.get('width'), h = e.get('height'), t = this.t, x0 = Math.max(0, Math.round(e.x - w / 2 - this.cx)), x1 = Math.min(this.vw, Math.round(e.x + w / 2 - this.cx)), y = Math.round(e.y - this.cy);
    for (let x = x0; x < x1; x += 2) { const wx = x + this.cx, s = Math.round(Math.sin(wx * 0.05 + t * 0.06) * 2 + Math.sin(wx * 0.021 - t * 0.04) * 2); ctx.fillStyle = '#ff3df0'; ctx.fillRect(x, y + s, 2, 2); ctx.fillStyle = '#7a1c86'; ctx.fillRect(x, y + s + 2, 2, 3); ctx.fillStyle = '#14081f'; ctx.fillRect(x, y + s + 5, 2, h - s - 5); }
    for (let i = 0; i < w / 40; i++) { const k = mod(t * 0.7 + hash2(i, 8) * 200, 60), x = Math.round(e.x - w / 2 + hash2(i, 9) * w - this.cx); ctx.fillStyle = hash2(i, 4) > 0.5 ? '#ff3df0' : '#41f0ff'; ctx.globalAlpha = 1 - k / 60; ctx.fillRect(x, y - k * 0.5, 3, 3); } ctx.globalAlpha = 1;
  }

  drawTide(ctx, e) {
    if (!e.active) return; if (e.get('look') === 'storm') return this.drawStormWall(ctx, e); const x = Math.round(e.wall - this.cx), t = this.t; if (x < -40) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 0.3); for (let y = 0; y < H; y += 12) { ctx.fillStyle = hash2(y, t >> 2) > 0.5 ? '#ff3df0' : '#41f0ff'; ctx.fillRect(0, y, 2 + hash2(y, t >> 2, 3) * 8, 9); } ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = e.over ? clamp(1 - e.fadeT / 90, 0, 1) : 1;
    for (let y = 0; y < H; y += 8) { const o = Math.round((hash2(y >> 3, t >> 2, 1) - 0.4) * 46 + Math.sin(y * 0.05 + t * 0.1) * 12); ctx.fillStyle = '#07030f'; ctx.fillRect(0, y, Math.max(0, x + o), 8); ctx.fillStyle = '#ff3df0'; ctx.fillRect(x + o, y, 6, 8); ctx.fillStyle = '#41f0ff'; ctx.fillRect(x + o + 6, y + 2, 3, 4); if (hash2(y, t >> 3, 2) > 0.75) { ctx.fillStyle = '#5a1470'; ctx.fillRect(Math.max(0, x + o - 90 + hash2(y, t >> 3) * 60), y, 26, 4); } }
    if (x > 90) for (let i = 0; i < 5; i++) { const ex = x - 60 - (i * 70) % 210, ey = 80 + i * 92 + Math.sin(t * 0.05 + i) * 14; if (ex > -20 && mod(t + i * 37, 130) > 9) { ctx.fillStyle = '#f2d8ff'; ctx.fillRect(ex - 14, ey - 4, 28, 9); ctx.fillRect(ex - 9, ey - 7, 18, 15); ctx.fillStyle = '#ff2a3a'; ctx.fillRect(ex - 1, ey - 5, 9, 11); ctx.fillStyle = '#07030f'; ctx.fillRect(ex + 2, ey - 4, 3, 9); } }
    ctx.globalAlpha = 1;
  }

  /** The storm front: a boiling wall of cloud with lightning in it. */
  drawStormWall(ctx, e) {
    const x = Math.round(e.wall - this.cx), t = this.t, fade = e.over ? clamp(1 - e.fadeT / 90, 0, 1) : 1;
    if (x < -70) { ctx.globalAlpha = fade * (0.35 + 0.2 * Math.sin(t * 0.2)); ctx.fillStyle = '#c8dcff'; for (let y = 0; y < H; y += 14) ctx.fillRect(0, y, 3 + hash2(y, t >> 3, 3) * 9, 6); ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = fade; ctx.fillStyle = '#0d1424'; ctx.fillRect(0, 0, Math.max(0, x - 40), H);
    for (const [o, c, r] of [[-6, '#2a3552', 46], [-30, '#1a2338', 52], [-62, '#0d1424', 56]]) { ctx.fillStyle = c; for (let y = -20; y < H + 40; y += 34) { ctx.beginPath(); ctx.arc(x + o + Math.sin(y * 0.03 + t * 0.09 + o) * 14, y + Math.sin(t * 0.05 + y) * 6, r * (0.7 + 0.3 * hash2(y, 3)), 0, 7); ctx.fill(); } }
    if (this.glitchFx ? mod(t, 46) < 9 : mod(t, 90) < 6) { let q = x - 30, s = t - mod(t, 46); ctx.fillStyle = '#ffe98a'; for (let y = 0; y < H; y += 8) { const n = x - 34 + (hash2(y, s) - 0.5) * 50; ctx.fillRect(Math.round(Math.min(q, n)), y, Math.max(3, Math.abs(Math.round(n - q))), 2); ctx.fillRect(Math.round(n), y, 3, 8); q = n; } }
    ctx.globalAlpha = 1;
  }

  // ---- Flash --------------------------------------------------------------------

  tintedSheet(left, color) { const k = (left ? 'l' : 'r') + color; if (!this.tinted[k]) { const src = left ? this.sheets.left : this.sheets.right, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const q = c.getContext('2d'); q.drawImage(src, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, c.width, c.height); this.tinted[k] = c; } return this.tinted[k]; }

  /** One cell of the sheet, planted at a body centre. Also used by the Animation Lab. */
  drawCell(ctx, sheet, cell, x, y, { left = false, angle = 0, grounded = true, hr = 29, offset = [0, 0] } = {}) {
    const s = this.animData.sheet, c = s.cell, ax = left ? c - s.anchorX : s.anchorX;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (angle) ctx.rotate(angle);
    ctx.drawImage(sheet, (cell % s.cols) * c, Math.floor(cell / s.cols) * c, c, c, Math.round(-ax + (left ? -offset[0] : offset[0])), Math.round((grounded ? hr - s.footY : -s.centerY) + offset[1]), c, c);
    ctx.restore();
  }

  drawPlayer(ctx, w) {
    const p = w.player, x = lerp(p.px, p.x, this.alpha) - this.cx, y = lerp(p.py, p.y, this.alpha) - this.cy, left = (p.facing < 0) !== p.anim.flip, grounded = p.grounded || p.mode === 'grind';
    for (const g of this.fx.ghosts) { ctx.globalAlpha = (g.life / g.max) * 0.5; this.drawCell(ctx, this.tintedSheet(g.left, GHOSTS[g.gold ? 1 : 0]), g.cell, g.x - this.cx, g.y - this.cy, { left: g.left, angle: g.a, grounded: g.grounded, hr: g.hr }); }
    ctx.globalAlpha = 1;
    if (p.mode === 'held' || (p.invuln > 0 && w.frame % 6 < 3 && p.mode === 'free')) return;
    // ease the body into place when its height changes, so curling up never pops
    this.drawCell(ctx, left ? this.sheets.left : this.sheets.right, p.anim.cell, x, y, { left, angle: p.visAngle, grounded, hr: p.hr, offset: p.anim.offset });
    if (p.slash > 6 && p.slash < 19) { const k = (19 - p.slash) / 13, d = p.facing; ctx.lineWidth = 5 * (1 - k) + 1; for (const [c, o] of [['#ff3b3b', 0], ['#fff0d8', 2]]) { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(x + d * 8, y - 2, 40 - o, d > 0 ? -1.9 + k * 1.2 : Math.PI + 1.9 - k * 1.2, d > 0 ? -1.2 + k * 2.4 : Math.PI + 1.2 - k * 2.4, d < 0); ctx.stroke(); } }
    if (p.shield) { ctx.globalAlpha = 0.14 + 0.05 * Math.sin(w.frame * 0.15); ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(x, y, 38, 0, 7); ctx.fill(); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#9af4ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 38, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    // homing reticle
    if (!grounded && !p.dashUsed && !p.board && p.mode === 'free' && !p.homing) { const t = w.findTarget(p); if (t) { const r = 18 + Math.round(Math.sin(w.frame * 0.2) * 2), X = Math.round(t.x - this.cx), Y = Math.round(t.y - this.cy); ctx.fillStyle = '#8dffb0'; for (const a of [-1, 1]) for (const b of [-1, 1]) { ctx.fillRect(X + a * r - (a > 0 ? 7 : 0), Y + b * r, 7, 2); ctx.fillRect(X + a * r, Y + b * r - (b > 0 ? 7 : 0), 2, 7); } } }
  }

  // ---- screen effects --------------------------------------------------------------

  post(ctx, c, w) {
    const t = this.t;
    if (c > 0.45) { ctx.globalAlpha = (c - 0.45) * 0.22; ctx.fillStyle = '#000'; for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1); ctx.globalAlpha = 1; }
    if (!this.glitchFx || c < 0.1) return;
    // short, sparse tears: more often as corruption climbs, never a full-screen flash
    const beat = Math.floor(t / 7), roll = hash2(beat, 77);
    if (roll < (c - 0.07) * 0.42) {
      const n = 1 + Math.floor(c * 6 * hash2(beat, 78)), s = this.scratch.getContext('2d'); s.drawImage(this.view, 0, 0);
      for (let i = 0; i < n; i++) { const y = Math.floor(hash2(beat, i, 79) * H), h = 2 + Math.floor(hash2(beat, i, 80) * 12), o = Math.round((hash2(beat, i, 81) - 0.5) * 26 * c); ctx.drawImage(this.scratch, 0, y, W, h, o, y, W, h); ctx.globalAlpha = 0.3; ctx.fillStyle = i % 2 ? '#ff3df0' : '#41f0ff'; ctx.fillRect(0, y, W, 1); ctx.globalAlpha = 1; }
    }
    if (c > 0.3) for (let i = 0; i < c * 7; i++) { const k = Math.floor((t + i * 31) / 46), x = hash2(k, i, 90) * W, y = hash2(k, i, 91) * H, s = 2 + hash2(k, i, 92) * 9; ctx.globalAlpha = 0.6 * (1 - mod(t + i * 31, 46) / 46); ctx.fillStyle = i % 2 ? '#ff3df0' : '#41f0ff'; ctx.fillRect(x | 0, y | 0, s * 1.8, s * 0.5); } ctx.globalAlpha = 1;
  }

  // ---- HUD --------------------------------------------------------------------------

  drawHud(ctx, w, card) {
    const W = UI_W, H = UI_H, p = w.player, sh = '#141030', sec = Math.floor(w.time / 60), t = w.frame;
    ctx.drawImage(this.S.volt[(t >> 3) % 8], 10, 8); text(ctx, String(p.volts), 34, 11, p.volts === 0 && t % 40 < 20 ? '#ff5a5a' : '#ffffff', { scale: 2, shadow: sh });
    text(ctx, 'TIME', 12, 34, '#ffe23a', { shadow: sh }); text(ctx, `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}.${String(Math.floor(((w.time % 60) * 100) / 60)).padStart(2, '0')}`, 42, 34, '#ffffff', { shadow: sh });
    text(ctx, String(w.stats.score).padStart(7, '0'), W - 12, 11, '#ffffff', { align: 1, scale: 2, shadow: sh });
    const c = w.corruption, integ = Math.max(0, Math.round(100 - c * 100)), j = c > 0.4 && hash2(t >> 3, 4) < c * 0.3 ? 1 : 0;
    text(ctx, 'CITY INTEGRITY', W - 12 - 28 + j, 34, integ > 60 ? '#9af4ff' : integ > 25 ? '#ffc52e' : '#ff5a5a', { align: 1, shadow: sh }); text(ctx, integ + '%', W - 12, 34, '#ffffff', { align: 1, shadow: sh });
    ctx.fillStyle = sh; ctx.fillRect(W - 119, 44, 108, 6); for (let i = 0; i < 21; i++) { ctx.fillStyle = i < integ / 4.76 ? (integ > 60 ? '#22d3ee' : integ > 25 ? '#ffc52e' : '#ff3b3b') : '#2a2347'; ctx.fillRect(W - 117 + i * 5, 45 + (j && i % 4 === 0 ? 1 : 0), 4, 4); }
    // speed
    const v = p.mode === 'grind' ? Math.abs(p.gsp) : p.speed, n = Math.round((v / 27) * 24); ctx.fillStyle = sh; ctx.fillRect(10, H - 18, 124, 8); for (let i = 0; i < 24; i++) { ctx.fillStyle = i < n ? (i > 18 ? '#ff3df0' : i > 10 ? '#ffc52e' : '#22d3ee') : '#2a234799'; ctx.fillRect(12 + i * 5, H - 16, 4, 4); }
    if (p.overdrive > 0 && (p.overdrive > 90 || t % 10 < 5)) text(ctx, 'OVERDRIVE', 140, H - 18, '#ffc52e', { shadow: sh });
    if (w.boss) this.bossMarker(ctx, w.boss, w.frame);
    if (w.boss) { const b = w.boss, bw = 260, x = (W - bw) / 2; text(ctx, b.title, W / 2, H - 34, b.type === 'tempest' ? '#ffe07a' : '#ff7ad8', { align: 0.5, shadow: sh }); ctx.fillStyle = sh; ctx.fillRect(x - 2, H - 24, bw + 4, 10); ctx.fillStyle = b.flash % 6 > 2 ? '#ffffff' : '#ff3b3b'; ctx.fillRect(x, H - 22, bw * Math.max(0, b.hp / b.maxHp), 6); }
    // zone card
    const age = w.zoneT ? w.frame - w.zoneT : w.frame, z = w.level.zones[w.zone];
    if (card && age < 170 && z?.name) { const k = age < 16 ? age / 16 : age > 145 ? (170 - age) / 25 : 1, y = 92, off = (1 - k) * -W; ctx.globalAlpha = 0.82; ctx.fillStyle = '#0b0818'; ctx.fillRect(off, y, W, 46); ctx.globalAlpha = 1; ctx.fillStyle = css(this.themes[z.theme]?.glow ?? '#22d3ee'); ctx.fillRect(off, y, W, 2); ctx.fillRect(-off, y + 44, W, 2); text(ctx, z.name, W / 2 + off, y + 11, '#ffffff', { align: 0.5, scale: 3 }); if (!w.zoneT && w.level.subtitle) text(ctx, w.level.subtitle, W / 2 - off, y + 52, '#ffe23a', { align: 0.5, shadow: sh }); }
  }

  // ---- dev overlay ---------------------------------------------------------------------

  drawOverlay(ctx, w) {
    const p = w.player, cx = this.cx, cy = this.cy, L = (x0, y0, x1, y1, c, lw = 1) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x0 - cx, y0 - cy); ctx.lineTo(x1 - cx, y1 - cy); ctx.stroke(); };
    for (const s of w.col.segments) { if (Math.max(s.x1, s.x2) < cx || Math.min(s.x1, s.x2) > cx + W || Math.max(s.y1, s.y2) < cy || Math.min(s.y1, s.y2) > cy + H) continue; const off = s.gate && p.loopSide(s.gate) !== s.gateSide; L(s.x1, s.y1, s.x2, s.y2, off ? '#ff5a5a55' : s.oneway ? '#ffe23a' : s.layer === 1 ? '#5affa0' : s.layer === 2 ? '#ff8bd1' : '#ffffff', off ? 1 : 2); const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2; L(mx, my, mx + s.nx * 5, my + s.ny * 5, '#22d3ee'); }
    for (const c of w.col.dynamic) if (c.enabled) for (const s of c.segments) L(s.x1 + c.x, s.y1 + c.y, s.x2 + c.x, s.y2 + c.y, '#ffa040', 2);
    for (const e of w.entities) { if (e.type === 'volt') continue; const b = e.box; if (b.x > cx + W || b.x + b.w < cx || b.y > cy + H || b.y + b.h < cy) continue; ctx.strokeStyle = e.fight ? '#ff3b3b' : '#8dffb0'; ctx.lineWidth = 1; ctx.strokeRect(b.x - cx + 0.5, b.y - cy + 0.5, b.w, b.h); }
    const b = p.box; ctx.strokeStyle = '#22d3ee'; ctx.strokeRect(b.x - cx, b.y - cy, b.w, b.h); const sb = p.slashBox; if (sb) { ctx.strokeStyle = '#ff3b3b'; ctx.strokeRect(sb.x - cx, sb.y - cy, sb.w, sb.h); }
    const c = Math.cos(p.angle), s = Math.sin(p.angle); for (const o of [0, p.wr - 2, 2 - p.wr]) L(p.x + c * o, p.y + s * o, p.x + c * o - s * (p.hr + 10), p.y + s * o + c * (p.hr + 10), o ? '#5affa0' : '#ffe23a'); L(p.x, p.y, p.x + c * p.wr, p.y + s * p.wr, '#ff8bd1'); L(p.x, p.y, p.x - c * p.wr, p.y - s * p.wr, '#ff8bd1');
    const vx = p.x - p.px, vy = p.y - p.py; L(p.x, p.y, p.x + vx * 6, p.y + vy * 6, '#ff3df0', 2); ctx.fillStyle = '#fff'; ctx.fillRect(p.x - cx - 1, p.y - cy - 1, 3, 3);
    const ky = w.killY(p.x); L(cx, ky, cx + W, ky, '#ff0000', 2);
  }
}
export { DECOR };
