// The computer players of the arenas. A Brain only presses the buttons of its own Flash. It
// sees where the others were a moment ago, and it does not know where somebody hides.

import { BTN } from '../core/input.js';
import { clamp } from '../core/math.js';
import { BALL } from './games.js';
import { hiders } from './rules.js';
import { Walker } from './nav.js';

const { LEFT, RIGHT, DOWN, JUMP, ACTION } = BTN;
/**
 * EASY, NORMAL, HARD. All of them know how to play; what differs is how fast and how exact they are.
 * top: how fast it runs. quick: how often it gets going with a jump and a dash. slow: frames until it notices something.
 * rest: frames between two blows. far: from how far away it dares a homing dash, px. miss: how far off it is with the ball, px.
 * bold: how often it does the clever thing. vague: how much it misjudges a way out, frames
 * puzzled: how long it looks around after searching an empty bush, frames. ears: the chance to notice a bush that moves, per frame. blind: the share of the bushes that nobody thinks of in a round, so that hiding can be won. talk: whether seekers tell each other where they have looked
 */
const LEVELS = [
  { top: 7.2, quick: 0, slow: 18, rest: 68, far: 190, miss: 19, bold: 0.4, vague: 300, puzzled: 340, ears: 0.005, blind: 0.2, talk: false },
  { top: 9, quick: 0.5, slow: 10, rest: 38, far: 300, miss: 7, bold: 0.75, vague: 60, puzzled: 170, ears: 0.006, blind: 0.33, talk: true },
  { top: 9.2, quick: 1, slow: 6, rest: 18, far: 430, miss: 2.5, bold: 1, vague: 10, puzzled: 50, ears: 0.008, blind: 0.18, talk: true },
];
const DASH = 16; // px a frame, a homing dash
const toward = (d) => (d > 0 ? RIGHT : LEFT);
const near = (list, p) => list.reduce((a, b) => (!a || Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a), null);

export class Brain {
  constructor(arena, actor, nav, skill, rng) {
    Object.assign(this, { arena, id: actor.id, w: actor.w, nav, rng, q: LEVELS[skill] }); this.legs = new Walker(nav, rng, this.q.top * rng.range(0.96, 1), this.q.quick);
    this.goal = null; this.until = 0; this.struck = 0; this.wait = 0; this.sprang = -99; this.memory = new Map();
  }
  get p() { return this.w.player; }
  get f() { return this.w.frame; }
  seen(id) { return this.arena.past(id, this.q.slow); }
  spot(b) { return this.nav.near(b.x, b.y); }
  get here() { return this.nav.near(this.p.x, this.p.y); }

  think() { const s = this.arena.s, m = s.over !== null || this.p.mode !== 'free' ? 0 : this[this.arena.game](s, this.arena.t); this.legs.prev = m; return m; }
  tap(b) { return this.legs.tap(b); }
  go(spot, x) { return this.legs.go(this.w, spot, x); }
  /** Something that takes some thought: only now and then, and the same answer in between. */
  every(name, frames, fn) { const o = this.memory.get(name); if (o && this.f < o.until) return o.v; const v = fn(); this.memory.set(name, { v, until: this.f + frames }); return v; }

  /** Get somebody with the staff or a homing dash, if they are in reach. The buttons for it, or null. */
  strike(b) {
    const p = this.p, dx = b.x - p.x, dy = b.y - p.y, d = Math.abs(dx), dir = Math.sign(dx) || 1; if (p.stun > 0 || this.legs.burst) return null; if (p.slash > 5 && p.grounded) return toward(dx); // a jump would stop the swing
    const lined = Math.abs(dy) - 18 < d * 0.6 && d < this.q.far && Math.hypot(dx, dy) / Math.max(4, DASH - b.vx * dir) < 26; // would a dash get there before it runs out?
    if (!p.grounded && this.f - this.sprang < 34) { if (p.dashUsed || p.homing > 0 || !lined) return null; this.struck = this.f + this.q.rest; this.sprang = -99; return toward(dx) | this.tap(ACTION); }
    if (this.f < this.struck) return null;
    if (p.grounded && d < 64 && Math.abs(dy) < 42) { if (dir !== p.facing) return toward(dx); this.struck = this.f + this.q.rest; return toward(dx) | this.tap(ACTION); }
    if (!lined || d < 40 || !this.nav.clear(p.x, p.y - 18, b.x, b.y - 6)) return null;
    if (!p.grounded) { if (p.dashUsed || !this.rng.chance(0.1 + this.q.bold * 0.5)) return null; this.struck = this.f + this.q.rest; return toward(dx) | this.tap(ACTION); }
    if (!this.rng.chance(0.03 + this.q.bold * 0.3) || !this.tap(JUMP)) return null; this.sprang = this.f; return toward(dx) | JUMP; // off the ground first, the dash comes right after
  }
  /** After somebody, and hit them when they are near. to: where they want to go, if that is known. Then it is better to be there first. */
  chase(b, to = null) {
    const hit = this.strike(b); if (hit !== null) return hit; const p = this.p, dx = b.x - p.x, dy = b.y - p.y, d = Math.abs(dx);
    if (d < 150 && Math.abs(dy) < 46 && p.grounded) return toward(dx + b.vx * 6);
    if (to && d > 160) { const cut = this.every('cut', 10 + this.q.slow, () => this.nav.cutoff(this.here, this.spot(b), to)); if (cut) return this.go(cut); }
    const lead = clamp(Math.hypot(dx, dy) / 14, 8, 26) * this.q.bold; return this.go(this.spot({ x: b.x + b.vx * lead, y: b.y }));
  }
  /** Get away from everybody in list, to where none of them can be first. */
  flee(list) {
    const p = this.p, close = near(list, p); if (!close) return 0; const d = Math.hypot(close.x - p.x, close.y - p.y);
    if (d < 120 && p.grounded && Math.abs(close.y - p.y) < 50 && this.trapped && this.rng.chance(0.1 + this.q.bold * 0.4)) { this.over = { dir: Math.sign(close.x - p.x) || 1, until: this.f + 50 }; return toward(this.over.dir) | this.tap(JUMP); } // nowhere left to run: over their head
    if (this.over) { if (this.f > this.over.until || (p.grounded && this.over.until - this.f < 44)) this.over = null; else return toward(this.over.dir) | (p.vy > -1 && !p.doubleUsed && !p.grounded ? this.tap(JUMP) : p.jumping ? JUMP : 0); }
    if (!this.goal || this.f >= this.until || (d < 260 && this.until - this.f > 24)) {
      this.until = this.f + (d < 300 ? 14 : 34) + this.q.slow; const here = this.here, [mine, theirs] = this.nav.escape(here, list.map((b) => this.spot({ x: b.x + b.vx * 8, y: b.y }))), last = this.goal; let best = -Infinity; this.trapped = true; this.goal = here;
      for (const g of this.nav.calm) { const t = mine[g.i]; if (t === Infinity) continue; const v = Math.min(theirs[g.i], 420) - t * 0.35 + Math.min(theirs[g.i] - t, 160) * 0.5 + (g === last ? 25 : 0) + this.rng.range(0, this.q.vague); if (v > best) { best = v; this.goal = g; } }
      if (this.goal !== here && theirs[this.goal.i] > theirs[here.i] - 40) this.trapped = false;
    }
    return this.go(this.goal);
  }

  // ---- tag -------------------------------------------------------------------------------

  tag(s, t) {
    if (s.it.includes(this.id)) {
      if (t < (s.hold[this.id] ?? 0)) return 0; const open = (q) => !s.it.includes(q) && this.arena.body(q) && t >= (s.safe[q] ?? 0) - 400;
      if (!this.prey || this.f >= this.until || !open(this.prey)) { // whoever can be reached first. Two who are it do not run after the same one
        this.until = this.f + 40 + this.q.slow; this.goal = null; const way = this.nav.reach(this.here), other = s.it.filter((q) => q !== this.id).map((q) => this.arena.body(q)).filter(Boolean);
        const cost = (q) => { const b = this.arena.body(q), c = way[this.spot(b).i]; return c - (q === this.prey ? 40 : 0) + (other.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < Math.hypot(this.p.x - b.x, this.p.y - b.y)) ? 90 : 0) + this.rng.range(0, this.q.vague * 0.5); };
        this.prey = this.arena.foes(this.id).filter(open).map((q) => [q, cost(q)]).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
      }
      const b = this.prey && this.seen(this.prey); return b ? this.chase(b) : 0;
    }
    if (this.prey !== undefined) { this.prey = undefined; this.goal = null; } return this.flee(s.it.map((q) => this.seen(q)).filter(Boolean));
  }

  // ---- hide and seek ---------------------------------------------------------------------

  spotOf(h) { return (h.spot ??= this.nav.near(h.x, h.y - 29)); }
  hide(s, t) { return s.seek.includes(this.id) ? this.seek(s, t) : this.lurk(s, t); }
  seek(s, t) {
    const a = this.arena, places = a.spots.hideouts, p = this.p; this.den = null; if (t < s.from) return 0; const team = this.q.talk ? a : this, looked = (team.looked ??= places.map(() => -9999)), wanted = (team.wanted ??= new Map()), hint = (this.hint ??= new Map()), blind = (a.blind ??= places.map(() => this.rng.chance(this.q.blind)));
    let prey = null; for (const q of hiders(s)) { const b = this.seen(q); if (!b || Math.abs(b.x - p.x) > 440 || Math.abs(b.y - p.y) > 240) continue; if (a.tucked(q) < 0) { hint.set(q, { x: b.x, y: b.y, f: this.f }); if (!prey || Math.abs(b.x - p.x) < Math.abs(prey.x - p.x)) prey = b; } }
    if (p.slash > 11 && p.grounded) return 0; // the staff needs a moment to get there. A jump or a turn would stop it
    if (prey) { this.look = null; wanted.delete(this.id); return this.chase(prey); }
    if (this.f < this.wait) return 0;
    const pick = (i, frames) => { this.look = i; blind[i] = false; this.until = this.f + frames; wanted.set(this.id, i); };
    for (const [q, h] of hint) { if (this.f - h.f > 150 || s.seek.includes(q)) { hint.delete(q); continue; } const i = places.findIndex((o) => Math.hypot(o.x - h.x, o.y - 29 - h.y) < 150 && looked[places.indexOf(o)] < h.f); if (i >= 0 && this.look !== i && this.rng.chance(this.q.bold * 0.2)) { hint.delete(q); pick(i, 500); break; } } // gone just now, and there is a bush
    const noise = places.findIndex((h, i) => i !== this.look && Math.abs(h.x - p.x) < 420 && Math.abs(h.y - p.y) < 220 && this.f - looked[i] > 60 && a.breath(i)); if (noise >= 0 && this.rng.chance(this.q.ears)) pick(noise, 700);
    if (this.look == null || this.f > this.until || looked[this.look] > this.f - 40) {
      const way = this.nav.reach(this.here), taken = new Set([...wanted].filter(([q]) => q !== this.id && s.seek.includes(q)).map(([, i]) => i)); let best = Infinity, at = 0;
      places.forEach((h, i) => { const c = way[this.spotOf(h).i], next = Math.min(400, ...places.map((o, k) => (k === i || looked[k] > 0 ? 400 : this.nav.cost(this.spotOf(h), this.spotOf(o))))), v = c + next * 0.4 * this.q.bold + (looked[i] > 0 ? 260 * this.q.bold + Math.max(0, 4200 - (this.f - looked[i])) * 0.5 : 0) + (taken.has(i) ? 500 : 0) + (blind[i] ? 1e5 : 0) + this.rng.range(0, this.q.vague); if (v < best) { best = v; at = i; } }); pick(at, 700);
    }
    const h = places[this.look], d = h.x - p.x; if (p.grounded && Math.abs(d) < 52 && Math.abs(p.y + p.hr - h.y) < 30 && p.lock <= 0) { if (Math.abs(p.gsp) > 2.5) return p.gsp > 0 ? LEFT : RIGHT; if (Math.abs(d) > 12 && Math.sign(d) !== p.facing) return toward(d); looked[this.look] = this.f; this.look = null; this.wait = this.f + 11 + this.rng.int(0, this.q.puzzled); return this.tap(ACTION); }
    return this.go(this.spotOf(h), h.x - Math.sign(d) * 24);
  }
  /** Hide where nobody else is going, stay there while a seeker is around, and run when there is no point in hiding. */
  lurk(s, t) {
    const a = this.arena, places = a.spots.hideouts, p = this.p, seekers = s.seek.map((q) => this.seen(q)).filter(Boolean), free = t >= s.from, dist = (h) => Math.min(3e3, ...seekers.map((b) => Math.hypot(b.x - h.x, (b.y - h.y) * 1.6))), used = (a.dens ??= new Map()), searched = (i) => a.rustle[i] ?? -9999;
    const at = this.den && { d: this.den.x - p.x, on: p.grounded && Math.abs(this.den.x - p.x) < 14 && Math.abs(p.y + p.hr - this.den.y) < 20 };
    if (free && !at?.on && dist(p) < 330 && this.rng.chance(0.2 + this.q.bold * 0.8)) { if (this.den && Math.abs(at.d) > 60) this.den = null; if (!this.den) { this.scared = this.f + 60; return this.flee(seekers); } } // they have seen him: a bush does not help now
    if (this.scared > this.f && !this.den) return this.flee(seekers);
    if (at?.on && this.f > this.until && t > s.from + 5000 && dist(p) > 800) { this.until = this.f + 60 + this.rng.int(0, 120); const mine = places.indexOf(this.den), way = this.nav.reach(this.here); if (searched(mine) < this.f - 1500 && places.some((h, i) => !used.has(h) && this.f - searched(i) < 900 && way[this.spotOf(h).i] < 190 && dist(h) > 650) && this.rng.chance(this.q.bold * 0.5)) this.den = null; } // somewhere they have just looked is the best place there is
    if (!this.den || (used.get(this.den) ?? this.id) !== this.id) {
      const way = this.nav.reach(this.here); let best = null, v = -Infinity; places.forEach((h, i) => { if (used.has(h) && used.get(h) !== this.id) return; const c = way[this.spotOf(h).i], fresh = Math.max(0, 1800 - (this.f - searched(i))), lonely = Math.min(500, ...places.map((o) => (o === h || !used.has(o) || used.get(o) === this.id ? 500 : Math.hypot(o.x - h.x, o.y - h.y)))); if (!free && c > (s.from - t) * 0.055) return; const q = Math.min(1500, dist(h)) * (0.3 + this.q.bold * 0.5) + fresh * 0.5 * this.q.bold + lonely * 0.6 * this.q.bold - c * (free ? 2 : 0.2) + this.rng.range(0, 700); if (q > v) { v = q; best = h; } });
      for (const [h, id] of used) if (id === this.id) used.delete(h); this.den = best ?? places[0]; used.set(this.den, this.id); this.until = this.f + 500 + this.rng.int(0, 700);
    }
    const d = this.den.x - p.x, home = p.grounded && Math.abs(d) < 14 && Math.abs(p.y + p.hr - this.den.y) < 20; if (!home) return this.go(this.spotOf(this.den), this.den.x); return Math.abs(p.gsp) > 0.8 ? (p.gsp > 0 ? LEFT : RIGHT) : DOWN;
  }

  // ---- capture the flag -------------------------------------------------------------------

  flag(s, t) {
    const a = this.arena, me = s.teams[this.id], they = 1 - me, own = s.flags[me], prize = s.flags[they], stand = (k) => ({ x: a.spots.flags[k][0], y: a.spots.flags[k][1] - 29 }), base = stand(me), p = this.p, here = this.here;
    const mates = s.ids.filter((q) => s.teams[q] === me), at = mates.indexOf(this.id), guard = mates.length > 1 && at % 3 === 1 && prize.by !== this.id, foes = a.foes(this.id).map((q) => ({ ...this.seen(q), id: q })).filter((b) => b.x !== undefined), hot = foes.filter((b) => t >= (s.safe[b.id] ?? 0)), foe = near(hot, p);
    const thief = own.at === 'held' ? foes.find((b) => b.id === own.by) : null, open = thief && t >= (s.safe[thief.id] ?? 0) - 500, first = (to) => !mates.some((q) => { const b = q !== this.id && q !== prize.by && a.body(q); return b && this.nav.cost(this.spot(b), to) < this.nav.cost(here, to) - 8; });
    const sneak = (b, x = b.x) => this.legs.sneak(this.w, this.spot(b), x, this.q.bold > 0.5 ? foes.filter((o) => Math.abs(o.x - b.x) > 60 || Math.abs(o.x - p.x) < 200) : []), poke = (b, reach) => (b && Math.hypot(b.x - p.x, b.y - p.y) < reach ? this.strike(b) : null);

    // somebody who has just lost their flag has to touch it, but only after a moment
    const lost = own.at === 'down' && (() => { const f = a.flagAt(me), to = this.spot({ x: f.x, y: f.y - 29 }); return first(to) || guard ? { x: f.x, y: f.y - 29, to } : null; })();
    if (prize.by === this.id) {
      if (own.at === 'home') { const hit = poke(foe, 120); return hit ?? sneak(base); }
      if (lost && this.nav.cost(here, lost.to) < 420) return this.go(lost.to, lost.x);
      if (thief && mates.length === 1) return this.chase(thief, this.spot(stand(they))); // nobody else is going to get it back
      if (own.at === 'home' || Math.abs(base.x - p.x) > 700) return sneak(base); return foe && Math.hypot(foe.x - p.x, foe.y - p.y) < 420 ? this.flee(hot) : this.go(this.spot(base)); // out of reach until the own flag is back
    }
    if (lost) return poke(foe, 150) ?? this.go(lost.to, lost.x);
    if (thief) { const c = this.nav.cost(here, this.spot(thief)); if (open && (guard || prize.at === 'held' || mates.length < 3 || c < 160 || first(this.spot(thief)))) return this.chase(thief, this.spot(stand(they))); }
    if (guard && prize.at !== 'down') {
      const intruder = near(hot.filter((b) => Math.abs(b.x - base.x) < 1000), base); if (intruder) return this.chase(intruder, this.spot(base));
      const post = this.every('post', 200, () => { const l = this.nav.calm.filter((g) => { const d = Math.abs(g.x - base.x); return d > 140 && d < 420 && Math.abs(g.y - base.y) < 220; }); return l.length ? this.rng.pick(l) : this.spot(base); }); return this.go(post);
    }
    const hit = poke(foe, 60 + this.q.far * 0.5); if (hit !== null && (prize.at !== 'home' || foe.x === clamp(foe.x, Math.min(p.x, stand(they).x), Math.max(p.x, stand(they).x)))) return hit; // out of the way
    if (prize.at === 'held') { // look after whoever has it: get whoever is after them
      const mate = this.seen(prize.by); if (!mate) return 0; const danger = near(hot, mate); if (danger && Math.hypot(danger.x - mate.x, danger.y - mate.y) < 700) return this.chase(danger, this.spot(mate)); return this.go(this.spot({ x: mate.x + (base.x > mate.x ? 160 : -160), y: mate.y }));
    }
    // one of several ways across, chosen anew after every try
    const f = a.flagAt(they), to = { x: f.x, y: f.y - 29 }, k = s.score[0] + s.score[1] + (s.struck[this.id] ?? 0); if (k !== this.plan) { this.plan = k; const mid = this.nav.calm.filter((g) => Math.abs(g.x - (a.x0 + a.x1) / 2) < 260); this.via = prize.at === 'home' && this.rng.chance(0.6) ? this.rng.pick(mid) : null; }
    if (this.via && (Math.abs(this.via.x - p.x) < 160 || (this.via.x - p.x) * (to.x - p.x) < 0)) this.via = null; if (this.via) return this.legs.sneak(this.w, this.via, this.via.x, this.q.bold > 0.5 ? foes : []); return sneak(to);
  }

  // ---- volleyball --------------------------------------------------------------------------

  volley(s) {
    const a = this.arena, b = a.ball, p = this.p, side = s.teams[this.id], dir = side ? -1 : 1, net = a.spots.net, mates = s.ids.filter((q) => s.teams[q] === side), at = mates.indexOf(this.id), half = net.x - a.x0;
    const home = net.x - dir * (half * (at + 0.75)) / (mates.length + 0.35), rest = () => this.stand(home); if (b.down || !b.rally) return rest();
    if (b.touches(side) >= BALL.touches) return rest(); const l = b.falls(net.y - 70); if (l.side !== side) return rest(); const d = (net.x - l.x) * dir;
    if (this.known !== b.hit) { this.known = b.hit; this.wake = a.link.frame + (b.hit.n ? this.q.slow : 0) + this.rng.int(0, 4); this.off = this.rng.range(-1, 1) * this.q.miss * (Math.abs(b.hit.vx) > 10 ? 1.5 : 1); this.decide(b, l, side, dir, d); }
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
  /** What to do with the ball: set it up near the net, or put it over where nobody stands. */
  decide(b, l, side, dir, d) {
    const a = this.arena, k = b.touches(side), net = a.spots.net, foes = a.foes(this.id).map((q) => this.seen(q)).filter(Boolean), alone = a.s.ids.filter((q) => a.s.teams[q] === side).length === 1, rng = this.rng, q = this.q;
    /** How hard it is for them to get to a ball that comes down at x after n frames, in frames they are late. */
    const late = (x, n) => { let t = 400; for (const o of foes) t = Math.min(t, Math.abs(x + o.vx * -6 - o.x) / 5.6 + 12); return t - n; }, at = (how, off) => { const c = Object.assign(Object.create(Object.getPrototypeOf(b)), b, { x: l.x, y: net.y - (how === 'smash' ? 170 : how === 'lob' ? 90 : 72) }); c.set(c.after({ x: l.x - off, px: l.x - off, grounded: how !== 'smash' }, side, this.id, how, l.f)); const o = c.falls(net.y - BALL.r); return { side: o.side, x: o.x, n: o.f - l.f }; }; // where it would come down, and when
    const shots = [], add = (how, off, bonus = 0) => { const o = at(how, off); if (o.side !== side && (how !== 'bump' || (at(how, off * 0.7).side !== side && at(how, off + dir * 4).side !== side))) shots.push({ how, off, v: late(o.x, o.n) + bonus + rng.range(0, 90 * (1 - q.bold)) }); };
    add('lob', dir * 34); if (d > 40 && d < 210) for (const lean of [10, 16, 22, 27]) if (lean / 10 < (d - 13) / 16) add('bump', dir * lean); if (d < 250 && rng.chance(q.bold * (k ? 1 : 0.6))) add('smash', dir * 46, 25);
    const best = shots.sort((x, y) => y.v - x.v)[0], sure = best && best.v > -10, over = k === 2 || !best || (sure && rng.chance(q.bold)) || rng.chance(k ? 0.55 : 0.12) || (alone && k === 1 && d < 200);
    if (over && best) { this.how = best.how; this.lean = best.off; return; } // a bump goes the way the ball lies on the head
    if (over) { this.how = 'lob'; this.lean = 0; return; }
    this.how = 'bump'; this.lean = dir * clamp((d - (k ? 95 : 120)) / 92, -2.6, 2.6) * 10; // up, and close to the net
  }
  /** Be at x, and look the way of dir. */
  stand(x, dir = 0) { const p = this.p; if (!p.grounded) return Math.abs(x - p.x) < 10 ? 0 : toward(x - p.x); if (dir && Math.abs(x - p.x) < 12 && p.facing !== dir) return toward(dir); const d = x - p.x, want = clamp(d * 0.13, -this.legs.top, this.legs.top); return Math.abs(d) < 3 && Math.abs(p.gsp) < 0.6 ? 0 : p.gsp < want - 0.2 ? RIGHT : p.gsp > want + 0.2 ? LEFT : 0; }
}
