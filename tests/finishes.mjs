import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { corruptionArc, corruptionAt } from '../src/game/level.js';
import { Bot } from '../tools/bot.mjs';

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
