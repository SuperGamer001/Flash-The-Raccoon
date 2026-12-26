// "Turtle" course builder: describe a track as a run of flats, slopes, bends and
// loops, and get level JSON. Scripts in this folder use it to generate levels;
// after that the JSON is the source of truth and the Level Editor takes over.

import { Rng, clamp } from '../src/core/math.js';
import { flatten } from '../src/physics/geometry.js';

const R = Math.round;
const PROPS = ['tree', 'tree', 'lamp', 'house', 'antenna', 'planter', 'billboard', 'planter'];

export class Course {
  constructor(meta) {
    this.level = { format: 1, ...meta, zones: [], terrain: [], loops: [], rails: [], entities: [], decor: [] };
    this.rng = new Rng(meta.seed ?? 5); delete this.level.seed;
    this.n = 0; this.props = PROPS;
    this.base = {}; this.under = 'thruster'; this.fronts = null; // how pieces end from here on, what hangs below floating ones, and which scenery may stand before Flash
    this.x = 0; this.y = 0;      // end of the last main-route island
  }
  /** This course seen upside down: what it builds hangs overhead, for stretches where gravity is turned over. Its y counts upwards. */
  get over() { return (this._over ??= new Overhead(this)); }
  piece(p) { this.level.terrain.push(p); }
  id(p) { return `${p}${++this.n}`; }
  /** props: scenery to scatter from here on. extra: other zone fields, such as music. */
  zone(x, theme, corruption, name, { props, ...extra } = {}) { this.level.zones.push({ x: R(x), theme, corruption, name, ...extra }); this.props = props ?? PROPS; }
  add(type, x, y, props = {}) { const e = { type, x: R(x), y: R(y), ...props }; this.level.entities.push(e); return e; }
  decor(type, x, y, props = {}) { this.level.decor.push({ type, x: R(x), y: R(y), ...props }); }
  rail(points) { this.level.rails.push({ id: this.id('r'), points: points.map((p) => p.map(R)) }); }

  /** Start an island at an absolute position. */
  island(x, y, opts = {}) { return new Track(this, x, y, opts); }
  /** Start an island relative to where the last main one ended. */
  next(gap, dy, opts = {}) { return new Track(this, this.x + gap, this.y + dy, { main: true, ...opts }); }
  /** Plain solid block. */
  block(x, y, w, h, opts = {}) { this.piece({ id: this.id('b'), points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((p) => p.map(R)), ...opts }); }
  /** Jump-through walkway. points are left to right. */
  bridge(points, opts = {}) { this.piece({ id: this.id('p'), open: true, points: points.map((p) => p.map(R)), ...opts }); }
}

const HANGS = new Set(['skitter', 'urchin', 'booster', 'turret']);

class Overhead extends Course {
  constructor(real) { super({}); this.real = real; this.rng = real.rng; }
  id(p) { return this.real.id(p); }
  piece(p) { this.real.piece({ ...p, under: true, points: p.points.map(([x, y, ...s]) => [x, -y, ...s]) }); }
  bridge(points, opts = {}) { this.piece({ id: this.id('p'), points: [...points, ...points.toReversed().map(([x, y]) => [x, y + 28])].map((p) => p.map(R)), ...opts }); } // jump-through walkways only work from above
  add(type, x, y, props = {}) {
    const q = { ...props }; if (HANGS.has(type)) q.mount = 'ceiling';
    if (type === 'volts') { for (const k of ['angle', 'arc']) if (q[k]) q[k] = -q[k]; } else if (type === 'spring' || type === 'hoop') q.angle = 180 - (q.angle ?? (type === 'hoop' ? 90 : 0));
    if (type === 'spikes') q.side = 'down';
    return this.real.add(type, x, -y, q);
  }
  decor(type, x, y, props = {}) { this.real.decor(type, x, -y, { ...props, up: true }); }
}

class Track {
  constructor(course, x, y, opts) { this.c = course; this.opts = opts; this.pts = [[x, y]]; this.x = this.x0 = x; this.y = this.y0 = y; this.h = 0; this.flats = []; }

  _smoothLast() { this.pts[this.pts.length - 1][2] = 1; }
  _to(x, y, s) { this.x = x; this.y = y; this.pts.push(s ? [x, y, 1] : [x, y]); }

  /** Straight run along the current heading. A corner in the middle keeps it straight. */
  line(len) {
    const x = this.x + Math.cos(this.h) * len, y = this.y + Math.sin(this.h) * len;
    if (this.pts[this.pts.length - 1][2]) this.pts.push([(this.x + x) / 2, (this.y + y) / 2]);
    if (Math.abs(this.h) < 0.05) this.flats.push([this.x, x, y]);
    this._to(x, y); return this;
  }
  flat(len) { this.h = 0; return this.line(len); }
  /** Smooth S-shaped rise or fall. Negative dy goes up. */
  ease(w, dy) {
    if (this.pts.length === 1 || this.pts[this.pts.length - 1][2]) this.flat(30);
    this._smoothLast(); this._to(this.x + w, this.y + dy, 1); this.h = 0; return this;
  }
  /** Round bend. Positive degrees curl upward. */
  arc(r, deg) {
    if (this.pts.length === 1) this.line(30);
    this._smoothLast();
    const n = Math.max(1, Math.ceil(Math.abs(deg) / 45)), d = (-deg * Math.PI) / 180 / n, s = deg > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const cx = this.x + s * r * Math.sin(this.h), cy = this.y - s * r * Math.cos(this.h);
      this.h += d;
      this._to(cx - s * r * Math.sin(this.h), cy + s * r * Math.cos(this.h), 1);
    }
    return this;
  }
  /** Take-off ramp: curls up to `deg`, then stops dead. */
  kicker(r = 260, deg = 28, len = 60) { this.arc(r, deg); this.line(len); this.kick = true; return this; }
  /** Quarter pipe into a sheer wall, then level ground at the top. */
  wallRun(r, height, top) { this.arc(r, 90); this.line(height); this.h = 0; return this.flat(top); }
  step(dy) { this._to(this.x, this.y + dy); this.h = 0; return this; }
  /** Loop on a flat stretch. The second boost pad sits at its foot, where it cannot be jumped over. */
  loop(r, { pad = 60, boost = 0 } = {}) {
    if (boost) { this.flat(90); this.put('booster', -40, 0, { power: boost }); }
    this.flat(r + pad);
    if (boost) this.put('booster', -r * 0.3, 0, { power: boost });
    this.c.level.loops.push({ id: this.c.id('l'), x: R(this.x), y: R(this.y), r }); this.volt(7, { shape: 'circle', gap: R((r - 34) * 0.9), dy: -r, dx: 0 });
    return this.flat(r + pad);
  }

  /** Place an entity relative to the current point. */
  put(type, dx = 0, dy = 0, props = {}) { this.c.add(type, this.x + dx, this.y + dy, props); return this; }
  volt(count, { dx = 0, dy = -30, gap = 34, ...rest } = {}) { this.c.add('volts', this.x + dx, this.y + dy, { count, gap, ...rest }); return this; }
  do(fn) { fn(this); return this; }

  /** Close the shape with a rocky, engine-bearing underside. */
  end(opts = {}) {
    const { depth = 170, style, flatBottom = false, decor = true } = { ...this.c.base, ...opts };
    const top = flatten(this.pts, false), dense = densify(top), rng = this.c.rng, pts = this.pts.map((p) => p.map((v, i) => (i < 2 ? R(v) : v)));
    const w = this.x - this.x0, under = [];
    const topY = (x) => { let m = -Infinity; for (const p of dense) if (Math.abs(p.x - x) < 70) m = Math.max(m, p.y); return m === -Infinity ? this.y : m; };
    if (flatBottom) { const yb = Math.max(...top.map((p) => p.y)) + depth; under.push([this.x, yb], [this.x0, yb]); }
    else {
      const n = Math.max(2, Math.round(w / 190));
      for (let i = 0; i <= n; i++) {
        const u = 1 - i / n, x = this.x0 + 26 + (w - 52) * u, bulge = Math.sin(clamp(u, 0.02, 0.98) * Math.PI) ** 0.5;
        under.push([x + rng.range(-30, 30) * (i && i < n ? 1 : 0), topY(x) + 46 + depth * bulge * rng.range(0.55, 1.15)]);
      }
    }
    if (!flatBottom) { // keep a minimum thickness everywhere, including under deep valleys
      const yAt = (x) => { for (let i = 1; i < under.length; i++) { const a = under[i], b = under[i - 1]; if (x >= a[0] && x <= b[0]) return [i, a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1])]; } return null; };
      for (let pass = 0; pass < 8; pass++) for (const p of dense) { const q = yAt(p.x); if (q && q[1] < p.y + 56) { const d = p.y + 57 - q[1]; under[q[0]][1] += d; under[q[0] - 1][1] += d; } }
    }
    const piece = { id: this.c.id('t'), points: [...pts, ...under.map((p) => p.map(R))] };
    if (this.opts.theme) piece.theme = this.opts.theme;
    if (style) piece.style = style;
    this.c.piece(piece);
    if (this.opts.main) { this.c.x = this.x; this.c.y = this.y; }
    if (decor) this.dress();
    this.top = top;
    if (!flatBottom && w > 500 && this.c.under) for (let x = this.x0 + 220; x < this.x - 200; x += rng.range(420, 760)) this.c.decor(this.c.under, x, topY(x) + 40 + depth * 0.62, this.c.under === 'thruster' ? { layer: 'back' } : { layer: 'back', up: true });
    return this;
  }

  /** Scatter props on the flat parts. */
  dress() {
    const rng = this.c.rng;
    for (const [a, b, y] of this.flats) for (let x = a + rng.range(20, 90); x < b - 20; x += rng.range(80, 210)) {
      const type = rng.pick(this.c.props), flip = rng.chance(0.5), front = rng.chance(0.13); this.c.decor(type, x, y, { flip, layer: front && (!this.c.fronts || this.c.fronts.includes(type)) ? 'front' : 'back' });
    }
  }

  surfaceY(x) { for (let i = 1; i < this.top.length; i++) { const a = this.top[i - 1], b = this.top[i]; if (x >= a.x && x <= b.x && b.x > a.x) return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y); } return this.y; }
  /** Volts that hug the ground between two x offsets (call after end()). */
  trail(x0, x1, { gap = 40, lift = 30, group = 5 } = {}) {
    for (let x = this.x0 + x0; x < this.x0 + x1; x += gap * group + 50) {
      const xe = x + gap * (group - 1), ya = this.surfaceY(x) - lift, yb = this.surfaceY(xe) - lift;
      this.c.add('volts', x, ya, { count: group, gap: R(Math.hypot(xe - x, yb - ya) / (group - 1)), angle: R((Math.atan2(yb - ya, xe - x) * 180) / Math.PI) });
    }
    return this;
  }
}

function densify(pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 24)); for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }); }
  out.push(pts[pts.length - 1]);
  return out;
}
