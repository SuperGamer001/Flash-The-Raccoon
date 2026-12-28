// The menus of the real app without a window: only drawing, sound and the network are left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Pad, BTN } from '../src/core/input.js';
import { readSave, readMark, freshMark, fitMark, checkpointsOf } from '../src/game/save.js';
import { normalizeLevel } from '../src/game/level.js';
import { World } from '../src/game/world.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'), json = (p) => JSON.parse(read(p));
const physics = json('data/physics.json'), animations = json('data/animations.json'), files = json('data/campaign.json').levels;
const quiet = () => new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } });

let disk = {}; const on = {};
globalThis.localStorage = { getItem: (k) => disk[k] ?? null, setItem: (k, v) => { disk[k] = String(v); } };
globalThis.document = { querySelector: () => null, getElementById: () => null, hasFocus: () => true }; globalThis.addEventListener = (t, f) => { (on[t] ??= []).push(f); };
globalThis.window = globalThis; globalThis.fetch = () => new Promise(() => {}); // the start of the app waits for its data, and the test gives it what it needs
await import('../src/main.js'); const App = globalThis.game.constructor, { Online } = await import('../src/net/online.js');
globalThis.fetch = async (p) => ({ ok: true, json: async () => json(p) });

/** The app with whatever is on the disk, the way it is after a start. */
function boot() {
  const a = new App(); Object.assign(a, { physics, animations, stock: JSON.stringify(physics), campaign: files.map((file) => ({ file, level: normalizeLevel(json('data/levels/' + file)) })), renderer: quiet(), audio: quiet(), panel: quiet(), pad: new Pad(), input: Object.assign(quiet(), { device: 'keys' }) });
  a.renderer.fx = quiet(); a.levelName = files[0]; a.online = new Online(a, 'https://flash.test'); a.toTitle(); return a;
}
const labels = (a) => a.items.map((r) => r[0]), settle = () => new Promise((ok) => setTimeout(ok, 5));
async function pick(a, label) { const i = a.items.findIndex((r) => r[0] === label); assert.ok(i >= 0, `${label} is not one of ${labels(a).join(', ')}`); a.choose(i); await settle(); }
/** Put Flash onto the checkpoint with this number. */
function reach(a, n) { const c = checkpointsOf(a.world.level)[n]; a.world.player.reset(c.x, c.y); a.world.camera.snap(a.world.player); for (let i = 0; i < 5; i++) a.update(0); assert.deepEqual([a.world.checkpoint?.x, a.world.checkpoint?.y], [c.x, c.y]); return c; }
/** Win the level and wait for the results. */
function win(a) { a.world.finish(a.world.entities.find((e) => e.type === 'goal') ?? { x: a.world.player.x, y: a.world.player.y }); a.update(0); const at = JSON.stringify(a.world.stats); for (let i = 0; i < 400 && a.screen === 'play'; i++) a.update(0); assert.equal(a.screen, 'results'); assert.equal(JSON.stringify(a.world.stats), at, 'the result does not change after the gate'); a.resultT = 100; }
const best = (n) => Object.fromEntries(files.slice(0, n).map((f) => [f, { rank: 'B', score: 1e9, time: 9000 }])), saveOf = (o) => { disk = { ftr: JSON.stringify(o) }; }, kept = () => readSave(disk.ftr).campaign;

// ---- playing with friends ----------------------------------------------------------------------

const type = (a, word) => { for (const key of word) a.online.key({ key, preventDefault() {} }); };
test('a name can be typed with the keyboard and with the letters on the screen', async () => {
  disk = {}; const a = boot(); a.go('online'); await pick(a, 'NAME'); assert.equal(a.screen, 'typing'); type(a, 'mia'); await pick(a, 'DONE');
  assert.equal(a.screen, 'online'); assert.equal(a.online.name, 'MIA'); assert.equal(readSave(disk.ftr).name, 'MIA', 'and it is still there next time');
  await pick(a, 'NAME'); for (let i = 0; i < 3; i++) await pick(a, 'DELETE'); for (const c of 'BO') await pick(a, c); await pick(a, 'DONE'); assert.equal(a.online.name, 'BO');
});
test('without a name the game asks for one first, and then for the code of the room', async () => {
  disk = {}; const a = boot(), codes = []; a.online.session.enter = async (code) => { codes.push(code); }; a.go('online'); await pick(a, 'JOIN A ROOM'); assert.equal(a.online.typing.kind, 'name'); await pick(a, 'DONE'); assert.equal(a.screen, 'typing', 'an empty name does not count');
  type(a, 'mia'); await pick(a, 'DONE'); assert.equal(a.online.typing.kind, 'code'); type(a, 'abc'); await pick(a, 'DONE'); assert.deepEqual(codes, []); type(a, 'def'); await pick(a, 'DONE'); assert.deepEqual(codes, ['ABCDEF']);
  a.go('online'); await pick(a, 'CREATE A ROOM'); assert.deepEqual(codes, ['ABCDEF', null]);
});
test('no class has two members with the same name: the second one would silently replace the first', () => {
  const dirs = ['src', 'server/src'], all = dirs.flatMap((d) => fs.readdirSync(new URL('../' + d, import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('vendor')).map((f) => `${d}/${f.replaceAll('\\', '/')}`)); assert.ok(all.length > 30);
  for (const f of all) for (const part of read(f).split(/^(?=(?:export )?class )/m).slice(1)) {
    const body = part.slice(0, part.search(/^}/m)), seen = new Map(); for (const [, st, get, name] of body.matchAll(/^  (static )?(?:async )?(?:(get|set) )?([\w$]+)\([^\n]*\{/gm)) { const k = (st ?? '') + name, was = seen.get(k); if (was) assert.ok(get && was !== get && was !== 'fn', `${f}: ${name} is there twice`); seen.set(k, get ?? 'fn'); }
  }
});

// ---- the auto save of the campaign -------------------------------------------------------------

test('the campaign starts right away until there is something to go on with', async () => {
  disk = {}; const a = boot(); await pick(a, 'CAMPAIGN'); assert.equal(a.screen, 'play'); assert.equal(a.levelName, files[0]); a.pause(); await pick(a, 'QUIT TO TITLE'); assert.equal(kept(), null); await pick(a, 'CAMPAIGN'); assert.equal(a.screen, 'play');
});
test('quit after a checkpoint, start the game again, and go on there', async () => {
  disk = {}; let a = boot(); await pick(a, 'CAMPAIGN'); const w = a.world; for (let i = 0; i < 200; i++) a.update(0); const mine = w.voltsPlaced.slice(0, 7); for (const e of mine) { e.dead = true; w.player.volts++; } w.stats.kills = 2; w.stats.score = 700; const c = reach(a, 1);
  const volts = w.player.volts, at = w.time; assert.ok(volts >= 7); assert.equal(kept().volts, volts, 'saved the moment it is reached'); w.player.volts += 30; w.stats.hits = 1; for (let i = 0; i < 100; i++) a.update(0); a.pause(); await pick(a, 'QUIT TO TITLE');
  a = boot(); assert.equal(a.items[a.menu][0], 'CAMPAIGN'); await pick(a, 'CAMPAIGN'); assert.equal(a.screen, 'campaign'); assert.deepEqual(labels(a), ['RESUME', 'START FROM THE BEGINNING', 'BACK']); a.goBack(); assert.equal(a.screen, 'title'); await pick(a, 'CAMPAIGN'); await pick(a, 'RESUME');
  const v = a.world; assert.equal(a.levelName, files[0]); assert.deepEqual([v.player.x, v.player.y], [c.x, c.y]); assert.equal(v.player.volts, volts); assert.deepEqual([v.stats.kills, v.stats.score, v.stats.hits], [2, 700, 1]); assert.ok(v.time >= at + 100, 'the clock goes on');
  const left = v.entities.filter((e) => e.type === 'volt').length; assert.equal(left, v.voltsPlaced.length - kept().gone.length); assert.ok(kept().gone.length >= 7); assert.equal(v.voltTotal, w.voltTotal); assert.ok(v.voltsPlaced.slice(0, 7).every((e) => !v.entities.includes(e)), 'no volt can be collected twice');
  const flag = v.entities.find((e) => e.type === 'checkpoint' && e.x === c.x); if (flag) assert.ok(flag.on); a.update(0); assert.equal(v.stats.deaths, 0);
});
test('a knockout is saved too, so quitting does not undo it', async () => {
  disk = {}; let a = boot(); await pick(a, 'CAMPAIGN'); reach(a, 0); a.world.player.volts = 40; a.world.player.hurt(0, { kill: true }); a.update(0); a.pause(); assert.deepEqual([kept().deaths, kept().volts, kept().gone.length], [1, 0, 0], 'even while Flash is still falling'); a.resume();
  for (let i = 0; i < 400 && !a.world.life; i++) a.update(0); assert.equal(a.world.life, 1); assert.equal(kept().deaths, 1); await a.leave(); a = boot(); await pick(a, 'CAMPAIGN'); await pick(a, 'RESUME'); assert.equal(a.world.stats.deaths, 1); assert.equal(a.world.voltsPlaced.length, a.world.entities.filter((e) => e.type === 'volt').length);
});
test('closing the window counts as leaving', async () => {
  disk = {}; const a = boot(); await pick(a, 'CAMPAIGN'); reach(a, 0); const t = kept().time; for (let i = 0; i < 90; i++) a.update(0); a.leaveOff(); assert.ok(kept().time >= t + 90); assert.match(read('src/main.js'), /addEventListener\('pagehide', \(\) => this\.leaveOff\(\)\)/);
});
test('starting over keeps the saved game until the first checkpoint', async () => {
  saveOf({ best: best(3), campaign: { ...freshMark(files[3]), time: 500 } }); const a = boot(); await pick(a, 'CAMPAIGN'); await pick(a, 'START FROM THE BEGINNING'); assert.equal(a.levelName, files[0]); assert.equal(a.world.checkpoint, null); a.pause(); assert.equal(kept().level, files[3]); a.resume(); reach(a, 0); assert.equal(kept().level, files[0]); assert.equal(Object.keys(a.settings.best).length, 3, 'unlocked levels stay');
});
test('the campaign only goes on, and after its last level it starts again', async () => {
  disk = {}; const a = boot(), last = files.length - 1; await pick(a, 'CAMPAIGN');
  for (let i = 0; i <= last; i++) {
    assert.equal(a.levelName, files[i]); if (i) assert.deepEqual(kept(), freshMark(files[i]), 'the start of a later level is saved'); reach(a, 0); assert.equal(kept().level, files[i]); win(a);
    if (i < last) { assert.deepEqual(labels(a), ['NEXT LEVEL', 'QUIT TO TITLE']); assert.deepEqual(kept(), freshMark(files[i + 1])); await pick(a, 'NEXT LEVEL'); }
  }
  assert.equal(kept(), null, 'the campaign is complete: nothing to resume'); assert.deepEqual(labels(a), ['PLAY AGAIN', 'QUIT TO TITLE']); await pick(a, 'PLAY AGAIN'); assert.equal(a.levelName, files[0]); assert.equal(a.mode, 'campaign'); assert.equal(a.world.checkpoint, null);
  a.pause(); await pick(a, 'QUIT TO TITLE'); await pick(a, 'CAMPAIGN'); assert.equal(a.screen, 'play', 'and nothing asks about a saved game');
});
test('the last level removes the save as soon as it is won, not only when its results are shown', async () => {
  saveOf({ best: best(files.length), campaign: freshMark(files.at(-1)) }); const a = boot(); await pick(a, 'CAMPAIGN'); await pick(a, 'RESUME'); assert.equal(a.levelName, files.at(-1)); a.world.finish({ x: 0, y: 0 }); a.update(0); assert.equal(kept(), null); a.pause(); a.leaveOff(); assert.equal(kept(), null);
});
test('other ways to play leave the saved game alone and keep their buttons', async () => {
  const was = { ...freshMark(files[1]), time: 77 }; saveOf({ best: best(3), campaign: was }); const a = boot(); await a.playLevel(1, 'attack'); reach(a, 0); a.pause(); a.resume(); win(a); assert.deepEqual(kept(), was); assert.deepEqual(labels(a), ['TRY AGAIN', 'CHOOSE LEVEL', 'QUIT TO TITLE']);
  a.start(json('data/levels/' + files[1]), { name: files[1], from: 'editor' }); reach(a, 0); win(a); assert.deepEqual(kept(), was); assert.deepEqual(labels(a), ['PLAY AGAIN', 'BACK TO THE TOOL']);
});
test('a reset also forgets the saved game', () => { saveOf({ best: best(3), campaign: freshMark(files[2]) }); const a = boot(); assert.equal(a.saved.i, 2); a.eraseSave(); assert.equal(kept(), null); assert.equal(a.saved, null); });

test('a saved game that makes no sense is no saved game', () => {
  for (const bad of [undefined, null, 7, 'x', [], {}, { level: 3 }, { level: '' }]) assert.equal(readMark(bad), null);
  const m = readMark({ level: 'a.json', at: { x: 'far' }, time: -4, volts: NaN, gone: [1, -1, 'x', 2.5, 3], extra: 1 }); assert.deepEqual(m, { ...freshMark('a.json'), gone: [1, 3] });
  saveOf({ campaign: freshMark(files[4]) }); assert.equal(boot().saved, null, 'a level that is still locked'); saveOf({ best: best(3), campaign: freshMark('gone.json') }); assert.equal(boot().saved, null, 'a level that is no longer there'); saveOf({ campaign: freshMark(files[0]) }); assert.equal(boot().saved, null, 'the very beginning');
});
test('a level may change after a game was saved in it', () => {
  const level = json('data/levels/' + files[0]), all = checkpointsOf(level), to = (at) => fitMark({ ...freshMark(files[0]), at }, level).at; assert.ok(all.length > 2); assert.deepEqual(to({ ...all[2] }), all[2]); assert.deepEqual(to({ x: all[2].x + 50, y: 0 }), all[2], 'the last one before that place'); assert.equal(to({ x: -9e9, y: 0 }), null);
  const w = new World(level, { physics, animations, resume: { ...freshMark(files[0]), at: all[1], volts: 9, gone: [0, 1, 2], of: 3 } }); assert.equal(w.entities.filter((e) => e.type === 'volt').length, w.voltTotal, 'another number of volts: none of them is taken away'); assert.equal(w.player.volts, 9);
});
test('dev tools stay remembered in a saved game', async () => {
  disk = {}; let a = boot(); await pick(a, 'CAMPAIGN'); a.dev({ type: 'god', on: true }); reach(a, 0); assert.equal(kept().tools, true); await a.leave(); a = boot(); await pick(a, 'CAMPAIGN'); await pick(a, 'RESUME'); win(a); assert.equal(a.newBest, false); assert.deepEqual(a.settings.best, {});
});
test('a resumed game can be recorded and played back', () => {
  const level = json('data/levels/' + files[2]), resume = { ...freshMark(files[2]), at: checkpointsOf(level)[1], time: 900, volts: 12 }, run = () => { const w = new World(level, { physics, animations, seed: 4, resume }); for (let i = 0; i < 600; i++) w.step(i % 90 < 10 ? BTN.RIGHT | BTN.JUMP : BTN.RIGHT); return w.hash(); }; assert.equal(run(), run());
});
