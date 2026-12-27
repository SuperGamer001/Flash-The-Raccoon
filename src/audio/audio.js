// Plays the game's music and sound. Listens to world.effects like the particles do,
// so the simulation knows nothing about it.

import { RATE } from './synth.js';

/** Sound of an effect that does not name its own. */
const FX = {
  jump: 'jump', land: 'land', volt: 'volt', pop: 'pop', shieldbreak: 'shieldbreak', spring: 'spring', explode: 'explode', bigexplode: 'bigexplode', zap: 'zap', aim: 'aim', quake: 'quake',
  crumble: 'crumble', smash: 'smash', rock: 'rock', checkpoint: 'checkpoint', charge: 'charge', slash: 'slash', strike: 'strike', blast: 'cannon', bump: 'bumper', clang: 'clang', heal: 'heal', boardlost: 'boardlost', hoop: 'hoop', flip: 'flip', warp: 'warp', toggle: 'toggle',
  hoof: 'hoof', flap: 'flap', steedlost: 'squawk', sledlost: 'boardlost',
};
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // volts picked up in a row climb a scale
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const KEEP = 5; // songs held in memory

export class Audio {
  constructor({ music, sounds }) {
    this.music = music; this.sounds = sounds; this.volume = { music: 7, sound: 8 }; this.muted = false;
    this.songs = new Map(); this.sfx = {}; this.loops = {}; this.jobs = new Map(); this.id = 0; this.recent = {}; this.voices = 0; this.run = 0;
    this.want = null; this.now = null; this.rate = 1; this.cam = [320, 180];
  }

  /** Safe to call more than once. Nothing makes a sound before this. */
  start() {
    if (this.ctx) return this.ready;
    const c = (this.ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' })), gain = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
    this.out = gain(); this.meter = c.createAnalyser(); this.meter.fftSize = 2048;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 8; limit.knee.value = 6; limit.attack.value = 0.003; limit.release.value = 0.16;
    this.out.connect(limit).connect(this.meter).connect(c.destination);
    this.musicBus = gain(0); this.duckBus = gain(); this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 20000; this.tone.Q.value = 0.4;
    this.tone.connect(this.duckBus).connect(this.musicBus).connect(this.out);
    this.soundBus = gain(0); this.soundBus.connect(this.out);
    // corruption makes the tape run unevenly
    this.wow = c.createOscillator(); this.wow.frequency.value = 0.37; this.wowDepth = gain(0); this.wow.connect(this.wowDepth); this.wow.start();
    this.workers = [0, 1].map(() => { const w = new Worker(new URL('./audio-worker.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = (e) => { w.busy--; const f = this.jobs.get(e.data.id); this.jobs.delete(e.data.id); f?.(e.data); }; w.onerror = (e) => console.error('audio worker: ' + e.message); return w; });
    this.applyVolume();
    const go = () => { if (c.state !== 'running') c.resume().catch(() => {}); }; for (const t of ['keydown', 'pointerdown', 'pointerup', 'touchend']) addEventListener(t, go, true); // a phone only allows sound once a finger is lifted, and may take it away again, for a call
    return (this.ready = this.renderSounds());
  }
  job(msg) { const w = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a)), id = ++this.id; w.busy++; return new Promise((ok) => { this.jobs.set(id, ok); w.postMessage({ id, ...msg }); }); }
  async renderSounds(names = Object.keys(this.sounds)) {
    const r = await this.job({ sounds: Object.fromEntries(names.map((n) => [n, this.sounds[n]])) });
    for (const [k, x] of Object.entries(r.sounds)) { const b = this.ctx.createBuffer(1, x.length, RATE); b.copyToChannel(x, 0); this.sfx[k] = b; }
  }

  /** Silent while nobody is looking. Phones keep playing in a pocket otherwise. */
  sleep(on) { if (this.ctx) (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }

  applyVolume() {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = (n) => (this.muted ? 0 : (n / 10) ** 1.6);
    this.musicBus.gain.setTargetAtTime(v(this.volume.music) * 0.95, t, 0.03); this.soundBus.gain.setTargetAtTime(v(this.volume.sound) * 1.1, t, 0.03);
  }

  // ---- music --------------------------------------------------------------------

  /** Get a song ready without playing it. */
  prepare(name) {
    if (!this.ctx || !this.music[name]) return null;
    let s = this.songs.get(name);
    if (!s) {
      s = this.job({ song: name, music: this.music }).then((r) => { const b = this.ctx.createBuffer(2, r.L.length, RATE); b.copyToChannel(r.L, 0); b.copyToChannel(r.R, 1); return { buffer: b, start: r.loopStart, end: r.loopEnd }; });
      for (const k of this.songs.keys()) { if (this.songs.size < KEEP) break; if (k !== this.want && k !== this.now?.name) this.songs.delete(k); }
    } else this.songs.delete(name); // re-insert as the most recent
    this.songs.set(name, s); return s;
  }
  /** Forget rendered versions, after the song data changed. */
  forget(name) { if (name) this.songs.delete(name); else this.songs.clear(); }

  /** Switch songs. Asking for the one already playing does nothing. */
  async play_(name, fade) {
    const s = await this.prepare(name); if (this.want !== name || !s) return;
    this.stopSong(fade); const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), once = this.music[name].once; src.buffer = s.buffer;
    if (!once) { src.loop = true; src.loopStart = s.start; src.loopEnd = s.end; }
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + Math.min(0.5, fade * 0.4)); src.connect(g).connect(this.tone); this.wowDepth.connect(src.detune); src.playbackRate.value = this.rate;
    src.start(); this.now = { name, src, g, at: c.currentTime };
    if (once) src.onended = () => { if (this.now?.src === src) { this.now = null; if (this.want === name) this.song('title', 2); } };
  }
  song(name, fade = 0.9) { if (!this.ctx || name === this.want) return; this.want = name; if (name && this.music[name]) this.play_(name, fade); else this.stopSong(fade); }
  stopSong(fade = 0.5) { const n = this.now; if (!n) return; this.now = null; const t = this.ctx.currentTime; n.src.onended = null; n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, fade / 3); n.src.stop(t + fade * 1.6); }
  duck(level) { if (!this.ctx || this.ducked === level) return; this.ducked = level; this.duckBus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.12); }

  /** Which song belongs to this moment of a level. */
  static songFor(w) {
    if (w.finished) return 'clear';
    if (w.boss) return w.boss.state === 'dying' ? null : w.boss.song;
    return w.level.zones[w.zone]?.music || w.level.music || null;
  }
  static songsIn(level) { return [...new Set([level.zones[0]?.music || level.music, ...level.zones.map((z) => z.music), 'clear'].filter(Boolean))]; }

  // ---- sound --------------------------------------------------------------------

  play(name, { x = null, y = 0, gain = 1, rate = 1 } = {}) {
    const b = this.sfx[name]; if (!b || this.muted || !this.volume.sound) return;
    const c = this.ctx, t = c.currentTime, dx = x == null ? 0 : x - this.cam[0], d = x == null ? 0 : Math.hypot(dx, (y - this.cam[1]) * 1.2);
    if (d > 1000 || t - (this.recent[name] ?? -1) < 0.035 || this.voices > 28) return;
    this.recent[name] = t;
    if (name === 'volt') { this.run = t - (this.lastVolt ?? -9) < 0.55 ? Math.min(this.run + 1, LADDER.length - 1) : 0; this.lastVolt = t; rate *= 2 ** (LADDER[this.run] / 12); }
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = this.sounds[name].gain * gain * clamp(1.25 - d / 800, 0, 1); p.pan.value = clamp(dx / 460, -0.8, 0.8);
    s.connect(g).connect(p).connect(this.soundBus); this.voices++; s.onended = () => { this.voices--; }; s.start();
  }

  /** A held sound: gain 0 leaves it running silently. */
  loop(name, gain, rate = 1) {
    if (!this.ctx) return; let l = this.loops[name];
    if (!l) { if (gain <= 0 || !this.sfx['loop_' + name]) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.sfx['loop_' + name]; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.soundBus); s.start(); l = this.loops[name] = { s, g, v: 0 }; }
    const v = gain * this.sounds['loop_' + name].gain; if (Math.abs(v - l.v) > 0.004 || (v === 0 && l.v)) { l.v = v; l.g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.06); }
    if (v) l.s.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.08);
  }
  quiet() { for (const k of Object.keys(this.loops)) this.loop(k, 0); }

  /** Once per simulation step. */
  consume(w) {
    if (!this.ctx) return;
    this.cam = [w.camera.cx, w.camera.cy];
    for (const e of w.effects) { const n = e.snd ?? FX[e.type]; if (n) this.play(n, { x: e.x, y: e.y }); }
  }
  /** Once per simulation step: music, held sounds and the state of the city. */
  follow(w, { rain = 0 } = {}) {
    if (!this.ctx) return;
    const p = w.player, sp = Math.hypot(p.x - p.px, p.y - p.py), alive = p.mode !== 'dead' && p.mode !== 'held', c = w.corruption, t = this.ctx.currentTime, tide = w.entities.find((e) => e.type === 'tide' && e.active && !e.over);
    this.song(Audio.songFor(w), w.boss || w.finished ? 0.35 : 1.4);
    if (Math.abs(c - (this.c ?? -1)) > 0.004) { this.c = c; this.tone.frequency.setTargetAtTime(20000 * (1 - c) ** 1.5, t, 0.3); this.wowDepth.gain.setTargetAtTime(c * 38, t, 0.3); }
    this.loop('grind', p.mode === 'grind' ? 0.45 + Math.abs(p.gsp) / 40 : 0, 0.75 + Math.abs(p.gsp) / 34);
    this.loop('wind', alive ? clamp((sp - 8) / 16, 0, 1.2) : 0, 0.7 + sp / 30);
    this.loop('sled', p.sled ? (p.grounded ? clamp(sp / 14, 0.25, 1.1) : 0.12) : 0, 0.7 + sp / 34);
    this.loop('board', p.board && !p.steed && !p.sled ? 0.8 : 0, 0.8 + sp / 28);
    this.loop('overdrive', alive && p.overdrive > 0 && !w.finished ? Math.min(1, p.overdrive / 60) : 0); // the music keeps its pitch: a shimmer on top of it is enough
    this.loop('updraft', p.updraft > 0 ? 1 : 0, 0.9 + sp / 40);
    this.loop('tide', tide ? clamp(1.3 - (p.x - tide.wall) / 900, 0.15, 1.2) : 0);
    this.loop('rain', rain);
  }

  /** Loudness of what is playing right now, 0 to 1. For the Sound Room and for automated checks. */
  level() { if (!this.ctx) return 0; const a = (this.buf ??= new Float32Array(2048)); this.meter.getFloatTimeDomainData(a); let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); }
}
