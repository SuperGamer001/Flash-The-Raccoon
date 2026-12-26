// App shell: loads data, runs the fixed-step loop, switches between screens and tools.

import { World } from './game/world.js';
import { Renderer } from './render/renderer.js';
import { DeviceInput, Pad, BTN, encodeInputs, decodeInputs, isTyping } from './core/input.js';
import { zoneIndexAt, normalizeLevel } from './game/level.js';
import { drawTitle, drawPause, drawResults, drawControls, drawLevels, drawOptions } from './render/screens.js';
import { Audio } from './audio/audio.js';
import { DevPanel } from './tools/dev-panel.js';

const $ = (id) => document.getElementById(id);
const json = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };
const image = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('cannot load ' + src)); i.src = src; });
const STEP = 1000 / 60;

class App {
  constructor() {
    this.ready = false; this.screen = 'title'; this.menu = 0; this.t = 0;
    this.speed = 1; this.paused = false; this.stepOnce = false; this.overlay = false; this.acc = 0; this.last = 0;
    this.tool = null; this.manual = !!window.ftr?.driven;
    this.settings = { glitch: true, music: 7, sound: 8, muted: false, best: {}, ...JSON.parse(localStorage.getItem('ftr') ?? '{}') };
  }

  async boot() {
    const [physics, animations, themes, music, sounds, campaign] = await Promise.all(['physics', 'animations', 'themes', 'music', 'sounds', 'campaign'].map((n) => json(`data/${n}.json`)));
    this.campaign = await Promise.all(campaign.levels.map(async (file) => ({ file, level: normalizeLevel(await json('data/levels/' + file)) }))); const { file: levelName, level } = this.campaign[0];
    const [right, left] = await Promise.all([image(animations.sheet.right), image(animations.sheet.left)]);
    Object.assign(this, { physics, animations, themes, level, levelName, sheets: { left, right } });
    this.canvas = $('screen');
    this.renderer = new Renderer(this.canvas, { themes, animations, sheets: this.sheets });
    this.renderer.glitchFx = this.settings.glitch;
    this.audio = new Audio({ music, sounds }); this.applySettings(false);
    if (!this.manual) this.audio.start(); // scripted runs stay silent unless they ask
    this.input = new DeviceInput(window); this.pad = new Pad();
    this.panel = new DevPanel(this, $('dev'));
    this.fit(); addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => this.onKey(e));
    addEventListener('blur', () => { if (this.screen === 'play' && !this.manual && !this.overlay) this.screen = 'pause'; });
    this.toTitle();
    this.ready = true;
    const mode = window.ftr?.mode;
    if (mode === 'editor') await this.openTool('editor'); else if (mode === 'anim' || mode === 'sound') await this.openTool(mode);
    requestAnimationFrame((t) => this.tick(t));
  }

  applySettings(save = true) { const s = this.settings, a = this.audio; this.renderer.glitchFx = s.glitch; a.volume = { music: s.music, sound: s.sound }; a.muted = s.muted; a.applyVolume(); if (save) localStorage.setItem('ftr', JSON.stringify(s)); }

  /** Largest scale that fits; whole numbers when there is room, so pixels stay square. */
  fit() {
    const w = innerWidth, h = innerHeight, s = Math.min(w / 640, h / 360), k = s >= 2 && s - Math.floor(s) < 0.2 ? Math.floor(s) : s;
    this.canvas.style.width = Math.round(640 * k) + 'px'; this.canvas.style.height = Math.round(360 * k) + 'px';
  }

  // ---- sessions ---------------------------------------------------------------

  start(level = this.level, { start = null, name = this.levelName, from = 'title' } = {}) {
    this.level = level; this.levelName = name; this.returnTo = from;
    this.session = { level, start, seed: (Math.random() * 1e9) | 0 };
    if (this.manual) this.session.seed = 1;
    this.begin();
  }
  begin() {
    const { level, start, seed } = this.session;
    this.world = new World(level, { physics: this.physics, animations: this.animations, start, seed });
    this.renderer.setLevel(this.world.level); this.renderer.warm();
    for (const s of new Set([...Audio.songsIn(this.world.level), ...this.world.entities.map((e) => e.song).filter(Boolean)])) this.audio.prepare(s);
    this.inputs = []; this.devLog = []; this.tuned = false;
    this.screen = 'play'; this.paused = false; this.acc = 0; this.input.clear();
  }
  /** Play a campaign level by its place in data/campaign.json. */
  async playLevel(i) { const c = this.campaign[i]; this.start(await json('data/levels/' + c.file), { name: c.file }); }
  get campaignIndex() { return this.fromTool ? -1 : this.campaign.findIndex((c) => c.file === this.levelName); }
  toTitle(screen = 'title') {
    this.screen = screen; this.menu = 0; this.world = null; this.audio.song('title');
    this.renderer.setLevel({ zones: [{ x: 0, theme: 'haven', corruption: 0 }], terrain: [], loops: [], rails: [], entities: [], decor: [] });
  }
  get fromTool() { return ['editor', 'anim', 'sound'].includes(this.returnTo); }
  leave() { if (this.fromTool) this.openTool(this.returnTo); else this.toTitle(); }

  dev(action) { if (!this.world) return; this.devLog.push({ f: this.world.frame, ...action }); this.world.dev(action); }

  /** F9: everything needed to replay this moment, for a bug report or the CLI. */
  async capture(note = '') {
    const w = this.world; if (!w) return;
    const id = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'), p = w.player;
    const data = {
      kind: 'capture', note, when: new Date().toISOString(), level: this.levelName, seed: w.seed, start: this.session.start, hash: w.hash(),
      state: { x: p.x, y: p.y, gsp: p.gsp, vx: p.vx, vy: p.vy, angle: p.angle, mode: p.mode, state: p.anim.state, anim: p.anim.anim, frame: p.anim.i, grounded: p.grounded },
      transitions: p.anim.log.slice(-20), events: w.events.slice(-20), tunedMidRun: this.tuned, physics: this.physics, dev: this.devLog, inputs: encodeInputs(this.inputs),
      ...(this.returnTo === 'editor' ? { levelData: this.session.level } : {}),
    };
    const r = await this.save(`captures/capture-${id}.json`, JSON.stringify(data)); await this.save(`captures/capture-${id}.png`, this.snapshot());
    if (r) this.toast(`Captured captures/capture-${id}.json. Replay: node tools/ftr.mjs replay captures/capture-${id}.json --trace=60`);
  }

  async save(rel, text) {
    if (!window.ftr) { this.toast('Saving only works in the Electron app'); return false; }
    const r = await window.ftr.save(rel, text);
    if (!r.ok) this.toast('Could not save: ' + r.error);
    return r.ok;
  }
  toast(msg, ms = 4200) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.remove('on'), ms); }
  snapshot() { return this.canvas.toDataURL('image/png'); }

  // ---- tools ------------------------------------------------------------------

  async openTool(name) {
    if (this.tool) this.closeTool(false);
    this.screen = 'tool'; this.panel.toggle(false); this.input.enabled = false; this.input.clear(); this.paused = false;
    $('stage').hidden = true; $('tool').hidden = false;
    this.audio.song(null); this.audio.quiet(); this.audio.duck(1);
    const mod = await import({ editor: './tools/level-editor.js', anim: './tools/anim-lab.js', sound: './tools/sound-room.js' }[name]);
    this.toolName = name;
    this.tool = mod.open(this, $('tool'));
  }
  closeTool(toTitle = true) {
    this.tool?.close(); this.tool = null; $('tool').replaceChildren(); $('tool').hidden = true; $('stage').hidden = false; this.input.enabled = true; this.input.clear();
    if (toTitle) this.toTitle();
  }
  /** Level editor -> game, coming back with Esc. */
  playtest(level, name, start) { this.closeTool(false); this.start(level, { start, name, from: 'editor' }); }

  onKey(e) {
    const tool = { F2: 'anim', F3: 'editor', F4: 'sound' }[e.key];
    if (tool && !e.altKey) { e.preventDefault(); if (this.toolName === tool && this.tool) this.closeTool(); else this.openTool(tool); return; }
    if (this.tool || isTyping(e)) return;
    if (e.key === 'F1') { e.preventDefault(); this.overlay = !this.overlay; this.panel.toggle(this.overlay); return; }
    if (e.key === 'F9') { e.preventDefault(); this.capture(); return; }
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey) { this.settings.muted = !this.settings.muted; this.applySettings(); this.toast(this.settings.muted ? 'Sound off (M)' : 'Sound on', 1200); return; }
    if (e.key === 'Escape') { if (this.screen === 'play') { this.screen = 'pause'; this.menu = 0; } else if (this.screen === 'pause') { if (this.fromTool) this.leave(); else this.screen = 'play'; } else if (this.screen === 'options') this.back(); else if (this.screen === 'controls' || this.screen === 'levels') { this.screen = 'title'; this.menu = 0; } else if (this.screen === 'results') this.leave(); else return; this.audio.play('back'); return; }
    if (!this.overlay || this.screen !== 'play') return;
    const k = e.key.toLowerCase();
    if (k === '[') this.speed = Math.max(0.1, this.speed / 2); else if (k === ']') this.speed = Math.min(2, this.speed * 2);
    else if (k === 'p') this.paused = !this.paused; else if (k === '.') { this.paused = true; this.stepOnce = true; }
    else if (k === 'g') this.dev({ type: 'god', on: !this.world.god }); else if (k === 'v') this.dev({ type: 'fly', on: this.world.player.mode !== 'fly' });
    else return;
    this.panel.refresh();
  }

  // ---- loop -------------------------------------------------------------------

  tick(now) {
    requestAnimationFrame((t) => this.tick(t));
    if (this.manual || this.tool) { this.last = now; return; }
    const dt = Math.min(100, now - (this.last || now)); this.last = now;
    this.acc += dt * (this.screen === 'play' && this.overlay ? this.speed : 1);
    let n = 0;
    while (this.acc >= STEP && n < 6) { this.acc -= STEP; n++; this.update(this.input.sample()); }
    if (n === 6) this.acc = 0;
    this.audio.duck(this.screen === 'pause' || (this.screen === 'options' && this.world) ? 0.35 : 1); if (this.screen !== 'play' || (this.paused && this.overlay)) this.audio.quiet();
    this.draw(this.screen === 'play' && !(this.paused && this.overlay) ? this.acc / STEP : 1);
  }

  update(mask) {
    this.t++;
    if (this.screen === 'play') {
      if (this.paused && this.overlay && !this.stepOnce) return;
      this.stepOnce = false;
      this.inputs.push(mask); this.world.step(mask); this.renderer.fx.consume(this.world);
      this.audio.consume(this.world); this.audio.follow(this.world, { rain: this.renderer.wet }); if (this.renderer.thunder > 0 && --this.renderer.thunder === 0) this.audio.play('thunder', { gain: 0.8 });
      if (this.world.finished > 235) this.showResults();
      if (this.overlay && this.t % 6 === 0) this.panel.refresh();
      return;
    }
    this.pad.feed(mask);
    const p = this.pad, ok = p.pressed(BTN.JUMP) || p.pressed(BTN.ACTION), x = (p.pressed(BTN.RIGHT) ? 1 : 0) - (p.pressed(BTN.LEFT) ? 1 : 0);
    let move = (p.pressed(BTN.DOWN) ? 1 : 0) - (p.pressed(BTN.UP) ? 1 : 0);
    if (this.screen === 'results') {
      const q = ++this.resultT; if (q >= 14 && q <= 68 && (q - 14) % 9 === 0) this.audio.play('tally', { rate: 1 + (q - 14) / 150 }); if (q === 91) this.audio.play('rank');
      if (q < 100) { if (ok && q > 30) this.resultT = 99; return; }
      move ||= x;
    }
    if (this.screen === 'controls') { if (ok) { this.screen = 'title'; this.audio.play('back'); } return; }
    const items = this.items; if (!items) return;
    if (move) { this.menu = (this.menu + move + items.length) % items.length; this.audio.play('move'); }
    const [, act, adjust] = items[this.menu];
    if (adjust && x) { adjust(x); this.applySettings(); this.audio.play('move'); } else if (ok) { this.audio.play(/^(BACK|QUIT)/.test(items[this.menu][0]) ? 'back' : 'select'); act(); }
  }

  showResults() {
    const s = this.world.stats, b = this.settings.best, k = this.levelName; this.screen = 'results'; this.resultT = 0; this.menu = 0;
    this.newBest = !this.fromTool && !this.devLog.length && !(b[k]?.score >= s.score); if (this.newBest) { b[k] = { rank: s.rank, score: s.score, time: s.time }; this.applySettings(); }
  }
  options() { this.optionsFrom = [this.screen, this.menu]; this.screen = 'options'; this.menu = 0; }
  back() { [this.screen, this.menu] = this.optionsFrom; }

  /** Rows of the current menu: [label, action, change with left and right]. */
  get items() {
    const go = (screen) => () => { this.screen = screen; this.menu = 0; }, s = this.settings, dial = (k) => (d) => { s[k] = Math.max(0, Math.min(10, s[k] + d)); s.muted = false; };
    switch (this.screen) {
      case 'title': return [['PLAY', go('levels')], ['OPTIONS', () => this.options()], ['CONTROLS', go('controls')], ['LEVEL EDITOR', () => this.openTool('editor')], ['ANIMATION LAB', () => this.openTool('anim')], ['SOUND ROOM', () => this.openTool('sound')], ['QUIT', () => window.ftr?.quit()]];
      case 'levels': return [...this.campaign.map((c, i) => [c.level.name, () => this.playLevel(i)]), ['BACK', go('title')]];
      case 'options': { const flip = () => { s.glitch = !s.glitch; }; return [['MUSIC', () => {}, dial('music')], ['SOUND', () => {}, dial('sound')], ['GLITCH EFFECTS', () => { flip(); this.applySettings(); }, flip], ['BACK', () => this.back()]]; }
      case 'pause': return [['RESUME', () => { this.screen = 'play'; this.input.clear(); }], ['LAST CHECKPOINT', () => { this.dev({ type: 'respawn' }); this.screen = 'play'; }], ['RESTART LEVEL', () => this.begin()], ['OPTIONS', () => this.options()], [this.fromTool ? 'BACK TO THE TOOL' : 'QUIT TO TITLE', () => this.leave()]];
      case 'results': { const i = this.campaignIndex, more = i >= 0 && i + 1 < this.campaign.length; return [...(more ? [['NEXT LEVEL', () => this.playLevel(i + 1)]] : []), ['PLAY AGAIN', () => this.begin()], this.fromTool ? ['BACK TO THE TOOL', () => this.leave()] : ['LEVEL SELECT', () => this.toTitle('levels')]]; }
    }
    return null;
  }

  draw(alpha) {
    const r = this.renderer;
    if (this.screen === 'levels') { r.t++; drawLevels(this, r); return; }
    if (!this.world) { r.t++; drawTitle(this, r); if (this.screen === 'controls') drawControls(this, r); if (this.screen === 'options') drawOptions(this, r); return; }
    r.render(this.world, alpha, { overlay: this.overlay, hud: this.screen !== 'results' });
    if (this.screen === 'pause') drawPause(this, r);
    if (this.screen === 'options') drawOptions(this, r);
    if (this.screen === 'results') drawResults(this, r);
  }

  /** Scripted control for `ftr.mjs shot` and `ftr.mjs drive`. */
  async drive(s) {
    if (s.level) { this.level = await json(s.level); this.levelName = s.level.split('/').pop(); this.start(this.level, { name: this.levelName }); }
    if (s.replay) { const c = await json(s.replay); this.start(await json('data/levels/' + c.level), { name: c.level, start: c.start }); this.session.seed = c.seed; this.begin(); this.masks = decodeInputs(c.inputs); this.wantHash = c.hash; }
    if (s.until) { const end = Math.min(s.until, this.masks.length); while (this.world.frame < end && !this.world.finished) this.update(this.masks[this.world.frame]); if (s.until >= this.masks.length) { while (this.world.frame < this.masks.length) { this.screen = 'play'; this.update(this.masks[this.world.frame]); } return { sameAsNode: this.world.hash() === this.wantHash }; } }
    if (s.overlay !== undefined) this.overlay = !!s.overlay;
    if (s.at) {
      let y = s.at[1];
      if (y == null) { const h = this.world.col.groundBelow(s.at[0], this.world.bounds.y0, 9000); y = h ? h.y - 32 : 1000; }
      this.dev({ type: 'teleport', x: s.at[0], y });
      if (s.zoneCard !== true) { this.world.zone = zoneIndexAt(this.world.level, s.at[0]); this.world.zoneT = -999; }
    }
    if (s.volts) this.world.player.volts = s.volts;
    if (s.run) { const m = (s.hold ?? '').split(' ').reduce((a, k) => a | (BTN[k.toUpperCase()] ?? 0), 0); for (let i = 0; i < s.run; i++) this.update(m); }
    this.draw(1);
    const p = this.world?.player;
    return s.quiet || !p ? null : { x: Math.round(p.x), y: Math.round(p.y), state: p.anim.state, gsp: +p.gsp.toFixed(2), mode: p.mode, volts: p.volts };
  }
}

window.game = new App();
window.game.boot().catch((e) => { console.error(e); document.body.textContent = 'Could not start: ' + e.message; });
