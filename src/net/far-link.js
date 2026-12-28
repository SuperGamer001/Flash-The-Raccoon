// An arena with friends in it. The rules are on the backend; what somebody does here shows
// at once and is put right when the backend sees it differently. See modes/arena.js.

import { act, tick } from '../modes/rules.js';
import { packHit, readHit } from '../modes/ball.js';

export class FarLink {
  /** w: the World of this player. cue(name, w, x, y) plays a sound. */
  constructor(session, w, cue) { this.session = session; this.cue = cue; this.locals = [{ id: session.me, w }]; this.n = session.room.round.n; this.guess = null; this.last = session.room.round.state; }
  get far() { return true; }
  get frame() { return Math.floor(this.session.frames); }
  get round() { const r = this.session.room?.round; return r?.n === this.n ? r : null; }
  get state() { const r = this.round; if (!r) return this.last; const s = this.guess ?? r.state; this.last = s; return tick(r.game, s, (this.session.frames * 1000) / 60); }
  pose(id) { return this.session.rivals.get(id); }
  act(id, a) {
    const r = this.round; if (!r) return; const g = structuredClone(this.state); if (act(r.game, g, id, a, (this.session.frames * 1000) / 60)) return; this.guess = g;
    this.session.act(this.n, a).catch(() => {}).finally(() => { if (this.guess === g) this.guess = null; });
  }
  hit(h) { this.session.send({ n: this.n, b: packHit(h) }); }
  /** A message about the ball. Whoever sends it can only have hit it on their own side. */
  read(id, m, net) { const side = this.state.teams?.[id]; if (m.n !== this.n || side === undefined) return null; const h = readHit(m.b, id, side, net); return h && Math.abs(h.f - this.frame) < 240 ? h : null; }
}
