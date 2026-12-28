// The computer players of the arenas. A Brain only presses the buttons of its own Flash. It
// sees where the others were a moment ago, and it does not know where somebody hides.

import { BTN } from '../core/input.js';
import { clamp } from '../core/math.js';
import { BALL } from './games.js';
import { hiders } from './rules.js';
import { Walker } from './nav.js';

const { LEFT, RIGHT, DOWN, JUMP, ACTION } = BTN;
/** EASY, NORMAL, HARD. top: how fast it runs. slow: frames until it notices something. rest: frames between two blows. miss: how far off it is with the ball, px. bold: how often it does the clever thing. */
const LEVELS = [{ top: 6.6, slow: 22, rest: 70, miss: 17, bold: 0.15 }, { top: 8.2, slow: 13, rest: 38, miss: 10, bold: 0.5 }, { top: 9.2, slow: 6, rest: 20, miss: 4, bold: 0.9 }];
const toward = (d) => (d > 0 ? RIGHT : LEFT);

export class Brain {
  constructor(arena, actor, nav, skill, rng) { Object.assign(this, { arena, id: actor.id, w: actor.w, nav, rng, q: LEVELS[skill] }); this.legs = new Walker(nav, rng, this.q.top * rng.range(0.96, 1)); this.goal = null; this.until = 0; this.struck = 0; this.late = rng.int(0, 20); }
  get p() { return this.w.player; }
  get f() { return this.w.frame; }
  seen(id) { return this.arena.past(id, this.q.slow); }
  spot(b) { return this.nav.near(b.x, b.y); }
  get here() { return this.nav.near(this.p.x, this.p.y); }

  think() { const s = this.arena.s, m = s.over !== null || this.p.mode !== 'free' ? 0 : this[this.arena.game](s, this.arena.t); this.legs.prev = m; return m; }
  tap(b) { return this.legs.tap(b); }
  go(spot, x) { return this.legs.go(this.w, spot, x); }
  /** After somebody, and hit them when they are near. */
  chase(b, hit = true) {
    const p = this.p, dx = b.x - p.x, dy = b.y - p.y, d = Math.abs(dx); if (hit && this.f > this.struck && p.stun <= 0) {
      if (p.grounded && d < 62 && Math.abs(dy) < 40 && Math.sign(dx) === p.facing) { this.struck = this.f + this.q.rest; return toward(dx) | this.tap(ACTION); }
      if (!p.grounded && !p.dashUsed && d < 240 && d > 30 && Math.abs(dy) < d * 0.6 && this.rng.chance(this.q.bold * 0.2)) { this.struck = this.f + this.q.rest; return toward(dx) | this.tap(ACTION); }
      if (p.grounded && d < 210 && d > 90 && Math.abs(dy) < 60 && Math.abs(p.gsp) > 4 && this.rng.chance(this.q.bold * 0.05)) return toward(dx) | this.tap(JUMP);
    }
    if (d < 150 && Math.abs(dy) < 46 && p.grounded) return toward(dx + b.vx * 6); return this.go(this.spot({ x: b.x + b.vx * 10, y: b.y }));
  }
  /** Of many places the one that is best, looked for again now and then. */
  settle(every, value, from = this.nav.calm) { if (!this.goal || this.f >= this.until) { this.until = this.f + every + this.rng.int(0, 12); let best = this.goal ? value(this.goal) + 12 : -Infinity; for (let i = 0; i < 16; i++) { const s = this.rng.pick(from), v = value(s); if (v > best) { best = v; this.goal = s; } } this.goal ??= this.rng.pick(from); } return this.goal; }

  // ---- tag -------------------------------------------------------------------------------

  tag(s, t) {
    if (s.it.includes(this.id)) {
      if (t < (s.hold[this.id] ?? 0)) return 0; if (!this.prey || this.f >= this.until || s.it.includes(this.prey) || !this.arena.body(this.prey) || t < (s.safe[this.prey] ?? 0)) { this.until = this.f + 90; this.goal = null; const here = this.here, free = this.arena.foes(this.id).filter((q) => !s.it.includes(q) && this.arena.body(q) && t >= (s.safe[q] ?? 0)); this.prey = free.sort((a, b) => this.nav.cost(here, this.spot(this.arena.body(a))) - this.nav.cost(here, this.spot(this.arena.body(b))))[this.rng.chance(0.2) && free.length > 1 ? 1 : 0]; }
      const b = this.prey && this.seen(this.prey); return b ? this.chase(b) : 0;
    }
    this.prey = null; const its = s.it.map((q) => this.seen(q)).filter(Boolean).map((b) => [b, this.spot(b)]); if (!its.length) return 0; const here = this.here, near = Math.min(...its.map(([, q]) => this.nav.cost(q, here)));
    if (near > 330 && this.goal && this.p.grounded && this.until - this.f < 30) return this.go(this.goal); // far enough away: no hurry
    const to = this.settle(near < 90 ? this.q.slow + 14 : 50, (g) => Math.min(...its.map(([, q]) => this.nav.cost(q, g))) - this.nav.cost(here, g) * 0.8 - (its.some(([, q]) => this.nav.cost(q, here) < 120 && this.nav.cost(q, g) < this.nav.cost(here, g)) ? 200 : 0)); return this.go(to);
  }

  // ---- hide and seek ---------------------------------------------------------------------

  hide(s, t) {
    const a = this.arena, places = a.spots.hideouts, p = this.p, spotOf = (h) => (h.spot ??= this.nav.near(h.x, h.y - 29));
    if (s.seek.includes(this.id)) {
      this.den = null; if (t < s.from) return 0; this.looked ??= places.map(() => -9999);
      const visible = hiders(s).map((q) => [q, this.seen(q)]).filter(([q, b]) => b && this.arena.tucked(q) < 0 && Math.abs(b.x - p.x) < 440 && Math.abs(b.y - p.y) < 240).sort((a, b) => Math.abs(a[1].x - p.x) - Math.abs(b[1].x - p.x))[0]; if (visible) { this.look = null; return this.chase(visible[1]); }
      const noise = places.findIndex((h, i) => i + 1 !== this.look && Math.abs(h.x - p.x) < 420 && Math.abs(h.y - p.y) < 220 && this.f - this.looked[i] > 120 && a.breath(i)); if (noise >= 0 && this.rng.chance(this.q.bold * 0.12)) { this.look = noise + 1; this.until = this.f + 700; }
      if (!this.look || this.f > this.until) { this.until = this.f + 700; const here = this.here; let best = Infinity; places.forEach((h, i) => { const c = this.nav.cost(here, spotOf(h)) + Math.max(0, 4500 - (this.f - this.looked[i])) * 0.5 + this.rng.range(0, 160 - this.q.bold * 100); if (c < best) { best = c; this.look = i + 1; } }); }
      const h = places[this.look - 1], d = h.x - p.x; if (p.grounded && Math.abs(d) < 52 && Math.abs(p.y + p.hr - h.y) < 30 && p.lock <= 0) { if (Math.abs(p.gsp) > 2.5) return p.gsp > 0 ? LEFT : RIGHT; if (Math.abs(d) > 12 && Math.sign(d) !== p.facing) return toward(d); this.looked[this.look - 1] = this.f; this.look = null; return this.tap(ACTION); } return this.go(spotOf(h), h.x - Math.sign(d) * 24);
    }
    // hide where nobody else is going, and move on once in a while when no seeker is around
    const seekers = s.seek.map((q) => this.seen(q)).filter(Boolean), far = (h) => Math.min(9e3, ...seekers.map((b) => Math.hypot(b.x - h.x, (b.y - h.y) * 1.6))), used = this.arena.dens ??= new Map();
    if (this.den && this.f > this.until && t > s.from + 6000 && far(p) > 700) { this.until = this.f + 500 + this.rng.int(0, 900); if (this.rng.chance(this.q.bold * 0.6)) this.den = null; }
    if (!this.den || (used.get(this.den) ?? this.id) !== this.id) { const free = places.filter((h) => !used.has(h) && h !== this.den); let best = null, v = -Infinity; for (const h of free) { const q = Math.min(1500, far(h)) * this.q.bold - this.nav.cost(this.here, spotOf(h)) * (t < s.from ? 0.4 : 2) + this.rng.range(0, 900); if (q > v) { v = q; best = h; } } for (const [h, id] of used) if (id === this.id) used.delete(h); this.den = best ?? places[0]; used.set(this.den, this.id); this.until = this.f + 700 + this.rng.int(0, 900); }
    const d = this.den.x - p.x, home = p.grounded && Math.abs(d) < 14 && Math.abs(p.y + p.hr - this.den.y) < 20; if (!home) return this.go(spotOf(this.den), this.den.x); return Math.abs(p.gsp) > 0.8 ? (p.gsp > 0 ? LEFT : RIGHT) : DOWN;
  }

  // ---- capture the flag -------------------------------------------------------------------

  flag(s, t) {
    const a = this.arena, me = s.teams[this.id], they = 1 - me, own = s.flags[me], prize = s.flags[they], base = { x: a.spots.flags[me][0], y: a.spots.flags[me][1] - 29 }, p = this.p, mates = s.ids.filter((q) => s.teams[q] === me), guard = mates.length > 1 && mates.indexOf(this.id) % 3 === 1;
    const foe = a.foes(this.id).map((q) => [q, this.seen(q)]).filter(([q, b]) => b && t >= (s.safe[q] ?? 0)).sort((x, y) => Math.abs(x[1].x - p.x) - Math.abs(y[1].x - p.x))[0], close = foe && Math.abs(foe[1].x - p.x) < 80 && Math.abs(foe[1].y - p.y) < 46, thief = own.at === 'held' && this.seen(own.by);
    if (prize.by === this.id) { if (own.at === 'home' || Math.abs(base.x - p.x) > 500) return this.go(this.spot(base), base.x); const run = foe && Math.abs(foe[1].x - p.x) < 330; return this.go(run ? this.settle(40, (g) => this.nav.cost(this.spot(foe[1]), g) - this.nav.cost(this.here, g)) : this.spot(base)); } // home, or out of reach until the own flag is back
    if (own.at === 'down') { const at = a.flagAt(me), here = this.here, to = this.spot({ x: at.x, y: at.y - 29 }); if (guard || this.nav.cost(here, to) < 260 || mates.length === 1) return this.go(to, at.x); }
    if (thief && t >= (s.safe[own.by] ?? 0) && (guard || prize.at === 'held' || mates.length < 3 || Math.abs(thief.x - p.x) < 700)) return this.chase(thief);
    if (close && this.rng.chance(0.2 + this.q.bold * 0.6)) return this.chase(foe[1]);
    if (guard && !(prize.at === 'down')) { const intruder = foe && Math.abs(foe[1].x - base.x) < 850; if (intruder) return this.chase(foe[1]); return this.go(this.settle(260, (g) => -Math.abs(Math.abs(g.x - base.x) - 420) - Math.abs(g.y - base.y) * 0.5 + this.rng.range(0, 200))); }
    if (prize.at === 'held') { const mate = this.seen(prize.by); if (foe && mate && Math.abs(foe[1].x - mate.x) < 600) return this.chase(foe[1]); return mate ? this.go(this.spot(mate)) : 0; } // look after whoever has it
    // one of several ways across, chosen anew after every try
    const at = a.flagAt(they), k = s.score[0] + s.score[1] + (s.struck[this.id] ?? 0); if (k !== this.plan) { this.plan = k; const mid = this.nav.calm.filter((g) => Math.abs(g.x - (a.x0 + a.x1) / 2) < 260); this.via = this.rng.chance(0.75) ? this.rng.pick(mid) : null; }
    if (this.via && (Math.abs(this.via.x - p.x) < 120 || (this.via.x - p.x) * (at.x - p.x) < 0)) this.via = null; return this.go(this.via ?? this.spot({ x: at.x, y: at.y - 29 }), this.via ? this.via.x : at.x);
  }

  // ---- volleyball --------------------------------------------------------------------------

  volley(s) {
    const a = this.arena, b = a.ball, p = this.p, side = s.teams[this.id], dir = side ? -1 : 1, net = a.spots.net, mates = s.ids.filter((q) => s.teams[q] === side), at = mates.indexOf(this.id), half = net.x - a.x0;
    const home = net.x - dir * (half * (at + 0.75)) / (mates.length + 0.35), rest = () => this.stand(home); if (b.down || !b.rally) return rest();
    if (b.touches(side) >= BALL.touches) return rest(); const l = b.falls(net.y - 70); if (l.side !== side) return rest(); const d = (net.x - l.x) * dir;
    if (this.known !== b.hit) { // what to do with it: get it over, or closer to the net first
      this.known = b.hit; this.wake = a.link.frame + (b.hit.n ? this.q.slow : 0) + this.rng.int(0, 5); this.off = this.rng.range(-1, 1) * this.q.miss * (Math.abs(b.hit.vx) > 10 ? 1.5 : 1);
      const k = b.touches(side), over = k === 2 || this.rng.chance(k ? 0.8 : 0.35), smash = d < 260 && this.rng.chance(this.q.bold * [0.15, 0.75, 0.3][k]), can = d > 34 && d < 180;
      this.how = !over ? 'bump' : smash ? 'smash' : !can || this.rng.chance(0.4) ? 'lob' : 'bump'; const vx = over ? clamp((d + this.rng.range(110, 370)) / 92, d / 68, Math.min(2.7, (d - 13) / 16)) : clamp((d - this.rng.range(60, 130)) / 92, -3, 3); this.lean = dir * vx * 10; // a bump goes the way the ball lies on the head
    }
    if (a.link.frame < this.wake) return rest();
    const reach = (q, o) => Math.abs(l.x - o.x) + (b.hit.by === q ? 90 : 0), mine = reach(this.id, p); for (const q of mates) if (q !== this.id) { const o = a.body(q); if (!o || reach(q, o) > mine || (reach(q, o) === mine && at < mates.indexOf(q))) continue; if (q !== a.me || Math.abs(l.x - o.x) < 34 || o.vx * (l.x - o.x) > 1 || a.link.frame < Math.max(b.start, b.hit.f) + 24) return rest(); } // somebody else is closer. A player who does not go for it gets help
    const x = l.x + this.off;
    const dx = b.x - p.x, up = p.y - b.y;
    if (!p.grounded) { if (this.how === 'smash' && !p.dashUsed && this.f - this.sprang < 60 && dx * dir > 4 && Math.hypot(dx, up) < 150 && Math.abs(up) < Math.abs(dx) * 0.65 + 20) return toward(dir) | this.tap(ACTION); const d = x - dir * (this.how === 'smash' ? 44 : 12) - p.x; return (Math.abs(d) < 8 ? 0 : toward(d)) | (p.jumping ? JUMP : 0); }
    if (this.how === 'lob') { const d = x - dir * 34 - p.x; if (Math.abs(d) < 22 && p.facing !== dir) return toward(dir); if (dx * dir > -14 && dx * dir < 64 && b.vy > 0 && l.f - b.f < 8 && p.facing === dir) return this.tap(ACTION); // the staff needs a moment to come around
      return this.stand(x - dir * 34, dir); }
    if (this.how === 'smash' && l.f - b.f > 20) { const to = x - dir * 46, d = to - p.x; if (Math.abs(d) < 40 && b.vy > 0 && up > 120 && up < 215) { this.sprang = this.f; return toward(dir) | this.tap(JUMP); } return this.stand(to, dir); }
    return this.stand(l.x - clamp(this.lean - this.off, -27, 27));
  }
  /** Be at x, and look the way of dir. */
  stand(x, dir = 0) { const p = this.p; if (!p.grounded) return Math.abs(x - p.x) < 10 ? 0 : toward(x - p.x); if (dir && Math.abs(x - p.x) < 12 && p.facing !== dir) return toward(dir); const d = x - p.x, want = clamp(d * 0.13, -this.legs.top, this.legs.top); return Math.abs(d) < 3 && Math.abs(p.gsp) < 0.6 ? 0 : p.gsp < want - 0.2 ? RIGHT : p.gsp > want + 0.2 ? LEFT : 0; }
}
