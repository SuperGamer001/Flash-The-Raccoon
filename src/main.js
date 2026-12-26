// App shell: loads data, runs the fixed-step loop, switches between screens and tools.

import { World } from './game/world.js';
import { Renderer } from './render/renderer.js';
import { DeviceInput, Pad, BTN, encodeInputs, decodeInputs, isTyping } from './core/input.js';
import { zoneIndexAt, normalizeLevel } from './game/level.js';
import { toolNumber } from './core/hints.js';
import { VIEW_W, VIEW_H } from './game/camera.js';
import { UI_W, UI_H } from './render/text.js';
import { drawTitle, drawPause, drawResults, drawControls, drawLevels, drawOptions } from './render/screens.js';
import { Splash } from './render/splash.js';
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
    this.devMode = !!window.ftr?.dev; this.version = window.ftr?.version ?? '0'; // dev mode: npm run dev
    this.hits = []; this.press = null; this.nudge = 0; // what the mouse can press on the current menu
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
    addEventListener('blur', () => { if (!this.manual && !this.overlay) this.pause(); });
    addEventListener('gamepaddisconnected', () => { if (this.screen !== 'play' || this.input.device === 'keys' || this.manual) return; this.pause(); this.toast('The controller was disconnected'); });
    const c = this.canvas; c.onpointermove = (e) => this.pointerMove(e); c.onpointerdown = (e) => this.pointerDown(e); c.onpointerup = (e) => this.pointerUp(e); c.onpointercancel = () => { this.press = null; };
    this.toTitle();
    const mode = window.ftr?.mode;
    if (!this.manual && (mode ?? 'game') === 'game' && !sessionStorage.getItem('intro')) this.intro(); // once per start, not on every F5
    this.ready = true;
    if (mode === 'editor') await this.openTool('editor'); else if (mode === 'anim' || mode === 'sound') await this.openTool(mode);
    requestAnimationFrame((t) => this.tick(t));
  }

  applySettings(save = true) { const s = this.settings, a = this.audio; this.renderer.glitchFx = s.glitch; a.volume = { music: s.music, sound: s.sound }; a.muted = s.muted; a.applyVolume(); if (save) localStorage.setItem('ftr', JSON.stringify(s)); }

  /** As large as fits, in real screen pixels; a whole scale when one is close, so pixels stay square. */
  fit() {
    const d = devicePixelRatio || 1, s = Math.min((innerWidth * d) / VIEW_W, (innerHeight * d) / VIEW_H), k = s >= 1 && s - Math.floor(s) < 0.12 ? Math.floor(s) : s, c = this.canvas;
    c.width = Math.max(1, Math.round(VIEW_W * k)); c.height = Math.max(1, Math.round(VIEW_H * k)); c.style.width = c.width / d + 'px'; c.style.height = c.height / d + 'px';
    if (this.ready) this.renderer.present();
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
  async playLevel(i) { if (!this.unlocked(i)) return; const c = this.campaign[i]; this.start(await json('data/levels/' + c.file), { name: c.file }); }
  /** A level opens once the one before it has been finished. In dev mode every level is open. */
  beaten(i) { return i < 0 || !!this.settings.best[this.campaign[i].file]; }
  unlocked(i) { return this.devMode || this.beaten(i - 1); }
  get campaignIndex() { return this.fromTool ? -1 : this.campaign.findIndex((c) => c.file === this.levelName); }
  toTitle(screen = 'title') {
    this.screen = screen; this.menu = 0; this.world = null; this.audio.song('title');
    this.renderer.setLevel({ zones: [{ x: 0, theme: 'haven', corruption: 0 }], terrain: [], loops: [], rails: [], entities: [], decor: [] });
  }
  /** The studio logos, then the title. A key, a click or a gamepad button skips to the next one. */
  intro() { this.splash = new Splash(); this.screen = 'splash'; this.skip = false; this.audio.song(null); }
  endIntro() { this.splash = null; sessionStorage.setItem('intro', 'seen'); }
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
  /** The picture at full HD, where both of its layers fit a whole number of times. */
  snapshot() { const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; return this.renderer.present(c).toDataURL('image/png'); }

  // ---- tools ------------------------------------------------------------------

  async openTool(name) {
    if (this.tool) this.closeTool(false);
    if (this.splash) this.endIntro();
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
    const n = this.devMode ? toolNumber(e) : 0, tool = { 2: 'anim', 3: 'editor', 4: 'sound' }[n];
    if (tool) { e.preventDefault(); if (this.toolName === tool && this.tool) this.closeTool(); else this.openTool(tool); return; }
    if (this.tool || isTyping(e)) return;
    if (n === 1) { e.preventDefault(); this.overlay = !this.overlay; this.panel.toggle(this.overlay); return; }
    if (n === 9) { e.preventDefault(); this.capture(); return; }
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) { this.settings.muted = !this.settings.muted; this.applySettings(); this.toast(this.settings.muted ? 'Sound off (M)' : 'Sound on', 1200); return; }
    if (this.screen === 'splash') { if (!e.repeat && !/^(F\d+|Alt|Control|Meta)$/.test(e.key)) this.skip = true; return; }
    if (e.key === 'Escape') { if (!e.repeat) this.goBack(); return; }
    if (!this.overlay || this.screen !== 'play') return;
    const k = e.key.toLowerCase();
    if (k === '[') this.speed = Math.max(0.1, this.speed / 2); else if (k === ']') this.speed = Math.min(2, this.speed * 2);
    else if (k === 'p') this.paused = !this.paused; else if (k === '.') { this.paused = true; this.stepOnce = true; }
    else if (k === 'g') this.dev({ type: 'god', on: !this.world.god }); else if (k === 'v') this.dev({ type: 'fly', on: this.world.player.mode !== 'fly' });
    else return;
    this.panel.refresh();
  }

  pause() { if (this.screen !== 'play') return; this.screen = 'pause'; this.menu = 0; this.input.clear(); this.audio.play('back'); }
  resume() { this.screen = 'play'; this.input.clear(); }
  /** Escape, or the back button of a gamepad while a menu is open. */
  goBack() {
    if (this.screen === 'play') return this.pause();
    if (this.screen === 'pause') { if (this.fromTool) this.leave(); else this.resume(); }
    else if (this.screen === 'options') this.back();
    else if (this.screen === 'controls' || this.screen === 'levels') { this.screen = 'title'; this.menu = 0; }
    else if (this.screen === 'results') this.leave();
    else return;
    this.audio.play('back');
  }
  /** The pause button of a gamepad: pauses, resumes, and works like the yes button on the other menus. */
  onStart() {
    if (this.screen === 'play') this.pause();
    else if (this.screen === 'pause') { this.resume(); this.audio.play('back'); }
    else if (this.screen === 'splash') this.skip = true;
    else if (this.screen === 'results' && this.resultT < 100) this.resultT = Math.max(this.resultT, 99);
    else if (this.screen !== 'options') this.choose();
  }
  /** Do what a row of the current menu says. */
  choose(i = this.menu) {
    const it = this.items?.[i]; if (!it) return; this.menu = i;
    if (it[3]) { this.nudge = 12; this.audio.play('clang', { gain: 0.5 }); return; } // locked
    this.audio.play(/^(BACK|QUIT)/.test(it[0]) ? 'back' : 'select'); it[1]();
  }
  setVolume(k, v) { const s = this.settings; v = Math.max(0, Math.min(10, v)); if (s[k] === v && !s.muted) return; s[k] = v; s.muted = false; this.applySettings(); this.audio.play('move'); }

  // ---- mouse and touch ----------------------------------------------------------

  /** The screens call this while they draw: row i of the menu can be pressed here. slide(x) makes it a slider. */
  hit(i, x, y, w, h, slide = null) { this.hits.push({ i, x, y, w, h, slide }); }
  at(e) {
    const b = this.canvas.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * UI_W, y = ((e.clientY - b.top) / b.height) * UI_H;
    return { x, y, on: this.hits.findLast((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) };
  }
  pointerMove(e) {
    const { x, on } = this.at(e); if (this.press?.slide) return this.press.slide(x);
    this.canvas.style.cursor = this.screen === 'play' ? '' : on ? 'pointer' : '';
    if (on && on.i !== this.menu) { this.menu = on.i; this.audio.play('move'); }
  }
  pointerDown(e) {
    if (e.button) return;
    if (this.screen === 'splash') { this.skip = true; return; }
    if (this.screen === 'results' && this.resultT < 100) { if (this.resultT > 30) this.resultT = 99; return; }
    const { x, on } = this.at(e); this.press = on ?? null; if (!on) return;
    this.menu = on.i; this.canvas.setPointerCapture(e.pointerId); on.slide?.(x);
  }
  pointerUp(e) { const p = this.press, { on } = this.at(e); this.press = null; if (p && !p.slide && on?.i === p.i) this.choose(p.i); }

  // ---- loop -------------------------------------------------------------------

  tick(now) {
    requestAnimationFrame((t) => this.tick(t));
    if (this.manual || this.tool) { this.last = now; return; }
    const dt = Math.min(100, now - (this.last || now)); this.last = now;
    const b = this.input.system(); if (b.start) this.onStart(); else if (b.back && this.screen !== 'play') { if (this.screen === 'splash') this.skip = true; else this.goBack(); }
    this.acc += dt * (this.screen === 'play' && this.overlay ? this.speed : 1);
    let n = 0;
    while (this.acc >= STEP && n < 6) { this.acc -= STEP; n++; this.update(this.input.sample(this.screen !== 'play')); }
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
    if (this.screen === 'splash') {
      const s = this.splash, was = s.leaving, done = s.step(this.skip || this.pad.pressed(BTN.JUMP) || this.pad.pressed(BTN.ACTION)); this.skip = false;
      if (s.leaving && !was) this.audio.song('title');
      if (done) { this.endIntro(); this.toTitle(); }
      return;
    }
    const p = this.pad, ok = p.pressed(BTN.JUMP) || p.pressed(BTN.ACTION), x = (p.pressed(BTN.RIGHT) ? 1 : 0) - (p.pressed(BTN.LEFT) ? 1 : 0);
    let move = (p.pressed(BTN.DOWN) ? 1 : 0) - (p.pressed(BTN.UP) ? 1 : 0);
    if (this.screen === 'results') {
      const q = ++this.resultT; if (q >= 14 && q <= 68 && (q - 14) % 9 === 0) this.audio.play('tally', { rate: 1 + (q - 14) / 150 }); if (q === 91) this.audio.play('rank');
      if (q < 100) { if (ok && q > 30) this.resultT = 99; return; }
      move ||= x;
    }
    const items = this.items; if (!items) return;
    if (move) { this.menu = (this.menu + move + items.length) % items.length; this.audio.play('move'); }
    const adjust = items[this.menu][2];
    if (adjust && x) { adjust(x); this.applySettings(); this.audio.play('move'); } else if (ok) this.choose();
  }

  showResults() {
    const s = this.world.stats, b = this.settings.best, k = this.levelName, i = this.campaignIndex, next = i >= 0 && !this.beaten(i) ? this.campaign[i + 1] : null; this.screen = 'results'; this.resultT = 0; this.menu = 0; this.input.clear();
    this.newBest = !this.fromTool && !this.devLog.some((d) => d.type !== 'respawn') && !(b[k]?.score >= s.score); this.opened = next && this.newBest ? next.level.name : null; if (this.newBest) { b[k] = { rank: s.rank, score: s.score, time: s.time }; this.applySettings(); }
  }
  options() { this.optionsFrom = [this.screen, this.menu]; this.screen = 'options'; this.menu = 0; }
  back() { [this.screen, this.menu] = this.optionsFrom; }

  /** Rows of the current menu: [label, action, change with left and right]. */
  get items() {
    const go = (screen) => () => { this.screen = screen; this.menu = 0; }, s = this.settings, dial = (k) => (d) => { s[k] = Math.max(0, Math.min(10, s[k] + d)); s.muted = false; };
    switch (this.screen) {
      case 'splash': case 'title': return [['PLAY', () => { this.screen = 'levels'; this.menu = Math.max(0, this.campaign.findIndex((_, i) => !this.beaten(i))); }], ['OPTIONS', () => this.options()], ['CONTROLS', go('controls')], ...(this.devMode ? [['LEVEL EDITOR', () => this.openTool('editor')], ['ANIMATION LAB', () => this.openTool('anim')], ['SOUND ROOM', () => this.openTool('sound')]] : []), ['QUIT', () => window.ftr?.quit()]];
      case 'levels': return [...this.campaign.map((c, i) => [c.level.name, () => this.playLevel(i), null, !this.unlocked(i)]), ['BACK', go('title')]];
      case 'controls': return [['BACK', go('title')]];
      case 'options': { const flip = () => { s.glitch = !s.glitch; }; return [['MUSIC', () => {}, dial('music')], ['SOUND', () => {}, dial('sound')], ['GLITCH EFFECTS', () => { flip(); this.applySettings(); }, flip], ['BACK', () => this.back()]]; }
      case 'pause': return [['RESUME', () => this.resume()], ['LAST CHECKPOINT', () => { this.dev({ type: 'respawn' }); this.resume(); }], ['RESTART LEVEL', () => this.begin()], ['OPTIONS', () => this.options()], [this.fromTool ? 'BACK TO THE TOOL' : 'QUIT TO TITLE', () => this.leave()]];
      case 'results': { const i = this.campaignIndex, more = i >= 0 && i + 1 < this.campaign.length && this.unlocked(i + 1); return [...(more ? [['NEXT LEVEL', () => this.playLevel(i + 1)]] : []), ['PLAY AGAIN', () => this.begin()], this.fromTool ? ['BACK TO THE TOOL', () => this.leave()] : ['LEVEL SELECT', () => this.toTitle('levels')]]; }
    }
    return null;
  }

  draw(alpha) { this.hits = []; this.renderer.device = this.input.device; this.paint(alpha, this.renderer); this.renderer.present(); if (this.screen === 'play') this.canvas.style.cursor = this.overlay ? '' : 'none'; else if (this.canvas.style.cursor === 'none') this.canvas.style.cursor = ''; }
  paint(alpha, r) {
    if (this.splash) { r.begin(); if (this.splash.leaving) drawTitle(this, r); this.splash.draw(r.ui); return; }
    if (this.screen === 'levels') { r.begin(); drawLevels(this, r); return; }
    if (!this.world) { r.begin(); drawTitle(this, r); if (this.screen === 'controls') drawControls(this, r); if (this.screen === 'options') drawOptions(this, r); return; }
    r.render(this.world, alpha, { overlay: this.overlay, hud: this.screen !== 'results', card: this.screen === 'play' });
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
