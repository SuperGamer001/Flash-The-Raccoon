// App shell: loads data, runs the fixed-step loop, switches between screens and tools.

import { World } from './game/world.js';
import { Renderer } from './render/renderer.js';
import { DeviceInput, Pad, BTN, encodeInputs, decodeInputs, isTyping } from './core/input.js';
import { zoneIndexAt, normalizeLevel, withoutCorruption } from './game/level.js';
import { toolNumber } from './core/hints.js';
import { VIEW_W, VIEW_H } from './game/camera.js';
import { UI_W, UI_H } from './render/text.js';
import { readSave, eraseProgress, freshMark, mark, leaveOff, fitMark, Run } from './game/save.js';
import { drawTitle, drawCampaign, drawPause, drawResults, drawControls, drawChallenge, drawLevels, drawOptions, drawReset } from './render/screens.js';
import { drawSetup, drawTally } from './render/match-draw.js';
import { GAMES, ORDER, SKILLS } from './modes/games.js';
import { Versus } from './modes/versus.js';
import { Splash } from './render/splash.js';
import { drawOnline, drawTyping, drawLobby, drawKick, drawStandings } from './render/online-draw.js';
import { Online, serverFor, isAbly } from './net/online.js';
import { Audio } from './audio/audio.js';
import { TouchPad } from './render/touch-pad.js';
import { PADS } from './core/hints.js';
import { DevPanel } from './tools/dev-panel.js';

const $ = (id) => document.getElementById(id);
const GLITCH_FREE = new Set(['attack', 'online']); // modes that are played without any corruption; the campaign and special challenges have it
const json = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };
const image = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('cannot load ' + src)); i.src = src; });
const STEP = 1000 / 60;

class App {
  constructor() {
    this.ready = false; this.screen = 'title'; this.menu = 0; this.t = 0;
    this.speed = 1; this.paused = false; this.stepOnce = false; this.overlay = false; this.acc = 0; this.last = 0;
    this.tool = null; this.manual = !!window.ftr?.driven;
    this.devMode = !!window.ftr?.dev; this.version = window.ftr?.version || document.querySelector('meta[name=version]')?.content;
    // dev mode: npm run dev
    this.hits = []; this.press = null; this.nudge = 0; // what the mouse can press on the current menu
    this.settings = readSave(localStorage.getItem('ftr')); this.mode = null; this.run = null; // mode: 'campaign', 'attack', 'versus' (against the computer), 'online' (with friends), or null for anything started from a tool
  }

  async boot() {
    this.version = (this.version || (await json('package.json').then((p) => p.version, () => '0'))).replace(/^(\d+\.\d+)\.0$/, '$1'); // GitHub Pages shows the repository as it is, so nobody has put the version into the page. 0.1.0 is called V0.1
    const [physics, animations, themes, music, sounds, campaign, online] = await Promise.all(['physics', 'animations', 'themes', 'music', 'sounds', 'campaign', 'online'].map((n) => json(`data/${n}.json`)));
    this.campaign = await Promise.all(campaign.levels.map(async (file) => ({ file, level: normalizeLevel(await json('data/levels/' + file)) }))); const { file: levelName, level } = this.campaign[0];
    const [right, left] = await Promise.all([image(animations.sheet.right), image(animations.sheet.left)]);
    Object.assign(this, { physics, animations, themes, level, levelName, sheets: { left, right } });
    this.stock = JSON.stringify(physics); // records only count with the physics of the game itself
    this.canvas = $('screen');
    this.renderer = new Renderer(this.canvas, { themes, animations, sheets: this.sheets });
    this.audio = new Audio({ music, sounds }); this.applySettings(false);
    window.ftr?.onFullscreen((on) => { if (this.settings.fullscreen === on) return; this.settings.fullscreen = on; this.applySettings(); }); if (this.settings.fullscreen) window.ftr?.fullscreen(true);
    if (!window.ftr) { const now = () => { this.settings.fullscreen = !!document.fullscreenElement; this.applySettings(); }; document.addEventListener('fullscreenchange', now); now(); } // a website may only do this right after a key or a click
    if (!this.manual) this.audio.start(); // scripted runs stay silent unless they ask
    this.input = new DeviceInput(window); this.pad = new Pad(); this.touch = new TouchPad($('touch'), this.input, () => this.pause()); this.online = new Online(this, serverFor(online, location, this.devMode), isAbly(online.server));
    this.panel = new DevPanel(this, $('dev'));
    this.fit(); addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => this.onKey(e));
    addEventListener('pagehide', () => this.leaveOff()); // the window or the tab is closed in the middle of a level
    addEventListener('blur', () => { if (!this.manual && !this.overlay && this.mode !== 'online') this.pause(); }); // friends do not wait
    addEventListener('gamepaddisconnected', () => { if (this.screen !== 'play' || !PADS[this.input.device] || this.manual) return; this.pause(); this.toast('The controller was disconnected'); });
    document.addEventListener('visibilitychange', () => { const away = document.hidden; if (this.input.device !== 'touch' || this.manual) return; if (away && this.mode !== 'online') this.pause(); this.audio.sleep(away); }); // another app, or the screen went dark
    if (!window.ftr) this.guardBack();
    const c = this.canvas; c.onpointermove = (e) => this.pointerMove(e); c.onpointerdown = (e) => this.pointerDown(e); c.onpointerup = (e) => this.pointerUp(e); c.onpointercancel = () => { this.press = null; };
    this.cue = (name, w = null, x = null, y = 0) => { if (this.screen === 'play') this.audio.play(name, w ? { x, y } : {}); };
    this.toTitle();
    const mode = window.ftr?.mode;
    if (!this.manual && (mode ?? 'game') === 'game' && !sessionStorage.getItem('intro')) this.intro(); // once per start, not on every F5
    this.ready = true;
    if (mode === 'editor') await this.openTool('editor'); else if (mode === 'anim' || mode === 'sound') await this.openTool(mode);
    requestAnimationFrame((t) => this.tick(t));
  }

  applySettings(save = true) { const s = this.settings, a = this.audio; this.renderer.glitchFx = s.glitch; this.renderer.skyLight = s.light; a.volume = { music: s.music, sound: s.sound }; a.muted = s.muted; a.applyVolume(); if (save) this.store(); }
  store() { try { localStorage.setItem('ftr', JSON.stringify(this.settings)); } catch { /* a full or forbidden storage must not stop the game */ } }

  /** The back button and the back swipe of a phone go one menu back instead of leaving the page. On the title they leave. */
  guardBack() {
    let set = false; addEventListener('pointerup', (e) => { if (set || e.pointerType !== 'touch' || this.screen === 'title') return; set = true; history.pushState('game', ''); });
    addEventListener('popstate', () => { set = false; if (this.screen !== 'title' && !this.tool) this.goBack(); });
  }

  /** As large as fits, in real screen pixels; a whole scale when one is close, so pixels stay square. On an upright phone the picture is at the top, and the controls are below it. */
  fit() {
    const thumbs = (this.fitFor = this.input.device) === 'touch'; $('stage').classList.toggle('tall', thumbs && innerHeight > innerWidth); this.canvas.classList.toggle('fine', thumbs);
    const d = Math.min(devicePixelRatio || 1, thumbs ? 2 : 9), // nobody sees more than that on a phone, but it would have to draw it
      s = Math.min((innerWidth * d) / VIEW_W, (innerHeight * d) / VIEW_H), k = s >= 1 && s - Math.floor(s) < 0.12 ? Math.floor(s) : s, c = this.canvas;
    c.width = Math.max(1, Math.round(VIEW_W * k)); c.height = Math.max(1, Math.round(VIEW_H * k)); c.style.width = c.width / d + 'px'; c.style.height = c.height / d + 'px';
    const { left, right, bottom } = c.getBoundingClientRect(); this.touch.fit({ left, right, bottom });
    if (this.ready) this.renderer.present();
  }

  // ---- sessions ---------------------------------------------------------------

  start(level = this.level, { start = null, name = this.levelName, from = 'title', mode = null, seed = null, resume = null } = {}) {
    this.level = level; this.levelName = name; this.returnTo = from; this.mode = mode;
    this.session = { level, start, seed: (Math.random() * 1e9) | 0 };
    if (this.manual) this.session.seed = 1; if (seed !== null) this.session.seed = seed;
    this.begin(resume);
  }
  /** resume: a bookmark to go on from. Without one the level starts over. */
  begin(resume = null) {
    this.session.resume = resume; const { level, start, seed } = this.session, attack = this.mode === 'attack', online = this.mode === 'online'; this.versus = this.mode === 'versus' ? this.match(level) : null;
    this.world = this.versus?.world ?? new World(GLITCH_FREE.has(this.mode) ? withoutCorruption(level) : level, { physics: online ? JSON.parse(this.stock) : this.physics, animations: this.animations, start, seed, resume, realTime: attack || online }); this.run = attack ? new Run(this.settings.times[this.levelName]) : null;
    this.renderer.setLevel(this.world.level); this.renderer.warm();
    for (const s of new Set([...Audio.songsIn(this.world.level), ...this.world.entities.map((e) => e.song).filter(Boolean)])) this.audio.prepare(s);
    this.inputs = []; this.devLog = []; this.tuned = false; this.slowed = false; this.helped = !!resume?.tools; this.scored = false; this.kept = { at: this.world.checkpoint, life: this.world.life };
    if (this.mode === 'campaign' && !resume && this.campaignIndex > 0) this.bookmark(freshMark(this.levelName)); // the start of level 1 is not worth a save, so an old one stays until the first checkpoint
    this.screen = 'play'; this.paused = false; this.acc = 0; this.input.clear();
  }
  /** Play a campaign level by its place in data/campaign.json. The campaign starts at 0 and goes on from there; time attack takes any open level. */
  async playLevel(i, mode = 'campaign') { if (!this.unlocked(i)) return; const c = this.campaign[i]; this.start(await json('data/levels/' + c.file), { name: c.file, mode }); }

  // ---- the auto save of the campaign --------------------------------------------

  /** The campaign that can be resumed: a bookmark and the place of its level, or null. */
  get saved() { const m = this.settings.campaign, i = m ? this.campaign.findIndex((c) => c.file === m.level) : -1; return i >= 0 && this.unlocked(i) && (i || m.at) ? { ...m, i } : null; }
  bookmark(m) { this.settings.campaign = m; this.store(); }
  /** There is something to save in this level: a checkpoint, or that it has been reached at all. */
  get worthSaving() { const w = this.world; return this.mode === 'campaign' && !!w && !w.finished && (!!w.checkpoint || this.campaignIndex > 0); }
  /** After every step: is there a new checkpoint, or is Flash back at the old one? */
  autoSave() { const w = this.world, k = this.kept; if (k.at === w.checkpoint && k.life === w.life) return; this.kept = { at: w.checkpoint, life: w.life }; if (this.worthSaving) this.bookmark(mark(w, this.levelName, this.cheated)); }
  /** Pausing or leaving between two checkpoints. */
  leaveOff() { const m = this.settings.campaign; if (this.worthSaving && m?.level === this.levelName) this.bookmark({ ...leaveOff(m, this.world), tools: this.cheated }); }
  get cheated() { return this.helped || this.devLog.some((d) => d.type !== 'respawn'); }
  /** CAMPAIGN on the title: straight into level 1, unless there is something to go on with. */
  openCampaign() { if (this.saved) this.go('campaign'); else this.playLevel(0); }
  async resumeCampaign() { const m = this.saved; if (!m) return this.playLevel(0); const level = await json('data/levels/' + m.level); this.start(level, { name: m.level, mode: 'campaign', resume: fitMark(m, level) }); }

  /** A game of challenge mode, with the settings of its page. */
  async playGame() { const g = this.game, i = this.raceLevel, file = GAMES[g].arena ?? this.campaign[i].file; if (!GAMES[g].arena && !this.unlocked(i)) return; this.turn = Math.floor(Math.random() * 8); this.start(await json((GAMES[g].arena ? 'data/arenas/' : 'data/levels/') + file), { name: file, mode: 'versus' }); }
  match(level) { const s = this.settings, whole = (v, a, b) => Math.max(a, Math.min(b, Math.round(v))); return new Versus({ game: this.game, level, physics: JSON.parse(this.stock), animations: this.animations, foes: whole(s.foes, 1, 7), squad: whole(s.squad, 1, 4), skill: whole(s.skill, 0, 2), seek: [null, false, true][whole(s.seek, 0, 2)], seed: this.manual ? 1 : (Math.random() * 1e9) | 0, turn: ++this.turn, cue: this.cue }); }
  setup(game) { this.game = game; this.raceLevel ??= 0; this.go('setup'); this.menu = this.items.findIndex((r) => r[0] === 'START'); }
  /** A level opens once the one before it has been finished. In dev mode every level is open. */
  beaten(i) { return i < 0 || !!this.settings.best[this.campaign[i].file]; }
  unlocked(i) { return this.devMode || this.beaten(i - 1); }
  get campaignIndex() { return this.fromTool || ['attack', 'versus', 'online'].includes(this.mode) ? -1 : this.campaign.findIndex((c) => c.file === this.levelName); }
  toTitle(screen = 'title') {
    this.screen = screen; this.menu = 0; this.world = null; this.run = null; this.versus = null; this.mode = null; this.audio.song('title');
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
      kind: 'capture', note, when: new Date().toISOString(), level: this.levelName, seed: w.seed, start: this.session.start, resume: this.session.resume, hash: w.hash(),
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
    if (this.splash) this.endIntro(); if (this.online.room) this.online.leave();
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
    if (this.screen === 'typing' && this.online.key(e)) return;
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) { this.settings.muted = !this.settings.muted; this.applySettings(); this.toast(this.settings.muted ? 'Sound off (M)' : 'Sound on', 1200); return; }
    if (this.screen === 'splash') { if (!e.repeat && !/^(F\d+|Alt|Control|Meta)$/.test(e.key)) this.skip = true; return; }
    if (e.key === 'Escape') { if (!e.repeat) this.goBack(); return; }
    if (!this.overlay || this.screen !== 'play' || this.mode === 'online') return;
    const k = e.key.toLowerCase();
    if (k === '[') this.speed = Math.max(0.1, this.speed / 2); else if (k === ']') this.speed = Math.min(2, this.speed * 2);
    else if (k === 'p') this.paused = !this.paused; else if (k === '.') { this.paused = true; this.stepOnce = true; }
    else if (k === 'g') this.dev({ type: 'god', on: !this.world.god }); else if (k === 'v') this.dev({ type: 'fly', on: this.world.player.mode !== 'fly' });
    else return;
    this.panel.refresh();
  }

  pause() { if (this.screen !== 'play') return; this.leaveOff(); this.screen = 'pause'; this.menu = 0; this.input.clear(); this.audio.play('back'); }
  resume() { this.screen = 'play'; this.input.clear(); }
  /** Escape, or the back button of a gamepad while a menu is open. */
  goBack() {
    if (this.screen === 'play') return this.pause();
    if (['online', 'typing', 'lobby', 'kick'].includes(this.screen) || (this.screen === 'results' && this.mode === 'online')) { this.online.back(); this.audio.play('back'); return; }
    if (this.screen === 'pause') { if (this.fromTool) this.leave(); else this.resume(); }
    else if (this.screen === 'options') this.back();
    else if (this.screen === 'reset') this.toOptions();
    else if (this.screen === 'levels' || this.screen === 'setup') this.go('challenge', this.screen === 'setup' ? 1 + ORDER.indexOf(this.game) : 0);
    else if (['campaign', 'challenge', 'controls'].includes(this.screen)) this.go('title', this.titleRow({ campaign: 'CAMPAIGN', challenge: 'CHALLENGE MODE', controls: 'CONTROLS' }[this.screen]));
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
    else if (this.screen !== 'options' && this.screen !== 'reset') this.choose();
  }
  /** Do what a row of the current menu says. */
  choose(i = this.menu) {
    const it = this.items?.[i]; if (!it) return; this.menu = i;
    if (it[3]) { this.nudge = 12; this.audio.play('clang', { gain: 0.5 }); return; } // locked
    this.audio.play(/^(BACK|QUIT|LEAVE|DELETE|NO\b)/.test(it[0]) ? 'back' : 'select'); it[1]();
  }
  fullscreen(on) { if (window.ftr) window.ftr.fullscreen(on); else (on ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (this.input.device === 'touch') return screen.orientation?.lock?.('landscape').catch(() => {}); }) : document.exitFullscreen()).catch(() => this.toast('This browser needs a key or a click for that. Try F11')); }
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
    const dt = Math.min(100, now - (this.last || now)), solo = this.mode !== 'online'; this.last = now; if (this.screen === 'play' && solo && this.overlay && (this.speed !== 1 || this.paused)) this.slowed = true;
    const b = this.input.system(); if (b.start) this.onStart(); else if (b.back && this.screen !== 'play') { if (this.screen === 'splash') this.skip = true; else this.goBack(); }
    this.acc += dt * (this.screen === 'play' && this.overlay && solo ? this.speed : 1);
    let n = 0;
    while (this.acc >= STEP && n < 6) { this.acc -= STEP; n++; this.update(this.input.sample(this.screen !== 'play')); }
    if (n === 6) this.acc = 0;
    this.audio.duck(this.world && ['pause', 'options', 'reset'].includes(this.screen) ? 0.35 : 1); if (this.screen !== 'play' || (this.paused && this.overlay && solo)) this.audio.quiet();
    this.draw(solo ? (this.screen === 'play' && !(this.paused && this.overlay) ? this.acc / STEP : 1) : this.online.waiting || this.screen === 'results' ? 1 : this.acc / STEP);
  }

  update(mask) {
    const press = mask; this.t++; const live = this.online.live && this.screen !== 'results'; // a round with friends goes on behind the menus
    if (this.screen === 'play' || live) {
      if (!live && this.paused && this.overlay && !this.stepOnce) return;
      this.stepOnce = false; const play = this.screen === 'play'; if (!play) mask = 0;
      if (this.online.waiting) { this.online.session.rivals.step(); if (play) return; }
      else {
      if (live) mask = this.online.gate(mask); this.inputs.push(mask); if (this.versus) { this.versus.step(mask); if (this.versus.waiting) return; } else { this.world.step(mask); this.autoSave(); if (this.world.finished && !live && !this.run) this.score(); } this.run?.step(this.world); if (live) this.online.step(this.world); this.renderer.fx.consume(this.world);
      this.audio.consume(this.world); if (play) this.audio.follow(this.world, { rain: this.renderer.wet }); if (this.renderer.thunder > 0 && --this.renderer.thunder === 0) this.audio.play('thunder', { gain: 0.8 });
      if (this.versus ? this.versus.done : this.online.settled && live || this.world.finished > 235) this.showResults();
      if (this.overlay && this.t % 6 === 0) this.panel.refresh();
      }
      if (play) return;
    }
    this.pad.feed(press); if (this.screen === 'results' && this.versus && !this.versus.state) this.versus.step(0); // the others are still running
    if (this.screen === 'splash') {
      const s = this.splash, was = s.leaving, done = s.step(this.skip || this.pad.pressed(BTN.JUMP) || this.pad.pressed(BTN.ACTION)); this.skip = false;
      if (s.leaving && !was) this.audio.song('title');
      if (done) { this.endIntro(); this.toTitle(); }
      return;
    }
    const p = this.pad, ok = p.pressed(BTN.JUMP) || p.pressed(BTN.ACTION), x = (p.pressed(BTN.RIGHT) ? 1 : 0) - (p.pressed(BTN.LEFT) ? 1 : 0);
    let move = (p.pressed(BTN.DOWN) ? 1 : 0) - (p.pressed(BTN.UP) ? 1 : 0);
    if (this.screen === 'typing') { const to = x || move ? this.online.steer(this.menu, x, move) : this.menu; if (to !== this.menu) { this.menu = to; this.audio.play('move'); } if (ok) this.choose(); return; }
    if (this.screen === 'results') {
      const q = ++this.resultT; if (q >= 14 && q <= 68 && (q - 14) % 9 === 0) this.audio.play('tally', { rate: 1 + (q - 14) / 150 }); if (q === 91) this.audio.play('rank');
      if (q < 100) { if (ok && q > 30) this.resultT = 99; return; }
      move ||= x;
    }
    const items = this.items; if (!items) return;
    if (this.screen === 'challenge' && (move || x)) move = grid(this.menu, x, move, items.length);
    if (move) { this.menu = (this.menu + move + items.length) % items.length; this.audio.play('move'); }
    const adjust = items[this.menu][2];
    if (adjust && x) { adjust(x); this.applySettings(); this.audio.play('move'); } else if (ok) this.choose();
  }

  /** The level is won: write down the result, and move the auto save on to the next level. After the last one there is nothing left to resume. */
  score() {
    if (this.scored) return; this.scored = true; const s = this.world.stats, b = this.settings.best, k = this.levelName, i = this.campaignIndex, next = i >= 0 && !this.beaten(i) ? this.campaign[i + 1] : null;
    this.newBest = !this.fromTool && !this.cheated && !(b[k]?.score >= s.score); this.opened = next && this.newBest ? next.level.name : null; if (this.newBest) b[k] = { rank: s.rank, score: s.score, time: s.time };
    if (this.mode === 'campaign') this.settings.campaign = this.campaign[i + 1] ? freshMark(this.campaign[i + 1].file) : null; this.store();
  }
  showResults() {
    if (this.mode === 'online' || this.versus) { this.screen = 'results'; this.resultT = 100; this.menu = 0; this.input.clear(); return; }
    const k = this.levelName; this.screen = 'results'; this.resultT = 0; this.menu = 0; this.input.clear();
    if (this.run) { this.newBest = false; this.opened = null; const r = (this.result = this.run.finish(this.world, !this.cheated && !this.tuned && !this.slowed && JSON.stringify(this.physics) === this.stock)); if (r.better) { this.settings.times[k] = r.record; this.applySettings(); } return; }
    this.score();
  }
  go(screen, row = 0) { this.screen = screen; this.menu = row; }
  titleRow(label) { this.screen = 'title'; return Math.max(0, this.items.findIndex((it) => it[0] === label)); }
  options() { this.optionsFrom = [this.screen, this.menu]; this.go('options'); }
  back() { this.go(...this.optionsFrom); }
  toOptions() { this.screen = 'options'; this.menu = this.items.findIndex((it) => it[0].startsWith('RESET')); }
  /** Erasing the save asks twice. The answers trade places in between, and NO is chosen both times, so a double press or click cannot get through. */
  askReset(step) { this.resetStep = step; this.go('reset', step === 1 ? 0 : 1); }
  eraseSave() { eraseProgress(this.settings); this.applySettings(); this.toTitle(); this.audio.play('clang'); this.notice = { text: 'YOUR SAVED DATA HAS BEEN ERASED', until: this.t + 300 }; }

  /** Rows of the current menu: [label, action, change with left and right, locked, value, what it does]. A value is a volume from 0 to 10 or a word. */
  get items() {
    const go = (screen, row) => () => this.go(screen, row), s = this.settings;
    const dial = (label, k, info) => [label, () => {}, (d) => { s[k] = Math.max(0, Math.min(10, s[k] + d)); s.muted = false; }, false, s.muted ? 0 : s[k], info];
    const flip = (label, k, info, set = () => { s[k] = !s[k]; }) => [label, () => { set(); this.applySettings(); }, set, false, s[k] ? 'ON' : 'OFF', info];
    if (['online', 'typing', 'lobby', 'kick'].includes(this.screen) || (this.mode === 'online' && ['pause', 'results'].includes(this.screen))) return this.online.rows(this.screen);
    switch (this.screen) {
      case 'splash': case 'title': return [['CAMPAIGN', () => this.openCampaign()], ['CHALLENGE MODE', go('challenge')], ['PLAY WITH FRIENDS', go('online')], ['OPTIONS', () => this.options()], ['CONTROLS', go('controls')], ...(this.devMode ? [['LEVEL EDITOR', () => this.openTool('editor')], ['ANIMATION LAB', () => this.openTool('anim')], ['SOUND ROOM', () => this.openTool('sound')]] : []), ...(window.ftr ? [['QUIT', () => window.ftr.quit()]] : [])]; // a website cannot close itself
      case 'campaign': return [['RESUME', () => this.resumeCampaign()], ['START FROM THE BEGINNING', () => this.playLevel(0)], ['BACK', () => this.goBack()]];
      case 'challenge': return [['TIME ATTACK', go('levels')], ...ORDER.map((g) => [GAMES[g].name, () => this.setup(g)]), ['BACK', () => this.goBack()]];
      case 'setup': {
        const G = GAMES[this.game], turn = (k, lo, n) => (d) => { s[k] = lo + (((Math.round(s[k]) - lo + d) % n) + n) % n; }, row = (label, k, lo, n, word) => [label, () => { turn(k, lo, n)(1); this.applySettings(); }, turn(k, lo, n), false, word(s[k])], next = (d) => { const n = this.campaign.length; do this.raceLevel = (this.raceLevel + d + n) % n; while (!this.unlocked(this.raceLevel)); };
        return [...(G.arena ? [] : [['LEVEL', () => next(1), next, false, this.campaign[this.raceLevel].level.name]]), G.teams ? row('TEAM SIZE', 'squad', 1, 4, (v) => `${v} ON ${v}`) : row('OPPONENTS', 'foes', 1, 7, String), ...(this.game === 'hide' ? [row('YOU BEGIN AS', 'seek', 0, 3, (v) => ['BY TURNS', 'HIDER', 'SEEKER'][v])] : []), row('SKILL', 'skill', 0, 3, (v) => SKILLS[v]), ['START', () => this.playGame()], ['BACK', () => this.goBack()]]; }
      case 'levels': return [...this.campaign.map((c, i) => [c.level.name, () => this.playLevel(i, 'attack'), null, !this.unlocked(i)]), ['BACK', () => this.goBack()]];
      case 'controls': return [['BACK', () => this.goBack()]];
      case 'options': return [
        dial('MUSIC', 'music', 'HOW LOUD THE MUSIC IS'), dial('SOUND', 'sound', 'HOW LOUD EVERYTHING ELSE IS'),
        ...(window.ftr || document.fullscreenEnabled ? [flip('FULLSCREEN', 'fullscreen', 'FILL THE WHOLE SCREEN WITH THE GAME', () => this.fullscreen(!s.fullscreen))] : []), // an iPhone cannot; // the window answers, and that sets s.fullscreen
        flip('SKY LIGHTING', 'light', 'THE GROUND AND FLASH TAKE ON THE COLORS OF THE SKY'), flip('GLITCH EFFECTS', 'glitch', 'FLICKER AND TORN LINES WHERE THE CORRUPTION IS STRONG'),
        ['RESET MY SAVED DATA', () => this.askReset(1), null, false, '', 'ERASES YOUR PROGRESS. ASKS TWICE BEFORE IT DOES'], ['BACK', () => this.back()]];
      case 'reset': { const no = ['NO, KEEP MY DATA', () => this.toOptions()]; return this.resetStep === 1 ? [no, ['YES, RESET IT', () => this.askReset(2)]] : [['YES, ERASE IT ALL', () => this.eraseSave()], no]; }
      case 'pause': return [['RESUME', () => this.resume()], ...(this.versus?.state ? [] : [['LAST CHECKPOINT', () => { this.dev({ type: 'respawn' }); this.resume(); }]]), [this.versus ? 'START AGAIN' : this.run ? 'RESTART RUN' : 'RESTART LEVEL', () => this.begin()], ['OPTIONS', () => this.options()], [this.fromTool ? 'BACK TO THE TOOL' : 'QUIT TO TITLE', () => this.leave()]];
      case 'results': if (this.versus) return [['PLAY AGAIN', () => this.begin()], ['CHANGE THE GAME', () => { const g = this.game; this.toTitle('setup'); this.setup(g); }], ['QUIT TO TITLE', () => this.leave()]]; if (this.run) return [['TRY AGAIN', () => this.begin()], ['CHOOSE LEVEL', () => { const i = this.campaign.findIndex((c) => c.file === this.levelName); this.toTitle('levels'); this.menu = Math.max(0, i); }], ['QUIT TO TITLE', () => this.leave()]]; else { // the campaign only goes on. After its last level it can be played again from the first one
        const i = this.campaignIndex, on = i + 1 < this.campaign.length ? (this.unlocked(i + 1) ? [['NEXT LEVEL', () => this.playLevel(i + 1)]] : []) : [['PLAY AGAIN', () => this.playLevel(0)]]; return [...(i < 0 ? [['PLAY AGAIN', () => this.begin()]] : on), this.fromTool ? ['BACK TO THE TOOL', () => this.leave()] : ['QUIT TO TITLE', () => this.leave()]]; }
    }
    return null;
  }

  /** Whoever knows about the other players: a round with friends, or one against the computer. */
  get party() { return this.versus ?? (this.online.live ? this.online : null); }
  draw(alpha) { if (this.input.device !== this.fitFor) this.fit(); this.touch.show(this.input.device === 'touch', this.screen === 'play'); this.hits = []; this.renderer.device = this.input.device; this.paint(alpha, this.renderer); this.renderer.present(); if (this.screen === 'play') this.canvas.style.cursor = this.overlay ? '' : 'none'; else if (this.canvas.style.cursor === 'none') this.canvas.style.cursor = ''; }
  paint(alpha, r) {
    if (this.splash) { r.begin(); if (this.splash.leaving) drawTitle(this, r); this.splash.draw(r.ui); return; }
    const page = { campaign: drawCampaign, levels: drawLevels, challenge: drawChallenge, setup: drawSetup, online: drawOnline, typing: drawTyping, lobby: drawLobby, kick: drawKick }[this.screen]; if (page) { r.begin(); page(this, r); return; }
    const over = { controls: drawControls, options: drawOptions, reset: drawReset, pause: drawPause, results: this.mode === 'online' || this.versus ? (this.party?.arena ? drawTally : drawStandings) : drawResults }[this.screen];
    if (!this.world) { r.begin(); drawTitle(this, r); over?.(this, r); return; }
    r.render(this.world, alpha, { overlay: this.overlay, hud: this.screen !== 'results', card: this.screen === 'play', run: this.run, online: this.party?.scene(this.world) ?? null });
    over?.(this, r);
  }

  /** Scripted control for `ftr.mjs shot` and `ftr.mjs drive`. */
  async drive(s) {
    if (s.level) { this.level = await json(s.level); this.levelName = s.level.split('/').pop(); this.start(this.level, { name: this.levelName }); }
    if (s.replay) { const c = await json(s.replay); this.start(await json('data/levels/' + c.level), { name: c.level, start: c.start }); this.session.seed = c.seed; this.begin(c.resume); this.masks = decodeInputs(c.inputs); this.wantHash = c.hash; }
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

/** Two columns of cards with BACK below them: how far to move in the list. */
function grid(at, x, y, n) { const back = n - 1; if (at === back) return y < 0 ? -1 - (x > 0 ? 0 : 1) : y > 0 ? 1 : 0; if (x) return at % 2 ? -1 : 1; const to = at + y * 2; return to < 0 ? back - at : to >= back ? back - at : y * 2; }

window.game = new App();
window.game.boot().catch((e) => { console.error(e); document.body.textContent = 'Could not start: ' + e.message; });
