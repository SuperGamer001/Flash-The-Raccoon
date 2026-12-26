// Generates data/levels/level3.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level3.mjs --force
import fs from 'node:fs';
import { Course } from './course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level3.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level3.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new Course({ name: 'LODESTONE', subtitle: 'THE CITY BELOW THE CITY', killY: 5600, start: { x: 200, y: 1460 }, seed: 77, music: 'anchor', restore: 0.06, par: 340 });
const G = JSON.parse(fs.readFileSync(new URL('../data/physics.json', import.meta.url))).gravity, H = 300; // H: from a floor to the ceiling above it
const over = c.over; over.props = ['lamp', 'antenna', 'house', 'lamp', 'column', 'antenna', 'house'];
let t, r, x, y;

/** Where a throw is after n frames, seen from the ring. */
const flight = (deg, v, n) => { const a = (deg * Math.PI) / 180; return [Math.sin(a) * v * n, -Math.cos(a) * v * n + (G * n * (n + 1)) / 2]; };
/** Where it comes down on ground `drop` below the ring. */
const landing = (deg, v, drop) => { let n = 4; while (flight(deg, v, n)[1] < drop - 29 || flight(deg, v, n + 1)[1] < flight(deg, v, n)[1]) n++; return flight(deg, v, n)[0]; };
/** A chain of dash rings: [angle, power, frames until the next one]. Volts mark the way. Returns where the last throw is after its frames. */
function rings(rx, ry, shots) {
  for (const [deg, v, n] of shots) {
    c.add('hoop', rx, ry, { angle: deg, power: v });
    for (let k = 7; k < n - 4; k += 5) { const [dx, dy] = flight(deg, v, k); c.add('volts', rx + dx, ry + dy, { count: 1 }); }
    const [dx, dy] = flight(deg, v, n); rx += dx; ry += dy;
  }
  return [rx, ry];
}
/** The way back up for whoever falls into a gap: a lower deck that ends in a spring and a wall. Works on `over` too. */
function deck(C, gx, gy, gap, rise, drop, fill = () => {}) {
  const top = gy + rise, w = gap - 124, d = C.island(gx + 60, gy + drop);
  d.flat(w * 0.45); fill(d, 0); d.flat(w * 0.55); fill(d, 1);
  d.put('spring', -40, 0, { power: Math.ceil(2 * Math.sqrt(2 * G * (drop - rise + 260))) / 2 }).volt(6, { dx: -w * 0.8 }).end({ depth: 110, flatBottom: C === over, decor: C !== over });
  C.block(gx + gap - 64, top + 20, 64, gy + drop - top + 90, { style: 'station' });
}
/** From the end of the last island to the next by dash ring, with a deck below. The next island starts where the last throw comes down. */
function cross(rx, ry, shots, rise, drop, fill) {
  const { x: gx, y: gy } = c, [ex, ey] = rings(rx, ry, shots), [deg, v] = shots.at(-1), gap = Math.round(ex + landing(deg, v, gy + rise - ey) - gx - 190);
  deck(c, gx, gy, gap, rise, drop, fill); c.x += gap; c.y += rise;
}
/** A gravity gate that fills the passage between floor and ceiling. */
const gate = (gx, floor, right = 'up', h = H) => c.add('flip', gx, floor - h / 2, { height: h, right, left: right === 'up' ? 'down' : 'up' });
/** Start a run along a ceiling `h` above the end of the last island. The gate stands `back` before its edge. */
function up(back = 180, h = H) { gate(c.x - back, c.y, 'up', h); return over.island(c.x - back - 130, -(c.y - h)); }
/** Finish a ceiling: a gate back down, and an island that already lies underneath. */
function down(ceil, h = H, opts = {}) { const floor = -ceil.y + h; gate(ceil.x - 150, floor, 'down', h); return c.island(ceil.x - 460, floor, { main: true, ...opts }); }
const roof = { depth: 120, flatBottom: true };
/** Colour wall with the switch that opens it: one to jump into, one at the foot of the wall. */
const wall = (d, color, { h = 200 } = {}) => { const sets = color === 'cyan' ? 'amber' : 'cyan'; return d.put('toggle', -330, -96, { sets }).put('toggle', -76, -44, { sets }).put('colorblock', 0, -h, { width: 48, height: h, color }); };

// ======================================================= ZONE 1: ANCHOR YARDS
c.zone(0, 'foundry', 0.13, 'ANCHOR YARDS', { props: ['crate', 'antenna', 'pipe', 'house', 'lamp', 'bollard', 'crate', 'billboard'] });
t = c.island(0, 1500, { main: true });
t.flat(320).put('sign', 0, 0, { text: 'THE ANCHORS HOLD THE CITY UP. NOW THEY PULL IT APART' }).flat(420).volt(7, { dx: -320 }).ease(380, 110).flat(300).put('skitter', -120, -20).ease(420, -180).flat(260).put('capsule', -120, 0, { item: 'volts' })
  .ease(560, 260).flat(220).loop(190, { boost: 16 }).flat(140).put('skitter', -60, -20).ease(380, -150).flat(300).put('sign', -200, 0, { text: 'DASH RINGS THROW YOU THE WAY THEY POINT' }).flat(160).end({ depth: 200 }).trail(1500, 2040);
c.bridge([[1260, 1330], [1420, 1300, 1], [1840, 1300, 1], [2020, 1340]]); c.add('volts', 1340, 1276, { count: 14, gap: 42 }); c.add('gazer', 1640, 1180, { range: 90 }); c.add('capsule', 1900, 1312, { item: 'shield' });
// first ring
({ x, y } = c);
cross(x + 46, y - 36, [[55, 15, 0]], -40, 320, (d, i) => (i ? 0 : d.put('skitter', -80, -20)));
t = c.next(0, 0);
t.flat(520).put('checkpoint', -200, 0).ease(460, 210).flat(240).put('urchin', -90, -20).put('booster', -200, 0, { power: 16 }).loop(170, { boost: 17 }).loop(230, { boost: 19 }).flat(140).ease(420, -170).flat(260).put('gazer', -160, -140).flat(120).end({ depth: 240 }).trail(560, 1180);
// three rings over the crane pit
({ x, y } = c);
cross(x + 46, y - 36, [[55, 15, 34], [70, 14, 34], [50, 16, 0]], -60, 380, (d, i) => (i ? d.put('spikes', -260, 0, { width: 80 }).put('capsule', -120, 0, { item: 'volts' }) : d.put('lancer', -160, -20))); c.add('ray', x + 700, y + 60, { range: 160 });
t = c.next(0, 0);
t.flat(560).put('checkpoint', -240, 0).ease(340, 120).flat(240).put('sign', -170, 0, { text: 'WATCH THE CRANES. RUN UNDER THEM WHEN THEY SWING AWAY' });
for (const p of [0, 0.35, 0.7]) t.flat(260).put('mace', -40, -210, { length: 160, swing: 70, period: 190, phase: p }).volt(3, { dx: -190 });
t.flat(200).put('skitter', -60, -20).ease(520, 260).flat(260).put('booster', -150, 0, { power: 17 }).end({ depth: 240 }).trail(1700, 2180);
// anchor tower: rings up the shaft to the high road, or straight on through the hall
({ x, y } = c);
t = c.next(0, 0); t.flat(300).put('sign', -180, 0, { text: 'JUMP INTO THE RING FOR THE HIGH ROAD' }).flat(220);
c.add('hoop', x + 420, y - 130, { angle: 0, power: 17 }); c.add('volts', x + 420, y - 180, { count: 6, gap: 40, angle: -90 }); c.add('hoop', x + 420, y - 470, { angle: 50, power: 14 });
t.flat(900).put('lancer', -620, -20).put('urchin', -300, -20).flat(520).put('turret', -260, -20).flat(200).loop(210, { boost: 19 }).flat(240).end({ depth: 210, flatBottom: true });
c.block(x + 760, y - 560, 1500, 330, { style: 'station' }); c.add('volts', x + 860, y - 592, { count: 10, gap: 44 }); c.add('skitter', x + 1400, y - 580); c.add('capsule', x + 1540, y - 560, { item: 'overdrive' }); c.add('booster', x + 1740, y - 560, { power: 17 }); c.add('volts', x + 1820, y - 592, { count: 8, gap: 44 });
for (const [d, dx] of [['antenna', 820], ['house', 1220], ['pipe', 1660], ['antenna', 2140]]) c.decor(d, x + dx, y - 560);
({ x, y } = c);
t = c.next(200, 60); t.flat(420).put('checkpoint', -260, 0).flat(260).put('sign', -200, 0, { text: 'A GRAVITY GATE. THE CEILING IS THE FLOOR NOW' }).flat(1500).end({ depth: 220, decor: false });
// first gravity gate: a closed hall, nothing can go wrong
({ x, y } = c);
gate(x - 1380, y); r = over.island(x - 1520, -(y - H)); r.flat(520).volt(5, { dx: -160 }).flat(320).put('skitter', -80, -20).flat(420).volt(6, { dx: -300 }).flat(180).end(roof); gate(x - 260, y, 'down');
t = c.next(0, 0); t.flat(420).put('checkpoint', -120, 0).ease(460, 200).flat(200).loop(180, { boost: 17 }).flat(160).put('skitter', -80, -20).ease(400, -140).flat(420).end({ depth: 240 }).trail(450, 900);
// second: this time the floor ends
r = up(); r.flat(560).volt(6, { dx: -260 }).ease(420, 90).flat(200).put('urchin', -60, -20).ease(420, -90).flat(240).put('booster', -160, 0, { power: 14 }).flat(420).end(roof); r.trail(600, 960);
t = down(r); t.flat(760).put('checkpoint', -160, 0).flat(200).put('gazer', -60, -140).ease(560, 260).flat(200).put('booster', -90, 0, { power: 18 }).loop(240, { boost: 20 }).flat(200).ease(420, -180).flat(300).put('lancer', -120, -20).flat(160).end({ depth: 260 }).trail(1000, 1500);
// anchor chain: a cable between the yards, rings at its end
({ x, y } = c);
c.rail([[x + 30, y - 30], [x + 140, y - 24, 1], [x + 620, y + 150, 1], [x + 1060, y + 40, 1], [x + 1520, y + 160, 1], [x + 1960, y - 10, 1], [x + 2080, y - 24]]);
c.add('volts', x + 250, y - 4, { count: 7, gap: 44, angle: 21 }); c.add('volts', x + 1140, y + 34, { count: 6, gap: 44, angle: 16 }); c.add('magnet', x + 860, y - 90, { range: 40 }); c.add('gazer', x + 1480, y + 10, { range: 60 });
rings(x + 2150, y - 60, [[60, 14, 34]]);
deck(c, x, y, 2560, -30, 500, (d, i) => (i ? d.put('mace', -500, -170, { length: 120, arms: 2, period: 260 }).put('capsule', -240, 0, { item: 'shield' }) : d.put('skitter', -300, -20).put('lancer', -60, -20)));
t = c.next(2560, -30);
t.flat(640).put('checkpoint', -330, 0).ease(700, 330).flat(200).put('booster', -110, 0, { power: 18 }).loop(200, { boost: 20 }).loop(260, { boost: 22 }).flat(200).put('urchin', -80, -20).ease(460, -200).flat(300).put('turret', -120, -20).flat(260).end({ depth: 270 }).trail(680, 1300);

// ======================================================= ZONE 2: THE UNDERSIDE
c.zone(c.x + 160, 'aurora', 0.15, 'THE UNDERSIDE', { music: 'underside', props: ['lamp', 'antenna', 'column', 'house', 'lamp', 'planter'] });
t = c.next(200, 40); t.flat(420).put('checkpoint', -280, 0).flat(420).end({ depth: 180 });
// the long hanging street
r = up(); r.flat(620).volt(7, { dx: -300 }).ease(520, 180).flat(160).put('booster', -100, 0, { power: 15 }).ease(520, -240).flat(200).put('skitter', -60, -20).ease(520, 200).flat(260).put('urchin', -80, -20).volt(4, { dx: -220 }).flat(220).put('booster', -120, 0, { power: 15 }).ease(440, -140).flat(420).end(roof); r.trail(680, 1200).trail(1500, 1960);
c.add('gazer', r.x0 + 1500, -r.y0 + 330, { range: 80 }); c.add('gazer', r.x0 + 2900, -r.y0 + 300, { range: 80 });
t = down(r); t.flat(820).put('checkpoint', -200, 0).put('capsule', -60, 0, { item: 'volts' }).flat(240).ease(420, -110).flat(300).put('lancer', -100, -20).flat(200).end({ depth: 200 });
// jumping while upside down: two gaps, a hanging deck above each
r = up(); r.flat(660).volt(5, { dx: -260 }).end(roof);
for (const [gap, rise] of [[230, -20], [270, 30]]) { const gx = r.x, gy = r.y; over.add('volts', gx + 30, gy - 90, { count: 5, gap: 44, arc: 40 }); deck(over, gx, gy, gap + 380, rise, 330); over.bridge([[gx + gap - 40, gy - 10 + rise], [gx + gap + 190, gy - 10 + rise]]); r = over.island(gx + gap + 380, gy + rise); r.flat(780).put('skitter', -300, -20).volt(4, { dx: -620 }).end(roof); }
r = over.island(r.x - 20, r.y); r.flat(460).end(roof);
t = down(r); t.flat(780).put('checkpoint', -160, 0).ease(620, 300).flat(180).put('booster', -90, 0, { power: 18 }).loop(210, { boost: 20 }).flat(160).put('booster', -80, 0, { power: 18 }).ease(520, -240).flat(400).put('gazer', -200, -140).end({ depth: 250 }).trail(820, 1340);
// slalom: floor, ceiling, floor, ceiling
({ x, y } = c);
t = c.next(0, 0); t.flat(3900).put('sign', -3820, 0, { text: 'UP AND DOWN ARE ONLY OPINIONS' }).end({ depth: 220, flatBottom: true, decor: false });
r = over.island(x + 200, -(y - H)); r.flat(3500).end(roof);
[['up', 330], ['down', 1010], ['up', 1690], ['down', 2370], ['up', 3050], ['down', 3560]].forEach(([to, dx]) => gate(x + dx, y, to));
c.add('spikes', x + 760, y, { width: 240 }); c.add('spikes', x + 2120, y, { width: 240 }); over.add('spikes', x + 1450, -(y - H), { width: 240 }); over.add('spikes', x + 2800, -(y - H), { width: 240 });
over.add('volts', x + 640, -(y - H) - 30, { count: 6, gap: 40 }); c.add('volts', x + 1330, y - 30, { count: 6, gap: 40 }); over.add('volts', x + 2010, -(y - H) - 30, { count: 6, gap: 40 }); c.add('volts', x + 2690, y - 30, { count: 6, gap: 40 }); c.add('gazer', x + 1250, y - 160, { range: 30, fire: 'no' }); c.add('gazer', x + 2620, y - 160, { range: 30, fire: 'no' });
t = c.next(0, 0); t.flat(460).put('checkpoint', -200, 0).ease(520, 240).flat(200).put('skitter', -80, -20).flat(200).put('booster', -120, 0, { power: 17 }).kicker(320, 26, 60).end({ depth: 240 }).trail(480, 900);
// high over the deep; magnet drones wait below and behind it
({ x, y } = c);
cross(x + 60, y - 60, [[60, 15, 36], [65, 15, 38], [55, 16, 0]], 60, 440, (d, i) => (i ? d.put('urchin', -260, -20).put('capsule', -120, 0, { item: 'shield' }) : d.put('skitter', -160, -20))); c.add('magnet', x + 560, y + 330, { range: 60 });
t = c.next(0, 0);
t.flat(620).put('checkpoint', -220, 0).put('magnet', 260, -170).put('lancer', -40, -20).ease(400, -140).flat(420).end({ depth: 220 });
// deep keel: a great bowl on the bottom of the biggest island, taken at full speed
r = up(); r.flat(560).put('booster', -120, 0, { power: 17 }).ease(760, 380).flat(200).put('booster', -110, 0, { power: 19 }).volt(6, { dx: -200 }).ease(760, -380).flat(160).ease(420, 150).flat(200).put('booster', -110, 0, { power: 17 }).ease(420, -150).flat(260).put('urchin', -60, -20).flat(500).end({ depth: 260, flatBottom: true }); r.trail(620, 1240);
for (const dx of [900, 1500, 2100, 2700]) c.decor('thruster', r.x0 + dx, -r.y0 - 330, { layer: 'back' });
t = down(r); t.flat(860).put('checkpoint', -220, 0).flat(260).put('gazer', -60, -140).ease(500, 220).flat(220).put('booster', -120, 0, { power: 18 }).loop(280, { boost: 22 }).flat(200).ease(420, -160).flat(300).put('lancer', -120, -20).end({ depth: 260 }).trail(1160, 1600);
// hanging gardens of cable: ride, then fall up off the end
({ x, y } = c);
c.rail([[x + 30, y - 30], [x + 140, y - 26, 1], [x + 560, y + 110, 1], [x + 1000, y - 10, 1], [x + 1460, y + 120, 1], [x + 1900, y - 50, 1], [x + 2010, y - 60]]); c.add('volts', x + 220, y - 30, { count: 7, gap: 42, angle: 19 }); c.add('volts', x + 1080, y - 16, { count: 7, gap: 42, angle: 16 }); c.add('ray', x + 760, y - 60, { range: 60 }); c.add('magnet', x + 1420, y - 60, { range: 30 });
deck(c, x, y, 2060, -50, 480, (d, i) => (i ? d.put('spikes', -300, 0, { width: 96 }).put('capsule', -160, 0, { item: 'volts' }) : d.put('skitter', -260, -20).put('urchin', -60, -20)));
t = c.next(2060, -50); t.flat(600).put('checkpoint', -300, 0).put('skitter', -80, -20).ease(620, 300).flat(200).loop(190, { boost: 20 }).loop(190, { boost: 20 }).flat(200).ease(460, -200).flat(420).end({ depth: 260 }).trail(640, 1160);

// ======================================================= ZONE 3: SWITCHWORKS
c.zone(c.x + 160, 'works', 0.18, 'SWITCHWORKS', { music: 'anchor', props: ['pipe', 'crate', 'turbine', 'antenna', 'crate', 'lamp', 'pipe'] });
t = c.next(200, 30);
t.flat(460).put('checkpoint', -300, 0).flat(420).put('sign', -340, 0, { text: 'SWITCHES TURN ONE COLOR ON AND THE OTHER OFF. HIT THEM WITH {ATTACK}' }).flat(420); wall(t, 'cyan'); t.flat(420).put('skitter', -160, -20).flat(420); wall(t, 'amber');
t.flat(360).put('capsule', -180, 0, { item: 'volts' }).ease(420, 150).flat(260).put('booster', -140, 0, { power: 16 }).flat(200).end({ depth: 230, flatBottom: true });
// amber steps over the first tank
({ x, y } = c);
c.add('toggle', x - 130, y - 110, { sets: 'amber' }); c.add('toggle', x + 60, y - 70, { sets: 'amber' });
for (let i = 0; i < 4; i++) c.add('colorblock', x + 190 + i * 230, y - 10 - (i % 2) * 40, { width: 136, color: 'amber' }), c.add('volts', x + 150 + i * 230, y - 42 - (i % 2) * 40, { count: 3, gap: 38 });
deck(c, x, y, 1000, -20, 330, (d, i) => (i ? d.put('capsule', -130, 0, { item: 'volts' }) : d.put('skitter', -100, -20)));
t = c.next(1000, -20); t.flat(560).put('checkpoint', -300, 0).put('gazer', -60, -140).flat(260).put('lancer', -60, -20).ease(380, 130).flat(320).end({ depth: 200 });
// swap in the air: cyan, amber, cyan
({ x, y } = c);
c.add('toggle', x - 110, y - 110, { sets: 'cyan' }); c.add('colorblock', x + 180, y - 10, { width: 170, color: 'cyan' }); c.add('toggle', x + 330, y - 90, { sets: 'amber' }); c.add('colorblock', x + 520, y - 40, { width: 190, color: 'amber' }); c.add('toggle', x + 680, y - 120, { sets: 'cyan' }); c.add('colorblock', x + 870, y - 60, { width: 190, color: 'cyan' });
c.add('volts', x + 140, y - 42, { count: 3, gap: 40 }); c.add('volts', x + 480, y - 72, { count: 3, gap: 40 }); c.add('volts', x + 830, y - 92, { count: 3, gap: 40 });
deck(c, x, y, 1080, -70, 340, (d, i) => (i ? 0 : d.put('urchin', -120, -20)));
t = c.next(1080, -70); t.flat(520).put('checkpoint', -330, 0).put('skitter', -80, -20).ease(520, 260).flat(200).loop(210, { boost: 19 }).flat(180).ease(380, -140).flat(320).put('sign', -220, 0, { text: 'WARP GATES KEEP YOUR SPEED. GO IN FAST' }).flat(420).put('booster', -260, 0, { power: 17 }).put('portal', -40, -46, { link: 1, angle: -90 }).flat(20).end({ depth: 230, decor: false }).trail(560, 1000);
c.block(c.x, c.y - 420, 90, 640, { style: 'station' });
// out of the wall on the other side
({ x, y } = c);
c.block(x + 640, y - 700, 90, 760, { style: 'station' });
t = c.island(x + 730, y - 260, { main: true }); t.flat(60).put('portal', 0, -46, { link: 1, angle: 90 }).flat(620).volt(7, { dx: -480 }).ease(420, 180).flat(240).put('booster', -140, 0, { power: 18 }).loop(230, { boost: 21 }).flat(240).put('checkpoint', -60, 0).flat(300).end({ depth: 260, decor: false }).trail(700, 1080);
// mace gallery
({ x, y } = c);
t = c.next(0, 0);
for (let i = 0; i < 4; i++) t.flat(400).put('mace', -120, -200 + (i % 2) * 20, { length: 150, arms: 2, period: 300, phase: i * 0.12 }).volt(3, { dx: -330 });
t.flat(280).put('turret', -100, -20).flat(200).end({ depth: 200, flatBottom: true, decor: false });
// the drop: fall down the shaft, leave sideways with everything you gathered
({ x, y } = c);
t = c.next(0, 0); t.flat(240).put('checkpoint', -160, 0).put('sign', -60, 0, { text: 'THE LONGER THE FALL, THE FASTER THE EXIT' }).end({ depth: 760, flatBottom: true, decor: false });
({ x, y } = c);
c.add('volts', x + 100, y + 60, { count: 12, gap: 46, angle: 90 }); c.block(x - 60, y + 700, 330, 90, { style: 'station' }); c.add('portal', x + 100, y + 660, { link: 2, angle: 0 }); c.block(x + 200, y - 420, 100, 1210, { style: 'station' });
c.block(x + 640, y + 100, 90, 420, { style: 'station' });
t = c.island(x + 730, y + 420, { main: true }); t.flat(60).put('portal', 0, -46, { link: 2, angle: 90 }).flat(420).put('booster', -60, 0, { power: 20 }).loop(200, {}).loop(280, { boost: 23 }).flat(220).put('checkpoint', -100, 0).ease(480, -220).flat(260).put('lancer', -80, -20).ease(480, -200).flat(400).end({ depth: 280 });
// upside down with colours: the ceiling has holes that only one colour fills
r = up(); r.flat(560).put('toggle', -200, -96, { sets: 'amber' }).put('toggle', -60, -44, { sets: 'amber' }).end(roof);
for (const [i, color] of ['amber', 'cyan', 'amber'].entries()) {
  const gx = r.x, gy = r.y, w = 260; c.add('colorblock', gx + w / 2, -gy - 48, { width: w, height: 48, color }); over.add('volts', gx + 60, gy - 30, { count: 4, gap: 44 });
  r = over.island(gx + w, gy); r.flat(620); if (i < 2) { const sets = i ? 'amber' : 'cyan'; r.put('toggle', -300, -96, { sets }).put('toggle', -70, -44, { sets }); } r.end(roof);
}
{ const x0 = r.x0 - 1760 - 300, x1 = r.x; const g = over.island(x0, r.y + 360); g.flat(x1 - x0).put('spring', -720, 0, { power: 20 }).put('spring', -1600, 0, { power: 20 }).end(roof); }
r = over.island(r.x - 20, r.y); r.flat(300).end(roof);
t = down(r); t.flat(780).put('checkpoint', -160, 0).put('capsule', -60, 0, { item: 'volts' }).ease(520, 260).flat(240).put('booster', -140, 0, { power: 18 }).loop(200, { boost: 20 }).loop(150, { boost: 18 }).flat(200).put('skitter', -80, -20).ease(420, -160).flat(420); wall(t, 'amber'); t.flat(360).end({ depth: 260 }).trail(820, 1260);
// ring and switch relay up to the magnet works
({ x, y } = c);
cross(x + 46, y - 36, [[45, 17, 34], [50, 17, 34], [60, 15, 0]], -320, 260, (d, i) => (i ? d.put('mace', -420, -200, { length: 120, arms: 1, period: 260 }).put('capsule', -140, 0, { item: 'overdrive' }) : d.put('skitter', -120, -20)));
t = c.next(0, 0);
t.flat(620).put('magnet', 340, -60).put('checkpoint', -240, 0).put('gazer', -60, -140).ease(820, 400).flat(200).put('booster', -110, 0, { power: 19 }).loop(270, { boost: 22 }).flat(200).put('urchin', -70, -20).ease(420, -160).flat(300).put('turret', -120, -20).flat(200).end({ depth: 280 }).trail(660, 1360);

// ======================================================= ZONE 4: THE LODESTONE
c.zone(c.x + 160, 'lodestone', 0.22, 'THE LODESTONE', { music: 'underside', props: ['column', 'antenna', 'arch', 'lamp', 'column', 'house'] });
t = c.next(200, 20); t.flat(480).put('checkpoint', -300, 0).put('capsule', -200, 0, { item: 'shield' }).flat(420).end({ depth: 200 });
// rings into a gravity gate: the arc turns over halfway
({ x, y } = c);
rings(x + 46, y - 36, [[70, 16, 26]]); r = over.island(x + 300, -(y - 360)); gate(x + 520, y + 100, 'up', 460); r.flat(1100).volt(7, { dx: -520 }).put('skitter', -120, -20).ease(460, 160).flat(200).put('booster', -120, 0, { power: 16 }).ease(460, -160).flat(560).end({ depth: 200, flatBottom: true }); r.trail(1140, 1500);
c.add('mace', x + 1240, y - 210, { length: 90, arms: 2, period: 220 });
deck(c, x, y, 560, 0, 300);
t = c.next(560, 0); t.flat(300).put('spring', -80, 0, { power: 12 }).end({ depth: 180 });
t = down(r, 360); t.flat(820).put('checkpoint', -200, 0).ease(500, 240).flat(220).put('booster', -130, 0, { power: 19 }).loop(240, { boost: 22 }).flat(200).ease(420, -170).flat(340).put('portal', -40, -46, { link: 3, angle: -90 }).flat(20).end({ depth: 260 }).trail(860, 1300);
c.block(c.x, c.y - 420, 90, 640, { style: 'station' });
// warp relay: three gates in one breath
({ x, y } = c);
[[3, 4, 620, -200, 900], [4, 5, 1900, 60, 900], [5, 0, 3180, -260, 900]].forEach(([from, to, dx, dy, w]) => {
  c.block(x + dx, y + dy - 340, 90, 560, { style: 'station' });
  t = c.island(x + dx + 90, y + dy, { main: true }); t.flat(60).put('portal', 0, -46, { link: from, angle: 90 }).volt(9, { dx: 120, gap: 60 }).flat(w - 200).put('booster', -300, 0, { power: 19 });
  if (to) { t.flat(140).put('portal', -40, -46, { link: to, angle: -90 }).end({ depth: 200, flatBottom: true, decor: false }); c.block(c.x, c.y - 340, 90, 560, { style: 'station' }); } else t.flat(300).put('checkpoint', -60, 0).ease(560, 260).flat(200).loop(200, { boost: 21 }).loop(200, { boost: 21 }).flat(220).ease(420, -180).flat(420).end({ depth: 260 });
});
// the last ceiling: everything at once
r = up(); r.flat(620).volt(6, { dx: -280 }).ease(560, 220).flat(200).put('booster', -120, 0, { power: 17 }).put('urchin', -10, -20).ease(560, -220).flat(260).put('toggle', -130, -96, { sets: 'amber' }).put('toggle', -40, -44, { sets: 'amber' }).end(roof); r.trail(660, 1180);
{ const gx = r.x, gy = r.y; c.add('colorblock', gx + 150, -gy - 48, { width: 300, height: 48, color: 'amber' }); over.add('volts', gx + 60, gy - 30, { count: 5, gap: 44 }); deck(over, gx, gy, 300, 0, 330); r = over.island(gx + 300, gy); r.flat(420).put('skitter', -120, -20).flat(420).end(roof); c.add('mace', gx + 760, -gy + 190, { length: 100, arms: 2, period: 260 }); }
t = down(r); t.flat(800).put('checkpoint', -180, 0).put('lancer', -20, -20).flat(200).ease(420, -140).flat(300).put('booster', -120, 0, { power: 18 }).kicker(320, 26, 60).end({ depth: 240 });
({ x, y } = c);
cross(x + 60, y - 60, [[45, 18, 36], [50, 18, 36], [45, 18, 36], [60, 15, 0]], -460, 200, (d, i) => (i ? d.put('capsule', -160, 0, { item: 'volts' }) : d.put('magnet', -200, -150))); c.add('ray', x + 1400, y - 560, { range: 60 });
t = c.next(0, 0);

// arena and gate
c.zone(t.x0 - 150, 'lodestone', 0.24, 'THE LODESTAR', { music: 'underside', props: ['column', 'lamp', 'antenna', 'arch'] });
t.flat(760).put('checkpoint', -330, 0).put('capsule', -200, 0, { item: 'shield' }).put('capsule', -130, 0, { item: 'volts' }).flat(620).put('lodestar', 0, 0, { width: 900, ceiling: 400 }).flat(720);
r = over.island(t.x - 720 - 700, -(t.y - 400)); r.flat(1400).end({ depth: 120, flatBottom: true });
t.flat(420).put('goal', -160, 0).flat(260).end({ depth: 320 });

// keep scenery clear of anything the player has to read or touch
const ents = c.level.entities, busy = ents.filter((e) => ['spikes', 'spring', 'booster', 'sign', 'checkpoint', 'capsule', 'goal', 'toggle', 'colorblock', 'portal', 'hoop', 'flip'].includes(e.type));
c.level.decor = c.level.decor.filter((d) => d.type === 'thruster' || !busy.some((e) => Math.abs(e.y - d.y) < (e.type === 'flip' ? 200 : 110) && Math.abs(e.x - d.x) < 66 + (e.width ?? 0) / 2));

fs.writeFileSync(OUT, formatLevel(c.level));
console.log(`level3: ${c.level.terrain.length} terrain, ${c.level.loops.length} loops, ${c.level.rails.length} rails, ${ents.length} entities, ${c.level.decor.length} decor, ends at x=${Math.round(c.x)}`);
for (const z of c.level.zones) console.log(`  ${z.x}  ${z.name}`);
