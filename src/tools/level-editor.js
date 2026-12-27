// F3: Level Editor. Works on the same JSON the game loads, and draws it with the
// game's own renderer, so what you see is what you play.

import { h } from './dom.js';
import { SHAPES, make, boundsOf, hits, anchorOf, moveFrom, mirror, groundOffset, freshId } from './level-model.js';
import { formatLevel, formatThemes, replaceContents, History } from './format.js';
import { askText, askYes } from './dialog.js';
import { ThemePanel } from './theme-panel.js';
import { World } from '../game/world.js';
import { emptyLevel, normalizeLevel, pieceOutline, levelBounds, zoneIndexAt, corruptionAt } from '../game/level.js';
import { REGISTRY, prop, roleOf, voltPositions } from '../game/entities.js';
import { validateLevel } from '../game/validate.js';
import { flatten } from '../physics/geometry.js';
import { DECOR } from '../render/sprites.js';
import { WILD_DECOR } from '../render/wild-sprites.js';
import { isWild } from '../render/theme-schema.js';
import { css, mix } from '../core/pixels.js';
import { isTyping } from '../core/input.js';
import { isMod, combo, TOKENS } from '../core/hints.js';

const LISTS = ['entities', 'decor', 'loops', 'rails', 'terrain'];
const TABS = { edit: 'Selection', level: 'Level', themes: 'Themes', checks: 'Checks' };
const clone = (o) => structuredClone(o);
const MARKS = { switch: '⇄', meteor: '☄', tide: '≋' }; // things with nothing to see until the game runs
const WILD = { Pickups: 'Wild pickups and flow', Flow: 'Wild pickups and flow', Movement: 'Wild movement', Platforms: 'Wild platforms', Hazards: 'Wild hazards', Enemies: 'Wild beasts' };
/** Show what hides, sleeps or comes and goes. */
function pose(e) {
  if (e.isBoss) { e.state = 'editor'; if (e.type !== 'gravelmaw') e.y = e.py = e.stand ?? e.floor - 60; } if (e.type === 'wraith') e.vis = 1; if (e.type === 'lightning') e.warn = 0.6; if (e.type === 'geyser') e.level = 0.6;
  if (e.type === 'mole') { e.up = 1; e.place(); e.px = e.x; e.py = e.y; } if (e.type === 'boulder') Object.defineProperty(e, 'next', { value: 45 }); if (e.type === 'pike') { e.out = true; e.y = e.py = e.d.y - 16; e.a = -0.5 * e.dir; }
}

export function open(app, el) { return new LevelEditor(app, el); }

class LevelEditor {
  constructor(app, el) {
    this.app = app; this.r = app.renderer; this.el = el;
    // survives playtests, so coming back finds everything where it was
    this.S = app.editor ??= { v: { x: 0, y: 0, zoom: 0.5, w: 800, h: 600 }, grid: 10, ground: true, backdrop: 0.5, decor: true, collision: false, tab: 'edit', themesDisk: formatThemes(app.themes), clip: [] };
    this.sel = []; this.verts = new Set(); this.mode = null; this.drag = null; this.mouse = null; this.painted = null; this.problems = [];
    this.r.maxChunks = 700;
    this.build();
    this.on = [[window, 'keydown', (e) => this.key(e)], [window, 'keyup', (e) => { if (e.code === 'Space') { this.space = false; this.cursor(); } }]];
    for (const [t, n, f] of this.on) t.addEventListener(n, f);
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(this.view); this.resize();
    if (this.S.level) this.restore(this.S.hist.now, false); else this.load(app.levelName, app.level);
    this.listLevels();
  }

  close() {
    for (const [t, n, f] of this.on) t.removeEventListener(n, f);
    this.watch.disconnect(); cancelAnimationFrame(this.raf); this.closed = true; this.r.maxChunks = 260;
  }

  // ---- files ------------------------------------------------------------------

  get level() { return this.S.level; }
  get draftKey() { return 'ftr-draft:' + this.S.name; }

  load(name, raw) {
    const S = this.S, level = normalizeLevel(raw), json = JSON.stringify(level);
    Object.assign(S, { name, disk: json, hist: new History(json, []) });
    const draft = this.app.manual ? null : localStorage.getItem(this.draftKey);
    if (draft && draft !== json) { S.hist.commit(draft, []); this.app.toast('Restored your unsaved changes to this level. Undo goes back to the saved version.', 7000); }
    this.restore(S.hist.now, false);
    const s = S.level.start; S.v.zoom = 0.8 * this.dpr; S.v.x = s.x - S.v.w / S.v.zoom / 3; S.v.y = s.y - S.v.h / S.v.zoom / 1.7; this.invalidate();
  }
  async openFile(name) {
    try { const r = await fetch('data/levels/' + name, { cache: 'no-store' }); if (!r.ok) throw new Error('not found'); this.load(name, await r.json()); } catch (e) { this.app.toast(`Could not open ${name}: ${e.message}`); }
    this.listLevels();
  }
  async listLevels() {
    const names = (await window.ftr?.list('data/levels')) ?? []; if (!names.includes(this.S.name)) names.push(this.S.name); if (this.closed) return;
    this.names = names; this.files.replaceChildren(...names.map((n) => h('option', { value: n, selected: n === this.S.name }, n.replace('.json', ''))));
  }
  async newLevel() {
    const n = await this.askName('Name for the new level', 'level' + (this.names.length + 1)); if (!n) return;
    const l = emptyLevel(n.toUpperCase()); l.zones[0].name = 'NEW ZONE'; l.entities.push({ type: 'goal', x: 1080, y: 1000 });
    this.load(n + '.json', l); this.S.disk = null; this.refreshBar(); this.listLevels();
  }
  async saveAs() { const n = await this.askName('Save this level as', this.S.name.replace('.json', '') + '-copy'); if (!n) return; this.S.name = n + '.json'; this.S.disk = null; await this.save(); this.listLevels(); }
  async askName(title, value) {
    const n = (await askText(title, value))?.trim().replace(/\.json$/, '').replace(/[^\w-]+/g, '-'); if (!n) return null;
    if (this.names.includes(n + '.json') && !(await askYes(`${n} already exists. Replace it?`, 'Replace'))) return null;
    return n;
  }
  get dirty() { return this.S.hist.now.json !== this.S.disk; }
  get themesDirty() { return formatThemes(this.app.themes) !== this.S.themesDisk; }
  async save() {
    const S = this.S, json = S.hist.now.json, themes = formatThemes(this.app.themes), done = [];
    if (await this.app.save('data/levels/' + S.name, formatLevel(S.level))) { S.disk = json; localStorage.removeItem(this.draftKey); done.push(S.name); }
    if (themes !== S.themesDisk && (await this.app.save('data/themes.json', themes))) { S.themesDisk = themes; done.push('themes.json'); }
    if (done.length) this.app.toast('Saved ' + done.join(' and ') + (this.problems.length ? `. ${this.problems.length} check${this.problems.length > 1 ? 's' : ''} to look at.` : ''));
    this.refreshBar(); if (S.tab === 'themes') this.panel();
    return done;
  }

  // ---- changing things ----------------------------------------------------------

  keysOf(sel) { return sel.map(({ k, o }) => [k, k === 'start' ? 0 : this.level[k].indexOf(o)]); }
  /** One undo step. Call after changing this.level. */
  commit(keepPanel = false) {
    this.level.zones.sort((a, b) => a.x - b.x);
    if (this.S.hist.commit(JSON.stringify(this.level), this.keysOf(this.sel)) && !this.app.manual) { if (this.dirty) localStorage.setItem(this.draftKey, this.S.hist.now.json); else localStorage.removeItem(this.draftKey); }
    this.sync(); this.refreshBar(); if (!keepPanel) this.panel();
  }
  restore(state, redraw = true) {
    if (!state) return;
    const l = (this.S.level = JSON.parse(state.json));
    this.sel = (state.extra ?? []).map(([k, i]) => ({ k, o: k === 'start' ? l.start : l[k][i] })).filter((s) => s.o); this.verts.clear();
    this.sync(); this.refreshBar(); this.panel(); if (redraw) this.invalidate();
  }
  undo() { this.restore(this.S.hist.undo()); }
  redo() { this.restore(this.S.hist.redo()); }

  /** Rebuild whatever is derived from the level. While dragging, terrain art waits for the drop. */
  sync(live = false) {
    const L = this.level;
    if (!live) {
      const zones = JSON.stringify(L.zones), old = this.painted, now = new Map();
      for (const k of ['terrain', 'rails']) for (const t of L[k]) if (t.points.length > 1) now.set(JSON.stringify(t), boundsOf(k, t));
      if (!old || old.level !== this.S.name || old.zones !== zones) this.r.refresh(L);
      else {
        const boxes = [...[...now].filter(([s]) => !old.now.has(s)), ...[...old.now].filter(([s]) => !now.has(s))].map(([, b]) => ({ x0: b.x0 - 130, y0: b.y0 - 130, x1: b.x1 + 130, y1: b.y1 + 130 }));
        if (boxes.length > 8) this.r.refresh(L); else if (boxes.length) boxes.forEach((b) => this.r.refresh(L, b)); else this.r.level = L;
      }
      this.painted = { level: this.S.name, zones, now };
    }
    try {
      this.world = new World(L, { physics: this.app.physics, animations: this.app.animations, seed: 1 });
      const byData = new Map(this.world.entities.map((e) => [e.d, e])); this.inst = new Map(L.entities.map((e, i) => [e, byData.get(this.world.level.entities[i])]));
      for (const e of this.world.entities) pose(e);
      if (!live) this.problems = validateLevel(L, this.app.themes);
    } catch (e) { this.problems = [{ text: 'The level cannot be built: ' + e.message, x: L.start.x, y: L.start.y }]; }
    this.mapArt = null; this.invalidate();
  }

  select(sel) { this.sel = sel; this.verts.clear(); if (sel.length) this.S.tab = 'edit'; this.S.hist.now.extra = this.keysOf(sel); this.panel(); this.invalidate(); }
  has(o) { return this.sel.some((s) => s.o === o); }
  get piece() { return this.sel.length === 1 && this.sel[0].o.points ? this.sel[0] : null; }

  remove() {
    if (this.piece && this.verts.size) {
      const o = this.piece.o, min = this.piece.k === 'rails' || o.open ? 2 : 3;
      if (o.points.length - this.verts.size < min) { this.app.toast(`This shape needs at least ${min} points`); return; }
      o.points = o.points.filter((_, i) => !this.verts.has(i)); this.verts.clear(); this.commit(); return;
    }
    for (const { k, o } of this.sel) if (k !== 'start') { if (k === 'zones' && this.level.zones.length === 1) { this.app.toast('A level needs at least one zone'); continue; } this.level[k] = this.level[k].filter((q) => q !== o); }
    this.sel = []; this.commit();
  }
  paste(items, dx, dy) {
    const out = [];
    for (const { k, o } of items) { if (k === 'start') continue; const c = clone(o); if (c.id) c.id = freshId(this.level, { loops: 'l', rails: 'r', terrain: 't' }[k]); moveFrom(k, c, clone(o), dx, dy); this.level[k].push(c); out.push({ k, o: c }); }
    return out;
  }
  duplicate() { const s = this.paste(this.sel, 60, -40); if (s.length) { this.select(s); this.commit(); } }
  copy() { this.S.clip = this.sel.map(({ k, o }) => ({ k, o: clone(o) })); }
  pasteHere() {
    const c = this.S.clip.filter((s) => s.k !== 'start'); if (!c.length) return;
    const p = this.at(), b = this.boxOf(c), s = this.paste(c, this.snap(p.x - (b.x0 + b.x1) / 2), this.snap(p.y - b.y1)); this.select(s); this.commit();
  }
  mirrorSel() { const b = this.boxOf(this.sel); for (const { k, o } of this.sel) mirror(k, o, (b.x0 + b.x1) / 2); this.verts.clear(); this.commit(); }
  toggleSmooth() { const o = this.piece?.o; if (!o) return; const ids = this.verts.size ? [...this.verts] : o.points.map((_, i) => i), on = !ids.every((i) => o.points[i][2]); for (const i of ids) o.points[i] = on ? [o.points[i][0], o.points[i][1], 1] : o.points[i].slice(0, 2); this.commit(); }
  nudge(dx, dy) { for (const { k, o } of this.sel) if (o.points && this.verts.size) this.verts.forEach((i) => { o.points[i][0] += dx; o.points[i][1] += dy; }); else moveFrom(k, o, clone(o), dx, dy); this.commit(); }

  boxOf(sel) { const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const { k, o } of sel) { const q = boundsOf(k, o, this.inst.get(o)); if (k === 'zones') { q.y0 = q.y1 = this.S.v.y; } b.x0 = Math.min(b.x0, q.x0); b.y0 = Math.min(b.y0, q.y0); b.x1 = Math.max(b.x1, q.x1); b.y1 = Math.max(b.y1, q.y1); } return b; }

  // ---- view -----------------------------------------------------------------------

  get dpr() { return window.devicePixelRatio || 1; }
  resize() {
    const d = this.dpr, w = Math.max(50, Math.round(this.view.clientWidth * d)), hh = Math.max(50, Math.round(this.view.clientHeight * d));
    if (this.canvas.width !== w || this.canvas.height !== hh) { this.canvas.width = this.S.v.w = w; this.canvas.height = this.S.v.h = hh; }
    this.S.v.w = w; this.S.v.h = hh; this.map.width = w; this.map.height = Math.round(52 * d); this.mapArt = null; this.invalidate();
  }
  zoomTo(z, sx = this.S.v.w / 2, sy = this.S.v.h / 2) { const v = this.S.v; z = Math.min(6, Math.max(0.02, z)); v.x += sx / v.zoom - sx / z; v.y += sy / v.zoom - sy / z; v.zoom = z; this.invalidate(); }
  frame(b, margin = 1.25) { const v = this.S.v, w = Math.max(200, b.x1 - b.x0), hh = Math.max(200, b.y1 - b.y0); v.zoom = Math.min(2.5 * this.dpr, v.w / w / margin, v.h / hh / margin); v.x = (b.x0 + b.x1) / 2 - v.w / v.zoom / 2; v.y = (b.y0 + b.y1) / 2 - v.h / v.zoom / 2; this.invalidate(); }
  lookAt(x, y, zoom) { const v = this.S.v; if (zoom) v.zoom = zoom * this.dpr; v.x = x - v.w / v.zoom / 2; v.y = y - v.h / v.zoom / 2; this.invalidate(); }
  /** Mouse position in the level, or the middle of the view. */
  at() { const v = this.S.v; return this.mouse ?? { x: v.x + v.w / v.zoom / 2, y: v.y + v.h / v.zoom / 2 }; }
  toWorld(e) { const r = this.canvas.getBoundingClientRect(), v = this.S.v, sx = (e.clientX - r.left) * this.dpr, sy = (e.clientY - r.top) * this.dpr; return { sx, sy, x: v.x + sx / v.zoom, y: v.y + sy / v.zoom }; }
  snap(n, e) { const g = e && isMod(e) ? 0 : this.S.grid; return g ? Math.round(n / g) * g : Math.round(n); }

  invalidate() {
    if (this.closed || !this.world) return;
    if (this.app.manual) { this.draw(); return; }
    this.raf ||= requestAnimationFrame(() => { this.raf = 0; this.draw(); });
  }
  draw() {
    const v = this.S.v, ctx = (this.ctx ??= this.canvas.getContext('2d', { alpha: false }));
    const done = this.r.renderEditor(ctx, this.world, v, { backdrop: this.S.backdrop, decor: this.S.decor, ms: this.app.manual ? 1e9 : 14 });
    this.overlay(ctx, v); this.drawMap(); this.status();
    if (!done) this.invalidate();
  }

  overlay(ctx, v) {
    const S = this.S, z = v.zoom, u = this.dpr, L = this.level, X = (x) => (x - v.x) * z, Y = (y) => (y - v.y) * z;
    const line = (pts, c, w = 1, closed = false, dash = []) => { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.setLineDash(dash.map((d) => d * u)); ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](X(p.x ?? p[0]), Y(p.y ?? p[1]))); if (closed) ctx.closePath(); ctx.stroke(); ctx.setLineDash([]); };
    const label = (s, x, y, c = '#fff', bg = '#0b0818dd') => { ctx.font = `${11 * u}px "Segoe UI", sans-serif`; const w = ctx.measureText(s).width; ctx.fillStyle = bg; ctx.fillRect(x, y, w + 10 * u, 17 * u); ctx.fillStyle = c; ctx.fillText(s, x + 5 * u, y + 12.5 * u); return w + 10 * u; };
    const rect = (b, c, dash) => { ctx.strokeStyle = c; ctx.lineWidth = u; ctx.setLineDash(dash ? [4 * u, 3 * u] : []); ctx.strokeRect(X(b.x0), Y(b.y0), (b.x1 - b.x0) * z, (b.y1 - b.y0) * z); ctx.setLineDash([]); };
    this.pen = { X, Y, line, label, rect, z, u, ctx };

    let g = S.grid; if (g) { while (g * z < 16 * u) g *= 5; ctx.fillStyle = '#ffffff12'; for (let x = Math.ceil(v.x / g) * g; X(x) < v.w; x += g) ctx.fillRect(Math.round(X(x)), 0, x % (g * 5) ? 1 : 2, v.h); for (let y = Math.ceil(v.y / g) * g; Y(y) < v.h; y += g) ctx.fillRect(0, Math.round(Y(y)), v.w, y % (g * 5) ? 1 : 2); }
    line([[v.x, L.killY], [v.x + v.w / z, L.killY]], '#ff4a4a', 1.5, false, [8, 6]); if (Y(L.killY) > 0 && Y(L.killY) < v.h) label('Kill line', 8 * u, Y(L.killY) - 20 * u, '#ff8a8a');

    if (S.collision) {
      const seg = (s, dx = 0, dy = 0, c) => { const a = [s.x1 + dx, s.y1 + dy], b = [s.x2 + dx, s.y2 + dy]; if (Math.max(X(a[0]), X(b[0])) < 0 || Math.min(X(a[0]), X(b[0])) > v.w) return; line([a, b], c ?? (s.gate ? '#ff8bd1' : s.oneway ? '#ffe23a' : s.layer === 1 ? '#5affa0' : s.layer === 2 ? '#ffa040' : '#ffffff'), 2); if (z > 0.7) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; line([[mx, my], [mx + s.nx * 6, my + s.ny * 6]], '#22d3ee'); } };
      for (const s of this.world.col.segments) seg(s); for (const c of this.world.col.dynamic) for (const s of c.segments) seg(s, c.x, c.y, '#ffa040');
      if (z > 0.15) for (const e of this.world.entities) { const b = e.box; rect({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }, '#8dffb088'); }
    }

    for (const e of L.entities) if (this.has(e) || roleOf(e.type) in MARKS) this.gizmo(e, this.has(e));
    // Flash marks the start
    const st = L.start; ctx.save(); ctx.setTransform(z, 0, 0, z, X(st.x), Y(st.y)); this.r.drawCell(ctx, this.r.sheets.right, 0, 0, 0); ctx.restore(); if (z > 0.12) label('Start', X(st.x) - 18 * u, Y(st.y) - 34 * z - 20 * u, '#8dffb0');

    for (const [i, q] of L.zones.entries()) {
      const on = this.has(q), c = css(this.app.themes[q.theme]?.glow ?? '#ffffff'); if (i) line([[q.x, v.y], [q.x, v.y + v.h / z]], c, on ? 3 : 1.5, false, [10, 5]);
      const here = i === zoneIndexAt(L, v.x), px = here ? Math.max(0, X(q.x)) : X(q.x); if (px < v.w && px >= 0) label(`${q.name || q.theme}  ${Math.round(q.corruption * 100)}%`, px, 0, on ? '#06202a' : '#ffffff', on ? '#22d3ee' : '#0b0818dd');
    }

    if (z > 0.05) for (const p of this.problems) { const x = X(p.x), y = Y(p.y); if (x < -20 || x > v.w + 20) continue; ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(x, y - 44 * u, 8 * u, 0, 7); ctx.fill(); ctx.fillRect(x - u, y - 38 * u, 2 * u, 30 * u); ctx.fillStyle = '#fff'; ctx.font = `bold ${12 * u}px sans-serif`; ctx.fillText('!', x - 2 * u, y - 40 * u); }

    for (const { k, o } of this.sel) {
      if (k === 'terrain') { line(pieceOutline(o), '#22d3ee', 2, !o.open); } else if (k === 'rails') line(flatten(o.points), '#22d3ee', 3);
      else if (k === 'loops') { ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(X(o.x), Y(o.y - o.r), o.r * z, 0, 7); ctx.stroke(); this.dot(o.x + o.r, o.y - o.r, true, false); } else if (k !== 'zones') rect(boundsOf(k, o, this.inst.get(o)), '#22d3ee', false);
    }
    const p = this.piece?.o;
    if (p) {
      for (const m of this.mids(p)) { ctx.fillStyle = '#0b0818'; ctx.fillRect(X(m.x) - 5 * u, Y(m.y) - 5 * u, 10 * u, 10 * u); ctx.fillStyle = '#9af4ff'; ctx.fillRect(X(m.x) - 4 * u, Y(m.y) - u, 8 * u, 2 * u); ctx.fillRect(X(m.x) - u, Y(m.y) - 4 * u, 2 * u, 8 * u); }
      p.points.forEach((q, i) => this.dot(q[0], q[1], q[2], this.verts.has(i)));
    }

    const m = this.mode;
    if (m?.pts) { const pts = [...m.pts, ...(this.mouse ? [[this.snap(this.mouse.x), this.snap(this.mouse.y), this.shift ? 1 : 0]] : [])]; if (pts.length > 1) line(flatten(pts), '#ffe23a', 2, m.kind === 'terrain' && pts.length > 2); pts.forEach((q) => this.dot(q[0], q[1], q[2], false)); }
    else if (m && this.mouse) { const s = this.spot(m); const { kind, o } = make(L, m.item, s.x, s.y, L.zones[zoneIndexAt(L, s.x)].theme); if (o.points) line(o.open || kind === 'rails' ? flatten(o.points) : pieceOutline(o), '#ffe23a', 2, !o.open && kind !== 'rails'); else if (kind === 'loops') { ctx.strokeStyle = '#ffe23a'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(X(o.x), Y(o.y - o.r), o.r * z, 0, 7); ctx.stroke(); } else if (kind === 'zones') line([[o.x, v.y], [o.x, v.y + v.h / z]], '#ffe23a', 2); else { const art = this.S.thumbs?.get(m.item), b = boundsOf(kind, o); if (art) { ctx.globalAlpha = 0.8; const s = art.scaleUsed; ctx.drawImage(art, X(art.box.x0 + o.x), Y(art.box.y0 + o.y), (art.width / s) * z, (art.height / s) * z); ctx.globalAlpha = 1; } rect(b, '#ffe23a', true); } }
    if (this.drag?.box) { const b = this.drag.box; ctx.fillStyle = '#22d3ee22'; ctx.fillRect(X(b.x0), Y(b.y0), (b.x1 - b.x0) * z, (b.y1 - b.y0) * z); rect(b, '#22d3ee'); }
  }
  dot(x, y, smooth, on) { const { X, Y, u, ctx } = this.pen, r = 5 * u; ctx.fillStyle = on ? '#ffe23a' : '#ffffff'; ctx.strokeStyle = '#0b0818'; ctx.lineWidth = 2 * u; ctx.beginPath(); if (smooth) ctx.arc(X(x), Y(y), r, 0, 7); else ctx.rect(X(x) - r + u, Y(y) - r + u, r * 2 - 2 * u, r * 2 - 2 * u); ctx.stroke(); ctx.fill(); }

  /** What an object does, drawn as lines: reach, path, timing area. */
  gizmo(e, on) {
    const { X, Y, line, label, rect, z, u } = this.pen, p = (k) => prop(e, k), c = on ? '#ffe23a' : '#ffe23a99', box = (w, up, down) => rect({ x0: e.x - w / 2, y0: e.y - up, x1: e.x + w / 2, y1: e.y + down }, c, true);
    if (X(e.x) < -9000 || X(e.x) > this.S.v.w + 2000) return;
    const road = (pts) => line(pts, c, 2, false, [5, 4]), dir = () => +p('dir');
    switch (roleOf(e.type)) {
      case 'vine': { const l = p('length'), a = Math.max(8, p('swing')) * Math.PI / 180; road(Array.from({ length: 21 }, (_, i) => { const q = a * (i / 10 - 1); return [e.x + Math.sin(q) * l, e.y + Math.cos(q) * l]; })); break; }
      case 'leaf': { const d = p('drop'); road(Array.from({ length: Math.ceil(d / 20) + 1 }, (_, i) => { const s = Math.min(d, i * 20); return [e.x + Math.sin((s / 260) * Math.PI) * p('sway'), e.y + s]; })); break; }
      case 'pike': road(Array.from({ length: 21 }, (_, i) => { const q = i / 20; return [e.x + p('range') * q, e.y + 24 - (p('height') + 24) * 4 * q * (1 - q)]; })); break;
      case 'boulder': road([[e.x, e.y], [e.x + dir() * p('range'), e.y]]); if (z > 0.15) label(dir() > 0 ? 'Rolls →' : '← Rolls', X(e.x) - 24 * u, Y(e.y) - 52 * u, c); break;
      case 'mole': if (p('range')) road([[e.x - p('range'), e.y], [e.x + p('range'), e.y]]); break;
      case 'snapper': box(100, p('reach') + 20, 0); break;
      case 'water': box(p('width'), 0, p('height')); if (p('flow') && z > 0.15) label(p('flow') > 0 ? 'Current →' : '← Current', X(e.x) - 30 * u, Y(e.y) + 8 * u, c); break;
      case 'switch': line([[e.x, e.y - p('h') / 2], [e.x, e.y + p('h') / 2]], c, 3); if (z > 0.3) label(`→${p('right').toUpperCase()}  ←${p('left').toUpperCase()}`, X(e.x) + 6 * u, Y(e.y) - 8 * u, c); break;
      case 'fan': case 'geyser': box(p('width'), p('height'), 0); break;
      case 'meteor': box(p('width'), p('fall'), 0); if (z > 0.15) label(e.type === 'chestnuts' ? 'Falling chestnuts' : 'Falling debris', X(e.x) - 38 * u, Y(e.y) - 9 * u, c); break;
      case 'tide': line([[e.x, e.y - 260], [e.x, e.y + 60]], '#ff3df0', 3); if (z > 0.15) label('Chase starts', X(e.x) + 6 * u, Y(e.y - 240), '#ff9af4'); if (on) { line([[e.x, e.y], [e.x + p('length'), e.y]], '#ff3df0', 2, false, [10, 6]); line([[e.x + p('length'), e.y - 260], [e.x + p('length'), e.y + 60]], '#ff3df0', 3); line([[e.x - p('lead'), e.y - 200], [e.x - p('lead'), e.y + 40]], '#41f0ff', 2, false, [4, 4]); } break;
      case 'platform': { const m = p('mode'), r = p('range'); if (m === 'x') line([[e.x - r, e.y], [e.x + r, e.y]], c, 2, false, [5, 4]); if (m === 'ferry' || m === 'river') line([[e.x, e.y], [e.x + r, e.y]], c, 2, false, [5, 4]); if (m === 'y') line([[e.x, e.y - r], [e.x, e.y + r]], c, 2, false, [5, 4]); if (m === 'circle') line(Array.from({ length: 41 }, (_, i) => [e.x + Math.cos(i * 0.157) * r, e.y + Math.sin(i * 0.157) * r]), c, 2, false, [5, 4]); break; }
      case 'spring': { // where a launch from here would carry you, ignoring input
        const a = (p('angle') * Math.PI) / 180, pts = []; let x = e.x, y = e.y - 30, vx = Math.sin(a) * p('power'), vy = -Math.cos(a) * p('power'); if (Math.abs(Math.cos(a)) < 0.2) break; for (let i = 0; i < 90; i++) { pts.push([x, y]); vy += this.app.physics.gravity; x += vx; y += vy; } line(pts, c, 1.5, false, [4, 4]); break; }
      case 'cannon': { // the flight, ignoring input
        const v = p('power'), arc = (deg, col) => { const a = (deg * Math.PI) / 180, pts = []; let x = e.x + Math.sin(a) * 26, y = e.y - Math.cos(a) * 26, vx = Math.sin(a) * v, vy = -Math.cos(a) * v; for (let i = 0; i < 130; i++) { pts.push([x, y]); vy += this.app.physics.gravity; x += vx; y += vy; } line(pts, col, 1.5, false, [4, 4]); };
        if (p('swing')) { arc(p('angle') - p('swing'), '#ffe23a66'); arc(p('angle') + p('swing'), '#ffe23a66'); } arc(p('angle'), c); break; }
      case 'gust': box(p('width'), p('height') / 2, p('height') / 2); if (z > 0.15) label(+p('dir') > 0 ? 'Jet stream →' : '← Jet stream', X(e.x - p('width') / 2) + 6 * u, Y(e.y - p('height') / 2) + 4 * u, c); break;
      case 'lightning': box(p('width'), p('height'), 0); break;
      case 'ray': box(p('range') * 2, 9, 9); break;
      case 'warden': case 'tempest': case 'lodestar': case 'tusker': case 'gravelmaw': case 'frostwing': case 'hollowheart': box(p('width') ?? 900, 330, 0); break;
      case 'volts': voltPositions(e).forEach(([x, y], i, all) => { if (i) line([all[i - 1], [x, y]], '#ffe23a66'); }); break;
      case 'gazer': box(p('range') * 2, 6, 6); break;
      case 'wraith': box(p('roam') * 2, 60, 60); break;
    }
  }
  /** Handles between points; dragging one adds a point there. */
  mids(p) {
    const { zoom } = this.S.v, n = p.points.length, out = [];
    for (let i = 0; i < (p.open || this.piece.k === 'rails' ? n - 1 : n); i++) {
      const a = p.points[i], b = p.points[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) * zoom < 54 * this.dpr) continue;
      let x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      if (a[2] && b[2]) { const f = flatten(p.points, !(p.open || this.piece.k === 'rails')); let best = Infinity, q = null; for (const s of f) { const d = Math.abs(Math.hypot(s.x - a[0], s.y - a[1]) - Math.hypot(s.x - b[0], s.y - b[1])) + Math.hypot(s.x - x, s.y - y) * 0.5; if (d < best) { best = d; q = s; } } if (q) { x = q.x; y = q.y; } }
      out.push({ i: i + 1, x, y, smooth: !!(a[2] && b[2]) });
    }
    return out;
  }

  drawMap() {
    const c = this.map, ctx = c.getContext('2d'), b = levelBounds(this.level), pad = 300, s = Math.min(c.width / (b.x1 - b.x0 + pad * 2), c.height / (b.y1 - b.y0 + 200)), ox = b.x0 - (c.width / s - (b.x1 - b.x0)) / 2, oy = b.y0 - (c.height / s - (b.y1 - b.y0)) / 2, X = (x) => (x - ox) * s, Y = (y) => (y - oy) * s;
    this.mapView = { s, ox, oy };
    if (!this.mapArt) {
      const a = (this.mapArt = document.createElement('canvas')); a.width = c.width; a.height = c.height; const q = a.getContext('2d'), T = this.app.themes, L = this.level;
      for (let x = 0; x < a.width; x += 4) { const wx = ox + x / s; q.fillStyle = css(mix(T[L.zones[zoneIndexAt(L, wx)].theme]?.sky[1] ?? '#333333', '#08050f', 0.55 + 0.25 * corruptionAt(L, wx))); q.fillRect(x, 0, 4, a.height); }
      for (const t of L.terrain) { q.beginPath(); pieceOutline(t).forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.y))); q.fillStyle = q.strokeStyle = '#d9e6ff'; if (t.open) q.stroke(); else q.fill(); }
      q.strokeStyle = '#ffe066'; for (const l of L.loops) { q.beginPath(); q.arc(X(l.x), Y(l.y - l.r), l.r * s, 0, 7); q.stroke(); }
      q.strokeStyle = '#ff8bd1'; for (const r of L.rails) { q.beginPath(); flatten(r.points).forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.y))); q.stroke(); }
      for (const e of L.entities) { q.fillStyle = { Enemies: '#ff5a5a', Hazards: '#ff9a3a', Flow: '#5affa0' }[REGISTRY[e.type]?.def.group]; if (REGISTRY[e.type]?.def.group in { Enemies: 1, Hazards: 1, Flow: 1 }) q.fillRect(X(e.x) - 1, Y(e.y) - 2, 2, 3); }
    }
    ctx.drawImage(this.mapArt, 0, 0); const v = this.S.v; ctx.strokeStyle = '#ffe23a'; ctx.lineWidth = 2; ctx.strokeRect(X(v.x), Y(v.y), Math.max(4, (v.w / v.zoom) * s), Math.max(4, (v.h / v.zoom) * s));
  }

  // ---- mouse ------------------------------------------------------------------------

  /** Where a new object would land: on the grid, and on the ground if it belongs there. */
  spot(m, e) { return this.landed(...(() => { const { kind, o } = make(this.level, m.item, 0, 0, ''); return [kind, o]; })(), this.snap(this.mouse.x, e), this.snap(this.mouse.y, e), e); }
  landed(kind, o, x, y, e) {
    const off = this.S.ground && !(e && isMod(e)) ? groundOffset(kind, o) : null; if (off == null) return { x, y };
    const g = this.world.col.groundBelow(x, y - 70, 170); return g && !g.seg.loop && Math.abs(g.y - off - y) < 90 ? { x, y: Math.round(g.y - off) } : { x, y };
  }
  pick(p) {
    const slack = (4 * this.dpr) / this.S.v.zoom, out = [], st = this.level.start;
    if (Math.abs(p.x - st.x) < 16 + slack && Math.abs(p.y - st.y) < 34 + slack) out.push({ k: 'start', o: st });
    for (const k of LISTS) { if (k === 'decor' && !this.S.decor) continue; for (let i = this.level[k].length - 1; i >= 0; i--) { const o = this.level[k][i]; if (hits(k, o, p.x, p.y, slack, this.inst.get(o))) out.push({ k, o }); } }
    return out;
  }

  down(e) {
    this.canvas.setPointerCapture(e.pointerId); document.activeElement?.blur?.();
    const p = (this.mouse = this.toWorld(e)), v = this.S.v, near = (x, y, r = 9) => Math.hypot((x - p.x) * v.zoom, (y - p.y) * v.zoom) < r * this.dpr;
    if (e.button || this.space) { this.drag = { pan: true, sx: e.clientX, sy: e.clientY, x: v.x, y: v.y, button: e.button }; this.cursor(); return; }
    if (this.mode?.pts) { const q = [this.snap(p.x, e), this.snap(p.y, e)], a = this.mode.pts[0]; if (e.shiftKey) q.push(1); if (this.mode.pts.length > 2 && near(a[0], a[1], 12)) { this.finishPen(); return; } this.mode.pts.push(q); this.invalidate(); return; }
    if (this.mode) { this.place(e); return; }
    const one = this.piece?.o;
    if (one) {
      const i = one.points.findLastIndex((q) => near(q[0], q[1]));
      if (i >= 0) { if (e.shiftKey) { if (this.verts.has(i)) this.verts.delete(i); else this.verts.add(i); } else if (!this.verts.has(i)) this.verts = new Set([i]); this.drag = { verts: true, from: clone(one), i, p }; this.panel(); this.invalidate(); return; }
      const m = this.mids(one).find((q) => near(q.x, q.y, 8));
      if (m) { const q = [Math.round(m.x), Math.round(m.y)]; if (m.smooth) q.push(1); one.points.splice(m.i, 0, q); this.verts = new Set([m.i]); this.drag = { verts: true, from: clone(one), i: m.i, p, moved: true }; this.sync(true); return; }
    }
    if (this.sel.length === 1 && this.sel[0].k === 'loops' && near(this.sel[0].o.x + this.sel[0].o.r, this.sel[0].o.y - this.sel[0].o.r)) { this.drag = { radius: this.sel[0].o, p }; return; }
    if (p.sy < 18 * this.dpr) { const q = [...this.level.zones].reverse().find((s, i, all) => p.sx >= (i === all.length - 1 ? 0 : (s.x - v.x) * v.zoom)); if (q) { this.select([{ k: 'zones', o: q }]); this.drag = { move: true, p, from: [clone(q)] }; return; } }
    const under = this.pick(p), held = under.find((s) => this.has(s.o));
    if (!under.length) { this.drag = { box: { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, p, add: e.shiftKey ? this.sel : [] }; if (!e.shiftKey) this.select([]); return; }
    let cycle = null;
    if (e.shiftKey) { this.select(held ? this.sel.filter((s) => s.o !== held.o) : [...this.sel, under[0]]); if (held) return; } else if (!held) this.select([under[0]]); else if (under.length > 1 && this.sel.length === 1) cycle = under[(under.findIndex((s) => s.o === held.o) + 1) % under.length];
    if (e.altKey) { const s = this.paste(this.sel, 0, 0); if (s.length) this.select(s); }
    this.drag = { move: true, p, from: this.sel.map((s) => clone(s.o)), cycle, moved: e.altKey };
  }

  move(e) {
    const p = (this.mouse = this.toWorld(e)), d = this.drag, v = this.S.v; this.shift = e.shiftKey;
    if (!d) { if (this.mode) this.invalidate(); else this.status(); return; }
    if (d.pan) { const r = this.dpr / v.zoom; v.x = d.x - (e.clientX - d.sx) * r; v.y = d.y - (e.clientY - d.sy) * r; d.moved ||= Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4; this.invalidate(); return; }
    if (d.box) { d.box = { x0: Math.min(d.p.x, p.x), y0: Math.min(d.p.y, p.y), x1: Math.max(d.p.x, p.x), y1: Math.max(d.p.y, p.y) }; this.invalidate(); return; }
    if (!d.moved && Math.hypot(p.sx - d.p.sx, p.sy - d.p.sy) < 4 * this.dpr) return;
    d.moved = true;
    if (d.radius) { d.radius.r = Math.max(60, Math.min(600, this.snap(p.x - d.radius.x, e))); this.sync(true); return; }
    if (d.verts) {
      const o = this.piece.o, q = d.from.points[d.i], dx = this.snap(q[0] + p.x - d.p.x, e) - q[0], dy = this.snap(q[1] + p.y - d.p.y, e) - q[1];
      o.points = d.from.points.map((w, i) => (this.verts.has(i) ? [w[0] + dx, w[1] + dy, ...w.slice(2)] : w)); this.sync(true); return;
    }
    if (d.move) {
      const lead = this.sel[0], [ax, ay] = anchorOf(lead.k, d.from[0]), t = this.sel.length === 1 ? this.landed(lead.k, lead.o, this.snap(ax + p.x - d.p.x, e), this.snap(ay + p.y - d.p.y, e), e) : { x: this.snap(ax + p.x - d.p.x, e), y: this.snap(ay + p.y - d.p.y, e) };
      this.sel.forEach(({ k, o }, i) => moveFrom(k, o, d.from[i], t.x - ax, t.y - ay)); this.sync(true);
    }
  }

  up(e) {
    const d = this.drag; this.drag = null; if (!d) return;
    if (d.pan) { this.cursor(); if (!d.moved && d.button === 2 && this.mode) this.setMode(null); return; }
    if (d.box) { const b = d.box, z = this.S.v.zoom; if ((b.x1 - b.x0) * z > 5 || (b.y1 - b.y0) * z > 5) { const s = [...d.add]; for (const k of LISTS) if (k !== 'decor' || this.S.decor) for (const o of this.level[k]) { const q = boundsOf(k, o, this.inst.get(o)); if (q.x0 >= b.x0 && q.x1 <= b.x1 && q.y0 >= b.y0 && q.y1 <= b.y1 && !s.some((t) => t.o === o)) s.push({ k, o }); } this.select(s); } this.invalidate(); return; }
    if (d.moved) this.commit(); else if (d.cycle) this.select([d.cycle]);
  }

  place(e) {
    const m = this.mode, s = this.spot(m, e), { kind, o } = make(this.level, m.item, s.x, s.y, this.level.zones[zoneIndexAt(this.level, s.x)].theme);
    this.level[kind].push(o); this.sel = [{ k: kind, o }]; this.S.tab = 'edit'; if (!e.shiftKey) this.setMode(null); this.commit();
  }
  finishPen() {
    const { kind, pts } = this.mode, min = kind === 'rails' ? 2 : 3; if (pts.length < min) { this.app.toast(`Place at least ${min} points first`); return; }
    const o = { id: freshId(this.level, kind === 'rails' ? 'r' : 't'), points: pts }; this.level[kind].push(o); this.sel = [{ k: kind, o }]; this.S.tab = 'edit'; this.setMode(null); this.commit();
  }
  setMode(m) { this.mode = m; for (const b of this.palette.querySelectorAll('button')) b.classList.toggle('on', !!m && b.dataset.item === m.item); this.cursor(); this.invalidate(); }
  cursor() { this.canvas.style.cursor = this.drag?.pan ? 'grabbing' : this.space ? 'grab' : this.mode ? 'crosshair' : 'default'; }

  // ---- keys -------------------------------------------------------------------------

  key(e) {
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey, go = (f) => { e.preventDefault(); f(); };
    if (c && k === 's') return go(() => this.save());
    if (isTyping(e)) return;
    if (e.code === 'Space') return go(() => { this.space = true; this.cursor(); });
    if (c) { const f = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), d: () => this.duplicate(), c: () => this.copy(), x: () => { this.copy(); this.remove(); }, v: () => this.pasteHere(), a: () => this.select(LISTS.flatMap((l) => this.level[l].map((o) => ({ k: l, o })))) }[k]; if (f) go(f); return; }
    const step = e.shiftKey ? 1 : this.S.grid || 1, arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (arrow) return go(() => { if (this.sel.length) this.nudge(arrow[0] * step, arrow[1] * step); else { const v = this.S.v; v.x += (arrow[0] * 120 * this.dpr) / v.zoom; v.y += (arrow[1] * 120 * this.dpr) / v.zoom; this.invalidate(); } });
    const f = { delete: () => this.remove(), backspace: () => (this.mode?.pts?.length ? (this.mode.pts.pop(), this.invalidate()) : this.remove()), escape: () => (this.mode ? this.setMode(null) : this.verts.size ? (this.verts.clear(), this.panel(), this.invalidate()) : this.select([])), enter: () => this.mode?.pts && this.finishPen(), s: () => this.toggleSmooth(), m: () => this.sel.length && this.mirrorSel(), p: () => this.play(true), f: () => this.frame(this.sel.length ? this.boxOf(this.sel) : levelBounds(this.level)), g: () => { this.S.grid = this.S.grid ? 0 : 10; this.refreshBar(); this.invalidate(); }, c: () => { this.S.collision = !this.S.collision; this.refreshBar(); this.invalidate(); }, '=': () => this.zoomTo(this.S.v.zoom * 1.25), '+': () => this.zoomTo(this.S.v.zoom * 1.25), '-': () => this.zoomTo(this.S.v.zoom / 1.25) }[k];
    if (f) go(f);
  }

  /** Play this level as it is now, saved or not. */
  play(here) {
    let start = null;
    if (here) { const p = this.at(), col = this.world.col; let { x, y } = p; for (let i = 0; i < 150 && col.isInside(x, y, null); i++) y -= 20; const g = col.groundBelow(x, y, 3000); start = { x: Math.round(x), y: Math.round(g ? g.y - 40 : y) }; }
    this.app.playtest(clone(this.level), this.S.name, start);
  }

  // ---- interface --------------------------------------------------------------------

  build() {
    const S = this.S, btn = (t, f, title, cls = '') => h('button' + cls, { onclick: (e) => { e.target.blur(); f(); }, title }, t), toggle = (label, key, on, off, title) => { const b = btn(label, () => { S[key] = S[key] === on ? off : on; this.refreshBar(); this.invalidate(); }, title); b.sync = () => b.classList.toggle('on', S[key] === on); return b; };
    this.canvas = h('canvas', { style: 'width:100%;height:100%;display:block;touch-action:none' });
    this.map = h('canvas', { style: 'position:absolute;left:0;right:0;bottom:0;width:100%;height:52px;border-top:1px solid var(--line);cursor:pointer', title: 'Whole level. Click to jump.' });
    this.view = h('div.view', this.canvas, this.map);
    this.files = h('select', { title: 'Open a level', onchange: (e) => { this.openFile(e.target.value); e.target.blur(); } });
    this.undoB = btn('Undo', () => this.undo(), 'Ctrl+Z'); this.redoB = btn('Redo', () => this.redo(), 'Ctrl+Y'); this.saveB = btn('Save', () => this.save(), 'Ctrl+S', '.primary');
    this.gridB = h('select', { title: 'Grid (G). Hold Ctrl while dragging to ignore it.', onchange: (e) => { S.grid = +e.target.value; this.invalidate(); e.target.blur(); } }, [0, 5, 10, 20, 50].map((g) => h('option', { value: g }, g ? `Grid ${g}` : 'No grid')));
    this.toggles = [toggle('Stick to ground', 'ground', true, false, 'Objects that stand on ground jump to the nearest surface'), toggle('Collision', 'collision', true, false, 'Show what the physics sees (C)'), toggle('Scenery', 'decor', true, false, 'Show and allow selecting scenery'), toggle('Bright sky', 'backdrop', 1, 0.5, 'Full-strength background')];
    this.palette = h('div.side'); this.side = h('div.side'); this.tabs = h('div.row'); this.body = h('div'); this.side.append(this.tabs, this.body);
    this.stat = h('div.status');
    this.el.replaceChildren(h('div.tool',
      h('div.bar', h('h1', 'Level Editor'), this.files, btn('New', () => this.newLevel()), btn('Save as', () => this.saveAs()), this.saveB, this.undoB, this.redoB, this.gridB, this.toggles, h('span.sp'), btn('Play from start', () => this.play(false), 'Esc in the game comes back here'), btn('Play here', () => this.play(true), 'Start at the mouse, or the middle of the view (P)', '.primary'), btn('Close', () => this.app.closeTool(), 'F3')),
      h('div.cols', { style: 'grid-template-columns:212px 1fr 308px' }, this.palette, this.view, this.side), this.stat));
    const c = this.canvas; c.onpointerdown = (e) => this.down(e); c.onpointermove = (e) => this.move(e); c.onpointerup = (e) => this.up(e); c.onpointercancel = () => { this.drag = null; }; c.onpointerleave = () => { if (!this.drag) { this.mouse = null; this.invalidate(); } }; c.oncontextmenu = (e) => e.preventDefault(); c.ondblclick = () => { if (this.mode?.pts?.length > 2) { this.mode.pts.pop(); this.finishPen(); } };
    c.addEventListener('wheel', (e) => { e.preventDefault(); const p = this.toWorld(e), v = this.S.v; if (e.shiftKey) { v.x += ((e.deltaY || e.deltaX) * this.dpr) / v.zoom; this.invalidate(); } else this.zoomTo(v.zoom * Math.exp(-e.deltaY * 0.0016), p.sx, p.sy); }, { passive: false });
    const jump = (e) => { const r = this.map.getBoundingClientRect(), m = this.mapView; this.lookAt(m.ox + ((e.clientX - r.left) * this.dpr) / m.s, m.oy + ((e.clientY - r.top) * this.dpr) / m.s); }; this.map.onpointerdown = (e) => { this.map.setPointerCapture(e.pointerId); jump(e); this.map.onpointermove = jump; }; this.map.onpointerup = () => { this.map.onpointermove = null; };
    this.buildPalette();
  }

  buildPalette() {
    const groups = { 'Ground and track': [['draw:terrain', 'Draw terrain'], ['draw:rails', 'Draw rail'], ...Object.entries(SHAPES).map(([k, s]) => ['shape:' + k, s.label])] };
    const things = Object.entries(REGISTRY), scenery = Object.entries(DECOR).map(([k, d]) => ['decor:' + k, d.label, k in WILD_DECOR]);
    for (const [k, { def }] of things) if (!def.wild) (groups[def.group] ??= []).push(['entities:' + k, def.label]);
    groups.Scenery = scenery.filter((d) => !d[2]);
    for (const [k, { def }] of things) if (def.wild) (groups[WILD[def.group]] ??= []).push(['entities:' + k, def.label]); // what belongs on the planet's ground
    groups['Wild scenery'] = scenery.filter((d) => d[2]);
    const items = [], filter = h('input', { type: 'search', placeholder: 'Find an object, or "wild"', style: 'width:100%', oninput: () => { const q = filter.value.toLowerCase(); for (const [b, s] of items) b.hidden = !s.toLowerCase().includes(q); for (const g of this.palette.querySelectorAll('.pal')) g.previousSibling.hidden = g.hidden = ![...g.children].some((b) => !b.hidden); } });
    this.palette.replaceChildren(filter, ...Object.entries(groups).flatMap(([g, list]) => [h('h4', g), h('div.pal', list.map(([item, label]) => { const b = h('button', { title: label, onclick: () => { b.blur(); const on = this.mode?.item === item; this.setMode(on ? null : item.startsWith('draw:') ? { item, kind: item.slice(5), pts: [] } : { item }); } }, this.thumb(item), h('span', label)); b.dataset.item = item; items.push([b, `${g} ${label}`]); return b; }))]));
    this.r.level = this.S.level ?? this.r.level; this.painted = null;
  }
  /** Palette picture, drawn by the game's renderer. Cached for the session. */
  thumb(item) {
    const cache = (this.S.thumbs ??= new Map()); if (cache.has(item)) return cache.get(item);
    const c = h('canvas', { width: 84, height: 52 }), q = c.getContext('2d'), [group, type] = item.split(':');
    if (group === 'draw' || type === 'zone') { q.strokeStyle = '#9af4ff'; q.lineWidth = 2; q.beginPath(); (type === 'zone' ? [[42, 6], [42, 46], [42, 6], [66, 6], [60, 13], [66, 20], [42, 20]] : type === 'rails' ? [[10, 20], [30, 32], [54, 32], [74, 20]] : [[12, 34], [30, 14], [56, 20], [72, 40], [12, 34]]).forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.stroke(); cache.set(item, c); return c; }
    const T = this.app.themes, wild = REGISTRY[type]?.def.wild || type in WILD_DECOR, L = normalizeLevel({ ...emptyLevel(), terrain: [], zones: [{ x: -1e5, theme: (wild && Object.keys(T).find((k) => isWild(T[k]) && T[k].weather !== 'snow')) || Object.keys(T)[0], corruption: 0 }], start: { x: 0, y: 5000 } }), { kind, o } = make(L, item, 0, 0, ''); if (o.type === 'volts') o.count = 3; L[kind].push(o);
    const b = boundsOf(kind, o), w = b.x1 - b.x0 + 10, hh = b.y1 - b.y0 + 10, s = Math.min(1.5, 84 / w, 52 / hh), v = { zoom: s, w: 84, h: 52, x: (b.x0 + b.x1) / 2 - 42 / s, y: (b.y0 + b.y1) / 2 - 26 / s };
    this.r.setLevel(L); const world = new World(L, { physics: this.app.physics, animations: this.app.animations }); for (const e of world.entities) { pose(e); if (e.type === 'laser') e.live = true; if (e.type === 'crystal') e.ext = 1; }
    this.r.renderEditor(q, world, v, { backdrop: 0, ms: 1e9 });
    const mark = MARKS[roleOf(o.type)]; if (mark) { q.font = '26px "Segoe UI Symbol", sans-serif'; q.textAlign = 'center'; q.fillStyle = '#ffe23a'; q.fillText(mark, 42, 35); }
    c.box = { x0: v.x, y0: v.y }; c.scaleUsed = s;
    // keep the plain backdrop see-through, so the picture also works as the placing ghost
    const d = q.getImageData(0, 0, 84, 52), px = new Uint32Array(d.data.buffer); for (let i = 0; i < px.length; i++) if (px[i] === 0xff1c0b0e) px[i] = 0; q.putImageData(d, 0, 0);
    cache.set(item, c); return c;
  }

  refreshBar() {
    const { S } = this, H = S.hist; if (!H) return;
    this.undoB.disabled = !H.past.length; this.redoB.disabled = !H.future.length; this.saveB.textContent = this.dirty || this.themesDirty ? 'Save •' : 'Save'; this.saveB.title = this.dirty ? combo('Unsaved changes (Ctrl+S)') : combo('Everything is saved (Ctrl+S)'); this.gridB.value = S.grid; for (const t of this.toggles) t.sync();
    this.tabs.replaceChildren(...Object.entries(TABS).map(([k, t]) => h('button', { className: S.tab === k ? 'on' : '', onclick: () => { S.tab = k; this.refreshBar(); this.panel(); } }, k === 'checks' ? `${t} (${this.problems?.length ?? 0})` : t)));
  }
  status() {
    const v = this.S.v, m = this.mouse, L = this.level, x = m?.x ?? v.x + v.w / v.zoom / 2, q = L.zones[zoneIndexAt(L, x)];
    const tip = this.mode?.pts ? 'Click to add points. Shift+click adds a smooth point. Enter or a click on the first point finishes. Backspace removes the last one.' : this.mode ? 'Click to place. Shift+click keeps placing. Esc cancels.' : this.piece ? 'Drag points. Drag a + to add one. S switches corner and smooth. Delete removes the chosen points.' : 'Click to select, drag to move, Alt+drag to copy. Wheel zooms, right-drag or Space+drag pans.';
    this.stat.replaceChildren(h('span', m ? `${Math.round(m.x)}, ${Math.round(m.y)}` : 'x, y'), h('span', `${Math.round((v.zoom / this.dpr) * 100)}%`), h('span', `${q.name || q.theme}, corruption ${Math.round(corruptionAt(L, x) * 100)}%`), h('span', tip));
  }

  // fields: `set` changes the level live, the undo step is taken when the field is left
  field(label, input) { return h('label.field', h('span', label), input); }
  num(label, value, set, o = {}) { const i = h('input', { type: 'number', min: o.min, max: o.max, step: o.step ?? 1, value }); i.oninput = () => { if (i.value === '' || !Number.isFinite(+i.value)) return; set(+i.value); this.sync(); }; i.onchange = () => { if (i.value === '') this.panel(); else this.commit(true); }; return this.field(label, i); }
  text(label, value, set) { const i = h('input', { type: 'text', value }); i.oninput = () => { set(i.value); this.sync(); }; i.onchange = () => this.commit(true); return this.field(label, i); }
  choose(label, value, options, set) { return this.field(label, h('select', { onchange: (e) => { set(options[e.target.selectedIndex][0]); this.commit(true); } }, options.map(([v, t]) => h('option', { selected: v === value }, t)))); }
  check(label, value, set) { return this.field(label, h('input', { type: 'checkbox', checked: !!value, onchange: (e) => { set(e.target.checked); this.commit(true); } })); }
  themeField(list) { return this.choose('Theme', list[0].theme ?? '', [['', 'Same as zone'], ...Object.entries(this.app.themes).map(([k, t]) => [k, t.label ?? k])], (v) => { for (const o of list) if (v) o.theme = v; else delete o.theme; }); }

  panel() {
    if (!this.level || !this.world) return;
    const b = { edit: () => this.editPanel(), level: () => this.levelPanel(), themes: () => (this.themePanel ??= new ThemePanel(this)).build(), checks: () => [this.problems.length ? h('p', 'Click a problem to go there.') : h('p.ok', 'No problems found.'), h('div.list', this.problems.map((p) => h('button', { style: 'white-space:normal', onclick: () => this.lookAt(p.x, p.y, 0.9) }, p.text)))] }[this.S.tab]();
    this.body.replaceChildren(...[b].flat(9).filter(Boolean)); this.refreshBar();
  }

  editPanel() {
    const sel = this.sel, btn = (t, f, title, cls = '') => h('button' + cls, { onclick: f, title }, t); if (!sel.length) return h('p.dim', 'Nothing selected. Pick something from the left to place it, or click an object in the level.');
    const { k, o } = sel[0], all = sel.map((s) => s.o), same = sel.every((s) => s.k === k && s.o.type === o.type), one = sel.length === 1, out = [];
    const def = k === 'entities' ? REGISTRY[o.type]?.def : null, name = { terrain: o.open ? 'Bridge' : 'Terrain', loops: 'Loop', rails: 'Grind rail', zones: 'Zone', start: 'Start position', decor: DECOR[o.type]?.label, entities: def?.label ?? o.type }[k];
    out.push(h('h4', one ? name : same ? `${sel.length} × ${name}` : `${sel.length} objects`));
    const each = (f) => (v) => { for (const q of all) f(q, v); };
    if (same) {
      if (k === 'zones') { out.push(this.text('Name', o.name ?? '', (v) => { o.name = v; }), this.num('Starts at X', o.x, (v) => { o.x = v; }), this.choose('Theme', o.theme, Object.entries(this.app.themes).map(([q, t]) => [q, t.label ?? q]), (v) => { o.theme = v; }), this.slider('Corruption', o.corruption, (v) => { o.corruption = v; }), this.songField(o), h('p.dim', 'Corruption rises evenly from this value to the next zone’s.')); }
      else if (one && !o.points) out.push(this.num('X', o.x, (v) => { o.x = v; }), this.num('Y', o.y, (v) => { o.y = v; }));
      if (k === 'loops') out.push(this.num('Radius', o.r, each((q, v) => { q.r = Math.max(60, v); }), { min: 60, max: 600, step: 10 }), this.themeField(all), h('p.dim', 'The bottom must touch flat ground. Rough guide: enter at a speed of 10 or more for a radius of 190.'));
      if (def) for (const [key, p] of Object.entries(def.props)) { const v = prop(o, key), set = each((q, n) => { if (n === p.value) delete q[key]; else q[key] = n; }); out.push(p.kind === 'number' ? this.num(p.label, v, set, p) : p.kind === 'select' ? this.choose(p.label, v, p.options.map((q) => [q, key === 'dir' ? (q > 0 ? 'right' : 'left') : String(q)]), set) : this.text(p.label, v, set)); }
      if (def && roleOf(o.type) === 'sign') out.push(h('p.dim', `Write ${TOKENS.map((t) => `{${t}}`).join(' ')} for a button. The sign shows the name it has on the player's keyboard or gamepad.`));
      if (k === 'decor') out.push(this.choose('Layer', o.layer === 'front' ? 'front' : 'back', [['back', 'Behind Flash'], ['front', 'In front of Flash']], each((q, v) => { q.layer = v; })), this.check('Hangs from a ceiling', !!o.up, each((q, v) => { if (v) q.up = true; else delete q.up; })), this.check('Flipped', o.flip, each((q, v) => { q.flip = v; })), this.themeField(all));
      if (k === 'terrain') out.push(this.choose('Collision layer', o.layer ?? 'both', [['both', 'Always solid'], ['a', 'Layer A only'], ['b', 'Layer B only']], each((q, v) => { if (v === 'both') delete q.layer; else q.layer = v; })), this.check('One-way (jump through)', o.oneway || o.open, each((q, v) => { if (v) q.oneway = true; else delete q.oneway; if (!v) delete q.open; })), this.check('Scenery only', o.ghost, each((q, v) => { if (v) q.ghost = true; else delete q.ghost; })), o.open ? null : this.check('Plated underside (to run on upside down)', o.under, each((q, v) => { if (v) q.under = true; else delete q.under; })), this.themeField(all), o.layer ? h('p.dim', 'Flash starts on layer A. Layer switches change it.') : null);
      if (k === 'rails') out.push(this.themeField(all));
      if (one && o.points) out.push(h('p.dim', `${o.points.length} points${this.verts.size ? `, ${this.verts.size} chosen` : ''}. A stretch between two smooth points is a curve, everything else is straight.`), h('div.row', btn('Corner / smooth', () => this.toggleSmooth(), 'S')));
    }
    if (k !== 'start') out.push(h('div.row', btn('Duplicate', () => this.duplicate(), 'Ctrl+D'), btn('Mirror', () => this.mirrorSel(), 'M'), btn('Delete', () => { this.verts.clear(); this.remove(); }, 'Delete', '.danger')));
    return out;
  }
  songs() { return Object.entries(this.app.audio.music).filter(([, s]) => !s.once).map(([k, s]) => [k, s.label ?? k]); }
  songField(z) { return this.choose('Music', z.music ?? '', [['', 'Level music'], ...this.songs()], (v) => { if (v) z.music = v; else delete z.music; }); }
  slider(label, value, set, max = 1) { const o = h('span', Math.round(value * 100) + '%'), i = h('input', { type: 'range', min: 0, max, step: 0.01, value }); i.oninput = () => { set(+i.value); o.textContent = Math.round(i.value * 100) + '%'; this.sync(true); }; i.onchange = () => this.commit(true); return this.field(label, h('span', { style: 'display:flex;gap:6px' }, i, o)); }

  levelPanel() {
    const L = this.level, count = (t) => L.entities.filter((e) => REGISTRY[e.type]?.def.group === t).length;
    return [
      this.text('Name', L.name, (v) => { L.name = v; }), this.text('Subtitle', L.subtitle, (v) => { L.subtitle = v; }), this.num('Kill line Y', L.killY, (v) => { L.killY = v; }),
      this.choose('Music', L.music, this.songs(), (v) => { L.music = v; }), this.slider('Win heals', L.restore, (v) => { L.restore = v; }, 0.3), this.num('Target time (s)', L.par, (v) => { L.par = v; }, { min: 30, max: 1800, step: 5 }), h('div.row', h('button', { onclick: () => { this.select([{ k: 'start', o: L.start }]); this.lookAt(L.start.x, L.start.y); } }, 'Go to start'), h('button', { onclick: () => { const v = this.S.v, x = v.x + v.w / v.zoom / 2, y = v.y + v.h / v.zoom / 2; Object.assign(L.start, this.landed('start', L.start, Math.round(x), Math.round(y))); this.commit(); } }, 'Move start to view')),
      h('h4', 'Zones'), L.zones.map((z) => h('div', { style: 'border:1px solid var(--line);border-radius:6px;padding:4px 8px;margin:6px 0' }, this.text('Name', z.name ?? '', (v) => { z.name = v; }), this.choose('Theme', z.theme, Object.entries(this.app.themes).map(([q, t]) => [q, t.label ?? q]), (v) => { z.theme = v; }), this.slider('Corruption', z.corruption, (v) => { z.corruption = v; }), this.songField(z), h('div.row', h('button', { onclick: () => { this.select([{ k: 'zones', o: z }]); this.lookAt(z.x, this.S.v.y + this.S.v.h / this.S.v.zoom / 2); } }, `Go to x ${Math.round(z.x)}`)))),
      h('button', { onclick: () => { const v = this.S.v, x = Math.round(v.x + v.w / v.zoom / 2), z = L.zones[zoneIndexAt(L, x)]; const n = { x, theme: z.theme, corruption: Math.round(corruptionAt(L, x) * 100) / 100, name: 'NEW ZONE' }; L.zones.push(n); this.commit(); } }, 'Add a zone here'),
      h('h4', 'Contents'), h('p.dim', `${L.terrain.length} terrain pieces, ${L.loops.length} loops, ${L.rails.length} rails, ${count('Enemies')} enemies and beasts, ${count('Hazards')} hazards, ${this.world.voltTotal} volts, ${L.decor.length} scenery`),
    ];
  }

  themesEdited() { this.r.themesChanged(); this.painted = null; this.sync(); this.refreshBar(); }
  setThemes(next) { replaceContents(this.app.themes, next); this.themesEdited(); this.panel(); }
}
