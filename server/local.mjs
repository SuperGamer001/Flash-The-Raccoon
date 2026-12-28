#!/usr/bin/env node
// The whole online side on your own computer: the backend, the web version of the game, and
// a stand-in for Ably as long as there is no key in server/.dev.vars.
//
//   npm run online            then open http://localhost:8787, or start the desktop app with npm run dev
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp, RoomsHere, limiter } from './src/app.js';
import { Room } from './src/room.js';
import { Ably } from './src/ably.js';
import { readKey, randomId } from './src/auth.js';
import { StandIn } from './local/stand-in.mjs';
import { webPage } from '../tools/build-web.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.txt': 'text/plain', '.ico': 'image/png' };
const secret = () => { if (process.env.ABLY_API_KEY) return process.env.ABLY_API_KEY; try { return /^ABLY_API_KEY\s*=\s*"?([^"\s]+)/m.exec(fs.readFileSync(path.join(HERE, '.dev.vars'), 'utf8'))?.[1]; } catch { return undefined; } };

/** Start it. key: an Ably key, or null for the stand-in. Resolves to { port, url, standIn, close }. */
export async function serveOnline({ port = 8787, key = null, renew, root = ROOT, few = 30, many = 240, log, clock } = {}) {
  const real = readKey(key), pretend = real ? null : `local.${randomId(4).replace(/[^\w]/g, 'x')}:${randomId(24)}`, standIn = pretend && new StandIn(pretend, { renew });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost'), end = (status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
    try {
      const chunks = []; let size = 0; for await (const c of req) { size += c.length; if (size > 65536) return end(413, '{}'); chunks.push(c); } const body = Buffer.concat(chunks).toString();
      const fake = standIn?.rest(url.pathname, req.headers.authorization, body); if (fake) return end(fake[0], JSON.stringify(fake[1]));
      if (url.pathname.startsWith('/v1/')) { const r = await handle(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, ...(body && req.method === 'POST' ? { body } : {}) }), req.socket.remoteAddress); res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text()); }
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html', full = path.resolve(root, rel); // only what the game itself needs, never the rest of the folder
      if (rel !== 'index.html' && !['src', 'data', 'assets'].some((f) => full.startsWith(path.join(root, f) + path.sep))) return end(404, 'not found', 'text/plain');
      if (rel === 'index.html') return end(200, webPage(await fs.promises.readFile(full, 'utf8'), JSON.parse(await fs.promises.readFile(path.join(ROOT, 'package.json'), 'utf8')).version), TYPES['.html']);
      end(200, await fs.promises.readFile(full), TYPES[path.extname(full)] ?? 'application/octet-stream');
    } catch (e) { if (!res.headersSent) end(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400, 'not found', 'text/plain'); else res.end(); }
  });
  if (standIn) server.on('upgrade', (req, socket) => standIn.upgrade(req, socket));
  await new Promise((ok, no) => { server.on('error', no); server.listen(port, 'localhost', ok); }); const at = server.address().port, limits = { guest: limiter(few), call: limiter(many) };
  const handle = createApp({
    env: { ABLY_API_KEY: key || pretend, ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS }, rooms: new RoomsHere(Room), json: async (p) => JSON.parse(await fs.promises.readFile(path.join(root, p), 'utf8')), limit: async (kind, who) => limits[kind](who), log, clock,
    ...(standIn ? { ably: new Ably(readKey(pretend), { base: `http://localhost:${at}` }), realtime: { endpoint: 'localhost', port: at, tls: false, disableConnectivityCheck: true, wsConnectivityCheckUrl: `ws://localhost:${at}` } } : {}),
  });
  return { port: at, url: `http://localhost:${at}`, standIn, close: () => new Promise((ok) => { standIn?.cut(); server.closeAllConnections(); server.close(ok); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const key = secret(); if (key && !readKey(key)) { console.error('The ABLY_API_KEY in server/.dev.vars does not look like an Ably key. It has a dot and a colon in it: app.key:secret'); process.exit(1); }
  try { const s = await serveOnline({ port: +(process.env.PORT ?? 8787), key }); console.log(`Online play is running on this computer.\n\n  Browser   ${s.url}\n  Desktop   npm run dev, then PLAY WITH FRIENDS\n  Ably      ${s.standIn ? 'a stand-in on this computer. For the real one, put your key in server/.dev.vars' : 'the real one, with your key'}\n\nCtrl+C stops it.`); }
  catch (e) { console.error(e.code === 'EADDRINUSE' ? 'Port 8787 is taken. Is this already running in another window?' : e); process.exit(1); }
}
