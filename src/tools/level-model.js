// Everything the Level Editor knows about level objects that is not UI: shapes to
// place, bounds, hit tests, moving, mirroring. No DOM, so the tests can use it.

import { flatten, pointInPolygon } from '../physics/geometry.js';
import { pieceOutline } from '../game/level.js';
import { REGISTRY, voltPositions, prop, roleOf } from '../game/entities.js';
import '../game/wilds.js';
import { DECOR } from '../render/sprites.js';

/** Ready-made pieces. Points are relative to the click; y = 0 is the walking surface. */
export const SHAPES = {
  island: { label: 'Island', kind: 'terrain', points: [[-300, 0], [300, 0], [240, 130], [60, 200], [-120, 185], [-250, 110]] },
  block: { label: 'Block', kind: 'terrain', points: [[-100, 0], [100, 0], [100, 80], [-100, 80]] },
  hill: { label: 'Hill', kind: 'terrain', points: [[-460, 0], [-320, 0, 1], [0, -140, 1], [320, 0, 1], [460, 0], [360, 170], [0, 220], [-360, 170]] },
  valley: { label: 'Valley', kind: 'terrain', points: [[-460, 0], [-320, 0, 1], [0, 140, 1], [320, 0, 1], [460, 0], [380, 190], [0, 320], [-380, 190]] },
  slope: { label: 'Downhill', kind: 'terrain', points: [[-460, 0], [-330, 0, 1], [330, 260, 1], [460, 260], [380, 430], [0, 330], [-380, 150]] },
  ramp: { label: 'Take-off ramp', kind: 'terrain', points: [[-300, 0], [-60, 0, 1], [150, -56, 1], [212, -90], [212, 70], [0, 150], [-240, 100]] },
  quarter: { label: 'Wall run', kind: 'terrain', points: [[-320, 0], [-60, 0, 1], [81, -59, 1], [140, -200, 1], [140, -360], [340, -360], [340, 90], [120, 180], [-260, 110]] },
  bridge: { label: 'Bridge (one-way)', kind: 'terrain', points: [[-200, 0], [200, 0]], props: { open: true } },
  loop: { label: 'Loop', kind: 'loops', props: { r: 190 } },
  rail: { label: 'Grind rail', kind: 'rails', points: [[-300, 0], [-180, 12, 1], [0, 34, 1], [180, 12, 1], [300, 0]] },
  zone: { label: 'Zone border', kind: 'zones' },
};

/** Things that belong on the ground, and how far above it their anchor sits. */
const GROUND = { capsule: 0, checkpoint: 0, goal: 0, sign: 0, spring: 0, booster: 0, fan: 0, board: 0, board_end: 0, breakable: 0, laser: 0, spikes: 0, skitter: 20, urchin: 20, turret: 20, warden: 0, tempest: 0, lodestar: 0, lancer: 20, lightning: 0, geyser: 0, mud: 0, boar: 20, quillback: 20, toad: 20, shellback: 20, snapper: 20, mole: 20, tusker: 0, gravelmaw: 0, husk: 20, frostwing: 0, hollowheart: 0, ice: 0 };
export function groundOffset(kind, o) {
  if (kind === 'loops') return 0;
  if (kind === 'start') return 32;
  if (kind === 'decor') return o.type === 'thruster' ? null : 0;
  if (kind !== 'entities' || (roleOf(o.type) === 'spikes' && prop(o, 'side') !== 'up') || prop(o, 'mount') === 'ceiling' || (roleOf(o.type) === 'spring' && prop(o, 'angle') !== 0)) return null;
  return GROUND[roleOf(o.type)] ?? null;
}

export function freshId(level, prefix) { const used = new Set([...level.terrain, ...level.loops, ...level.rails].map((o) => o.id)); let n = 1; while (used.has(prefix + n)) n++; return prefix + n; }

/** Build a new object of a palette item at a position. */
export function make(level, item, x, y, theme) {
  const [group, type] = item.split(':');
  if (group === 'entities') return { kind: 'entities', o: { type, x, y } };
  if (group === 'decor') return { kind: 'decor', o: { type, x, y, layer: 'back' } };
  const s = SHAPES[type];
  if (s.kind === 'zones') return { kind: 'zones', o: { x, theme, corruption: 0, name: 'NEW ZONE' } };
  if (s.kind === 'loops') return { kind: 'loops', o: { id: freshId(level, 'l'), x, y, ...s.props } };
  return { kind: s.kind, o: { id: freshId(level, s.kind === 'rails' ? 'r' : 't'), ...s.props, points: s.points.map(([a, b, c]) => (c ? [x + a, y + b, 1] : [x + a, y + b])) } };
}

const around = (pts, m = 0) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m }; };

/** Bounding box in world units. `inst` is the live entity, when there is one. */
export function boundsOf(kind, o, inst) {
  if (kind === 'terrain' || kind === 'rails') return around(o.points, kind === 'rails' || o.open ? 6 : 0);
  if (kind === 'loops') return { x0: o.x - o.r, y0: o.y - o.r * 2, x1: o.x + o.r, y1: o.y };
  if (kind === 'start') return { x0: o.x - 14, y0: o.y - 32, x1: o.x + 14, y1: o.y + 32 };
  if (kind === 'zones') return { x0: o.x - 4, y0: -1e6, x1: o.x + 4, y1: 1e6 };
  if (kind === 'decor') { const d = DECOR[o.type] ?? { w: 20, h: 20 }, y0 = o.type === 'thruster' || o.up ? o.y : o.y - d.h; return { x0: o.x - d.w / 2, y0, x1: o.x + d.w / 2, y1: y0 + d.h }; }
  const p = (k) => prop(o, k), def = REGISTRY[o.type]?.def ?? { w: 20, h: 20 }, box = (w, up, down) => ({ x0: o.x - w / 2, y0: o.y - up, x1: o.x + w / 2, y1: o.y + down });
  switch (roleOf(o.type)) {
    case 'water': case 'mud': return box(p('width'), o.type === 'mud' ? 6 : 0, o.type === 'mud' ? 12 : p('height'));
    case 'geyser': return box(p('width'), 26, 12);
    case 'vine': return box(34, 6, p('length') + 20);
    case 'leaf': case 'lilypad': return box(p('width'), 8, 20);
    case 'snapper': return box(50, 40, 22);
    case 'pike': return box(60, 30, 20);
    case 'mole': return box(50, 24, 22);
    case 'boulder': return box(56, 28, 28);
    case 'volts': return around(voltPositions(o), 11);
    case 'fan': return box(p('width'), 24, 8);
    case 'goo': return box(p('width'), 0, p('height'));
    case 'switch': return box(12, p('h') / 2, p('h') / 2);
    case 'flip': return box(34, p('height') / 2, p('height') / 2);
    case 'mace': return box(40, 20, 20);
    case 'colorblock': return box(p('width'), 0, p('height'));
    case 'laser': if (o.type === 'crystal') return box(p('width'), p('length'), 4); { const a = (p('angle') * Math.PI) / 180, l = p('length'); return around([[o.x, o.y], [o.x + Math.sin(a) * l, o.y - Math.cos(a) * l]], 10); }
    case 'platform': case 'crumble': case 'phase': return box(p('width'), 3, 20);
    case 'meteor': case 'tide': return box(44, 22, 22);
    case 'gust': return box(p('width'), p('height') / 2, p('height') / 2);
    case 'lightning': return box(p('width'), 150, 0);
    case 'ice': return box(p('width'), 10, 14);
    case 'icicle': return box(30, 4, 62);
    case 'warden': case 'tempest': case 'lodestar': case 'tusker': case 'gravelmaw': case 'frostwing': case 'hollowheart': return box(120, 120, 0);
  }
  if (inst) { const b = inst.box; return { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }; }
  const up = { strider: 84, nest: 34, mushroom: 46 }[o.type]; if (up || GROUND[roleOf(o.type)] === 0) return box(def.w + (up ? 14 : 0), up ?? def.h, 5); // stands on its anchor
  return box(def.w, def.h / 2, def.h / 2);
}

/** Does this object lie under the point? `slack` is a few screen pixels in world units. */
export function hits(kind, o, x, y, slack, inst) {
  if (kind === 'terrain' && !o.open) return pointInPolygon(pieceOutline(o), x, y);
  if (kind === 'terrain' || kind === 'rails') return distanceTo(flatten(o.points), x, y) < slack + 6;
  if (kind === 'loops') return Math.abs(Math.hypot(x - o.x, y - (o.y - o.r)) - o.r) < slack + 14;
  if (kind === 'entities' && o.type === 'volts') return voltPositions(o).some(([a, b]) => Math.hypot(x - a, y - b) < 12 + slack);
  const b = boundsOf(kind, o, inst);
  return x > b.x0 - slack && x < b.x1 + slack && y > b.y0 - slack && y < b.y1 + slack;
}

function distanceTo(pts, x, y) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t)); }
  return best;
}

export const anchorOf = (kind, o) => (o.points ? o.points[0] : [o.x, o.y ?? 0]);

/** Move to `from` (a deep copy taken when the drag began) plus an offset. */
export function moveFrom(kind, o, from, dx, dy) {
  if (o.points) o.points = from.points.map(([x, y, s]) => (s ? [Math.round(x + dx), Math.round(y + dy), 1] : [Math.round(x + dx), Math.round(y + dy)]));
  else { o.x = Math.round(from.x + dx); if (kind !== 'zones') o.y = Math.round(from.y + dy); }
}

export function mirror(kind, o, cx) {
  const X = (x) => Math.round(2 * cx - x);
  if (o.points) { o.points = o.points.map(([x, y, s]) => (s ? [X(x), y, 1] : [X(x), y])).reverse(); return; }
  if (kind === 'zones') return;
  o.x = X(o.x);
  if (kind === 'decor') { o.flip = !o.flip; return; }
  if (kind !== 'entities') return;
  const props = REGISTRY[o.type]?.def.props ?? {};
  if (o.type === 'volts') { if (prop(o, 'shape') === 'line') { const a = 180 - prop(o, 'angle'); o.angle = a > 180 ? a - 360 : a; } } else if (props.angle && prop(o, 'angle')) o.angle = -prop(o, 'angle');
  if (o.type === 'pike') o.range = -prop(o, 'range');
  if (props.dir) o.dir = -prop(o, 'dir');
  if (props.side) o.side = { left: 'right', right: 'left' }[prop(o, 'side')] ?? prop(o, 'side');
  if (props.right) [o.right, o.left] = [prop(o, 'left'), prop(o, 'right')];
}
