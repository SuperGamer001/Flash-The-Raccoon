// Frame playback, driven entirely by data/animations.json.
// The game asks for a STATE ("run"); the data decides which ANIMATION that shows.

/** Every state the player code can ask for. The Animation Lab lists these. */
export const STATE_INFO = {
  idle: 'Standing still', idle_bored: 'Standing still for 4 seconds', idle_check: 'Standing still for 9 seconds',
  sleep: 'Standing still for 16 seconds', look_up: 'Holding up while standing', crouch: 'Holding down while standing',
  walk: 'Ground speed below "jog"', jog: 'Ground speed above "jog"', run: 'Ground speed above "run"', sprint: 'Ground speed above "sprint"',
  skid: 'Holding against high ground speed', turn: 'Turning around at low speed', push: 'Walking into a wall', teeter: 'Standing on a ledge',
  land: 'Just touched down', spindash: 'Charging a spin dash', roll: 'Rolling on the ground', slash: 'Staff attack on the ground',
  jump: 'Airborne in a ball', double_jump: 'Second jump', fall: 'Falling', launch: 'Rising from a spring', tumble: 'Thrown from a ramp at speed',
  glide: 'Riding an updraft', air_dash: 'Air dash or homing dash', pound: 'Ground pound, dropping', pound_land: 'Ground pound, impact',
  wall_slide: 'Sliding down a wall', wall_jump: 'Kicking off a wall', grind: 'Grinding a rail', grind_crouch: 'Crouched on a rail',
  board_ride: 'Hoverboard, cruising', board_crouch: 'Hoverboard, crouched', board_climb: 'Hoverboard, uphill', board_descend: 'Hoverboard, downhill',
  board_jump: 'Hoverboard, airborne', board_flip: 'Hoverboard trick', board_spin: 'Hoverboard attack', board_grind: 'Hoverboard on a rail',
  hurt: 'Knocked back', dead: 'Knocked out', get_up: 'Recovering', victory: 'Reached the goal',
};

export class Animator {
  constructor(data) { this.data = data; this.state = 'idle'; this.anim = 'idle'; this.i = 0; this.t = 0; this.done = false; this.log = []; }

  set(state, frame = 0) {
    if (state === this.state) return;
    this.log.push({ from: this.state, to: state, frame });
    if (this.log.length > 40) this.log.shift();
    this.state = state;
    const anim = (this.data.states[state] ?? this.data.states.idle).anim;
    // gaits share a stride, so changing speed must not restart the legs
    const gait = GAITS.has(state) && GAITS.has(this.prevState);
    this.prevState = state;
    if (anim === this.anim) return;
    this.anim = anim;
    const n = this.def.frames.length;
    if (gait) this.i %= n; else this.i = 0;
    this.t = 0; this.done = false;
  }

  get def() { return this.data.animations[this.anim] ?? this.data.animations.idle; }

  update(speed = 0) {
    const d = this.def, s = this.data.states[this.state];
    let adv = 1;
    if (s?.rate) adv = Math.min(4, Math.max(0.35, Math.abs(speed) / s.rate));
    this.t += adv;
    for (let guard = 0; guard < 8; guard++) {
      const hold = Array.isArray(d.ticks) ? d.ticks[this.i] ?? 4 : d.ticks;
      if (this.t < hold) break;
      this.t -= hold;
      if (this.i + 1 < d.frames.length) this.i++;
      else if (d.loop) this.i = Math.min(d.loopFrom ?? 0, d.frames.length - 1);
      else if (d.loopFrom != null) this.i = Math.min(d.loopFrom, d.frames.length - 1);
      else { this.t = 0; this.done = true; break; }
    }
    if (this.i >= d.frames.length) this.i = 0;
  }

  /** Some poses are drawn facing backwards on the sheet. */
  get flip() { return !!this.data.states[this.state]?.flip; }
  get cell() { return this.def.frames[this.i] ?? 0; }
  get offset() {
    const d = this.def, o = d.offset ?? ZERO, f = d.offsets?.[this.i] ?? ZERO;
    return [o[0] + f[0], o[1] + f[1]];
  }
}
const ZERO = [0, 0];
const GAITS = new Set(['walk', 'jog', 'run', 'sprint']);

/** Problems a human would want to know about. Used by the CLI and the Animation Lab. */
export function validateAnimations(data) {
  const out = [], max = data.sheet.cols * data.sheet.rows;
  for (const [k, a] of Object.entries(data.animations)) {
    if (!a.frames?.length) out.push(`animation "${k}" has no frames`);
    else if (a.frames.some((f) => !(f >= 0 && f < max))) out.push(`animation "${k}" uses a cell outside the sheet`);
    if (Array.isArray(a.ticks) ? a.ticks.length !== a.frames.length || a.ticks.some((t) => !(t > 0)) : !(a.ticks > 0)) out.push(`animation "${k}" has bad timing`);
    if (a.loopFrom != null && a.loopFrom >= a.frames.length) out.push(`animation "${k}" loops from a frame it does not have`);
  }
  for (const s of Object.keys(STATE_INFO)) {
    if (!data.states[s]) out.push(`state "${s}" is not mapped`);
    else if (!data.animations[data.states[s].anim]) out.push(`state "${s}" points at missing animation "${data.states[s].anim}"`);
  }
  for (const s of Object.keys(data.states)) if (!STATE_INFO[s]) out.push(`state "${s}" is never used by the game`);
  return out;
}
