// F2: Animation Lab. Two questions it answers: "which drawing shows when Flash does
// X?" (game states) and "how does that drawing play?" (animations). Edits change the
// running game's data at once; Save writes data/animations.json.

import { h } from './dom.js';
import { formatAnimations, replaceContents, History } from './format.js';
import { askText, askYes } from './dialog.js';
import { Animator, STATE_INFO, validateAnimations } from '../game/animator.js';
import { isTyping } from '../core/input.js';

const VIEW = { w: 620, h: 270 };
/** Ground speed that shows a state naturally in the preview. */
const SPEEDS = { walk: 3, jog: 6, run: 9, sprint: 14, push: 1, roll: 9, grind: 9, spindash: 8 };

export function open(app, el) { return new AnimLab(app, el); }

class AnimLab {
  constructor(app, el) {
    this.app = app; this.r = app.renderer; this.el = el;
    const S = (this.S = app.animLab ??= { anim: 'idle', state: 'idle', frame: 0, zoom: 2, onion: false, guides: true, playing: !app.manual, speed: 1, replace: false });
    S.disk ??= formatAnimations(app.animations); S.hist ??= new History(JSON.stringify(app.animations), ['idle', 'idle']);
    this.t = 0; this.player = new Animator(app.animations); this.picks = {};
    this.build(); this.refresh();
    this.on = (e) => this.key(e); addEventListener('keydown', this.on);
    this.last = 0; const loop = (now) => { if (this.closed) return; this.raf = requestAnimationFrame(loop); if (app.manual) return; const dt = Math.min(100, now - (this.last || now)); this.last = now; this.t += (dt * 60 * S.speed) / 1000; let n = Math.floor(this.t); this.t -= n; if (S.playing) while (n-- > 0) this.tick(); this.draw(); };
    this.raf = requestAnimationFrame(loop); this.draw();
  }
  close() { this.closed = true; cancelAnimationFrame(this.raf); removeEventListener('keydown', this.on); }

  get data() { return this.app.animations; }
  get anim() { return this.data.animations[this.S.anim]; }
  get dirty() { return formatAnimations(this.data) !== this.S.disk; }

  /** Advance the preview with the game's own playback code. */
  tick() {
    const p = this.player; if (p.anim !== this.S.anim) this.restart();
    p.update(this.rateSpeed ?? 0); if (p.done && ++this.hold > 40) this.restart();
    if (this.S.frame !== p.i) { this.S.frame = p.i; this.markFrame(); }
  }
  restart() { const p = this.player; Object.assign(p, { anim: this.S.anim, state: this.S.state ?? '', i: 0, t: 0, done: false }); this.hold = 0; this.S.frame = 0; }
  show(frame) { const n = this.anim.frames.length; this.S.playing = false; this.S.frame = (frame + n) % n; Object.assign(this.player, { anim: this.S.anim, i: this.S.frame, t: 0, done: false }); this.playB.textContent = 'Play'; this.markFrame(); this.props(); this.draw(); }

  // ---- edits ----------------------------------------------------------------------

  commit(redraw = true) {
    this.S.hist.commit(JSON.stringify(this.data), [this.S.anim, this.S.state]); if (this.S.frame >= this.anim.frames.length) this.S.frame = 0;
    this.player.i = Math.min(this.player.i, this.anim.frames.length - 1); if (redraw) this.refresh(); else this.bar(); this.draw();
  }
  restore(s) { if (!s) return; replaceContents(this.data, JSON.parse(s.json)); const [a, st] = s.extra ?? []; this.S.anim = this.data.animations[a] ? a : Object.keys(this.data.animations)[0]; this.S.state = st; this.S.frame = 0; this.restart(); this.refresh(); this.draw(); }
  /** Undo shows the animation that just changed back, not whichever was open before. */
  undo() { const where = this.S.hist.now.extra, s = this.S.hist.undo(); if (s) this.restore({ json: s.json, extra: where }); } redo() { this.restore(this.S.hist.redo()); }
  async save() { const p = validateAnimations(this.data); if (p.length) { this.app.toast('Not saved. Fix this first: ' + p[0], 7000); return false; } const text = formatAnimations(this.data); if (await this.app.save('data/animations.json', text)) { this.S.disk = text; this.app.toast('Saved data/animations.json'); this.bar(); return true; } return false; }

  pickAnim(name, state = undefined) {
    const users = Object.entries(this.data.states).filter(([, s]) => s.anim === name).map(([k]) => k);
    this.S.anim = name; this.S.state = state ?? (users.includes(this.S.state) ? this.S.state : users[0] ?? null); this.S.frame = 0; this.restart(); this.refresh(); this.draw();
  }
  holds() { const a = this.anim; return Array.isArray(a.ticks) ? [...a.ticks] : a.frames.map(() => a.ticks); }
  setHolds(list) { this.anim.ticks = list.every((v) => v === list[0]) ? list[0] : list; }
  /** Per-frame data moves with its frame. */
  editFrames(fn) {
    const a = this.anim, rows = a.frames.map((c, i) => ({ c, t: this.holds()[i], o: a.offsets?.[i] ?? [0, 0] })), loopRow = a.loopFrom != null ? rows[a.loopFrom] : null, next = fn(rows) ?? rows;
    if (!next.length) { this.app.toast('An animation needs at least one frame'); return; }
    a.frames = next.map((r) => r.c); this.setHolds(next.map((r) => r.t)); const o = next.map((r) => r.o); if (o.some((q) => q[0] || q[1])) a.offsets = o; else delete a.offsets;
    if (loopRow) { const i = next.indexOf(loopRow); if (i >= 0) a.loopFrom = i; else delete a.loopFrom; }
    this.commit();
  }
  clickCell(c) {
    const f = this.S.frame; this.S.playing = false; this.playB.textContent = 'Play';
    if (this.S.replace) this.editFrames((rows) => { rows[f].c = c; }); else { this.S.frame = f + 1; this.editFrames((rows) => { rows.splice(f + 1, 0, { c, t: rows[f].t, o: [0, 0] }); }); } this.show(this.S.frame);
  }
  async addAnim(copy) {
    const n = (await askText(copy ? 'Name for the copy' : 'Name for the new animation', copy ? this.S.anim + '_2' : 'new_animation'))?.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'); if (!n) return;
    if (this.data.animations[n]) { this.app.toast(`${n} already exists`); return; }
    this.data.animations[n] = copy ? structuredClone(this.anim) : { frames: [this.anim.frames[this.S.frame]], ticks: 5, loop: true }; this.S.anim = n; this.S.state = null; this.restart(); this.commit();
  }
  async rename() {
    const old = this.S.anim, n = (await askText('New name', old))?.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'); if (!n || n === old) return; if (this.data.animations[n]) { this.app.toast(`${n} already exists`); return; }
    this.data.animations = Object.fromEntries(Object.entries(this.data.animations).map(([k, v]) => [k === old ? n : k, v])); for (const s of Object.values(this.data.states)) if (s.anim === old) s.anim = n; this.S.anim = n; this.restart(); this.commit();
  }
  async removeAnim() {
    const users = Object.entries(this.data.states).filter(([, s]) => s.anim === this.S.anim).map(([k]) => k); if (users.length) { this.app.toast(`Still used by: ${users.join(', ')}. Point those states somewhere else first.`, 6000); return; }
    if (!(await askYes(`Delete the animation ${this.S.anim}? Its drawings stay on the sheet.`, 'Delete'))) return; delete this.data.animations[this.S.anim]; this.S.anim = Object.keys(this.data.animations)[0]; this.S.state = null; this.restart(); this.commit();
  }

  key(e) {
    if (document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey, go = (f) => { e.preventDefault(); f(); };
    if (c && k === 's') return go(() => this.save()); if (isTyping(e)) return;
    if (c) { if (k === 'z') go(() => (e.shiftKey ? this.redo() : this.undo())); if (k === 'y') go(() => this.redo()); return; }
    const o = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (o) return go(() => { this.shift(o[0], o[1], e.shiftKey); this.commit(); });
    const f = { ' ': () => this.toggle(), ',': () => this.show(this.S.frame - 1), '.': () => this.show(this.S.frame + 1), delete: () => this.editFrames((r) => { r.splice(this.S.frame, 1); }) }[k === 'backspace' ? 'delete' : k]; if (f) go(f);
  }
  toggle() { this.S.playing = !this.S.playing; if (this.S.playing && this.player.done) this.restart(); this.playB.textContent = this.S.playing ? 'Pause' : 'Play'; }
  /** Move the drawing: the whole animation, or just the current frame. */
  shift(dx, dy, one) { const a = this.anim; if (one) { a.offsets ??= a.frames.map(() => [0, 0]); while (a.offsets.length < a.frames.length) a.offsets.push([0, 0]); a.offsets[this.S.frame] = [a.offsets[this.S.frame][0] + dx, a.offsets[this.S.frame][1] + dy]; if (a.offsets.every((q) => !q[0] && !q[1])) delete a.offsets; } else { const o = a.offset ?? [0, 0]; a.offset = [o[0] + dx, o[1] + dy]; if (!a.offset[0] && !a.offset[1]) delete a.offset; } }

  // ---- drawing ----------------------------------------------------------------------

  draw() {
    const c = this.stage, ctx = c.getContext('2d'), S = this.S, a = this.anim; if (!a) return; const z = S.zoom, i = Math.min(S.frame, a.frames.length - 1), air = ['jump', 'double_jump', 'fall', 'launch', 'tumble', 'glide', 'air_dash', 'pound', 'wall_slide', 'wall_jump', 'board_jump', 'board_flip', 'board_spin'].includes(S.state), flip = !!this.data.states[S.state]?.flip;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#5e9a84'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#589280'; for (let x = 0; x < c.width; x += 16) for (let y = (x / 16) % 2 ? 0 : 16; y < c.height; y += 32) ctx.fillRect(x, y, 16, 16);
    const floor = c.height - 34, hr = ['jump', 'double_jump', 'roll', 'spindash', 'tumble'].includes(S.state) ? 18 : 29;
    for (const [side, left] of [[0.28, false], [0.72, true]]) {
      const x = Math.round(c.width * side), off = (k) => { const o = a.offset ?? [0, 0], f = a.offsets?.[k] ?? [0, 0]; return [o[0] + f[0], o[1] + f[1]]; }, sheetLeft = left !== flip;
      const cell = (k, alpha) => { ctx.save(); ctx.globalAlpha = alpha; ctx.setTransform(z, 0, 0, z, x, floor - hr * z); this.r.drawCell(ctx, sheetLeft ? this.app.sheets.left : this.app.sheets.right, a.frames[k], 0, 0, { left: sheetLeft, grounded: !air, hr, offset: off(k) }); ctx.restore(); };
      if (S.guides) { ctx.fillStyle = '#0c2018'; ctx.fillRect(x - 130, floor, 260, 2); }
      if (S.onion && a.frames.length > 1) { cell((i - 1 + a.frames.length) % a.frames.length, 0.3); if (i + 1 < a.frames.length) cell(i + 1, 0.18); }
      cell(i, 1);
      if (S.guides) { ctx.strokeStyle = '#ffe23a'; ctx.lineWidth = 1; ctx.strokeRect(x - 13 * z + 0.5, floor - hr * 2 * z + 0.5, 26 * z, hr * 2 * z); ctx.fillStyle = '#ffe23a'; ctx.fillRect(x - 3, floor - hr * z, 7, 1); ctx.fillRect(x, floor - hr * z - 3, 1, 7); }
      ctx.fillStyle = '#0c2018'; ctx.font = '12px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(left ? 'Facing left' : 'Facing right', x, c.height - 12);
    }
  }
  drawCellTo(canvas, cell, s = 1) { const q = canvas.getContext('2d'), sh = this.data.sheet, C = sh.cell; q.imageSmoothingEnabled = false; q.fillStyle = '#5e9a84'; q.fillRect(0, 0, canvas.width, canvas.height); q.drawImage(this.app.sheets.right, (cell % sh.cols) * C, Math.floor(cell / sh.cols) * C, C, C, 0, 0, C * s, C * s); }
  drawSheet() {
    const c = this.sheet, sh = this.data.sheet, q = c.getContext('2d'), g = c.width / sh.cols; q.imageSmoothingEnabled = true; q.fillStyle = '#4d8570'; q.fillRect(0, 0, c.width, c.height); q.drawImage(this.app.sheets.right, 0, 0, c.width, c.height);
    const f = this.anim.frames; q.lineWidth = 2; f.forEach((cell, i) => { const x = (cell % sh.cols) * g, y = Math.floor(cell / sh.cols) * g; q.strokeStyle = i === this.S.frame ? '#ffe23a' : '#22d3ee'; q.strokeRect(x + 1, y + 1, g - 2, g - 2); });
  }

  // ---- interface ----------------------------------------------------------------------

  build() {
    const S = this.S, btn = (t, f, title, cls = '') => h('button' + cls, { title, onclick: (e) => { e.target.blur(); f(e.target); } }, t), flag = (t, key, title) => { const b = btn(t, () => { S[key] = !S[key]; b.classList.toggle('on', S[key]); this.draw(); }, title); b.classList.toggle('on', S[key]); return b; };
    this.undoB = btn('Undo', () => this.undo(), 'Ctrl+Z'); this.redoB = btn('Redo', () => this.redo(), 'Ctrl+Y'); this.saveB = btn('Save', () => this.save(), 'Ctrl+S', '.primary'); this.playB = btn(S.playing ? 'Pause' : 'Play', () => this.toggle(), 'Space');
    this.stage = h('canvas', { width: VIEW.w, height: VIEW.h, style: 'display:block;width:100%;max-width:930px;cursor:move;touch-action:none;border-radius:6px', title: 'Drag to move the drawing. Shift+drag moves only this frame.' });
    let grab = null; this.stage.onpointerdown = (e) => { this.stage.setPointerCapture(e.pointerId); if (S.playing) this.toggle(); grab = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, left: e.offsetX > this.stage.clientWidth / 2 }; };
    this.stage.onpointermove = (e) => { if (!grab) return; const k = this.stage.width / this.stage.clientWidth / S.zoom, dx = Math.round((e.clientX - grab.x) * k) * (grab.left ? -1 : 1), dy = Math.round((e.clientY - grab.y) * k); if (dx === grab.dx && dy === grab.dy) return; this.shift(dx - grab.dx, dy - grab.dy, e.shiftKey); grab.dx = dx; grab.dy = dy; this.draw(); }; this.stage.onpointerup = () => { if (grab?.dx || grab?.dy) this.commit(); grab = null; };
    this.sheet = h('canvas', { width: 768, height: Math.round((768 / this.data.sheet.cols) * this.data.sheet.rows), style: 'display:block;width:100%;cursor:pointer' });
    this.sheet.onclick = (e) => { const g = this.sheet.clientWidth / this.data.sheet.cols; this.clickCell(Math.floor(e.offsetX / g) + Math.floor(e.offsetY / g) * this.data.sheet.cols); };
    this.sheet.onmousemove = (e) => { const g = this.sheet.clientWidth / this.data.sheet.cols, c = Math.floor(e.offsetX / g) + Math.floor(e.offsetY / g) * this.data.sheet.cols, own = Object.entries(this.data.animations).filter(([, a]) => a.frames.includes(c)).map(([k]) => k); this.stat.textContent = `Cell ${c}${own.length ? ', used in ' + own.join(', ') : ', unused'}`; };
    this.sheet.onmouseleave = () => { this.stat.textContent = this.help; };
    this.help = 'Space plays, comma and full stop step, arrows move the drawing (Shift: this frame only), Delete removes the frame.';
    this.stat = h('div.status', this.help); this.lists = h('div.side'); this.strip = h('div', { style: 'display:flex;gap:6px;overflow-x:auto;padding:8px 0' }); this.right = h('div.side');
    const speed = h('select', { title: 'Preview speed', onchange: (e) => { S.speed = +e.target.value; e.target.blur(); } }, [1, 0.5, 0.25, 0.1].map((v) => h('option', { value: v, selected: v === S.speed }, `${v * 100}%`))), mode = h('select', { onchange: (e) => { S.replace = e.target.value === 'r'; e.target.blur(); } }, h('option', { value: 'a', selected: !S.replace }, 'Click adds after the current frame'), h('option', { value: 'r', selected: S.replace }, 'Click replaces the current frame'));
    this.el.replaceChildren(h('div.tool',
      h('div.bar', h('h1', 'Animation Lab'), this.saveB, this.undoB, this.redoB, btn('Revert', () => this.revert(), 'Back to the saved file'), h('span.sp'), btn('Try in the game', () => this.tryIt(), 'Plays level 1 with these edits and the state log open', '.primary'), btn('Close', () => this.app.closeTool(), 'F2')),
      h('div.cols', { style: 'grid-template-columns:236px 1fr 318px' }, this.lists,
        h('div.view', { style: 'overflow:auto;padding:10px 14px' }, this.stage, h('div.row', this.playB, btn('◀', () => this.show(S.frame - 1), 'Previous frame (,)'), btn('▶', () => this.show(S.frame + 1), 'Next frame (.)'), speed, flag('Onion skin', 'onion', 'Show the frames before and after'), flag('Guides', 'guides', 'Floor line and body box'), btn('Zoom', () => { S.zoom = (S.zoom % 3) + 1; this.draw(); })), h('h4', 'Frames'), this.strip, h('div.row', h('h4', { style: 'margin:0 8px 0 0' }, 'Sprite sheet'), mode), this.sheet), this.right), this.stat));
  }
  async revert() { if (!this.dirty || !(await askYes('Throw away all animation changes since the last save?', 'Revert'))) return; replaceContents(this.data, JSON.parse(this.S.disk)); if (!this.anim) this.S.anim = Object.keys(this.data.animations)[0]; this.restart(); this.commit(); }
  async tryIt() { const a = this.app, r = await fetch('data/levels/level1.json', { cache: 'no-store' }); a.closeTool(false); a.start(await r.json(), { name: 'level1.json', from: 'anim' }); a.overlay = true; a.panel.toggle(true); }

  refresh() { this.bar(); this.listing(); this.frames(); this.props(); this.drawSheet(); }
  bar() { const H = this.S.hist; this.undoB.disabled = !H.past.length; this.redoB.disabled = !H.future.length; this.saveB.textContent = this.dirty ? 'Save •' : 'Save'; }
  listing() {
    const used = new Set(Object.values(this.data.states).map((s) => s.anim)), top = this.lists.scrollTop;
    this.lists.replaceChildren(h('h4', { style: 'margin-top:0' }, 'Game states'), h('div.list', Object.keys(STATE_INFO).map((s) => h('button', { className: this.S.state === s ? 'on' : '', title: STATE_INFO[s], onclick: () => this.data.states[s] && this.pickAnim(this.data.states[s].anim, s) }, s, this.data.states[s]?.anim !== s ? h('span.tag', this.data.states[s]?.anim ?? 'missing') : null))),
      h('h4', 'All animations'), h('div.list', Object.keys(this.data.animations).map((a) => h('button', { className: this.S.anim === a ? 'on' : '', onclick: () => this.pickAnim(a) }, a, used.has(a) ? null : h('span.tag', 'unused')))));
    this.lists.scrollTop = top;
  }
  frames() {
    const a = this.anim, t = this.holds();
    this.strip.replaceChildren(...a.frames.map((c, i) => {
      const cv = h('canvas', { width: 72, height: 72, style: 'display:block;cursor:pointer;border-radius:4px', onclick: () => this.show(i) }); this.drawCellTo(cv, c, 0.75);
      const hold = h('input', { type: 'number', min: 1, max: 600, value: t[i], title: 'How long this frame stays, in 1/60 s', style: 'width:52px;padding:1px 4px', onchange: () => { const l = this.holds(); l[i] = Math.max(1, Math.round(+hold.value || 1)); this.setHolds(l); this.commit(); } });
      const mv = (d) => this.editFrames((r) => { const [q] = r.splice(i, 1); r.splice(i + d, 0, q); this.S.frame = i + d; });
      return h('div', { style: 'border:2px solid transparent;border-radius:6px;padding:2px;text-align:center;flex:none' }, cv, h('div', { style: 'margin:3px 0' }, hold), h('button', { style: 'padding:0 5px', disabled: i === 0, title: 'Move left', onclick: () => mv(-1) }, '‹'), h('button', { style: 'padding:0 5px', title: 'Remove', onclick: () => this.editFrames((r) => { r.splice(i, 1); }) }, '×'), h('button', { style: 'padding:0 5px', disabled: i === a.frames.length - 1, title: 'Move right', onclick: () => mv(1) }, '›'));
    })); this.markFrame();
  }
  markFrame() { [...this.strip.children].forEach((d, i) => { d.style.borderColor = i === this.S.frame ? 'var(--yellow)' : i === this.anim.loopFrom ? 'var(--cyan)' : 'transparent'; }); }

  props() {
    const S = this.S, a = this.anim, st = this.data.states[S.state], F = (l, el) => h('label.field', h('span', l), el), num = (v, set, o = {}) => { const i = h('input', { type: 'number', step: o.step ?? 1, min: o.min, value: v, onchange: () => { if (i.value === '' || !Number.isFinite(+i.value)) { this.props(); return; } set(+i.value); this.commit(); } }); return i; }, check = (v, set) => h('input', { type: 'checkbox', checked: !!v, onchange: (e) => { set(e.target.checked); this.commit(); } }), btn = (t, f, title, cls = '') => h('button' + cls, { title, onclick: f }, t);
    const o = a.offset ?? [0, 0], fo = a.offsets?.[S.frame] ?? [0, 0], setO = (i, v) => { this.shift(i ? 0 : v - o[0], i ? v - o[1] : 0); }, setF = (i, v) => this.shift(i ? 0 : v - fo[0], i ? v - fo[1] : 0, true), pair = (v, set) => h('span', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:5px' }, num(v[0], (n) => set(0, n)), num(v[1], (n) => set(1, n)));
    const problems = validateAnimations(this.data), users = Object.entries(this.data.states).filter(([, s]) => s.anim === S.anim).map(([k]) => k), top = this.right.scrollTop;
    this.rateSpeed = st?.rate ? this.rateSpeed0?.[S.state] ?? SPEEDS[S.state] ?? st.rate : 0;
    this.right.replaceChildren(
      ...(st ? [h('h4', { style: 'margin-top:0' }, `State: ${S.state}`), h('p.dim', { style: 'margin:0 0 6px' }, STATE_INFO[S.state] ?? 'Not used by the game'),
        F('Shows animation', h('select', { onchange: (e) => { st.anim = e.target.value; S.anim = st.anim; S.frame = 0; this.restart(); this.commit(); } }, Object.keys(this.data.animations).map((n) => h('option', { selected: n === st.anim }, n)))),
        F('Face the other way', check(st.flip, (v) => { if (v) st.flip = true; else delete st.flip; })),
        F('Speed-linked', check(st.rate, (v) => { if (v) st.rate = SPEEDS[S.state] ?? 6; else delete st.rate; })),
        ...(st.rate ? [F('Normal pace at', num(st.rate, (v) => { st.rate = Math.max(0.1, v); }, { step: 0.1, min: 0.1 })), F('Preview speed', h('input', { type: 'range', min: 0, max: 20, step: 0.1, value: this.rateSpeed, oninput: (e) => { this.rateSpeed = +e.target.value; (this.rateSpeed0 ??= {})[S.state] = this.rateSpeed; } }))] : [])] : []),
      h('h4', `Animation: ${S.anim}`), h('p.dim', { style: 'margin:0 0 6px' }, users.length ? `Used by ${users.join(', ')}` : 'No game state uses this one yet.'),
      F('All frames last', num(this.holds()[0], (v) => { a.ticks = Math.max(1, Math.round(v)); }, { min: 1 })), F('Loops', check(a.loop, (v) => { a.loop = v; if (!v) delete a.loopFrom; })),
      a.loop ? F('Loop back to frame', num((a.loopFrom ?? 0) + 1, (v) => { const n = Math.round(v) - 1; if (n > 0 && n < a.frames.length) a.loopFrom = n; else delete a.loopFrom; }, { min: 1 })) : null,
      F('Move all (x, y)', pair(o, setO)), F(`Move frame ${S.frame + 1}`, pair(fo, setF)),
      h('div.row', btn('New', () => this.addAnim(false)), btn('Duplicate', () => this.addAnim(true)), btn('Rename', () => this.rename()), btn('Delete', () => this.removeAnim(), null, '.danger')),
      h('h4', 'Ground speed for each gait'), ...Object.entries(this.data.speeds).map(([k, v]) => F(`${k} above`, num(v, (n) => { this.data.speeds[k] = n; }, { step: 0.1 }))),
      h('h4', 'Checks'), problems.length ? problems.map((p) => h('p.warn', { style: 'margin:3px 0' }, p)) : h('p.ok', { style: 'margin:3px 0' }, 'No problems found.'),
    ); this.right.scrollTop = top;
  }
}
