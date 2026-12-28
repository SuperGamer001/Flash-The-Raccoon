// How a computer player finds its way around an arena. The ground is turned into a net of
// spots with ways between them: walking, jumping, dropping off an edge, springs and warp
// gates. Walker then presses the buttons for it, the same ones a person has.

import { BTN } from '../core/input.js';
import { clamp } from '../core/math.js';

const { LEFT, RIGHT, JUMP, ACTION } = BTN;
const STEP = 44, FEET = 29; // px between two spots, and from Flash's middle to the ground
const SINGLE = 118, DOUBLE = 196; // how high he gets for sure
const G = 0.33;
const RUNWAY = 300; // px that a jump with a dash right after it takes up

export class Nav {
  /** w: any World in this arena. Nothing in it is changed. */
  constructor(w) {
    this.col = w.col; this.spots = []; this.floors = []; this.build(w.col); this.springs = w.entities.filter((e) => e.type === 'spring'); this.gates = w.entities.filter((e) => e.type === 'portal'); this.link();
  }
  clear(x0, y0, x1, y1, solidOnly = true) { const d = Math.hypot(x1 - x0, y1 - y0); return d < 1 || !this.col.raycast(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d, null, { solidOnly }); }

  build(col) {
    const up = col.segments.filter((s) => s.ny < -0.78), next = new Map(up.map((s) => [`${s.x1.toFixed(1)},${s.y1.toFixed(1)}`, s])), ends = new Set(up.map((s) => `${s.x2.toFixed(1)},${s.y2.toFixed(1)}`));
    for (const first of up) {
      if (ends.has(`${first.x1.toFixed(1)},${first.y1.toFixed(1)}`)) continue; const chain = []; for (let s = first; s && !chain.includes(s); s = next.get(`${s.x2.toFixed(1)},${s.y2.toFixed(1)}`)) chain.push(s);
      const x0 = chain[0].x1, x1 = chain.at(-1).x2; if (x1 - x0 < 24) continue; const n = Math.max(1, Math.round((x1 - x0 - 24) / STEP)); let floor = null;
      for (let i = 0; i <= n; i++) {
        const x = x0 + 12 + ((x1 - x0 - 24) * i) / n, s = chain.find((q) => x >= q.x1 && x <= q.x2), y = s.y1 + ((x - s.x1) / (s.x2 - s.x1 || 1)) * (s.y2 - s.y1);
        if (col.isInside(x, y - 6, null) || !this.clear(x, y - 4, x, y - 62)) { floor = null; continue; } // no room to stand
        if (!floor || !this.clear(floor.at(-1).x, floor.at(-1).y - 24, x, y - 24)) this.floors.push((floor = [])); const spot = { i: this.spots.length, x, y, floor: this.floors.length - 1, ways: [] }; floor.push(spot); this.spots.push(spot);
      }
    }
  }
  way(a, b, how, cost, x = a.x) { a.ways.push({ to: b, how, cost, x }); }
  link() {
    this.calm = this.spots.filter((s) => !this.springs.some((q) => Math.abs(q.x - s.x) < 70 && Math.abs(q.y + 9 - s.y) < 40) && !this.gates.some((q) => Math.abs(q.x - s.x) < 90 && Math.abs(q.y - s.y) < 90)); // where he can stand still
    const calm = new Set(this.calm);
    for (const f of this.floors) for (let i = 1; i < f.length; i++) { const c = Math.abs(f[i].x - f[i - 1].x) / 7; this.way(f[i - 1], f[i], 'walk', c); this.way(f[i], f[i - 1], 'walk', c); }
    for (const a of this.spots) this.floors.forEach((f, k) => {
      if (k === a.floor) return; let best = null;
      for (const b of f) { const w = calm.has(b) && this.leap(a, b, DOUBLE); if (w && (!best || w.cost < best.cost)) best = { b, ...w }; } if (best) this.way(a, best.b, best.how, best.cost);
    });
    for (const s of this.springs) { const a = this.near(s.x, s.y + 9 - FEET), high = (s.get('power') ** 2 / (2 * G)) * 0.86; if (a) this.floors.forEach((f, k) => { if (k === a.floor) return; let best = null; for (const b of f) { const w = this.leap({ x: s.x, y: a.y, floor: a.floor }, b, high, true); if (w && a.y - b.y > 90 && (!best || w.cost < best.cost)) best = { b, ...w }; } if (best) this.way(a, best.b, 'spring', best.cost * 0.8, s.x); }); }
    for (const g of this.gates) { const o = this.gates.find((q) => q !== g && q.link === g.link), a = this.near(g.x, g.y), b = o && this.near(o.x + Math.sin(o.a) * 60, o.y); if (a && b) this.way(a, b, 'gate', 24, g.x); }
  }
  /** Can he get from a to b through the air? Up first, then across, then down onto it. */
  leap(a, b, high, spring = false) {
    const up = a.y - b.y, dx = Math.abs(b.x - a.x); if (up > high || dx < 4 && up < 0) return null;
    const most = spring ? 230 : up > SINGLE ? 170 : up > 0 ? 190 : Math.min(330, 200 - up * 0.35); if (dx > most) return null;
    if (up < -30 && !spring) { const f = this.floors[a.floor], dir = Math.sign(b.x - a.x); if (a !== (dir > 0 ? f.at(-1) : f[0]) || dx < 26) return null; } // to drop he has to get off the edge first
    const top = Math.min(a.y - 40, b.y - 44); if (!this.clear(a.x, a.y - 20, a.x, top) || !this.clear(a.x, top, b.x, top)) return null;
    const h = this.col.raycast(b.x, top, 0, 1, 2000, null); if (!h || Math.abs(h.y - b.y) > 6) return null; // something else would catch him
    const fly = up > SINGLE ? 84 : up > 0 ? 54 : 30 + Math.sqrt((2 * -up) / G); return { how: up < -30 ? 'drop' : 'jump', cost: fly + dx / 9 + (up > SINGLE ? 14 : 4) };
  }
  /** The spot somebody at x, y stands on, or is about to land on. */
  near(x, y) {
    let best = null, d = Infinity; for (const s of this.spots) { const dy = s.y - (y + FEET), q = Math.abs(s.x - x) + (dy < -14 ? -dy * 6 : dy * 0.9); if (q < d) { d = q; best = s; } } return best;
  }
  /** Cheapest way from everywhere to b, or from b to everywhere. Kept for a while, because everybody asks for the same ones. */
  costs(b) {
    this.memo ??= new Map(); let c = this.memo.get(b.i); if (c) return c; if (this.memo.size > 160) this.memo.clear();
    if (!this.back) { this.back = this.spots.map(() => []); for (const s of this.spots) for (const w of s.ways) this.back[w.to.i].push([s, w]); }
    c = new Float32Array(this.spots.length).fill(Infinity); c[b.i] = 0; const open = [b]; // the net is small: a plain queue that looks again when it finds something cheaper
    for (let k = 0; k < open.length; k++) { const q = open[k]; for (const [s, w] of this.back[q.i]) { const n = c[q.i] + w.cost; if (n < c[s.i] - 0.01) { c[s.i] = n; open.push(s); } } }
    this.memo.set(b.i, c); return c;
  }
  /** Frames from a to b, more or less. */
  cost(a, b) { return this.costs(b)[a.i]; }
  /** The next way to take from a on the way to b. c: other costs to go by, out of wary(). */
  next(a, b, c = this.costs(b)) { let best = null, low = Infinity; for (const w of a.ways) { const n = w.cost + c[w.to.i]; if (n < low) { low = n; best = w; } } return best; }

  /** Frames from a to everywhere: costs() the other way around. */
  reach(a) {
    this.far ??= new Map(); let c = this.far.get(a.i); if (c) return c; if (this.far.size > 160) this.far.clear();
    c = this.spread(a, (n) => n); this.far.set(a.i, c); return c;
  }
  /** From a to wherever one may go. step(time so far, spot) says what it costs to be there by then, or Infinity. */
  spread(a, step) {
    const c = new Float32Array(this.spots.length).fill(Infinity), open = [a]; c[a.i] = 0;
    for (let k = 0; k < open.length; k++) { const q = open[k]; for (const w of q.ways) { const n = step(c[q.i] + w.cost, w.to); if (n < c[w.to.i] - 0.01) { c[w.to.i] = n; open.push(w.to); } } }
    return c;
  }
  /** Like costs(b), but going past what is feared costs extra. fear: [{ x, y }, ...] */
  wary(b, fear, wide = 280, extra = 70) {
    const toll = this.spots.map((s) => { let t = 0; for (const o of fear) { const d = Math.hypot(o.x - s.x, (o.y + FEET - s.y) * 1.5); if (d < wide) t += extra * (1 - d / wide); } return t; }); this.costs(b); // that also builds the ways back
    const c = new Float32Array(this.spots.length).fill(Infinity), open = [b]; c[b.i] = 0;
    for (let k = 0; k < open.length; k++) { const q = open[k]; for (const [s, w] of this.back[q.i]) { const n = c[q.i] + w.cost + toll[s.i]; if (n < c[s.i] - 0.01) { c[s.i] = n; open.push(s); } } }
    return c;
  }
  /** Where somebody at a can get to before any of the others is there. others: spots. Returns [frames for him, frames for the first of them], both for every spot. */
  escape(a, others, lead = 14) {
    const first = new Float32Array(this.spots.length).fill(Infinity); for (const o of others) { const r = this.reach(o); for (let i = 0; i < first.length; i++) if (r[i] < first[i]) first[i] = r[i]; }
    return [this.spread(a, (n, s) => (n + lead < first[s.i] ? n : Infinity)), first];
  }
  /** Where on the way from a to b somebody at me can be first: a spot, or null. */
  cutoff(me, a, b, lead = 10) {
    const mine = this.reach(me), c = this.costs(b); let t = 0, q = a; for (let k = 0; k < 90 && q !== b; k++) { const w = this.next(q, b, c); if (!w) return null; t += w.cost; q = w.to; if (mine[q.i] + lead < t) return q; } return null;
  }
  /** Is there room for a jump and a dash from x, y in this direction, and ground to come down on? */
  runway(spot, x, y, dir) {
    const f = this.floors[spot.floor], end = dir > 0 ? f.at(-1).x : f[0].x; if ((end - x) * dir < RUNWAY) return false;
    for (const q of [...this.springs, ...this.gates]) { const d = (q.x - x) * dir; if (d > -20 && d < RUNWAY + 40 && Math.abs(q.y - y) < 110) return false; }
    return this.clear(x, y - 44, x + dir * RUNWAY, y - 44) && this.clear(x, y, x + dir * RUNWAY, y - 24);
  }
}

/** Legs for one computer player. */
export class Walker {
  /** top: how fast it likes to run, px a frame. quick: how often it gets going with a jump and a dash instead of on foot, 0 to 1 */
  constructor(nav, rng, top = 9.2, quick = 0) { this.nav = nav; this.rng = rng; this.top = top; this.quick = quick; this.prev = 0; this.way = null; this.since = 0; this.at = null; this.around = null; this.burst = null; this.rest = 0; this.fear = null; }
  tap(b) { return this.prev & b ? 0 : b; }
  /** The buttons for getting to spot b. exact: the x to stop at there. */
  go(w, b, exact = b.x) { this.now = w.frame; const m = this.steer(w, b, exact); this.prev = m; return m; }
  /** The same, but in an arc around everybody in fear: [{ x, y }, ...]. */
  sneak(w, b, exact, fear) { if (fear.length && (!this.fear || this.fear.b !== b || w.frame > this.fear.until)) this.fear = { b, until: w.frame + 18, c: this.nav.wary(b, fear) }; this.wary = fear.length ? this.fear.c : null; const m = this.go(w, b, exact); this.wary = null; return m; }

  steer(w, goal, exact) {
    const p = w.player, nav = this.nav; if (p.mode !== 'free') return 0;
    if (this.around) { if (w.frame > this.around.until) this.around = null; else { goal = this.around.to; exact = goal.x; } }
    if (this.burst) { const { dir, f } = this.burst, n = w.frame - f; if (p.stun > 0 || n > 60 || (p.grounded && n > 2)) this.burst = null; else return (dir > 0 ? RIGHT : LEFT) | (!p.grounded && !p.dashUsed ? this.tap(ACTION) : 0); }
    if (!p.grounded) return this.fly(p, this.way?.how !== 'walk' && this.way ? this.way.to : goal);
    const here = nav.near(p.x, p.y); if (here !== this.at) { this.at = here; this.since = w.frame; }
    if (here.floor === goal.floor) { this.way = null; return this.walk(p, exact, 0); }
    if (w.frame - this.since > 100) { this.since = w.frame; this.around = { to: this.rng.pick(here.ways)?.to ?? goal, until: w.frame + 80 }; } // it does not work out from here: try again from somewhere else
    // along the ground up to where the next jump, spring or gate is
    const c = this.wary && !this.around ? this.wary : nav.costs(goal); let a = here, way = nav.next(a, goal, c); for (let k = 0; way?.how === 'walk' && k < 200; k++) { a = way.to; if (a === goal) return this.walk(p, exact, 0); way = nav.next(a, goal, c); } if (!way) return this.walk(p, exact, 0);
    this.way = way; const x = way.x, dx = way.to.x - x, d = x - p.x; if (way.how === 'gate' || way.how === 'spring') return this.walk(p, x, 0, true);
    const up = a.y - way.to.y, want = clamp(dx / (up > SINGLE ? 80 : up > 0 ? 52 : 34 + Math.sqrt((2 * Math.max(0, -up)) / G)), -this.top, this.top);
    if (way.how === 'drop' && Math.abs(d) < 40) return this.walk(p, x + Math.sign(dx) * 60, want); // over the edge
    if (Math.abs(d) < 24 + Math.abs(p.gsp) && Math.abs(p.gsp - want) < 3.6) return (dx > 0 ? RIGHT : LEFT) | this.tap(JUMP);
    return this.walk(p, x, want);
  }
  /** Be at x with speed v. */
  walk(p, x, v, brisk = false) {
    const d = x - p.x; if (this.quick && Math.abs(d) > 420 && p.stun <= 0 && this.now > this.rest && p.gsp * Math.sign(d) < 8.4 && p.gsp * d >= 0 && !p.ball && Math.abs(p.angle) < 0.3) { // a long way to go: do not wait for the legs to get up to speed
      this.rest = this.now + 24; const dir = Math.sign(d); if (this.rng.chance(this.quick) && this.nav.runway(this.at ?? this.nav.near(p.x, p.y), p.x, p.y, dir) && this.tap(JUMP)) { this.burst = { dir, f: this.now }; return (dir > 0 ? RIGHT : LEFT) | JUMP; }
    }
    const top = this.quick ? Math.max(this.top, Math.abs(p.gsp)) : this.top; if (d * v < 0 && Math.abs(d) > 8) v = 0; const near = brisk ? 3 : 0, want = clamp(v + Math.sign(d) * Math.min(top, Math.max(near, Math.abs(d) * 0.11)), -top, top); let m = 0;
    if (Math.abs(d) < 9 && Math.abs(v) < 0.5 && !brisk) return Math.abs(p.gsp) > 1 ? (p.gsp > 0 ? LEFT : RIGHT) : 0;
    if (p.gsp < want - 0.25) m = RIGHT; else if (p.gsp > want + 0.25) m = LEFT; else m = 0;
    if (p.pushing && m && this.rng.chance(0.2)) m |= this.tap(JUMP); // something is in the way
    const s = this.nav.springs.find((q) => Math.abs(q.y + 9 - p.y - FEET) < 24 && (q.x - p.x) * Math.sign(p.gsp || 1) > 16 && Math.abs(q.x - p.x) < 34 + Math.abs(p.gsp) * 5); if (s && Math.abs(s.x - x) > 24 && !brisk && Math.abs(p.gsp) > 3 && Math.sign(d) === Math.sign(s.x - p.x) && Math.abs(d) > Math.abs(s.x - p.x)) m |= this.tap(JUMP); // over a spring that leads somewhere else
    return m;
  }
  /** In the air: come down on b. */
  fly(p, b) {
    const feet = p.y + p.hr, dy = b.y - feet, t = dy > 0 || p.vy < 0 ? (p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 2 * G * Math.max(dy, 0)))) / G : 8, land = p.x + p.vx * Math.max(6, t), off = b.x - land; let m = Math.abs(off) < 14 ? 0 : off > 0 ? RIGHT : LEFT;
    if (feet > b.y - 6 && p.vy > -1.2 && !p.doubleUsed && !p.launched) return m | this.tap(JUMP);
    if (p.wallGrace > 0 && feet > b.y - 6) return m | this.tap(JUMP);
    if (p.vy < 0 && p.jumping) m |= JUMP; return m;
  }
}
