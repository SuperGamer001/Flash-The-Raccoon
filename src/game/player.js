// Flash. Reads one Pad per frame and drives a momentum Body.

import { Body } from '../physics/body.js';
import { BTN } from '../core/input.js';
import { approach, clamp, wrapAngle, lerpAngle } from '../core/math.js';
import { Animator } from './animator.js';

const DEG = Math.PI / 180;
const LEDGE_HELP = 34; // how far below the top of a ledge a jump may come in and still make it, px

export class Player extends Body {
  constructor(world) {
    super(world.col, world.P);
    this.w = world;
    this.loops = world.gates;
    this.anim = new Animator(world.animData);
    this.volts = 0;
    this.reset(world.level.start.x, world.level.start.y);
  }

  reset(x, y) {
    Object.assign(this, {
      x, y, px: x, py: y, vx: 0, vy: 0, gsp: 0, angle: 0, grounded: false, layer: 1, hr: this.P.bodyHeight,
      mode: 'free', facing: 1, ball: false, charge: -1, jumping: false, doubleUsed: false, dashUsed: false,
      dashTime: 0, target: null, homing: 0, pound: 0, lock: 0, coyote: 0, buffer: 0, slash: 0, spin: 0, trick: 0,
      invuln: 0, stun: 0, scramble: 0, scrambleV: 0, board: false, shield: false, overdrive: 0, wallSlide: 0, wallGrace: 0, wallDir: 0, launched: 0, tumble: false,
      updraft: 0, idle: 0, landT: 0, turnT: 0, skidding: false, chain: 0, rail: null, railS: 0, deadT: 0, winT: 0, visAngle: 0,
      swim: 0, drift: 0, mud: 0, ice: 0, hang: null, hangAngle: 0, steed: false, sled: false, ground: null, balance: 0, pushing: 0, getUp: 0, crouching: false, lookUp: 0, grav: 1, mir: 1, col: this.w.col,
    });
    this.loopState.clear();
    this.lastSafe = { x, y };
  }

  // ---- gravity ---------------------------------------------------------------
  // grav is 1 when Flash falls down and -1 when he falls up. Everybody outside sees his real x, y, vy and angle.
  // While he moves, his own code works in a world that is mirrored top to bottom, where down is always down.

  /** Step into the mirrored world, or back out of it. */
  mirror(on) {
    if ((this.mir < 0) === on) return;
    this.mir = on ? -1 : 1; this.col = on ? this.w.upside : this.w.col;
    this.y = -this.y; this.vy = -this.vy; this.angle = -this.angle; this.lastSafe.y = -this.lastSafe.y;
  }
  /** Do something in Flash's own up and down, no matter who asks for it. */
  own(fn) { const was = this.mir < 0; this.mirror(this.grav < 0); const r = fn(); this.mirror(was); return r; }
  setHeight(hr) { this.own(() => super.setHeight(hr)); }
  hasRoom(hr) { return this.own(() => super.hasRoom(hr)); }
  /** Upward speed as seen from outside, or in the mirrored world while Flash is in it. */
  get lift() { return -this.grav * this.mir; }

  /** Turn gravity over (-1 is up) or put it right again. He keeps his speed and falls the other way. */
  setGravity(g) {
    if (g === this.grav || !['free', 'grind', 'hurt', 'held'].includes(this.mode)) return;
    if (this.mode === 'grind') { this.mode = 'free'; this.rail = null; this.grounded = true; }
    if (this.grounded) this.leaveGround();
    this.setBall(false); this.grav = g; this.setBall(this.mode === 'free' && !this.board);
    this.visAngle = 0; this.pound = 0; this.homing = 0; this.target = null; this.dashTime = 0; this.charge = -1; this.jumping = false; this.tumble = false; this.doubleUsed = false; this.dashUsed = false; this.wallGrace = 0; this.wallSlide = 0; this.coyote = 0; this.launched = 0;
    this.w.effect('flip', this.x, this.y, { up: g < 0 });
  }

  get attacking() {
    return this.ball || this.dashTime > 0 || this.homing > 0 || this.pound > 0 || this.overdrive > 0 || this.spin > 0;
  }

  get box() {
    const h = this.hr * 2 - 6, w = this.wr * 2 - 2;
    if (this.grounded && Math.abs(Math.sin(this.angle)) > 0.7) return { x: this.x - h / 2, y: this.y - w / 2, w: h, h: w };
    return { x: this.x - w / 2, y: this.y - h / 2, w, h };
  }

  /** On a hoverboard or a strider, fast enough to go through whatever stands in the way. */
  get plowing() { return this.board && (this.mode === 'grind' || (this.grounded ? Math.abs(this.gsp) : Math.abs(this.vx)) > 5); }

  /** Reach of the staff, or null. */
  get slashBox() {
    if (this.slash <= 0 || this.slash > 16) return null;
    return { x: this.x + (this.facing > 0 ? -8 : -54), y: this.y - (this.lift < 0 ? 34 : 26), w: 62, h: 60 };
  }

  get canAct() { return this.mode === 'free' || this.mode === 'grind'; } // 'held' is inside a cannon, or on a vine (then `hang` is the vine)

  // ---- frame ---------------------------------------------------------------

  update(pad) {
    this.px = this.x; this.py = this.y; if (this.overdrive === 1) this.w.sound('overdriveout', this.x, this.y);
    for (const k of ['lock', 'coyote', 'buffer', 'slash', 'invuln', 'overdrive', 'landT', 'turnT', 'wallGrace', 'updraft', 'getUp', 'spin', 'trick', 'launched', 'swim', 'mud', 'ice', 'stun', 'scramble']) if (this[k] > 0) this[k]--;
    if (pad.pressed(BTN.JUMP)) this.buffer = this.P.jumpBufferFrames;
    if (this.stun > 0) this.buffer = 0;
    this.landed = false;
    if (this.grav < 0) this.mirror(true);

    if (this.mode !== 'held') this.hang = null;
    if (this.mode === 'dead') this.updateDead();
    else if (this.mode === 'fly') this.updateFly(pad);
    else if (this.mode === 'win') this.updateWin();
    else if (this.mode === 'held') { this.vx = this.vy = this.gsp = 0; } // the cannon or the vine moves us
    else if (this.mode === 'grind') this.updateGrind(pad);
    else {
      this.carry();
      if (this.grounded) this.updateGround(pad); else this.updateAir(pad);
      if (this.mode !== 'grind' && this.ensureFree()) this.w.event('unstuck', this.x, this.y);
    }
    this.gsp = clamp(this.gsp, -this.P.maxGroundSpeed, this.P.maxGroundSpeed);
    this.animate(pad);
    this.mirror(false);
  }

  /** Ride moving platforms. */
  carry() {
    const o = this.grounded && this.ground?.owner;
    if (!o) return;
    if (!o.enabled) { this.detach(); return; }
    this.x += o.dx; this.y += o.dy * this.mir;
  }

  updateGround(pad) {
    const P = this.P;
    this.coyote = P.coyoteFrames;
    this.doubleUsed = false; this.dashUsed = false; this.chain = 0; this.tumble = false;
    const ix = this.lock > 0 ? 0 : pad.x;
    const sin = Math.sin(this.angle);

    if (this.charge >= 0) { this.updateCharge(pad); if (this.charge >= 0) { this.gsp = 0; this.stick(); return; } }
    else if (pad.held(BTN.DOWN) && pad.pressed(BTN.JUMP) && Math.abs(this.gsp) < 1.5 && !this.board && !this.ball) {
      this.charge = 0; this.buffer = 0; this.gsp = 0; this.setHeight(P.ballHeight);
      this.w.effect('charge', this.x, this.y + this.hr, { dir: this.facing });
      return;
    }

    // slope
    if (this.ball) this.gsp += sin * (Math.sign(this.gsp) === Math.sign(sin) ? P.slopeRollDown : P.slopeRollUp);
    else if (Math.abs(this.gsp) > 0.01 || Math.abs(sin) > 0.42) {
      let pull = sin * P.slope;
      // traction: from a standstill Flash can always walk up anything short of 45 degrees
      if (!this.board && ix && ix * pull < 0 && this.gsp * ix >= 0 && Math.abs(this.gsp) < P.climbSpeed && Math.abs(sin) < 0.72) pull = Math.max(-P.accel * 0.5, Math.min(P.accel * 0.5, pull));
      this.gsp += pull;
    }

    if (this.buffer > 0 && this.jump()) { this.moveAirAndRails(); return; }
    if (pad.pressed(BTN.ACTION)) this.startSlash();

    this.skidding = false;
    if (this.board) this.driveBoard(pad, ix);
    else if (this.ball) this.driveRoll(ix);
    else this.driveRun(pad, ix);

    if (!this.ball && !this.board && pad.held(BTN.DOWN) && Math.abs(this.gsp) >= P.minRollSpeed && this.lock === 0) {
      this.w.sound('roll', this.x, this.y); this.ball = true; this.setHeight(P.ballHeight);
    }
    if (!this.ball && this.charge < 0 && this.hr !== P.bodyHeight && this.hasRoom(P.bodyHeight)) this.setHeight(P.bodyHeight);

    const before = Math.abs(this.gsp);
    this.moveGround();
    if (!this.grounded) { this.onLeaveEdge(); return; }
    if (this.pushing && before > 7 && this.board) { this.w.effect('bump', this.x + this.pushing * this.wr, this.y); this.w.shake(3); } // a wall stops a ride, but Flash stays on and can hop over it

    // slip off walls and ceilings when too slow
    const steep = Math.abs(this.angle) / DEG;
    if (this.lock === 0 && steep > 46 && Math.abs(this.gsp) < P.slipSpeed) {
      if (steep > 69) { this.leaveGround(); this.lock = P.slipLockFrames; }
      else { this.gsp += Math.sign(Math.sin(this.angle)) * 0.75; this.lock = P.slipLockFrames; }
    }
  }

  driveRun(pad, ix) {
    const P = this.P;
    const od = this.overdrive > 0 ? 1.5 : 1;
    const held = pad.held(BTN.DOWN) && Math.abs(this.gsp) < P.minRollSpeed;
    if (ix && !held) {
      if (this.gsp * ix < 0) {
        if (Math.abs(this.gsp) > 6) { this.skidding = true; if (this.w.frame - (this.skidT ?? -99) > 26) { this.skidT = this.w.frame; this.w.sound('skid', this.x, this.y); } }
        this.gsp += ix * P.decel * (this.ice > 0 ? 0.3 : 1);
        if (this.gsp * ix > 0) this.gsp = ix * P.decel;
        if (this.skidding && this.w.frame % 3 === 0) this.w.effect('dust', this.x, this.y + this.hr);
      } else {
        const top = P.topSpeed * od;
        if (Math.abs(this.gsp) < top) this.gsp = clamp(this.gsp + ix * P.accel * od * (this.ice > 0 ? 0.6 : 1), -top, top);
      }
      if (!this.skidding && this.facing !== ix) this.turn(ix);
    } else this.gsp = approach(this.gsp, 0, P.friction * (this.ice > 0 ? 0.08 : 1)); // on ice nothing brakes him
  }

  /**
   * Face the other way. The turn drawings go from the old side to the new one, so the state is flipped in
   * animations.json and stays up until the last drawing. Turning back halfway picks up at the matching drawing.
   */
  turn(ix) {
    const a = this.anim, full = a.lengthOf('turn'), done = this.turnT > 0 ? full - this.turnT : full;
    this.facing = ix; this.turnT = done; a.restart('turn', full - done);
  }

  driveRoll(ix) {
    const P = this.P;
    this.gsp = approach(this.gsp, 0, P.rollFriction);
    if (ix && this.gsp * ix < 0) this.gsp = approach(this.gsp, 0, P.rollDecel);
    if (Math.abs(this.gsp) > 0.3) this.facing = Math.sign(this.gsp);
    if (Math.abs(this.gsp) < 0.8) {
      if (this.hasRoom(P.bodyHeight)) { this.ball = false; this.setHeight(P.bodyHeight); }
      else this.gsp = (this.pushing ? -this.facing : this.facing) * 3; // never get stuck in a low tunnel
    }
  }

  driveBoard(pad, ix) {
    const P = this.P;
    let cruise = P.boardCruise + (pad.held(BTN.DOWN) ? 2 : 0);
    if (ix && ix !== this.facing) cruise *= 0.45;
    else if (ix === this.facing) cruise += 1.5;
    if (Math.abs(this.gsp) < cruise) this.gsp += this.facing * P.boardThrust * (this.gsp * this.facing < 4 ? 2.5 : 1);
    else this.gsp = approach(this.gsp, this.facing * cruise, ix === -this.facing ? 0.3 : 0.05);
    if (Math.abs(this.gsp) > 1) this.facing = Math.sign(this.gsp);
    if (this.steed) { if (this.w.frame % 9 === 0) this.w.effect('hoof', this.x - this.facing * 12, this.y + this.hr); } else if (this.w.frame % 2 === 0) this.w.effect(this.sled ? 'powder' : 'board', this.x - this.facing * 20, this.y + this.hr, { dir: this.facing });
  }

  updateCharge(pad) {
    const P = this.P;
    this.charge = Math.max(0, this.charge - this.charge / 40);
    if (pad.x && pad.pressed(pad.x > 0 ? BTN.RIGHT : BTN.LEFT)) this.facing = pad.x;
    if (pad.pressed(BTN.JUMP) || pad.pressed(BTN.ACTION)) {
      this.charge = Math.min(P.spinDashMaxCharge, this.charge + 2); this.buffer = 0;
      this.w.effect('charge', this.x, this.y + this.hr, { dir: this.facing });
    }
    if (this.w.frame % 4 === 0) this.w.effect('dust', this.x - this.facing * 12, this.y + this.hr, { vx: -this.facing * 3 });
    if (!pad.held(BTN.DOWN)) {
      this.gsp = this.facing * (P.spinDashBase + this.charge * P.spinDashPerCharge);
      this.charge = -1; this.ball = true;
      this.w.camera.lag = 14;
      this.w.effect('burst', this.x, this.y, { dir: this.facing, snd: 'release' });
    }
  }

  jump() {
    const P = this.P;
    if (this.hr < P.bodyHeight && !this.hasRoom(P.ballHeight + 14)) return false;
    const nx = Math.sin(this.angle), ny = -Math.cos(this.angle);
    const power = this.board ? P.boardJump : P.jump;
    const vx = Math.cos(this.angle) * this.gsp + nx * power, vy = Math.sin(this.angle) * this.gsp + ny * power;
    const o = this.ground?.owner;
    this.leaveGround();
    this.vx = vx + (o ? o.dx * 0.6 : 0); this.vy = vy + (o ? Math.min(0, o.dy * this.mir) : 0);
    this.buffer = 0; this.coyote = 0; this.jumping = true; this.slash = 0; this.charge = -1;
    if (!this.board) { this.ball = true; this.setHeight(P.ballHeight); }
    this.w.effect('jump', this.x, this.y + this.hr);
    return true;
  }

  startSlash() {
    if (this.stun > 0) return;
    if (this.board) { if (!this.spin) { this.spin = 24; this.w.sound('slash', this.x, this.y); } return; }
    if (this.slash > 0 || this.ball) return;
    this.slash = 22;
    this.w.effect('slash', this.x, this.y, { dir: this.facing, follow: true });
  }

  onLeaveEdge() {
    this.jumping = false;
    if (this.vy < -5 && !this.ball && !this.board) this.tumble = true;
    if (this.board) this.trick = 0;
  }

  // ---- air -------------------------------------------------------------------

  updateAir(pad) {
    const P = this.P;
    if (this.mode === 'hurt') {
      this.vy = Math.min(this.vy + P.gravity * 0.85, P.maxFall);
      this.moveAir();
      if (this.grounded) { this.mode = 'free'; this.gsp = 0; this.invuln = 110; this.getUp = 0; this.landT = 8; }
      return;
    }
    if (this.homing > 0) return this.updateHoming();
    if (this.pound > 0) return this.updatePound();
    if (this.drift > 0 && this.updateDrift(pad)) return;

    if (this.buffer > 0) {
      if (this.coyote > 0 && !this.jumping) { this.airJump(P.jump); this.jumping = true; }
      else if (this.updraft > 0 && this.vy < -7) this.buffer = 0; // rising in a geyser: a jump would only slow him down or throw him off the rock
      else if (this.wallGrace > 0 && !this.board) this.wallJump();
      else if (!this.doubleUsed) {
        if (this.steed) { this.doubleUsed = true; this.buffer = 0; this.vy = Math.min(this.vy, -6.8); this.w.effect('flap', this.x, this.y + 10); } // a strider beats its wings
        else if (this.board) { this.doubleUsed = true; this.buffer = 0; this.trick = 32; this.vy = Math.min(this.vy, -4.5); this.w.score(50, this.x, this.y - 30, 'TRICK'); this.w.sound('trick', this.x, this.y); }
        else { this.doubleUsed = true; this.airJump(P.doubleJump, 'double'); this.w.effect('ring', this.x, this.y + 14); }
      }
    }
    if (pad.pressed(BTN.ACTION)) {
      if (this.board) { if (!this.spin) { this.spin = 24; this.w.sound('slash', this.x, this.y); } }
      else if (this.stun > 0) { /* dizzy */ }
      else if (pad.held(BTN.DOWN)) { this.w.sound('pound', this.x, this.y); this.pound = 1; this.vx *= 0.25; this.vy = -3.5; this.jumping = false; this.setBall(true); return; }
      else if (!this.dashUsed) this.startDash(pad);
    }
    if (this.jumping && !pad.held(BTN.JUMP) && this.vy < -P.jumpCut) { this.vy = -P.jumpCut; this.jumping = false; }
    if (this.vy >= 0) this.jumping = false;

    const ix = this.lock > 0 ? 0 : pad.x;
    if (this.dashTime > 0) {
      this.dashTime--;
      this.vy = 0;
      if (this.w.frame % 2 === 0) this.w.effect('ghost', this.x, this.y);
      if (this.dashTime === 0) this.vx *= 0.82;
    } else {
      const top = (this.board ? P.boardCruise : P.topSpeed) * (this.overdrive > 0 ? 1.4 : 1);
      if (ix) {
        if (this.vx * ix < top) this.vx = ix > 0 ? Math.min(this.vx + P.airAccel, Math.max(top, this.vx)) : Math.max(this.vx - P.airAccel, Math.min(-top, this.vx));
        if (!this.board) this.facing = ix;
      }
      if (this.vy < 0 && this.vy > -5.6 && !this.launched && !this.tumble) this.vx *= P.airDrag;
      this.vy = Math.min(this.vy + P.gravity, P.maxFall);
    }

    // walls
    this.wallSlide = 0;
    if (ix * this.scrambleV < 0) this.scramble = 0;
    if (this.scramble > 0) { this.vx = this.scrambleV; this.wallGrace = 0; }
    else if (!this.board && this.dashTime === 0 && this.swim === 0) {
      const dir = ix || this.wallDir;
      if (dir && this.touchingWall(dir)) {
        this.wallDir = dir;
        if (ix === dir || this.wallGrace > 0) this.wallGrace = 7;
        if (ix === dir && this.vy > 0) {
          this.wallSlide = dir; this.facing = dir; this.setBall(false);
          this.vy = Math.min(this.vy, P.wallSlideSpeed);
          this.doubleUsed = false; this.dashUsed = false;
          if (this.w.frame % 5 === 0) this.w.effect('dust', this.x + dir * this.wr, this.y + 10);
        }
      } else if (this.wallGrace === 0) this.wallDir = 0;
    }
    this.moveAirAndRails();
  }

  /** Under a dandelion: sink slowly and steer. Jump lets go with a last hop, attack lets go into a dash. Returns false once he has let go. */
  updateDrift(pad) {
    if (--this.drift === 0 || pad.pressed(BTN.ACTION) || this.swim > 0) { this.drift = 0; return false; }
    if (this.buffer > 0) { this.drift = 0; this.doubleUsed = true; this.airJump(this.P.doubleJump, 'double'); this.w.effect('ring', this.x, this.y + 14); this.moveAirAndRails(); return true; }
    const ix = this.lock > 0 ? 0 : pad.x; if (ix) this.facing = ix;
    this.vx = approach(this.vx, ix * 6.6, ix ? 0.2 : 0.05); this.vy = approach(this.vy, pad.held(BTN.DOWN) ? 5.2 : 1.7, 0.45);
    this.tumble = false; this.jumping = false; if (this.ball) this.setBall(false);
    this.scrapes = true; this.moveAirAndRails(); this.scrapes = false; return true;
  }

  moveAirAndRails() {
    const x0 = this.x, f0 = this.y + this.hr, v0 = this.vx;
    this.moveAir();
    if (!this.grounded && this.wall && v0 * this.wall > 1) this.clamber(v0);
    if (!this.grounded) this.catchRail(x0, f0);
    if (this.landed) this.onLand();
  }

  /** A jump that comes up just short of a ledge: Flash scrambles over the edge and keeps his speed. */
  clamber(v) {
    if (this.vy < -2.5 || this.scramble > 0 || this.pound > 0 || this.homing > 0 || this.swim > 0) return;
    const d = this.wall, feet = this.y + this.hr, h = this.col.raycast(this.x + d * (this.wr + 7), feet - LEDGE_HELP - 2, 0, 1, LEDGE_HELP + 2, this, { filter: (g) => g.ny < -0.8 && !g.loop });
    if (!h || this.col.raycast(h.x, h.y - 2, 0, -1, this.P.ballHeight * 2 + 6, this, { solidOnly: true })) return;
    this.vy = -Math.sqrt(2 * this.P.gravity * (feet - h.y + 7)); this.scramble = 20; this.scrambleV = v; this.wallSlide = 0; this.wallGrace = 0; this.jumping = false; this.dashTime = 0;
    this.w.effect('dust', this.x + d * this.wr, feet);
  }

  setBall(on) {
    this.ball = on;
    this.setHeight(on ? this.P.ballHeight : this.P.bodyHeight);
  }

  airJump(power, snd = 'jump') {
    this.vy = -power; this.buffer = 0; this.coyote = 0; this.jumping = true; this.tumble = false; this.launched = 0; this.dashTime = 0;
    this.setBall(true);
    this.w.effect('jump', this.x, this.y + this.hr, { snd });
  }

  touchingWall(dir) {
    const o = { solidOnly: true, filter: (g) => g.ny > -0.3 && (g.ny < 0.3 || (g.ny < 0.85 && !g.loop && !g.owner)) };
    return !!(this.col.raycast(this.x, this.y - 8, dir, 0, this.wr + 3, this, o) && this.col.raycast(this.x, this.y + 8, dir, 0, this.wr + 3, this, o));
  }

  wallJump() {
    const d = this.wallDir;
    this.vx = -d * this.P.wallJumpX; this.vy = -this.P.wallJumpY; this.facing = -d;
    this.buffer = 0; this.wallGrace = 0; this.wallSlide = 0; this.wallDir = 0; this.lock = 9; this.jumping = true; this.launched = 0;
    this.kick = this.w.frame;
    this.doubleUsed = false; this.dashUsed = false;
    this.setBall(false);
    this.w.effect('burst', this.x + d * this.wr, this.y, { dir: -d, snd: 'wallkick' });
  }

  startDash(pad) {
    if (this.stun > 0) return;
    this.dashUsed = true; this.jumping = false; this.tumble = false; this.launched = 0;
    if (pad.x) this.facing = pad.x;
    this.setBall(false); this.setHeight(this.P.ballHeight);
    this.target = this.w.findTarget(this);
    if (this.target) { this.homing = 28; this.w.effect('ring', this.x, this.y, { snd: 'homing' }); return; }
    this.dashTime = this.P.dashFrames;
    this.vx = this.facing * Math.max(Math.abs(this.vx), this.P.dashSpeed); this.vy = 0;
    this.w.effect('burst', this.x, this.y, { dir: this.facing, snd: 'dash' });
  }

  updateHoming() {
    const t = this.target;
    this.homing--;
    if (!t || t.dead || this.homing === 0) { this.homing = 0; this.target = null; return; }
    const dx = t.x - this.x, dy = t.y * this.mir - this.y, d = Math.hypot(dx, dy) || 1, v = this.P.homingSpeed;
    this.vx = (dx / d) * v; this.vy = (dy / d) * v;
    if (dx) this.facing = Math.sign(dx);
    this.w.effect('ghost', this.x, this.y);
    this.moveAir();
    if (this.grounded) { this.homing = 0; this.onLand(); }
    else if (this.wall) this.homing = 0;
  }

  updatePound() {
    this.pound++;
    if (this.pound < 12) { this.vy += 0.25; this.vx *= 0.8; }
    else { this.vy = this.P.poundSpeed; this.vx = 0; if (this.w.frame % 2 === 0) this.w.effect('ghost', this.x, this.y); }
    this.moveAirAndRails();
  }

  /** Knock upward after hitting something from above, refreshing air moves. */
  bounce(power = this.P.poundBounce) {
    this.homing = 0; this.target = null; this.dashTime = 0; this.dashUsed = false; this.doubleUsed = false; this.pound = 0;
    if (this.grounded) return;
    if (this.board) { this.vy = Math.max(this.vy * this.lift, 5) * this.lift; return; } // a ride hops on
    this.vy = power * this.lift; this.vx = clamp(this.vx, -9, 9);
    this.jumping = false;
    this.setBall(true);
  }

  onLand() {
    const pounded = this.pound > 12; this.drift = 0; this.scramble = 0;
    this.pound = 0; this.dashTime = 0; this.homing = 0; this.jumping = false; this.tumble = false; this.launched = 0; this.wallSlide = 0; this.wallDir = 0;
    // a board trick that ends on landing keeps the board
    this.trick = 0;
    this.ball = false;
    if (this.hasRoom(this.P.bodyHeight)) this.setHeight(this.P.bodyHeight);
    else { this.ball = true; this.setHeight(this.P.ballHeight); }
    if (pounded) {
      this.landT = 16; this.poundLand = this.w.frame;
      this.w.effect('quake', this.x, this.y + this.hr); this.w.shake(7);
      this.w.shockwave(this.x, this.y + this.hr, 70);
    } else if (this.landSpeed > 5) { this.landT = Math.abs(this.gsp) < 2 ? 10 : 0; this.w.effect('land', this.x, this.y + this.hr); }
  }

  // ---- rails -------------------------------------------------------------------

  catchRail(x0, feet0) {
    if (this.vy < 0 || this.pound || this.railDrop > this.w.frame || this.mir < 0) return; // rails only hold from above
    const feet = this.y + this.hr;
    for (const r of this.w.rails) {
      if (this.x < r.x0 - 12 || this.x > r.x1 + 12 || feet < r.y0 - 12 || feet0 > r.y1 + 12) continue;
      for (const s of r.segs) {
        const lo = Math.min(s.x1, s.x2), hi = Math.max(s.x1, s.x2);
        if (this.x < lo - 0.5 || this.x > hi + 0.5 || hi - lo < 0.5) continue;
        const yAt = (x) => s.y1 + ((clamp(x, lo, hi) - s.x1) / (s.x2 - s.x1)) * (s.y2 - s.y1);
        if (feet0 > yAt(x0) + 10 || feet < yAt(this.x) - 1) continue;
        let v = this.vx * s.tx + this.vy * s.ty;
        const dir = Math.abs(v) > 0.6 ? Math.sign(v) : this.facing;
        v = dir * Math.max(Math.abs(v), Math.abs(this.vx), this.P.grindMin); // landing never costs speed
        this.mode = 'grind'; this.rail = r; this.railS = s.along + ((this.x - s.x1) / (s.x2 - s.x1)) * s.len;
        this.gsp = v; this.ball = false; this.dashTime = 0; this.homing = 0; this.jumping = false; this.tumble = false; this.launched = 0; this.doubleUsed = false; this.dashUsed = false; this.chain = 0;
        this.hr = this.P.bodyHeight; this.wallSlide = 0; this.trick = 0;
        this.placeOnRail();
        this.w.effect('spark', this.x, this.y + this.hr, { snd: 'raillock' });
        return;
      }
    }
  }

  placeOnRail() {
    const r = this.rail;
    let lo = 0, hi = r.segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r.segs[m].along <= this.railS) lo = m; else hi = m - 1; }
    const s = r.segs[lo], u = (this.railS - s.along) / s.len;
    this.angle = wrapAngle(s.a1 + (s.a2 - s.a1) * u);
    this.x = s.x1 + s.tx * u * s.len + Math.sin(this.angle) * this.hr;
    this.y = s.y1 + s.ty * u * s.len - Math.cos(this.angle) * this.hr;
  }

  updateGrind(pad) {
    const P = this.P;
    this.crouching = pad.held(BTN.DOWN);
    const sin = Math.sin(this.angle);
    this.gsp += sin * P.grindSlope * (this.crouching ? 1.6 : 1);
    // powered rails: they pull you along, even uphill
    if (Math.abs(this.gsp) < P.grindMin) this.gsp = approach(this.gsp, (pad.x || this.facing) * P.grindMin, 0.3 + Math.abs(sin) * P.grindSlope);
    this.gsp = clamp(this.gsp, -P.grindMax, P.grindMax);
    if (Math.abs(this.gsp) > 0.3) this.facing = Math.sign(this.gsp);
    if (this.buffer > 0) {
      const drop = this.crouching && pad.pressed(BTN.JUMP);
      this.mode = 'free'; this.grounded = true;
      if (drop) { this.leaveGround(); this.buffer = 0; this.railDrop = this.w.frame + 14; }
      else { this.jump(); this.railDrop = this.w.frame + 8; }
      this.rail = null;
      return;
    }
    this.railS += this.gsp;
    if (this.w.frame % 2 === 0) this.w.effect('spark', this.x - Math.sin(this.angle) * this.hr, this.y + Math.cos(this.angle) * this.hr, { dir: -this.facing });
    if (this.railS < 0 || this.railS > this.rail.len) {
      const over = this.railS < 0;
      this.railS = over ? 0 : this.rail.len;
      this.placeOnRail();
      this.mode = 'free'; this.grounded = true; this.leaveGround(); this.rail = null; this.railDrop = this.w.frame + 10;
      this.doubleUsed = false; this.dashUsed = false;
      if (this.vy < -4) this.tumble = !this.board;
      return;
    }
    this.placeOnRail();
  }

  // ---- outside forces -------------------------------------------------------------

  /** Springs, launchers, boss knockback: replaces velocity. */
  launch(vx, vy, { lock = 0, keepX = false } = {}) {
    if (this.mode !== 'free' && this.mode !== 'grind') return;
    this.mode = 'free'; this.rail = null; this.grounded = true; this.leaveGround();
    this.vx = keepX ? this.vx : vx; this.vy = vy; this.lock = lock; this.launched = 40;
    this.drift = 0; this.scramble = 0; this.pound = 0; this.homing = 0; this.dashTime = 0; this.jumping = false; this.doubleUsed = false; this.dashUsed = false; this.tumble = false; this.charge = -1; this.buffer = 0; this.coyote = 0; this.trick = 0;
    if (!this.board) this.setBall(false);
    if (vx && !keepX) this.facing = Math.sign(vx);
  }

  /** Off a guard: a small hop back, and he can go on almost at once. far: thrown well clear and dizzy for longer, because it was a boss and it keeps coming. */
  repel(dir, far = false) {
    if (this.mode !== 'free') return;
    this.stun = this.lock = far ? 26 : 11; this.invuln = Math.max(this.invuln, far ? 60 : 36); this.homing = 0; this.target = null; this.dashTime = 0; this.pound = 0; this.slash = 0; this.spin = 0; this.charge = -1; this.jumping = false; this.buffer = 0;
    this.grounded = true; this.leaveGround(); this.setBall(false);
    this.vx = dir * (far ? 8 : 1.9); this.vy = (far ? 6.4 : 3.2) * this.lift; this.launched = far ? 30 : 16; this.doubleUsed = false; this.dashUsed = false; this.w.shake(far ? 4 : 2);
  }

  /** Another player got him: off his feet, and dizzy for n frames. */
  knock(dir, n) {
    if (this.mode !== 'free' && this.mode !== 'grind') return;
    this.launch(dir * 4.2, -5.4 * this.grav); this.stun = this.lock = n; this.slash = 0; this.spin = 0; this.launched = 20; this.w.shake(4); this.w.effect('hit', this.x, this.y, { snd: 'clang' });
  }

  boost(dir, power) {
    if (this.mode !== 'free') return;
    this.facing = dir;
    if (this.grounded) this.gsp = dir * Math.max(Math.abs(this.gsp), power);
    else this.vx = dir * Math.max(Math.abs(this.vx), power);
    this.lock = Math.max(this.lock, 10); this.charge = -1;
  }

  /** steed: a strider, the running bird of the wilds. It runs like a board and flaps instead of doing tricks. */
  mountBoard(steed = false, sled = false) {
    if (this.board) return;
    this.steed = steed; this.sled = sled; this.drift = 0; this.board = true; this.ball = false; this.charge = -1;
    if (this.hasRoom(this.P.bodyHeight)) this.setHeight(this.P.bodyHeight);
    this.w.effect('ring', this.x, this.y + this.hr, { snd: steed ? 'squawk' : sled ? 'sled' : 'board' });
  }

  bail() {
    if (!this.board) return;
    this.board = false; this.trick = 0; this.spin = 0;
    this.w.effect(this.steed ? 'steedlost' : this.sled ? 'sledlost' : 'boardlost', this.x, this.y + this.hr, { dir: this.facing }); this.steed = this.sled = false;
  }

  hurt(fromX, opts = {}) {
    if (this.mode === 'dead' || this.mode === 'win' || this.mode === 'fly' || this.mode === 'held' && !opts.kill || this.w.god) return false;
    if (!opts.kill && (this.invuln > 0 || this.overdrive > 0 || this.mode === 'hurt')) return false;
    if (opts.kill || (!this.shield && this.volts <= 0)) { this.die(); return true; }
    if (this.shield) { this.shield = false; this.w.effect('shieldbreak', this.x, this.y); }
    else { this.w.scatterVolts(this.x, this.y, this.volts); this.volts = 0; this.w.sound('scatter', this.x, this.y); }
    const dir = this.x < fromX ? -1 : 1;
    this.bail();
    this.mode = 'free'; this.rail = null; this.grounded = true; this.leaveGround(); this.setBall(false);
    this.mode = 'hurt'; this.vx = dir * this.P.hurtX; this.vy = this.P.hurtY * this.lift;
    this.pound = this.homing = this.dashTime = this.slash = this.spin = this.stun = this.scramble = 0; this.charge = -1; this.launched = 0; this.tumble = false; this.jumping = false; this.updraft = 0; this.drift = 0;
    this.w.stats.hits++;
    this.w.shake(6); this.w.effect('hit', this.x, this.y, { snd: 'hurt' });
    return true;
  }

  die() {
    if (this.mode === 'dead') return;
    this.bail();
    this.mode = 'dead'; this.hang = null; this.drift = 0; this.deadT = 0; this.grounded = false; this.rail = null; this.angle = 0; this.ball = false; this.charge = -1;
    this.vx = 0; this.vy = 8.5 * this.lift; this.shield = false; this.overdrive = 0; this.slash = 0;
    this.w.stats.deaths++; this.w.effect('hit', this.x, this.y, { snd: 'die' }); this.w.event('death', this.x, this.y);
  }

  updateDead() {
    this.deadT++;
    if (this.deadT > 14) { this.vy = Math.min(this.vy + this.P.gravity, 14); this.y += this.vy; }
    if (this.deadT > 85) this.w.respawn();
  }

  win() {
    if (this.mode === 'win') return;
    this.bail();
    if (this.mode === 'grind') { this.grounded = true; this.leaveGround(); }
    this.mode = 'win'; this.drift = 0; this.winT = 0; this.rail = null; this.charge = -1; this.pound = this.homing = this.dashTime = 0; this.setBall(false);
  }

  updateWin() {
    this.winT++;
    if (this.grounded) { this.gsp = approach(this.gsp, 0, 0.35); this.moveGround(); }
    else { this.vx *= 0.96; this.vy = Math.min(this.vy + this.P.gravity, this.P.maxFall); this.moveAir(); }
  }

  updateFly(pad) {
    const v = pad.held(BTN.ACTION) ? 30 : 12;
    this.x += pad.x * v;
    this.y += ((pad.held(BTN.DOWN) ? 1 : 0) - (pad.held(BTN.UP) ? 1 : 0)) * v * this.mir;
    this.grounded = false; this.vx = this.vy = this.gsp = 0;
  }

  // ---- presentation state -------------------------------------------------------------

  animate(pad) {
    const st = this.pickState(pad);
    this.anim.set(st, this.w.frame);
    this.anim.update(this.gsp);
    const target = this.grounded || this.mode === 'grind' ? this.angle : this.hang ? this.hangAngle : 0;
    const flat = this.mode !== 'grind' && Math.abs(target) < 0.12 ? 0 : target;
    this.visAngle = wrapAngle(lerpAngle(this.visAngle, flat, this.grounded || this.mode === 'grind' ? 0.45 : 0.12));
  }

  pickState(pad) {
    const sp = Math.abs(this.gsp), S = this.w.animData.speeds;
    if (this.mode === 'dead') return 'dead';
    if (this.mode === 'hurt' || (this.stun > 0 && !this.board)) return 'hurt';
    if (this.mode === 'win') return this.grounded && sp < 0.5 ? 'victory' : this.grounded ? 'skid' : 'fall';
    if (this.mode === 'fly') return 'glide';
    if (this.mode === 'held') return this.hang ? 'swing' : 'roll';
    if (this.mode === 'grind') return this.steed ? 'ride' : this.board && !this.sled ? 'board_grind' : this.crouching ? 'grind_crouch' : 'grind';
    if (this.steed) return 'ride';
    if (this.sled) return !this.grounded ? (this.trick > 0 || this.spin > 0 ? 'tumble' : 'launch') : pad.held(BTN.DOWN) || Math.sin(this.angle) * this.facing > 0.4 ? 'grind_crouch' : 'grind';
    if (this.board) {
      if (this.spin > 0) return 'board_spin';
      if (!this.grounded) return this.trick > 0 ? 'board_flip' : 'board_jump';
      const along = Math.sin(this.angle) * this.facing;
      if (pad.held(BTN.DOWN)) return 'board_crouch';
      return along < -0.3 ? 'board_climb' : along > 0.3 ? 'board_descend' : 'board_ride';
    }
    if (!this.grounded) {
      this.idle = 0;
      if (this.homing > 0 || this.dashTime > 0) return 'air_dash';
      if (this.pound > 0) return this.pound < 12 ? 'jump' : 'pound';
      if (this.wallSlide) return 'wall_slide';
      if (this.kick && this.w.frame - this.kick < 16) return 'wall_jump';
      if (this.drift > 0) return 'dangle';
      if (this.swim > 0 && !this.ball) return Math.abs(this.vx) > 0.9 || pad.held(BTN.DOWN) ? 'swim' : 'tread';
      if (this.updraft > 0) return 'glide';
      if (this.ball) return this.doubleUsed ? 'double_jump' : 'jump';
      if (this.vy < 0) return this.tumble ? 'tumble' : 'launch';
      return this.tumble && this.vy < 6 ? 'tumble' : 'fall';
    }
    if (this.charge >= 0) return 'spindash';
    if (this.ball) return 'roll';
    if (this.slash > 0) { this.idle = 0; return 'slash'; }
    if (this.turnT > 0 && !this.skidding) return 'turn';
    if (this.landT > 0 && sp < 2) return this.poundLand && this.w.frame - this.poundLand < 17 ? 'pound_land' : 'land';
    if (this.skidding) return 'skid';
    if (this.pushing && pad.x === this.pushing) return 'push';
    if (sp < 0.12 || (sp < 1 && !pad.x)) {
      if (pad.held(BTN.DOWN)) { this.idle = 0; return 'crouch'; }
      if (pad.held(BTN.UP)) { this.idle = 0; return 'look_up'; }
      if (this.balance && Math.abs(this.angle) < 0.2) return 'teeter';
      const t = ++this.idle;
      return t > 960 ? 'sleep' : t > 540 && t < 640 ? 'idle_check' : t > 240 && t < 440 ? 'idle_bored' : 'idle';
    }
    this.idle = 0;
    return sp >= S.sprint ? 'sprint' : sp >= S.run ? 'run' : sp >= S.jog ? 'jog' : 'walk';
  }
}
