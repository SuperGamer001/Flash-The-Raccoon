// F4: Sound Room. Play every song and sound, change how they are made, hear the result
// at once. Save writes data/music.json and data/sounds.json.

import { h } from './dom.js';
import { formatMusic, formatSounds, replaceContents, History } from './format.js';
import { validateMusic, validateSounds, INSTRUMENTS } from '../audio/synth.js';
import { askText, askYes } from './dialog.js';
import { isTyping } from '../core/input.js';

const GROUPS = {
  Flash: ['jump', 'double', 'dash', 'homing', 'land', 'pound', 'quake', 'skid', 'roll', 'charge', 'release', 'wallkick', 'slash', 'hurt', 'die'],
  'Pickups and flow': ['volt', 'scatter', 'shield', 'shieldbreak', 'overdrive', 'overdriveout', 'pop', 'checkpoint', 'heal'],
  Movement: ['spring', 'booster', 'bumper', 'raillock', 'trick', 'board', 'boardlost', 'load', 'cannon', 'jet'],
  'Out in the wild': ['boing', 'creak', 'puff', 'geyser', 'splash', 'skim', 'stroke', 'hoof', 'flap', 'rustle', 'squelch', 'rumble'], 'Snow and crystal': ['gale', 'sled', 'icecrack', 'shatter', 'powder', 'crystal'], Beasts: ['hoot', 'husk', 'screech', 'snort', 'croak', 'buzz', 'shell', 'snap', 'dig', 'spit', 'squawk', 'roar'],
  'World and enemies': ['crumble', 'smash', 'rock', 'charged', 'strike', 'thunder', 'aim', 'orb', 'bolt', 'zap', 'clang', 'explode', 'bosswake', 'bosshit', 'bigexplode'],
  Menus: ['move', 'select', 'back', 'tally', 'rank'],
};
const WAVES = ['sine', 'tri', 'square', 'saw', 'noise'];

export function open(app, el) { return new SoundRoom(app, el); }

class SoundRoom {
  constructor(app, el) {
    this.app = app; this.a = app.audio; this.el = el;
    const S = (this.S = app.soundRoom ??= { kind: 'songs', name: 'haven', corruption: 0 });
    S.disk ??= this.text(); S.hist ??= new History(JSON.stringify([this.a.music, this.a.sounds]));
    this.build(); this.refresh();
    if (!app.manual) this.a.start().then(() => !this.closed && this.wave()); // the game may have started without sound
    this.on = (e) => this.key(e); addEventListener('keydown', this.on);
    const loop = () => { if (this.closed) return; this.raf = requestAnimationFrame(loop); this.meter(); }; this.raf = requestAnimationFrame(loop);
  }
  close() { this.closed = true; cancelAnimationFrame(this.raf); removeEventListener('keydown', this.on); this.a.quiet(); this.a.song(null, 0.2); this.corrupt(0); }

  text() { return formatMusic(this.a.music) + formatSounds(this.a.sounds); }
  get dirty() { return this.text() !== this.S.disk; }
  get item() { return (this.S.kind === 'songs' ? this.a.music : this.a.sounds)[this.S.name]; }

  // ---- hearing -------------------------------------------------------------------

  async play() {
    const { kind, name } = this.S, a = this.a; await a.start();
    if (kind === 'songs') { if (a.want === name) { a.song(null, 0.15); this.bar(); return; } a.song(name, 0.2); this.corrupt(this.S.corruption); this.bar(); return; }
    if (name.startsWith('loop_')) { const k = name.slice(5), on = !(a.loops[k]?.v > 0); a.quiet(); if (on) a.loop(k, 1); this.bar(); return; }
    a.recent[name] = -1; a.play(name);
  }
  stop() { this.a.quiet(); this.a.song(null, 0.15); this.bar(); }
  /** Same treatment the game gives music as corruption rises. */
  corrupt(c) { const a = this.a; if (!a.ctx) return; a.c = c; a.tone.frequency.setTargetAtTime(20000 * (1 - c) ** 1.5, a.ctx.currentTime, 0.1); a.wowDepth.gain.setTargetAtTime(c * 38, a.ctx.currentTime, 0.1); }

  /** Render the changed item again. Songs take a couple of seconds. */
  changed() {
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      const { kind, name } = this.S, a = this.a; this.S.hist.commit(JSON.stringify([a.music, a.sounds])); this.bar();
      if (this.problems().length || !a.ctx) return;
      if (kind === 'sounds') { const held = name.startsWith('loop_') && a.loops[name.slice(5)]; await a.renderSounds([name]); if (held) { held.s.stop(); delete a.loops[name.slice(5)]; } if (!name.startsWith('loop_')) this.play(); }
      else { a.forget(); if (a.want === name) { a.want = null; a.song(name, 0.2); } }
      this.wave();
    }, 220);
  }
  problems() { return [...validateMusic(this.a.music), ...validateSounds(this.a.sounds)]; }

  // ---- edits ------------------------------------------------------------------------

  restore(s) { if (!s) return; const [m, q] = JSON.parse(s.json); replaceContents(this.a.music, m); replaceContents(this.a.sounds, q); if (!this.item) this.S.name = Object.keys(this.S.kind === 'songs' ? m : q)[0]; this.a.forget(); if (this.a.ctx) this.a.renderSounds().then(() => this.wave()); this.refresh(); }
  undo() { this.restore(this.S.hist.undo()); } redo() { this.restore(this.S.hist.redo()); }
  async save() {
    const p = this.problems(); if (p.length) { this.app.toast('Not saved. Fix this first: ' + p[0], 7000); return; }
    if ((await this.app.save('data/music.json', formatMusic(this.a.music))) && (await this.app.save('data/sounds.json', formatSounds(this.a.sounds)))) { this.S.disk = this.text(); this.app.toast('Saved data/music.json and data/sounds.json'); this.bar(); }
  }
  async copy() { const n = (await askText('Name for the copy', this.S.name + '2'))?.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_'), all = this.S.kind === 'songs' ? this.a.music : this.a.sounds; if (!n) return; if (all[n]) { this.app.toast('That name is taken'); return; } all[n] = structuredClone(this.item); this.S.name = n; this.changed(); this.refresh(); }
  async revert() { if (this.dirty && (await askYes('Throw away every sound and music change since the last save?', 'Revert'))) { const [m, q] = await Promise.all(['music', 'sounds'].map(async (n) => (await fetch(`data/${n}.json`, { cache: 'no-store' })).json())); this.restore({ json: JSON.stringify([m, q]) }); this.S.hist.commit(JSON.stringify([m, q])); this.bar(); } }
  pick(kind, name) { Object.assign(this.S, { kind, name }); this.refresh(); this.wave(); if (kind === 'sounds' && !name.startsWith('loop_')) this.play(); }

  key(e) {
    if (isTyping(e) && e.key !== 'Escape') return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && k === 's') { e.preventDefault(); this.save(); } else if (c && k === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); } else if (c && k === 'y') { e.preventDefault(); this.redo(); }
    else if (e.key === ' ') { e.preventDefault(); this.play(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = this.order, i = l.findIndex(([q, n]) => q === this.S.kind && n === this.S.name); this.pick(...l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]); }
  }

  // ---- view --------------------------------------------------------------------------

  build() {
    const btn = (t, f, title, cls = '') => h('button' + cls, { onclick: (e) => { f(); e.currentTarget.blur(); }, title }, t);
    this.saveB = btn('Save', () => this.save(), 'Ctrl+S', '.primary'); this.undoB = btn('Undo', () => this.undo(), 'Ctrl+Z'); this.redoB = btn('Redo', () => this.redo(), 'Ctrl+Y'); this.playB = btn('Play', () => this.play(), 'Space');
    this.list = h('div.side'); this.props = h('div.side'); this.canvas = h('canvas', { width: 900, height: 200, style: 'width:100%;height:200px;background:#0b0818;border:1px solid var(--line);border-radius:8px' }); this.vu = h('div', { style: 'height:8px;background:var(--cyan);width:0;border-radius:4px' }); this.about = h('div');
    this.el.replaceChildren(h('div.tool',
      h('div.bar', h('h1', 'Sound Room'), this.saveB, this.undoB, this.redoB, btn('Revert', () => this.revert(), 'Back to the saved files'), h('span.sp'), btn('Close (F4)', () => this.app.closeTool())),
      h('div.cols', { style: 'grid-template-columns:240px 1fr 380px' }, this.list, h('div.view', { style: 'padding:16px;overflow:auto' }, h('div.row', this.playB, btn('Stop', () => this.stop()), btn('Copy to a new name', () => this.copy())), this.canvas, h('div', { style: 'margin:8px 0;background:var(--panel2);border-radius:4px' }, this.vu), this.about), this.props),
      h('div.status', h('span', 'Up and Down: previous and next'), h('span', 'Space: play or stop'), h('span', 'Command line: node tools/ftr.mjs sound list'))));
  }
  bar() { const S = this.S, live = S.kind === 'songs' ? this.a.want === S.name : this.a.loops[S.name.slice(5)]?.v > 0; this.saveB.textContent = this.dirty ? 'Save *' : 'Save'; this.undoB.disabled = !S.hist.past.length; this.redoB.disabled = !S.hist.future.length; this.playB.textContent = live ? 'Stop' : 'Play'; }
  meter() { const v = Math.min(1, this.a.level() * 3); this.vu.style.width = (v * 100).toFixed(1) + '%'; }

  refresh() {
    const { music, sounds } = this.a, S = this.S, known = new Set(Object.values(GROUPS).flat()), row = (kind, n, label = n) => h('button' + (S.kind === kind && S.name === n ? '.on' : ''), { onclick: () => this.pick(kind, n) }, label);
    const groups = { ...GROUPS, 'Held while something lasts': Object.keys(sounds).filter((n) => n.startsWith('loop_')), Other: Object.keys(sounds).filter((n) => !known.has(n) && !n.startsWith('loop_')) };
    this.order = [...Object.keys(music).map((n) => ['songs', n]), ...Object.values(groups).flat().filter((n) => sounds[n]).map((n) => ['sounds', n])];
    this.list.replaceChildren(h('h4', 'Songs'), h('div.list', Object.entries(music).map(([n, s]) => row('songs', n, `${s.label ?? n}`))), ...Object.entries(groups).filter(([, l]) => l.length).flatMap(([g, l]) => [h('h4', g), h('div.list', l.filter((n) => sounds[n]).map((n) => row('sounds', n, n.replace('loop_', ''))))]));
    this.props.replaceChildren(...(S.kind === 'songs' ? this.songPanel() : this.soundPanel())); this.bar();
  }
  slide(label, value, min, max, step, set) { const o = h('input', { type: 'number', value, step: 'any', style: 'width:72px' }), r = h('input', { type: 'range', min, max, step, value }); r.oninput = () => { set(+r.value); o.value = r.value; this.changed(); }; o.onchange = () => { if (!Number.isFinite(+o.value)) return; set(+o.value); r.value = o.value; this.changed(); }; return h('label.field', h('span', label), h('span', { style: 'display:flex;gap:6px' }, r, o)); }
  choose(label, value, options, set) { return h('label.field', h('span', label), h('select', { onchange: (e) => { set(e.target.value); this.changed(); } }, options.map((o) => h('option', { selected: o === value }, o)))); }

  songPanel() {
    const s = this.item, base = s.base ? this.a.music[s.base] : {}, get = (k, d) => s[k] ?? base[k] ?? d, voice = { lead: 'lead', second: 'chip', bass: 'bass', arp: 'pluck', comp: 'keys', pad: 'pad', ...base.voices, ...s.voices }, lv = { lead: 1, second: 0.8, bass: 1, arp: 1, comp: 1, pad: 1, drums: 1, ...base.levels, ...s.levels }, names = Object.keys(INSTRUMENTS);
    const PARTS = { lead: 'Melody', second: 'Second voice', bass: 'Bass', arp: 'Arpeggio', comp: 'Chords', pad: 'Pad' };
    const parts = Object.entries(s.parts ?? {}).map(([n, p]) => h('details', h('summary', `Part ${n}: ${p.bars} bars`), ['chords', 'lead', 'second', 'bass', 'arp', 'comp'].filter((k) => k in p).map((k) => h('label', { style: 'display:block;margin:6px 0' }, h('span.dim', k), h('textarea', { rows: k === 'lead' || k === 'second' ? 4 : 2, style: 'width:100%;font:12px Consolas,monospace', value: p[k], onchange: (e) => { p[k] = e.target.value; const bad = validateMusic(this.a.music); if (bad.length) this.app.toast(bad[0], 6000); this.changed(); } })))));
    return [h('h4', s.label ?? this.S.name), this.slide('Speed (bpm)', get('bpm', 120), 60, 220, 1, (v) => { s.bpm = v; }), this.slide('Key shift', get('transpose', 0), -12, 12, 1, (v) => { s.transpose = v; }), this.slide('Swing', get('swing', 0), 0, 0.6, 0.02, (v) => { s.swing = v; }), this.slide('Loudness', get('level', 1), 0.2, 1.6, 0.05, (v) => { s.level = v; }),
      h('label.field', h('span', 'Hear it corrupted'), h('input', { type: 'range', min: 0, max: 0.9, step: 0.02, value: this.S.corruption, oninput: (e) => { this.S.corruption = +e.target.value; this.corrupt(this.S.corruption); } })),
      h('h4', 'Instruments'), ...Object.entries(PARTS).map(([k, label]) => this.choose(label, voice[k], names, (v) => { (s.voices ??= {})[k] = v; })), h('h4', 'Balance'), ...Object.entries({ ...PARTS, drums: 'Drums' }).map(([k, label]) => this.slide(label, lv[k], 0, 2, 0.05, (v) => { (s.levels ??= {})[k] = v; })),
      h('h4', 'Notes'), h('p.dim', 'Melody: note, octave, then its length in sixteenths, like a5.4. r is a rest. | separates bars. Chords: names split by |.'), ...(parts.length ? parts : [h('p.dim', `Uses the notes of ${this.a.music[s.base]?.label ?? s.base}.`)])];
  }
  soundPanel() {
    const s = this.item, two = (v, d) => (Array.isArray(v) ? [v[0], v.at(-1)] : [v ?? d, v ?? d]), btn = (t, f, cls = '') => h('button' + cls, { onclick: f }, t);
    const range = (l, k, label, min, max, step, d) => { const [a, b] = two(l[k], d), put = (i) => (v) => { const q = two(l[k], d); q[i] = v; l[k] = l[k]?.length > 2 ? l[k].map((x, n) => (n === 0 ? q[0] : n === l[k].length - 1 ? q[1] : x)) : q; }; return [this.slide(label + ' from', a, min, max, step, put(0)), this.slide(label + ' to', b, min, max, step, put(1))]; };
    return [h('h4', this.S.name.replace('loop_', '')), this.slide('Volume', s.gain, 0, 1.5, 0.05, (v) => { s.gain = v; }),
      ...s.layers.map((l, i) => h('div', { style: 'border:1px solid var(--line);border-radius:6px;padding:4px 8px;margin:8px 0' }, h('div.row', h('b', `Layer ${i + 1}`), h('span.sp', { style: 'flex:1' }), btn('Duplicate', () => { s.layers.splice(i + 1, 0, structuredClone(l)); this.changed(); this.refresh(); }), s.layers.length > 1 ? btn('Delete', () => { s.layers.splice(i, 1); this.changed(); this.refresh(); }, '.danger') : null),
        this.choose('Wave', l.wave, WAVES, (v) => { l.wave = v; if (v !== 'noise') l.f ??= [440]; this.refresh(); }), ...(l.wave === 'noise' ? [] : range(l, 'f', 'Pitch (Hz)', 20, 4000, 5, 440)), this.slide('Length (s)', l.dur, 0.02, 3, 0.01, (v) => { l.dur = v; }), this.slide('Starts at (s)', l.at ?? 0, 0, 1.5, 0.01, (v) => { l.at = v; }), this.slide('Fade in (s)', l.a ?? 0.002, 0, 1, 0.005, (v) => { l.a = v; }), this.slide('Loudness', l.gain ?? 1, 0, 2, 0.05, (v) => { l.gain = v; }), ...range(l, 'lp', 'Low-pass', 60, 16000, 50, 16000)))];
  }

  /** Outline of the finished audio. */
  async wave() {
    const { kind, name } = this.S, a = this.a; if (!a.ctx) return; const b = kind === 'songs' ? (await a.prepare(name))?.buffer : a.sfx[name]; if (!b || this.closed || name !== this.S.name) return;
    const c = this.canvas, q = c.getContext('2d'), d = b.getChannelData(0), k = d.length / c.width, m = c.height / 2; q.fillStyle = '#0b0818'; q.fillRect(0, 0, c.width, c.height); q.fillStyle = '#22d3ee';
    let peak = 0; for (let x = 0; x < c.width; x++) { let lo = 0, hi = 0; for (let i = Math.floor(x * k), s = Math.max(1, Math.floor(k / 60)); i < (x + 1) * k; i += s) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); } peak = Math.max(peak, hi, -lo); q.fillRect(x, m - hi * m, 1, Math.max(1, (hi - lo) * m)); }
    this.about.replaceChildren(h('p.dim', `${b.duration.toFixed(2)} seconds, peak ${Math.round(peak * 100)}%.${kind === 'songs' ? ' Loops until the scene changes.' : ''}`));
  }
}
