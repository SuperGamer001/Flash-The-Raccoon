// Level file -> collision world. Also the single place that knows the level format.

import { flatten, buildSegments, signedArea } from '../physics/geometry.js';
import { CollisionWorld } from '../physics/collision.js';
import { clamp, invLerp, lerp } from '../core/math.js';

export const LAYERS = { a: 1, b: 2, both: 3 };

/** A loop: full ring, inward faces, lower flanks gated so you can enter and leave. */
export function loopSegments(loop) {
  const gate = { x: loop.x, y: loop.y - loop.r, r: loop.r };
  const n = Math.max(24, Math.round((Math.PI * 2 * loop.r) / 14));
  const pts = [];
  // start at the bottom and go right, up, over, down: solid stays on the right-hand side
  for (let i = 0; i <= n; i++) {
    const a = Math.PI / 2 - (i / n) * Math.PI * 2;
    pts.push({ x: gate.x + Math.cos(a) * loop.r, y: gate.y + Math.sin(a) * loop.r });
  }
  const segments = buildSegments(pts, false, { open: true, loop: true, piece: loop });
  segments[0].a1 = 0; segments[segments.length - 1].a2 = 0;
  segments.forEach((s, i) => {
    const f = (i + 0.5) / n;
    if (f < 0.36) { s.gate = gate; s.gateSide = 'R'; }
    else if (f > 0.64) { s.gate = gate; s.gateSide = 'L'; }
  });
  return { segments, gate, points: pts };
}

export function emptyLevel(name = 'Untitled') {
  return {
    format: 1, name, subtitle: '', killY: 2400,
    music: 'haven', restore: 0, par: 230, // song; corruption lifted by finishing; target time in seconds
    start: { x: 200, y: 900 },
    zones: [{ x: 0, theme: 'haven', corruption: 0, name: 'New Zone' }],
    terrain: [{ id: 't1', points: [[0, 1000], [1200, 1000], [1100, 1220], [120, 1200]] }],
    loops: [], rails: [], entities: [], decor: [],
  };
}

/** Fill in defaults so tools and game can rely on every field existing. */
export function normalizeLevel(raw) {
  const l = { ...emptyLevel(), ...structuredClone(raw) };
  for (const k of ['zones', 'terrain', 'loops', 'rails', 'entities', 'decor']) l[k] ??= [];
  if (!l.zones.length) l.zones.push({ x: 0, theme: 'haven', corruption: 0, name: 'Zone' });
  l.zones.sort((a, b) => a.x - b.x);
  // Corruption lifted so far. The world raises it once the level is won. Hidden, so it never ends up in a saved file.
  Object.defineProperty(l, 'relief', { value: 0, writable: true });
  return l;
}

/** Terrain piece -> clockwise outline (or left-to-right line for platforms). */
export function pieceOutline(piece) {
  let pts = flatten(piece.points, !piece.open);
  if (!piece.open && signedArea(pts) < 0) pts = pts.reverse();
  return pts;
}

export function buildCollision(level) {
  const col = new CollisionWorld();
  const gates = [];
  for (const t of level.terrain) {
    if (t.ghost) continue; // scenery only
    const pts = pieceOutline(t);
    col.add(buildSegments(pts, !t.open, {
      open: !!t.open, oneway: !!t.oneway || !!t.open, layer: LAYERS[t.layer ?? 'both'], piece: t,
    }));
  }
  for (const l of level.loops) {
    const { segments, gate } = loopSegments(l);
    col.add(segments);
    gates.push(gate);
  }
  return { col, gates };
}

export function levelBounds(level) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const t of level.terrain) for (const p of t.points) add(p[0], p[1]);
  for (const l of level.loops) { add(l.x - l.r, l.y - l.r * 2); add(l.x + l.r, l.y); }
  for (const r of level.rails) for (const p of r.points) add(p[0], p[1]);
  for (const e of level.entities) add(e.x, e.y);
  add(level.start.x, level.start.y);
  return { x0, y0, x1, y1 };
}

export function zoneIndexAt(level, x) {
  let i = 0;
  while (i + 1 < level.zones.length && x >= level.zones[i + 1].x) i++;
  return i;
}

/** Corruption is interpolated between zones, so decay creeps in rather than switching. */
export function corruptionAt(level, x) {
  const z = level.zones, i = zoneIndexAt(level, x), a = z[i], b = z[i + 1];
  return clamp((b ? lerp(a.corruption, b.corruption, invLerp(a.x, b.x, x)) : a.corruption) - (level.relief ?? 0), 0, 1);
}

/** The same course on a day without corruption: no rifts in the sky, no rot in the ground, no warped music, and nothing to heal at the end. */
export const withoutCorruption = (level) => ({ ...level, restore: 0, zones: level.zones.map((z) => ({ ...z, corruption: 0 })) });

/** What a level does to the city: corruption on arrival, at its worst, and after Flash has won. */
export function corruptionArc(level) {
  const c = level.zones.map((z) => z.corruption);
  return { start: c[0], peak: Math.max(...c), end: Math.max(0, c[c.length - 1] - (level.restore ?? 0)) };
}
