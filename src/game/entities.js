// Everything placeable. Each class carries a static `def` that the level editor
// uses for its palette and inspector, so adding a class here adds it to the editor.
// This file holds the shared building blocks and everything from the city; what lives and
// grows on the ground is in wilds.js.

import { clamp, rectsOverlap, approach, wrapAngle, TAU } from '../core/math.js';
import { buildSegments } from '../physics/geometry.js';
import { makeCollider } from '../physics/collision.js';
import { BTN } from '../core/input.js';
import { VIEW_H } from './camera.js';

export const REGISTRY = {};
/** def.role: the city type an object stands in for, so the tools treat a campfire like any checkpoint. */
export const define = (type, def, cls) => { cls.type = type; cls.def = { props: {}, ...def }; REGISTRY[type] = cls; };

export const num = (label, value, min, max, step = 1) => ({ kind: 'number', label, value, min, max, step });
export const pick = (label, value, options) => ({ kind: 'select', label, value, options });
export const text = (label, value) => ({ kind: 'text', label, value });

/** What an object counts as: its own type, or the one it stands in for. */
export const roleOf = (type) => REGISTRY[type]?.def.role ?? type;

/** Property value with the schema default as fallback. */
export function prop(data, key) {
  const p = REGISTRY[data.type]?.def.props[key];
  return data[key] ?? p?.value;
}

export class Entity {
  constructor(w, d) {
    this.w = w; this.d = d; this.type = d.type;
    this.x = this.px = d.x; this.y = this.py = d.y;
    this.t = 0; this.dead = false; this.hw = 14; this.hh = 14;
  }
  get(k) { return prop(this.d, k); }
  get box() { return { x: this.x - this.hw, y: this.y - this.hh, w: this.hw * 2, h: this.hh * 2 }; }
  touches(p) { return rectsOverlap(this.box, p.box); }
  /** Touch, also when Flash went through this spot since the last frame, so a fast run cannot skip a pickup. */
  caught(p) { const b = p.box, dx = Math.abs(p.x - p.px); return rectsOverlap(this.box, { x: b.x - dx, y: b.y, w: b.w + dx, h: b.h }); }
  /** Did Flash come within r of the centre this frame? Looks along his whole step, so speed cannot carry him past. */
  passed(p, r) { const dx = p.x - p.px, dy = p.y - p.py, l = dx * dx + dy * dy, u = l ? clamp(((this.x - p.px) * dx + (this.y - p.py) * dy) / l, 0, 1) : 0; return Math.hypot(p.px + dx * u - this.x, p.py + dy * u - this.y) < r; }
  update() {}
  remove() { this.dead = true; }
}

// ---------------------------------------------------------------- pickups

define('volts', {
  label: 'Volts', group: 'Pickups', w: 20, h: 20,
  props: {
    count: num('Count', 5, 1, 40), gap: num('Spacing', 34, 16, 120), angle: num('Direction', 0, -180, 180, 5),
    arc: num('Arc height', 0, -300, 300, 10), shape: pick('Shape', 'line', ['line', 'circle']),
    look: pick('Looks like', 'auto', ['auto', 'bolt', 'bug']), // auto: volt bugs on the ground, bolts in the city
  },
}, class extends Entity {});

/** Positions of a volt group; shared by the game and the editor. */
export function voltPositions(d) {
  const n = prop(d, 'count'), gap = prop(d, 'gap'), a = (prop(d, 'angle') * Math.PI) / 180, arc = prop(d, 'arc');
  const out = [];
  if (prop(d, 'shape') === 'circle') {
    const r = Math.max(gap * n / TAU, 14);
    for (let i = 0; i < n; i++) out.push([d.x + Math.cos((i / n) * TAU) * r, d.y + Math.sin((i / n) * TAU) * r]);
    return out;
  }
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0, s = i * gap;
    out.push([d.x + Math.cos(a) * s, d.y + Math.sin(a) * s - 4 * arc * u * (1 - u)]);
  }
  return out;
}

class Volt extends Entity {
  constructor(w, d) { super(w, d); this.type = 'volt'; this.look = d.look ?? 'auto'; this.hw = this.hh = 14; }
  update(p) {
    this.t++;
    const dx = p.x - this.x, dy = p.y - this.y;
    if (p.overdrive > 0 || p.shield) { const d = Math.hypot(dx, dy); if (d < 110 && d > 1) { this.x += (dx / d) * 9; this.y += (dy / d) * 9; } }
    if (Math.abs(dx) < 60 && Math.abs(dy) < 70 && p.mode !== 'dead' && this.caught(p)) this.collect(p);
  }
  collect(p) { p.volts++; this.w.score(10); this.w.effect('volt', this.x, this.y); this.remove(); }
}

class LooseVolt extends Volt {
  constructor(w, d) { super(w, d); this.type = 'loosevolt'; this.vx = d.vx; this.vy = d.vy; this.life = 230; }
  update(p) {
    this.life--;
    this.vy += 0.24;
    this.x += this.vx; this.y += this.vy;
    if (this.vy > 0 && this.life % 2 === 0) {
      const h = this.w.col.raycast(this.x, this.y - 8, 0, 1, 18, null);
      if (h) { this.y = h.y - 10; this.vy *= -0.72; this.vx *= 0.92; }
    }
    if (this.life <= 0) this.remove();
    else if (this.life < 200) super.update(p);
  }
}

define('capsule', {
  label: 'Capsule', group: 'Pickups', w: 34, h: 38,
  props: { item: pick('Contents', 'volts', ['volts', 'shield', 'overdrive']) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = 17; this.hh = 19; this.y -= 19; this.homing = true; this.item = this.get('item'); }
  /** Opens on touch, whatever Flash is doing. One that hangs in the air can be missed. */
  update(p) {
    this.t++;
    if (p.canAct && this.caught(p) || this.w.slashHits(this)) this.pop(p);
  }
  pop(p) {
    if (this.dead) return;
    this.remove(); this.w.effect('pop', this.x, this.y);
    if (this.item === 'volts') { p.volts += 10; this.w.score(100, this.x, this.y, '+10 VOLTS'); }
    if (this.item === 'shield') { p.shield = true; this.w.sound('shield', this.x, this.y); this.w.score(100, this.x, this.y, 'SHIELD'); }
    if (this.item === 'overdrive') { p.overdrive = 540; this.w.sound('overdrive', this.x, this.y); this.w.score(100, this.x, this.y, 'OVERDRIVE'); }
    if (!p.grounded && p.mode === 'free' && p.attacking && !p.board && (p.homing > 0 || p.vy * p.grav > 0)) p.bounce(); // a hit from above still gives a hop
  }
});

define('checkpoint', { label: 'Checkpoint', group: 'Flow', w: 20, h: 70 }, class extends Entity {
  constructor(w, d) { super(w, d); this.on = w.checkpoint?.x >= d.x; this.y -= 35; this.hw = 14; this.hh = 60; }
  /** Reaches far up, so jumping over one still counts. */
  get box() { return { x: this.x - this.hw, y: this.y - 420, w: this.hw * 2, h: 420 + this.hh }; }
  update(p) {
    this.t++;
    if (!this.on && p.canAct && this.touches(p)) {
      this.on = true; this.w.setCheckpoint(this.d.x, this.d.y - 32); this.w.effect('checkpoint', this.x, this.y - 24); this.w.score(0, this.x, this.y - 50, 'CHECKPOINT');
    }
  }
});

define('goal', { label: 'Goal gate', group: 'Flow', w: 90, h: 130 }, class extends Entity {
  constructor(w, d) { super(w, d); this.y -= 65; this.hw = 20; this.hh = 90; }
  update(p) { this.t++; if (p.canAct && !this.w.boss && this.touches(p)) this.w.finish(this); }
});

define('sign', {
  label: 'Hint sign', group: 'Flow', w: 30, h: 44, props: { text: text('Text', 'HELLO') },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.y -= 22; this.near = 0; }
  update(p) { this.near = clamp(this.near + (Math.abs(p.x - this.x) < 90 && Math.abs(p.y - this.y) < 90 ? 0.12 : -0.08), 0, 1); }
});

define('switch', {
  label: 'Layer switch', group: 'Flow', w: 8, h: 120,
  props: { h: num('Height', 120, 20, 800, 10), right: pick('Moving right', 'a', ['a', 'b']), left: pick('Moving left', 'b', ['a', 'b']) },
}, class extends Entity {
  update(p) {
    if (Math.abs(p.y - this.y) > this.get('h') / 2) return;
    if (p.px < this.x && p.x >= this.x) p.layer = this.get('right') === 'a' ? 1 : 2;
    if (p.px > this.x && p.x <= this.x) p.layer = this.get('left') === 'a' ? 1 : 2;
  }
});

// ---------------------------------------------------------------- movement

define('spring', {
  label: 'Spring', group: 'Movement', w: 34, h: 18,
  props: { angle: num('Angle', 0, -180, 180, 15), power: num('Power', 14, 6, 30, 0.5) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.a = (this.get('angle') * Math.PI) / 180; this.hw = this.hh = 17; this.fire = 0; this.snd = undefined; this.x += Math.sin(this.a) * 9; this.y -= Math.cos(this.a) * 9; }
  strength() { return this.get('power'); }
  update(p) {
    if (this.fire > 0) this.fire--;
    if (!p.canAct || this.fire > 14 || !this.touches(p)) return;
    const sx = Math.sin(this.a), sy = -Math.cos(this.a), pw = this.strength(p);
    const vx = p.grounded ? Math.cos(p.angle) * p.gsp : p.vx, vy = p.grounded ? Math.sin(p.angle) * p.gsp : p.vy;
    if (vx * sx + vy * sy > pw * 0.8) return;
    this.fire = 22;
    this.w.effect('spring', this.x, this.y, { a: this.a, snd: this.snd });
    if (Math.abs(sy) < 0.2 && p.grounded) { p.boost(Math.sign(sx), pw); return; }
    p.launch(sx * pw, sy * pw, { keepX: Math.abs(sx) < 0.05, lock: Math.abs(sx) > 0.05 ? 18 : 0 });
  }
});

define('booster', {
  label: 'Boost pad', group: 'Movement', w: 56, h: 14,
  props: { dir: pick('Direction', 1, [1, -1]), power: num('Speed', 16, 8, 26, 0.5), mount: pick('Mounted on', 'floor', ['floor', 'ceiling']) },
}, class extends Entity {
  constructor(w, d) {
    super(w, d); this.hw = 26; this.hh = 22; this.fire = 0; this.g = this.get('mount') === 'ceiling' ? -1 : 1;
    const h = (this.g > 0 ? w.col : w.upside).raycast(d.x, d.y * this.g - 24, 0, 1, 70, null, { filter: (g) => !g.loop });
    this.angle = h ? h.angle : 0; if (h) this.y = h.y * this.g;
  }
  update(p) {
    if (this.fire > 0) this.fire--;
    if (p.grounded && this.fire === 0 && this.touches(p)) {
      this.fire = 24; p.boost(+this.get('dir'), this.get('power')); this.w.effect('burst', this.x, this.y - 8 * this.g, { dir: +this.get('dir'), snd: 'booster' });
    }
  }
});

define('fan', {
  label: 'Updraft', group: 'Movement', w: 80, h: 20,
  props: { width: num('Width', 100, 40, 400, 10), height: num('Height', 360, 60, 1400, 20), power: num('Lift', 7, 2, 16, 0.5) },
}, class extends Entity {
  update(p) {
    this.t++;
    const hw = this.get('width') / 2, h = this.get('height');
    if ((p.mode !== 'free' && p.mode !== 'hurt') || Math.abs(p.x - this.x) > hw || p.y > this.y + 10 || p.y < this.y - h) return;
    if (p.pound > 0) return;
    if (p.grounded) { if (p.y + p.hr < this.y - 20) return; p.gsp *= 0.98; p.leaveGround(); }
    const fade = clamp((p.y - (this.y - h)) / 90, 0, 1);
    const want = -this.get('power') * fade;
    if (p.vy > want) p.vy = approach(p.vy, want, 0.9);
    if (p.mode === 'hurt') return; // still catches you, but no control yet
    p.updraft = 6; p.doubleUsed = false; p.dashUsed = false; p.tumble = false; p.jumping = false; p.launched = 0;
    if (p.ball) p.setBall(false);
  }
});

define('board', { label: 'Hoverboard', group: 'Movement', w: 60, h: 20 }, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = 26; this.hh = 22; this.y -= 22; this.cool = 0; this.reach = 130; }
  /** Reaches up, so a jump that comes down a little late still gets on. */
  get box() { return { x: this.x - this.hw, y: this.y - this.reach, w: this.hw * 2, h: this.reach + this.hh }; }
  update(p) { this.t++; if (this.cool > 0) this.cool--; if (this.cool === 0 && p.mode === 'free' && !p.board && this.touches(p)) { p.mountBoard(); this.cool = 180; this.w.score(0, this.x, this.y - 40, 'HOVERBOARD'); } }
});

define('board_end', { label: 'Board return', group: 'Movement', w: 40, h: 60 }, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = 20; this.hh = 70; this.y -= 60; }
  /** Reaches far up, like a checkpoint, so a long jump cannot skip it. */
  get box() { return { x: this.x - this.hw, y: this.y - 500, w: this.hw * 2, h: 500 + this.hh }; }
  update(p) { this.t++; if (p.board && this.touches(p)) p.bail(); }
});

define('cannon', {
  label: 'Sky cannon', group: 'Movement', w: 64, h: 64,
  props: { angle: num('Angle', 45, -180, 180, 5), power: num('Power', 19, 8, 26, 0.5), delay: num('Fires after (frames)', 46, 10, 300, 2), swing: num('Swing', 0, 0, 80, 5), period: num('Swing period', 160, 40, 600, 10) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = this.hh = 24; this.cool = 0; this.held = false; this.kick = 0; this.a = this.at(w.frame); }
  at(f) { return ((this.get('angle') + Math.sin((f / this.get('period')) * TAU) * this.get('swing')) * Math.PI) / 180; }
  update(p) {
    this.a = this.at(this.w.frame);
    if (this.kick > 0) this.kick--;
    if (this.held) {
      if (p.mode !== 'held') { this.held = false; return; }
      p.x = this.x; p.y = this.y;
      const pad = this.w.pad;
      if (++this.t >= this.get('delay') || (this.t > 10 && (pad.pressed(BTN.JUMP) || pad.pressed(BTN.ACTION)))) this.fire(p);
    } else if (this.cool > 0) this.cool--;
    else if (p.canAct && (this.touches(p) || (!p.grounded && Math.hypot(p.x - this.x, p.y - this.y) < 58))) { // generous in the air, so a chain of shots connects
      p.bail(); p.launch(0, 0); p.setBall(true); p.mode = 'held'; p.x = p.px = this.x; p.y = p.py = this.y; p.loopState.clear();
      this.held = true; this.t = 0; this.w.effect('ring', this.x, this.y, { snd: 'load' });
    }
  }
  fire(p) {
    const s = Math.sin(this.a), c = -Math.cos(this.a), v = this.get('power');
    this.held = false; this.cool = 40; this.kick = 14; p.mode = 'free';
    p.launch(s * v, c * v, { lock: 16 }); p.launched = 100; p.setBall(true); p.x += s * 26; p.y += c * 26;
    this.w.effect('blast', this.x + s * 34, this.y + c * 34, { a: this.a }); this.w.shake(7);
  }
});

define('gust', {
  label: 'Jet stream', group: 'Movement', w: 400, h: 150,
  props: { width: num('Length', 700, 120, 6000, 20), height: num('Height', 170, 80, 600, 10), power: num('Speed', 13, 4, 22, 0.5), dir: pick('Direction', 1, [1, -1]) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = this.get('height') / 2; }
  update(p) {
    this.t++; this.inside = false;
    if ((p.mode !== 'free' && p.mode !== 'hurt') || Math.abs(p.x - this.x) > this.hw || Math.abs(p.y - this.y) > this.hh) return;
    const d = +this.get('dir'), v = this.get('power'), pad = this.w.pad;
    if (p.grounded) { p.gsp = approach(p.gsp, d * v, 0.32); return; }
    if (p.pound > 0) return;
    this.inside = true;
    if (p.updraft === 0) this.w.sound('jet', p.x, p.y);
    const steer = (pad.held(BTN.DOWN) ? 1 : 0) - (pad.held(BTN.UP) ? 1 : 0);
    const want = steer ? steer * 4.6 : clamp((this.y - p.y) * 0.05, -2, 2);
    p.vx = approach(p.vx, d * v, 0.7); if (p.dashTime === 0 && !p.homing) p.vy = approach(p.vy, want, 1.1) - p.P.gravity * p.grav;
    if (p.mode === 'hurt') return;
    p.updraft = 6; p.doubleUsed = false; p.dashUsed = false; p.tumble = false; p.jumping = false; p.launched = 20; p.facing = d;
    if (p.ball) p.setBall(false);
  }
});

define('bumper', {
  label: 'Bumper', group: 'Movement', w: 44, h: 44, props: { power: num('Power', 10, 5, 20, 0.5) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = this.hh = 21; this.homing = true; this.hit = 0; }
  update(p) {
    this.t++; if (this.hit > 0) this.hit--;
    if (!p.canAct || this.hit > 10 || Math.hypot(p.x - this.x, p.y - this.y) > 21 + p.hr * 0.9) return;
    const v = this.get('power'), aimed = p.homing > 0, a = Math.atan2(p.y - this.y, p.x - this.x);
    // a homing hit always throws you up and onward, so rows of bumpers can be chained
    const vx = aimed ? p.facing * v * 0.55 : Math.cos(a) * v, vy = aimed ? -v : Math.min(Math.sin(a) * v, p.grounded ? -v * 0.5 : v);
    p.bail(); p.launch(vx, vy); p.launched = 12; p.setBall(true); if (aimed) p.facing = Math.sign(vx) || p.facing;
    this.hit = 16; this.w.score(10); this.w.effect('bump', this.x, this.y); this.w.shake(2);
  }
});

define('hoop', {
  label: 'Dash ring', group: 'Movement', w: 60, h: 60,
  props: { angle: num('Angle', 90, -180, 180, 5), power: num('Power', 15, 6, 26, 0.5) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = this.hh = 24; this.homing = true; this.cool = 0; this.a = (this.get('angle') * Math.PI) / 180; }
  update(p) {
    this.t++; if (this.cool > 0) this.cool--; this.homing = this.cool === 0;
    if (this.cool > 0 || !p.canAct || !this.passed(p, 36)) return;
    // always thrown from the middle, so a chain of rings goes the same way every time
    const s = Math.sin(this.a), c = -Math.cos(this.a), v = this.get('power');
    p.x = this.x; p.y = this.y; p.launch(s * v, c * v, { lock: 14 }); p.launched = 60;
    this.cool = 40; this.w.score(20); this.w.effect('hoop', this.x, this.y, { a: this.a });
  }
});

define('flip', {
  label: 'Gravity gate', group: 'Movement', w: 40, h: 260,
  props: { height: num('Height', 260, 60, 900, 10), right: pick('Moving right, fall', 'up', ['up', 'down']), left: pick('Moving left, fall', 'down', ['up', 'down']) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = 14; this.hh = this.get('height') / 2; this.fire = 0; }
  update(p) {
    this.t++; if (this.fire > 0) this.fire--;
    if (Math.abs(p.y - this.y) > this.hh + 12) return;
    const to = p.px < this.x && p.x >= this.x ? this.get('right') : p.px > this.x && p.x <= this.x ? this.get('left') : null, g = to === 'up' ? -1 : 1;
    if (to && g !== p.grav) { p.setGravity(g); this.fire = 24; }
  }
});

define('portal', {
  label: 'Warp gate', group: 'Movement', w: 50, h: 96,
  props: { link: num('Pair number', 1, 1, 99), angle: num('Throws out at', 90, -180, 180, 15) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = 22; this.hh = 44; this.cool = 0; this.link = this.get('link'); this.a = (this.get('angle') * Math.PI) / 180; }
  get partner() { return (this.other ??= this.w.entities.find((e) => e.type === 'portal' && e !== this && e.link === this.link)); }
  /** In here, out of the partner: just as fast, but in the direction that one faces. */
  update(p) {
    this.t++; if (this.cool > 0) { this.cool--; return; }
    const o = this.partner; if (!o || !p.canAct || !(this.touches(p) || this.passed(p, 30))) return;
    const v = clamp(p.speed, 9, 25), s = Math.sin(o.a), c = -Math.cos(o.a), ball = p.attacking && !p.board, x = o.x + s * 24, y = o.y + c * 24;
    this.w.effect('warp', this.x, this.y, { a: this.a }); this.w.camera.jump(x - p.x, y - p.y);
    p.launch(s * v, c * v, { lock: 14 }); p.x = p.px = x; p.y = p.py = y; p.launched = 40; if (ball) p.setBall(true); p.loopState.clear();
    this.cool = o.cool = 45; this.w.effect('warp', o.x, o.y, { a: o.a, snd: '' }); this.w.event('warp', x, y);
  }
});

// ---------------------------------------------------------------- platforms

export function slab(w, h, oneway) {
  const a = -w / 2, b = w / 2;
  return oneway
    ? buildSegments([{ x: a, y: 0 }, { x: b, y: 0 }], false, { oneway: true, open: true })
    : buildSegments([{ x: a, y: 0 }, { x: b, y: 0 }, { x: b, y: h }, { x: a, y: h }], true, {});
}

export class Solid extends Entity {
  attach(segs) { this.col = makeCollider(segs, this.x, this.y); this.w.col.dynamic.add(this.col); }
  sync() { this.col.dx = this.x - this.col.x; this.col.dy = this.y - this.col.y; this.col.x = this.x; this.col.y = this.y; }
  remove() { super.remove(); this.col.enabled = false; this.w.col.dynamic.delete(this.col); }
  get ridden() { const p = this.w.player; return p.grounded && p.ground?.owner === this.col; }
}

define('platform', {
  label: 'Moving platform', group: 'Platforms', w: 96, h: 18,
  props: {
    width: num('Width', 96, 40, 400, 8), mode: pick('Motion', 'x', ['still', 'x', 'y', 'circle', 'ferry']),
    range: num('Range', 110, 0, 1200, 10), period: num('Period (frames)', 240, 60, 1200, 10), phase: num('Phase', 0, 0, 1, 0.05),
  },
}, class extends Solid {
  constructor(w, d) { super(w, d); this.always = true; this.hw = this.get('width') / 2; this.hh = 10; this.sag = 0; this.ride = 0; [this.x, this.y] = this.at(w.frame); this.attach(slab(this.hw * 2, 18, true)); }
  at(f) {
    const m = this.get('mode'), r = this.get('range'), a = (f / this.get('period') + this.get('phase')) * TAU;
    if (m === 'x') return [this.d.x + Math.sin(a) * r, this.d.y];
    if (m === 'y') return [this.d.x, this.d.y + Math.sin(a) * r];
    if (m === 'circle') return [this.d.x + Math.cos(a) * r, this.d.y + Math.sin(a) * r];
    if (m === 'ferry') return [this.d.x + (0.5 - 0.5 * Math.cos(clamp(this.ride / this.get('period'), 0, 1) * Math.PI)) * r, this.d.y];
    return [this.d.x, this.d.y];
  }
  update() {
    this.px = this.x; this.py = this.y;
    this.sag = approach(this.sag, this.ridden ? 5 : 0, 0.8);
    if (this.get('mode') === 'ferry') this.ride = clamp(this.ride + (this.ridden ? 1 : -1), 0, this.get('period'));
    const [x, y] = this.at(this.w.frame);
    this.x = x; this.y = y + this.sag; this.sync();
  }
});

define('crumble', {
  label: 'Crumbling platform', group: 'Platforms', w: 80, h: 18,
  props: { width: num('Width', 80, 32, 320, 8), delay: num('Delay (frames)', 26, 4, 120) },
}, class extends Solid {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = 10; this.state = 0; this.vy = 0; this.attach(slab(this.hw * 2, 18, true)); }
  update() {
    this.py = this.y;
    if (this.state === 0 && this.ridden) { this.state = 1; this.t = 0; }
    if (this.state === 1 && ++this.t > this.get('delay')) { this.state = 2; this.t = 0; this.col.enabled = false; this.w.effect('crumble', this.x, this.y, { w: this.hw * 2 }); }
    if (this.state === 2) {
      this.vy += 0.35; this.y += this.vy; this.t++;
      if (this.t > 230) { this.state = 0; this.vy = 0; this.y = this.py = this.d.y; this.col.enabled = true; this.t = 0; }
    }
  }
});

define('phase', {
  label: 'Phase block', group: 'Platforms', w: 80, h: 18,
  props: { width: num('Width', 80, 32, 320, 8), on: num('Solid frames', 110, 20, 600, 5), off: num('Gone frames', 70, 10, 600, 5), offset: num('Offset', 0, 0, 1200, 5) },
}, class extends Solid {
  constructor(w, d) { super(w, d); this.always = true; this.hw = this.get('width') / 2; this.hh = 10; this.attach(slab(this.hw * 2, 18, true)); this.update(); }
  update() {
    const on = this.get('on'), cyc = on + this.get('off');
    const k = (this.w.frame + this.get('offset')) % cyc;
    this.solid = k < on; this.left = on - k; this.back = cyc - k; this.col.enabled = this.solid;
  }
});

const COLORS = ['cyan', 'amber'];

define('toggle', {
  label: 'Color switch', group: 'Platforms', w: 44, h: 44, props: { sets: pick('Turns on', 'swap', ['swap', ...COLORS]) },
}, class extends Entity {
  constructor(w, d) { super(w, d); this.hw = this.hh = 18; this.homing = true; this.hit = 0; }
  update(p) {
    this.t++; if (this.hit > 0) this.hit--;
    const w = this.w, sets = this.get('sets'), body = p.canAct && p.attacking && this.touches(p); this.homing = this.hit === 0 && sets !== w.color;
    if (this.hit > 0 || (!body && !w.slashHits(this))) return;
    const to = sets === 'swap' ? COLORS[w.color === 'cyan' ? 1 : 0] : sets; this.hit = 26;
    if (to !== w.color) { w.color = to; w.score(20); w.shake(3); }
    w.effect('toggle', this.x, this.y, { color: to }); if (body && !p.grounded) p.bounce(8.5);
  }
});

define('colorblock', {
  label: 'Color block', group: 'Platforms', w: 96, h: 24,
  props: { width: num('Width', 96, 24, 600, 8), height: num('Height', 24, 16, 400, 8), color: pick('Color', 'cyan', COLORS) },
}, class extends Solid {
  constructor(w, d) {
    super(w, d); this.always = true; this.hw = this.get('width') / 2; this.hh = this.get('height') / 2; this.solid = w.color === this.get('color'); this.k = this.solid ? 1 : 0;
    this.attach(slab(this.hw * 2, this.hh * 2, this.hh <= 12)); this.col.enabled = this.solid; // thin ones can be jumped through from below
  }
  get box() { return { x: this.x - this.hw, y: this.y, w: this.hw * 2, h: this.hh * 2 }; }
  update(p) {
    const on = this.w.color === this.get('color');
    if (on !== this.solid && !(on && this.touches(p))) this.solid = this.col.enabled = on; // never closes around Flash
    this.k = approach(this.k, this.solid ? 1 : 0, 0.12);
  }
});

define('breakable', {
  label: 'Breakable wall', group: 'Platforms', w: 48, h: 96,
  props: { width: num('Width', 48, 24, 300, 8), height: num('Height', 96, 24, 400, 8), kind: pick('Opened by', 'any', ['any', 'pound']) },
}, class extends Solid {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.hh = this.get('height') / 2; this.y = this.py = d.y - this.hh * 2; this.attach(slab(this.hw * 2, this.hh * 2, false)); }
  get box() { return { x: this.x - this.hw, y: this.y, w: this.hw * 2, h: this.hh * 2 }; }
  smash(p) {
    if (this.dead) return;
    this.remove(); this.w.shake(6); this.w.score(100, this.x, this.y); this.w.effect('smash', this.x, this.y + this.hh, { w: this.hw * 2, h: this.hh * 2 });
  }
  update(p) {
    const b = this.box, k = this.get('kind');
    if (this.w.slashHits(this) && k === 'any') return this.smash(p);
    if (p.mode !== 'free') return;
    const reach = Math.max(12, Math.abs(p.gsp), Math.abs(p.vx), Math.abs(p.vy));
    const near = rectsOverlap({ x: b.x - reach, y: b.y + 4, w: b.w + reach * 2, h: b.h - 8 }, p.box);
    const above = rectsOverlap({ x: b.x, y: b.y - 40, w: b.w, h: 60 }, p.box);
    const fast = p.board ? Math.abs(p.gsp) > 6 : p.ball ? p.grounded && Math.abs(p.gsp) > 3 : false;
    if (k === 'any' && near && (fast || p.dashTime > 0 || p.homing > 0 || p.overdrive > 0)) return this.smash(p);
    if (above && p.pound > 6) this.smash(p);
  }
});

// ---------------------------------------------------------------- hazards

export class Hazard extends Entity {
  get danger() { return true; } // red outline and warning arrows
  hit(p, opts) { return p.hurt(this.x, opts); }
}

define('spikes', {
  label: 'Spikes', group: 'Hazards', w: 64, h: 22,
  props: { width: num('Width', 64, 16, 640, 16), side: pick('Points', 'up', ['up', 'down', 'left', 'right']) },
}, class extends Hazard {
  get box() {
    const w = this.get('width'), s = this.get('side');
    if (s === 'up') return { x: this.x - w / 2 + 4, y: this.y - 18, w: w - 8, h: 18 };
    if (s === 'down') return { x: this.x - w / 2 + 4, y: this.y, w: w - 8, h: 18 };
    if (s === 'left') return { x: this.x - 18, y: this.y - w / 2 + 4, w: 18, h: w - 8 };
    return { x: this.x, y: this.y - w / 2 + 4, w: 18, h: w - 8 };
  }
  update(p) { if (this.touches(p)) this.hit(p); }
});

define('laser', {
  label: 'Laser gate', group: 'Hazards', w: 16, h: 120,
  props: { length: num('Length', 120, 30, 600, 10), angle: num('Angle', 0, -180, 180, 15), on: num('On frames', 70, 0, 600, 5), off: num('Off frames', 80, 0, 600, 5), offset: num('Offset', 0, 0, 1200, 5) },
}, class extends Hazard {
  constructor(w, d) { super(w, d); const a = (this.get('angle') * Math.PI) / 180, l = this.get('length'); this.ex = this.x + Math.sin(a) * l; this.ey = this.y - Math.cos(a) * l; this.update(null); }
  update(p) {
    const on = this.get('on'), cyc = on + this.get('off') || 1, k = (this.w.frame + this.get('offset')) % cyc;
    this.live = k < on; this.warn = !this.live && cyc - k < 24;
    if (!p || !this.live) return;
    const b = p.box, n = Math.ceil(this.get('length') / 10);
    for (let i = 0; i <= n; i++) {
      const x = this.x + ((this.ex - this.x) * i) / n, y = this.y + ((this.ey - this.y) * i) / n;
      if (x > b.x - 3 && x < b.x + b.w + 3 && y > b.y && y < b.y + b.h) { this.hit(p); return; }
    }
  }
  /** Would somebody who leaves x, y along ux, uy at v px a frame meet this beam on the next d px while it is on? */
  bars(x, y, ux, uy, d, v) {
    const bx = this.ex - this.x, by = this.ey - this.y, k = ux * by - uy * bx; if (Math.abs(k) < 1e-6) return false;
    const t = ((this.x - x) * by - (this.y - y) * bx) / k, u = ((this.x - x) * uy - (this.y - y) * ux) / k, pad = 24 / this.get('length'); if (t < 0 || t > d || u < -pad || u > 1 + pad) return false;
    const on = this.get('on'), cyc = on + this.get('off') || 1, at = (this.w.frame + this.get('offset') + t / v) % cyc; return at < on + 4 || at > cyc - 4;
  }
});

define('mace', {
  label: 'Swinging mace', group: 'Hazards', w: 40, h: 40,
  props: { length: num('Chain length', 120, 40, 400, 10), arms: num('Arms', 1, 1, 4), period: num('Period (frames)', 200, 60, 900, 10), swing: num('Swing (0 is a full circle)', 0, 0, 170, 5), phase: num('Phase', 0, 0, 1, 0.05) },
}, class extends Hazard {
  constructor(w, d) { super(w, d); this.hw = this.hh = 18; this.l = this.get('length'); this.reach = this.l + 24; }
  /** Where the ball of one arm is. At angle 0 it hangs straight down. */
  ball(i, f = this.w.frame) {
    const k = f / this.get('period') + this.get('phase'), sw = this.get('swing'), a = sw ? Math.sin(k * TAU) * ((sw * Math.PI) / 180) + (i / this.get('arms')) * TAU : (k + i / this.get('arms')) * TAU;
    return [this.x + Math.sin(a) * this.l, this.y + Math.cos(a) * this.l];
  }
  update(p) {
    this.t++;
    for (let i = 0; i < this.get('arms'); i++) { const [x, y] = this.ball(i); if (Math.hypot(p.x - x, p.y - y) < 17 + p.hr * 0.75) { p.hurt(x); return; } }
  }
});

define('goo', {
  label: 'Null pool', group: 'Hazards', w: 160, h: 30, props: { width: num('Width', 160, 32, 4000, 16), height: num('Depth', 60, 20, 600, 10) },
}, class extends Hazard {
  get box() { const w = this.get('width'); return { x: this.x - w / 2, y: this.y + 8, w, h: this.get('height') }; }
  update(p) { this.t++; if (this.touches(p)) { if (this.hit(p) && p.mode === 'hurt') p.vy = -10; } }
});

define('meteor', {
  label: 'Falling debris', group: 'Hazards', w: 200, h: 24,
  props: { width: num('Spread', 260, 0, 1200, 20), period: num('Period (frames)', 80, 20, 400, 5), fall: num('Fall height', 420, 100, 1000, 20) },
}, class extends Hazard {
  constructor(w, d) { super(w, d); this.rocks = []; this.n = 0; this.hw = this.get('width') / 2 + 60; }
  update(p) {
    if (++this.t % this.get('period') === 1) {
      const x = this.d.x + (this.w.rng.next() - 0.5) * this.get('width');
      const y0 = this.d.y - this.get('fall'), h = this.w.col.raycast(x, y0, 0, 1, this.get('fall') + 300, null);
      if (h) this.rocks.push({ x, y: y0, ey: h.y, vy: 2, warn: 42, s: this.n++ });
    }
    for (const r of this.rocks) {
      if (r.warn > 0) { r.warn--; continue; }
      r.py = r.y; r.vy = Math.min(r.vy + 0.28, 11); r.y += r.vy;
      if (Math.abs(p.x - r.x) < 26 && Math.abs(p.y - r.y) < 36) { if (p.attacking || p.plowing) { r.gone = true; this.w.score(20); } else p.hurt(r.x); }
      if (r.y > r.ey - 10) { r.gone = true; if (Math.abs(p.x - r.x) < 500) this.w.shake(3); }
      if (r.gone) this.w.effect('rock', r.x, r.y);
    }
    this.rocks = this.rocks.filter((r) => !r.gone);
  }
});

define('lightning', {
  label: 'Lightning strike', group: 'Hazards', w: 60, h: 160,
  props: { width: num('Width', 60, 30, 300, 10), height: num('Column height', 620, 80, 2000, 20), period: num('Period (frames)', 170, 80, 800, 5), warn: num('Warning (frames)', 56, 30, 200, 2), offset: num('Offset', 0, 0, 1600, 5) },
}, class extends Hazard {
  constructor(w, d) { super(w, d); this.hw = this.get('width') / 2; this.update(null); }
  /** Frames until the next strike; 0 while one is on. None comes before a full warning could be given. */
  get next() { const f = this.w.frame, k = (f + this.get('offset')) % this.get('period'); return k < 9 && f - k >= this.get('warn') ? 0 : this.get('period') - k; }
  get box() { const h = this.get('height'); return { x: this.x - this.hw, y: this.y - h, w: this.hw * 2, h }; }
  update(p) {
    const n = this.next, warn = this.get('warn');
    this.live = n === 0; this.warn = n > 0 && n <= warn ? 1 - n / warn : 0;
    if (!p) return;
    if (n === warn) this.w.sound('charged', this.x, this.y);
    if (this.live && !this.was) { this.w.effect('strike', this.x, this.y); if (Math.abs(p.x - this.x) < 420) this.w.shake(5); }
    this.was = this.live;
    if (this.live && this.touches(p)) this.hit(p);
  }
  /** As with a laser: is a strike due while he would be in the column? */
  bars(x, y, ux, uy, d, v) {
    const a = ((this.x - Math.sign(ux) * (this.hw + 16) - x) / (ux || 1e-6)), b = a + (this.hw * 2 + 32) / Math.abs(ux || 1e-6), top = this.y - this.get('height'); if (b < 0 || a > d || y + uy * Math.max(0, a) > this.y || y + uy * Math.max(0, a) < top) return false;
    const n = this.next; return n >= Math.max(0, a) / v - 9 && n <= Math.min(b, d) / v + 3;
  }
});

/** A strike called down once, by a boss. */
class Strike extends Hazard {
  constructor(w, d) { super(w, d); this.type = 'lightning'; this.d = { type: 'lightning', x: d.x, y: d.y, width: 58, height: 620 }; this.hw = 29; this.life = d.warn + 9; this.full = d.warn; this.live = false; this.warn = 0; w.sound('charged', d.x, d.y); }
  get box() { return { x: this.x - this.hw, y: this.y - 620, w: this.hw * 2, h: 620 }; }
  update(p) {
    this.life--; this.live = this.life < 9; this.warn = this.live ? 0 : 1 - (this.life - 9) / this.full;
    if (this.life === 8) { this.w.effect('strike', this.x, this.y); this.w.shake(6); }
    if (this.live && this.touches(p)) this.hit(p);
    if (this.life <= 0) this.remove();
  }
}

define('tide', {
  label: 'Chase wall', group: 'Hazards', w: 40, h: 300,
  props: { length: num('Chase length', 5000, 500, 20000, 100), speed: num('Speed', 7, 2, 14, 0.25), lead: num('Head start', 560, 200, 1200, 20), near: num('How close it follows a ride', 620, 150, 1200, 10), look: pick('Looks like', 'null', ['null', 'storm', 'stampede', 'avalanche']) },
}, class extends Hazard {
  constructor(w, d) { super(w, d); this.always = true; this.active = false; this.wall = d.x - this.get('lead'); this.vx = 0; }
  update(p) {
    this.t++;
    const end = this.d.x + this.get('length');
    if (!this.active) { if (p.x > this.d.x && p.x < end && p.canAct) { this.active = true; this.wall = Math.max(this.wall, p.x - this.get('lead')); this.w.score(0, p.x, p.y - 60, 'RUN!'); this.w.shake(20); this.w.sound('bosswake', p.x, p.y); } return; }
    if (this.over) { this.vx = Math.max(0, this.vx - 0.2); this.fadeT++; if (this.fadeT > 90) this.remove(); return; }
    // Pressure follows your furthest progress. It speeds up for fast players, eases
    // off when close, and holds back in loops, where you have to double back.
    this.reach = Math.max(this.reach ?? p.x, p.x);
    const gap = this.reach - this.wall, looping = p.grounded && Math.abs(p.angle) > 1;
    const base = this.get('speed'), near = p.board ? this.get('near') : 620, lost = !p.board && this.get('near') < 620 && gap < 400; // a ride that is just lost gets a moment to run
    const want = looping ? (p.x - this.wall < 320 ? 0 : 3) : gap > near ? Math.min(20, base + (gap - near) * (near < 620 ? 0.09 : 0.05)) : base * (lost ? 0.5 : gap < 240 ? 0.55 : gap < 400 ? 0.85 : 1);
    this.vx = approach(this.vx, want, want < this.vx ? 1.6 : 0.25); this.wall += this.vx;
    if (this.t % 12 === 0) this.w.shake(2);
    if (p.x < this.wall + 20 && p.mode !== 'dead') p.hurt(this.wall, { kill: true });
    if (this.wall > end || p.x > end + 500) { this.over = true; this.fadeT = 0; }
  }
});

// ---------------------------------------------------------------- enemies

/** After a blow on its guard an enemy slides back this fast, in px a frame, and is dizzy for this long, in frames. */
const KNOCKED = 12, DIZZY = 54;

export class Enemy extends Entity {
  get danger() { return true; } // red outline and warning arrows
  constructor(w, d) { super(w, d); this.homing = true; this.hp = 1; this.flash = 0; this.dir = this.get('dir') ? +this.get('dir') : -1; this.points = 100; this.reel = 0; }
  /** Shared contact rules. Returns true if the enemy was destroyed. */
  fight(p) {
    if (this.flash > 0) this.flash--;
    if (this.trampled(p)) return true;
    if (this.flash === 0 && this.w.slashHits(this)) return this.damage(p, 'slash');
    if (!p.canAct || !this.touches(p)) return false;
    if (p.attacking && this.vulnerable(p)) return this.damage(p, 'body');
    if (p.attacking || p.stun > 0 || (p.slash > 0 && this.stagger && !this.vulnerable(p))) { if (this.flash === 0 && p.stun === 0) this.deflect(p); return false; } // he is swinging: the guard stops the staff, not him
    if (this.flash === 0) p.hurt(this.x);
    return false;
  }
  /** A hoverboard or a strider at speed goes straight through anything smaller than a boss, guard or no guard, and does not slow down. */
  trampled(p) {
    if (!p.plowing || !p.canAct || this.isBoss || !this.touches(p)) return false;
    this.hp = 0; this.kill(p); return true;
  }
  /**
   * Flash hit a guard: a shield, tusks, or spikes and quills. It costs him nothing, and he only hops back a little.
   * Whoever held it up is knocked back much farther and is dizzy for a moment, with the guard down. Bosses and plants stay where they are.
   */
  deflect(p, dir = Math.sign(p.x - this.x) || -p.facing) {
    this.flash = 12; this.w.effect('clang', this.x + dir * 20, this.y); p.repel(dir, this.isBoss); if (!this.stagger) return;
    this.reel = DIZZY; this.reelV = -dir * KNOCKED; this.locks = this.homing; this.homing = true; this.stagger(DIZZY);
  }
  /** Sliding back from that blow, then standing there dizzy: it hurts nobody, and any hit counts. True while it lasts. */
  reeling(p) {
    if (!this.reel) return false; if (--this.reel === 0) { this.homing = this.locks; return false; } if (this.flash > 0) this.flash--;
    if (Math.abs(this.reelV) > 0.5) { if (!slide(this, this.reelV)) this.reelV = 0; this.reelV *= 0.9; if (this.reel % 3 === 0) this.w.effect('dust', this.x, this.y + this.hh); }
    if (this.trampled(p) || this.flash > 0) return true;
    if (this.w.slashHits(this)) this.damage(p, 'slash'); else if (p.canAct && p.attacking && p.stun === 0 && this.touches(p)) this.damage(p, 'body');
    return true;
  }
  vulnerable() { return true; }
  damage(p, how) {
    this.hp--; this.flash = 14;
    if (how === 'body') {
      if (!p.grounded) p.bounce(p.vy * p.grav > 0 || p.homing ? undefined : 3);
      if (this.hp > 0 && p.grounded) p.gsp *= -0.6;
    }
    if (this.hp > 0) { this.w.effect('hit', this.x, this.y, { snd: 'bosshit' }); return false; }
    this.kill(p);
    return true;
  }
  kill(p) {
    if (this.dead) return;
    this.remove(); p.chain++;
    this.w.stats.kills++;
    this.w.score(this.points * Math.min(p.chain, 8), this.x, this.y - 14, p.chain > 1 ? `${this.points * Math.min(p.chain, 8)} x${p.chain}` : String(this.points));
    this.w.effect('explode', this.x, this.y); this.w.shake(3);
    p.volts += 1;
  }
  sees(p, range, h = 220) { return p.canAct && Math.abs(p.x - this.x) < range && Math.abs(p.y - this.y) < h; }
  shoot(a, v, kind = 'orb') { this.w.spawn(new Shot(this.w, { type: 'shot', x: this.x, y: this.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, kind })); }
}

export class Shot extends Entity {
  constructor(w, d) { super(w, d); this.vx = d.vx; this.vy = d.vy; this.hw = this.hh = 7; this.kind = d.kind; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    if (this.kind === 'seek' && this.t < 90) { const a = Math.atan2(p.y - this.y, p.x - this.x); this.vx = approach(this.vx, Math.cos(a) * 3.4, 0.09); this.vy = approach(this.vy, Math.sin(a) * 3.4, 0.09); }
    if (this.kind === 'clod' || this.kind === 'ice') this.vy += 0.16;
    this.x += this.vx; this.y += this.vy;
    if (this.w.slashHits(this) || ((p.shield || p.plowing || ((this.kind === 'clod' || this.kind === 'ice') && p.attacking)) && this.touches(p))) { this.pop(); return; } // a clod of earth breaks on a spin, and nothing small stops a ride
    if (this.touches(p)) { if (p.hurt(this.x)) this.pop(); }
    if (this.t > 220 || (this.t % 3 === 0 && this.kind !== 'wave' && this.w.col.isInside(this.x, this.y, null))) this.pop();
  }
  pop() { this.remove(); if (this.kind === 'ice' || this.kind === 'shard') this.w.effect(this.kind === 'ice' ? 'ice' : 'shards', this.x, this.y); else if (this.kind === 'clod' || this.kind === 'quill') this.w.effect(this.kind === 'clod' ? 'rubble' : 'dust', this.x, this.y); else this.w.effect('zap', this.x, this.y); }
}

/** Ground shockwave from slams. */
export class Wave extends Entity {
  constructor(w, d) { super(w, d); this.type = 'wave'; this.kind = d.kind; this.vx = d.vx; this.hw = 10; this.hh = 14; }
  update(p) {
    this.t++; this.px = this.x; this.x += this.vx;
    const h = this.w.col.raycast(this.x, this.y - 30, 0, 1, 80, null);
    if (!h || this.t > 110) { this.remove(); return; }
    this.y = h.y - 12;
    if (this.touches(p)) p.hurt(this.x);
  }
}

export const walkProps = { dir: pick('Facing', -1, [-1, 1]) }, climbProps = { ...walkProps, mount: pick('Walks on', 'floor', ['floor', 'ceiling']) };

/** Ground patrol: walk, turn at walls and ledges. */
export function patrol(e, speed) { if (slide(e, e.dir * speed)) return true; e.dir *= -1; return false; }

/** Along the ground by v px, or not at all when there is a wall or a ledge. Ceiling walkers (e.g is -1) do the same in the mirrored world. */
export function slide(e, v) {
  const g = e.g ?? 1, w = g > 0 ? e.w.col : e.w.upside, foot = e.hh, y = e.y * g, dir = Math.sign(v);
  const wall = w.raycast(e.x, y, dir, 0, e.hw + 4, null, { solidOnly: true });
  const ahead = w.raycast(e.x + dir * (e.hw + 2), y - 6, 0, 1, foot + 26, null);
  if ((wall && Math.abs(wall.seg.nx) > 0.75) || !ahead) return false;
  e.x += v;
  const h = w.raycast(e.x, y - 14, 0, 1, foot + 44, null);
  if (h) { e.y = (h.y - foot) * g; e.angle = h.angle; }
  return true;
}

export function settle(e) {
  const g = (e.g = e.get('mount') === 'ceiling' ? -1 : 1), h = (g > 0 ? e.w.col : e.w.upside).raycast(e.x, e.y * g - 40, 0, 1, 160, null);
  if (h) { e.y = e.py = (h.y - e.hh) * g; e.angle = wrapAngle(h.angle); } else e.angle = 0;
}

define('skitter', { label: 'Skitter', group: 'Enemies', w: 38, h: 28, props: climbProps }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 18; this.hh = 13; this.state = 'walk'; settle(this); }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    if (this.state === 'walk') {
      patrol(this, 1);
      if (this.sees(p, 190, 50) && Math.sign(p.x - this.x) === this.dir && this.t > 40) { this.state = 'wind'; this.t = 0; }
    } else if (this.state === 'wind') { if (this.t > 26) { this.state = 'rush'; this.t = 0; } }
    else if (!patrol(this, 3.4) || this.t > 70) { this.state = 'walk'; this.t = 0; }
    this.fight(p);
  }
});

define('urchin', { label: 'Urchin (spiked)', group: 'Enemies', w: 40, h: 32, props: climbProps }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 18; this.hh = 15; this.homing = false; this.points = 200; settle(this); }
  // spikes on top: roll, dash or slash it from the side
  vulnerable(p) { return p.overdrive > 0 || p.dashTime > 0 || (p.ball && p.grounded) || p.spin > 0; }
  stagger() {}
  update(p) { this.t++; this.px = this.x; this.py = this.y; if (this.reeling(p)) return; patrol(this, 0.6); this.fight(p); }
});

define('gazer', { label: 'Gazer drone', group: 'Enemies', w: 38, h: 38, props: { range: num('Hover range', 40, 0, 300, 10), fire: pick('Shoots', 'yes', ['yes', 'no']) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = this.hh = 16; this.charge = 0; this.cool = 60; this.look = 0; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    this.x = this.d.x + Math.sin(this.t * 0.02) * this.get('range'); this.y = this.d.y + Math.sin(this.t * 0.045) * 10;
    if (p.x !== this.x) this.dir = Math.sign(p.x - this.x);
    if (this.cool > 0) this.cool--;
    else if (this.get('fire') === 'yes' && (this.charge > 0 || this.sees(p, 330))) {
      if (++this.charge === 1) this.w.effect('aim', this.x, this.y);
      if (this.charge > 42) { this.shoot(Math.atan2(p.y - this.y, p.x - this.x), 4.2); this.w.sound('orb', this.x, this.y); this.charge = 0; this.cool = 105; }
    }
    this.fight(p);
  }
});

define('bat', { label: 'Murkwing bat', group: 'Enemies', w: 44, h: 30, props: {} }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 17; this.hh = 13; this.state = 'perch'; this.points = 150; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    if (this.state === 'perch') { this.y = this.d.y + Math.sin(this.t * 0.05) * 4; if (this.sees(p, 280, 300) && this.t > 30) { this.state = 'swoop'; this.t = 0; this.vx = clamp((p.x + (p.x - p.px) * 24 - this.x) / 46, -7, 7); this.vy = clamp((p.y - this.y) / 24, -6, 9); this.dir = Math.sign(this.vx) || -1; } }
    else {
      this.vy -= 0.19; this.x += this.vx; this.y += this.vy;
      if (this.t > 95 || this.y < this.d.y - 30) { this.state = 'return'; }
      if (this.state === 'return') {
        const dx = this.d.x - this.x, dy = this.d.y - this.y, l = Math.hypot(dx, dy);
        this.vx = approach(this.vx, (dx / (l || 1)) * 4, 0.3); this.vy = approach(this.vy, (dy / (l || 1)) * 4, 0.45); this.dir = Math.sign(this.vx) || this.dir;
        if (l < 14) { this.state = 'perch'; this.t = -30; this.x = this.d.x; }
      }
    }
    this.fight(p);
  }
});

define('turret', { label: 'Turret', group: 'Enemies', w: 36, h: 30, props: { mount: pick('Mounted on', 'floor', ['floor', 'ceiling']), burst: num('Burst', 3, 1, 6) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 16; this.hh = 14; this.up = this.get('mount') === 'floor' ? -1 : 1; if (this.up < 0) settle(this); else this.y += 14; this.py = this.y; this.aim = this.up < 0 ? -2.4 : 2.4; this.cool = 70; this.shots = 0; this.points = 150; }
  update(p) {
    this.t++;
    if (this.sees(p, 380, 260)) {
      let a = Math.atan2(p.y - this.y, p.x - this.x);
      if (this.up < 0) a = a > 0 ? (a > Math.PI / 2 ? -Math.PI + 0.1 : -0.1) : a; else a = a < 0 ? (a < -Math.PI / 2 ? Math.PI - 0.1 : 0.1) : a;
      this.aim = approach(this.aim, a, 0.045);
      if (this.cool > 0) this.cool--;
      else { this.shoot(this.aim, 5, 'bolt'); this.w.effect('zap', this.x + Math.cos(this.aim) * 20, this.y + Math.sin(this.aim) * 20, { snd: 'bolt' }); this.recoil = 6; this.shots++; this.cool = this.shots % this.get('burst') === 0 ? 95 : 11; }
    } else this.cool = Math.max(this.cool, 40);
    if (this.recoil > 0) this.recoil--;
    this.fight(p);
  }
});

define('ray', { label: 'Sky ray', group: 'Enemies', w: 66, h: 26, props: { range: num('Glide range', 130, 0, 900, 10), period: num('Period (frames)', 260, 80, 900, 10), phase: num('Phase', 0, 0, 1, 0.05) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 27; this.hh = 11; this.points = 150; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    const a = (this.w.frame / this.get('period') + this.get('phase')) * TAU;
    this.x = this.d.x + Math.sin(a) * this.get('range'); this.y = this.d.y + Math.sin(a * 2) * 9;
    if (this.get('range')) this.dir = Math.cos(a) < 0 ? -1 : 1;
    this.fight(p);
  }
  /** A springy back: bouncing off one sends you higher than anything else. */
  damage(p, how) { const r = super.damage(p, how); if (how === 'body' && !p.grounded) p.bounce(10); return r; }
});

define('magnet', { label: 'Magnet drone', group: 'Enemies', w: 46, h: 46, props: { range: num('Hover range', 40, 0, 300, 10), pull: num('Pull', 1, 0, 3, 0.25) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 18; this.hh = 17; this.points = 200; this.on = false; this.t = Math.abs(d.x | 0) % 120; }
  /** Rests, then drags Flash towards itself for a while: against you on the ground, a free lift in the air. */
  update(p) {
    this.t++; this.x = this.d.x + Math.sin(this.t * 0.018) * this.get('range'); this.y = this.d.y + Math.sin(this.t * 0.04) * 8;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1, k = this.get('pull') * (1 - d / 330), c = this.t % 200; this.dir = Math.sign(dx) || 1;
    this.on = c > 70 && c < 176; if (c === 71 && this.sees(p, 420, 300)) this.w.sound('hum', this.x, this.y);
    if (this.on && d < 300 && p.canAct && p.mode !== 'grind') { if (p.grounded) p.gsp -= Math.sign(dx) * 0.17 * k * Math.cos(p.angle); else { p.vx -= (dx / d) * 0.16 * k; p.vy -= (dy / d) * 0.2 * k; } }
    this.fight(p);
  }
});

define('lancer', { label: 'Lancer (shielded)', group: 'Enemies', w: 56, h: 52, props: walkProps }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 19; this.hh = 25; this.points = 300; this.state = 'walk'; this.behind = 0; settle(this); }
  go(s) { this.state = s; this.t = 0; }
  stagger(n) { this.go('tired'); this.t = 70 - n; this.behind = 0; }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y; if (this.reeling(p)) return;
    const ahead = (p.x - this.x) * this.dir > 0;
    if (this.state === 'walk') {
      patrol(this, 0.7);
      this.behind = !ahead && this.sees(p, 200, 90) ? this.behind + 1 : 0;
      if (this.behind > 45) { this.dir *= -1; this.behind = 0; }
      if (ahead && this.t > 40 && this.sees(p, 230, 60)) this.go('wind');
    } else if (this.state === 'wind') { if (this.t > 32) { this.go('thrust'); this.w.sound('dash', this.x, this.y); } }
    else if (this.state === 'thrust') { if (!patrol(this, 5) || this.t > 34) this.go('tired'); }
    else if (this.t > 70) this.go('walk');
    this.fight(p);
  }
  /** The shield covers the front; it drops for a moment after a charge. */
  guarded(p) { return this.state !== 'tired' && (p.x - this.x) * this.dir > 4 && p.y + p.hr > this.y - this.hh + 14 && p.overdrive === 0; }
  fight(p) {
    if (this.flash > 0) this.flash--;
    const slash = this.w.slashHits(this), body = p.canAct && this.touches(p);
    if (this.trampled(p)) return true;
    if (this.guarded(p) && (slash || body)) { // running into the shield is as harmless as hitting it; only the thrust of the lance hurts
      if (this.flash === 0 && p.stun === 0) { if (slash || p.attacking || p.slash > 0 || this.state !== 'thrust') this.deflect(p, this.dir); else p.hurt(this.x); }
      return false;
    }
    return super.fight(p);
  }
});

define('wraith', { label: 'Glitch wraith', group: 'Enemies', w: 44, h: 52, props: { roam: num('Blink range', 120, 0, 400, 10) } }, class extends Enemy {
  constructor(w, d) { super(w, d); this.hw = 16; this.hh = 22; this.points = 300; this.vis = 0; this.t = (d.x | 0) % 100; }
  update(p) {
    this.px = this.x; this.py = this.y;
    const c = ++this.t % 190;
    if (c === 1) { const a = this.w.rng.next() * TAU, r = this.get('roam'); this.x = this.px = this.d.x + Math.cos(a) * r; this.y = this.py = this.d.y + Math.sin(a) * r * 0.35; }
    this.vis = c < 30 ? c / 30 : c < 140 ? 1 : c < 160 ? (160 - c) / 20 : 0;
    this.dir = Math.sign(p.x - this.x) || 1;
    this.homing = this.vis > 0.6;
    if (this.vis >= 1) { this.x += this.dir * 0.7; this.y += Math.sin(this.t * 0.08) * 0.6; }
    if (c === 80 && this.sees(p, 340)) for (const o of [-0.35, 0, 0.35]) this.shoot(Math.atan2(p.y - this.y, p.x - this.x) + o, 2.8, 'seek');
    if (this.vis > 0.6) this.fight(p); else if (this.flash > 0) this.flash--;
  }
});

// ---------------------------------------------------------------- boss

/** Shared by every boss: arena walls, camera lock, health, contact rules and the ending. */
export class Boss extends Enemy {
  constructor(w, d) {
    super(w, d); this.isBoss = true; this.always = true; this.hw = 34; this.hh = 34; this.hp = this.maxHp = this.get('hp'); this.homing = false; this.points = 5000;
    this.state = 'sleep'; this.x0 = d.x - this.get('width') / 2; this.x1 = d.x + this.get('width') / 2; this.floor = d.y; this.y = this.py = d.y - 520; this.eye = 0; this.phase2 = false; this.last = ''; this.sink = 0.5;
  }
  go(s) { this.state = s; this.t = 0; }
  wake() {
    this.go('enter'); this.w.boss = this; this.w.player.bail(); // a fight needs homing attacks, so no board
    this.w.camera.lock = { x0: this.x0, x1: this.x1, y: this.floor - VIEW_H * 0.8, on: this }; this.w.sound('bosswake', this.d.x, this.floor);
    const wall = (x) => { const c = makeCollider(buildSegments([{ x: -20, y: -900 }, { x: 20, y: -900 }, { x: 20, y: 60 }, { x: -20, y: 60 }], true), x, this.floor); this.w.col.dynamic.add(c); return c; };
    this.walls = [wall(this.x0 - 20), wall(this.x1 + 20)];
  }
  remove() { super.remove(); for (const c of this.walls ?? []) this.w.col.dynamic.delete(c); if (this.w.boss === this) { this.w.boss = null; this.w.camera.lock = null; } }
  /** Never the same attack twice in a row. */
  next() { this.last = this.w.rng.pick(this.attacks.filter((o) => o !== this.last)); this.go(this.last); this.side = this.x < this.d.x ? -1 : 1; this.n = 0; }
  get quick() { return this.phase2 ? 1.35 : 1; }
  get hoverY() { return this.floor - this.get('top'); }
  glide(tx, ty, k = 0.06) { this.x += clamp((tx - this.x) * k, -8, 8) * this.quick; this.y += clamp((ty - this.y) * k, -8, 8) * this.quick; }
  /** On the way in: 120 frames, then the first attack. */
  arrive() { this.glide(this.d.x, this.hoverY, 0.05); }
  /** Between two attacks. */
  rest() { this.glide(this.d.x + Math.sin(this.w.frame * 0.02) * 220, this.hoverY + Math.sin(this.w.frame * 0.06) * 12); }
  update(p) {
    this.t++; this.px = this.x; this.py = this.y;
    this.homing = !['sleep', 'enter', 'dying'].includes(this.state);
    if (this.state === 'sleep') { if (p.x > this.x0 + 200 && p.x < this.x1 && Math.abs(p.y - this.floor) < 400 && p.canAct) this.wake(); return; }
    if (this.state === 'dying') {
      this.y += this.sink; if (this.t % 7 === 0) this.w.effect('explode', this.x + this.w.rng.range(-50, 50), this.y + this.w.rng.range(-50, 50)); if (this.t % 10 === 0) this.w.shake(6);
      if (this.t > 130) { this.w.effect('bigexplode', this.x, this.y); this.w.shake(18); this.w.score(this.points, this.x, this.y, String(this.points)); this.w.scatterVolts(this.x, this.y - 20, 24); this.w.stats.kills++; this.remove(); this.after?.(); }
      return;
    }
    if (this.state === 'enter') { this.arrive(p); this.eye = Math.min(1, this.t / 90); if (this.t === 60) this.w.score(0, this.x, this.y - 70, this.title); if (this.t > 120) this.next(); }
    else if (this.state === 'idle') { this.rest(p); if (this.t > 70 / this.quick) this.next(); }
    else this.attack(p, this.quick);
    this.x = clamp(this.x, this.x0 + 50, this.x1 - 50);
    if (this.state !== 'enter') this.fight(p);
  }
  damage(p, how) {
    if (this.flash > 0) { if (how === 'body' && !p.grounded) p.bounce(6); return false; }
    this.hp--; this.flash = 46; this.w.shake(6); this.w.effect('hit', this.x, this.y, { snd: 'bosshit' }); this.w.effect('zap', this.x, this.y, { snd: '' });
    if (how === 'body') { if (p.grounded) p.gsp = -Math.sign(p.gsp || 1) * 7; else { p.bounce(8); p.vx = (p.x < this.x ? -1 : 1) * 4.5; } }
    this.w.score(250, this.x, this.y - 40, '250');
    if (this.hp <= this.maxHp / 2) this.phase2 = true;
    if (this.hp <= 0) this.go('dying');
    return false;
  }
  fight(p) {
    if (this.flash > 0) this.flash--;
    if (this.w.slashHits(this) && this.flash === 0) return this.damage(p, 'slash');
    if (!p.canAct || !this.touches(p)) return false;
    if (p.attacking) return this.damage(p, 'body');
    if (this.flash === 0) p.hurt(this.x);
    return false;
  }
}
export const bossProps = (hp, top) => ({ width: num('Arena width', 900, 640, 1600, 20), hp: num('Hits', hp, 1, 30), top: num('Hover height', top, 100, 320, 10) });

define('warden', { label: 'Boss: Null Warden', group: 'Enemies', w: 110, h: 110, props: bossProps(8, 190) }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'NULL WARDEN'; this.song = 'boss'; this.attacks = ['sweep', 'slam', 'volley']; }
  attack(p, quick) {
    switch (this.state) {
      case 'sweep':
        if (this.t < 50) this.glide(this.side < 0 ? this.x0 + 70 : this.x1 - 70, this.floor - 62, 0.09);
        else { if (this.t === 50) this.w.sound('dash', this.x, this.y); this.x += -this.side * 7.5 * quick; this.y = approach(this.y, this.floor - 48, 1.5); if (this.x < this.x0 + 60 || this.x > this.x1 - 60) this.go('idle'); }
        break;
      case 'slam':
        if (this.t < 55) this.glide(p.x, this.hoverY - 30, 0.09);
        else if (this.t < 72) this.y -= 1.2;
        else if (this.y < this.floor - 42 && !this.down) { this.y = Math.min(this.floor - 42, this.y + 15); if (this.y >= this.floor - 42) { this.down = 1; this.w.shake(12); this.w.effect('quake', this.x, this.floor); for (const v of [-4.2, 4.2]) this.w.spawn(new Wave(this.w, { type: 'wave', x: this.x + v * 8, y: this.floor - 12, vx: v * quick })); } }
        else if (++this.down > 55 / quick) { this.down = 0; if (this.phase2 && ++this.n < 2) this.t = 10; else this.go('idle'); }
        break;
      case 'volley':
        this.glide(this.d.x + this.side * 230, this.hoverY, 0.05);
        if (this.t > 40 && this.t % Math.round(26 / quick) === 0) { const a = Math.atan2(p.y - this.y, p.x - this.x), k = this.phase2 ? 2 : 1; for (let i = -k; i <= k; i++) this.shoot(a + i * 0.3, 3.6 * quick); this.w.effect('zap', this.x, this.y, { snd: 'orb' }); }
        if (this.t > 150) this.go('idle');
        break;
    }
  }
});

define('tempest', { label: 'Boss: The Tempest', group: 'Enemies', w: 130, h: 110, props: bossProps(9, 180) }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'THE TEMPEST'; this.song = 'tempest'; this.points = 8000; this.attacks = ['sweep', 'bolts', 'gale']; }
  attack(p, quick) {
    switch (this.state) {
      case 'sweep': // dives in from high on one side, skims the floor and climbs out on the other
        if (this.t < 52) { this.glide(this.side < 0 ? this.x0 + 70 : this.x1 - 70, this.floor - 200, 0.09); this.from = this.x; }
        else {
          if (this.t === 52) this.w.sound('dash', this.x, this.y);
          this.x += -this.side * 7.2 * quick; const u = clamp((this.x - this.x0 - 60) / (this.x1 - this.x0 - 120), 0, 1); this.y = this.floor - 46 - 150 * Math.abs(u * 2 - 1) ** 2.4;
          if (this.x < this.x0 + 62 || this.x > this.x1 - 62) { if (this.phase2 && ++this.n < 2) { this.side *= -1; this.t = 26; } else this.go('idle'); }
        }
        break;
      case 'bolts': // strikes march after Flash; keep moving
        this.glide(this.d.x + Math.sin(this.w.frame * 0.015) * 160, this.hoverY, 0.05);
        if (this.t > 24 && this.t % Math.round(40 / quick) === 0 && this.t < 200) for (const o of this.phase2 ? [0, 190] : [0]) this.w.spawn(new Strike(this.w, { type: 'lightning', x: clamp(p.x + (p.x - p.px) * 14 + o * (p.facing || 1), this.x0 + 40, this.x1 - 40), y: this.floor, warn: 46 }));
        if (this.t > 250) this.go('idle');
        break;
      case 'gale': { // a head wind with debris in it, from the side the boss is on
        const s = this.side, on = this.t > 50 && this.t < 230; this.wind = on ? -s : 0;
        this.glide(s < 0 ? this.x0 + 110 : this.x1 - 110, this.floor - 120, 0.07);
        if (this.t === 40) this.w.sound('jet', this.x, this.y);
        if (on && p.canAct) { if (p.grounded) p.gsp += -s * 0.045; else p.vx += -s * 0.06; }
        if (on && this.t % Math.round(44 / quick) === 0) { const low = this.w.rng.chance(0.6), y = this.floor - (low ? 20 : 74); this.w.spawn(new Shot(this.w, { type: 'shot', x: s < 0 ? this.x0 + 60 : this.x1 - 60, y, vx: -s * 5.4 * quick, vy: 0, kind: 'debris' })); this.w.sound('rock', this.x, y); }
        if (this.t > 260) { this.wind = 0; this.go('idle'); }
        break;
      }
    }
  }
});

define('lodestar', { label: 'Boss: The Lodestar', group: 'Enemies', w: 130, h: 120, props: { ...bossProps(10, 200), ceiling: num('Ceiling height', 400, 300, 600, 10) } }, class extends Boss {
  constructor(w, d) { super(w, d); this.title = 'THE LODESTAR'; this.song = 'lodestar'; this.points = 10000; this.attacks = ['sweep', 'ring', 'flip']; this.charge = 0; }
  go(s) { super.go(s); this.charge = 0; if (s === 'dying') this.w.player.setGravity(1); }
  next() { if (!this.last) { this.last = 'flip'; this.side = 1; this.n = 0; this.go('flip'); } else super.next(); } // opens with what is new
  attack(p, quick) {
    switch (this.state) {
      case 'flip': { // floor and ceiling trade places
        const at = Math.round(66 / quick); this.glide(this.d.x, this.hoverY, 0.06); this.charge = clamp(this.t / at, 0, 1); this.to = -p.grav;
        if (this.t === 6) this.w.sound('charged', this.x, this.y);
        if (this.t === at) { p.setGravity(-p.grav); this.w.shake(9); this.w.effect('ring', this.x, this.y); }
        if (this.t > at) this.charge = 0;
        if (this.t > at + 44) { if (this.phase2 && ++this.n < 2) this.t = 0; else this.go('idle'); }
        break;
      }
      case 'sweep': // along whichever side Flash stands on
        if (this.t === 1) this.lane = p.grav > 0 ? this.floor - 50 : this.floor - this.get('ceiling') + 50;
        if (this.t < 52) this.glide(this.side < 0 ? this.x0 + 70 : this.x1 - 70, this.lane, 0.09);
        else {
          if (this.t === 52) this.w.sound('dash', this.x, this.y);
          this.x += -this.side * 7.4 * quick; this.y = approach(this.y, this.lane, 2);
          if (this.x < this.x0 + 62 || this.x > this.x1 - 62) { if (this.phase2 && ++this.n < 2) { this.side *= -1; this.t = 24; } else this.go('idle'); }
        }
        break;
      case 'ring': { // every other ring leaves the gap where Flash is
        const every = Math.round(48 / quick), n = this.phase2 ? 11 : 9; this.glide(this.d.x + this.side * 160, this.hoverY, 0.05);
        if (this.t > 30 && this.t % every === 0 && this.t <= 30 + every * (this.phase2 ? 4 : 3)) { const a = Math.atan2(p.y - this.y, p.x - this.x) + (++this.n % 2 ? Math.PI / n : 0); for (let i = 0; i < n; i++) this.shoot(a + (i / n) * TAU, 3.1 * quick); this.w.effect('zap', this.x, this.y, { snd: 'orb' }); }
        if (this.t > 60 + every * 4) this.go('idle');
        break;
      }
    }
  }
});

export function createEntities(w, d) {
  const C = REGISTRY[d.type];
  if (!C) return [];
  if (d.type === 'volts') return voltPositions(d).map(([x, y]) => new Volt(w, { type: 'volt', x, y, look: d.look }));
  const e = new C(w, d); e.px = e.x; e.py = e.y; // many stand a little above the point they are placed at
  return [e];
}
export { LooseVolt };
