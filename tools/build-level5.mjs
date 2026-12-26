// Generates data/levels/level5.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level5.mjs --force
import fs from 'node:fs';
import { WildCourse, throwFor } from './wild-course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level5.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level5.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new WildCourse({ name: 'OVERLAND', subtitle: 'THE ROAD TO THE MOUNTAINS', killY: 9000, start: { x: 200, y: 1460 }, seed: 505, music: 'highlands', restore: 0.06, par: 340 });
let t, x, y;
const bolts = (px, py, n, o = {}) => c.add('volts', px, py, { count: n, gap: 42, ...o }), hill = (tr, k) => c.hillside(tr, k);
/** A cliff with a geyser at its foot. It blows for a while and rests for a while. The water reaches right up to the rock, so leaning on it is fine. */
const lift = (tr, height, o = {}) => tr.put('geyser', -62, 0, { width: 130, height: height + 130, power: 11, on: 130, off: 80, ...o }).volt(4, { dx: -62, dy: -110, angle: -90, gap: Math.max(40, Math.round((height - 60) / 4)) }).step(-height);
/** A cut in the rock with a geyser instead of a mushroom on its floor. */
const gorge = (gap, dy, depth, fill) => { const g = c.ravine(gap, dy, depth, fill, { mushroom: false }); c.add('geyser', g.x - 72, g.y, { width: 130, height: depth - dy + 130, power: 12, on: 130, off: 80 }); return g; };
c.land();

// ======================================================= ZONE 1: HIGH GRASS. The morning after, and the whole land ahead.
c.zone(0, 'meadow', 0.2, 'HIGH GRASS', { props: ['tallgrass', 'blooms', 'bush', 'oak', 'tallgrass', 'stone', 'sapling', 'blooms', 'fallenlog'] });
t = c.island(0, 1500, { main: true });
hill(t.flat(320).put('trailsign', 0, 0, { text: 'FOLLOW THE RIVER. IT COMES FROM THE MOUNTAINS' }).flat(440).volt(8, { dx: -330 }).ease(760, 320).flat(90).ease(520, -200).flat(300).put('boar', -80, -20).ease(980, 460).flat(120).ease(420, -130).flat(60).put('mushroom', -20, 0, { angle: 45, power: 19 }).end()).trail(800, 1480).trail(2420, 3360);
({ x, y } = c); bolts(x + 70, y - 170, 9, { arc: 90, gap: 54 }); c.ravine(760, 0, 300, (d) => d.put('thorns', -120, 0, { width: 128 }).put('toad', 40, -20));
t = c.next(0, 0);
hill(t.flat(520).put('campfire', -260, 0).put('trailsign', -130, 0, { text: 'WHERE THE GROUND MOVES THERE IS A MOLE. HIT IT WHEN IT COMES UP' }).flat(300).put('mole', -40, -20, { range: 60 }).ease(520, 190).flat(240).put('quillback', -120, -20).ease(480, -170).flat(420).put('pod', -240, 0, { item: 'volts' }).put('wasp', -60, -150).flat(300).put('wasp', -40, -190).end()).trail(900, 1300);
c.decor('hive', t.x - 420, t.y);
t = c.next(0, 0);
hill(t.flat(360).put('shellback', -100, -20).flat(360).put('rockwall', -80, 0).flat(260).put('rockwall', -80, 0).put('toad', 30, -20).flat(300).put('rockwall', -60, 0).put('pod', 60, 0, { item: 'overdrive' }).flat(200).end());
// wide steps down, each one a jump
t = c.next(0, 0); t.flat(200); for (let i = 0; i < 3; i++) { t.volt(5, { dx: 20, dy: -40, angle: 35, gap: 40 }).step(150).flat(460); if (i === 1) t.put('snapper', -160, -20); else t.put('boar', -120, -20); } t.end();

// ======================================================= ZONE 2: RIVER LANDS. More water than ground.
c.border('riverland', 0.22, 'RIVER LANDS', { music: 'wildwood', props: ['reeds', 'tallgrass', 'bush', 'fern', 'oak', 'stone', 'blooms', 'reeds', 'sapling'] });
t = c.next(0, 0);
hill(t.flat(300).put('campfire', -120, 0).ease(1200, 560).flat(140).ease(340, 220).flat(1500).ease(380, -240).flat(320).put('pod', -160, 0, { item: 'volts' }).end()).trail(340, 1400);
c.lake(t, t.x0 + 1600, t.x - 300, t.y + 40, {}); bolts(t.x0 + 2100, t.y - 6, 9, { gap: 60 }); bolts(t.x0 + 2900, t.y - 6, 6, { gap: 60 }); c.add('pike', t.x0 + 2780, t.y + 40, { height: 170, range: 140 });
// the deep lake: rafts and lily pads above, volts and rock arches below
t = c.next(0, 0);
hill(t.flat(300).put('trailsign', -160, 0, { text: 'PIKES LEAP WHERE THE WATER BUBBLES. DOWN DIVES' }).ease(320, 420).flat(2300).ease(320, -420).flat(360).put('campfire', -180, 0).end());
{ const X = t.x0 + 420, Y = t.y0 + 60; c.lake(t, t.x0 + 290, t.x - 340, Y);
  for (const [dx, type, o] of [[180, 'lilypad', {}], [420, 'lilypad', { width: 72 }], [700, 'raft', { width: 130, mode: 'x', range: 70, period: 260 }], [1010, 'lilypad', {}], [1500, 'lilypad', { width: 72 }], [1760, 'raft', { width: 130, mode: 'x', range: 80, period: 240, phase: 0.5 }], [2080, 'lilypad', {}], [2300, 'lilypad', { width: 72 }]]) c.add(type, X + dx, Y - 6, o);
  c.add('pike', X + 520, Y, { height: 200, range: 100, period: 180 }); c.add('pike', X + 1930, Y, { height: 210, range: -100, period: 160, offset: 60 });
  c.block(X + 1180, Y - 110, 170, 330, { style: 'cliff' }); c.block(X + 760, Y + 210, 260, 150, { style: 'cliff' }); bolts(X + 330, Y + 270, 8); bolts(X + 1110, Y + 290, 8); bolts(X + 1560, Y + 250, 10); c.add('pod', X + 1000 - 110, Y + 210, { item: 'shield' }); for (const dx of [60, 640, 1450, 2010]) c.decor('reeds', X + dx, t.surfaceY(X + dx) + 4); }
// vines over the rapids
({ x, y } = c); c.vines(2, { every: 560, length: 250, last: 420 });
t = c.next(0, 0); t.flat(40).ease(180, 300).flat(780).ease(180, -300).flat(420).put('snapper', -240, -20).put('boar', -40, -20).flat(160).end(); c.lake(t, t.x0 + 20, t.x - 560, t.y0 + 120, { flow: -2 }); c.add('pike', t.x0 + 520, t.y0 + 120, { height: 150, range: 80 });
// the cascade: four pools, each lower than the last
t = c.next(0, 0); t.flat(300).put('campfire', -150, 0);
const pools = []; for (let i = 0; i < 4; i++) { t.ease(120, 130); const a = t.x - 120; t.flat(i === 3 ? 900 : 560).ease(120, -100); pools.push([a, t.x, t.y + 14]); if (i < 3) { t.flat(70).step(230); t.flat(50); } }
t.flat(420).put('pod', -240, 0, { item: 'volts' }).put('quillback', -90, -20).end();
pools.forEach(([a, b, top], i) => { c.lake(t, a, b, top, { flow: 2 }); if (i < 3) { c.decor('falls', b + 74, top + 330, { layer: 'back' }); bolts(b + 90, top + 10, 5, { angle: 78, gap: 40 }); } if (i % 2 === 1) c.add('lilypad', (a + b) / 2, top - 6); else c.add('raft', a + 200, top - 6, { mode: 'river', range: 260, period: 320, width: 120 }); if (i === 2) c.add('wasp', (a + b) / 2, top - 150); });
// one more lake, at full speed
t = c.next(0, 0);
hill(t.flat(420).put('campfire', -260, 0).put('mushroom', -44, 0, { power: throwFor(340) }).volt(3, { dx: 30, dy: -300 }).step(-220).flat(460).put('shellback', -160, -20).ease(1500, 700).flat(120).ease(320, 190).flat(2100).ease(360, -220).flat(380).put('pod', -200, 0, { item: 'shield' }).end()).trail(900, 2300);
c.lake(t, t.x0 + 2500, t.x - 360, t.y + 36); for (let i = 0; i < 4; i++) bolts(t.x0 + 2950 + i * 480, t.y - 10, 6, { gap: 54 }); c.add('raft', t.x0 + 3900, t.y + 30, { width: 150 });

// ======================================================= ZONE 3: GOLDEN PLAIN. On the back of a strider, with a herd behind.
c.border('prairie', 0.24, 'GOLDEN PLAIN', { props: ['tallgrass', 'tallgrass', 'stone', 'bush', 'oak', 'tallgrass', 'menhir', 'bones', 'stump'] });
t = c.next(0, 0);
hill(t.flat(520).put('campfire', -200, 0).put('trailsign', -80, 0, { text: 'STRIDERS LOVE TO RUN. JUMP ON, JUMP AGAIN IN THE AIR TO FLAP' }).flat(260).put('strider', -40, 0).flat(500).volt(8, { dx: -340, dy: -70 }).ease(700, 260).flat(160).ease(560, -190).flat(220).end()).trail(1300, 1960);
/** A stretch of plain for a ride, from cut to cut. A strider can hop back out of them, so falling in costs time and nothing else. */
const ride = (gap, dy, fill) => { ({ x, y } = c); bolts(x + 40, y - 150, 8, { arc: 60, gap: Math.round((gap + 40) / 8) }); c.ravine(gap, dy, 150 + Math.max(0, dy), (d) => d.put('thorns', -30, 0, { width: 96 }), { mushroom: false }); t = c.next(0, 0); fill(t); hill(t.end()); return t; };
ride(420, 0, (q) => q.flat(700).put('thorns', -160, 0, { width: 96 }).ease(560, 200).flat(300).put('quillback', -80, -20).ease(520, -160).flat(260));
ride(460, 40, (q) => q.flat(620).put('boar', -80, -20).flat(200).put('campfire', -100, 0).put('strider', 40, 0).ease(900, 420).flat(140).kicker(420, 22, 50)).trail(860, 1660);
// the herd
({ x, y } = c); bolts(x + 60, y - 130, 11, { arc: 80, gap: 62 }); c.ravine(740, 120, 260, null, { mushroom: false });
t = c.next(0, 0);
hill(t.flat(760).put('trailsign', -480, 0, { text: 'THE GROUND SHAKES. RUN, AND DO NOT LOOK BACK' }).put('campfire', -340, 0).put('strider', -160, 0).ease(620, 220).flat(240).ease(560, -180).flat(300).end()); c.add('tide', t.x0 + 900, t.y0, { length: 14200, speed: 7, lead: 640, look: 'stampede' }); t.trail(860, 1360);
ride(400, 0, (q) => q.flat(620).put('thorns', -80, 0, { width: 128 }).ease(640, 260).flat(420).put('quillback', -120, -20).ease(460, -150).flat(240));
ride(460, 0, (q) => q.flat(520).put('mushroom', -40, 0, { angle: 30, power: 13 }).flat(420).put('thorns', -120, 0, { width: 192 }).flat(300).ease(980, 460).flat(120).kicker(420, 22, 50)).trail(1300, 2160);
({ x, y } = c); bolts(x + 60, y - 130, 12, { arc: 80, gap: 62 });
ride(780, 140, (q) => q.flat(680).put('campfire', -400, 0).put('strider', -260, 0).put('quillback', -20, -20).ease(520, -180).flat(320).put('mud', -60, 0, { width: 200 }).flat(200).ease(700, 320).flat(300));
ride(420, -20, (q) => q.flat(900).put('thorns', -40, 0, { width: 128 }).flat(620).put('strider', -120, 0).ease(600, 230).flat(200).ease(520, -200).flat(300));
ride(520, 0, (q) => q.flat(900).ease(560, -160).flat(620).put('nest', -300, 0).put('campfire', -120, 0).flat(240).put('pod', -100, 0, { item: 'volts' }));

// ======================================================= ZONE 4: ROCKY FOOTHILLS. From here on it goes up.
c.border('foothills', 0.26, 'ROCKY FOOTHILLS', { props: ['stone', 'pine', 'crag', 'bush', 'stone', 'pine', 'tallgrass', 'menhir', 'sapling'] });
t = c.next(0, 0);
t.flat(520).put('trailsign', -260, 0, { text: 'A GEYSER LIFTS YOU TO THE TOP. WAIT UNTIL IT BLOWS' }); lift(t, 420); t.flat(560).put('ram', -240, -20).flat(200); lift(t, 360, { offset: 100 }); t.flat(420).put('campfire', -260, 0).put('mole', -60, -20).flat(300).end();
t = c.next(0, 0);
hill(t.flat(240).ease(1400, -420).flat(320).put('boulder', -150, -26, { range: 1700, speed: 4, period: 200 }).ease(700, 330).flat(220).put('ram', -60, -20).ease(620, -260).flat(300).put('pod', -140, 0, { item: 'shield' }).end()).trail(2020, 2640);
// loose ledges over the gorge
({ x, y } = c); for (let i = 0; i < 5; i++) { c.add('ledge', x + 140 + i * 215, y - 10 - i * 26, { width: 112, delay: 26 }); if (i < 4) bolts(x + 210 + i * 215, y - 90 - i * 26, 3); } c.add('wasp', x + 430, y - 210); c.add('wasp', x + 900, y - 260);
gorge(1240, -120, 420, (d) => d.put('thorns', -220, 0, { width: 128 }).put('mole', 60, -20));
t = c.next(0, 0);
hill(t.flat(480).put('campfire', -260, 0).put('shellback', -60, -20).flat(320).put('rockwall', -40, 0).flat(200).ease(1300, 620).flat(200).put('mushroom', -40, 0, { angle: 45, power: 21 }).end()).trail(1060, 2160);
({ x, y } = c); bolts(x + 80, y - 200, 10, { arc: 100, gap: 58 }); gorge(940, -60, 340, (d) => d.put('toad', -160, -20).put('snapper', 60, -20));
// pillars, with rams on them and geysers between
t = c.next(0, 0); t.flat(520).put('campfire', -280, 0).put('ram', -80, -20).flat(120).end();
for (let i = 0; i < 3; i++) { const dy = -180; ({ x, y } = c); const g = c.island(x - 10, y + 360); g.flat(420).end({ depth: 420 }); c.add('geyser', x + 330, y + 360, { width: 160, height: 360 - dy + 150, power: 12, on: 140, off: 70, offset: i * 70 }); bolts(x + 330, y + 120, 5, { angle: -90, gap: 56 }); c.x = x + 400; c.y = y + dy; t = c.next(0, 0); t.flat(i === 2 ? 700 : 460).put(['ram', 'mole', 'ram'][i], -140, -20).end(); }
// vines from cliff to cliff
c.vines(3, { every: 560, length: 260, last: 420, tree: false }); ({ x, y } = c); c.block(x + 120, y - 460, 1300, 130, { style: 'cliff' }); for (const dx of [260, 700, 1180]) c.decor('creepers', x + dx, y - 336, { up: true, layer: 'back' });
gorge(1740, -40, 420, (d) => d.put('thorns', -500, 0, { width: 160 }).put('quillback', -200, -20).put('pod', -40, 0, { item: 'volts' }));
t = c.next(0, 0);
hill(t.flat(460).put('campfire', -240, 0).ease(1500, 700).flat(160).ease(520, -220).flat(260).put('ram', -80, -20).ease(1100, -380).flat(280).put('boulder', -130, -26, { range: 1400, speed: 4.5, period: 180 }).flat(200).put('mole', -60, -20).flat(240).end()).trail(520, 1860);

// ======================================================= ZONE 5: FOOT OF THE MOUNTAINS. Snow on the ground, and something under it.
c.border('highland', 0.27, 'FOOT OF THE MOUNTAINS', { props: ['pine', 'crag', 'stone', 'pine', 'menhir', 'stone', 'pine', 'bones'] });
t = c.next(0, 0);
t.flat(520).put('campfire', -300, 0).put('ram', -60, -20).flat(160); lift(t, 520, { on: 150 }); t.flat(620).put('ram', -300, -20).put('ram', -80, -20).flat(200); lift(t, 460, { on: 150, offset: 90 }); t.flat(420).put('pod', -200, 0, { item: 'overdrive' }).end();
t = c.next(0, 0);
hill(t.flat(300).ease(1300, 600).flat(140).ease(620, -240).flat(320).put('mole', -200, -20, { range: 80 }).put('mole', 20, -20).ease(1500, -460).flat(300).put('boulder', -140, -26, { range: 1900, speed: 5, period: 170 }).put('campfire', 0, 0).flat(240).put('trailsign', -80, 0, { text: 'THE LAST VALLEY BEFORE THE MOUNTAINS' }).end()).trail(360, 1540);
// over the last valley
({ x, y } = c); c.glide(2100, { volts: 5 }); c.add('wasp', x + 900, y + 40); c.add('wasp', x + 1600, y + 220);
t = c.next(0, 780); t.flat(500).ease(300, 200).flat(900).ease(300, -200).flat(420).put('thorns', -200, 0, { width: 160 }).end(); c.lake(t, t.x0 + 490, t.x - 400, t.y0 + 50); hill(t);

// arena and arch
({ x, y } = c);
c.zone(x + 100, 'highland', 0.28, 'GRAVELMAW', { props: ['crag', 'stone', 'menhir', 'pine', 'stone'] });
t = c.next(0, 0);
t.flat(800).put('campfire', -340, 0).put('pod', -210, 0, { item: 'shield' }).put('pod', -140, 0, { item: 'volts' }).flat(640).put('gravelmaw', 0, 0, { width: 1000 }).flat(740).flat(440).put('stonearch', -170, 0).flat(320).end();

const L = c.finish();
fs.writeFileSync(OUT, formatLevel(L));
console.log(`level5: ${L.terrain.length} terrain, ${L.loops.length} loops, ${L.rails.length} rails, ${L.entities.length} entities, ${L.decor.length} decor, ends at x=${Math.round(c.x)}`);
for (const z of L.zones) console.log(`  ${z.x}  ${z.name}`);
