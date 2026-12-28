// Playing with friends, without the internet: the real Ably library, the real backend, and a
// stand-in for Ably's servers. Nothing in here needs an account.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serveOnline } from '../server/local.mjs';
import { Session } from '../src/net/session.js';
import { connect } from '../src/net/transport.js';
import { channelsOf, sendEvery, hashLevel, cleanName, cleanCode, freeColor, readRoom, isColor, COLORS, MAX_PLAYERS, PROTOCOL } from '../src/net/protocol.js';
import { take, read, pack, unpack, same } from '../src/net/snapshot.js';
import { Rivals } from '../src/net/rivals.js';
import { FarLink } from '../src/net/far-link.js';
import { Ball } from '../src/modes/ball.js';
import { World } from '../src/game/world.js';
import { withoutCorruption } from '../src/game/level.js';
import { Rng } from '../src/core/math.js';
import { Bot } from '../tools/bot.mjs';
import { BTN } from '../src/core/input.js';

const Ably = (() => { // the browser file, loaded the way a script tag does it
  const warn = console.warn, log = console.log; console.warn = console.log = () => {}; // it says that it is meant for browsers
  try { const m = { exports: {} }; new Function('module', 'exports', fs.readFileSync(new URL('../src/net/vendor/ably.min.js', import.meta.url), 'utf8'))(m, m.exports); return m.exports; } finally { console.warn = warn; console.log = log; }
})();
const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const until = async (what, fn, ms = 4000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) assert.fail('waited too long for: ' + what); await new Promise((r) => setTimeout(r, 10)); } };

function player(server, over = {}) {
  const box = { text: null }, log = []; const s = new Session({ server, keep: { get: () => box.text, set: (t) => { box.text = t; } }, loadAbly: async () => Ably, on: { room: (r) => log.push(r.phase + r.players.length), gone: (w) => { s.goneFor = w; }, line: (l) => s.lines.push(l) }, ...over });
  s.lines = []; s.log = log; s.box = box; return s;
}
/** Run something with a server that is always taken down again. */
async function online(fn, o = {}) {
  const logs = [], srv = await serveOnline({ port: 0, few: 500, many: 5000, log: (t) => logs.push(String(t)), ...o }), all = []; const join = async (code, name, color, more) => { const s = player(srv.url, more); all.push(s); await s.enter(code, { name, color, level: 0 }); return s; };
  try { await fn({ srv, join, all, logs }); } finally { for (const s of all) s.drop(); await srv.close(); }
}

test('names, codes and colors are cleaned up', () => {
  assert.equal(cleanName('  Zoë   K. '), 'ZOE K.'); assert.equal(cleanName('<script>alert(1)'), 'SCRIPTALER'); assert.equal(cleanName({}), ''); assert.equal(cleanName('ABCDEFGHI JKL'), 'ABCDEFGHI'); assert.equal(cleanCode(' ab-c2 39x '), 'ABC239');
  assert.equal(freeColor(3, [1, 2]), 3); assert.ok(isColor(freeColor(-1, []))); assert.ok(COLORS.length >= MAX_PLAYERS);
  const all = []; for (let i = 0; i < MAX_PLAYERS; i++) all.push(freeColor(6, all)); assert.equal(new Set(all).size, MAX_PLAYERS); assert.ok(!['SKY', 'BLUE', 'AQUA'].includes(COLORS[all[1]].name), 'the second of two who both want SKY has to look different: ' + COLORS[all[1]].name);
});

test('a full room stays below the limits of Ably\'s free plan', () => {
  for (let n = 1; n <= MAX_PLAYERS; n++) { const each = 60 / sendEvery(n); assert.ok(each * n <= 45, `${n} players publish ${each * n} messages a second on one channel`); assert.ok(each >= 5, `${n} players: only ${each} a second`); assert.ok(each * (n - 1) <= 45); }
});

test('Flash fits into a snapshot and comes back the same', () => {
  const w = new World(json('data/levels/level1.json'), { physics: json('data/physics.json'), animations: json('data/animations.json') }), list = [];
  for (let i = 0; i < 300; i++) { w.step(BTN.RIGHT | (i % 60 < 12 ? BTN.JUMP : 0)); if (i % 3 === 0) list.push(take(w.player, w.frame)); }
  for (const a of list) assert.ok(read(a), JSON.stringify(a)); const q = read(list.at(-1)), p = w.player; assert.ok(Math.abs(q.x - p.x) < 40); assert.equal(q.left, false);
  const m = pack(1, list.slice(0, 4)); assert.ok(JSON.stringify(m).length < 400, 'one message stays small'); assert.equal(unpack(m).samples.length, 4); assert.ok(same(list[0], [999, ...list[0].slice(1)])); assert.ok(!same(null, list[0]));
});

test('nonsense from another player is thrown away', () => {
  const good = [10, 100, 200, 0, 0, 0, 29, 'run', 1, 2]; assert.ok(read(good)); const bad = (i, v) => { const a = [...good]; a[i] = v; return a; };
  for (const a of [null, {}, [], 'x', good.slice(1), bad(0, -1), bad(1, NaN), bad(1, 1e9), bad(1, '5'), bad(3, 99999), bad(6, 1000), bad(7, 'constructor'), bad(7, '__proto__'), bad(8, 1.5), bad(9, 1e6)]) assert.equal(read(a), null, JSON.stringify(a));
  assert.equal(unpack({ n: 1, s: [good, good] }), null, 'time has to move on'); assert.equal(unpack({ n: 1, s: [] }), null); assert.equal(unpack({ n: 1, s: new Array(500).fill(good) }), null); assert.equal(unpack({ n: 'x', s: [good] }), null);
  const r = new Rivals(); r.reset(2); assert.equal(r.add('a', { n: 1, s: [good] }), false, 'from another round'); assert.equal(r.add('a', { n: 2, s: [good] }), true); assert.equal(r.add('a', { n: 2, s: [bad(0, 9)] }), false, 'from the past');
  assert.equal(readRoom({ code: 'ABC234' }), null); assert.equal(readRoom(null), null);
});

test('rivals are shown where they are now, and move smoothly', () => {
  const r = new Rivals(); r.reset(1); const speed = 14; let worst = 0, seen = 0, prev = null;
  for (let f = 0; f < 900; f++) {
    const late = (Math.floor(f / 12) * 7) % 5; // every message has a different way behind it
    if (f % 12 === late) { const from = f - late, s = []; for (let k = from - 9; k <= from; k += 3) if (k >= 0) s.push([k, k * speed, 500, speed * 10, 0, 0, 29, 'run', 0, 2]); if (s.length) r.add('a', pack(1, s, from), f); }
    if (r.map.size) r.step(); const q = r.get('a'); if (q && f > 120) { if (prev !== null) { worst = Math.max(worst, Math.abs(q.x - prev - speed)); seen++; } prev = q.x; assert.ok(Math.abs(q.x - f * speed) < 1.6 * speed, `${Math.round(q.x - f * speed)} px off at ${f}`); }
  }
  assert.ok(seen > 700); assert.ok(worst < speed * 0.45, `the worst step was ${worst.toFixed(1)} px off`);
  const w = new Rivals(); w.reset(1); w.add('b', pack(1, [[0, 0, 0, 0, 0, 0, 29, 'run', 0, 2], [3, 9000, 0, 0, 0, 0, 29, 'run', 0, 2]])); for (let i = 0; i < 40; i++) { w.step(); const q = w.get('b'); assert.ok(q.x === 0 || q.x === 9000, 'a warp is not a flight across the level'); assert.ok(Math.abs(q.x - q.px) <= 90); }
  const gone = new Rivals(); gone.reset(1); gone.add('c', pack(1, [[3, 0, 0, 200, 0, 0, 29, 'run', 0, 2]])); for (let i = 0; i < 200; i++) gone.step(); const at = gone.get('c').x; gone.step(); assert.ok(at < 700 && Math.abs(gone.get('c').x - at) < 0.1, 'who falls silent comes to rest');
  const silly = new Rivals(); silly.reset(1); for (const t of [1e300, -1e300, NaN, 'x', null]) { silly.add('d', { n: 1, s: [[9 + silly.map.size, 50, 0, 0, 0, 0, 29, 'run', 0, 2]], t }, 100); silly.step(); assert.equal(silly.get('d').x, 50, String(t)); }
});

/** The bot runs through a level, its moves go over a line, and somebody else watches. How far off is what they see, in px? */
function watched(file, { every, way, wobble, says = true }) {
  const w = new World(withoutCorruption(json('data/levels/' + file)), { physics: json('data/physics.json'), animations: json('data/animations.json'), seed: 1, realTime: true }), bot = new Bot(1), rng = new Rng(7), r = new Rivals(), post = [], off = []; let mine = [], sent = 0, due = 0; r.reset(1);
  while (w.frame < 2400 && !w.finished) {
    w.step(bot.think(w)); const f = w.frame, p = w.player; if (f % 3 === 0) { mine.push(take(p, f)); if (f - sent >= every) { due = Math.max(due, f + way + rng.next() * wobble); post.push([due, pack(1, mine.splice(0), says ? f : undefined)]); sent = f; } }
    while (post.length && post[0][0] <= f) r.add('a', post.shift()[1], f - 1); if (r.map.size) r.step(w.col); const q = r.get('a'); if (q && f > 200) off.push(Math.hypot(q.x - p.x, q.y - p.y));
  }
  off.sort((a, b) => a - b); return { usual: off[off.length >> 1], bad: off[Math.floor(off.length * 0.9)] };
}
test('a race is fair to look at: friends are seen where they really are', () => {
  for (const file of ['level1.json', 'level4.json']) {
    const near = watched(file, { every: sendEvery(2), way: 3, wobble: 1 }), full = watched(file, { every: sendEvery(8), way: 6, wobble: 3 }), before = watched(file, { every: sendEvery(2), way: 3, wobble: 1, says: false });
    assert.ok(near.usual < 20 && near.bad < 60, `${file}, two players: ${JSON.stringify(near)}`); assert.ok(full.usual < 40 && full.bad < 130, `${file}, a full room far away: ${JSON.stringify(full)}`); assert.ok(before.usual < 45, `${file}, with somebody on version 0.2.0: ${JSON.stringify(before)}`);
  }
});

test('two players meet, play a round and see each other', () => online(async ({ srv, join }) => {
  const a = await join(null, 'Ana', 0), b = await join(a.room.code, 'Ben', 0);
  await until('the first player to hear about the second', () => a.room.players.length === 2); assert.deepEqual(a.room.players.map((p) => p.name), ['ANA', 'BEN']); assert.notEqual(a.room.players[0].color, a.room.players[1].color, 'the same wish, two colors');
  await until('both lines and presence', () => a.line === 'on' && b.line === 'on' && a.here.size === 2 && b.here.size === 2); assert.ok(a.host); assert.ok(!b.host);
  await assert.rejects(b.start(), { code: 'not-host' }); await assert.rejects(b.setLevel(2), { code: 'not-host' }); await a.setLevel(1); await until('the level', () => b.room.level.file === 'level2.json');
  assert.equal(b.room.level.hash, hashLevel(json('data/levels/level2.json'), json('data/physics.json')));
  await a.start(); await until('the start', () => b.room.phase === 'running'); assert.equal(a.room.round.seed, b.room.round.seed); assert.ok(Math.abs(a.now() - b.now()) < 50); assert.ok(b.room.round.startAt > b.now());
  a.send(pack(1, [[5, 300, 400, 0, 0, 0, 29, 'run', 0, 2]])); await until('a move', () => b.rivals.map.size === 1); b.rivals.step(); assert.equal(b.rivals.get(a.me).x, 300); assert.equal(a.rivals.map.size, 0, 'nobody hears themselves');
  await assert.rejects(b.finish(1, 100), { code: 'bad-time' }); await assert.rejects(b.finish(2, 9000), { code: 'wrong-phase' });
  await a.end(); await until('the lobby', () => b.room.phase === 'lobby'); b.leave(); await until('the empty seat', () => a.room.players.length === 1);
}));

test('eight fit in a room, the ninth has to wait', () => online(async ({ join }) => {
  const a = await join(null, 'Flash', 4), rest = await Promise.all(Array.from({ length: 7 }, () => join(a.room.code, 'Flash', 4))); await until('everybody', () => [a, ...rest].every((s) => s.room.players.length === 8 && s.line === 'on'));
  assert.equal(new Set(a.room.players.map((p) => p.color)).size, 8); assert.equal(new Set(a.room.players.map((p) => p.name)).size, 8, a.room.players.map((p) => p.name).join());
  await assert.rejects(join(a.room.code, 'Nine', 1), { code: 'full' }); await assert.rejects(join('ZZZZZZ', 'Lost', 1), { code: 'no-room' });
  await a.start(); await until('the start', () => rest.every((s) => s.room.phase === 'running')); for (const [i, s] of [a, ...rest].entries()) s.send(pack(1, [[3, i * 100, 0, 0, 0, 0, 29, 'idle', 0, 2]])); await until('all the moves', () => [a, ...rest].every((s) => s.rivals.map.size === 7));
  a.leave(); await until('a new host', () => rest[0].room.players.length === 7); assert.equal(rest.filter((s) => s.host).length, 1);
}));

test('a token opens one room and nothing else', () => online(async ({ srv, join }) => {
  const a = await join(null, 'Ana', 0), b = await join(null, 'Ben', 0), t = (await a.token()).token, [, body] = t.split('.'), claims = JSON.parse(Buffer.from(body, 'base64url'));
  assert.equal(claims['x-ably-clientId'], a.me); assert.ok(claims.exp - claims.iat <= 600); assert.deepEqual(Object.keys(JSON.parse(claims['x-ably-capability'])).sort(), Object.values(channelsOf(a.room.id)).sort()); assert.ok(!t.includes(srv.standIn.secret));
  const spy = Ably.createClient({ clientId: a.me, endpoint: 'localhost', port: srv.port, tls: false, logLevel: 0, authCallback: (_, ok) => ok(null, t) });
  try {
    await assert.rejects(spy.channels.get(channelsOf(b.room.id).moves).attach(), { code: 40160 }); await assert.rejects(spy.channels.get(channelsOf(a.room.id).server).publish('room', { fake: true }), { code: 40160 }, 'players cannot speak for the backend');
    await assert.rejects(spy.channels.get(channelsOf(a.room.id).moves).publish({ name: 'm', clientId: b.me, data: {} }), 'nor for each other');
  } finally { spy.close(); }
}));

test('the backend turns away whoever it does not know', () => online(async ({ srv, join, logs }) => {
  const a = await join(null, 'Ana', 0), code = a.room.code, post = async (path, body, h = {}) => { const r = await fetch(srv.url + path, { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body ?? {}) }); return [r.status, await r.json(), r.headers]; }, bearer = (p) => ({ authorization: 'Bearer ' + p });
  for (const p of ['', 'x', 'a.b', a.guest.pass.slice(0, -2) + 'AA', `${Buffer.from(JSON.stringify({ id: a.me, iat: 1e9 })).toString('base64url')}.${a.guest.pass.split('.')[1]}`]) assert.equal((await post(`/v1/rooms/${code}/token`, {}, bearer(p)))[0], 401, p);
  const [, g] = await post('/v1/guest'); assert.deepEqual((await post(`/v1/rooms/${code}/token`, {}, bearer(g.pass))).slice(0, 2), [403, { error: 'not-member' }], 'a pass alone does not open a room'); assert.equal((await post(`/v1/rooms/${code}/start`, {}, bearer(g.pass)))[0], 403);
  assert.equal((await post(`/v1/rooms/${code}/join`, { protocol: 99 }, bearer(g.pass)))[1].error, 'old-game'); assert.equal((await post(`/v1/rooms/${code}/join`, { protocol: PROTOCOL, name: 'me', id: a.me, host: true }, bearer(g.pass)))[1].room.players[1].id, g.id, 'who you are comes from the pass, not from the message');
  assert.equal((await post('/v1/rooms', '{', bearer(g.pass)))[0], 400); assert.equal((await post('/v1/rooms', 'x'.repeat(5000), bearer(g.pass)))[0], 413); assert.equal((await post('/v1/rooms', { protocol: PROTOCOL, level: 99 }, bearer(g.pass)))[1].error, 'bad-level'); assert.equal((await post('/v1/rooms', { protocol: PROTOCOL, level: '../../package' }, bearer(g.pass)))[1].error, 'bad-level');
  const evil = await post('/v1/guest', {}, { origin: 'https://evil.example' }); assert.equal(evil[0], 403); assert.equal(evil[2].get('access-control-allow-origin'), null); const app = await post('/v1/guest', {}, { origin: 'ftr://app' }); assert.equal(app[2].get('access-control-allow-origin'), 'ftr://app');
  for (const f of ['/server/.dev.vars', '/server/src/auth.js', '/package.json', '/.git/config', '/src/../package.json', '/src/%2e%2e/package.json', '/src/..%2fpackage.json']) assert.equal((await fetch(srv.url + f)).status, 404, f); assert.deepEqual(logs, []);
}));

test('tokens are renewed, and a broken line comes back', () => online(async ({ srv, join }) => {
  const a = await join(null, 'Ana', 0), b = await join(a.room.code, 'Ben', 1); await until('both', () => a.here.size === 2 && b.here.size === 2);
  let asked = 0; const t = b.token.bind(b); b.token = () => { asked++; return t(); }; await until('a new token without a break', () => asked >= 2, 6000); assert.equal(b.line, 'on');
  const n = b.lines.length; srv.standIn.cut(); await until('the break', () => b.lines.slice(n).includes('lost')); await until('the way back', () => a.line === 'on' && b.line === 'on' && a.here.size === 2 && b.here.size === 2, 9000);
  await a.start(); await until('the start', () => b.room.phase === 'running'); b.send(pack(1, [[3, 77, 0, 0, 0, 0, 29, 'idle', 0, 2]])); await until('a move after the break', () => a.rivals.map.size === 1);
}, { renew: 599e3 }));

test('nothing is missed while a player is still connecting', () => online(async ({ join }) => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms)), a = await join(null, 'Ana', 0), code = a.room.code; await until('the first one', () => a.line === 'on');
  const slow = join(code, 'Ben', 1, { loadAbly: async () => { await pause(500); return Ably; } }); await pause(150); const c = await join(code, 'Cleo', 2); await a.start(); const b = await slow;
  assert.equal(b.room.players.length, 2, 'the news came before the line was ready'); await until('the news after all', () => b.room.players.length === 3 && b.room.phase === 'running', 2000); assert.equal(c.room.phase, 'running');
}));

test('the host can remove somebody, and they stay out', () => online(async ({ join }) => {
  const a = await join(null, 'Ana', 0), b = await join(a.room.code, 'Ben', 1), code = a.room.code; await until('both', () => a.here.size === 2 && b.line === 'on');
  await assert.rejects(b.kick(a.me), { code: 'not-host' }); await a.kick(b.me); await until('the goodbye', () => b.goneFor); assert.match(b.goneFor, /REMOVED/); assert.equal(b.room, null); assert.equal(a.room.players.length, 1); await assert.rejects(b.enter(code, { name: 'Ben', color: 1 }), { code: 'removed' });
}));

test('the game remembers who you are, and a pass from an old key is replaced', () => online(async ({ srv, all }) => {
  const a = player(srv.url); all.push(a); await a.enter(null, { name: 'Ana', color: 2, level: 0 }); const id = a.me, code = a.room.code, again = player(srv.url, { keep: { get: () => a.box.text, set: () => {} } }); all.push(again);
  await again.enter(code, { name: 'Ana', color: 2 }); assert.equal(again.me, id); assert.equal(again.room.players.length, 1, 'the same person, not a second one');
  const old = player(srv.url, { keep: { get: () => JSON.stringify({ id: 'pold', pass: 'abc.def' }), set: () => {} } }); all.push(old); await old.enter(null, { name: 'Old', color: 2, level: 0 }); assert.notEqual(old.me, 'pold');
}));

test('friends play a game in an arena, and the backend keeps the score', async () => {
  let skip = 0; const clock = () => Date.now() + skip; // nobody wants to wait for the countdown
  await online(async ({ join }) => {
    const a = await join(null, 'Ana', 0, { clock }), code = a.room.code; await a.setGame('tag'); await assert.rejects(a.start(), { code: 'alone' }); const b = await join(code, 'Ben', 1, { clock }), c = await join(code, 'Cleo', 2, { clock }), all = [a, b, c]; assert.equal(b.room.game, 'tag'); assert.equal(b.room.place.file, 'rooftops.json');
    await assert.rejects(b.setGame('race'), { code: 'not-host' }); await assert.rejects(a.setGame('chess'), { code: 'bad-game' }); await a.setGame('flag'); await b.setTeam(0); await until('the team', () => a.room.players[1].team === 0); await a.start(); await until('the start', () => all.every((s) => s.room.phase === 'running')); assert.equal(a.room.round.state.teams[b.me], 0);
    const [blue, red] = [b, all.find((s) => a.room.round.state.teams[s.me] === 1)], links = new Map(all.map((s) => [s, new FarLink(s, null, () => {})])), n = a.room.round.n; await assert.rejects(b.act(n, { do: 'take' }), { code: 'wrong-phase' }, 'not during the countdown'); skip = 20e3; assert.ok(b.frames > 0);
    links.get(blue).act(blue.me, { do: 'take' }); assert.equal(links.get(blue).state.flags[1].by, blue.me, 'it shows at once'); await until('the flag', () => all.every((s) => s.room.round.state.flags[1].by === blue.me)); await assert.rejects(red.act(n, { do: 'score' }), { code: 'not-now' }); skip = 30e3;
    links.get(red).act(red.me, { do: 'hit', who: blue.me, x: 900, y: 1200 }); await until('the hit', () => all.every((s) => links.get(s).state.flags[1].at === 'down')); links.get(blue).act(blue.me, { do: 'score' }); assert.deepEqual(links.get(blue).state, blue.room.round.state, 'whatever cannot be is not even shown');
    await assert.rejects(red.act(n + 1, { do: 'take' }), { code: 'wrong-phase' }); await assert.rejects(red.act(n, { do: '__proto__' }), { code: 'bad-request' }); await assert.rejects(red.finish(n, 9999), { code: 'wrong-phase' }); skip = 300e3; await a.pulse(); await until('the end', () => all.every((s) => s.room.phase === 'done')); assert.equal(c.room.round.state.over, 240e3);
  }, { clock });
});

test('a ball that a friend hit arrives as it left, and only from their own side', async () => {
  await online(async ({ join }) => {
    const heard = [], a = await join(null, 'Ana', 0), b = await join(a.room.code, 'Ben', 1); b.on.ball = (id, m) => heard.push([id, m]); await a.setGame('volley'); await until('both', () => a.here.size === 2 && b.here.size === 2); await a.start(); await until('the start', () => b.room.phase === 'running'); const net = { x: 480, y: 1400 }, ball = new Ball(net, 0, 960), side = a.room.round.state.teams[a.me], x = side ? 700 : 260;
    ball.serve(1, side, Math.floor(a.frames)); Object.assign(ball, { x, px: x, y: 1330 }); const link = new FarLink(a, null, () => {}), other = new FarLink(b, null, () => {}), h = ball.after({ x, px: x }, side, a.me, 'lob', Math.floor(a.frames)); link.hit(h); await until('the ball', () => heard.length); const [[id, m]] = heard; assert.equal(id, a.me);
    const got = other.read(id, m, net); assert.ok(got && Math.abs(got.x - x) < 1 && got.by === a.me && got.k === 1); assert.equal(other.read(b.me, m, net), null, 'nobody hits it on the other side of the net'); assert.equal(other.read(id, { ...m, n: 7 }, net), null, 'from another round'); assert.equal(other.read('stranger', m, net), null); assert.equal(other.read(id, { ...m, b: 'x' }, net), null);
  });
});
