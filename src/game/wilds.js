// What lives, grows and gets in the way on the planet's ground. Works like entities.js:
// every class carries the `def` that the Level Editor reads. `role` names the city object
// something stands in for, such as the campfire that is a checkpoint.

import { clamp, approach, rectsOverlap, TAU } from '../core/math.js';
import { BTN } from '../core/input.js';
import { REGISTRY, define, num, pick, Entity, Solid, Hazard, Enemy, Shot, Wave, Boss, bossProps, walkProps, patrol, settle, slab, prop } from './entities.js';

const wild = (type, def, cls) => define(type, { wild: true, ...def }, cls), city = (type) => REGISTRY[type], like = (type) => REGISTRY[type].def.props;
const G = 0.33; // the pull on everything out here, the same as on Flash

// ---------------------------------------------------------------- pickups and flow

wild('pod', { label: 'Seed pod', group: 'Pickups', role: 'capsule', w: 40, h: 40, props: like('capsule') }, class extends city('capsule') {});
wild('campfire', { label: 'Campfire (checkpoint)', group: 'Flow', role: 'checkpoint', w: 44, h: 40 }, class extends city('checkpoint') {});
wild('stonearch', { label: 'Stone arch (goal)', group: 'Flow', role: 'goal', w: 110, h: 140 }, class extends city('goal') {});
wild('trailsign', { label: 'Trail sign', group: 'Flow', role: 'sign', w: 36, h: 44, props: like('sign') }, class extends city('sign') {});

// ---------------------------------------------------------------- movement

wild('mushroom', {
  label: 'Bounce mushroom', group: 'Movement', role: 'spring', w: 56, h: 36,
  props: { angle: num('Angle', 0, -180, 180, 15), power: num('Power', 13, 6, 30, 0.5) },
}, class extends city('spring') {
  constructor(w, d) { super(w, d); this.hw = 26; this.hh = 20; this.snd = 'boing'; this.x += Math.sin(this.a) * 16; this.y -= Math.cos(this.a) * 16; }
  /** A ground pound squeezes it flat, and it throws a third harder. */
  strength(p) { return this.get('power') * (p.pound > 0 || p.poundLand === this.w.frame ? 1.33 : 1); }
});

/** A pendulum. Flash catches it out of the air, pumps with left and right, and jumps off with the speed of the swing. */
wild('vine', {
  label: 'Swinging vine', group: 'Movement', w: 30, h: 200,
  props: { length: num('Length', 200, 80, 460, 10), swing: num('Swing (degrees)', 40, 0, 65, 5), phase: num('Phase', 0, 0, 1, 0.05) },
}, class extends Entity {
  constructor(w, d) {
    super(w, d); this.len = this.get('length'); this.k = G / this.len; this.grip = this.len; this.homing = true; this.cool = 0; this.held = false; this.hw = 16; this.hh = 16;
    const A = this.amp = (this.get('swing') * Math.PI) / 180, f = this.get('phase') * TAU; this.a = A * Math.sin(f); this.va = A * Math.sqrt(this.k) * Math.cos(f); this.place();
  }
  place() { this.x = this.d.x + Math.sin(this.a) * this.len; this.y = this.d.y + Math.cos(this.a) * this.len; }
  /** Where Flash holds on: it starts where he caught the vine and slides down to its end. */
  get hand() { return [this.d.x + Math.sin(this.a) * this.grip, this.d.y + Math.cos(this.a) * this.grip]; }
  update(p) {
    this.t++; if (this.cool > 0) this.cool--; this.homing = !this.held && this.cool === 0;
    this.va -= this.k * Math.sin(this.a);
    if (this.held && p.hang !== this) this.held = false;
    if (this.held) {
      const ix = this.w.pad.x; this.va = (this.va + (ix * 0.075 * Math.cos(this.a)) / this.len) * 0.9985; this.a += this.va;
      if (Math.abs(this.a) > 1.22) { this.a = 1.22 * Math.sign(this.a); this.va = 0; }
      this.grip = Math.min(this.len, this.grip + 3); this.place(); this.carry(p); if (Math.abs(this.va) > 0.004) p.facing = Math.sign(this.va);
      if (this.w.pad.pressed(BTN.JUMP)) this.release(p, this.w.pad.held(BTN.DOWN));
      return;
    }
    // left alone it settles into its own steady swing
    const e = (this.va * this.va) / 2 + this.k * (1 - Math.cos(this.a)), want = this.k * (1 - Math.cos(this.amp)); this.va *= e > want ? 0.99 : 1.004; this.a += this.va; this.place();
    if (this.cool > 0 || !p.canAct || p.grounded || p.board) return;
    const s = Math.sin(this.a), c = Math.cos(this.a), at = clamp((p.x - this.d.x) * s + (p.y - 26 - this.d.y) * c, this.len * 0.4, this.len), hx = this.d.x + s * at, hy = this.d.y + c * at;
    if (Math.hypot(p.x - hx, p.y - 14 - hy) > 34) return;
    const vx = p.vx; p.launch(0, 0); p.setBall(false); p.mode = 'held'; p.hang = this; this.held = true; this.grip = at; p.loopState.clear();
    this.va = clamp(this.va * 0.5 + (vx * c) / this.len, -0.075, 0.075); this.carry(p); p.px = p.x; p.py = p.y; this.w.effect('leaves', hx, hy, { snd: 'creak' });
  }
  carry(p) { const [x, y] = this.hand; p.x = x + Math.sin(this.a) * 44; p.y = y + Math.cos(this.a) * 44; p.hangAngle = -this.a; }
  release(p, drop) {
    const v = this.va * this.grip; this.held = false; this.cool = 34; p.hang = null; p.mode = 'free';
    p.launch(drop ? 0 : v * Math.cos(this.a) * 1.2 + this.w.pad.x * 2.4, drop ? 1 : Math.min(0, -v * Math.sin(this.a)) - 7.6); p.launched = 30; p.setBall(!drop); if (!drop) this.w.effect('jump', p.x, p.y + p.hr);
  }
});

wild('dandelion', { label: 'Dandelion glider', group: 'Movement', w: 44, h: 64, props: { time: num('Flight (frames)', 420, 60, 1800, 30) } }, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = 20; this.hh = 24; this.homing = true; this.gone = 0; }
  update(p) {
    this.t++; if (this.gone > 0) { this.gone--; this.homing = this.gone === 0; return; }
    if (!p.canAct || p.grounded || p.board || p.drift > 0 || !(this.touches(p) || this.passed(p, 28))) return;
    const vx = clamp(p.vx, -8, 8); p.launch(vx, -2.5); p.vx = vx; p.launched = 0; p.drift = this.get('time'); this.gone = 260; this.homing = false; this.w.effect('fluff', this.x, this.y, { snd: 'puff' });
  }
});

wild('geyser', {
  label: 'Geyser', group: 'Movement', w: 80, h: 24,
  props: { width: num('Width', 80, 40, 300, 10), height: num('Height', 360, 60, 1200, 20), power: num('Lift', 9, 3, 16, 0.5), on: num('Spouts for (frames)', 120, 20, 900, 5), off: num('Rests for (frames)', 110, 0, 900, 5), offset: num('Offset', 0, 0, 1800, 5) },
}, class extends city('fan') {
  constructor(w, d) { super(w, d); this.hw = 40; this.level = 0; this.time(); }
  time() { const on = this.get('on'), c = Math.max(1, on + this.get('off')), k = (this.w.frame + this.get('offset')) % c; this.live = k < on; this.warn = !this.live && c - k < 45; return k; }
  update(p) {
    if (this.time() === 0) { this.w.effect('spout', this.x, this.y); this.w.sound('geyser', this.x, this.y); }
    this.level = approach(this.level, this.live ? 1 : 0, this.live ? 0.07 : 0.04);
    if (this.live) super.update(p); else this.t++;
  }
});

/**
 * Rivers and lakes. Slow, Flash swims: he floats up by himself, dives with down and leaps out with jump.
 * At a run the surface carries him, for as long as he keeps the speed up.
 */
wild('water', {
  label: 'Water', group: 'Movement', w: 400, h: 120,
  props: { width: num('Width', 500, 64, 8000, 16), height: num('Depth', 200, 30, 1600, 10), flow: num('Current', 0, -5, 5, 0.5) },
}, class extends Solid {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = this.get('height'); this.inside = false; this.fast = false; this.attach(slab(this.hw * 2, 20, true)); this.col.enabled = false; }
  get box() { return { x: this.x - this.hw, y: this.y, w: this.hw * 2, h: this.get('height') }; }
  update(p) {
    this.t++; const near = Math.abs(p.x - this.x) < this.hw + 6, feet = p.y + p.hr, on = p.grounded && p.ground?.owner === this.col, v = Math.abs(p.grounded ? p.gsp : p.vx), pad = this.w.pad;
    this.fast = this.col.enabled = near && p.grav > 0 && p.mode === 'free' && p.pound === 0 && p.drift === 0 && !pad.held(BTN.DOWN) && (on ? v > 5.6 : v > 7.2 && feet < this.y + 14);
    if (on && this.fast) { p.gsp *= 0.9985; if (this.t % 2 === 0) this.w.effect('spray', p.x - p.facing * 8, this.y, { dir: p.facing, v }); if (this.t % 7 === 0) this.w.sound('skim', p.x, this.y); this.inside = false; return; }
    const wet = near && p.grav > 0 && (p.mode === 'free' || p.mode === 'hurt') && p.y > this.y - 10 && p.y < this.y + this.get('height') + 10 && !this.fast;
    if (!wet) { if (this.inside && p.vy < -4) this.w.effect('splash', p.x, this.y, { v: 3 }); this.inside = false; return; }
    if (!this.inside) { this.inside = true; this.w.effect('splash', p.x, this.y, { v: clamp(Math.abs(p.vy), 2, 12), snd: 'splash' }); if (p.pound === 0) p.vy *= 0.5; else { p.pound = 0; p.vy = 6; } p.dashTime = 0; }
    if (p.homing > 0) return;
    if (p.mode === 'hurt' && p.vy > -1.5) p.mode = 'free'; // there is no ground here to land on
    if (p.board) p.bail();
    if (p.grounded) { if (p.y - p.hr < this.y - 6) { if (Math.abs(p.gsp) > 4) p.gsp = approach(p.gsp, Math.sign(p.gsp) * 4, 0.25); return; } p.leaveGround(); p.vy = -1.4; } // shallow enough to wade
    p.swim = 3; p.launched = 0; p.tumble = false; p.updraft = 0; p.doubleUsed = false; p.dashUsed = false; if (p.vy > -3) p.jumping = false; if (p.ball && p.charge < 0) p.setBall(false);
    const rest = this.y + 8, dive = pad.held(BTN.DOWN) && p.mode === 'free';
    p.vy = (p.vy - G + (dive ? 0.2 : clamp((rest - p.y) * 0.012, -0.24, 0.24))) * (p.vy < -5 ? 0.97 : 0.93); p.vx = p.vx * (Math.abs(p.vx) > 5 ? 0.95 : 0.99) + this.get('flow') * 0.03;
    if (!dive && p.y < rest + 16) p.coyote = 3; // from the surface a jump is a full jump
    if (Math.abs(p.vx) > 1.5 && this.t % 26 === 0) this.w.effect('ripple', p.x, this.y, { snd: 'stroke' });
  }
});

wild('strider', { label: 'Strider (running bird)', group: 'Movement', role: 'board', w: 60, h: 60 }, class extends city('board') {
  constructor(w, d) { super(w, d); this.hw = 46; this.hh = 26; this.reach = 300; } // higher than a double jump: whoever flies over the bird lands on its back
  update(p) { this.t++; if (this.cool > 0) this.cool--; if (this.cool === 0 && p.mode === 'free' && !p.board && this.touches(p)) { p.mountBoard(true); this.cool = 180; this.w.score(0, this.x, this.y - 50, 'STRIDER'); } }
});
wild('nest', { label: 'Strider nest (ride ends)', group: 'Movement', role: 'board_end', w: 70, h: 30 }, class extends city('board_end') {});

// ---------------------------------------------------------------- platforms

wild('raft', {
  label: 'Log raft', group: 'Platforms', role: 'platform', w: 110, h: 18,
  props: { ...like('platform'), width: num('Width', 110, 40, 400, 8), mode: pick('Motion', 'still', ['still', 'x', 'y', 'circle', 'ferry', 'river']) },
}, class extends city('platform') {
  at(f) {
    if (this.get('mode') !== 'river') return super.at(f);
    const k = (f / this.get('period') + this.get('phase')) % 1; this.k = k; return [this.d.x + this.get('range') * k, this.d.y + Math.sin(f * 0.05 + this.d.x) * 2];
  }
  /** On a river it drifts to the end of its range, sinks away and comes back at the start. */
  update() { super.update(); if (this.k !== undefined) { this.vis = clamp(Math.min(this.k, 1 - this.k) * 22, 0, 1); this.col.enabled = this.vis > 0.5; if (!this.col.enabled) { this.col.dx = this.col.dy = 0; } if (this.vis < 0.05) { this.px = this.x; this.py = this.y; } } }
});

wild('lilypad', { label: 'Lily pad', group: 'Platforms', w: 90, h: 14, props: { width: num('Width', 90, 40, 240, 8), hold: num('Floats for (frames)', 70, 10, 400, 5) } }, class extends Solid {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = 10; this.sink = 0; this.attach(slab(this.hw * 2, 14, true)); }
  update() {
    this.t++; const step = 44 / this.get('hold'); this.sink = this.ridden ? Math.min(46, this.sink + step) : Math.max(0, this.sink - 0.7);
    this.col.enabled = this.sink < 44; this.y = this.d.y + this.sink; this.sync();
  }
});

/** A leaf as big as a boat. It lets go when Flash lands on it, and rocks down from side to side. */
wild('leaf', {
  label: 'Drifting leaf', group: 'Platforms', w: 130, h: 18,
  props: { width: num('Width', 130, 60, 300, 8), drop: num('Drifts down', 500, 40, 3000, 20), sway: num('Sway', 110, 0, 500, 10), speed: num('Speed', 2.4, 0.5, 6, 0.1) },
}, class extends Solid {
  constructor(w, d) { super(w, d); this.always = true; this.hw = this.get('width') / 2; this.hh = 10; this.s = 0; this.vis = 1; this.v = 0; this.lean = 0; this.state = 'wait'; this.attach(slab(this.hw * 2, 16, true)); }
  go(s) { this.state = s; this.t = 0; }
  update() {
    this.t++; const drop = this.get('drop');
    if (this.state === 'wait') { this.vis = Math.min(1, this.vis + 0.05); this.col.enabled = this.vis > 0.5; this.lean = Math.sin(this.w.frame * 0.03 + this.d.x) * 0.05; if (this.ridden) { this.go('fall'); this.w.effect('leaves', this.x, this.y, { snd: 'rustle' }); } }
    else if (this.state === 'fall') {
      this.v = approach(this.v, this.get('speed'), 0.05); this.s = Math.min(drop, this.s + this.v); const u = (this.s / 260) * Math.PI, fade = Math.min(1, (drop - this.s) / 60);
      this.x = this.d.x + Math.sin(u) * this.get('sway'); this.y = this.d.y + this.s; this.lean = Math.cos(u) * 0.16 * fade; if (this.s >= drop) this.go('rest');
    } else { this.lean = approach(this.lean, 0, 0.01); if (this.t > 70 && !this.ridden || this.t > 200) { this.vis -= 0.04; this.col.enabled = this.vis > 0.5; if (this.vis <= 0) { this.vis = 0; this.s = this.v = 0; this.x = this.px = this.d.x; this.y = this.py = this.d.y; this.col.x = this.x; this.col.y = this.y; this.go('wait'); } } }
    this.sync();
  }
});

wild('ledge', { label: 'Loose ledge', group: 'Platforms', role: 'crumble', w: 90, h: 24, props: { ...like('crumble'), width: num('Width', 90, 32, 320, 8) } }, class extends city('crumble') {});
wild('rockwall', { label: 'Cracked rock', group: 'Platforms', role: 'breakable', w: 60, h: 96, props: { ...like('breakable'), width: num('Width', 60, 24, 300, 8) } }, class extends city('breakable') {});

// ---------------------------------------------------------------- hazards

wild('thorns', { label: 'Thorns', group: 'Hazards', role: 'spikes', w: 80, h: 24, props: { ...like('spikes'), width: num('Width', 80, 16, 640, 16) } }, class extends city('spikes') {});

wild('mud', { label: 'Mud', group: 'Hazards', w: 200, h: 16, props: { width: num('Width', 240, 32, 2000, 16) } }, class extends Hazard {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = 16; }
  /** Grabs the feet of a runner. A roll slides through, a jump goes over. */
  update(p) {
    this.t++; if (!p.grounded || p.mode !== 'free' || Math.abs(p.x - this.x) > this.hw || Math.abs(p.y + p.hr - this.y) > 30) return;
    if (p.board) return; // a ride skims over it
    if (p.ball) p.gsp *= 0.985; else if (Math.abs(p.gsp) > 2.6) p.gsp = approach(p.gsp, Math.sign(p.gsp) * 2.6, 0.55);
    if (Math.abs(p.gsp) > 1 && this.t % 9 === 0) this.w.effect('mud', p.x, p.y + p.hr, { snd: 'squelch' }); p.mud = 4;
  }
});

/** A rock that follows the ground downhill until it meets a wall, a hard hit, or the end of its way. */
export class Roller extends Hazard {
  constructor(w, d) { super(w, d); this.type = 'roller'; this.dir = d.dir; this.v = d.speed; this.vx = d.dir * d.speed; this.vy = d.vy ?? 0; this.left = d.range; this.r = d.r ?? 24; this.hw = this.hh = this.r; this.turn = 0; this.look = d.look ?? 'rock'; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; const col = this.w.col, r = this.r;
    this.vy += G; this.x += this.vx; this.y += this.vy; this.left -= Math.abs(this.vx); this.turn += this.vx / r;
    const h = this.vy >= 0 && col.raycast(this.x, this.y - r - Math.abs(this.vx), 0, 1, r * 2 + Math.abs(this.vx) + 12, null);
    if (h && h.y - r <= this.y + 12) { if (this.vy > 5) this.w.effect('rock', this.x, h.y - 4); this.y = h.y - r; this.vy = 0; this.vx = this.dir * clamp(this.vx * this.dir + Math.sin(h.angle) * this.dir * 0.13 + (this.vx * this.dir < this.v ? 0.05 : -0.02), this.v * 0.5, 11); }
    const wall = col.raycast(this.x, this.y, this.dir, 0, r + 4, null, { solidOnly: true });
    if ((wall && Math.abs(wall.seg.nx) > 0.8) || this.left <= 0 || this.y > this.w.killY(this.x)) { this.break(); return; }
    if (Math.hypot(p.x - this.x, p.y - this.y) > r + p.hr * 0.7 || !p.canAct) return;
    if (p.attacking || p.plowing) { this.break(); this.w.score(50, this.x, this.y - 20, '50'); if (!p.grounded && !p.board) p.bounce(); } else p.hurt(this.x);
  }
  break() { this.remove(); if (this.look === 'snow') this.w.effect('snow', this.x, this.y, { snd: 'powder' }); else this.w.effect('rubble', this.x, this.y, { snd: 'rock' }); }
}

wild('boulder', {
  label: 'Rolling boulders', group: 'Hazards', w: 60, h: 60,
  props: { dir: pick('Rolls', -1, [-1, 1]), speed: num('Speed', 4, 1, 9, 0.5), period: num('Period (frames)', 190, 60, 900, 10), range: num('Distance', 1500, 100, 6000, 50), offset: num('Offset', 0, 0, 1800, 5), look: pick('Made of', 'rock', ['rock', 'snow']) },
}, class extends Hazard {
  constructor(w, d) { super(w, d); this.hw = this.hh = 26; }
  get next() { const c = this.get('period'); return c - ((this.w.frame + this.get('offset')) % c); }
  update() { this.t++; if (this.next === 30) this.w.sound('rumble', this.x, this.y); if (this.next === 1) this.w.spawn(new Roller(this.w, { type: 'roller', x: this.x, y: this.y, dir: +this.get('dir'), speed: this.get('speed'), range: this.get('range'), look: this.get('look') })); }
});

wild('chestnuts', { label: 'Falling chestnuts', group: 'Hazards', role: 'meteor', w: 200, h: 24, props: like('meteor') }, class extends city('meteor') {});

// ---------------------------------------------------------------- beasts

wild('boar', { label: 'Boar', group: 'Enemies', w: 64, h: 44, props: walkProps }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 25; this.hh = 18; this.points = 200; this.state = 'walk'; settle(this); }
  go(s) { this.state = s; this.t = 0; }
  stagger(n) { this.go('dazed'); this.t = 90 - n; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; if (this.reeling(p)) return; const ahead = (p.x - this.x) * this.dir > 0;
    if (this.state === 'walk') { patrol(this, 0.8); if (this.t > 40 && this.sees(p, 320, 80)) { if (!ahead) this.dir *= -1; this.go('wind'); this.w.sound('snort', this.x, this.y); } }
    else if (this.state === 'wind') { if (this.t > 34) this.go('charge'); }
    else if (this.state === 'charge') {
      const wall = this.w.col.raycast(this.x, this.y, this.dir, 0, this.hw + 10, null, { solidOnly: true });
      if (wall && Math.abs(wall.seg.nx) > 0.75) { this.w.shake(4); this.w.effect('rubble', this.x + this.dir * this.hw, this.y, { snd: 'rock' }); this.go('dazed'); }
      else if (!patrol(this, 6) || this.t > 80) this.go('walk'); else if (this.t % 6 === 0) this.w.effect('dust', this.x - this.dir * 20, this.y + this.hh);
    } else if (this.t > 90) this.go('walk');
    this.fight(p);
  }
  /** Tusks first: while it charges, only a hit from above or behind counts. */
  vulnerable(p) { return this.state !== 'charge' || (p.x - this.x) * this.dir < 0 || p.y + p.hr < this.y + 4 || p.overdrive > 0; }
});

wild('quillback', { label: 'Quillback', group: 'Enemies', w: 48, h: 36, props: { ...walkProps, calm: num('Calm for (frames)', 130, 20, 600, 5), up: num('Bristles for (frames)', 80, 20, 600, 5), offset: num('Offset', 0, 0, 1200, 5) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 20; this.hh = 14; this.points = 200; settle(this); }
  stagger() { this.up = this.warn = false; }
  /** Quills down it is harmless to jump on. It shivers before they go up, and throws a few of them forward. */
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; if (this.reeling(p)) return; const calm = this.get('calm'), k = (this.w.frame + this.get('offset')) % (calm + this.get('up')); this.up = k >= calm; this.warn = !this.up && calm - k < 30; this.homing = !this.up;
    if (this.up || this.warn) { if (this.sees(p, 400)) this.dir = Math.sign(p.x - this.x) || this.dir; } else patrol(this, 0.7);
    if (k === calm + 6 && this.sees(p, 360)) { for (const a of [0.12, 0.5, 0.95]) this.shoot(this.dir > 0 ? -a : -Math.PI + a, 4.4, 'quill'); this.w.sound('bolt', this.x, this.y); }
    this.fight(p);
  }
  vulnerable(p) { return !this.up || p.overdrive > 0; }
});

wild('toad', { label: 'Mudhopper toad', group: 'Enemies', w: 44, h: 34, props: { ...walkProps, hop: num('Hop height', 7, 4, 12, 0.5) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 18; this.hh = 14; this.points = 150; this.state = 'sit'; this.vx = this.vy = 0; this.t = Math.abs(d.x | 0) % 40; settle(this); }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; const col = this.w.col;
    if (this.state === 'sit') {
      if (this.sees(p, 420)) this.dir = Math.sign(p.x - this.x) || this.dir;
      if (this.t > 62) {
        const vy = this.get('hop'), far = 3 * ((2 * vy) / G), land = col.raycast(this.x + this.dir * far, this.y - 120, 0, 1, 260, null); if (!land) this.dir *= -1;
        this.vx = this.dir * 3; this.vy = -vy; this.state = 'hop'; this.angle = 0; this.w.sound('croak', this.x, this.y);
      }
    } else {
      this.vy += G; this.x += this.vx; this.y += this.vy;
      if (col.raycast(this.x, this.y, this.dir, 0, this.hw, null, { solidOnly: true })) { this.x = this.px; this.vx = 0; }
      const h = this.vy > 0 && col.raycast(this.x, this.y - 10, 0, 1, this.hh + 10 + this.vy, null); if (h) { this.y = h.y - this.hh; this.angle = h.angle; this.state = 'sit'; this.t = 0; this.w.effect('dust', this.x, h.y); }
      if (this.y > this.w.killY(this.x)) this.remove();
    }
    this.fight(p);
  }
});

wild('wasp', { label: 'Needlewing', group: 'Enemies', w: 48, h: 40, props: { mood: pick('Mood', 'angry', ['angry', 'calm']), range: num('Hover range', 40, 0, 400, 10) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 16; this.hh = 14; this.points = 150; this.state = 'hover'; this.t = 0; this.f = 0; this.vx = this.vy = 0; }
  go(s) { this.state = s; this.t = 0; }
  update(p) {
    this.t++; this.f++; this.px = this.x; this.py = this.y; const hx = this.d.x + Math.sin(this.f * 0.024) * this.get('range'), hy = this.d.y + Math.sin(this.f * 0.07) * 9;
    if (this.state === 'hover') { this.x = approach(this.x, hx, 3); this.y = approach(this.y, hy, 3); if (p.x !== this.x) this.dir = Math.sign(p.x - this.x); if (this.get('mood') === 'angry' && this.t > 70 && this.sees(p, 300, 240)) { this.go('aim'); this.w.sound('buzz', this.x, this.y); } }
    else if (this.state === 'aim') { this.x -= this.dir * 0.7; if (this.t === 26) { const a = Math.atan2(p.y - this.y, p.x - this.x); this.vx = Math.cos(a) * 7.2; this.vy = Math.sin(a) * 7.2; this.a = a; this.go('sting'); } }
    else if (this.state === 'sting') { this.x += this.vx; this.y += this.vy; if (this.t > 44 || this.w.col.isInside(this.x + this.vx * 2, this.y + this.vy * 2 + 8, null)) this.go('back'); }
    else { const dx = hx - this.x, dy = hy - this.y, l = Math.hypot(dx, dy) || 1, v = Math.min(3.2, l); this.x += (dx / l) * v; this.y += (dy / l) * v; this.dir = Math.sign(dx) || this.dir; if (l < 8) this.go('hover'); }
    this.fight(p);
  }
});

/** The first hit sends it into its shell. The next one kicks the shell, which knocks over every beast and cracked rock in its way. */
wild('shellback', { label: 'Shellback', group: 'Enemies', w: 52, h: 36, props: walkProps }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 21; this.hh = 15; this.points = 200; this.state = 'walk'; this.v = 0; settle(this); }
  go(s) { this.state = s; this.t = 0; this.homing = s === 'walk'; }
  kick(p, dir) { this.dir = dir || p.facing; this.v = clamp(Math.abs(p.vx || p.gsp) + 3, 9, 14); this.go('slide'); this.flash = 14; this.w.effect('bump', this.x, this.y, { snd: 'shell' }); this.w.score(50, this.x, this.y - 20, '50'); }
  damage(p, how) {
    if (this.flash > 0) return false; if (how === 'body' && !p.grounded) p.bounce(p.vy > 0 || p.homing ? undefined : 3);
    if (this.state === 'shell') this.kick(p, Math.sign(this.x - p.x)); else { this.go('shell'); this.flash = 16; this.w.effect('clang', this.x, this.y); if (p.grounded && how === 'body') p.gsp *= -0.4; }
    return false;
  }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; if (this.flash > 0) this.flash--;
    if (this.state === 'walk') { patrol(this, 0.5); this.flash++; this.fight(p); return; }
    if (this.trampled(p)) return;
    if (this.w.slashHits(this)) { this.damage(p, 'slash'); return; }
    if (this.state === 'shell') { if (p.canAct && this.flash === 0 && this.touches(p)) { const dir = Math.sign(this.x - p.x); if (!p.grounded) p.bounce(6); this.kick(p, dir); } else if (this.t > 260) this.go('walk'); return; }
    const col = this.w.col; this.v = Math.max(0, this.v - 0.015); this.x += this.dir * this.v; // the sliding shell follows the ground and drops off ledges
    const wall = col.raycast(this.x, this.y - 2, this.dir, 0, this.hw + 6, null, { solidOnly: true });
    for (const e of this.w.entities) {
      if (e === this || e.dead || !e.box || (!e.fight && !e.smash) || e.isBoss || Math.abs(e.x - this.x) > 200 || !rectsOverlap(e.box, { x: this.x - this.hw - 8, y: this.y - this.hh, w: this.hw * 2 + 16, h: this.hh * 2 })) continue;
      if (e.smash) e.smash(p); else { e.hp = 1; e.kill(p); }
    }
    if (wall && Math.abs(wall.seg.nx) > 0.75) { this.dir *= -1; this.x = this.px; this.w.effect('clang', this.x, this.y); }
    const h = col.raycast(this.x, this.y - 16 - this.v, 0, 1, this.hh + 34 + this.v, null); if (h) { this.y = h.y - this.hh; this.angle = h.angle; this.vy = 0; } else { this.vy = (this.vy ?? 0) + G; this.y += this.vy; }
    if (this.t > 24 && p.canAct && this.touches(p)) { if (p.attacking) { this.damage(p, 'body'); return; } p.hurt(this.x); }
    if (this.t > 200 || this.v < 1 || this.y > this.w.killY(this.x)) { this.remove(); this.w.effect('pop', this.x, this.y); }
  }
});

wild('snapper', { label: 'Snapjaw plant', group: 'Enemies', w: 50, h: 60, props: { reach: num('Reach', 100, 40, 260, 10) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 17; this.hh = 16; this.points = 200; settle(this); this.base = this.y + this.hh; this.ext = 26; this.state = 'bud'; this.lean = 0; this.place(); this.px = this.x; this.py = this.y; }
  go(s) { this.state = s; this.t = 0; }
  place() { this.x = this.d.x + this.lean; this.y = this.base - this.ext; }
  /** Closed, it waits. It snaps up at whoever comes near, and hangs tired for a while after that. */
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; const far = this.get('reach');
    if (this.state === 'bud') { this.ext = approach(this.ext, 26, 1.5); this.lean = approach(this.lean, 0, 1); if (this.t > 50 && p.canAct && Math.abs(p.x - this.d.x) < 150 && p.y < this.base + 20 && p.y > this.base - far - 130) { this.go('wind'); this.w.sound('rustle', this.x, this.y); } }
    else if (this.state === 'wind') { this.ext = approach(this.ext, 20, 0.6); if (this.t > 22) { this.tx = clamp(p.x - this.d.x, -50, 50); this.dir = Math.sign(this.tx) || 1; this.go('snap'); this.w.sound('snap', this.x, this.y); } }
    else if (this.state === 'snap') { this.ext = approach(this.ext, far, far / 9); this.lean = approach(this.lean, this.tx, 6); if (this.t > 34) this.go('tired'); }
    else { this.ext = approach(this.ext, 34, 2.2); this.lean = approach(this.lean, this.dir * 30, 0.8); if (this.t > 100) this.go('bud'); }
    this.homing = this.state !== 'snap'; this.place(); this.fight(p);
  }
  vulnerable(p) { return this.state !== 'snap' || p.overdrive > 0; }
});

wild('pike', { label: 'Leaping pike', group: 'Enemies', w: 60, h: 34, props: { height: num('Leap height', 190, 60, 500, 10), range: num('Leaps along', 120, -400, 400, 10), period: num('Period (frames)', 170, 90, 900, 10), offset: num('Offset', 0, 0, 1800, 5) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 22; this.hh = 13; this.points = 200; this.homing = false; this.out = false; const pool = w.level.entities.find((o) => o.type === 'water' && Math.abs(o.x - d.x) < prop(o, 'width') / 2); this.deep = Math.min(52, (pool ? prop(pool, 'height') : 120) * 0.45); this.y = this.py = d.y + this.deep; this.a = 0; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; const h = this.get('height'), n = Math.round(2 * Math.sqrt((2 * h) / 0.3)), k = (this.w.frame + this.get('offset')) % this.get('period'), r = this.get('range'); this.dir = Math.sign(r) || 1;
    this.soon = this.get('period') - k < 40; const was = this.out; this.out = this.homing = k < n;
    if (this.out) { const u = k / n; this.x = this.d.x + r * u; this.y = this.d.y + 24 - (h + 24) * 4 * u * (1 - u); this.a = Math.atan2(-(h * 4 * (1 - 2 * u)) / n, r / n); if (!was) { this.px = this.x; this.py = this.y; } this.fight(p); }
    else { // under water it swims back to where it jumps from, easy to follow with the eye
      const u = (k - n) / Math.max(1, this.get('period') - n), s = u * u * (3 - 2 * u); this.x = this.d.x + r * (1 - s); this.y = this.d.y + 24 + (this.deep - 24) * Math.min(1, u * 5, (1 - u) * 5) + Math.sin(k * 0.09) * 4; this.a = 0; if (Math.abs(r) > 20 && u > 0.04 && u < 0.86) this.dir = -Math.sign(r);
      if (was) { this.px = this.x; this.py = this.y; }
    }
    if (this.out !== was) this.w.effect('splash', this.out ? this.d.x : this.d.x + r, this.d.y, { v: 6, snd: 'splash' });
  }
});

wild('mole', { label: 'Digger mole', group: 'Enemies', w: 50, h: 46, props: { ...walkProps, range: num('Tunnels', 0, 0, 400, 10) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 17; this.hh = 17; this.points = 200; settle(this); this.ground = this.y + this.hh; this.up = 0; this.state = 'down'; this.side = 0; this.homing = false; this.place(); this.px = this.x; this.py = this.y; }
  go(s) { this.state = s; this.t = 0; }
  place() { this.y = this.ground + 20 - this.up * 38; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    if (this.state === 'down') { this.up = approach(this.up, 0, 0.09); if (this.t > 60 && this.sees(p, 380, 260)) { const r = this.get('range'); if (r && this.up === 0) { this.side = this.side > 0 ? -1 : 1; this.x = this.px = this.d.x + this.side * r; const h = this.w.col.raycast(this.x, this.ground - 90, 0, 1, 200, null); if (h) this.ground = h.y; } this.go('warn'); } }
    else if (this.state === 'warn') { if (this.t % 6 === 0) this.w.effect('mud', this.x, this.ground); if (this.t > 26) { this.go('up'); this.w.effect('rubble', this.x, this.ground, { snd: 'dig' }); } }
    else { this.up = approach(this.up, 1, 0.12); this.dir = Math.sign(p.x - this.x) || this.dir; if ((this.t === 26 || this.t === 48) && this.sees(p, 460, 300)) { this.w.spawn(new Shot(this.w, { type: 'shot', x: this.x, y: this.y - 14, vx: clamp((p.x - this.x) / 62, -5.5, 5.5), vy: -5.4, kind: 'clod' })); this.throwT = 10; } if (this.throwT > 0) this.throwT--; if (this.t > 105) this.go('down'); }
    this.homing = this.up > 0.6; this.place(); if (this.up > 0.6) this.fight(p); else if (this.flash > 0) this.flash--;
  }
});

wild('ram', { label: 'Ridge ram', group: 'Enemies', role: 'lancer', w: 60, h: 48, props: walkProps }, class extends city('lancer') {
  constructor(w, d) { super(w, d); this.hw = 22; this.hh = 21; settle(this); this.px = this.x; this.py = this.y; }
});

// ---------------------------------------------------------------- the great beasts

/** A beast that has been rid of the corruption trots off. */
class Freed extends Entity {
  constructor(w, d) { super(w, d); this.type = 'freed'; this.kind = d.kind; this.always = true; this.dir = 1; this.floor = d.floor; this.end = d.end; }
  update() {
    this.t++; this.px = this.x; this.py = this.y;
    if (this.kind === 'gravelmaw') { this.y = this.floor + 90 - 150 * clamp(Math.min(this.t, 190 - this.t) / 40, 0, 1); if (this.t > 190) this.remove(); return; } // looks around once more and digs itself in
    if (this.kind === 'frostwing') { const k = Math.max(0, this.t - 50); this.y = this.floor - 40 - Math.min(170, this.t * 2.2) - k * 1.6; this.x += Math.min(6, k * 0.08); if (this.t > 260) this.remove(); return; }
    if (this.kind === 'splinter') { const k = Math.max(0, this.t - 80); this.y = this.floor - 110 - Math.sin(this.t * 0.1) * 6 - k * k * 0.05; this.x += k * 0.06; if (this.t === 80) this.w.sound('crystal', this.x, this.y); if (this.t % 2 === 0) this.w.effect('zap', this.x, this.y, { snd: '' }); if (this.t > 260) this.remove(); return; } // up and over the mountains, toward the city
    if (this.t > 60) { this.x += Math.min(5, (this.t - 60) * 0.1); this.y = this.floor - Math.abs(Math.sin(this.t * 0.16)) * 9; } if (this.x > this.end) this.remove();
  }
}
const free = (b, kind, name) => { b.w.spawn(new Freed(b.w, { type: 'freed', kind, x: b.x, y: b.floor, floor: b.floor, end: b.x1 + 900 })); b.w.score(0, b.x, b.floor - 120, name); };

wild('tusker', { label: 'Boss: Old Tusker', group: 'Enemies', w: 150, h: 110, props: bossProps(8, 100) }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'OLD TUSKER'; this.song = 'beast'; this.points = 9000; this.attacks = ['charge', 'stomp', 'toss']; this.hw = 56; this.hh = 44; this.sink = 0; this.vy = 0; this.stand = this.floor - this.hh; this.daze = 0; }
  /** Drops in from above and shakes the ground. */
  arrive(p) { if (this.y < this.stand) { this.vy += 0.4; this.y = Math.min(this.stand, this.y + this.vy); if (this.y >= this.stand) { this.w.shake(16); this.w.effect('quake', this.x, this.floor); this.w.sound('roar', this.x, this.y); } } this.dir = Math.sign(p.x - this.x) || this.dir; }
  rest(p) { this.y = approach(this.y, this.stand, 12); this.dir = Math.sign(p.x - this.x) || this.dir; if (Math.abs(p.x - this.x) > 150) this.x += this.dir * 1.5 * this.quick; }
  attack(p, quick) {
    switch (this.state) {
      case 'charge': // paws the ground, then runs for the far wall, and is dizzy after hitting it
        if (this.t < 46) { this.dir = Math.sign(p.x - this.x) || this.dir; if (this.t === 4) this.w.sound('snort', this.x, this.y); if (this.t % 9 === 0) this.w.effect('dust', this.x - this.dir * 40, this.floor); this.from = this.dir; }
        else if (this.daze === 0) {
          this.dir = this.from; this.x += this.dir * (8 + Math.min(3, (this.t - 46) * 0.06)) * quick; if (this.t % 4 === 0) this.w.effect('dust', this.x - this.dir * 40, this.floor);
          if (this.x < this.x0 + 74 || this.x > this.x1 - 74) { this.daze = 1; this.w.shake(14); this.w.effect('rubble', this.x + this.dir * 56, this.y, { snd: 'smash' }); for (let i = 0; i < (this.phase2 ? 4 : 2); i++) this.w.spawn(new Shot(this.w, { type: 'shot', x: this.w.rng.range(this.x0 + 80, this.x1 - 80), y: this.floor - 430 - i * 60, vx: 0, vy: 0, kind: 'clod' })); }
        } else if (++this.daze > 105 / quick) { this.daze = 0; this.go('idle'); }
        break;
      case 'stomp': { // leaps at Flash; the landing sends waves both ways
        const n = Math.round(50 / quick);
        if (this.t < 28) { this.dir = Math.sign(p.x - this.x) || this.dir; this.sx = this.x; this.tx = clamp(p.x + (p.x - p.px) * 10, this.x0 + 80, this.x1 - 80); }
        else if (this.t <= 28 + n) { const u = (this.t - 28) / n; this.x = this.sx + (this.tx - this.sx) * u; this.y = this.stand - 190 * 4 * u * (1 - u); if (this.t === 28 + n) { this.w.shake(13); this.w.effect('quake', this.x, this.floor); for (const v of [-4.4, 4.4]) this.w.spawn(new Wave(this.w, { type: 'wave', x: this.x + v * 13, y: this.floor - 12, vx: v * quick, kind: 'earth' })); } }
        else if (this.t > 28 + n + 34) { if (this.phase2 && ++this.n < 2) this.t = 8; else this.go('idle'); }
        break;
      }
      case 'toss': { // digs its tusks in and flings dirt
        this.dir = Math.sign(p.x - this.x) || this.dir; const every = Math.round(30 / quick);
        if (this.t > 26 && this.t % every === 0 && this.t < 26 + every * 4.5) { for (const o of this.phase2 ? [0.7, 1, 1.35] : [0.85, 1.2]) this.w.spawn(new Shot(this.w, { type: 'shot', x: this.x + this.dir * 50, y: this.y + 10, vx: clamp((p.x - this.x) / 64, -7, 7) * o, vy: -5.8, kind: 'clod' })); this.w.sound('dig', this.x, this.y); this.kickT = 8; }
        if (this.kickT > 0) this.kickT--; if (this.t > 60 + every * 5) this.go('idle');
        break;
      }
    }
  }
  /** The tusks: an attack from the front bounces off, and just standing in the way hurts. */
  fight(p) {
    const front = this.state === 'charge' && this.t >= 46 && this.daze === 0 && (p.x - this.x) * this.dir > 10 && p.y + p.hr > this.y - 18;
    if (front && p.canAct && this.touches(p) && p.overdrive === 0) { if (this.flash > 0) this.flash--; if (p.attacking) { if (p.stun === 0) this.deflect(p); } else if (p.stun === 0) p.hurt(this.x); return false; }
    return super.fight(p);
  }
  after() { free(this, 'tusker', 'OLD TUSKER IS FREE'); }
});

wild('gravelmaw', { label: 'Boss: Gravelmaw', group: 'Enemies', w: 110, h: 160, props: bossProps(9, 100) }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'GRAVELMAW'; this.song = 'beast'; this.points = 12000; this.attacks = ['burst', 'spit', 'arc']; this.hw = 32; this.hh = 34; this.sink = 1.4; this.deep = this.floor + 100; this.y = this.py = this.deep; this.trail = []; this.a = -Math.PI / 2; }
  get under() { return this.y > this.floor + 10; }
  arrive() { this.x = this.d.x; if (this.t % 10 === 0) { this.w.shake(5); this.w.effect('rubble', this.x + this.w.rng.range(-40, 40), this.floor); } if (this.t === 52) this.w.sound('roar', this.x, this.floor); this.y = this.t > 50 ? this.floor - 150 * Math.sin(clamp((this.t - 50) / 68, 0, 1) * Math.PI) + 60 : this.deep; }
  rest(p) { this.y = approach(this.y, this.deep, 7); this.x += clamp((p.x - this.x) * 0.03, -3, 3) * this.quick; }
  /** Every place the head has been lately: the body follows it. */
  update(p) {
    super.update(p); if (this.state === 'sleep') return; const dx = this.x - this.px, dy = this.y - this.py; if (Math.hypot(dx, dy) > 0.6) this.a = Math.atan2(dy, dx); else if (!this.under) this.a = -Math.PI / 2;
    this.trail.unshift([this.x, this.y]); if (this.trail.length > 64) this.trail.pop(); this.homing = this.homing && this.y < this.floor - 20;
    if (this.under !== this.was && this.was !== undefined) { this.w.effect('rubble', this.x, this.floor, { snd: 'dig' }); this.w.shake(6); } this.was = this.under;
  }
  attack(p, quick) {
    const w = this.w, clod = (vx, vy, x = this.x) => w.spawn(new Shot(w, { type: 'shot', x, y: this.floor - 24, vx, vy, kind: 'clod' }));
    switch (this.state) {
      case 'burst': { // the ground swells under Flash, holds still for a moment, and then
        const hold = Math.round(62 / quick), n = 72;
        if (this.t < hold) { this.y = approach(this.y, this.deep, 7); this.x += clamp(p.x - this.x, -5.2, 5.2) * Math.min(1, quick); if (this.t % 8 === 0) { w.shake(3); w.effect('mud', this.x, this.floor); } }
        else if (this.t < hold + 18) { if (this.t % 3 === 0) w.effect('mud', this.x, this.floor); }
        else { const u = (this.t - hold - 18) / n; if (u === 0) this.way = this.x < this.d.x ? 1 : -1; this.x += this.way * 1.5; this.y = this.deep - 330 * 4 * u * (1 - u); if (this.t === hold + 24) for (const v of this.phase2 ? [-4.6, -2.4, 2.4, 4.6] : [-3.2, 3.2]) clod(v, -6.4); if (u >= 1) { if (this.phase2 && ++this.n < 2) this.t = 0; else this.go('idle'); } }
        break;
      }
      case 'spit': { // half out of the ground at one end, sending rocks along the floor
        const X = this.side < 0 ? this.x0 + 110 : this.x1 - 110, end = this.phase2 ? 250 : 210;
        if (this.t < 34) { this.y = approach(this.y, this.deep, 9); if (this.y >= this.deep - 1) this.x = approach(this.x, X, 60); if (this.t % 6 === 0) w.effect('mud', X, this.floor); }
        else if (this.t < end) { this.x = X; this.y = approach(this.y, this.floor - 86 + Math.sin(this.t * 0.08) * 8, 9); const every = Math.round(56 / quick); if (this.t > 60 && (this.t - 60) % every === 0) { w.spawn(new Roller(w, { type: 'roller', x: this.x - this.side * 34, y: this.floor - 60, dir: -this.side, speed: 5 * quick, range: this.x1 - this.x0 - 190, r: 20 })); w.sound('spit', this.x, this.y); this.spitT = 12; } }
        else { this.y = approach(this.y, this.deep, 8); if (this.y >= this.deep) this.go('idle'); }
        if (this.spitT > 0) this.spitT--;
        break;
      }
      case 'arc': { // out at one end, over everything, in at the other
        const a = this.side < 0 ? this.x0 + 110 : this.x1 - 110, b = this.side < 0 ? this.x1 - 110 : this.x0 + 110, n = Math.round(104 / quick);
        if (this.t < 46) { this.y = approach(this.y, this.deep, 9); if (this.y >= this.deep - 1) this.x = approach(this.x, a, 60); if (this.t % 5 === 0) w.effect('mud', a, this.floor); }
        else { const u = (this.t - 46) / n; this.x = a + (b - a) * u; this.y = this.deep - 330 * 4 * u * (1 - u); if (this.t % Math.round(24 / quick) === 0 && u < 0.9 && u > 0.1) w.spawn(new Shot(w, { type: 'shot', x: this.x, y: this.y + 30, vx: 0, vy: 1, kind: 'clod' })); if (u >= 1) { if (this.phase2 && ++this.n < 2) { this.side *= -1; this.t = 0; } else this.go('idle'); } }
        break;
      }
    }
  }
  fight(p) { if (this.y > this.floor + 26) { if (this.flash > 0) this.flash--; return false; } return super.fight(p); }
  after() { free(this, 'gravelmaw', 'GRAVELMAW IS FREE'); }
});

// ---------------------------------------------------------------- over the mountains: snow and ice

const facing = (e, p) => Math.sign(p.x - e.x) || e.dir;

wild('windrush', {
  label: 'Tailwind', group: 'Movement', role: 'booster', w: 120, h: 44, props: { dir: pick('Direction', 1, [1, -1]), power: num('Speed', 17, 8, 26, 0.5) },
}, class extends city('booster') {
  constructor(w, d) { super(w, d); this.hw = 44; this.hh = 30; }
  update(p) { this.t++; if (this.fire > 0) this.fire--; if (p.grounded && this.fire === 0 && this.touches(p)) { this.fire = 24; p.boost(+this.get('dir'), this.get('power')); this.w.effect('gust', this.x, this.y - 12, { dir: +this.get('dir'), snd: 'gale' }); } }
});

wild('sled', { label: 'Bark sled', group: 'Movement', role: 'board', w: 76, h: 26 }, class extends city('board') {
  update(p) { this.t++; if (this.cool > 0) this.cool--; if (this.cool === 0 && p.mode === 'free' && !p.board && this.touches(p)) { p.mountBoard(false, true); this.cool = 180; this.w.score(0, this.x, this.y - 40, 'SLED'); } }
});
wild('snowdrift', { label: 'Snowdrift (sled ride ends)', group: 'Movement', role: 'board_end', w: 120, h: 40 }, class extends city('board_end') {});

wild('ice', { label: 'Ice', group: 'Movement', w: 200, h: 16, props: { width: num('Width', 320, 48, 4000, 16), height: num('Reaches up and down', 60, 20, 1200, 20) } }, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = this.get('height') / 2; }
  /** Nothing to hold on to: speed stays, and so does the direction. */
  update(p) { this.t++; if (p.grounded && p.mode === 'free' && Math.abs(p.x - this.x) < this.hw && Math.abs(p.y + p.hr - this.y) < Math.max(30, this.hh)) { p.ice = 4; if (!p.board && Math.abs(p.gsp) > 5 && this.t % 5 === 0) this.w.effect('powder', p.x - p.facing * 10, p.y + p.hr, { dir: p.facing }); } }
});

/** Hangs from a ceiling, cracks when somebody comes near, and falls a moment later. */
wild('icicle', { label: 'Icicle', group: 'Hazards', w: 26, h: 60, props: { reach: num('Falls when Flash is within', 170, 60, 500, 10), back: num('Grows back after (frames)', 260, 60, 1800, 20) } }, class extends Hazard {
  constructor(w, d) { super(w, d); this.hw = 9; this.hh = 26; this.grow = 1; this.state = 'hang'; this.vy = 0; this.y = this.py = d.y + 28; }
  get danger() { return this.state === 'shake' || this.state === 'fall'; }
  go(s) { this.state = s; this.t = 0; }
  smash() { if (this.state === 'gone') return; this.w.effect('ice', this.x, this.y, { snd: 'shatter' }); this.go('gone'); this.grow = 0; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; if (this.state === 'gone') { if (this.t > this.get('back')) { this.y = this.py = this.d.y + 28; this.vy = 0; this.grow = Math.min(1, this.grow + 0.03); if (this.grow === 1) this.go('hang'); } return; }
    if (this.w.slashHits(this)) { this.smash(); return; }
    if (this.state === 'hang') { if (p.canAct && p.y > this.y && p.y - this.y < 640 && Math.abs(p.x + clamp(p.vx * 14, -170, 170) - this.x) < this.get('reach') / 2 + 30) { this.go('shake'); this.w.sound('icecrack', this.x, this.y); } return; }
    if (this.state === 'shake') { if (this.t > 26) this.go('fall'); return; }
    this.vy = Math.min(this.vy + G, 12); this.y += this.vy;
    if (this.touches(p)) { if (p.canAct && (p.attacking || p.plowing)) { this.smash(); this.w.score(20); return; } if (p.hurt(this.x)) { this.smash(); return; } }
    if (this.w.col.raycast(this.x, this.y - this.vy, 0, 1, this.hh + this.vy, null) || this.y > this.w.killY(this.x)) this.smash();
  }
});

wild('owl', { label: 'Snow owl', group: 'Enemies', w: 60, h: 48, props: { ...walkProps, reach: num('Swoops across', 380, 160, 700, 20) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 18; this.hh = 16; this.points = 200; this.state = 'perch'; this.home = this.y; }
  go(s) { this.state = s; this.t = 0; }
  /** Sits in the air and stares, hoots, and then comes down in a long bow and up again on the other side. */
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    if (this.state === 'perch') { this.y = this.home + Math.sin(this.w.frame * 0.06 + this.d.x) * 5; this.dir = facing(this, p); if (this.t > 60 && this.sees(p, 420, 340) && p.y > this.y - 30) { this.go('warn'); this.w.sound('hoot', this.x, this.y); } }
    else if (this.state === 'warn') { this.dir = facing(this, p); if (this.t > 30) { this.ax = this.x; this.ay = this.y; this.bx = this.x + this.dir * this.get('reach'); const mid = (this.ax + this.bx) / 2, h = this.w.col.raycast(mid, this.y, 0, 1, 700, null); this.low = clamp(p.y, this.y + 40, h ? Math.max(this.y + 40, h.y - 22) : p.y + 40); this.go('swoop'); this.w.sound('flap', this.x, this.y); } }
    else { const u = this.t / 78; this.x = this.ax + (this.bx - this.ax) * u; this.y = this.ay + (this.low - this.ay) * Math.sin(u * Math.PI); if (u >= 1) { this.home = this.y; this.go('perch'); this.t = -30; } }
    this.fight(p);
  }
});

// ---------------------------------------------------------------- behind the mountains: what the corruption grows

/** Crystals that shoot out of the ground and sink back, in a steady beat. `once`: a single time, for the boss. */
export class Crystals extends Hazard {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.ext = 0; this.time(); }
  get tall() { return this.get('length'); }
  get box() { return { x: this.x - this.hw + 5, y: this.y - this.tall * this.ext, w: this.hw * 2 - 10, h: this.tall * this.ext }; }
  time() {
    if (this.d.once) { this.live = this.t >= this.d.wait && this.t < this.d.wait + 30; this.warn = this.t < this.d.wait; return this.t; }
    const on = this.get('on'), c = Math.max(1, on + this.get('off')), k = (this.w.frame + this.get('offset')) % c; this.live = k < on; this.warn = !this.live && c - k < 34; return k;
  }
  update(p) {
    this.t++; const was = this.live; this.time(); if (this.live && !was) { this.w.sound('crystal', this.x, this.y); this.w.effect('shards', this.x, this.y); }
    this.ext = approach(this.ext, this.live ? 1 : 0, this.live ? 0.22 : 0.09); if (this.d.once && !this.live && !this.warn && this.ext === 0) { this.remove(); return; }
    if (this.ext > 0.3 && this.touches(p)) { if (p.plowing && !this.d.once) { this.remove(); this.w.effect('shards', this.x, this.y - 30, { snd: 'shatter' }); } else this.hit(p); }
  }
}
wild('crystal', {
  label: 'Growing crystals', group: 'Hazards', role: 'laser', w: 70, h: 90,
  props: { width: num('Width', 70, 30, 300, 10), length: num('Height', 96, 40, 240, 4), on: num('Out for (frames)', 50, 10, 600, 5), off: num('Gone for (frames)', 110, 20, 600, 5), offset: num('Offset', 0, 0, 1200, 5) },
}, Crystals);

wild('chime', { label: 'Ringing crystal (color switch)', group: 'Platforms', role: 'toggle', w: 50, h: 60, props: like('toggle') }, class extends city('toggle') {});
wild('shardrock', { label: 'Crystal block', group: 'Platforms', role: 'colorblock', w: 96, h: 24, props: like('colorblock') }, class extends city('colorblock') {});

/** Looks like a dead stump, apart from its eyes. Jumps at whoever comes close, and needs a rest after that. */
wild('husk', { label: 'Husk', group: 'Enemies', w: 54, h: 50, props: walkProps }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 19; this.hh = 20; this.points = 250; this.state = 'still'; this.vx = this.vy = 0; settle(this); }
  go(s) { this.state = s; this.t = 0; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; const col = this.w.col;
    if (this.state === 'still') { if (this.t > 40 && this.sees(p, 270, 150)) { this.go('wake'); this.w.sound('husk', this.x, this.y); } }
    else if (this.state === 'wake') { this.dir = facing(this, p); if (this.t > 32) { this.vx = this.dir * 4.6; this.vy = -6.4; this.angle = 0; this.go('leap'); } }
    else if (this.state === 'leap') {
      this.vy += G; this.x += this.vx; this.y += this.vy; if (col.raycast(this.x, this.y, this.dir, 0, this.hw, null, { solidOnly: true })) { this.x = this.px; this.vx = 0; }
      const h = this.vy > 0 && col.raycast(this.x, this.y - 10, 0, 1, this.hh + 10 + this.vy, null); if (h) { this.y = h.y - this.hh; this.angle = h.angle; this.go('tired'); this.w.effect('dust', this.x, h.y); } else if (this.y > this.w.killY(this.x)) this.remove();
    } else if (this.t > 85) this.go('still');
    this.fight(p);
  }
});

// ---------------------------------------------------------------- the last two great ones

wild('frostwing', { label: 'Boss: Frostwing', group: 'Enemies', w: 150, h: 120, props: bossProps(9, 210) }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'FROSTWING'; this.song = 'beast'; this.points = 14000; this.attacks = ['sweep', 'hail', 'gale']; this.hw = 42; this.hh = 36; this.sink = 0.8; this.tired = 0; }
  arrive(p) { if (this.t === 34) this.w.sound('screech', this.x, this.y); this.dir = facing(this, p); super.arrive(); }
  rest(p) { this.dir = facing(this, p); super.rest(); }
  /** Down in the snow, out of breath: the best moment to hit it. */
  pant(frames) { this.y = approach(this.y, this.floor - this.hh, 6); if (++this.tired > frames) { this.tired = 0; this.go('idle'); } }
  attack(p, quick) {
    const w = this.w, edge = (s) => (s < 0 ? this.x0 + 90 : this.x1 - 90);
    switch (this.state) {
      case 'sweep': { // up at one side, down over the snow with its claws out, up again at the other
        const n = Math.round(96 / quick);
        if (this.tired > 0) { this.pant(84 / quick); break; }
        if (this.t < 46) { this.dir = -this.side; this.glide(edge(this.side), this.hoverY - 10, 0.11); if (this.t === 8) w.sound('screech', this.x, this.y); this.sx = this.x; this.sy = this.y; }
        else if (this.t <= 46 + n) { const u = (this.t - 46) / n; this.x = this.sx + (edge(-this.side) - this.sx) * u; this.y = this.sy + (this.floor - 46 - this.sy) * Math.min(1, Math.sin(u * Math.PI) * 1.5); if (this.y > this.floor - 70 && this.t % 3 === 0) w.effect('powder', this.x, this.floor, { dir: this.dir }); }
        else if (this.phase2 && ++this.n < 2) { this.side *= -1; this.t = 14; } else this.tired = 1;
        break;
      }
      case 'hail': { // beats its wings high up and lets ice fall, some of it where Flash is standing
        this.dir = facing(this, p); this.glide(this.d.x + Math.sin(this.t * 0.03) * 200, this.hoverY - 24, 0.07); const every = Math.round(30 / quick);
        if (this.t > 40 && (this.t - 40) % every === 0 && this.t < 40 + every * 8) { for (const x of [p.x + (p.x - p.px) * 24, w.rng.range(this.x0 + 60, this.x1 - 60), ...(this.phase2 ? [w.rng.range(this.x0 + 60, this.x1 - 60)] : [])]) w.spawn(new Shot(w, { type: 'shot', x: clamp(x, this.x0 + 40, this.x1 - 40), y: this.floor - 440, vx: 0, vy: 0.6, kind: 'ice' })); w.sound('icecrack', this.x, this.y); this.flapT = 10; }
        if (this.flapT > 0) this.flapT--; if (this.t > 60 + every * 8) this.go('idle');
        break;
      }
      case 'gale': { // lands at one end and blows: wind in the face, and snowballs with it
        if (this.tired > 0) { this.pant(96 / quick); break; }
        if (this.t < 52) { this.dir = -this.side; this.glide(edge(this.side), this.floor - this.hh, 0.1); }
        else if (this.t < 215) {
          this.y = approach(this.y, this.floor - this.hh, 5); const k = this.phase2 ? 0.14 : 0.11, away = -this.side; if (p.canAct || p.mode === 'hurt') { if (p.grounded) p.gsp += away * k; else p.vx = clamp(p.vx + away * k, -9, 9); }
          if (this.t % 10 === 0) w.effect('gust', this.x + away * 60, this.floor - 20 - (this.t % 30) * 3, { dir: away }); if (this.t % 40 === 12) w.sound('gale', this.x, this.y);
          const every = Math.round(50 / quick); if ((this.t - 60) % every === 0 && this.t < 200) w.spawn(new Roller(w, { type: 'roller', x: this.x + away * 60, y: this.floor - 40, dir: away, speed: 4.6 * quick, range: this.x1 - this.x0 - 190, r: 19, look: 'snow' }));
        } else this.tired = 1;
        break;
      }
    }
  }
  after() { free(this, 'frostwing', 'FROSTWING IS FREE'); }
});

wild('hollowheart', { label: 'Boss: The Hollow Heart', group: 'Enemies', w: 130, h: 140, props: bossProps(10, 190) }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'THE HOLLOW HEART'; this.song = 'heart'; this.points = 18000; this.attacks = ['spikes', 'ring', 'quake']; this.hw = 38; this.hh = 44; this.sink = 0.25; this.open = 0; }
  /** The shell has to be open. It opens after every attack, when the heart hangs low and glows. */
  get bare() { return this.open > 0.6; }
  update(p) { super.update(p); if (this.state === 'sleep') return; this.open = approach(this.open, ['bare', 'dying'].includes(this.state) ? 1 : 0, 0.05); this.homing = this.homing && this.bare; }
  rest() { this.glide(this.d.x + Math.sin(this.w.frame * 0.015) * 260, this.hoverY + Math.sin(this.w.frame * 0.05) * 10); if (this.t > 34) this.next(); }
  attack(p, quick) {
    const w = this.w;
    switch (this.state) {
      case 'spikes': { // a row of crystals runs through the ground, from one end to the other
        this.glide(this.side < 0 ? this.x0 + 120 : this.x1 - 120, this.hoverY - 10, 0.06); const n = Math.floor((this.x1 - this.x0 - 80) / 78), step = Math.max(4, Math.round(7 / quick)), i = (this.t - 40) / step;
        if (i >= 0 && i < n && Number.isInteger(i)) w.spawn(new Crystals(w, { type: 'crystal', x: this.side < 0 ? this.x0 + 50 + i * 78 : this.x1 - 50 - i * 78, y: this.floor, width: 58, length: 92, once: true, wait: 34 }));
        if (i > n + 9) { if (this.phase2 && ++this.n < 2) { this.side *= -1; this.t = 24; } else this.go('bare'); }
        break;
      }
      case 'ring': { // splinters in all directions, with room between them
        this.glide(this.d.x, this.hoverY + 34, 0.05); const every = Math.round(56 / quick), k = (this.t - 44) / every;
        if (k >= 0 && k < (this.phase2 ? 4 : 3) && Number.isInteger(k)) { const c = this.phase2 ? 11 : 9; for (let i = 0; i < c; i++) { const a = ((i + (k % 2) * 0.5) / c) * TAU; w.spawn(new Shot(w, { type: 'shot', x: this.x + Math.cos(a) * 30, y: this.y + Math.sin(a) * 30, vx: Math.cos(a) * 2.7 * quick, vy: Math.sin(a) * 2.7 * quick, kind: 'shard' })); } w.sound('crystal', this.x, this.y); w.effect('shards', this.x, this.y); }
        if (this.t > 50 + every * (this.phase2 ? 4 : 3)) this.go('bare');
        break;
      }
      case 'quake': { // hangs over Flash, drops, and sends waves both ways
        if (this.t < 58) this.glide(clamp(p.x, this.x0 + 80, this.x1 - 80), this.hoverY - 20, 0.09); else if (this.t < 72) this.y -= 1.2;
        else if (this.t < 110 && this.y < this.floor - this.hh) { this.y = Math.min(this.floor - this.hh, this.y + 13); if (this.y >= this.floor - this.hh) { w.shake(14); w.effect('quake', this.x, this.floor); w.effect('shards', this.x, this.floor); w.sound('smash', this.x, this.y); for (const v of this.phase2 ? [-5.6, -3.4, 3.4, 5.6] : [-4.2, 4.2]) w.spawn(new Wave(w, { type: 'wave', x: this.x + v * 11, y: this.floor - 12, vx: v, kind: 'crystal' })); this.t = 110; } }
        else if (this.t > 140) { if (this.phase2 && ++this.n < 2) this.t = 10; else this.go('bare'); }
        break;
      }
      case 'bare': this.glide(this.x + clamp((this.d.x - this.x) * 0.2, -40, 40), this.floor - 92 + Math.sin(this.t * 0.06) * 10, 0.07); if (this.t > 150 / quick) this.go('idle'); break;
    }
  }
  damage(p, how) { const r = super.damage(p, how); if (this.state === 'bare') this.t = Math.max(this.t, 60); return r; }
  fight(p) {
    if (this.bare || this.state === 'dying') return super.fight(p); if (this.flash > 0) this.flash--;
    if (!p.canAct || !this.touches(p) || p.stun > 0) { if (this.flash === 0 && this.w.slashHits(this)) { this.flash = 12; this.w.effect('clang', this.x, this.y); } return false; }
    if (p.attacking) { if (this.flash === 0) this.deflect(p); } else if (this.flash === 0) p.hurt(this.x); return false;
  }
  after() { free(this, 'splinter', 'ONE SPLINTER GOT AWAY'); }
});
