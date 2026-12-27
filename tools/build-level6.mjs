// Generates data/levels/level6.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level6.mjs --force
import fs from 'node:fs';
import { PeakCourse, throwFor } from './peak-course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level6.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level6.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new PeakCourse({ name: 'WHITEOUT', subtitle: 'OVER THE MOUNTAINS', killY: 14000, start: { x: 200, y: 2960 }, seed: 606, music: 'summit', restore: 0.06, par: 360 });
let t, x, y;
c.land();

// ======================================================= ZONE 1: HIGH PASS. Snow, wind in the back, and the first ice.
c.zone(0, 'snowpass', 0.22, 'HIGH PASS', { props: ['pine', 'stone', 'cairn', 'pine', 'icespire', 'crag', 'pine', 'snowman'] });
t = c.island(0, 3000, { main: true });
c.hill(t.flat(330).put('trailsign', 0, 0, { text: 'ONE PASS LEADS OVER THE MOUNTAINS. THE WIND WILL HELP YOU' }).flat(420).volt(6, { dx: -300 }).flat(260).put('windrush', -60, 0, { power: 15 }).ease(980, 470).flat(120).ease(560, -190).flat(260).ease(1150, 560).flat(200).ease(420, -120).flat(120).end()).trail(1060, 3500);
({ x, y } = c); c.bolts(x + 50, y - 170, 9, { arc: 100, gap: 62 }); c.ravine(660, 0, 260, (d) => d.put('pod', -60, 0, { item: 'volts' }));
c.stop([['boar', 330], ['owl', 420]], { item: 'shield' });
// the first ice: down a long bright slope with nothing in the way
t = c.fast((q) => q.flat(420).put('campfire', -260, 0).put('trailsign', -120, 0, { text: 'ICE GIVES NO GRIP, BUT A JUMP WORKS AS WELL AS EVER' }).ease(1500, 720).flat(260).ease(620, -240).flat(200).ease(900, 380).flat(520), 460, 3600); c.ice(t, t.x0 + 520, t.x0 + 3700);
({ x, y } = c); c.bolts(x + 60, y - 180, 9, { arc: 90, gap: 66 }); c.ravine(720, -40, 300, (d) => d.put('toad', -40, -20));
t = c.next(0, 0); t.flat(480).put('campfire', -260, 0); c.lift(t, 430); t.flat(740).put('ram', -40, -20).flat(460).put('owl', -140, -170).flat(200); c.lift(t, 380, { offset: 100 }); t.flat(520).put('pod', -300, 0, { item: 'overdrive' }).end();
t = c.fast((q) => q.flat(300).put('windrush', -40, 0, { power: 17 }).flat(300).ease(1300, 620).flat(160).ease(640, -260).flat(220).ease(1200, 560).flat(140).kicker(420, 22, 60), 380, 3900);
// high above the glacier
({ x, y } = c); c.bolts(x + 80, y - 230, 12, { arc: 130, gap: 66 }); c.ravine(900, 60, 320, (d) => d.put('snapper', 40, -20));
c.stop([['quillback', 300], ['rockwall', 260], ['owl', 460], ['boar', 300]], { sign: 'OWLS HOOT BEFORE THEY DIVE. THEN IT IS YOUR TURN' });

// ======================================================= ZONE 2: BLUE ICE CAVES. Slow and careful, then a slide, then careful again.
c.border('icecave', 0.24, 'BLUE ICE CAVES', { music: 'underside', props: ['stalagmite', 'icespire', 'stalagmite', 'stone', 'icespire'] }, { gap: 340 }); c.fronts = []; c.bare = true;
t = c.next(0, 0); t.flat(420).put('campfire', -220, 0).put('trailsign', -110, 0, { text: 'ICICLES CRACK BEFORE THEY FALL. WAIT, OR RUN' }).ease(700, 300).flat(420); c.wall(t); t.flat(1500).end(); c.hill(t); c.roof(t, 316, { x0: t.x0 + 300, icicles: [1960, 2230, 2480, 2730, 2960] }); c.bolts(t.x - 1200, t.y - 34, 6); c.bolts(t.x - 640, t.y - 34, 6);
// a tunnel of ice
t = c.fast((q) => q.flat(200).ease(1300, 560).flat(160).ease(560, -200).flat(200).ease(1300, 540).flat(180).ease(520, -180).flat(300), 260, 4300); c.ice(t, t.x0 + 240, t.x0 + 4500); c.roof(t, 390);
({ x, y } = c); c.bolts(x + 60, y - 170, 9, { arc: 90, gap: 62 }); c.ravine(680, -20, 280, (d) => d.put('mole', 0, -20));
t = c.stop([['mole', 330, { range: 50 }], ['shellback', 330], ['quillback', 260]], { item: 'volts' }); c.roof(t, 360, { icicles: [1180, 1480] });
// ringing crystals: one color holds at a time
t = c.next(0, 0); t.flat(520).put('campfire', -330, 0).put('trailsign', -220, 0, { text: 'STRIKE A RINGING CRYSTAL. BLOCKS OF ITS COLOR TURN SOLID' }).put('chime', -60, -96, { sets: 'amber' }).end(); c.roof(t, 480);
({ x, y } = c); c.roof({ x0: x, x: x + 1330, surfaceY: () => y }, 500);
for (const [dx, dy, w, col] of [[190, -10, 200, 'amber'], [470, -40, 200, 'amber'], [860, -40, 200, 'cyan'], [1150, -20, 200, 'cyan']]) { c.add('shardrock', x + dx, y + dy, { width: w, color: col }); c.bolts(x + dx - 50, y + dy - 34, 3, { gap: 48 }); } c.add('chime', x + 660, y - 150, { sets: 'cyan' });
c.ravine(1330, 0, 340, (d) => d.put('pod', -300, 0, { item: 'shield' }).put('toad', 160, -20));
// under the ice: a lake with floes and pikes
t = c.next(0, 0); t.flat(380).put('campfire', -190, 0).ease(320, 380).flat(1900).ease(320, -380).flat(380).end(); c.hill(t); c.roof(t, 520);
{ const X = t.x0 + 460, Y = t.y0 + 60; c.lake(t, t.x0 + 340, t.x - 380, Y); for (const [dx, type, o] of [[170, 'lilypad', { width: 88 }], [480, 'raft', { width: 150, mode: 'x', range: 70, period: 260 }], [820, 'lilypad', { width: 88 }], [1160, 'raft', { width: 150, mode: 'x', range: 80, period: 240, phase: 0.5 }], [1500, 'lilypad', { width: 88 }], [1780, 'lilypad', { width: 88 }]]) c.add(type, X + dx, Y - 6, o); c.add('pike', X + 650, Y, { height: 190, range: 90, period: 190 }); c.add('pike', X + 1330, Y, { height: 190, range: -90, period: 170, offset: 60 }); c.bolts(X + 380, Y + 220, 10); c.bolts(X + 1080, Y + 230, 10); c.add('pod', X + 960, Y + 260, { item: 'volts' }); }
// up through the chimney, with ice falling beside the water
t = c.next(0, 0); t.flat(520).put('campfire', -330, 0); c.lift(t, 420); t.flat(620).put('shellback', -240, -20); c.lift(t, 420, { offset: 90 }); t.flat(520).end(); c.roof(t, 640, { x0: t.x0 - 6, x1: t.x0 + 1100 });
// a second slide, out into the light
t = c.fast((q) => q.flat(260).ease(1500, 700).flat(180).ease(600, -220).flat(220).ease(1400, 620).flat(240).kicker(460, 24, 70), 320, 4200); c.ice(t, t.x0 + 280, t.x0 + 4380); c.roof(t, 440, { x1: t.x0 + 3300 });

// ======================================================= ZONE 3: THE LONG SLIDE. A sled, a whole mountainside, and then the mountain comes along.
({ x, y } = c); c.bolts(x + 90, y - 240, 11, { arc: 120, gap: 62 });
c.border('snowpass', 0.25, 'THE LONG SLIDE', { music: 'summit', props: ['pine', 'pine', 'stone', 'cairn', 'pine', 'snowman', 'icespire', 'stump'] }, { gap: 820, dy: 80, depth: 330 }); { const g = c.level.terrain.at(-1), m = g.points[0]; c.add('mushroom', x + 820 - 96, m[1], { power: throwFor(330 - 80 + 130) }); }
c.bare = false; c.land();
t = c.fast((q) => { q.flat(520).put('campfire', -230, 0); c.wall(q); q.flat(560).put('trailsign', -330, 0, { text: 'A SLED GOES THROUGH NEARLY ANYTHING. JUMP WITH {JUMP}' }).put('sled', -140, 0).ease(1300, 640).flat(160).ease(520, -170).flat(240).ease(1500, 700).flat(300); }, 1180, 4900);
c.ride(420, 0, (q) => q.flat(420).put('boar', -40, -20).flat(200).put('boar', -40, -20).ease(900, 400).flat(180).ease(560, -190).flat(160).kicker(420, 20, 50), 640, 2200);
t = c.ride(620, 120, (q) => q.flat(520).put('campfire', -330, 0).put('sled', -180, 0).ease(1500, 760).flat(260).put('rockwall', -60, 0).flat(300).ease(620, -220).flat(360).put('quillback', -160, -20).flat(200), 440, 2200); c.ice(t, t.x0 + 480, t.x0 + 2060);
c.ride(460, 20, (q) => q.flat(440).put('campfire', -290, 0).put('sled', -120, 0).ease(1100, 520).flat(180).ease(480, -160).flat(420).put('boar', -260, -20).put('boar', -120, -20).put('rockwall', 60, 0).flat(320).kicker(420, 22, 50), 460, 2300);
// halfway: a shelf to breathe on, and then it starts to rumble
({ x, y } = c); c.bolts(x + 60, y - 170, 10, { arc: 100, gap: 62 }); c.ravine(700, 160, 300, null, { mushroom: false });
t = c.fast((q) => q.flat(820).put('campfire', -560, 0).put('trailsign', -420, 0, { text: 'THAT RUMBLE IS THE MOUNTAIN. DO NOT STOP' }).put('sled', -260, 0).ease(1300, 620).flat(200).ease(520, -160).flat(300), 900, 2900); c.add('tide', t.x0 + 1000, t.y0, { length: 19000, speed: 7.5, lead: 700, near: 170, look: 'avalanche' });
c.ride(440, 40, (q) => q.flat(420).ease(1500, 740).flat(200).put('rockwall', 40, 0).flat(300).ease(560, -200).flat(200).kicker(420, 22, 50), 460, 2100);
({ x, y } = c); c.bolts(x + 60, y - 190, 11, { arc: 110, gap: 62 });
t = c.ride(720, 200, (q) => q.flat(560).put('campfire', -300, 0).put('sled', -140, 0).ease(1700, 860).flat(240).ease(600, -210).flat(260).ease(900, 380).flat(260), 600, 4300); c.ice(t, t.x0 + 620, t.x0 + 2380);
c.ride(440, 0, (q) => q.flat(380).put('boar', -40, -20).flat(180).put('quillback', -20, -20).flat(200).ease(1200, 560).flat(200).ease(520, -180).flat(240).kicker(420, 22, 50), 800, 2600);
c.ride(560, 100, (q) => q.flat(460).ease(1600, 780).flat(220).put('rockwall', 20, 0).flat(260).put('rockwall', 20, 0).flat(300).ease(620, -220).flat(260), 500, 2200);
c.ride(460, 0, (q) => q.flat(420).put('campfire', -290, 0).put('sled', -140, 0).ease(1300, 620).flat(200).ease(560, -190).flat(240).ease(1200, 520).flat(200).kicker(440, 24, 60), 460, 4000);
({ x, y } = c); c.bolts(x + 70, y - 210, 12, { arc: 120, gap: 62 });
t = c.ride(780, 160, (q) => q.flat(900).ease(700, -260).flat(520).put('snowdrift', -240, 0).flat(420).put('campfire', -160, 0).put('pod', -40, 0, { item: 'volts' }).flat(180), 120, 860);

// ======================================================= ZONE 4: ROOF OF THE WORLD. Only up from here, and then only air.
c.border('summit', 0.28, 'ROOF OF THE WORLD', { props: ['cairn', 'stone', 'icespire', 'crag', 'cairn', 'menhir', 'stone'] });
t = c.next(0, 0); t.flat(560).put('campfire', -340, 0); c.lift(t, 520); t.flat(760).put('ram', -40, -20).flat(520).put('ram', -60, -20).flat(240); c.lift(t, 480, { offset: 80 }); t.flat(520).put('pod', -260, 0, { item: 'shield' }).end();
// loose ledges on the north face
({ x, y } = c); for (let i = 0; i < 5; i++) { c.add('ledge', x + 150 + i * 220, y - 12 - i * 26, { width: 136, delay: 34 }); if (i < 4) c.bolts(x + 220 + i * 220, y - 92 - i * 26, 3); } { const g = c.ravine(1270, -120, 380, (d) => d.put('snapper', -120, -20), { mushroom: false }); c.add('geyser', g.x - 72, g.y, { width: 130, height: 380 + 120 + 130, power: 12, on: 150, off: 70 }); }
c.stop([['ram', 420], ['owl', 460], ['ram', 300]], { sign: 'THE AIR IS THIN. SO IS THE PATH' });
t = c.fast((q) => q.flat(340).put('windrush', -80, 0, { power: 17 }).ease(900, 380).flat(200).put('windrush', -60, 0, { power: 17 }).ease(700, -300).flat(260).ease(1100, 480).flat(260), 360, 3700); c.ice(t, t.x0 + 2300, t.x0 + 3600);
// pillars in the clouds with water between them
t = c.next(0, 0); t.flat(560).put('campfire', -320, 0).end();
for (let i = 0; i < 3; i++) { ({ x, y } = c); const g = c.island(x - 10, y + 340); g.flat(440).end({ depth: 420 }); c.add('geyser', x + 345, y + 340, { width: 160, height: 340 + 190 + 150, power: 12, on: 150, off: 60, offset: i * 70 }); c.bolts(x + 345, y + 100, 5, { angle: -90, gap: 56 }); c.x = x + 420; c.y = y - 190; t = c.next(0, 0); t.flat(i === 2 ? 700 : 520).put(['quillback', 'owl', 'mole'][i], -170, i === 1 ? -170 : -20).end(); }
// the glide
t = c.next(0, 0); t.flat(420).put('campfire', -240, 0).put('trailsign', -130, 0, { text: 'FROM HERE YOU CAN SEE BOTH SIDES OF THE WORLD' }).end();
({ x, y } = c); c.glide(2300, { volts: 6 });
t = c.next(0, 860); t.flat(560).ease(320, 200).flat(900).ease(320, -200).flat(300).end(); c.lake(t, t.x0 + 540, t.x - 280, t.y0 + 50); c.hill(t); c.bolts(t.x0 + 760, t.y0 + 44, 10, { gap: 56 });
// the last steps
c.stop([['owl', 460], ['quillback', 300], ['boar', 300]], {});
t = c.next(0, 0); t.flat(420).put('campfire', -260, 0); c.lift(t, 460); t.flat(460).put('pod', -200, 0, { item: 'overdrive' }).end();

// arena and arch
({ x, y } = c);
c.zone(x + 100, 'summit', 0.3, 'FROSTWING', { props: ['cairn', 'icespire', 'stone', 'crag'] });
t = c.next(0, 0);
t.flat(820).put('campfire', -340, 0).put('pod', -210, 0, { item: 'shield' }).put('pod', -140, 0, { item: 'volts' }).flat(660).put('frostwing', 0, 0, { width: 1040 }).flat(760).flat(300).put('trailsign', -60, 0, { text: 'SMOKE ON THE FAR SIDE, AND A PURPLE LIGHT UNDER IT' }).flat(260).put('stonearch', -110, 0).flat(320).end();

const L = c.finish();
fs.writeFileSync(OUT, formatLevel(L));
console.log(`level6: ${L.terrain.length} terrain, ${L.loops.length} loops, ${L.rails.length} rails, ${L.entities.length} entities, ${L.decor.length} decor, ends at x=${Math.round(c.x)}`);
for (const z of L.zones) console.log(`  ${z.x}  ${z.name}`);
