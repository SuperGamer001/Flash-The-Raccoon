// One player's visit to a room: signing in, joining, staying connected, leaving. It holds
// what the backend said last and tells the game when that changes. Everything it needs from
// outside is handed in, so it also runs in the tests.

import { PROTOCOL, Problem, readRoom } from './protocol.js';
import { Rivals } from './rivals.js';
import { connect } from './transport.js';

const BEAT = 30e3; // ms between two signs of life. The backend frees a seat after 150 seconds without one

export class Session {
  /**
   * server     address of the backend
   * keep       { get(), set(text) } remembers the pass between visits
   * loadAbly   resolves to the Ably library
   * on         room(now, before), gone(words) after losing the seat, line(state) of the connection, ball(id, message) from another player
   */
  constructor({ server, keep, loadAbly, on, fetch: f = (...a) => fetch(...a), clock = Date.now }) {
    Object.assign(this, { server, keep, loadAbly, on, fetch: f, clock }); this.room = null; this.me = null; this.line = 'off'; this.here = new Set(); this.rivals = new Rivals();
    this.ahead = 0; this.trip = Infinity; this.visit = 0; // how far the backend's clock is ahead of ours, and how good that guess is
    try { const g = JSON.parse(keep.get() ?? 'null'); if (typeof g?.id === 'string' && typeof g?.pass === 'string') this.guest = g; } catch { /* a new one, then */ }
  }
  /** The time on the backend's clock, which everybody in the room shares. */
  now() { return this.clock() + this.ahead; }
  /** The same in frames since the start of the round, with everything after the point. */
  get frames() { const r = this.room?.round; return r ? ((this.now() - r.startAt) * 60) / 1000 : 0; }
  get host() { return !!this.room && this.room.host === this.me; }
  get self() { return this.room?.players.find((p) => p.id === this.me) ?? null; }

  async post(path, body = {}, { pass = this.guest?.pass, last = false } = {}) {
    const t = this.clock(); let r, o;
    try { r = await this.fetch(this.server + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(pass ? { authorization: 'Bearer ' + pass } : {}) }, body: JSON.stringify(body), ...(last ? { keepalive: true } : { signal: AbortSignal.timeout(10e3) }) }); o = await r.json(); }
    catch { throw new Problem('offline', 0); }
    if (!r.ok || o.error) throw new Problem(o?.error ?? 'broken', r.status);
    const trip = this.clock() - t; if (Number.isFinite(o.now) && trip <= this.trip) { this.trip = trip; this.ahead = Math.round(o.now + trip / 2 - this.clock()); } // the quickest answer says most about the clock
    return o;
  }
  async signIn(again = false) {
    if (this.guest && !again) return; const g = await this.post('/v1/guest', {}, { pass: null }); this.guest = { id: g.id, pass: g.pass }; this.keep.set(JSON.stringify(this.guest));
  }
  /** Open a room (code is null) or join one. */
  async enter(code, { name, color, level }) {
    this.drop(); const visit = this.visit, path = code ? `/v1/rooms/${code}/join` : '/v1/rooms', body = { protocol: PROTOCOL, name, color, level };
    await this.signIn(); let o; try { o = await this.post(path, body); } catch (e) { if (e.code !== 'bad-pass') throw e; await this.signIn(true); o = await this.post(path, body); }
    if (visit !== this.visit) return; this.me = this.guest.id; this.profile = { name, color }; if (!this.hear(o.room)) throw new Problem('old-game');
    this.beat = setInterval(() => this.pulse(), BEAT); this.beat.unref?.(); await this.dial(visit);
  }
  async dial(visit) {
    this.setLine('connecting'); const [Ably, first] = await Promise.all([this.loadAbly(), this.token()]); if (visit !== this.visit) return; let ready = first.token;
    this.wire = connect({
      Ably, room: this.room.id, me: this.me, realtime: first.realtime ?? {},
      getToken: async () => { if (ready) { const t = ready; ready = null; return t; } return (await this.token()).token; },
      on: {
        room: (r) => this.hear(r), here: (ids) => { this.here = ids; }, gap: () => this.pulse(),
        move: (id, m) => { if (id === this.me || !this.room?.players.some((p) => p.id === id)) return; if (m?.b) this.on.ball?.(id, m); else this.rivals.add(id, m, this.frames); },
        state: (s, gone) => { if (visit !== this.visit) return; if (s === 'failed' || gone) this.pulse(); this.setLine(s === 'connected' ? 'on' : s === 'connecting' && this.line !== 'on' ? this.line : 'lost'); },
      },
    });
  }
  async token() { const o = await this.post(`/v1/rooms/${this.room.code}/token`); this.hear(o.room); return o; }
  setLine(s) { if (this.line === s) return; this.line = s; this.on.line?.(s); }

  /** Something new about the room, from the backend or through Ably. Whatever is older than what we know is ignored. */
  hear(v) {
    const r = readRoom(v), old = this.room; if (!r) return false; if (old && (r.id !== old.id || r.rev < old.rev)) return true;
    if (!r.players.some((p) => p.id === this.me)) { if (old) this.pulse(); return true; } // we lost our seat: find out why
    if (old && r.rev === old.rev) return true;
    this.room = r; const me = this.self; if (this.profile && me) this.profile = { name: me.name, color: me.color };
    if (r.round && r.round.n !== this.rivals.round) this.rivals.reset(r.round.n); this.rivals.keep(new Set(r.players.map((p) => p.id)));
    this.on.room(r, old); return true;
  }
  /** Are we still in? A seat that was given away while the computer slept is asked for again. */
  async pulse() {
    if (!this.room || this.pulsing) return; this.pulsing = true; const visit = this.visit, at = `/v1/rooms/${this.room.code}/`;
    try { this.hear((await this.post(at + 'beat')).room); }
    catch (e) {
      if (visit !== this.visit) return;
      if (e.code === 'not-member') { try { const o = await this.post(at + 'join', { protocol: PROTOCOL, ...this.profile }); if (visit === this.visit) { this.hear(o.room); if (this.line === 'lost') { this.wire?.close(); await this.dial(visit); } } return; } catch (e2) { e = e2; } }
      if (visit === this.visit && ['removed', 'no-room', 'not-member', 'full', 'bad-pass'].includes(e.code)) { this.drop(); this.on.gone(e.message); }
    } finally { this.pulsing = false; }
  }

  async ask(what, body) { const visit = this.visit, o = await this.post(`/v1/rooms/${this.room.code}/${what}`, body); if (visit === this.visit) this.hear(o.room); }
  dress(name, color) { this.profile = { name, color }; return this.ask('dress', { name, color }); }
  setLevel(level) { return this.ask('level', { level }); }
  setGame(game) { return this.ask('game', { game }); }
  setTeam(team) { return this.ask('team', { team }); }
  /** Something happened in an arena. What it is about is in modes/rules.js. */
  act(round, a) { return this.ask('act', { round, a }); }
  start() { return this.ask('start'); }
  finish(round, frames) { return this.ask('finish', { round, frames }); }
  end() { return this.ask('end'); }
  kick(who) { return this.ask('kick', { who }); }
  send(data) { this.wire?.send(data); }

  /** Say goodbye. `last` when the window is closing: the request then outlives the page. */
  leave(last = false) { if (this.room) this.post(`/v1/rooms/${this.room.code}/leave`, {}, { last }).catch(() => {}); this.drop(); }
  drop() { this.visit++; clearInterval(this.beat); this.wire?.close(); this.wire = null; this.room = null; this.me = null; this.pulsing = false; this.here = new Set(); this.rivals.reset(0); this.setLine('off'); }
}
