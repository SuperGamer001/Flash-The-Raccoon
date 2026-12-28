// Which level a race runs through, and what an arena has to have.

import { REGISTRY, roleOf } from '../game/entities.js';
import '../game/wilds.js';
import { withoutCorruption } from '../game/level.js';
import { validateLevel } from '../game/validate.js';

export const isBoss = (type) => !!REGISTRY[type]?.def.label.startsWith('Boss');

/** A level of the campaign as a race: no corruption and no boss. The gate stands where the boss would have waited, and that place no longer has the boss's name. */
export function raceCourse(level) {
  const boss = level.entities.find((e) => isBoss(e.type)), l = withoutCorruption(level); if (!boss) return l;
  const at = l.zones.findLastIndex((z) => z.x <= boss.x);
  return { ...l, zones: l.zones.map((z, i) => (i === at ? { ...z, name: 'THE FINISH' } : z)), entities: level.entities.filter((e) => e !== boss).map((e) => (roleOf(e.type) === 'goal' ? { ...e, x: boss.x, y: boss.y } : e)) };
}
/** How far along the course somebody is, from 0 to 1. */
export function progress(level, x) { const a = level.start.x, b = (level.entities.find((e) => roleOf(e.type) === 'goal') ?? { x: a + 1 }).x; return Math.max(0, Math.min(1, (x - a) / (b - a || 1))); }

/** Where things are in an arena: level.spots = { spawns: [[x, y], ...], flags, hideouts: [{ x, y, look }], net }. x, y is always the ground there. */
export function validateArena(game, level, themes = null, songs = null) {
  const out = validateLevel(level, themes, songs).filter((p) => !p.text.startsWith('there is no goal')), s = level.spots ?? {}, need = (ok, text) => { if (!ok) out.push({ text, x: level.start.x, y: level.start.y }); }, at = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
  need(Array.isArray(s.spawns) && s.spawns.length >= 8 && s.spawns.every(at), 'an arena needs eight places to start from'); if (game === 'flag') need(s.flags?.length === 2 && s.flags.every(at), 'there have to be two flags'); if (game === 'hide') need(s.hideouts?.length >= 10, 'there are not enough places to hide'); if (game === 'volley') need(Number.isFinite(s.net?.x), 'there is no net');
  if (level.entities.some((e) => e.type === 'checkpoint' || isBoss(e.type))) out.push({ text: 'an arena has no checkpoints and no boss', x: 0, y: 0 }); return out;
}
