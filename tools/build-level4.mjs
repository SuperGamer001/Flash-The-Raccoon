// Generates data/levels/level4.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level4.mjs --force
import fs from 'node:fs';
import { WildCourse, throwFor } from './wild-course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level4.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level4.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new WildCourse({ name: 'LANDFALL', subtitle: 'THE LONG WAY DOWN', killY: 16000, start: { x: 200, y: 1460 }, seed: 404, music: 'descent', restore: 0.06, par: 320 });
let t, x, y;
const bolts = (px, py, n, o = {}) => c.add('volts', px, py, { count: n, gap: 42, ...o });

// ======================================================= ZONE 1: THE LAST PIER. The city says goodbye with everything it has.
c.zone(0, 'outskirts', 0.18, 'THE LAST PIER', { props: ['tree', 'planter', 'bollard', 'lamp', 'tree', 'crate', 'planter', 'antenna', 'house'] });
t = c.island(0, 1500, { main: true });
t.flat(320).put('sign', 0, 0, { text: 'THE CORRUPTION COMES FROM BEHIND THE MOUNTAINS. SO THAT IS WHERE FLASH IS GOING' }).flat(440).volt(8, { dx: -330 }).ease(420, 150).flat(260).put('skitter', -110, -20).ease(440, -170).flat(280).put('capsule', -120, 0, { item: 'volts' })
  .flat(140).put('booster', -60, 0, { power: 15 }).loop(190, { boost: 17 }).ease(560, 250).flat(220).put('gazer', -60, -140).flat(160).put('booster', -60, 0, { power: 18 }).kicker(330, 26, 60).end({ depth: 210 }).trail(2300, 2800);
({ x, y } = c); bolts(x + 70, y - 120, 11, { arc: 90, angle: 6, gap: 48 });
c.block(x + 280, y + 330, 220, 60); c.add('spring', x + 390, y + 330, { power: 21, angle: 15 });
t = c.next(700, 100);
t.flat(560).put('checkpoint', -220, 0).put('lancer', -40, -20).ease(480, 220).flat(200).put('booster', -90, 0, { power: 17 }).loop(180, { boost: 19 }).loop(240, { boost: 21 }).ease(420, -150).flat(300).put('skitter', -160, -20).put('capsule', -60, 0, { item: 'shield' }).flat(120).end({ depth: 230 }).trail(620, 1080);
// the harbor rail: the last grind in the city
({ x, y } = c);
c.rail([[x - 70, y - 70], [x + 160, y - 40, 1], [x + 620, y + 130, 1], [x + 1100, y + 90, 1], [x + 1560, y + 250, 1], [x + 1760, y + 270]]);
bolts(x + 210, y - 60, 9, { angle: 20, gap: 48 }); bolts(x + 1130, y + 60, 9, { angle: 20, gap: 48 }); c.add('ray', x + 860, y - 60, { range: 140 });
for (const [dx, dy] of [[330, 420], [1000, 460]]) { c.block(x + dx, y + dy, 260, 60); c.add('spring', x + dx + 190, y + dy, { power: 20, angle: 20 }); }
t = c.next(1840, 330);
t.flat(520).put('checkpoint', -220, 0).put('sign', -90, 0, { text: 'END OF THE LINE. MIND THE PLANKS' }).flat(60).end({ depth: 180 });
// planks of the broken pier
({ x, y } = c);
for (let i = 0; i < 6; i++) { c.add('crumble', x + 110 + i * 190, y + (i % 2) * 26, { width: 112, delay: 30 }); if (i % 2) bolts(x + 70 + i * 190, y - 50, 3); }
c.block(x + 240, y + 330, 760, 60); c.add('spring', x + 940, y + 330, { power: 20, angle: 25 }); c.add('skitter', x + 560, y + 310); c.add('gazer', x + 640, y - 150, { range: 120 });
t = c.next(1210, 0);
t.flat(420).put('checkpoint', -240, 0).put('capsule', -120, 0, { item: 'volts' }).ease(620, 280).flat(200).put('booster', -110, 0, { power: 19 }).loop(260, { boost: 22 }).flat(120).ease(420, -140).flat(520).put('sign', -300, 0, { text: 'HERE THE CITY ENDS. THE CHAIN OF THE LAST ANCHOR GOES ALL THE WAY DOWN' }).end({ depth: 240 }).trail(470, 1000);

// ======================================================= ZONE 2: THE LONG WAY DOWN. Rocks, wind and nothing underneath.
({ x, y } = c);
c.zone(x + 380, 'cloudfall', 0.19, 'THE LONG WAY DOWN', { props: ['bush', 'fern', 'blooms', 'stone', 'pine', 'tallgrass', 'sapling'] }); c.rocks();
{ // the anchor chain
  const pts = [[x - 70, y - 66], [x + 180, y - 20, 1]]; for (let i = 1; i <= 7; i++) pts.push([x + 180 + i * 560, y - 20 + i * 215 + (i % 2 ? 46 : -30), 1]); const [ex, ey] = pts.at(-1); pts.push([ex + 260, ey + 60]); c.rail(pts);
  for (let i = 0; i < 6; i++) bolts(x + 420 + i * 560, y + 70 + i * 215, 5, { angle: 21, gap: 44 }); c.add('wasp', x + 1500, y + 470, { mood: 'calm' }); c.add('wasp', x + 2900, y + 1010, { mood: 'calm' });
  c.x = ex + 330; c.y = ey + 170;
}
t = c.next(0, 0);
t.flat(620).put('campfire', -230, 0).put('trailsign', -110, 0, { text: 'HOLD ON TO A DANDELION AND STEER. DOWN SINKS FASTER, {JUMP} LETS GO' }).ease(420, 150).flat(260).put('toad', -110, -20).ease(300, -60).flat(220).end({ depth: 260 }).trail(660, 1000);
// first flight
({ x, y } = c);
let fall = c.glide(2300);
for (const [dx, dy, w] of [[620, 620, 260], [1420, 860, 300]]) { c.island(x + dx, y + dy).flat(w).put('dandelion', -50, -92, { time: 330 }).end({ depth: 120 }); }
c.add('wasp', x + 1150, y + 80, { mood: 'calm', range: 60 }); c.add('wasp', x + 1900, y + 260, { mood: 'calm', range: 60 });
t = c.next(2120, fall + 360);
t.flat(700).put('campfire', -200, 0).put('quillback', -40, -20).ease(520, 260).flat(200).put('pod', -90, 0, { item: 'volts' }).flat(180).end({ depth: 280 }).trail(740, 1180);
// stairs of loose rock, going down fast
({ x, y } = c);
for (let i = 0; i < 5; i++) { c.add('ledge', x + 130 + i * 230, y + 90 + i * 130, { width: 120, delay: 24 }); if (i < 4) bolts(x + 200 + i * 230, y + 40 + i * 130, 3, { angle: 30 }); }
c.add('wasp', x + 700, y + 180); c.island(x + 260, y + 980).flat(420).put('mushroom', -70, 0, { power: 14, angle: 30 }).put('toad', -240, -20).end({ depth: 140 });
t = c.next(1260, 720);
t.flat(520).put('pod', -260, 0, { item: 'shield' }).put('snapper', -60, -20).flat(260).put('trailsign', -160, 0, { text: 'A LEAF CARRIES YOU. IT LETS GO WHEN YOU LAND ON IT' }).flat(60).end({ depth: 240 });
// two leaves down the side of a cliff
({ x, y } = c);
c.add('leaf', x + 150, y + 24, { drop: 620, sway: 90, speed: 3.6, width: 150 }); bolts(x + 90, y + 230, 4, { angle: 60 }); bolts(x + 210, y + 470, 4, { angle: 120 });
t = c.next(330, 700); t.flat(460).put('boar', -160, -20).flat(60).end({ depth: 200 });
c.block(c.x - 40, c.y - 470, 130, 300, { style: 'cliff' }); ({ x, y } = c);
c.add('leaf', x + 160, y + 24, { drop: 620, sway: 90, speed: 3.6, width: 150 }); bolts(x + 220, y + 230, 4, { angle: 120 }); bolts(x + 100, y + 470, 4, { angle: 60 });
t = c.next(340, 700); t.flat(560).put('campfire', -260, 0).ease(700, 330).flat(200).put('toad', -60, -20).ease(380, -120).flat(240).end({ depth: 280 }).trail(600, 1240);
// second flight, through the wasps
({ x, y } = c);
fall = c.glide(2500, { volts: 6 }); for (const [dx, dy, w] of [[760, 660, 280], [1640, 900, 300]]) c.island(x + dx, y + dy).flat(w).put('dandelion', -50, -92, { time: 330 }).end({ depth: 120 });
c.add('wasp', x + 800, y + 40); c.add('wasp', x + 1500, y + 200); c.island(x + 1050, y - 40).flat(260).put('pod', -130, 0, { item: 'overdrive' }).end({ depth: 130 });
t = c.next(2320, fall + 380);
t.flat(620).put('campfire', -240, 0).put('quillback', -60, -20, { offset: 90 }).ease(900, 460).flat(160).kicker(340, 24, 60).end({ depth: 300 }).trail(660, 1460);

// ======================================================= ZONE 3: TREETOPS. Boughs as wide as streets.
({ x, y } = c);
c.zone(x + 200, 'canopy', 0.21, 'TREETOPS', { music: 'wildwood', props: ['fern', 'toadstools', 'blooms', 'bush', 'fern', 'toadstools'] });
c.base = { style: 'bark', depth: 90 }; c.under = 'creepers'; bolts(x + 60, y - 90, 10, { arc: 70, angle: 16, gap: 46 });
/** A bough, the trunk that carries it, and leaves at its ends. */
const trunk = (px, py, n = 2) => { for (let i = 1; i <= n; i++) c.decor('trunk', px, py + i * 600, { layer: 'back' }); };
/** The floor of leaves and moss below a gap between boughs, with mushrooms up. */
const understory = (gap, dy, depth, fill) => { const { x: gx, y: gy } = c, u = c.island(gx + 30, gy + depth); u.flat(gap / 2 - 60); if (fill) fill(u); u.flat(gap / 2 - 130).put('mushroom', -70, 0, { power: throwFor(depth - dy + 130) }).end({ depth: 70 }); trunk(gx + gap * 0.3, gy + depth, 1); };
t = c.next(660, 330); trunk(t.x + 300, t.y); trunk(t.x + 900, t.y);
t.flat(760).put('campfire', -330, 0).put('snapper', -130, -20).ease(320, 60).flat(260).put('trailsign', -170, 0, { text: 'JUMP AT A VINE TO CATCH IT. SWING WITH {MOVE}, THEN {JUMP} OFF AT THE FRONT' }).flat(40).end();
let w = 620; c.vines(1, { length: 230 }); understory(w, 0, 380, (d) => d.put('toad', -60, -20)); t = c.next(w, 0); trunk(t.x + 420, t.y);
t.flat(420).put('quillback', -120, -20).ease(260, -50).flat(280).put('pod', -160, 0, { item: 'volts' }).end(); c.decor('hive', t.x - 100, t.y);
w = 1720; c.vines(3, { every: 560, length: 250, last: 400 }); understory(w, 40, 400, (d) => d.put('thorns', -500, 0, { width: 96 }).put('toad', -260, -20).put('pod', -60, 0, { item: 'shield' })); trunk(c.x + 760, c.y + 60); t = c.next(w, 40);
t.flat(520).put('campfire', -260, 0).put('wasp', -60, -170).ease(420, 170).flat(200).put('snapper', -60, -20).ease(300, -80).flat(220).end().trail(560, 900); trunk(t.x0 + 260, t.y0); trunk(t.x0 + 1180, t.y);
// leaves as stepping stones
({ x, y } = c);
for (let i = 0; i < 3; i++) { c.add('leaf', x + 210 + i * 290, y - 10 - i * 50, { drop: 300, sway: 50, speed: 1.6 }); bolts(x + 170 + i * 290, y - 80 - i * 50, 3); } c.add('wasp', x + 640, y - 230);
understory(1080, -130, 420, (d) => d.put('quillback', -120, -20)); t = c.next(1080, -130); trunk(t.x + 300, t.y);
t.flat(560).put('pod', -240, 0, { item: 'volts' }).ease(980, 470).flat(180).kicker(330, 25, 60).end().trail(600, 1380); trunk(t.x0 + 1200, t.y0 + 420);
({ x, y } = c); bolts(x + 60, y - 96, 10, { arc: 70, angle: 14, gap: 46 }); understory(760, 180, 520); t = c.next(760, 180); trunk(t.x + 200, t.y); trunk(t.x + 900, t.y);
t.flat(560).put('campfire', -180, 0).put('quillback', -20, -20, { offset: 60 }).ease(300, 50).flat(360).put('trailsign', -200, 0, { text: 'THE GROUND IS RIGHT BELOW' }).end();
// down the side of the oldest tree
({ x, y } = c); for (let i = 1; i <= 3; i++) c.decor('trunk', x + 330, y - 200 + i * 600, { layer: 'back' }); c.decor('canopy', x + 330, y - 160, { layer: 'back' }); c.decor('canopy', x + 420, y - 120, { layer: 'front' });
c.add('leaf', x + 150, y + 24, { drop: 760, sway: 80, speed: 3.8, width: 150 }); for (let i = 0; i < 3; i++) bolts(x + (i % 2 ? 210 : 100), y + 180 + i * 220, 4, { angle: 90 });

// ======================================================= ZONE 4: WILDWOOD. Solid ground, and what lives on it.
c.zone(x + 60, 'wildwood', 0.23, 'WILDWOOD', { music: 'wildwood', props: ['oak', 'pine', 'fern', 'bush', 'toadstools', 'oak', 'sapling', 'stump', 'fallenlog', 'fern'] }); c.land();
const hill = (tr) => c.hillside(tr);
t = c.island(x - 900, y + 1240, { main: true });
hill(t.flat(1500).put('campfire', -240, 0).put('trailsign', -100, 0, { text: 'SOLID GROUND AT LAST. NO ROBOT HAS EVER BEEN HERE. OTHER THINGS HAVE' }).flat(420).put('boar', -60, -20).ease(560, 190).flat(260).put('toad', -120, -20).ease(480, -150).flat(300).put('trailsign', -220, 0, { text: 'MUD GRABS YOUR FEET. JUMP OVER IT, OR ROLL THROUGH WITH DOWN' }).flat(420).put('mud', -180, 0, { width: 240 }).flat(260).end()).trail(1960, 2440);
c.decor('falls', t.x0 + 300, t.y0, { layer: 'back' });
({ x, y } = c); bolts(x + 90, y - 90, 6, { arc: 60 }); c.ravine(420, 0, 300, (d) => d.put('thorns', -40, 0, { width: 128 }));
t = c.next(0, 0);
hill(t.flat(360).put('pod', -160, 0, { item: 'volts' }).ease(960, 460).flat(260).ease(520, -190).flat(420).put('quillback', -160, -20).flat(300).put('campfire', -160, 0).end()).trail(400, 1300);
t = c.next(0, 0);
hill(t.flat(420).put('trailsign', -260, 0, { text: 'HIT A SHELLBACK TWICE. ITS SHELL BREAKS ALL THAT STANDS IN THE WAY' }).put('shellback', -20, -20).flat(420).put('rockwall', -60, 0).flat(240).put('boar', -100, -20).put('rockwall', 0, 0).flat(300).put('pod', -180, 0, { item: 'overdrive' }).ease(420, 160).flat(240).end());
// the pond
t = c.next(0, 0);
hill(t.flat(260).put('trailsign', -120, 0, { text: 'FLASH FLOATS BY HIMSELF. DOWN DIVES, {JUMP} LEAPS OUT' }).ease(420, 260).flat(760).ease(420, -260).flat(320).put('campfire', -140, 0).end()); c.lake(t, t.x0 + 260, t.x - 300, t.y0 + 60);
c.add('lilypad', t.x0 + 620, t.y0 + 54); c.add('lilypad', t.x0 + 860, t.y0 + 54); c.add('raft', t.x0 + 1120, t.y0 + 54, { width: 130 }); c.add('toad', t.x0 + 1120, t.y0 + 20); bolts(t.x0 + 720, t.y0 + 210, 9); for (const dx of [470, 1470, 1520]) c.decor('reeds', t.x0 + dx, t.surfaceY(t.x0 + dx) + 4);
// under the chestnut trees
t = c.next(0, 0);
hill(t.flat(520).put('chestnuts', -60, 0, { width: 620, period: 70 }).put('snapper', 60, -20).flat(520).put('chestnuts', -60, 0, { width: 520, period: 64 }).put('mud', -40, 0, { width: 160 }).flat(260).put('pod', -120, 0, { item: 'shield' }).end());
// up the terraces by mushroom
t = c.next(0, 0); t.flat(260);
for (let i = 0; i < 4; i++) { t.put('mushroom', -44, 0, { power: throwFor(330) }).volt(3, { dx: 30, dy: -290 }).step(-210).flat(i === 3 ? 420 : 330); if (i % 2 === 0) t.put('toad', -120, -20); else t.put('snapper', -170, -20); }
t.put('campfire', -200, 0).flat(120).end();
// a stream with vines over it
({ x, y } = c); c.vines(2, { every: 560, length: 240, last: 400 });
t = c.next(0, 0); t.flat(40).ease(200, 330).flat(720).ease(200, -330).flat(400).put('boar', -80, -20).end(); c.lake(t, t.x0 + 20, t.x - 380, t.y0 + 130, { flow: 1 }); c.add('raft', t.x0 + 260, t.y0 + 124, { mode: 'river', range: 640, period: 420, width: 120 });
// the old hollow: vines over the thorns, then loose ledges
w = 1720; c.vines(3, { every: 560, length: 260, last: 400 }); c.ravine(w, 0, 380, (d) => d.put('thorns', -420, 0, { width: 160 }).put('boar', -200, -20).put('pod', -60, 0, { item: 'shield' }));
t = c.next(0, 0); hill(t.flat(420).put('campfire', -200, 0).ease(620, 280).flat(200).put('shellback', -60, -20).ease(460, -160).flat(260).end()).trail(460, 1000);
({ x, y } = c); for (let i = 0; i < 4; i++) { c.add('ledge', x + 150 + i * 220, y + 6 - (i % 2) * 34, { width: 112, delay: 28 }); if (i < 3) bolts(x + 220 + i * 220, y - 70, 3); } c.add('wasp', x + 560, y - 170);
c.ravine(980, 0, 340, (d) => d.put('snapper', -160, -20).put('toad', 60, -20));
// boulders on the way up, and the long way down to the lake
t = c.next(0, 0);
hill(t.flat(260).put('trailsign', -140, 0, { text: 'WATCH FOR ROLLING ROCKS. A SLASH OR A SPIN BREAKS THEM' }).ease(1500, -430).flat(360).put('boulder', -160, -26, { range: 1900, speed: 4, period: 210 }).put('campfire', 0, 0).flat(120).put('trailsign', 0, 0, { text: 'FAST FEET RUN ON WATER. DO NOT SLOW DOWN' }).ease(1500, 660).flat(160).ease(360, 200).flat(1300).ease(420, -240).flat(420).put('pod', -160, 0, { item: 'volts' }).end()); t.trail(2400, 3600);
c.lake(t, t.x0 + 3900, t.x - 380, t.y + 60); bolts(t.x0 + 4250, t.y + 10, 9, { gap: 60 }); bolts(t.x0 + 5000, t.y + 10, 7, { gap: 60 });

// ======================================================= ZONE 5: OPEN MEADOW. The mountains, at last, far away.
c.border('meadow', 0.25, 'OPEN MEADOW', { music: 'wildwood', props: ['blooms', 'tallgrass', 'bush', 'blooms', 'oak', 'sapling', 'stone', 'tallgrass', 'menhir'] });
t = c.next(0, 0);
hill(t.flat(520).put('campfire', -240, 0).put('trailsign', -110, 0, { text: 'THERE THEY ARE' }).ease(760, 340).flat(80).ease(560, -230).flat(160).put('boar', -40, -20).ease(860, 400).flat(100).ease(560, -190).flat(420).put('quillback', -200, -20).put('pod', -40, 0, { item: 'volts' }).end()).trail(560, 1240).trail(2140, 2980);
({ x, y } = c);
c.ravine(720, -240, 300, (d) => d.put('geyser', 0, 0, { height: 640, power: 11, on: 150, off: 90 }).put('toad', -240, -20)); bolts(x + 360, y - 60, 6, { angle: -90, gap: 44 });
t = c.next(0, 0);
hill(t.flat(560).put('campfire', -300, 0).put('shellback', -80, -20).ease(980, 470).flat(140).put('mushroom', -30, 0, { angle: 45, power: 20 }).end()).trail(620, 1440);
({ x, y } = c); bolts(x + 80, y - 170, 9, { arc: 90, gap: 56 }); c.ravine(820, 0, 320, (d) => d.put('thorns', -160, 0, { width: 160 }).put('boar', 40, -20));
t = c.next(0, 0);
hill(t.flat(520).put('wasp', -160, -150).put('toad', -60, -20).ease(620, 260).flat(120).ease(700, -300).flat(280).put('snapper', -120, -20).ease(520, 180).flat(200).end()).trail(560, 1120);

// up to the lookout, and over the valley on a dandelion. Who falls has a swim
t = c.next(0, 0);
hill(t.flat(300).put('mushroom', -44, 0, { power: throwFor(360) }).volt(3, { dx: 30, dy: -320 }).step(-240).flat(420).put('quillback', -160, -20).ease(760, -260).flat(420).put('campfire', -220, 0).end());
({ x, y } = c); c.glide(2500, { volts: 6 }); c.add('wasp', x + 1000, y + 60, { mood: 'calm', range: 60 }); c.add('wasp', x + 1800, y + 270, { mood: 'calm', range: 60 });
t = c.next(0, 860);
hill(t.flat(420).put('pod', -160, 0, { item: 'volts' }).ease(340, 220).flat(1300).ease(340, -220).flat(300).ease(420, -120).flat(620).put('campfire', -380, 0).put('boar', -100, -20).ease(860, 380).flat(140).ease(520, -200).flat(300).end()).trail(3780, 4600);
c.lake(t, t.x0 + 420, t.x0 + 2420, t.y0 + 50); bolts(t.x0 + 900, t.y0 + 200, 9, { gap: 60 }); c.add('lilypad', t.x0 + 1050, t.y0 + 44); c.add('raft', t.x0 + 1500, t.y0 + 44, { mode: 'river', range: 420, period: 400 });

// arena and arch
({ x, y } = c);
c.zone(x + 120, 'meadow', 0.26, 'OLD TUSKER', { music: 'wildwood', props: ['blooms', 'tallgrass', 'bush', 'stone', 'menhir', 'blooms'] });
t = c.next(0, 0);
t.flat(760).put('campfire', -330, 0).put('pod', -200, 0, { item: 'shield' }).put('pod', -130, 0, { item: 'volts' }).flat(620).put('tusker', 0, 0, { width: 960 }).flat(720).flat(420).put('stonearch', -160, 0).flat(300).end();

const L = c.finish();
fs.writeFileSync(OUT, formatLevel(L));
console.log(`level4: ${L.terrain.length} terrain, ${L.loops.length} loops, ${L.rails.length} rails, ${L.entities.length} entities, ${L.decor.length} decor, ends at x=${Math.round(c.x)}`);
for (const z of L.zones) console.log(`  ${z.x}  ${z.name}`);
