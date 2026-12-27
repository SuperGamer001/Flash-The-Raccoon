// Level checks shared by the CLI and the Level Editor.
import { normalizeLevel, pieceOutline, buildCollision, levelBounds } from './level.js';
import { REGISTRY, prop, roleOf } from './entities.js';
import './wilds.js';
import { TOKENS } from '../core/hints.js';

/** Returns [{ text, x, y }]. An empty list means the level is fine. Pass the themes and songs to have their names checked too. */
export function validateLevel(raw, themes = null, songs = null) {
  const out = [], level = normalizeLevel(raw), add = (text, x, y) => out.push({ text, x: Math.round(x), y: Math.round(y) });
  const S = level.start;
  if (!level.entities.some((e) => roleOf(e.type) === 'goal')) add('there is no goal gate, so the level cannot be finished', S.x, S.y);
  if (themes) for (const k of ['zones', 'terrain', 'loops', 'rails', 'decor']) for (const o of level[k]) if (o.theme && !themes[o.theme]) add(`${k === 'zones' ? `zone "${o.name}"` : k} uses the theme "${o.theme}", which does not exist`, o.x ?? o.points[0][0], o.y ?? o.points?.[0][1] ?? S.y);
  if (songs) for (const o of [level, ...level.zones]) if (o.music && !songs[o.music]) add(`${o === level ? 'the level' : `zone "${o.name}"`} plays the song "${o.music}", which does not exist`, o.x ?? S.x, S.y);
  for (const t of level.terrain) {
    if (t.points.length < (t.open ? 2 : 3)) { add(`terrain ${t.id} has too few points`, t.points[0]?.[0] ?? 0, t.points[0]?.[1] ?? 0); continue; }
    if (t.open) continue;
    const p = pieceOutline(t), hit = selfIntersection(p);
    if (hit) add(`terrain ${t.id} crosses itself near ${Math.round(hit.x)}, ${Math.round(hit.y)}`, hit.x, hit.y);
  }
  const { col } = buildCollision(level), b = levelBounds(level);
  if (col.isInside(S.x, S.y, null)) add('the start position is inside solid ground', S.x, S.y);
  if (!col.groundBelow(S.x, S.y, 2000)) add('there is no ground under the start position', S.x, S.y);
  if (b.y1 > level.killY) add(`objects extend below the kill line (${Math.round(b.y1)} > ${level.killY})`, S.x, level.killY);
  for (const e of level.entities) {
    if (!REGISTRY[e.type]) { add(`unknown entity type "${e.type}"`, e.x, e.y); continue; }
    if (['skitter', 'urchin', 'lancer', 'lightning', 'checkpoint', 'goal', 'sign', 'booster', 'capsule', 'boar', 'quillback', 'toad', 'shellback', 'snapper', 'mole', 'mud', 'geyser', 'board', 'board_end', 'husk'].includes(roleOf(e.type)) && prop(e, 'mount') !== 'ceiling') {
      const dyn = level.entities.some((o) => ['crumble', 'platform', 'phase', 'leaf', 'lilypad'].includes(roleOf(o.type)) && Math.abs(o.x - e.x) < 80 && Math.abs(o.y - e.y) < 60);
      if (!dyn && !col.groundBelow(e.x, e.y - 40, roleOf(e.type) === 'capsule' ? 230 : 130)) // a capsule may hang a jump high
        add(`${e.type} at ${e.x}, ${e.y} is not standing on anything`, e.x, e.y);
    }
    if (roleOf(e.type) === 'sign') for (const [all, w] of String(prop(e, 'text')).matchAll(/\{(\w*)\}/g)) if (!TOKENS.includes(w.toUpperCase())) add(`sign at ${e.x}, ${e.y} names the button ${all}, choose from ${TOKENS.map((t) => `{${t}}`).join(' ')}`, e.x, e.y);
    const away = e.type === 'volts' ? 0 : roleOf(e.type) === 'spring' ? Math.cos((prop(e, 'angle') * Math.PI) / 180) : roleOf(e.type) === 'spikes' && prop(e, 'side') === 'down' ? -1 : 1; // which way it stands off its surface
    if (col.isInside(e.x, e.y - 30 * away, null) && !['fan', 'gust', 'goo', 'switch', 'turret', 'tide', 'laser', 'meteor', 'flip', 'mace', 'colorblock', 'water', 'vine', 'pike', 'mud', 'icicle', 'ice'].includes(roleOf(e.type)) && prop(e, 'mount') !== 'ceiling') add(`${e.type} at ${e.x}, ${e.y} is buried in terrain`, e.x, e.y);
    if (e.type === 'portal') { const n = level.entities.filter((o) => o.type === 'portal' && prop(o, 'link') === prop(e, 'link')).length; if (n !== 2) add(`warp gate at ${e.x}, ${e.y}: ${n} gates have the pair number ${prop(e, 'link')}, there should be 2`, e.x, e.y); }
    if (prop(e, 'mount') === 'ceiling' && !col.raycast(e.x, e.y + 40, 0, -1, 130, null)) add(`${e.type} at ${e.x}, ${e.y} has no ceiling to hold on to`, e.x, e.y);
    if (e.type === 'pike' && !level.entities.some((o) => o.type === 'water' && Math.abs(o.x - e.x) <= prop(o, 'width') / 2 && Math.abs(o.y - e.y) < 40)) add(`pike at ${e.x}, ${e.y} is not at the surface of any water`, e.x, e.y);
  }
  for (const l of level.loops) {
    const h = col.raycast(l.x, l.y - 30, 0, 1, 60, null, { filter: (s) => !s.loop });
    if (!h || Math.abs(h.y - l.y) > 3) add(`loop ${l.id ?? ''} at ${l.x}, ${l.y} does not touch flat ground at its base`, l.x, l.y);
  }
  return out;
}

function selfIntersection(p) {
  const n = p.length, X0 = p.map((a, i) => Math.min(a.x, p[(i + 1) % n].x)), X1 = p.map((a, i) => Math.max(a.x, p[(i + 1) % n].x));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if ((i === 0 && j === n - 1) || X1[i] < X0[j] || X1[j] < X0[i]) continue;
    const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    const o = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
    const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
    if (((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) && ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))) return a;
  }
  return null;
}
