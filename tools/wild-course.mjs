// Course parts for the planet's ground: solid land instead of islands, ravines with a way
// out instead of pits, lakes, vines and glides. Used by the generators of levels 4 and 5.

import fs from 'node:fs';
import { Course } from './course.mjs';
import { roleOf } from '../src/game/entities.js';
import '../src/game/wilds.js';

const G = JSON.parse(fs.readFileSync(new URL('../data/physics.json', import.meta.url))).gravity;
/** How hard a mushroom has to throw to get this high. */
export const throwFor = (height) => Math.ceil(2 * Math.sqrt(2 * G * height)) / 2;

const SMALL = ['bush', 'fern', 'blooms', 'tallgrass', 'reeds', 'toadstools'], SLOPES = ['pine', 'sapling', 'fern', 'toadstools', 'stump'];
/** What nothing may stand in front of or behind. */
const READ = ['spikes', 'spring', 'booster', 'sign', 'checkpoint', 'capsule', 'goal', 'geyser', 'dandelion', 'board', 'board_end', 'breakable', 'boulder', 'snapper', 'mole', 'laser', 'husk', 'toggle', 'colorblock'], WIDTH = { oak: 60, falls: 0, trunk: 0, canopy: 0 };

export class WildCourse extends Course {
  /** From here on the ground is solid all the way down. */
  land(depth = 640) { this.base = { depth, flatBottom: true }; this.under = null; this.fronts = SMALL; }
  /** From here on pieces float, with roots hanging from them. */
  rocks() { this.base = { style: 'cliff' }; this.under = 'creepers'; this.fronts = SMALL; }

  /**
   * A cut in the land with a floor `depth` below, and a mushroom that throws Flash up the far side. Nobody dies in one, but
   * the way over it is quicker. dy: how much lower the far side is. fill(track) places things on the floor, from the left.
   */
  ravine(gap, dy, depth, fill = null, { mushroom = true, theme } = {}) {
    const { x, y } = this, t = this.island(x - 10, y + depth, { theme }); t.flat(gap / 2 + 10);
    if (fill) fill(t); t.flat(gap / 2 + 10);
    if (mushroom) t.put('mushroom', -96, 0, { power: throwFor(depth - dy + 130) });
    t.end({ depth: 420, flatBottom: true }); this.x = x + gap; this.y = y + dy; return t;
  }
  /** Where one kind of land ends and the next begins: a low cut between them, so the ground does not change color in the middle of a field. */
  border(theme, corruption, name, opts = {}, { gap = 300, dy = 0, depth = 130 } = {}) {
    const x = this.x; this.zone(x + gap / 2, theme, corruption, name, opts); this.ravine(gap, dy, depth, null, { mushroom: false, theme });
    this.decor('stone', x + gap * 0.3, this.level.terrain.at(-1).points[0][1], { layer: 'back' }); return this;
  }
  /** Vines in a row over a gap: the first one 200 px from the edge. Returns how wide the gap has to be. */
  vines(n, { every = 520, length = 250, swing = 40, drop = 0, tree = true, lift = 74, first = 200, last = 420 } = {}) {
    for (let i = 0; i < n; i++) {
      const x = this.x + first + i * every, y = this.y - lift - length + i * drop; this.add('vine', x, y, { length, swing, phase: Math.round(((i * 0.35) % 1) * 20) / 20 });
      if (tree) { this.decor('canopy', x, y + 22, { layer: 'back', flip: i % 2 === 1 }); }
      if (i < n - 1) this.add('volts', x + every / 2 - 90, y + length - 90 + drop / 2, { count: 5, gap: 42, arc: 70, angle: 0 });
    }
    return first + (n - 1) * every + last;
  }
  /** Water in a hollow of a finished track, up to the height `top`, between two x positions. */
  lake(t, xa, xb, top, props = {}) {
    let a = null, b = null, bed = top; for (let x = xa; x <= xb; x += 4) { const y = t.surfaceY(x); if (y > top) { a ??= x; b = x; bed = Math.max(bed, y); } }
    if (a === null) throw new Error(`no hollow below ${top} between ${xa} and ${xb}`);
    const width = Math.ceil((b - a + 8) / 16) * 16; return this.add('water', (a + b) / 2, top, { width, height: Math.ceil((bed - top) / 10) * 10, ...props });
  }
  /** A dandelion at the edge of the last piece, and volts along the way it goes. Returns how far down it has gone after `far` px. */
  glide(far, { time = Math.ceil((far / 6.2 + 60) / 30) * 30, volts = 5 } = {}) {
    this.add('dandelion', this.x - 46, this.y - 96, { time }); const fall = (d) => (d / 6.6) * 1.7 - 90;
    for (let i = 1; i <= volts; i++) { const d = (far * i) / (volts + 1); this.add('volts', this.x + d - 80, this.y + fall(d - 80) + 4, { count: 5, gap: 41, angle: 14 }); }
    return Math.round(fall(far) + 90);
  }

  /** Scenery that would hide something important goes. */
  finish() {
    const L = this.level, busy = L.entities.filter((e) => READ.includes(roleOf(e.type)) || e.type === 'mud');
    L.decor = L.decor.filter((d) => ['thruster', 'creepers', 'trunk', 'canopy', 'falls'].includes(d.type) || d.keep || !busy.some((e) => Math.abs(e.y - d.y) < 110 && Math.abs(e.x - d.x) < (WIDTH[d.type] ?? 58) + (e.width ?? 0) / 2));
    for (const d of L.decor) delete d.keep;
    const wet = L.entities.filter((e) => e.type === 'water'); // only reeds grow in water
    L.decor = L.decor.filter((d) => ['reeds', 'falls', 'creepers', 'trunk'].includes(d.type) || !wet.some((e) => Math.abs(e.x - d.x) < e.width / 2 + 10 && d.y > e.y + 4 && d.y < e.y + e.height + 40));
    return L;
  }
  /** Trees and ferns on the slopes of a finished track, which dress() leaves bare. */
  hillside(t, chance = 0.4) {
    for (let x = t.x0 + 60; x < t.x - 60; x += this.rng.range(110, 260)) {
      const y = t.surfaceY(x), s = Math.abs(t.surfaceY(x + 14) - t.surfaceY(x - 14)) / 28; if (s > 0.06 && s < 0.5 && this.rng.chance(chance)) this.decor(this.rng.pick(SLOPES), x, y + 5 + s * 10, { flip: this.rng.chance(0.5), layer: 'back' });
    }
    return t;
  }
}
