// F1 panel: live state, slow motion, cheats and physics tuning.
import { h } from './dom.js';
import { roleOf } from '../game/entities.js';

const GROUPS = {
  Running: ['accel', 'decel', 'friction', 'topSpeed', 'maxGroundSpeed'], Slopes: ['slope', 'climbSpeed', 'slopeRollUp', 'slopeRollDown', 'rollFriction', 'rollDecel', 'slipSpeed', 'slipLockFrames'],
  Air: ['gravity', 'airAccel', 'airDrag', 'maxFall', 'jump', 'jumpCut', 'doubleJump', 'coyoteFrames', 'jumpBufferFrames'],
  Moves: ['dashSpeed', 'dashFrames', 'homingRange', 'homingAngle', 'homingSpeed', 'spinDashBase', 'spinDashPerCharge', 'spinDashMaxCharge', 'poundSpeed', 'wallSlideSpeed', 'wallJumpX', 'wallJumpY'],
  'Rails and board': ['grindMin', 'grindSlope', 'grindMax', 'boardThrust', 'boardCruise', 'boardJump'],
};

export class DevPanel {
  constructor(app, el) { this.app = app; this.el = el; this.on = false; }

  toggle(on) { this.on = on; this.el.hidden = !on; if (on) this.build(); }

  build() {
    const a = this.app, btn = (t, fn, title) => h('button', { onclick: (e) => { fn(); e.target.blur(); this.refresh(); }, title }, t);
    this.info = h('pre.info'); this.speedEl = h('span'); this.logEl = h('pre.log');
    const saved = structuredClone(a.physics);
    const field = (k) => { const v = a.physics[k], out = h('input', { type: 'number', step: 'any', value: v }), r = h('input', { type: 'range', min: 0, max: v * 2 || 1, step: v > 20 ? 1 : v / 100 || 0.01, value: v }); const set = (x) => { if (!Number.isFinite(x)) return; a.physics[k] = x; a.tuned = true; }; r.oninput = () => { set(+r.value); out.value = +(+r.value).toFixed(4); }; out.onchange = () => { set(+out.value); r.value = out.value; }; return h('label.tune', h('span', k), r, out); };
    this.el.replaceChildren(
      h('header', h('b', 'Dev panel'), h('span.dim', 'F1 closes')),
      this.info,
      h('div.row', btn('Pause (P)', () => { a.paused = !a.paused; }), btn('Step (.)', () => { a.paused = true; a.stepOnce = true; }), btn('Slower ([)', () => { a.speed = Math.max(0.1, a.speed / 2); }), btn('Faster (])', () => { a.speed = Math.min(2, a.speed * 2); }), this.speedEl),
      h('div.row', btn('Invincible (G)', () => a.dev({ type: 'god', on: !a.world?.god })), btn('Fly (V)', () => a.dev({ type: 'fly', on: a.world?.player.mode !== 'fly' })), btn('Flip gravity', () => a.dev({ type: 'gravity' })), ...['volts', 'shield', 'overdrive', 'board'].map((i) => btn('+' + i, () => a.dev({ type: 'give', item: i })))),
      h('div.row', h('select', { onchange: (e) => { const [x, y] = e.target.value.split(',').map(Number); if (Number.isFinite(x)) a.dev({ type: 'teleport', x, y: y - 32 }); e.target.selectedIndex = 0; e.target.blur(); } }, h('option', 'Teleport to checkpoint'), (a.world?.level.entities ?? []).filter((e) => ['checkpoint', 'goal'].includes(roleOf(e.type))).map((e) => h('option', { value: `${e.x},${e.y}` }, `${roleOf(e.type)} at ${e.x}`))), btn('Capture (F9)', () => a.capture(), 'Save inputs, state and a screenshot to captures/')),
      h('details', { open: true }, h('summary', 'Animation transitions'), this.logEl),
      h('details', h('summary', 'Physics tuning'), h('div.row', btn('Save to data/physics.json', async () => { if (await a.save('data/physics.json', JSON.stringify(a.physics, null, 2) + '\n')) { a.stock = JSON.stringify(a.physics); a.toast('Physics saved'); } }), btn('Undo changes', () => { Object.assign(a.physics, saved); this.build(); })), ...Object.entries(GROUPS).map(([g, ks]) => h('div', h('h4', g), ks.map(field)))),
    );
    this.refresh();
  }

  refresh() {
    if (!this.on || !this.info) return;
    const a = this.app, w = a.world, p = w?.player;
    this.speedEl.textContent = `${a.paused ? 'paused, ' : ''}${a.speed}x`;
    if (!p) { this.info.textContent = 'Start a level to see live state.'; return; }
    const f = (v, n = 2) => v.toFixed(n).padStart(7);
    this.info.textContent = `pos   ${f(p.x, 1)} ${f(p.y, 1)}   frame ${w.frame}\nground speed ${f(p.gsp)}   angle ${f(p.angle * 57.2958, 0)}\nvelocity     ${f(p.vx)} ${f(p.vy)}\nmode  ${p.mode}  ${p.grounded ? 'ground' : 'air'}  layer ${p.layer === 1 ? 'A' : 'B'}${p.ball ? '  ball' : ''}${p.board ? '  board' : ''}${p.grav < 0 ? '  falls up' : ''}\nstate ${p.anim.state}  ->  ${p.anim.anim} [${p.anim.i + 1}/${p.anim.def.frames.length}]\n${w.god ? 'INVINCIBLE  ' : ''}${p.unstuckCount ? `unstuck ${p.unstuckCount}x  ` : ''}corruption ${(w.corruption * 100).toFixed(0)}%  entities ${w.entities.length}`;
    this.logEl.textContent = p.anim.log.slice(-9).reverse().map((l) => `${String(l.frame).padStart(6)}  ${l.from} -> ${l.to}`).join('\n');
  }
}
