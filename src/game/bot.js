// Plays the game through the same input mask a human uses. It is a tester, not a
// speedrunner: it reads the terrain ahead, reacts, and retries from checkpoints.

import { BTN } from '../core/input.js';
import { Rng } from '../core/math.js';
import { roleOf } from './entities.js';

const { LEFT, RIGHT, DOWN, JUMP, ACTION } = BTN;
/** Things on the planet's ground answer to the name of what they stand in for: thorns are spikes, a raft is a platform. */
const is = (e, ...roles) => roles.includes(roleOf(e.type));

/** While gravity is turned over the bot looks at the world upside down, so everything it knows still holds. */
function upsideDown(w) {
  const seen = new Map(), turn = (e) => { if (!e) return null; if (!seen.has(e)) { const b = e.box; seen.set(e, Object.create(e, { y: { value: -e.y }, box: { value: { ...b, y: -b.y - b.h } }, ...(e.ball ? { ball: { value: (i, f) => { const [x, y] = e.ball(i, f); return [x, -y]; } } } : {}) })); } return seen.get(e); }, p = w.player;
  return { player: p, col: w.upside, gates: w.gates, rails: [], frame: w.frame, entities: w.entities.filter((e) => Math.abs(e.x - p.x) < 1200 + e.hw).map(turn), boss: turn(w.boss), killY: (x) => -w.killTop(x), findTarget: (q) => turn(w.findTarget(q)) };
}

export class Bot {
  constructor(seed = 1) { this.rng = new Rng(seed * 7919); this.hold = 0; this.back = 0; this.best = -1e9; this.bestT = 0; this.wait = 0; this.prev = 0; this.deaths = 0; this.mood = 0; this.ownDash = 0; this.swing = 0; }

  think(w) {
    const p = w.player, over = p.grav < 0 && p.mode !== 'dead';
    if (over) p.mirror(true);
    const m = this.decide(over ? upsideDown(w) : w);
    if (over) p.mirror(false);
    this.prev = m;
    return m;
  }
  /** A press needs the button to have been up last frame. */
  tap(b) { return this.prev & b ? 0 : b; }

  decide(w) {
    const p = w.player, col = w.col, f = w.frame;
    if (p.mode === 'dead') { if (p.deadT === 1) { this.deaths++; this.mood = this.rng.next(); this.best = -1e9; this.bestT = f; this.back = 0; } return 0; }
    if (p.hang) { // pump the vine, and let go on the way up at the front
      const v = p.hang; this.swing++; if (v.va > 0 && (v.a > 0.62 || (v.a > 0.3 && this.swing > 260) || (v.a > 0.1 && this.swing > 420))) { this.swing = 0; return RIGHT | this.tap(JUMP); } return v.va > 0 ? RIGHT : LEFT;
    }
    this.swing = 0;
    if (p.mode === 'win' || p.mode === 'held') return 0; // a cannon aims and fires by itself
    if (w.boss) return this.boss(w);

    if (p.x > this.best + 24) { this.best = p.x; this.bestT = f; }
    const stuck = f - this.bestT;
    if (stuck > 200 && this.back === 0) { this.back = 20 + this.rng.int(0, 70); this.bestT = f - 60; this.mood = this.rng.next(); }
    let m = RIGHT;
    if (this.back > 0) { this.back--; m = LEFT; }
    const dir = m === RIGHT ? 1 : -1;
    const sp = p.grounded ? p.gsp : p.vx, look = Math.abs(sp);
    if (this.hold > 0) { this.hold--; m |= JUMP; }

    if (p.mode === 'grind') {
      const left = p.gsp > 0 ? p.rail.len - p.railS : p.railS;
      if (left < Math.abs(p.gsp) * 1.6) { this.hold = 26; return RIGHT | this.tap(JUMP); }
      if (this.threat(w, dir, 60 + look * 9, 70)) { this.hold = 14; return RIGHT | this.tap(JUMP); }
      return RIGHT | (Math.sin(p.angle) > 0 ? DOWN : 0);
    }

    if (p.drift > 0) return m; // under a dandelion
    if (p.swim > 0) { // across, and out at the first bank or anything to climb on
      const bank = col.raycast(p.x, p.y, dir, 0, 70, p, { solidOnly: true }), beast = w.entities.some((e) => e.fight && !e.isBoss && Math.hypot(e.x - p.x, e.y - p.y) < 130 && (e.x - p.x) * dir > -20), raft = w.entities.some((e) => is(e, 'platform', 'lilypad') && (e.x - p.x) * dir > 0 && Math.abs(e.x - p.x) < e.hw + 60 && Math.abs(e.y - p.y) < 60);
      if (bank || beast || raft || stuck > 90) { if (this.hold === 0) { this.hold = 20; return m | this.tap(JUMP); } } return m;
    }

    const over = w.entities.find((e) => e.type === 'geyser' && Math.abs(e.x - p.x) < e.get('width') / 2 + 30 && p.y < e.y && p.y > e.y - e.get('height') - 20); // in its column: wait for it, then ride it up
    if (over && !p.board && (this.wait += 1) < 400 && (!p.grounded || !over.live)) return p.grounded ? (Math.abs(over.x - p.x) < 12 ? 0 : over.x > p.x ? RIGHT : LEFT) : over.live || p.vy < 0 ? m : 0;

    if (p.grounded) {
      const jet = w.entities.find((e) => e.type === 'geyser' && (e.x - p.x) * dir > 20 && (e.x - p.x) * dir < 150 && Math.abs(e.y - p.y) < 90 && e.get('height') > 220); // worth waiting for
      if (jet && !p.board && this.wait < 150 && !(jet.live && jet.get('on') - jet.time() > 40) && jet.x - p.x > 90) { this.wait++; return look > 0.6 ? (sp > 0 ? LEFT : RIGHT) : 0; }
      const flat = Math.abs(p.angle) < 0.9;
      // laser or lightning ahead: go only if we can be through before it fires again
      for (const e of w.entities) {
        const d = (e.x - p.x) * dir;
        const bolt = e.type === 'lightning', half = bolt ? e.hw : 0;
        if ((!is(e, 'laser') && !bolt) || d < -4 - half || d > 90 + half + look * 9 || Math.abs(e.y - p.y) > 220 || p.board) continue;
        const left = bolt ? e.next : this.laserGap(e, f);
        const v = Math.max(0, sp * dir), need = (Math.sqrt(v * v + 2 * 0.075 * (d + half + 34)) - v) / 0.075;
        if (left > need + 6) continue;
        if (d < 34 + half && look > 3) continue; // committed
        return look > 1 ? (sp > 0 ? LEFT : RIGHT) : d < 44 + half ? (dir > 0 ? LEFT : RIGHT) : 0;
      }
      if (flat) {
        const wall = col.raycast(p.x, p.y - 4, dir, 0, 46 + look * 8, p, { solidOnly: true });
        const toe = col.raycast(p.x, p.y + p.hr - 6, dir, 0, 46 + look * 8, p, { solidOnly: true });
        const lift = wall && w.entities.some((e) => is(e, 'spring') && (e.x - p.x) * dir > -12 && Math.abs(e.x - wall.x) < 90 && Math.abs(e.y - p.y) < 80); // it throws him over, so no jump past it
        if (wall && Math.abs(wall.seg.nx) > 0.8 && !lift && !(toe && Math.abs(toe.seg.nx) < 0.8)) { // a curved ramp is not a wall
          if (wall.seg.owner && !p.board) { if (wall.t < 60 + look * 2) return m | this.tap(ACTION); }
          else if (!wall.seg.owner && !this.nearLoop(w) && p.angle * dir > -0.3) { this.hold = 24; return m | this.tap(JUMP); }
        }
        const ax = p.x + dir * (16 + look * 2.2), g = col.raycast(ax, p.y - 10, 0, 1, 330, p);
        if (p.steed && g && g.t > 118) { this.hold = 26; return m | this.tap(JUMP); } // a cut in the plain
        if (!g && !this.nearLoop(w) && !(wall && p.angle * dir < -0.3)) { // the foot of a wall run is not a ledge
          const gun = w.entities.find((e) => e.type === 'cannon' && e.cool === 0 && Math.abs(e.x - p.x) < 260 && Math.abs(e.y - p.y) < 70); if (gun && !p.board) return gun.x > p.x ? RIGHT : LEFT; // jumped past the way across
          // ledge: for moving platforms, sometimes wait for a better moment
          const plat = w.entities.some((e) => is(e, 'platform', 'phase') && (e.x - p.x) * dir > 0 && Math.abs(e.x - p.x) < 260);
          if (plat && this.wait < 90 && look < 10) { const good = w.entities.some((e) => (is(e, 'platform') || (e.type === 'phase' && e.solid && e.left > 50)) && e.x - p.x > 30 && e.x - p.x < 230 && e.y - p.y < 60 && e.y > p.y - 110); if (!good) { this.wait++; return look > 0.5 ? (sp > 0 ? LEFT : RIGHT) : 0; } }
          this.wait = 0; this.hold = 24 + this.rng.int(0, 6); return m | this.tap(JUMP);
        }
        const threat = this.threat(w, dir, 44 + look * 8, 64);
        if (threat) {
          if (threat.type === 'urchin' && look < 9 && Math.abs(threat.x - p.x) < 80) return m | this.tap(ACTION);
          this.hold = ['goo', 'spikes', 'mud'].includes(threat.type) ? 26 : 10 + this.rng.int(0, 12); return m | this.tap(JUMP);
        }
      }
      if (stuck > 90 && this.rng.chance(0.06)) { this.hold = 26; return m | this.tap(JUMP); }
      // roll steep descents
      if (Math.sin(p.angle) * dir > 0.35 && look > 6 && !p.board) m |= DOWN;
      return m;
    }

    // airborne
    if ((p.wallSlide || p.wallGrace > 0) && w.entities.some((e) => is(e, 'breakable') && Math.abs(e.x - p.x) < e.get('width') / 2 + 40 && p.y > e.y && p.y < e.y + e.get('height'))) return (m & ~JUMP) | this.tap(ACTION);
    if (!p.grounded) { const g = w.entities.find((e) => e.type === 'portal' && e.a === 0 && e.y > p.y && e.y - p.y < 900 && Math.abs(e.x - p.x) < 170); if (g) return Math.abs(g.x - p.x) < 20 ? 0 : g.x > p.x ? RIGHT : LEFT; } // down the shaft
    if (!p.board && !p.launched && !p.homing) { const g = w.entities.find((e) => e.type === 'cannon' && e.cool === 0 && Math.abs(e.x - p.x) < 200 && e.y - p.y > -30 && e.y - p.y < 160), way = g && p.x + p.vx * 9; if (g) return Math.abs(g.x - way) < 24 ? 0 : g.x > way ? RIGHT : LEFT; } // into the cannon, not past it
    if (p.vy < -2 && (!p.board || p.steed) && p.launched > 0) return m; // on the way up from a mushroom: just keep going
    if (p.wallSlide || p.wallGrace > 0) { this.hold = 16; return (p.wallDir > 0 ? RIGHT : LEFT) | this.tap(JUMP); }
    if (p.mode !== 'free' || p.homing || p.dashTime) return m;
    if (p.vy > 0.5 && !p.updraft) {
      const t = w.findTarget(p);
      if (t && !p.board && !p.dashUsed && Math.hypot(t.x - p.x, t.y - p.y) < 440) return m | this.tap(ACTION);
      const go = this.landing(w, dir), stay = go ? null : this.landing(w, 0), back = go || stay ? null : this.landing(w, -dir);
      if (go) return m;
      if (stay) return 0;
      if (back) return dir > 0 ? LEFT : RIGHT;
      if (!p.doubleUsed && !p.board && p.vy > 3) { this.hold = 24; return m | this.tap(JUMP); }
      if (!p.dashUsed && !p.board && p.vy > 5) return m | this.tap(ACTION);
    }
    if (stuck > 60 && p.vy > 0 && !p.doubleUsed && !p.board) { this.hold = 22; return m | this.tap(JUMP); }
    if (p.jumping) m |= JUMP;
    return m;
  }

  /** Where would we come down holding this direction? Null for a pit or a hazard. */
  landing(w, ix) {
    const p = w.player, P = p.P;
    let { x, y, vx, vy } = p;
    for (let i = 0; i < 90; i++) {
      if (ix && vx * ix < P.topSpeed) vx += ix * P.airAccel;
      vy = Math.min(vy + P.gravity, P.maxFall);
      const len = Math.hypot(vx, vy);
      const wall = w.col.raycast(x, y, Math.sign(vx) || 1, 0, Math.abs(vx) + p.wr, p, { solidOnly: true });
      if (wall && Math.abs(wall.seg.nx) > 0.8) vx = 0;
      const h = w.col.raycast(x, y, 0, 1, p.hr + vy, p);
      if (h && h.seg.ny < -0.5) {
        for (const e of w.entities) if (is(e, 'goo', 'spikes') && x > e.box.x - 16 && x < e.box.x + e.box.w + 16 && Math.abs(h.y - e.y) < 40) return null;
        return { x, y: h.y, t: i };
      }
      for (const r of w.rails) if (x > r.x0 && x < r.x1) for (const s of r.segs) if (x >= Math.min(s.x1, s.x2) && x <= Math.max(s.x1, s.x2)) { const ry = s.y1 + ((x - s.x1) / (s.x2 - s.x1 || 1)) * (s.y2 - s.y1); if (y + p.hr <= ry + 4 && y + p.hr + vy >= ry) return { x, y: ry, t: i }; }
      for (const e of w.entities) if ((is(e, 'spring') && Math.abs(e.x - x) < 24 && Math.abs(e.y - y) < 40) || (e.type === 'water' && e.inside === false && Math.abs(e.x - x) < e.hw && y > e.y && y < e.y + 60) || (['dandelion', 'vine'].includes(e.type) && e.homing && Math.hypot(e.x - x, e.y - y) < 40) || (['cannon', 'hoop', 'portal'].includes(e.type) && e.cool === 0 && Math.hypot(e.x - x, e.y - y) < (e.type === 'cannon' ? 54 : 34))) return { x, y: e.y, t: i };
      x += vx; y += vy;
      if (y > w.killY(x)) return null;
      if (!len) break;
    }
    return null;
  }

  /** Frames until a laser fires again; 0 while it is on. */
  laserGap(e, f) { const on = e.get('on'), cyc = on + e.get('off'), k = (f + e.get('offset')) % cyc; return k < on ? 0 : cyc - k; }

  nearLoop(w) { const p = w.player; return w.gates.some((g) => Math.hypot(p.x - g.x, p.y - g.y) < g.r + 50); }

  threat(w, dir, range, tall) {
    const p = w.player;
    let best = null;
    for (const e of w.entities) if (e.type === 'mace' && Math.abs(e.x - p.x) < range + e.reach) for (let i = 0; i < e.get('arms'); i++) { // where will the ball be when we get there?
      const v = Math.max(3, Math.abs(p.grounded ? p.gsp : p.vx)), [nx] = e.ball(i, w.frame), n = Math.min(40, Math.max(0, (nx - p.x) * dir) / v), [x, y] = e.ball(i, w.frame + n), dx = (x - p.x) * dir;
      if (dx > -10 && dx < range && y > p.y - 44 && y < p.y + 50 && (!best || dx < best.dx)) best = { dx, type: 'mace', x, y };
    }
    for (const e of w.entities) {
      const danger = e.fight ? !e.isBoss && !(e.type === 'wraith' && e.vis < 0.3) && !(e.type === 'shellback' && e.state === 'shell') && !(e.type === 'pike' && !e.out) && !(e.type === 'mole' && e.up < 0.2) : is(e, 'spikes', 'goo', 'shot', 'roller') || (e.type === 'mud' && !p.ball && !p.board && p.mud <= 0);
      if (!danger) continue;
      const b = e.box, dx = dir > 0 ? b.x - p.x : p.x - (b.x + b.w);
      if (dx < -10 || dx > range || b.y > p.y + p.hr + 24 || b.y + b.h < p.y - tall) continue;
      if (!best || dx < best.dx) best = { dx, type: roleOf(e.type), x: e.x, y: e.y };
    }
    return best;
  }

  boss(w) {
    const p = w.player, b = w.boss, dx = b.x - p.x, d = Math.abs(dx), to = dx > 0 ? RIGHT : LEFT, away = dx > 0 ? LEFT : RIGHT;
    let m = 0;
    if (this.hold > 0) { this.hold--; m |= JUMP; }
    const sweep = b.state === 'sweep' && b.t >= 40, wave = w.entities.find((e) => (e.type === 'wave' || e.type === 'shot' || e.type === 'roller' || (e.type === 'crystal' && (e.live || (e.warn && e.d.wait - e.t < 14)))) && Math.abs(e.x - p.x) < 80 && Math.abs(e.y - p.y) < 70);
    const bolt = w.entities.find((e) => e.type === 'lightning' && (e.warn > 0 || e.live) && Math.abs(e.x - p.x) < e.hw + 34);
    if (bolt && !sweep) return p.x > bolt.x ? RIGHT : LEFT;
    if (b.type === 'gravelmaw' && b.under) { // keep away from where it digs, and jump over what it sends
      const near = d < 130 && (b.state === 'burst' || b.state === 'arc' || b.state === 'spit'), roll = w.entities.some((e) => e.type === 'roller' && Math.abs(e.x - p.x) < 95);
      if (p.grounded && roll) { this.hold = 22; return this.tap(JUMP); } const out = p.x < b.x0 + 130 ? RIGHT : p.x > b.x1 - 130 ? LEFT : away; return near ? out | m : m;
    }
    if (b.type === 'tusker' && b.state === 'charge' && b.t >= 40 && !b.daze && p.grounded) { if (d < 210) { this.hold = 26; return to | this.tap(JUMP); } return 0; }
    if (p.grounded) {
      if ((sweep && d < 190) || wave) { this.hold = 24; return this.tap(JUMP) | (sweep ? to : m); }
      if (b.homing && b.flash === 0 && d < 200 && d > 50 && !sweep) { this.hold = 14; return to | this.tap(JUMP); }
      if (b.state === 'slam' && !b.down && d < 110) return away;
      return d > 170 ? to : d < 90 ? away : 0;
    }
    if (b.homing && b.flash === 0 && !p.dashUsed && w.findTarget(p) === b) return (p.facing === Math.sign(dx) ? 0 : to) | this.tap(ACTION);
    return m | (b.flash > 0 ? away : to);
  }
}
