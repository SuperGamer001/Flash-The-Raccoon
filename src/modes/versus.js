// A round against the computer. Everybody has a Flash of their own in a World of their own,
// and the rules are the ones the backend uses for a round with friends. No DOM in here.

import { World } from '../game/world.js';
import { Bot } from '../game/bot.js';
import { roleOf } from '../game/entities.js';
import { Rng } from '../core/math.js';
import { COLORS, COUNTDOWN } from '../net/protocol.js';
import { GAMES, FOES, TEAMS } from './games.js';
import { begin, act, tick, standings } from './rules.js';
import { Arena } from './arena.js';
import { Brain } from './brains.js';
import { Nav } from './nav.js';
import { raceCourse, progress } from './course.js';

const READY = Math.round((Math.min(COUNTDOWN, 3000) * 60) / 1000), ME = 'me';
/** A race: the time the computer players aim for, as a share of the par time, and how often they pick up speed with a jump and a dash. HARD does not hold back at all. */
const PACE = [0.88, 0.68, 0], RUSH = [0, 0.4, 1];
const RUNWAY = 460; // px of plain ground that a jump with a dash needs in a race

export class Versus {
  /**
   * game     out of games.js
   * level    the arena, or the level to race through
   * foes     how many computer players there are, skill: 0 to 2. Whoever is on the side of the player always plays like 1
   * squad    players on each side, for games with teams
   * seek     whether I want to seek first, in hide and seek: true, false or null for by turns
   * name, color of the player, cue(name, w, x, y) plays a sound
   */
  constructor({ game, level, physics, animations, foes = 3, squad = 2, skill = 1, seed = 1, turn = 1, seek = null, name = 'YOU', cue = () => {} }) {
    this.game = game; this.level = game === 'race' ? raceCourse(level) : level; this.rng = new Rng(seed); this.cue = cue; this.frame = -READY; this.out = 0; const n = GAMES[game].teams ? squad * 2 - 1 : foes, from = this.rng.int(0, FOES.length - 1);
    this.people = [{ id: ME, name, hex: '#ffffff', me: true }, ...Array.from({ length: n }, (_, i) => { const [who, c] = FOES[(from + i) % FOES.length]; return { id: 'c' + i, name: who, hex: COLORS[c].hex, me: false }; })]; const ids = this.people.map((p) => p.id);
    if (game !== 'race') { const ai = ids.slice(1), first = seek === true ? ME : seek === false || turn % ids.length !== 0 ? ai[turn % ai.length] : ME, wish = Object.fromEntries(ids.map((id, i) => [id, i % 2])); this.state = begin(game, ids, { seed: this.rng.int(0, 1e6), turn, wish, first }); if (this.state.teams) for (const p of this.people) p.hex = TEAMS[this.state.teams[p.id]].hex; }
    const world = (id, i) => new World(this.level, { physics, animations, seed: seed + i, realTime: true, start: this.state ? Arena.spawn(this.level, this.state, id) : null }); this.locals = ids.map((id, i) => ({ id, w: world(id, i) })); this.world = this.locals[0].w;
    if (this.state) {
      this.arena = new Arena({ game, level: this.level, me: ME, nameOf: (id) => this.people.find((p) => p.id === id)?.name ?? '', link: this }); const nav = new Nav(this.world); this.brains = this.locals.slice(1).map((a) => new Brain(this.arena, a, nav, this.state.teams && this.state.teams[a.id] === this.state.teams[ME] ? 1 : skill, new Rng(this.rng.int(1, 1e9)))); for (const { w } of this.locals) this.arena.dress(w); this.arena.look();
    } else this.racers = this.locals.slice(1).map((a, i) => ({ a, bot: new Bot(seed + i * 13), rush: RUSH[skill], again: 0, pace: PACE[skill] * this.level.par * 60 * this.rng.range(0.93, 1.07), off: this.rng.int(0, [40, 25, 8][skill]) }));
  }

  // ---- what an Arena wants from its link -----------------------------------------------------
  get far() { return false; }
  pose() { return null; }
  act(id, a) { act(this.game, this.state, id, a, this.t); }
  hit() {}

  get t() { return (this.frame * 1000) / 60; }
  get waiting() { return this.frame < 0; }
  /** The round has a result, and everybody had a moment to see how it ended. */
  get done() { return this.state ? this.out > 110 : !!this.world.finished && this.world.finished > 150; }

  /** One frame. mask: the buttons of the player. */
  step(mask) {
    this.frame++; if (this.waiting) return;
    if (this.state) {
      const { arena } = this; tick(this.game, this.state, this.t); arena.before(); this.locals.forEach(({ id, w }, i) => { w.step(arena.gate(id, i ? this.brains[i - 1].think() : mask)); }); arena.step(); if (this.state.over !== null) this.out++; return;
    }
    this.world.step(mask); for (const r of this.racers) if (r.a.w.finished < 200) r.a.w.step(this.race(r));
  }
  /** The tester bot runs better than most people, so it takes it easy on flat ground whenever it is ahead of its plan. */
  race(r) {
    const { a: { w }, bot, pace, off } = r, p = w.player, m = bot.think(w), early = pace * progress(this.level, p.x) - w.frame; if (w.frame < off) return 0;
    if (r.dash) { if (p.mode !== 'free' || p.stun > 0 || (p.grounded && w.frame - r.dash > 2) || w.frame - r.dash > 45) r.dash = 0; else { const k = 2 | (!p.grounded && !p.dashUsed && !(bot.prev & 32) ? 32 : 0); if (p.dashUsed && p.dashTime === 0) r.dash = 0; else return (bot.prev = k); } }
    if (early < 0 && r.rush === 1 && p.board && p.grounded && p.mode === 'free' && m === 2 && p.gsp > 4) return (bot.prev = 2 | 8); // crouching on a ride makes it faster
    if (early < 90 && r.rush && this.plain(w, m) && w.frame > r.again) { r.again = w.frame + 30; if (this.rng.chance(r.rush)) { r.dash = w.frame; return (bot.prev = 2 | 16); } }
    if (w.checkpoint && w.checkpoint.x !== r.stop && p.grounded && p.x > w.checkpoint.x + 30) { r.stop = w.checkpoint.x; r.wait = w.frame + Math.min(420, early); } if (r.wait > w.frame && p.grounded && !p.board) { bot.bestT = w.frame; return p.gsp > 2 ? 1 : 0; } // a look around at the checkpoint
    if (!p.grounded || p.board || w.finished || m & ~2 || Math.abs(p.angle) > 0.2 || early < 40) return m;
    if (w.gates.some((g) => g.x - p.x > -60 && g.x - p.x < 700 && Math.abs(g.y - p.y) < 400)) return m; for (const n of [60, 140, 220]) if (!w.col.raycast(p.x + n, p.y - 40, 0, 1, 120, p)) return m; // never on the way into a loop or up to an edge
    return p.gsp > 7 ? 1 : p.gsp > 3 ? 0 : m;
  }

  /** Nothing but flat, empty ground ahead, and not at full speed yet: the place for a jump and a dash. m: what the bot wants to do */
  plain(w, m) {
    const p = w.player; if (m !== 2 || !p.grounded || p.board || p.ball || p.grav < 0 || p.mode !== 'free' || p.lock > 0 || p.gsp > 9.4 || p.gsp < 0 || Math.abs(p.angle) > 0.15 || p.mud > 0 || p.swim > 0 || w.boss) return false;
    if (w.gates.some((g) => g.x - p.x > -g.r - 60 && g.x - p.x < RUNWAY + g.r && Math.abs(g.y - p.y) < 400) || w.rails.some((q) => q.x1 > p.x && q.x0 < p.x + RUNWAY && q.y1 > p.y - 200 && q.y0 < p.y + 60)) return false;
    if (w.entities.some((e) => e.type !== 'volt' && e.type !== 'sign' && roleOf(e.type) !== 'checkpoint' && e.x + e.hw > p.x - 20 && e.x - e.hw < p.x + RUNWAY && Math.abs(e.y - p.y) < 260 + e.hh)) return false;
    for (let n = 60, y = p.y + p.hr; n <= RUNWAY; n += 50) { const h = w.col.raycast(p.x + n, y - 40, 0, 1, 80, p); if (!h || Math.abs(h.y - y) > 26) return false; y = h.y; }
    return !w.col.raycast(p.x, p.y - 60, 1, 0, RUNWAY, p, { solidOnly: true }) && !w.col.raycast(p.x, p.y - 10, 1, 0, 200, p, { solidOnly: true });
  }

  /** What the renderer has to know, like Online.scene. */
  scene() {
    const s = this.state, rank = s ? standings(this.game, s, this.t) : this.places(), people = this.people.map((p, i) => ({ ...p, body: i ? this.locals[i].w.player : null, w: this.locals[i].w, place: rank.find((q) => q.id === p.id)?.place ?? 0, way: s ? 0 : progress(this.level, this.locals[i].w.player.x) }));
    if (!s) people.sort((a, b) => (a.place || 99) - (b.place || 99) || b.way - a.way); return { game: this.game, arena: this.arena, people, dye: s?.teams ? TEAMS[s.teams[ME]].hex : null, count: this.waiting ? Math.ceil(-this.frame / 60) : 0, go: this.frame >= 0 && this.frame < 50, line: 'on', note: null };
  }
  /** A race so far: [{ id, place, frames }] of those who have arrived. */
  places() { const l = this.locals.filter((a) => a.w.finished).map((a) => ({ id: a.id, frames: a.w.stats.time })).sort((a, b) => a.frames - b.frames); l.forEach((q, i) => { q.place = i && l[i - 1].frames === q.frames ? l[i - 1].place : i + 1; }); return l; }
}
