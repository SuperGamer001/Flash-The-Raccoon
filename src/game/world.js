// The whole simulation. No DOM, no clock, no Math.random: the same level and the
// same inputs always produce the same run. Cosmetics leave through `effects`.

import { Rng, rectsOverlap, clamp, TAU } from '../core/math.js';
import { Pad, BTN } from '../core/input.js';
import { flatten, buildSegments, polylineLength } from '../physics/geometry.js';
import { Mirrored } from '../physics/collision.js';
import { normalizeLevel, buildCollision, levelBounds, zoneIndexAt, corruptionAt } from './level.js';
import { createEntities, LooseVolt, prop, roleOf } from './entities.js';
import './wilds.js';
import { Camera } from './camera.js';
import { Player } from './player.js';

/** Winning sends a healing wave out of the gate: it starts and lasts this many frames. */
export const HEAL_AT = 40, HEAL_FOR = 130;

export class World {
  constructor(level, { physics, animations, start = null, seed = 1, realTime = false, resume = null }) {
    this.level = normalizeLevel(level);
    this.P = physics; this.animData = animations;
    this.seed = seed;
    this.frame = 0;
    this.rng = new Rng(seed);
    this.pad = new Pad();
    this.effects = []; this.events = []; this.popups = [];
    this.stats = { score: 0, hits: 0, deaths: 0, kills: 0 };
    this.life = 0; this.time = 0; this.realTime = realTime; // time attack: the clock does not wait for Flash to get up again
    this.finished = 0; this.god = false; this.boss = null; this.others = []; // other players a homing dash may lock onto: { x, y, hw, hh, homing }
    this.startAt = start ?? this.level.start;
    this.checkpoint = resume?.at ? { ...resume.at, time: resume.time } : null; // resume: a bookmark out of save.js
    const b = levelBounds(this.level);
    this.bounds = { x0: b.x0 - 40, y0: b.y0 - 700, x1: b.x1 + 40, y1: this.level.killY + 40 };
    this.camera = new Camera(this.bounds);
    this.rails = this.level.rails.map((r) => {
      const pts = flatten(r.points, false), segs = buildSegments(pts, false, { open: true });
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return { data: r, pts, segs, len: polylineLength(pts), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    this.killMap = this.buildKillMap();
    this.populate();
    this.player = new Player(this);
    const at = this.checkpoint ?? this.startAt; this.player.reset(at.x, at.y); if (resume) this.pickUp(resume);
    this.zone = zoneIndexAt(this.level, this.player.x);
    this.camera.snap(this.player);
  }

  /** Falling should end soon after the last thing you could have landed on, whichever way Flash falls. */
  buildKillMap() {
    const L = this.level, B = 400, x0 = this.bounds.x0, n = Math.ceil((this.bounds.x1 - x0) / B) + 1, low = new Array(n).fill(-Infinity), high = new Array(n).fill(Infinity);
    const put = (a, b, y) => { for (let i = Math.max(0, Math.floor((a - x0) / B)); i <= Math.min(n - 1, Math.floor((b - x0) / B)); i++) { low[i] = Math.max(low[i], y); high[i] = Math.min(high[i], y); } };
    for (const t of L.terrain) { const pts = t.points; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; put(Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.max(a[1], b[1])); put(Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1])); } }
    for (const r of L.rails) for (let i = 1; i < r.points.length; i++) put(r.points[i - 1][0], r.points[i][0], Math.max(r.points[i - 1][1], r.points[i][1]));
    for (const e of L.entities) if (['platform', 'crumble', 'phase', 'spring', 'fan', 'cannon', 'bumper', 'hoop', 'portal', 'toggle', 'colorblock', 'dandelion', 'geyser', 'lilypad'].includes(roleOf(e.type))) put(e.x - 200, e.x + 200 + (e.mode === 'river' ? e.range ?? 110 : 0), e.y + (e.mode === 'y' || e.mode === 'circle' ? e.range ?? 110 : 0));
    for (const e of L.entities) if (e.type === 'vine') put(e.x - 200, e.x + 200, e.y + prop(e, 'length')); else if (e.type === 'leaf') put(e.x - 300, e.x + 300, e.y + prop(e, 'drop')); else if (e.type === 'water') put(e.x - prop(e, 'width') / 2, e.x + prop(e, 'width') / 2, e.y + prop(e, 'height'));
    for (const e of L.entities) if (e.type === 'gust') { const w = prop(e, 'width') / 2; put(e.x - w, e.x + w, e.y + prop(e, 'height') / 2); }
    const line = low.map((_, i) => { let m = -Infinity; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) m = Math.max(m, low[k]); return Math.min(L.killY, m === -Infinity ? L.killY : m + 420); });
    const top = high.map((_, i) => { let m = Infinity; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) m = Math.min(m, high[k]); return Math.max(this.bounds.y0, m === Infinity ? this.bounds.y0 : m - 520); });
    return { x0, B, line, top };
  }
  killY(x) { const k = this.killMap; return k.line[Math.max(0, Math.min(k.line.length - 1, Math.floor((x - k.x0) / k.B)))]; }
  /** The same above the level, for when Flash falls up. */
  killTop(x) { const k = this.killMap; return k.top[Math.max(0, Math.min(k.top.length - 1, Math.floor((x - k.x0) / k.B)))]; }
  lost(p) { return p.grav < 0 ? p.y < this.killTop(p.x) : p.y > this.killY(p.x); }

  /** (Re)create collision and entities. Used at load and on respawn. */
  populate() {
    const { col, gates } = buildCollision(this.level);
    this.col = col; this.upside = new Mirrored(col); this.gates = gates; this.boss = null; this.color = 'cyan';
    this.entities = []; this.incoming = [];
    for (const d of this.level.entities) this.entities.push(...createEntities(this, d));
    this.voltsPlaced = this.entities.filter((e) => e.type === 'volt'); this.voltTotal ??= this.voltsPlaced.length;
  }
  /** Go on with what had been counted by then. The volts Flash already has are not lying around again. */
  pickUp(m) {
    this.time = m.time; this.player.volts = m.volts; for (const k of ['score', 'hits', 'deaths', 'kills']) this.stats[k] = m[k];
    if (m.of !== this.voltsPlaced.length) return; // the level has changed since
    for (const i of m.gone) if (this.voltsPlaced[i]) this.voltsPlaced[i].dead = true; this.entities = this.entities.filter((e) => !e.dead);
  }

  step(mask) {
    this.pad.feed(mask);
    this.frame++;
    this.effects.length = 0;
    const p = this.player, pad = this.pad;
    if (!this.finished && (this.realTime || p.mode !== 'dead')) this.time++;
    if (this.finished) { this.finished++; this.level.relief = this.level.restore * clamp((this.finished - HEAL_AT) / HEAL_FOR, 0, 1); }

    // Only what is near the screen moves, and the levels are timed around these distances. They reach well past every edge.
    // Moving solids go first so the player rides their new position.
    const cx = this.camera.cx, cy = this.camera.cy;
    const active = [];
    for (const e of this.entities) {
      if (e.always || (Math.abs(e.x - cx) < 760 + e.hw && Math.abs(e.y - cy) < 620 + e.hh)) active.push(e);
    }
    for (const e of active) { e.px = e.x; e.py = e.y; } // what stands still is drawn in one place, not between two
    for (const e of active) if (e.col) e.update(p);
    p.lookUp = p.grounded && Math.abs(p.gsp) < 0.2 ? (pad.held(BTN.UP) ? Math.max(0, p.lookUp) + 1 : pad.held(BTN.DOWN) && p.charge < 0 ? Math.min(0, p.lookUp) - 1 : 0) : 0;
    const life = this.life;
    p.update(pad);
    if (life !== this.life) return; // respawned: `active` belongs to the old world
    for (const e of active) if (!e.col && !e.dead) e.update(p);
    if (this.incoming.length) { this.entities.push(...this.incoming); this.incoming.length = 0; }
    if (active.some((e) => e.dead)) this.entities = this.entities.filter((e) => !e.dead);

    if (this.lost(p) && p.mode !== 'dead' && p.mode !== 'fly') p.hurt(p.x, { kill: true });
    if (p.x < this.bounds.x0 + 60) { p.x = this.bounds.x0 + 60; if (p.gsp < 0) p.gsp = 0; if (p.vx < 0) p.vx = 0; }
    if (p.x > this.bounds.x1 - 60) { p.x = this.bounds.x1 - 60; if (p.gsp > 0) p.gsp = 0; if (p.vx > 0) p.vx = 0; }

    this.camera.update(p);
    const z = zoneIndexAt(this.level, p.x);
    if (z !== this.zone) { this.zone = z; this.zoneT = this.frame; this.event('zone', p.x, p.y); }
    if (this.finished === HEAL_AT && this.level.restore) this.effect('heal', this.goal.x, this.goal.y);
    for (const q of this.popups) q.t++;
    this.popups = this.popups.filter((q) => q.t < 60);
  }

  get corruption() { return corruptionAt(this.level, this.player.x); }

  // ---- services for entities --------------------------------------------------

  /** Something to see, and to hear when the effect has a sound of its own or names one in opts.snd. */
  effect(type, x, y, opts) { this.effects.push({ type, x, y: this.real(y), ...opts }); }
  /** Something only to hear. */
  sound(snd, x, y, opts) { this.effects.push({ type: 'sfx', snd, x, y: this.real(y), ...opts }); }
  /** Flash reports heights from his mirrored world while gravity is turned over. */
  real(y) { return this.player?.mir < 0 ? -y : y; }
  event(type, x, y) { this.events.push({ type, frame: this.frame, x: Math.round(x), y: Math.round(this.real(y)) }); if (this.events.length > 500) this.events.shift(); }
  shake(n) { this.camera.shakeT = Math.max(this.camera.shakeT, n); }
  spawn(e) { this.incoming.push(e); }

  score(n, x, y, text) {
    this.stats.score += n;
    if (text) this.popups.push({ x, y: this.real(y), text, t: 0 });
  }

  slashHits(e) { const b = this.player.slashBox; return !!b && rectsOverlap(b, e.box); }

  shockwave(x, y, r) {
    y = this.real(y);
    for (const e of this.entities) if (e.fight && !e.dead && !e.isBoss && Math.abs(e.x - x) < r + e.hw && Math.abs(e.y - y) < 50) e.damage(this.player, 'quake');
  }

  scatterVolts(x, y, count) {
    const n = Math.min(count, 24);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / 26, v = i < 12 ? 5.4 : 3.4;
      this.spawn(new LooseVolt(this, { type: 'loosevolt', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v }));
    }
  }

  /**
   * What a homing dash locks onto: something in front of Flash, a little higher or lower at most, in range and in the clear.
   * If there are several, it is the one that gains the most time on the way ahead: far and level beats near or steep, and
   * one that leads on to the next target beats a dead end. A boss always comes first, because it holds the way out. Whatever lies
   * behind a laser or a lightning bolt that would catch him on the way does not count.
   */
  findTarget(p) {
    const { homingRange: R, homingAngle, homingSpeed: v, topSpeed } = this.P, slope = Math.tan((homingAngle * Math.PI) / 180), py = p.y * p.mir, run = clamp(Math.abs(p.vx), topSpeed, v * 0.85), ahead = [], beams = [];
    for (const e of this.entities) if ((e.homing && !e.dead) || e.bars) { const dx = (e.x - p.x) * p.facing; if (e.bars) { if (Math.abs(dx) < R * 2) beams.push(e); } else if (dx > 0 && dx < R * 2) ahead.push([e, dx]); }
    for (const e of this.others) if (e.homing) { const dx = (e.x - p.x) * p.facing; if (dx > 0 && dx < R) ahead.push([e, dx]); }
    /** Frames saved by a dash to something dx ahead and dy up or down. null when it is out of reach. hh: half its height, because hitting the edge of it is enough. */
    const gain = (dx, dy, hh) => { const d = Math.hypot(dx, dy); return d > R || Math.abs(dy) - hh > dx * slope ? null : dx / run - d / v; }, list = [];
    for (const [e, dx] of ahead) {
      const g = gain(dx, e.y - py, e.hh); if (g === null) continue; let next = 0;
      for (const [o, ox] of ahead) if (ox > dx + 40) next = Math.max(next, gain(ox - dx, o.y - e.y, o.hh) ?? 0);
      list.push([e, g + next * 0.5 + (e.isBoss ? 99 : 0)]);
    }
    for (const [e] of list.sort((a, b) => b[1] - a[1])) { const dx = e.x - p.x, dy = e.y - py, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; if (this.col.raycast(p.x, py, ux, uy, Math.max(0, d - e.hw), p, { solidOnly: true }) || (!p.overdrive && beams.some((o) => o.bars(p.x, py, ux, uy, d, v)))) continue; return e; }
    return null;
  }

  setCheckpoint(x, y) { this.checkpoint = { x, y, time: this.time }; this.event('checkpoint', x, y); }

  respawn() {
    const at = this.checkpoint ?? this.startAt;
    this.life++;
    this.populate();
    const p = this.player;
    p.col = this.col; p.loops = this.gates; p.volts = 0;
    p.reset(at.x, at.y);
    this.camera.lock = null; this.camera.snap(p);
    this.event('respawn', at.x, at.y);
  }

  finish(goal) {
    if (this.finished) return;
    this.finished = 1; this.goal = goal;
    const sec = this.time / 60, par = this.level.par;
    const bonus = Math.max(0, Math.round((par * 1.56 - sec) * 50)) + this.player.volts * 20;
    this.stats.bonus = bonus; this.stats.score += bonus; this.stats.volts = this.player.volts; this.stats.time = this.time;
    const pts = (sec < par * 0.74 ? 3 : sec < par ? 2 : sec < par * 1.4 ? 1 : 0) + (this.player.volts >= 150 ? 2 : this.player.volts >= 60 ? 1 : 0) + (this.stats.deaths === 0 ? 2 : this.stats.deaths < 3 ? 1 : 0) + (this.stats.hits === 0 ? 1 : 0);
    this.stats.rank = pts >= 7 ? 'S' : pts >= 5 ? 'A' : pts >= 3 ? 'B' : pts >= 2 ? 'C' : 'D';
    this.effect('checkpoint', goal.x, goal.y, { snd: '' });
    this.player.win();
    this.event('finish', goal.x, goal.y);
  }

  /** Developer actions go through here so recordings can replay them. */
  dev(a) {
    const p = this.player;
    if (a.type === 'teleport') { p.mode = 'free'; p.reset(a.x, a.y); this.camera.lock = null; this.camera.snap(p); }
    if (a.type === 'respawn') this.respawn();
    if (a.type === 'god') this.god = a.on;
    if (a.type === 'gravity') p.setGravity(-p.grav);
    if (a.type === 'fly') { p.grounded = false; p.rail = null; p.mode = a.on ? 'fly' : 'free'; p.vx = p.vy = p.gsp = 0; p.angle = 0; }
    if (a.type === 'give') { if (a.item === 'volts') p.volts += 50; if (a.item === 'shield') p.shield = true; if (a.item === 'overdrive') p.overdrive = 540; if (a.item === 'board') p.mountBoard(); }
  }

  /** Compact fingerprint: two identical runs must match exactly. */
  hash() {
    const p = this.player;
    return [this.frame, p.x.toFixed(4), p.y.toFixed(4), p.gsp.toFixed(4), p.vx.toFixed(4), p.vy.toFixed(4), p.volts, this.stats.score, this.entities.length].join('|');
  }
}
