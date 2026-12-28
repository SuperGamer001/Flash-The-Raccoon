// Pacing check: rides the main route of a level without anybody in the way and notes how fast Flash is there. Everything
// that can hurt him should stand where he is slow: after a small wall, a climb or a checkpoint, never in the middle of a run.

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { World } from '../src/game/world.js';
import { REGISTRY, roleOf } from '../src/game/entities.js';
import { Bot } from './bot.mjs';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const GROUP = (t) => REGISTRY[t]?.def.group, BOSS = /^Boss/;
/** Things that hit whoever runs into them. What falls or strikes shows a warning of its own, and pits belong to the terrain. */
export const isFoe = (e) => (GROUP(e.type) === 'Enemies' && !BOSS.test(REGISTRY[e.type].def.label)) || ['spikes', 'mace', 'laser'].includes(roleOf(e.type));
export const FAST = 14; // px per frame. Running on the flat tops out at 9.2 and a hill adds a little, so this only happens after boosters, loops and long slopes

const STOP = 7; // slower than this and he has seen what stands ahead

/** Where Flash goes, [x, y, speed, riding] per frame, with every foe taken out of the way. */
export function trace(level, seed = 1, limit = 9 * 3600) {
  const l = structuredClone(level); l.entities = l.entities.filter((e) => !isFoe(e));
  const w = new World(l, { physics: json('data/physics.json'), animations: json('data/animations.json'), seed }), bot = new Bot(seed), out = []; w.god = true; let v = 0;
  while (w.frame < limit && !w.finished) { w.step(bot.think(w)); const p = w.player; if (!p.homing) v = p.grounded || p.mode === 'grind' ? Math.abs(p.gsp) : Math.abs(p.vx); out.push([p.x, p.y, v, p.board, w.boss ? 1 : 0]); } // a homing dash is an attack of his own choice, so what counts is how fast he was when it began
  return { path: out, finished: !!w.finished, time: w.time / 60 };
}

/** Foes on the way that Flash meets at a run: [{ type, x, y, v }]. */
export function surprises(level, path) {
  const bins = new Map(), B = 100; for (const p of path) if (!p[4]) { const k = Math.floor(p[0] / B); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); }
  const out = [];
  for (const e of level.entities) {
    if (!isFoe(e)) continue; let v = 0, near = false, rides = 0, n = 0;
    for (let k = Math.floor((e.x - 420) / B); k <= Math.floor(e.x / B); k++) for (const p of bins.get(k) ?? []) { if (Math.abs(p[1] - e.y) > 105 + Math.abs(p[0] - e.x) * 0.55) continue; n++; if (p[3]) rides++; v = p[2] < STOP ? 0 : Math.max(v, p[2]); if (Math.abs(p[0] - e.x) < 110 && Math.abs(p[1] - e.y) < 95) near = true; }
    if (near && v > FAST && rides < n / 2) out.push({ type: e.type, x: e.x, y: e.y, v: +v.toFixed(1) });
  }
  return out;
}

// node tools/pace.mjs level1 level2 ...
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const name of process.argv.length > 2 ? process.argv.slice(2) : json('data/campaign.json').levels ?? json('data/campaign.json')) {
  const file = String(name.file ?? name).replace(/\.json$/, ''), L = json(`data/levels/${file}.json`), t = trace(L), bad = surprises(L, t.path);
  let ride = 0, from = null; for (const [x, , , riding] of t.path) { from = riding ? from ?? x : null; if (from !== null) ride = Math.max(ride, x - from); }
  console.log(`${file}: ${t.finished ? `${Math.round(t.time)} s` : 'the way through is blocked'}, longest ride ${Math.round(ride)} px, ${bad.length ? 'met at full speed:' : 'nothing in the way of the fast stretches'}`);
  for (const b of bad) console.log(`  ${b.type} at x=${b.x} y=${b.y}, speed ${b.v}`);
}
