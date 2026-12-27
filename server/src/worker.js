// The backend on Cloudflare. Each room is a Durable Object, so there is exactly one of it
// and two people can never take the last seat at the same time. Everything that is not
// /v1/ is the web version of the game, which lies next to this as plain files.

import { DurableObject } from 'cloudflare:workers';
import { createApp } from './app.js';
import { Room, EMPTY } from './room.js';

export class RoomBox extends DurableObject {
  async run(method, args) {
    this.room ??= new Room((await this.ctx.storage.get('room')) ?? null); const r = this.room.run(method, args);
    if (this.room.s && !['no-room', 'taken'].includes(r.error)) { await this.ctx.storage.put('room', this.room.s); if (r.changed || (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + EMPTY + 60e3); }
    return r;
  }
  /** Look after the room now and then, and throw it away once nobody has been here for a while. */
  async alarm() {
    const room = new Room((await this.ctx.storage.get('room')) ?? null); if (!room.s) return;
    room.sweep(Date.now()); if (room.over(Date.now())) { this.room = null; await this.ctx.storage.deleteAll(); return; }
    this.room = room; await this.ctx.storage.put('room', room.s); await this.ctx.storage.setAlarm(Date.now() + EMPTY + 60e3);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url); if (!url.pathname.startsWith('/v1/')) return env.ASSETS.fetch(request);
    const handle = createApp({
      env, later: (p) => ctx.waitUntil(p),
      rooms: { run: (code, method, args) => env.ROOMS.get(env.ROOMS.idFromName(code)).run(method, args) },
      json: async (path) => { const r = await env.ASSETS.fetch(new URL('/' + path, url.origin)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); },
      limit: async (kind, who) => { const box = kind === 'guest' ? env.FEW : env.MANY; return !box || (await box.limit({ key: who })).success; },
    });
    return handle(request, request.headers.get('cf-connecting-ip') ?? '');
  },
};
