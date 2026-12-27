import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { corruptionArc, corruptionAt } from '../src/game/level.js';
import { Bot } from '../tools/bot.mjs';
import { trace, surprises } from '../tools/pace.mjs';
import '../src/game/wilds.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));

export function finishes(file, seed = 1) {
  test(`the bot finishes ${file}, and winning lifts some corruption`, () => {
    const w = new World(json('data/levels/' + file), { physics: json('data/physics.json'), animations: json('data/animations.json'), seed }), bot = new Bot(seed);
    while (w.frame < 8 * 3600 && !w.finished) w.step(bot.think(w));
    assert.ok(w.finished, `stopped at x=${Math.round(w.player.x)} after ${w.stats.deaths} deaths`);
    assert.equal(w.events.filter((e) => e.type === 'unstuck').length, 0);
    const before = corruptionAt(w.level, w.player.x); for (let i = 0; i < 240; i++) w.step(0);
    const after = corruptionAt(w.level, w.player.x), arc = corruptionArc(w.level);
    assert.ok(after < before, `${after} is not below ${before}`); assert.ok(Math.abs(after - arc.end) < 1e-6);
  });
}

/** The rule for every course: fast stretches are clear, and what hurts stands where Flash has slowed down. ride: how long the longest ride has to be. floor: is there ground below all of the way? */
export function flows(file, { ride = 0, floor = false } = {}) {
  test(`${file} has no enemy or hazard in the middle of a run${ride ? ', and a long ride' : ''}`, () => {
    const L = json('data/levels/' + file), t = trace(L); assert.ok(t.finished, 'the way through is open');
    assert.deepEqual(surprises(L, t.path), []);
    let best = 0, from = null; for (const [x, , , riding] of t.path) { if (riding) from ??= x; else from = null; if (from !== null) best = Math.max(best, x - from); }
    assert.ok(best >= ride, `the longest ride is ${Math.round(best)} px`);
    if (floor) { const w = new World(L, { physics: json('data/physics.json'), animations: json('data/animations.json'), seed: 1 }); for (let i = 0; i < t.path.length; i += 5) { const [x, y] = t.path[i], g = w.col.groundBelow(x, y - 20, 4000); assert.ok(g && g.y < w.killY(x), `nothing to land on at ${Math.round(x)}, ${Math.round(y)}`); } }
  });
}
