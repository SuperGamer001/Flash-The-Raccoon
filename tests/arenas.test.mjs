// Race, tag, hide and seek, capture the flag and volleyball: their rules, their arenas, and the
// computer players. Nothing in here needs a window or a network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { begin, act, tick, join, leave, standings, split, readState, timeAsIt, hiders, TAG, HIDE, FLAG, VOLLEY } from '../src/modes/rules.js';
import { GAMES, ORDER, TEAMS, BALL, FOES } from '../src/modes/games.js';
import { raceCourse, isBoss, progress, validateArena } from '../src/modes/course.js';
import { Nav, Walker } from '../src/modes/nav.js';
import { Ball, packHit, readHit } from '../src/modes/ball.js';
import { Versus } from '../src/modes/versus.js';
import { verdict, deeds } from '../src/modes/words.js';
import { World } from '../src/game/world.js';
import { roleOf } from '../src/game/entities.js';
import { validateLevel } from '../src/game/validate.js';
import { readSave } from '../src/game/save.js';
import { COLORS, MAX_PLAYERS, readRoom, COUNTDOWN } from '../src/net/protocol.js';
import { Room } from '../server/src/room.js';
import { Rng } from '../src/core/math.js';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const physics = json('data/physics.json'), animations = json('data/animations.json'), themes = json('data/themes.json'), music = json('data/music.json'), campaign = json('data/campaign.json').levels;
const arena = (game) => json('data/arenas/' + GAMES[game].arena), ARENAS = ORDER.filter((g) => GAMES[g].arena), people = (n) => Array.from({ length: n }, (_, i) => 'abcdefgh'[i]);
const match = (game, o = {}) => new Versus({ game, level: game === 'race' ? json('data/levels/' + campaign[0]) : arena(game), physics, animations, ...o });

// ---- rules ----------------------------------------------------------------------------------

test('teams are fair, and wishes count as far as they can', () => {
  for (let n = 2; n <= 8; n++) for (const wish of [{}, Object.fromEntries(people(n).map((p) => [p, 0])), { a: 1, b: 1 }]) { const t = split(people(n), wish), left = Object.values(t).filter((k) => k === 0).length; assert.equal(Object.keys(t).length, n); assert.ok(Math.abs(left - (n - left)) <= 1, `${n} players: ${left} of them blue`); }
  const t = split(people(4), { a: 1, b: 1, c: 1 }); assert.deepEqual([t.a, t.b, t.c, t.d], [1, 1, 0, 0], 'whoever came first gets their wish');
});

test('tag: it is passed on, not back at once, and the least time wins', () => {
  const s = begin('tag', people(3), { seed: 0 }); assert.deepEqual(s.it, ['a']); assert.equal(act('tag', s, 'b', { do: 'tag', who: 'c' }, 1000), 'not-now', 'only who is it can tag'); assert.equal(act('tag', s, 'a', { do: 'tag', who: 'b' }, 5000), null); assert.deepEqual(s.it, ['b']);
  assert.equal(act('tag', s, 'b', { do: 'tag', who: 'c' }, 5000 + TAG.hold - 1), 'not-now', 'a moment to catch their breath'); assert.equal(act('tag', s, 'b', { do: 'tag', who: 'a' }, 5000 + TAG.safe - 1), 'not-now', 'not straight back'); assert.equal(act('tag', s, 'b', { do: 'tag', who: 'c' }, 9000), null);
  assert.equal(timeAsIt(s, 'a', 9e4), 5000); assert.equal(timeAsIt(s, 'b', 9e4), 4000); tick('tag', s, TAG.long + 5); assert.equal(s.over, TAG.long); assert.deepEqual(standings('tag', s, 1e9).map((q) => [q.id, q.place]), [['b', 1], ['a', 2], ['c', 3]]); assert.equal(timeAsIt(s, 'c', 1e9), TAG.long - 9000);
  assert.equal(act('tag', s, 'c', { do: 'tag', who: 'a' }, TAG.long + 10), 'wrong-phase'); assert.equal(begin('tag', people(6), { seed: 4 }).it.length, 2, 'two of many are it');
});

test('tag: somebody is always it, and latecomers get no gift', () => {
  const s = begin('tag', people(4), { seed: 0 }); leave('tag', s, 'a', 10000); assert.deepEqual(s.it, ['b']); assert.equal(s.over, null); join('tag', s, 'z', 20000); assert.ok(timeAsIt(s, 'z', 20000) >= 3000, 'as much as the others on average'); for (const id of ['z', 'c']) leave('tag', s, id, 21000); assert.equal(s.over, null); leave('tag', s, 'd', 22000); assert.equal(s.over, 22000, 'nobody plays alone');
});

test('hide and seek: whoever is found seeks too, and everybody gets a turn', () => {
  const firsts = [1, 2, 3, 4].map((turn) => begin('hide', people(4), { turn }).seek[0]); assert.equal(new Set(firsts).size, 4); assert.deepEqual(begin('hide', people(4), { turn: 1, first: 'c' }).seek, ['c']);
  const s = begin('hide', people(3), { turn: 1 }), find = (a, b, t) => act('hide', s, a, { do: 'find', who: b }, t); assert.equal(find('a', 'b', HIDE.count - 1), 'not-now', 'the seeker has to count first'); assert.equal(find('b', 'c', HIDE.count + 1), 'not-now'); assert.equal(find('a', 'b', HIDE.count + 4000), null); assert.deepEqual(hiders(s), ['c']); assert.equal(find('b', 'c', HIDE.count + 9000), null);
  assert.equal(s.over, HIDE.count + 9000); assert.deepEqual(standings('hide', s, 1e9).map((q) => q.id), ['a', 'c', 'b'], 'the seeker wins when all are found');
  const o = begin('hide', people(3), { turn: 1 }); act('hide', o, 'a', { do: 'find', who: 'b' }, HIDE.count + 4000); tick('hide', o, 1e7); assert.equal(o.over, HIDE.count + HIDE.long); assert.deepEqual(standings('hide', o, 1e9).map((q) => q.id), ['c', 'b', 'a'], 'whoever was never found wins');
  const l = begin('hide', people(3), { turn: 1 }); leave('hide', l, 'a', 5000); assert.deepEqual(l.seek, ['b'], 'somebody has to seek'); join('hide', l, 'z', HIDE.count + 5000); assert.ok(l.seek.includes('z'), 'who comes late cannot know where the others hide, but could tell');
});

test('capture the flag: theirs counts while ours is at home', () => {
  const s = begin('flag', people(4), { wish: { a: 0, b: 1, c: 0, d: 1 } }), go = (id, a, t) => act('flag', s, id, a, t); assert.equal(go('a', { do: 'score' }, 100), 'not-now'); assert.equal(go('a', { do: 'take' }, 1000), null); assert.equal(s.flags[1].by, 'a'); assert.equal(go('c', { do: 'take' }, 1100), 'not-now', 'somebody has it');
  assert.equal(go('a', { do: 'score' }, 1500), 'bad-time', 'nobody is across that fast'); go('b', { do: 'take' }, 2000); assert.equal(go('a', { do: 'score' }, 9000), 'not-now', 'ours is gone'); assert.equal(go('c', { do: 'hit', who: 'b', x: 500, y: 900 }, 2100), 'not-now', 'a head start'); assert.equal(go('c', { do: 'hit', who: 'b', x: 500, y: 900 }, 9500), null);
  assert.deepEqual([s.flags[0].at, s.flags[0].x, s.flags[0].y], ['down', 500, 900]); assert.equal(go('c', { do: 'back' }, 9600), 'not-now'); assert.equal(go('c', { do: 'hit', who: 'b', x: 500, y: 900 }, 9700), 'not-now', 'not twice in a row'); assert.equal(go('c', { do: 'back' }, 9500 + FLAG.free), null); assert.equal(go('a', { do: 'score' }, 13000), null); assert.deepEqual(s.score, [1, 0]); assert.equal(s.caps.a, 1);
  assert.equal(go('d', { do: 'hit', who: 'b', x: 1, y: 1 }, 14000), 'not-now', 'not their own people'); assert.equal(go('d', { do: 'hit', who: 'a', x: 1e9, y: NaN }, 14000), 'not-now');
  for (const t of [20000, 30000]) { go('a', { do: 'take' }, t); go('a', { do: 'score' }, t + 5000); } assert.deepEqual(s.score, [FLAG.goal, 0]); assert.equal(s.over, 35000); assert.deepEqual(standings('flag', s, 1e9).map((q) => q.place), [1, 1, 3, 3]);
  const o = begin('flag', people(4)); act('flag', o, 'a', { do: 'take' }, 1000); leave('flag', o, 'a', 3000); assert.equal(o.flags[1].at, 'home', 'nobody takes a flag out of the room'); const [k] = [o.teams.c]; leave('flag', o, 'c', 4000); assert.equal(o.over, k === o.teams.a ? 4000 : null, 'a team without players has lost its game');
  const d = begin('flag', people(2)); act('flag', d, 'a', { do: 'take' }, 1000); act('flag', d, 'b', { do: 'hit', who: 'a', x: 5, y: 5 }, 8000); tick('flag', d, 8000 + FLAG.lie); assert.equal(d.flags[1].at, 'home', 'a lost flag goes home by itself');
});

test('volleyball: one point a rally, whoever says so', () => {
  const s = begin('volley', people(4), { seed: 1 }); assert.equal(s.serve, 1); assert.equal(act('volley', s, 'a', { do: 'point', rally: 1, side: 0, by: 'a' }, 3000), null); assert.equal(act('volley', s, 'b', { do: 'point', rally: 1, side: 0, by: 'a' }, 3050), 'not-now', 'the other computers say the same a moment later'); assert.equal(act('volley', s, 'b', { do: 'point', rally: 2, side: 7 }, 9000), 'not-now');
  assert.deepEqual(s.score, [1, 0]); assert.equal(s.serve, 0); assert.equal(s.points.a, 1); act('volley', s, 'b', { do: 'point', rally: 2, side: 1, by: 'a' }, 9000); assert.equal(s.points.a, 1, 'nobody scores for the others'); for (let i = 0; i < VOLLEY.goal; i++) act('volley', s, 'a', { do: 'point', rally: s.rally, side: 0 }, 10000 + i * 5000); assert.equal(s.score[0], VOLLEY.goal); assert.ok(s.over);
});

test('a round survives the network, and nonsense does not', () => {
  for (const game of ARENAS) {
    const s = begin(game, people(4), { seed: 3 }); tick(game, s, 1000); assert.deepEqual(readState(game, JSON.parse(JSON.stringify(s))), s, game); assert.equal(readState(game, null), null); assert.equal(readState(game, { ...s, ids: 'abcd' }), null); assert.equal(readState(game, { ...s, over: 'yes' }), null); assert.equal(readState(game, { ...s, ends: 1.5 }), null);
    for (const k of Object.keys(s)) if (k !== 'over') { const { [k]: gone, ...rest } = s; assert.equal(readState(game, rest), null, `${game} without ${k}`); } for (const a of [null, 7, {}, { do: 'constructor' }, { do: '__proto__' }]) assert.ok(act(game, structuredClone(s), s.ids[0], a, 30000), `${game}: ${JSON.stringify(a)}`); assert.equal(act(game, s, 'stranger', { do: 'tag', who: 'a' }, 5000), 'bad-request');
  }
  assert.equal(readState('race', {}), null);
});

// ---- places -----------------------------------------------------------------------------------

test('a race has no boss, and its gate stands where the boss waited', () => {
  for (const file of campaign) {
    const level = json('data/levels/' + file), before = JSON.stringify(level), boss = level.entities.find((e) => isBoss(e.type)), c = raceCourse(level), goal = c.entities.filter((e) => roleOf(e.type) === 'goal'); assert.ok(boss, file);
    assert.equal(JSON.stringify(level), before, 'the campaign keeps its boss'); assert.ok(!c.entities.some((e) => isBoss(e.type)), file); assert.equal(goal.length, 1); assert.deepEqual([goal[0].x, goal[0].y], [boss.x, boss.y]); assert.ok(goal[0].x > c.zones.at(-1).x, 'the backend measures the shortest time up to the last zone');
    assert.equal(c.zones.at(-1).name, 'THE FINISH'); assert.ok(c.zones.every((z) => z.corruption === 0)); assert.deepEqual(validateLevel(c, themes, music).map((p) => p.text), validateLevel(level, themes, music).map((p) => p.text), file); assert.equal(progress(c, c.start.x), 0); assert.equal(progress(c, 1e9), 1);
    const w = new World(c, { physics, animations, start: { x: goal[0].x - 260, y: goal[0].y - 40 }, realTime: true }); for (let i = 0; i < 400 && !w.finished; i++) w.step(BTN.RIGHT); assert.ok(w.finished, `${file}: the gate cannot be reached`);
  }
});

test('every arena is complete, and the computer finds a way from everywhere to everywhere', () => {
  for (const game of ARENAS) {
    const level = arena(game); assert.deepEqual(validateArena(game, level, themes, music), [], game); const w = new World(level, { physics, animations }), nav = new Nav(w); for (const a of nav.spots) for (const b of nav.calm) assert.ok(nav.cost(a, b) < Infinity, `${game}: no way from ${a.x | 0}, ${a.y | 0} to ${b.x | 0}, ${b.y | 0}`);
    const rng = new Rng(5), legs = new Walker(nav, rng); w.player.reset(level.spots.spawns[0][0], level.spots.spawns[0][1] - 29); for (let i = 0; i < 60; i++) { const to = rng.pick(nav.calm); let f = 0; for (; f < 1500; f++) { w.step(legs.go(w, to)); const p = w.player; if (p.grounded && Math.abs(p.x - to.x) < 24 && Math.abs(p.y + 29 - to.y) < 12) break; } assert.ok(f < 1500, `${game}: did not get to ${to.x | 0}, ${to.y | 0}`); }
    for (const [x, y] of [...level.spots.spawns, ...(level.spots.flags ?? []), ...(level.spots.hideouts ?? []).map((h) => [h.x, h.y])]) { const h = w.col.groundBelow(x, y - 40, 100); assert.ok(h && Math.abs(h.y - y) < 14, `${game}: nothing to stand on at ${x}, ${y}`); }
  }
});

// ---- the ball ---------------------------------------------------------------------------------

test('the ball flies the same way everywhere, however late a hit is heard of', () => {
  const net = { x: 480, y: 1400 }, rng = new Rng(4), a = new Ball(net, 0, 960), b = new Ball(net, 0, 960); for (const q of [a, b]) q.serve(1, 0, 100); a.to(100); b.to(100);
  for (let i = 0; i < 200; i++) {
    const side = a.x < net.x ? 0 : 1, at = a.f + rng.int(4, 40); a.to(at); if (a.down) { a.serve(a.rally + 1, side, a.f + 50); b.serve(b.rally + 1, side, a.start); a.to(a.start); b.to(b.start); continue; } const s = a.x < net.x ? 0 : 1; if (a.touches(s) >= BALL.touches || net.y - a.y > 320) continue;
    const p = { x: a.x + rng.range(-20, 20), px: a.x, grounded: rng.chance(0.5) }, h = a.after(p, s, 'x', rng.pick(['bump', 'lob', 'smash']), a.f), far = readHit(JSON.parse(JSON.stringify(packHit(h))), 'x', s, net); assert.ok(far, JSON.stringify(packHit(h))); assert.ok(a.take(h)); const late = h.f + rng.int(0, 30); b.to(late); assert.ok(b.take(far)); b.to(late); a.to(late); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 12, `${Math.hypot(a.x - b.x, a.y - b.y).toFixed(1)} px apart`); assert.equal(a.down?.side, b.down?.side);
  }
});

test('of two hits at once everybody keeps the same one, and impossible ones are thrown away', () => {
  const net = { x: 480, y: 1400 }, made = () => { const b = new Ball(net, 0, 960); b.serve(1, 0, 0); return b.to(20); }, a = made(), b = made(), p = { x: 260, px: 260, grounded: true }, one = a.after(p, 0, 'one', 'lob', 20), two = { ...a.after({ ...p, x: 280 }, 0, 'two', 'bump', 19) };
  a.take(one); a.take(two); b.take(two); assert.equal(b.take(one), false); assert.equal(a.hit.by, 'two'); assert.deepEqual([a.to(50).x, a.y], [b.to(50).x, b.y]);
  const good = packHit(one); assert.ok(readHit(good, 'one', 0, net)); assert.equal(readHit(good, 'one', 1, net), null, 'not from the other side of the net'); for (const [i, v] of [[1, 0], [2, 4], [2, 0], [3, 1.5], [6, 9e4], [5, 9e6], [0, null]]) { const w = [...good]; w[i] = v; assert.equal(readHit(w, 'one', 0, net), null, `${i} ${v}`); } for (const w of [null, [], 'x', good.slice(1), {}]) assert.equal(readHit(w, 'one', 0, net), null);
});

test('the staff always gets the ball over the net', () => {
  const net = { x: 480, y: 1400 }; for (const side of [0, 1]) for (let d = 24; d < 440; d += 16) for (const h of [30, 60, 110]) for (const n of [0, 10, 30]) { const b = new Ball(net, 0, 960); b.serve(1, side, 0); Object.assign(b.hit, { n }); b.x = b.px = net.x - (side ? -1 : 1) * d; b.y = b.py = net.y - h; b.take(b.after({ x: b.x, px: b.x }, side, 'a', 'lob', b.f)); b.to(b.f + 400); assert.equal(b.down?.side, 1 - side, `from ${d} px, ${h} high, after ${n} touches`); }
});

// ---- the computer -----------------------------------------------------------------------------

test('every game against the computer comes to an end, and always to the same one', () => {
  for (const game of ARENAS) for (const [n, skill] of [[1, 0], [3, 1], [7, 2]]) {
    const play = () => { const v = match(game, { foes: n, squad: (n + 1) >> 1, skill, seed: n + 5, turn: 2 }), b = v.world.bounds; let k = 0; while (!v.done) { v.step((k >> 6) % 3 === 0 ? BTN.RIGHT : (k >> 6) % 3 === 1 ? BTN.LEFT | (k % 50 < 12 ? BTN.JUMP : 0) : k % 40 === 0 ? BTN.ACTION : 0); if (++k > 60 * 330) assert.fail(`${game} never ends`); if (k % 60 === 0) for (const l of v.locals) assert.ok(l.w.player.y < (l.w.level.killY ?? 1e9) + 400 && Number.isFinite(l.w.player.x), `${game}: ${l.id} is gone`); } assert.ok(b); return v; };
    const v = play(), s = v.state; assert.ok(s.over > 0 && s.over <= s.ends); assert.equal(s.ids.length, n + 1); const o = verdict(game, s, 'me', v.arena.nameOf); assert.ok(o.text && o.color); for (const id of s.ids) assert.ok(deeds(game, s, id), id); assert.equal(v.scene().people.length, n + 1); if (skill === 1) assert.deepEqual(play().state, s, `${game} is not the same twice`);
  }
});

test('the computer plays its games well enough to win them', () => {
  const idle = (game, o) => { const v = match(game, { skill: 1, ...o }); while (!v.done) v.step(0); return v.state; };
  assert.equal(standings('tag', idle('tag', { foes: 3, seed: 2 }), 1e9).at(-1).id, 'me', 'who stands still is it for the longest time'); const f = idle('flag', { squad: 1, seed: 2 }); assert.equal(f.score[1 - f.teams.me], FLAG.goal); const b = idle('volley', { squad: 1, seed: 2 }); assert.equal(b.score[1 - b.teams.me], VOLLEY.goal); const h = idle('hide', { foes: 3, seed: 2, seek: false }); assert.ok('me' in h.found, 'standing around in the open is no hiding place');
});

test('there is a computer player for every seat, and all of them look different', () => {
  assert.ok(FOES.length >= MAX_PLAYERS - 1); assert.equal(new Set(FOES.map(([, c]) => COLORS[c].hex)).size, FOES.length); for (const [name, c] of FOES) { assert.ok(/^[A-Z]{2,9}$/.test(name)); assert.notEqual(COLORS[c].hex, '#ffffff'); } const v = match('tag', { foes: 7 }); assert.equal(new Set(v.people.map((p) => p.name)).size, 8);
  const s = match('hide', { foes: 3, seek: true }); assert.deepEqual(s.state.seek, ['me']); assert.ok(!match('hide', { foes: 3, seek: false }).state.seek.includes('me')); const t = match('flag', { squad: 4 }); assert.equal(Object.values(t.state.teams).filter((k) => k === 0).length, 4); assert.equal(t.state.teams.me, 0);
});

test('a race against the computer has a winner who ran all the way', () => {
  const v = match('race', { foes: 1, skill: 2, seed: 3 }), a = v.locals[1]; while (!a.w.finished && v.frame < 60 * 240) v.step(0); assert.ok(a.w.finished, 'the computer did not arrive'); assert.ok(a.w.stats.time > 60 * 90); const [first] = v.places(); assert.equal(first.id, a.id); assert.equal(first.place, 1); assert.equal(v.scene().people[0].id, a.id); assert.equal(v.done, false, 'I am still running');
});

test('the settings of the games are kept, whatever the save looked like before', () => {
  const s = readSave('{"music":3}'); assert.deepEqual([s.foes, s.squad, s.skill, s.seek], [3, 2, 1, 0]); const o = readSave('{"foes":6,"squad":"x","skill":2}'); assert.deepEqual([o.foes, o.squad, o.skill], [6, 2, 2]); assert.equal(TEAMS.length, 2);
});

// ---- a room ------------------------------------------------------------------------------------

const T = 1e12, LEVEL = { i: 0, file: 'level1.json', name: 'ONE', hash: 'abc', floor: 600 }, PLACE = { file: 'rooftops.json', hash: 'def' };
function open(n = 3) { const r = new Room(); r.run('create', { me: 'p0', now: T, code: 'ABCDEF', id: 'room', level: LEVEL, name: 'P 0', color: 0 }); for (let i = 1; i < n; i++) r.run('join', { me: 'p' + i, now: T, name: 'P ' + i, color: i }); return r; }

test('the host picks the game, everybody picks their team, and nobody plays alone', () => {
  const r = open(1), run = (what, me, a = {}) => r.run(what, { me, now: T, ...a }); assert.equal(run('game', 'p0', { game: 'tag', place: PLACE }).view.game, 'tag'); assert.equal(run('start', 'p0', { seed: 1 }).error, 'alone'); run('join', 'p1', { name: 'P 1', color: 1 }); assert.equal(run('game', 'p1', { game: 'race', place: null }).error, 'not-host');
  assert.equal(run('team', 'p1', { team: 0 }).view.players[1].team, 0); assert.equal(run('team', 'p1', { team: 'red' }).view.players[1].team, null); run('team', 'p1', { team: 0 }); run('game', 'p0', { game: 'flag', place: PLACE }); const v = run('start', 'p0', { seed: 1 }).view; assert.equal(v.round.state.teams.p1, 0); assert.equal(v.round.state.teams.p0, 1); assert.ok(readRoom(JSON.parse(JSON.stringify(v)))); assert.equal(run('game', 'p0', { game: 'race', place: null }).error, 'wrong-phase');
  assert.equal(readRoom({ ...v, place: null }), null); assert.equal(readRoom({ ...v, game: 'chess' }), null); assert.equal(readRoom({ ...v, round: { ...v.round, state: null } }), null); assert.equal(open(2).run('start', { me: 'p0', now: T, seed: 1 }).view.round.state, null, 'a race has no arena');
});

test('the backend keeps the score, and people may come and go', () => {
  const r = open(3), at = (s) => T + COUNTDOWN + s * 1000, run = (what, me, s, a = {}) => r.run(what, { me, now: at(s), ...a }); r.run('game', { me: 'p0', now: T, game: 'tag', place: PLACE }); const round = r.run('start', { me: 'p0', now: T, seed: 0 }).view.round; assert.deepEqual(round.state.it, ['p0']); const tag = (me, who, s, n = 1) => run('act', me, s, { round: n, a: { do: 'tag', who } });
  assert.equal(tag('p0', 'p1', -1).error, 'wrong-phase', 'not before the start'); assert.equal(tag('p1', 'p2', 3).error, 'not-now', 'nobody can say that somebody else was it'); assert.equal(tag('p0', 'p1', 3, 9).error, 'wrong-phase', 'another round'); assert.deepEqual(tag('p0', 'p1', 4).view.round.state.it, ['p1']); assert.equal(run('finish', 'p1', 5, { round: 1, frames: 300 }).error, 'wrong-phase');
  assert.ok(run('join', 'p3', 10, { name: 'P 3', color: 3 }).view.round.state.ids.includes('p3')); assert.deepEqual(run('leave', 'p1', 12).view.round.state.it, ['p0'], 'somebody else is it now'); const v = run('beat', 'p2', 130).view; assert.equal(v.phase, 'done', 'time is up, whoever asks'); assert.equal(v.round.state.over, TAG.long); assert.equal(run('start', 'p0', 131, { seed: 1 }).view.round.n, 2);
  run('leave', 'p2', 133); assert.equal(run('leave', 'p3', 140).view.phase, 'done', 'the last one has nobody to play with');
});
