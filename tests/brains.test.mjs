// How well the computer plays: the skill levels differ, nobody gets stuck, and a person can still win.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Versus } from '../src/modes/versus.js';
import { Brain } from '../src/modes/brains.js';
import { Nav } from '../src/modes/nav.js';
import { hiders, timeAsIt } from '../src/modes/rules.js';
import { GAMES } from '../src/modes/games.js';
import { Rng } from '../src/core/math.js';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))), physics = json('data/physics.json'), animations = json('data/animations.json');
const round = (game, o) => new Versus({ game, level: json('data/arenas/' + GAMES[game].arena), physics, animations, foes: 3, squad: 2, skill: 1, seek: null, seed: 1, ...o });
/** Let the computer play for everybody. skills: for the player first, then for the others. */
function play(game, skills, o = {}, see = () => {}) {
  const v = round(game, { foes: skills.length - 1, ...o }), seat = (l, i) => new Brain(v.arena, l, new Nav(v.world), skills[i], new Rng((o.seed ?? 1) * 97 + i)), all = v.locals.map(seat); v.brains = all.slice(1); let f = 0;
  while (!v.done && f++ < 60 * 400) { v.step(v.waiting ? 0 : all[0].think()); see(v); } assert.ok(v.done, 'the round ends'); return v;
}
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('volleyball: every skill level beats the one below', () => {
  for (const [hi, lo] of [[1, 0], [2, 1]]) { let won = 0; for (const seed of seeds(5)) { const s = play('volley', [hi, lo], { squad: 1, seed }).state, me = s.teams.me; if (s.score[me] > s.score[1 - me]) won++; } assert.ok(won >= 3, `skill ${hi} won ${won} of 5 against skill ${lo}`); }
});
test('capture the flag: one against one is no standoff', () => {
  for (const seed of seeds(4)) { let stuck = 0; const s = play('flag', [2, 2], { squad: 1, seed }, (v) => { if (v.state.flags.every((q) => q.at === 'held')) stuck++; }).state; assert.ok(stuck < 60 * 90, `both of them ran around with a flag for ${Math.round(stuck / 60)} s`); assert.ok(s.score[0] + s.score[1] > 0); }
});
test('tag: the better one is it for a shorter time', () => {
  let hi = 0, lo = 0; for (const seed of seeds(4)) { const v = play('tag', [2, 0, 2, 0], { seed }), s = v.state, t = s.over ?? s.ends; v.state.ids.forEach((id, i) => { if (i % 2) lo += timeAsIt(s, id, t); else hi += timeAsIt(s, id, t); }); } assert.ok(hi < lo * 0.7, `${Math.round(hi / 1000)} s against ${Math.round(lo / 1000)} s`);
});
test('hide and seek: the computer finds most people who sit still, and never everybody', () => {
  for (const [skill, n] of [[0, 12], [1, 16], [2, 24]]) {
    let free = 0; const rng = new Rng(5); for (const seed of seeds(n)) { const v = round('hide', { skill, seed: 300 + seed, seek: false }), all = v.arena.spots.hideouts, h = all[rng.int(0, all.length - 1)]; while (v.waiting) v.step(0); v.locals[0].w.player.reset(h.x, h.y - 29); while (!v.done && !v.state.seek.includes('me')) v.step(BTN.DOWN); if (hiders(v.state).includes('me')) free++; }
    assert.ok(free >= 1, `skill ${skill}: hiding can be won`); assert.ok(free <= n * 0.5, `skill ${skill}: ${free} of ${n} got away`);
  }
});
