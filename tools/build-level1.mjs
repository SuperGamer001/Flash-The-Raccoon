// Generates data/levels/level1.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level1.mjs --force
import fs from 'node:fs';
import { Course } from './course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level1.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level1.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new Course({ name: 'SKYLINE FALL', subtitle: 'THE LAST GOOD MORNING', killY: 3300, start: { x: 200, y: 1360 }, seed: 23, music: 'haven', restore: 0.06, par: 230 });
let t;
/** End a lower deck in a wall flush with the next island, so the way back up cannot be missed. */
const backstop = (x, top, deck) => c.block(x, top, 64, deck - top + 130, { style: 'station' });

// ======================================================= ZONE 1: HAVEN SKYWAY
c.zone(0, 'haven', 0, 'HAVEN SKYWAY');

t = c.island(0, 1400, { main: true });
t.flat(300).put('sign', 0, 0, { text: '{MOVE}: RUN    {JUMP}: JUMP' })
  .flat(420).volt(6, { dx: -300 })
  .ease(400, -80).flat(380).put('sign', -300, 0, { text: 'JUMP AGAIN IN THE AIR' }).put('skitter', -80, -20).put('spring', -20, 0, { power: 16.5 })
  .flat(120).put('sign', -40, 0, { text: 'HOLD DOWN ON SLOPES TO ROLL' })
  .ease(640, 250).flat(200).put('skitter', -60, -20)
  .ease(260, -60).flat(300).volt(5, { dx: -260 }).put('spring', -90, 0, { power: 14 })
  .end({ depth: 200 }).trail(1240, 1800);
// sky bridge above the first hill
c.bridge([[1290, 1010], [1500, 990, 1], [1900, 990, 1], [2110, 1010]]);
c.add('volts', 1420, 962, { count: 12, gap: 40 });
c.add('capsule', 2010, 996, { item: 'shield' });
c.add('gazer', 1700, 880, { range: 90 });

let { x, y } = c;
// high rail over the valley
c.rail([[x + 10, y - 170], [x + 180, y - 170, 1], [x + 640, y + 20, 1], [x + 1080, y + 60, 1], [x + 1480, y - 90, 1], [x + 1640, y - 110]]);
c.add('volts', x + 330, y - 150, { count: 6, gap: 44, angle: 22 }); c.add('volts', x + 1120, y - 20, { count: 6, gap: 44, angle: -20 });

t = c.next(220, 40);
t.flat(260).put('skitter', -40, -20)
  .ease(860, 430).flat(220).loop(170, { boost: 15 }).flat(240).put('skitter', -60, -20).put('skitter', 10, -20)
  .flat(60).ease(460, -230).flat(380).put('gazer', -190, -120).put('urchin', -80, -20)
  .end({ depth: 230 }).trail(320, 1060);

// upper island at the end of the rail
t = c.island(x + 1720, y - 60);
t.flat(620).put('capsule', -480, 0, { item: 'overdrive' }).put('gazer', -240, -110).put('skitter', -160, -20).put('booster', -90, 0, { power: 14 }).end({ depth: 120 });
c.add('volts', x + 2460, y - 170, { count: 7, gap: 44, arc: 70 });
c.add('crumble', x + 2480, y - 40); c.add('crumble', x + 2610, y - 60); c.add('crumble', x + 2740, y - 40);
c.add('capsule', x + 2740, y - 42, { item: 'volts' });
c.bridge([[x + 2880, y - 30], [x + 3040, y - 60, 1], [x + 3420, y - 60, 1], [x + 3640, y - 10]]);
c.add('gazer', x + 3180, y - 190, { range: 70 }); c.add('volts', x + 2960, y - 86, { count: 12, gap: 44 }); c.add('spring', x + 3560, y - 28, { power: 16, angle: 0 });
c.bridge([[x + 3760, y - 300], [x + 3900, y - 330, 1], [x + 4500, y - 330, 1], [x + 4660, y - 270]]);
c.add('capsule', x + 4400, y - 330, { item: 'shield' }); c.add('gazer', x + 4120, y - 430, { range: 110 }); c.add('volts', x + 3920, y - 360, { count: 10, gap: 44 });

t = c.next(200, -10);
t.flat(240).put('checkpoint', -150, 0).ease(320, -120).ease(320, 120).put('skitter', 30, -20).flat(160).put('spikes', -20, 0, { width: 64 }).flat(170)
  .ease(380, -170).flat(480).put('urchin', -340, -20).put('skitter', -150, -20).volt(6, { dx: -420, dy: -90, arc: 40 })
  .end({ depth: 220 }).trail(240, 800);

({ x, y } = c);
// platform gap: movers above, crumble bridge below
c.add('platform', x + 150, y - 10, { width: 104, mode: 'y', range: 60, period: 220 });
c.add('platform', x + 390, y - 30, { width: 104, mode: 'x', range: 70, period: 260 });
c.add('platform', x + 640, y - 50, { width: 104, mode: 'y', range: 70, period: 200, phase: 0.4 });
c.add('volts', x + 110, y - 110, { count: 14, gap: 42, arc: 30 });
c.add('bat', x + 400, y - 210); 
t = c.island(x + 90, y + 340); t.flat(660).put('skitter', -400, -20).put('skitter', -240, -20).put('capsule', -330, 0, { item: 'volts' }).put('spring', -40, 0, { power: 18 }).volt(8, { dx: -560 }).end({ depth: 110 });
backstop(x + 748, y - 60, y + 340);

t = c.next(810, -60);
t.flat(420).put('checkpoint', -260, 0).put('sign', -130, 0, { text: 'DOWN + {JUMP}, THEN LET GO: SPIN DASH' })
  .loop(150, { boost: 16 }).loop(215, { boost: 19 })
  .flat(200).put('booster', -60, 0, { power: 18 }).flat(120).kicker(340, 28, 70)
  .end({ depth: 260 });
({ x, y } = c);
c.add('volts', x + 60, y - 90, { count: 12, gap: 46, arc: 150, angle: 6 });
c.add('gazer', x + 330, y + 330, { range: 60 });
c.add('spring', x + 330, y + 520, { power: 24, angle: 15 }); c.block(x + 250, y + 520, 170, 70);

// ======================================================= ZONE 2: DUSK TRANSIT
t = c.next(700, 190);
c.zone(c.x - 120, 'dusk', 0.02, 'DUSK TRANSIT');
t.flat(620).put('checkpoint', -420, 0).put('skitter', -160, -20).put('turret', -20, -20)
  .ease(420, 170).flat(360).put('sign', -230, 0, { text: 'LAND ON RAILS TO GRIND. HOLD DOWN FOR SPEED' }).volt(5, { dx: -160 })
  .end({ depth: 210 });

({ x, y } = c);
// rail yard: three lines over a maintenance deck
c.rail([[x + 20, y - 24], [x + 120, y - 20, 1], [x + 520, y + 130, 1], [x + 900, y + 40, 1], [x + 1300, y + 150, 1], [x + 1760, y - 40, 1], [x + 1880, y - 60]]);
c.rail([[x + 640, y - 130], [x + 740, y - 130, 1], [x + 1100, y - 60, 1], [x + 1500, y - 200, 1], [x + 1600, y - 205]]);
c.rail([[x + 420, y + 270], [x + 520, y + 275, 1], [x + 900, y + 330, 1], [x + 1180, y + 280, 1], [x + 1260, y + 275]]);
c.add('volts', x + 220, y - 20, { count: 6, gap: 40, angle: 25 }); c.add('volts', x + 960, y + 10, { count: 6, gap: 44, angle: 14 }); c.add('volts', x + 820, y - 150, { count: 8, gap: 42, arc: -40 });
c.add('gazer', x + 700, y - 10, { range: 30 }); c.add('gazer', x + 1300, y + 20, { range: 60 }); c.add('laser', x + 1120, y + 130, { length: 150, on: 60, off: 110 });
c.add('capsule', x + 1570, y - 310, { item: 'shield' });
c.add('platform', x + 1570, y - 310, { width: 72, mode: 'still' }); c.bridge([[x + 1690, y - 230], [x + 1850, y - 230]]); c.add('spring', x + 1800, y - 230, { power: 18, angle: 15 }); c.add('volts', x + 1830, y - 330, { count: 6, gap: 44, angle: -62 });
t = c.island(x + 160, y + 520); t.flat(420).put('skitter', -200, -20).put('spikes', 40, 0, { width: 80 }).flat(420).put('turret', -120, -20).put('skitter', -260, -20).flat(420).put('spikes', -280, 0, { width: 96 }).put('capsule', -170, 0, { item: 'volts' }).flat(465).put('spring', -45, 0, { power: 22.5 }).volt(8, { dx: -1600 }).end({ depth: 140 });
backstop(x + 1888, y - 20, y + 520);
c.add('platform', x + 1540, y + 260, { width: 110, mode: 'y', range: 120, period: 260 });
c.add('platform', x + 1700, y + 90, { width: 110, mode: 'y', range: 120, period: 260, phase: 0.5 });

// transit station: low ceilings, lasers, then a shaft
t = c.next(1960, -20);
const stX = c.x + 1960, stY = c.y - 20;
t.flat(360).put('checkpoint', -220, 0).put('laser', 120, 0, { length: 190, on: 50, off: 120 })
  .flat(420).put('skitter', -130, -20).put('laser', 60, 0, { length: 190, on: 50, off: 120, offset: 60 })
  .flat(380).put('breakable', 0, 0, { width: 48, height: 190 }).put('sign', -190, 0, { text: '{ATTACK} ON THE GROUND: STAFF    {ATTACK} IN THE AIR: DASH' })
  .flat(360).put('capsule', -230, 0, { item: 'overdrive' }).put('skitter', -60, -20)
  .flat(420).put('urchin', -200, -20).volt(6, { dx: -330 }).flat(200)
  .end({ depth: 200, flatBottom: true, decor: false });
({ x, y } = c);
c.block(stX + 300, stY - 560, 1660, 370, { style: 'station' });       // roof mass
c.add('turret', stX + 980, stY - 190, { mount: 'ceiling' }); c.add('turret', stX + 1740, stY - 190, { mount: 'ceiling' });
c.block(x - 10, y - 470, 60, 700, { style: 'station' });              // shaft wall, right side
c.add('platform', x - 100, y - 240, { width: 92, mode: 'y', range: 215, period: 340 });
c.add('volts', x - 100, y - 90, { count: 9, gap: 42, angle: -90 });
c.add('sign', x - 160, y, { text: 'PRESS INTO A WALL, THEN JUMP OFF IT' });
c.add('skitter', stX + 760, stY - 580); c.add('turret', stX + 1200, stY - 580); c.add('skitter', stX + 1500, stY - 580); c.add('capsule', stX + 980, stY - 560, { item: 'overdrive' });
c.add('volts', stX + 460, stY - 592, { count: 8, gap: 40 }); c.add('volts', stX + 1300, stY - 592, { count: 8, gap: 40 }); c.add('booster', stX + 1860, stY - 560, { power: 14 });
for (const [d, dx] of [['antenna', 420], ['billboard', 640], ['house', 1100], ['antenna', 1420], ['lamp', 1700]]) c.decor(d, stX + dx, stY - 560);
for (let i = 0; i < 4; i++) c.decor('lamp', stX + 420 + i * 330, stY, {});

// hoverboard highway
c.y = y - 470; c.x = x - 10;
t = c.next(0, 0);
t.flat(560).put('checkpoint', -400, 0).put('board', -160, 0).put('sign', -260, 0, { text: 'HOVERBOARD: HOLD ON. {ATTACK} SPINS, JUMP TWICE FOR TRICKS' })
  .ease(760, 330).flat(260).put('booster', -120, 0, { power: 17 }).volt(6, { dx: -230 }).put('breakable', 60, 0, { width: 48, height: 80 })
  .flat(200).ease(420, -120).flat(80).kicker(320, 20, 40).end({ depth: 170 }).trail(620, 1300, { lift: 34 });
({ x, y } = c);
c.add('volts', x + 40, y - 70, { count: 9, gap: 44, arc: 110 });
t = c.next(430, 70);
t.flat(260).ease(900, 420).flat(180).loop(230, { boost: 20 }).flat(180).put('skitter', -120, -20).put('skitter', -30, -20)
  .ease(300, -90).ease(300, 90).ease(300, -90).ease(300, 90).flat(120).put('booster', -60, 0, { power: 19 }).kicker(360, 24, 60).end({ depth: 240 }).trail(300, 1140, { lift: 34 });
({ x, y } = c);
c.rail([[x + 170, y - 40], [x + 280, y - 30, 1], [x + 700, y + 120, 1], [x + 1080, y + 130, 1], [x + 1420, y + 10, 1], [x + 1520, y - 6]]);
c.add('volts', x + 40, y - 80, { count: 4, gap: 40 }); c.add('volts', x + 420, y - 20, { count: 6, gap: 44, angle: 20 }); c.add('volts', x + 1100, y + 80, { count: 6, gap: 44, angle: -18 });
c.add('gazer', x + 760, y - 60, { range: 80 });
c.rail([[x - 1560, y - 330], [x - 1440, y - 330, 1], [x - 1000, y - 250, 1], [x - 560, y - 330, 1], [x - 60, y - 230, 1], [x + 60, y - 225]]); c.add('spring', x - 1640, y - 14, { power: 17 }); c.add('volts', x - 1300, y - 350, { count: 14, gap: 48, arc: -50 }); c.add('gazer', x - 760, y - 370, { range: 50 });
t = c.island(x + 480, y + 420); t.flat(1060).put('skitter', -500, -20).put('spring', -45, 0, { power: 21 }).volt(6, { dx: -620 }).end({ depth: 120 });
backstop(x + 1537, y + 40, y + 420);
t = c.next(1600, 40);
t.flat(340).put('checkpoint', -260, 0).put('board', -120, 0).ease(700, 300).flat(200).put('breakable', -60, 0, { width: 48, height: 90 }).put('breakable', 60, 0, { width: 48, height: 90 }).flat(300)
  .put('board_end', 0, 0).flat(260).end({ depth: 200 }).trail(380, 1000, { lift: 34 });

// ======================================================= ZONE 3: LANTERN HEIGHTS
t = c.next(170, 20);
c.zone(c.x + 40, 'lantern', 0.04, 'LANTERN HEIGHTS', { music: 'night', props: ['lantern', 'lantern', 'house', 'billboard', 'lamp', 'planter', 'antenna'] });
t.flat(520).put('checkpoint', -380, 0).put('bat', -60, -190).put('skitter', -120, -20).end({ depth: 190 });
t = c.next(210, -60); t.flat(230).put('urchin', -110, -20).end({ depth: 120 });
t = c.next(230, 70); t.flat(260).put('gazer', -110, -150, { range: 60 }).volt(5, { dx: -200 }).end({ depth: 130 });
t = c.next(200, -80); t.flat(420).put('bat', -80, -190).put('turret', -110, -20).end({ depth: 170 });
({ x, y } = c);
for (let i = 0; i < 7; i++) c.add('crumble', x + 80 + i * 112, y + 6 + Math.round(Math.sin(i * 0.9) * 22), { width: 96, delay: 20 });
c.add('volts', x + 90, y - 50, { count: 16, gap: 46 }); c.add('gazer', x + 300, y - 190, { range: 90 }); c.add('bat', x + 620, y - 220);
// tumble-down half pipes
t = c.next(890, 0);
t.flat(300).put('booster', -120, 0, { power: 14 }).ease(560, 340).ease(480, -210).ease(560, 330).flat(320).put('skitter', -200, -20).put('skitter', -110, -20).put('gazer', -60, -140, { range: 50 })
  .flat(120).end({ depth: 260 }).trail(330, 1880);

// updraft shaft to the upper ruins
({ x, y } = c);
c.rail([[x - 1880, y - 480], [x - 1760, y - 480, 1], [x - 1360, y - 400, 1], [x - 960, y - 470, 1], [x - 560, y - 330, 1], [x - 420, y - 320]]); c.add('volts', x - 1620, y - 480, { count: 12, gap: 48, arc: -40 }); c.add('bat', x - 1100, y - 640);
c.add('crumble', x - 300, y - 300); c.add('crumble', x - 170, y - 330); c.add('capsule', x - 170, y - 332, { item: 'volts' });
c.add('fan', x + 150, y + 70, { width: 230, height: 830, power: 9 });
c.decor('thruster', x + 150, y + 110, { layer: 'back' });
c.add('volts', x + 150, y - 60, { count: 14, gap: 46, angle: -90 }); c.add('bat', x + 60, y - 800);
c.block(x - 14, y + 78, 320, 60);
c.block(x + 300, y - 610, 80, 760);                                // cliff face beside the updraft
c.y = y - 610; c.x = x + 300;
t = c.next(0, 0);
t.flat(420).put('checkpoint', -220, 0).put('gazer', 60, -130)
  .flat(200).loop(180, { boost: 17 }).loop(180, { boost: 17 }).loop(180, { boost: 17 })
  .flat(240).put('urchin', -130, -20).ease(360, 160).flat(240).put('turret', -100, -20).end({ depth: 260 });
({ x, y } = c);
// lower ruins: reward for falling off the crumble line, rejoins by spring
t = c.island(x - 2300, y + 420); t.flat(700).put('skitter', -420, -20).put('capsule', -300, 0, { item: 'shield' }).ease(300, -80).flat(600).put('bat', -300, -170).put('spikes', -380, 0, { width: 96 }).ease(300, 80).flat(520).put('turret', -260, -20).flat(18).put('spring', -45, 0, { power: 21 }).end({ depth: 170 }).trail(700, 1500);
backstop(x + 137, y + 60, y + 420);
// boosted wall run up the broken tower, then the giant loop and the long dive
t = c.next(200, 60);
t.flat(560).put('skitter', -260, -20).put('sign', -160, 0, { text: 'STRAIGHT UP' }).flat(160).put('booster', -60, 0, { power: 23 }).flat(120).wallRun(200, 330, 460)
  .put('checkpoint', -300, 0).put('bat', 40, -200);
c.block(t.x - 860, t.y + 20, 60, 330, { style: 'station' }); c.add('volts', t.x - 500, t.y + 270, { count: 9, gap: 44, angle: -90 }); c.add('volts', t.x - 460, t.y - 110, { count: 6, gap: 44, arc: 60 });
c.add('platform', t.x - 640, t.y + 210, { width: 80, mode: 'y', range: 190, period: 360 });
t.ease(520, 260).flat(160).loop(300, { boost: 23 })
  .flat(220).put('skitter', -100, -20).ease(480, -130).flat(200).put('booster', -90, 0, { power: 19 }).kicker(340, 30, 70).end({ depth: 300 });
({ x, y } = c);
c.add('volts', x + 60, y - 100, { count: 12, gap: 50, arc: 170, angle: 10 });
c.add('bat', x + 420, y - 40); c.block(x + 360, y + 560, 200, 70); c.add('spring', x + 460, y + 560, { power: 25, angle: 15 });

// ======================================================= ZONE 4: MOONLIT GARDENS
t = c.next(780, 300);
c.zone(c.x - 60, 'garden', 0.07, 'MOONLIT GARDENS', { music: 'night', props: ['tree', 'tree', 'arch', 'planter', 'lantern', 'tree', 'column', 'planter'] });
t.flat(560).put('checkpoint', -420, 0).put('gazer', -40, -120).volt(6, { dx: -300 }).ease(300, 80).flat(260).end({ depth: 200 });
({ x, y } = c);
// floating stones over a sunken garden: hop across, or drop in for the volts and spring back out
t = c.island(x + 10, y + 230); t.flat(1290).put('skitter', -900, -20).put('skitter', -480, -20).put('capsule', -650, 0, { item: 'volts' }).volt(8, { dx: -1080 }).volt(8, { dx: -420 }).end({ depth: 90 });
for (let i = 0; i < 6; i++) { const at = [x + 120 + i * 200, y - 10 - (i % 2) * 34]; if (i % 2) c.add('crumble', ...at, { width: 112, delay: 34 }); else c.add('platform', ...at, { width: 112, mode: 'y', range: 26, period: 200, phase: i * 0.15 }); }
c.add('volts', x + 110, y - 110, { count: 22, gap: 50, arc: 20 }); c.add('bat', x + 520, y - 200); c.add('gazer', x + 980, y - 150, { range: 60 });
c.add('spring', x + 60, y + 230, { power: 15 }); c.add('spring', x + 1240, y + 230, { power: 16, angle: 15 });
t = c.next(1330, -10);
t.flat(420).put('urchin', -220, -20).put('laser', -40, 0, { length: 180, on: 50, off: 110 }).put('laser', 180, 0, { length: 180, on: 50, off: 110, offset: 70 })
  .flat(420).put('gazer', 0, -120).put('turret', -60, -20).ease(420, -160).flat(300).put('capsule', -160, 0, { item: 'shield' }).end({ depth: 230 });

// one last ride: boards all the way to the gate
t = c.next(200, 30);
t.flat(520).put('checkpoint', -380, 0).put('sign', -270, 0, { text: 'THE SKY GATE IS CLOSE. ONE LAST RIDE!' }).put('board', -120, 0);
t.flat(160).put('booster', -40, 0, { power: 16 }).ease(700, 300).flat(260).put('skitter', -200, -20).loop(190, { boost: 21 })
  .flat(100).ease(400, -140).flat(160).put('booster', -80, 0, { power: 17 }).kicker(320, 24, 50).end({ depth: 260 }).trail(700, 1380);
({ x, y } = c);
c.add('volts', x + 40, y - 80, { count: 9, gap: 46, arc: 120 });
t = c.next(420, 90);
t.flat(420).put('breakable', -130, 0, { width: 48, height: 90 }).put('booster', -290, 0, { power: 15 }).ease(320, -110).ease(320, 110).flat(200).put('urchin', -60, -20).flat(80).put('booster', -10, 0, { power: 17 }).kicker(320, 20, 40).end({ depth: 230 }).trail(420, 1040);
({ x, y } = c);
c.rail([[x + 90, y - 10], [x + 200, y, 1], [x + 560, y + 150, 1], [x + 900, y + 120, 1], [x + 1240, y - 30, 1], [x + 1330, y - 40]]);
c.add('volts', x + 260, y - 10, { count: 6, gap: 44, angle: 24 }); c.add('volts', x + 940, y + 60, { count: 6, gap: 44, angle: -22 });
t = c.island(x + 200, y + 390); t.flat(1138).put('booster', -860, 0, { power: 15 }).put('spring', -45, 0, { power: 20 }).end({ depth: 120 });
backstop(x + 1337, y + 20, y + 390);
t = c.next(1400, 20);
t.flat(420).put('checkpoint', -330, 0).put('booster', -140, 0, { power: 18 }).ease(620, 280).flat(240).loop(240, { boost: 22 }).flat(240).put('booster', -120, 0, { power: 20 }).kicker(380, 28, 80).end({ depth: 260 }).trail(330, 900);
({ x, y } = c);
c.add('volts', x + 60, y - 110, { count: 13, gap: 50, arc: 180, angle: 8 });
c.block(x + 300, y + 480, 200, 70); c.add('spring', x + 400, y + 480, { power: 25, angle: 15 });

// arena and gate
t = c.next(680, 260);
c.zone(c.x + 500, 'garden', 0.12, 'THE WARDEN', { music: 'night' });
t.flat(620).put('board_end', -470, 0).put('checkpoint', -330, 0).put('capsule', -200, 0, { item: 'shield' }).put('capsule', -130, 0, { item: 'volts' })
  .flat(620).put('warden', 0, 0, { width: 960 }).flat(720).flat(420).put('goal', -160, 0).flat(260).end({ depth: 320 });

// keep scenery clear of anything the player has to read or touch
const busy = c.level.entities.filter((e) => ['spikes', 'goo', 'spring', 'booster', 'laser', 'sign', 'checkpoint', 'breakable', 'capsule', 'goal'].includes(e.type));
c.level.decor = c.level.decor.filter((d) => d.type === 'thruster' || !busy.some((e) => Math.abs(e.y - d.y) < 60 && Math.abs(e.x - d.x) < 62 + (e.width ?? 0) / 2));

fs.mkdirSync(new URL('.', OUT), { recursive: true });
fs.writeFileSync(OUT, formatLevel(c.level));
console.log(`level1: ${c.level.terrain.length} terrain, ${c.level.loops.length} loops, ${c.level.rails.length} rails, ${c.level.entities.length} entities, ${c.level.decor.length} decor, ends at x=${c.x}`);

