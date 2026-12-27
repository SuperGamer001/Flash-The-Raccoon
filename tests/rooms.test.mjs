// The rules of a room, and what must never end up in the version for browsers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Room, GONE, EMPTY } from '../server/src/room.js';
import { Ably } from '../server/src/ably.js';
import { readKey } from '../server/src/auth.js';
import { createApp, RoomsHere } from '../server/src/app.js';
import { buildWeb } from '../tools/build-web.mjs';
import { serverFor, isAbly } from '../src/net/online.js';
import { COUNTDOWN, readRoom } from '../src/net/protocol.js';

const LEVEL = { i: 0, file: 'level1.json', name: 'ONE', hash: 'abc', floor: 600 }, T = 1e12;
function open(n = 3) { const r = new Room(); r.run('create', { me: 'p0', now: T, code: 'ABCDEF', id: 'room', level: LEVEL, name: 'P 0', color: 0 }); for (let i = 1; i < n; i++) r.run('join', { me: 'p' + i, now: T, name: 'P ' + i, color: i }); return r; }

test('only the host starts, picks levels and removes people', () => {
  const r = open(); for (const [what, a] of [['start', { seed: 1 }], ['level', { level: LEVEL }], ['end', {}], ['kick', { who: 'p0' }]]) assert.equal(r.run(what, { me: 'p1', now: T, ...a }).error, 'not-host', what);
  assert.equal(r.run('start', { me: 'stranger', now: T, seed: 1 }).error, 'not-member'); assert.equal(r.run('constructor', { me: 'p0', now: T }).error, 'bad-request'); assert.ok(readRoom(r.run('start', { me: 'p0', now: T, seed: 1 }).view));
});

test('a time only counts when it can be true', () => {
  const r = open(2), at = (s) => T + COUNTDOWN + s * 1000, end = (me, s, frames, round = 1) => r.run('finish', { me, now: at(s), round, frames }); r.run('start', { me: 'p0', now: T, seed: 1 });
  assert.equal(end('p0', 5, 300).error, 'bad-time', 'nobody is that fast'); assert.equal(end('p0', 5, 5000).error, 'bad-time', 'a long time long before it is over'); assert.equal(end('p0', 60, 100).error, 'bad-time'); assert.equal(end('p0', 60, 3600, 7).error, 'wrong-phase'); assert.equal(end('p0', 60, 1.5).error, 'bad-request');
  const v = end('p0', 60, 700).view; assert.ok(v.round.results[0].frames >= 3600 - 180, 'close to the clock of the server'); assert.equal(v.phase, 'running'); assert.equal(end('p0', 90, 5400).view.round.results.length, 1, 'only the first arrival counts');
  assert.equal(end('p1', 70, 4200).view.phase, 'done');
});

test('people who vanish free their seat, and the next one becomes the host', () => {
  const r = open(3); r.run('start', { me: 'p0', now: T, seed: 1 }); const later = T + GONE + 1000; r.run('beat', { me: 'p1', now: later - 5000 }); const o = r.run('beat', { me: 'p1', now: later });
  assert.equal(o.view.players[0].id, 'p1'); assert.equal(o.view.players.length, 1); assert.equal(r.run('end', { me: 'p1', now: later }).view.phase, 'lobby'); assert.equal(r.run('beat', { me: 'p0', now: later }).error, 'not-member'); assert.ok(r.run('join', { me: 'p0', now: later, name: 'P 0', color: 0 }).view, 'and may come back');
});

test('an empty room is forgotten, and its code is free again', async () => {
  const rooms = new RoomsHere(Room), make = (me, now) => rooms.run('ABCDEF', 'create', { me, now, code: 'ABCDEF', id: me, level: LEVEL, name: 'A', color: 0 }); await make('p0', T); assert.equal((await make('p1', T)).error, 'taken');
  await rooms.run('ABCDEF', 'leave', { me: 'p0', now: T }); assert.equal((await rooms.run('ABCDEF', 'join', { me: 'p2', now: T + EMPTY + 1, name: 'B', color: 1 })).error, 'no-room'); assert.ok((await make('p1', T + EMPTY + 2)).view);
});

test('fetch is called the way Cloudflare wants it', async () => {
  const real = globalThis.fetch, seen = []; globalThis.fetch = function (url) { if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation'); seen.push(url); return Promise.resolve(new Response('{}')); };
  try { await new Ably(readKey('app.key:secret')).publish('flash:x:server', 'room', {}); } finally { globalThis.fetch = real; } assert.match(seen[0], /^https:\/\/[\w.]+\.ably\.net\/channels\/flash%3Ax%3Aserver\/messages/);
});

test('the version for browsers has the game in it and nothing of the server', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'flash-web-'));
  try {
    const r = buildWeb(path.join(out, 'web')), names = r.files.map((f) => path.relative(r.out, f).replaceAll('\\', '/')); for (const n of ['index.html', '_headers', 'src/main.js', 'data/online.json', 'src/net/vendor/ably.min.js']) assert.ok(names.includes(n), n);
    assert.deepEqual(names.filter((n) => !/^(index\.html|_headers|(src|data|assets)\/.*)$/.test(n)), []); for (const f of r.files) if (/\.(js|json|html|txt|md)$/.test(f)) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /ABLY_API_KEY|\.dev\.vars/, f);
    const page = fs.readFileSync(path.join(r.out, 'index.html'), 'utf8'); assert.ok(page.includes(`content="${r.version}"`)); assert.ok(!page.includes('localhost'));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('the game finds its server', () => {
  const app = { protocol: 'ftr:', origin: 'ftr://app', hostname: 'app' }, site = (o) => { const u = new URL(o); return { protocol: u.protocol, origin: u.origin, hostname: u.hostname }; };
  assert.equal(serverFor({ server: '' }, app, false), ''); assert.equal(serverFor({ server: '' }, app, true), 'http://localhost:8787'); assert.equal(serverFor({ server: 'https://a.workers.dev/' }, app, true), 'https://a.workers.dev');
  assert.equal(serverFor({ server: ' a.workers.dev ' }, app, false), 'https://a.workers.dev', 'https:// may be left out'); for (const wrong of ['realtime.ably.io', 'https://main.realtime.ably.net/', 'ws-up.ably-realtime.com']) { assert.ok(isAbly(wrong), wrong); assert.equal(serverFor({ server: wrong }, app, false), '', wrong); } for (const fine of ['', 'https://a.workers.dev', 'https://probably.io', 'https://ably.io.example.org']) assert.ok(!isAbly(fine), fine);
  assert.equal(serverFor({ server: '' }, site('https://a.workers.dev'), false), 'https://a.workers.dev'); assert.equal(serverFor({ server: 'https://a.workers.dev' }, site('http://localhost:8787'), false), 'http://localhost:8787');
  const pages = site('https://someone.github.io/Flash-The-Raccoon/'); assert.equal(serverFor({ server: 'https://a.workers.dev' }, pages, false), 'https://a.workers.dev'); assert.equal(serverFor({ server: '' }, pages, false), '', 'GitHub Pages has files and no server');
});

test('the website on GitHub Pages may use the server, and so may the desktop game', async () => {
  const config = JSON.parse(fs.readFileSync(new URL('../server/wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')), handle = createApp({ env: { ABLY_API_KEY: 'app.key:secret', ...config.vars } }), ask = async (method, origin) => { const r = await handle(new Request('https://a.workers.dev/v1/guest', { method, headers: { origin } })); return [r.status, r.headers.get('access-control-allow-origin')]; };
  const sites = config.vars.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean); for (const o of sites) assert.equal(new URL(o).origin, o, 'only scheme and host, or it never matches');
  for (const o of [...sites, 'ftr://app']) { assert.deepEqual(await ask('OPTIONS', o), [204, o]); assert.deepEqual(await ask('POST', o), [200, o]); }
  for (const o of ['https://evil.github.io', 'http://supergamer001.github.io', 'https://supergamer001.github.io.evil.example']) assert.deepEqual(await ask('POST', o), [403, null], o);
});
