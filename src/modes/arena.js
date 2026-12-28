// A game in an arena, as one computer sees it: who touches whom, what the buttons may do and
// what there is to say about it. Whether it counts is up to the rules (rules.js), which the
// link asks: right here against the computer, or on the backend with friends.
//
//   link.state          the state of the rules right now
//   link.frame          frames since the start on the clock everybody shares
//   link.locals         [{ id, w }] everybody who is played on this computer, each in a World of their own
//   link.pose(id)       where somebody else is, or null
//   link.act(id, a)     somebody from here did something
//   link.hit(h)         somebody from here touched the ball
//   link.cue(name)      a sound, link.say(text, color) a line on the screen, both for me

import { rectsOverlap, clamp } from '../core/math.js';
import { GAMES, TEAMS, BALL } from './games.js';
import { HIDE, FLAG, hiders } from './rules.js';
import { Ball } from './ball.js';

const REACH = 26; // half as wide as a place to hide
const STRIKES = new Set(['air_dash', 'pound', 'roll']);

/** What the games want to know about somebody, whether played here or somewhere else. */
export function bodyOf(o) {
  if (o.anim) return { x: o.x, y: o.y, px: o.px, py: o.py, vx: o.x - o.px, vy: o.y - o.py, hr: o.hr, facing: o.facing, grounded: o.grounded, state: o.anim.state, box: o.box, slashBox: o.slash > 5 ? o.slashBox : null };
  const s = o.left ? -1 : 1; return { x: o.x, y: o.y, px: o.px, py: o.py, vx: o.vx, vy: o.vy, hr: o.hr, facing: s, grounded: o.grounded, state: o.state, box: { x: o.x - 12, y: o.y - o.hr + 3, w: 24, h: o.hr * 2 - 6 }, slashBox: o.state === 'slash' ? { x: o.x + (s > 0 ? -8 : -54), y: o.y - 26, w: 62, h: 60 } : null };
}
const wide = (b, n) => ({ x: b.x - n, y: b.y - n, w: b.w + n * 2, h: b.h + n * 2 });

export class Arena {
  constructor({ game, level, link, me, nameOf }) {
    Object.assign(this, { game, level, link, me, nameOf }); this.spots = level.spots; this.seen = structuredClone(link.state); this.bodies = new Map(); this.trail = new Map(); this.marks = new Map(); this.asked = new Map(); this.rustle = {}; this.news = null; this.flash = 0;
    const xs = level.terrain[0].points.map((p) => p[0]); this.x0 = Math.min(...xs); this.x1 = Math.max(...xs);
    if (game === 'volley') { this.ball = new Ball(this.spots.net, this.x0, this.x1); this.serve(link.state); }
  }
  get s() { return this.link.state; }
  get t() { return (this.link.frame * 1000) / 60; }
  /** Where somebody starts. Teams stand on their own side. */
  static spawn(level, s, id) { const all = level.spots.spawns, i = s.ids.indexOf(id), k = s.teams ? s.teams[id] * 4 + s.ids.filter((q) => s.teams[q] === s.teams[id]).indexOf(id) : i % 2 ? 4 + (i >> 1) : i >> 1, [x, y] = all[((k % 8) + 8) % 8]; return { x, y: y - 32 }; }

  /** Get the world of the player ready: the court is always seen as a whole. */
  dress(w) { if (this.game === 'volley') w.camera.lock = { x0: 0, x1: 960, y: this.spots.net.y - 400 }; w.camera.snap(w.player); }
  /** Can the player on this computer see somebody? Seekers do not see who sits in a bush. */
  sees(id) { const s = this.s; return id === this.me || this.game !== 'hide' || !s.seek.includes(this.me) || s.seek.includes(id) || this.tucked(id) < 0; }

  /** The buttons that work right now. */
  gate(id, mask) { const s = this.s; return s.over !== null || (this.game === 'hide' && this.t < s.from && s.seek.includes(id)) ? 0 : mask; }
  /** Ask the rules, but not sixty times a second. */
  ask(id, a) { const k = `${id} ${a.do} ${a.who ?? ''}`, f = this.link.frame; if (f - (this.asked.get(k) ?? -99) < 18) return; this.asked.set(k, f); this.link.act(id, a); }
  body(id) { return this.bodies.get(id) ?? null; }
  /** The same a few frames ago: nobody reacts at once. */
  past(id, n) { const l = this.trail.get(id); return l ? l[Math.max(0, l.length - 1 - n)] : null; }
  foes(id) { const { teams, ids } = this.s; return ids.filter((q) => q !== id && (!teams || teams[q] !== teams[id])); }

  /** Once a frame, before the worlds move: who can be locked onto. */
  before() {
    for (const { id, w } of this.link.locals) {
      const want = new Set(this.targets(id)); w.others = w.others.filter((o) => { o.dead = !want.has(o.id); return !o.dead; });
      for (const q of want) { const b = q === 'ball' ? this.ball : this.body(q); if (!b) continue; let o = w.others.find((v) => v.id === q); if (!o) w.others.push((o = { id: q, homing: true, dead: false, hw: 13, hh: 24 })); o.x = b.x; o.y = b.y; }
    }
  }
  targets(id) {
    const s = this.s, t = this.t; if (s.over !== null) return [];
    switch (this.game) {
      case 'tag': return s.it.includes(id) && t >= (s.hold[id] ?? 0) ? this.foes(id).filter((q) => !s.it.includes(q) && t >= (s.safe[q] ?? 0)) : [];
      case 'hide': return s.seek.includes(id) && t >= s.from ? hiders(s).filter((q) => this.tucked(q) < 0) : [];
      case 'flag': return this.foes(id).filter((q) => t >= (s.safe[q] ?? 0));
      case 'volley': return this.ball.down || this.link.frame < this.ball.start || (this.ball.x < this.spots.net.x ? 0 : 1) !== s.teams[id] || this.ball.touches(s.teams[id]) >= BALL.touches ? [] : ['ball'];
    }
  }

  /** Once a frame, after everybody has moved. */
  step() {
    const s = this.s; this.look();
    if (this.game === 'volley') this.play();
    if (s.over === null && this.t >= 0) for (const a of this.link.locals) this[this.game](a, a.w.player, s, this.t);
    this.hear(this.s);
  }
  look() {
    for (const id of this.bodies.keys()) if (!this.s.ids.includes(id)) { this.bodies.delete(id); this.trail.delete(id); }
    for (const id of this.s.ids) { const o = this.link.locals.find((a) => a.id === id)?.w.player ?? this.link.pose(id); if (!o) { this.bodies.delete(id); continue; } const b = bodyOf(o); this.bodies.set(id, b); let l = this.trail.get(id); if (!l) this.trail.set(id, (l = [])); l.push(b); if (l.length > 40) l.shift(); }
  }

  /** Does p get b with the staff or with the whole body? soft: any touch is enough. */
  reaches(p, b, soft) {
    if (p.slash > 5 && p.slashBox && rectsOverlap(p.slashBox, b.box)) return true; if (!rectsOverlap(wide(p.box, 4), b.box)) return false;
    return soft || p.homing > 0 || p.dashTime > 0 || p.pound > 11 || (p.ball && (p.grounded ? Math.abs(p.gsp) > 4 : p.vy > 1 && p.y < b.y - 8));
  }
  /** Off somebody he has just hit. */
  off(p) { if (!p.grounded && p.mode === 'free') p.bounce(6); }

  // ---- the games, once a frame for everybody who is played here -----------------------------

  tag({ id }, p, s, t) {
    if (!s.it.includes(id) || t < (s.hold[id] ?? 0) || p.stun > 0) return;
    for (const q of this.foes(id)) { const b = this.body(q); if (!b || s.it.includes(q) || t < (s.safe[q] ?? 0) || !this.reaches(p, b, true)) continue; this.off(p); this.ask(id, { do: 'tag', who: q }); return; }
  }

  /** In which place somebody is hidden, or -1. */
  tucked(id) { const b = this.body(id); return b && b.grounded && b.state === 'crouch' ? this.spots.hideouts.findIndex((h) => Math.abs(h.x - b.x) < REACH && Math.abs(h.y - b.y - b.hr) < 30) : -1; }
  /** Nobody can hold their breath for long: a place with somebody in it moves a little every few seconds. */
  breath(i) { return (this.link.frame + i * 97) % 400 < 16 && hiders(this.s).some((q) => this.tucked(q) === i); }
  hide(a, p, s, t) {
    if (!s.seek.includes(a.id) || t < s.from) return;
    for (const q of hiders(s)) { const b = this.body(q); if (b && this.tucked(q) < 0 && this.reaches(p, b, true)) { this.off(p); this.ask(a.id, { do: 'find', who: q }); return; } }
    if (p.slash !== 13) return; const box = p.slashBox, i = this.spots.hideouts.findIndex((h) => rectsOverlap(box, { x: h.x - REACH, y: h.y - 50, w: REACH * 2, h: 50 })); if (i < 0) return;
    this.rustle[i] = this.link.frame; if (a.id === this.me) this.link.cue('rustle'); const who = hiders(s).filter((q) => this.tucked(q) === i); if (who.length) for (const q of who) this.ask(a.id, { do: 'find', who: q }); else { p.lock = 34; p.gsp = 0; } // looking into an empty one takes a moment
  }

  /** Where the flag of a team is. up: how far above the ground, while somebody carries it. */
  flagAt(k) { const f = this.s.flags[k], b = f.at === 'held' ? this.body(f.by) : null; return b ? { x: b.x - b.facing * 9, y: b.y + b.hr, held: true } : f.at === 'down' ? { x: f.x, y: f.y } : { x: this.spots.flags[k][0], y: this.spots.flags[k][1] }; }
  flag({ id, w }, p, s, t) {
    const mine = s.teams[id], theirs = 1 - mine, near = (o, r) => Math.abs(o.x - p.x) < r && Math.abs(o.y - p.y - p.hr) < 70, has = s.flags[theirs].by === id;
    if (has) { p.gsp = clamp(p.gsp, -9.2, 9.2); if (!p.homing) p.vx = clamp(p.vx, -9.2, 9.2); } // no faster than running with a flag on his back
    if (p.stun > 0) return;
    if (!has && s.flags[theirs].at !== 'held' && near(this.flagAt(theirs), 30)) this.ask(id, { do: 'take' });
    if (s.flags[mine].at === 'down' && t >= s.flags[mine].t + FLAG.free && near(this.flagAt(mine), 34)) this.ask(id, { do: 'back' });
    if (has && s.flags[mine].at === 'home' && near(this.flagAt(mine), 44)) this.ask(id, { do: 'score' });
    for (const q of this.foes(id)) { const b = this.body(q); if (!b || t < (s.safe[q] ?? 0) || !this.reaches(p, b, false)) continue; this.off(p); const h = w.col.groundBelow(b.x, b.y - 10, 900); this.ask(id, { do: 'hit', who: q, x: Math.round(b.x), y: Math.round(h ? h.y : b.y + b.hr) }); return; }
  }

  serve(s) { this.ball.serve(s.rally, s.serve, Math.round((s.at * 60) / 1000) + BALL.wait); }
  /** Move the ball, and say so when it is down. The side it fell on speaks first, because only they know for sure that nobody reached it. */
  play() {
    const s = this.s, b = this.ball, f = this.link.frame; if (b.rally !== s.rally) this.serve(s); b.to(Math.max(b.start, f)); if (!b.down || s.over !== null) return;
    for (const { id } of this.link.locals) { const late = f - b.down.f; if (late >= (s.teams[id] === b.down.side ? (this.link.far ? 7 : 1) : this.link.far ? 45 : 2)) { this.ask(id, { do: 'point', rally: s.rally, side: 1 - b.down.side, by: b.hit.by ?? '' }); return; } }
  }
  volley(a, p, s) {
    const net = this.spots.net.x, side = s.teams[a.id], b = this.ball, edge = net + (side ? 17 : -17); if ((p.x - edge) * (side ? 1 : -1) < 0) { p.x = edge; if (p.vx * (side ? 1 : -1) < 0) p.vx = 0; if (p.gsp * (side ? 1 : -1) < 0) p.gsp = 0; p.homing = 0; p.dashTime = 0; } // nobody gets past the net
    if (b.down || this.link.frame < b.start || this.link.frame < (a.rest ?? 0) || b.touches(side) >= BALL.touches || (b.x - net) * (side ? 1 : -1) < -4 || p.stun > 0) return;
    const gap = (q) => Math.hypot(b.x - clamp(b.x, q.x, q.x + q.w), b.y - clamp(b.y, q.y, q.y + q.h)), staff = p.slash > 5 && p.slash < 21 && p.slashBox && gap(p.slashBox) < BALL.r; if (!staff && gap(p.box) > BALL.r + 2) return;
    const how = staff ? 'lob' : p.homing > 0 || p.dashTime > 0 ? 'smash' : 'bump', h = b.after(p, side, a.id, how, this.link.frame); if (!b.take(h)) return;
    a.rest = this.link.frame + 16; if (how === 'smash') p.bounce(4.5); else if (!p.grounded && p.vy < 0) p.vy *= 0.6; this.link.hit(h); this.touched(h, how);
  }
  /** Somebody touched the ball, here or far away. */
  touched(h, how = Math.abs(h.vx) > 10 ? 'smash' : 'bump') { this.pop = { f: this.link.frame, x: h.x, y: h.y, how }; this.link.cue(how === 'smash' ? 'dash' : 'bumper', this.link.locals[0].w, h.x, h.y); }
  /** A hit that came in from a friend. */
  receive(h) { if (this.ball?.take(h)) { this.touched(h); this.ball.to(Math.max(this.ball.start, this.link.frame)); } }

  // ---- what has changed ----------------------------------------------------------------------

  tell(text, color = '#ffffff', long = 130) { this.news = { text, color, f: this.link.frame, long }; }
  hue(id) { return this.s.teams ? TEAMS[this.s.teams[id]].hex : '#ffc52e'; }
  hear(s) {
    const o = this.seen, me = this.me, cue = (n) => this.link.cue(n), name = (id) => (id === me ? 'YOU' : this.nameOf(id)), knock = (id, n) => { const a = this.link.locals.find((q) => q.id === id); if (!a) return; const by = this.foes(id).map((q) => this.body(q)).filter(Boolean).sort((q, r) => Math.abs(q.x - a.w.player.x) - Math.abs(r.x - a.w.player.x))[0]; a.w.player.knock(by && by.x > a.w.player.x ? -1 : 1, n); };
    if (this.game === 'tag') for (const id of s.it) if (!o.it.includes(id) || s.from[id] !== o.from[id]) { if (s.from[id] > 0) knock(id, 50); if (id === me) { this.tell('YOU ARE IT', '#ff5f57'); cue('clang'); } else { this.tell(`${name(id)} ${o.it.includes(me) && !s.it.includes(me) ? 'IS IT NOW. RUN' : 'IS IT'}`, '#ffc52e'); if (o.it.includes(me)) cue('checkpoint'); } }
    if (this.game === 'hide') { for (const id of Object.keys(s.found)) if (!(id in o.found)) { knock(id, 50); this.tell(id === me ? 'THEY FOUND YOU. HELP THEM SEEK' : `${name(id)} WAS FOUND`, id === me ? '#ff5f57' : '#ffc52e'); cue(id === me ? 'clang' : 'checkpoint'); } const f = Math.floor(HIDE.count / 1000 * 60); if (this.link.frame >= f && !this.called) { this.called = true; if (this.link.frame < f + 60) { this.tell(s.seek.includes(me) ? 'FIND THEM' : 'THE SEEKERS ARE COMING', '#ff5f57'); cue('clang'); } } }
    if (this.game === 'flag') {
      for (const [id, t] of Object.entries(s.struck)) if (t !== o.struck[id] && s.ids.includes(id)) { knock(id, 48); if (id === me) cue('hurt'); }
      s.flags.forEach((f, k) => { const g = o.flags[k], team = TEAMS[k], my = s.teams[me] === k; if (f.at === 'held' && g.by !== f.by) { this.tell(f.by === me ? 'BRING IT HOME' : `${name(f.by)} HAS THE ${team.name} FLAG`, team.hex); cue(my ? 'clang' : 'checkpoint'); } else if (f.at === 'down' && g.at !== 'down') this.tell(`THE ${team.name} FLAG IS ON THE GROUND`, team.hex); else if (f.at === 'home' && g.at !== 'home' && s.score[1 - k] === o.score[1 - k]) this.tell(`THE ${team.name} FLAG IS BACK`, team.hex); });
    }
    if (s.score) for (const k of [0, 1]) if (s.score[k] > o.score[k]) { this.tell(`${this.game === 'flag' ? '' : 'POINT FOR '}${TEAMS[k].name}${this.game === 'flag' ? ' SCORES' : ''}`, TEAMS[k].hex); this.flash = this.link.frame; cue(s.teams[me] === k ? 'rank' : 'hurt'); }
    if (s.over !== null && o.over === null) { this.news = null; cue('rank'); } this.seen = structuredClone(s);
  }
  /** Seconds that are left, or until the seekers may go. */
  get left() { const s = this.s, end = this.game === 'hide' && this.t < s.from ? s.from : s.ends; return Math.max(0, (end - (s.over ?? Math.max(0, this.t))) / 1000); }
}
