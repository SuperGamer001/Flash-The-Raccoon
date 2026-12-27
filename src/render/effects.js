// Cosmetic particles. Fed by world.effects each simulation step, never feeds back.

const R = Math.random, rr = (a, b) => a + (b - a) * R();

export class Effects {
  constructor() { this.p = []; this.ghosts = []; this.rings = []; this.flash = 0; }
  clear() { this.flash = this.p.length = this.ghosts.length = this.rings.length = 0; }

  add(x, y, vx, vy, life, color, size = 2, g = 0, kind = 0) { if (this.p.length < 900) this.p.push({ x, y, px: x, py: y, vx, vy, life, max: life, color, size, g, kind }); }
  burst(n, x, y, v0, v1, life, colors, size = 2, g = 0) { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = rr(v0, v1); this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, rr(life * 0.5, life), colors[(R() * colors.length) | 0], size, g); } }
  ring(x, y, r1, life, color, w = 2) { this.rings.push({ x, y, r1, life, max: life, color, w }); }

  consume(world) {
    const pl = world.player;
    for (const e of world.effects) {
      const { x, y } = e, d = e.dir ?? 1;
      switch (e.type) {
        case 'dust': for (let i = 0; i < 2; i++) this.add(x + rr(-6, 6), y - 2, (e.vx ?? 0) * rr(0.5, 1.2) + rr(-0.5, 0.5), rr(-1.2, -0.2), 18, '#ffffffaa', rr(2, 5)); break;
        case 'land': for (let i = 0; i < 8; i++) this.add(x + rr(-10, 10), y - 2, rr(-2.4, 2.4), rr(-0.9, 0), 18, '#ffffff99', rr(2, 4)); break;
        case 'jump': for (let i = 0; i < 5; i++) this.add(x + rr(-8, 8), y, rr(-1, 1), rr(-0.2, 0.8), 14, '#ffffffaa', rr(2, 4)); break;
        case 'ring': this.ring(x, y, 34, 16, '#9af4ff'); break;
        case 'burst': this.ring(x, y, 26, 12, '#ffffff'); for (let i = 0; i < 12; i++) this.add(x, y + rr(-12, 12), -d * rr(2, 7), rr(-1, 1), 18, i % 2 ? '#22d3ee' : '#ffffff', 2); break;
        case 'charge': this.ring(x, y - 14, 24, 10, '#ffc52e'); for (let i = 0; i < 8; i++) this.add(x - d * 10, y - 3, -d * rr(2, 6), rr(-3, -0.5), 18, i % 2 ? '#ffe98a' : '#ffffff', 2, 0.15); break;
        case 'spark': for (let i = 0; i < 3; i++) this.add(x, y, d * rr(1, 5), rr(-3.4, -0.4), 16, ['#ffe98a', '#ffffff', '#ff9a3a'][i], 1.5, 0.2); break;
        case 'board': this.add(x, y - 4, rr(-1, 1), rr(0, 0.8), 16, '#7ff5e4', 2); break;
        case 'boardlost': for (let i = 0; i < 14; i++) this.add(x + rr(-20, 20), y, rr(-3, 3) + d * 2, rr(-5, -1), 40, i % 2 ? '#25c9b8' : '#7ff5e4', 3, 0.25); break;
        case 'volt': this.burst(7, x, y, 0.6, 2.4, 18, ['#ffe23a', '#ffffff', '#22d3ee'], 1.5); break;
        case 'pop': this.ring(x, y, 40, 16, '#ffffff', 3); this.burst(20, x, y, 1, 5, 26, ['#8fe8ff', '#ffffff', '#7c8ca1'], 3, 0.14); break;
        case 'shieldbreak': this.ring(x, y, 60, 18, '#22d3ee', 3); this.burst(20, x, y, 2, 6, 26, ['#22d3ee', '#ffffff'], 2, 0.1); break;
        case 'spring': for (let i = 0; i < 9; i++) this.add(x, y, Math.sin(e.a) * rr(2, 7) + rr(-1.5, 1.5), -Math.cos(e.a) * rr(2, 7) + rr(-1, 1), 18, i % 2 ? '#ff9a7a' : '#ffffff', 2); break;
        case 'explode': this.ring(x, y, 38, 14, '#ffe98a', 4); this.burst(16, x, y, 1, 5, 28, ['#ff7a2a', '#ffc52e', '#ffffff', '#473e74'], 3, 0.12); this.burst(7, x, y, 0.2, 1.4, 30, ['#3a324e', '#5a5070'], 6, -0.03); break;
        case 'bigexplode': this.ring(x, y, 230, 40, '#ffffff', 6); this.ring(x, y, 130, 30, '#ff3df0', 6); this.burst(110, x, y, 1, 11, 70, ['#ff7a2a', '#ffc52e', '#ffffff', '#ff3df0', '#473e74'], 4, 0.1); break;
        case 'hit': this.ring(x, y, 30, 10, '#ffffff', 3); this.burst(10, x, y, 2, 5, 16, ['#ffffff', '#ffe98a'], 2); break;
        case 'zap': this.burst(8, x, y, 0.5, 3, 16, ['#ff7ad8', '#ffffff', '#ffb23a'], 2); break;
        case 'aim': this.ring(x, y, 22, 24, '#ff3b3b', 2); break;
        case 'quake': for (let i = 0; i < 22; i++) this.add(x + rr(-14, 14), y - 2, rr(-6, 6), rr(-4.5, -0.5), 30, i % 3 ? '#ffffffcc' : '#ffc52e', rr(2, 5), 0.2); this.ring(x, y, 70, 16, '#ffffff', 3); break;
        case 'crumble': for (let i = 0; i < 14; i++) this.add(x + rr(-e.w / 2, e.w / 2), y + rr(0, 14), rr(-1, 1), rr(-1, 2), 40, i % 2 ? '#7c8ca1' : '#465368', 3, 0.25); break;
        case 'smash': for (let i = 0; i < 34; i++) this.add(x + rr(-e.w / 2, e.w / 2), y + rr(-e.h / 2, e.h / 2), rr(-2, 6) * pl.facing, rr(-5, 1), 46, ['#7c8ca1', '#b9c7d6', '#465368'][i % 3], rr(3, 7), 0.28); break;
        case 'rock': this.burst(14, x, y, 1, 4, 30, ['#7c6a72', '#ff7a3a', '#54434e'], 3, 0.2); break;
        case 'checkpoint': this.ring(x, y, 60, 26, '#8dffb0', 3); this.burst(26, x, y, 1, 5, 36, ['#8dffb0', '#ffffff', '#ffe23a'], 2, 0.06); break;
        case 'blast': this.ring(x, y, 60, 16, '#ffffff', 4); for (let i = 0; i < 30; i++) { const a = e.a - Math.PI / 2 + rr(-0.5, 0.5), v = rr(2, 11); this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, 30, ['#ffffff', '#ffc52e', '#ff7a2a', '#8f8fa8'][i % 4], rr(2, 6), 0.05); } break;
        case 'bump': this.ring(x, y, 44, 14, '#ffe98a', 4); this.burst(10, x, y, 2, 5, 18, ['#ff3b3b', '#ffffff', '#ffc52e'], 2); break;
        case 'strike': this.ring(x, y, 90, 16, '#ffe98a', 4); for (let i = 0; i < 24; i++) this.add(x + rr(-12, 12), y - 3, rr(-6, 6), rr(-6, -0.5), 28, i % 2 ? '#ffe98a' : '#ffffff', rr(2, 4), 0.25); break;
        case 'clang': this.ring(x, y, 24, 10, '#9af4ff', 3); this.burst(12, x, y, 2, 5, 14, ['#ffffff', '#9af4ff', '#ffe98a'], 2); break;
        case 'heal': for (let i = 0; i < 60; i++) { const a = R() * 6.283, v = rr(2, 9); this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, rr(40, 90), ['#8dffb0', '#ffffff', '#7dffd0', '#ffe23a'][i % 4], rr(2, 4), -0.02); } break;
        case 'hoop': { const s = Math.sin(e.a), c = -Math.cos(e.a); this.ring(x, y, 46, 14, '#9af4ff', 3); for (let i = 0; i < 16; i++) { const o = rr(-22, 22), v = rr(3, 9); this.add(x - c * o, y + s * o, s * v, c * v, 20, i % 2 ? '#ffe98a' : '#ffffff', 2); } break; }
        case 'flip': this.ring(x, y, 54, 18, e.up ? '#b48cff' : '#5af0c0', 4); for (let i = 0; i < 20; i++) this.add(x + rr(-22, 22), y + rr(-16, 16), rr(-0.4, 0.4), (e.up ? -1 : 1) * rr(2, 8), 24, i % 3 ? (e.up ? '#d8c4ff' : '#a8ffe4') : '#ffffff', rr(2, 4)); break;
        case 'warp': this.ring(x, y, 80, 20, '#ffffff', 5); this.ring(x, y, 50, 16, '#9af4ff', 3); this.burst(26, x, y, 1, 7, 28, ['#9af4ff', '#ffffff', '#ffdc7a'], 3); if (e.snd !== undefined) this.flash = 9; break;
        case 'toggle': { const c = e.color === 'cyan' ? '#22d3ee' : '#ffa92e'; this.ring(x, y, 70, 20, c, 4); this.burst(16, x, y, 1, 6, 24, [c, '#ffffff'], 2); break; }
        // out in the wild
        case 'leaves': for (let i = 0; i < 12; i++) this.add(x + rr(-26, 26), y + rr(-8, 8), rr(-1.6, 1.6), rr(-1.8, 0.4), rr(36, 60), ['#9cd85c', '#58ab42', '#d8f498'][i % 3], rr(3, 5), 0.05); break;
        case 'fluff': for (let i = 0; i < 26; i++) this.add(x + rr(-14, 14), y + rr(-14, 14), rr(-2, 2) - d * 0.4, rr(-2.2, 0.4), rr(50, 90), i % 3 ? '#ffffff' : '#c4d8e8', rr(2, 4), 0.01); break;
        case 'spout': this.ring(x, y - 10, 50, 16, '#c8f0fc', 4); for (let i = 0; i < 30; i++) this.add(x + rr(-18, 18), y - 8, rr(-3, 3), rr(-11, -3), 40, i % 3 ? '#ffffff' : '#7cd0ec', rr(3, 6), 0.28); break;
        case 'splash': { const v = e.v ?? 5; for (let i = 0; i < 10 + v * 2; i++) this.add(x + rr(-16, 16), y - 1, rr(-0.32, 0.32) * v, -rr(0.3, 0.8) * v - 1, 34, i % 3 ? '#eafcff' : '#88d0ec', rr(2, 5), 0.26); this.add(x - 14, y, -1.6, 0, 26, '#ffffff', 3); this.add(x + 14, y, 1.6, 0, 26, '#ffffff', 3); break; }
        case 'spray': for (let i = 0; i < 4; i++) this.add(x + rr(-6, 6), y, -d * rr(0.2, 0.5) * (e.v ?? 8), -rr(1.5, 5.5), 26, i % 2 ? '#ffffff' : '#a8e4f4', rr(2, 5), 0.24); break;
        case 'ripple': for (const s of [-1, 1]) for (let i = 0; i < 3; i++) this.add(x + s * (10 + i * 5), y + rr(-1, 1), s * rr(0.6, 1.2), 0, 24, '#ffffffcc', 2); break;
        case 'mud': for (let i = 0; i < 7; i++) this.add(x + rr(-14, 14), y - 2, rr(-2, 2), rr(-4.2, -1), 28, ['#5a3a20', '#8a5c34', '#3a2414'][i % 3], rr(2, 5), 0.26); break;
        case 'rubble': for (let i = 0; i < 20; i++) this.add(x + rr(-16, 16), y + rr(-10, 6), rr(-4, 4), rr(-6, -0.6), 40, ['#80848c', '#565862', '#abb0b2', '#8a5c34'][i % 4], rr(3, 7), 0.3); break;
        case 'hoof': for (let i = 0; i < 2; i++) this.add(x + rr(-8, 8), y - 2, -(pl.vx ?? 0) * 0.12 + rr(-0.6, 0.6), rr(-1.6, -0.3), 22, i ? '#e8d8b0' : '#ffffffaa', rr(3, 6), -0.01); break;
        case 'flap': for (let i = 0; i < 10; i++) this.add(x + rr(-24, 24), y + 10, rr(-1.6, 1.6), rr(0.6, 3), 24, i % 3 ? '#ffffff' : '#2ea39c', rr(2, 5)); break;
        case 'steedlost': for (let i = 0; i < 18; i++) this.add(x + rr(-20, 20), y + rr(-10, 10), rr(-3, 3) + d * 1.5, rr(-4, -0.5), 56, ['#2ea39c', '#74d8bc', '#e2483c', '#ffc52e'][i % 4], rr(3, 5), 0.07); break;
        // over the mountains
        case 'gust': for (let i = 0; i < 14; i++) this.add(x - d * rr(0, 60), y + rr(-34, 20), d * rr(5, 13), rr(-0.6, 0.3), rr(18, 32), i % 3 ? '#ffffff' : '#a8e8ff', rr(2, 4)); break;
        case 'powder': for (let i = 0; i < 3; i++) this.add(x + rr(-12, 8) * d, y - 2, -d * rr(0.4, 2.6), rr(-3.4, -0.6), 28, i ? '#ffffff' : '#c4dcf4', rr(2, 5), 0.1); break;
        case 'snow': for (let i = 0; i < 22; i++) this.add(x + rr(-14, 14), y + rr(-12, 8), rr(-4, 4), rr(-5, -0.4), 38, i % 3 ? '#ffffff' : '#b4cae6', rr(3, 7), 0.22); break;
        case 'ice': this.ring(x, y, 34, 12, '#d4f4ff', 3); for (let i = 0; i < 18; i++) this.add(x + rr(-7, 7), y + rr(-24, 24), rr(-3.4, 3.4), rr(-4, 0.4), 34, ['#ffffff', '#9ad4f0', '#5aa0d0'][i % 3], rr(2, 5), 0.24); break;
        case 'shards': for (let i = 0; i < 12; i++) this.add(x + rr(-24, 24), y - 4, rr(-2.4, 2.4), rr(-6.4, -1.4), 32, ['#ff8af4', '#b83ae0', '#ffe4ff'][i % 3], rr(2, 5), 0.2); break;
        case 'sledlost': for (let i = 0; i < 18; i++) this.add(x + rr(-26, 26), y + rr(-4, 4), rr(-3, 3) + d * 1.5, rr(-5, -1), 46, ['#9a6a3c', '#ffffff', '#6b4426', '#dceaf8'][i % 4], rr(3, 6), 0.24); break;
        case 'ghost': this.ghosts.push({ x, y, up: pl.grav < 0, cell: pl.anim.cell, left: (pl.facing < 0) !== pl.anim.flip, a: pl.visAngle, life: 12, max: 12, grounded: false, hr: pl.hr }); break;
      }
    }
    if (pl.overdrive > 0 && world.frame % 3 === 0) this.ghosts.push({ x: pl.x, y: pl.y, up: pl.grav < 0, cell: pl.anim.cell, left: (pl.facing < 0) !== pl.anim.flip, a: pl.visAngle, life: 14, max: 14, grounded: pl.grounded || pl.mode === 'grind', hr: pl.hr, gold: true });
    this.step();
  }

  step() {
    if (this.flash > 0) this.flash--;
    for (const q of this.p) { q.px = q.x; q.py = q.y; q.x += q.vx; q.y += q.vy; q.vy += q.g; q.vx *= 0.97; q.life--; }
    for (const q of this.ghosts) q.life--;
    for (const q of this.rings) q.life--;
    this.p = this.p.filter((q) => q.life > 0); this.ghosts = this.ghosts.filter((q) => q.life > 0); this.rings = this.rings.filter((q) => q.life > 0);
  }

  draw(ctx, cx, cy) {
    for (const q of this.p) { const s = Math.max(1, Math.round(q.size * Math.min(1, (q.life / q.max) * 1.6))); ctx.fillStyle = q.color; ctx.fillRect(Math.round(q.x - cx - s / 2), Math.round(q.y - cy - s / 2), s, s); }
    for (const q of this.rings) { const t = 1 - q.life / q.max, r = q.r1 * (1 - (1 - t) ** 2); ctx.strokeStyle = q.color; ctx.globalAlpha = 1 - t; ctx.lineWidth = Math.max(1, q.w * (1 - t)); ctx.beginPath(); ctx.arc(q.x - cx, q.y - cy, Math.max(0.5, r), 0, 6.3); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
}
