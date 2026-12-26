// Minimal PNG read/write (8-bit RGBA), so the tools need no image library.
import fs from 'node:fs';
import zlib from 'node:zlib';

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'ascii'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };

export function writePNG(file, buf) {
  const { w, h } = buf, raw = Buffer.alloc((w * 4 + 1) * h), src = Buffer.from(buf.data.buffer, buf.data.byteOffset, w * h * 4);
  for (let y = 0; y < h; y++) src.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}

export function readPNG(file) {
  const b = fs.readFileSync(file), id = [];
  let o = 8, w = 0, h = 0;
  while (o < b.length) {
    const l = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + l);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[9] !== 6 || d[12]) throw new Error(`${file}: only 8-bit RGBA, non-interlaced PNGs are supported`); }
    if (t === 'IDAT') id.push(d);
    o += 12 + l;
  }
  const r = zlib.inflateSync(Buffer.concat(id)), s = w * 4, out = new Uint8ClampedArray(s * h);
  for (let y = 0; y < h; y++) {
    const f = r[y * (s + 1)];
    for (let x = 0; x < s; x++) {
      const a = x >= 4 ? out[y * s + x - 4] : 0, u = y ? out[(y - 1) * s + x] : 0, c = x >= 4 && y ? out[(y - 1) * s + x - 4] : 0;
      let q = r[y * (s + 1) + 1 + x];
      if (f === 1) q += a; else if (f === 2) q += u; else if (f === 3) q += (a + u) >> 1;
      else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); q += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      out[y * s + x] = q & 255;
    }
  }
  return { w, h, data: out, u32: new Uint32Array(out.buffer) };
}

/** 16-bit WAV from one or two channels of samples in -1..1. */
export function writeWAV(file, channels, rate) {
  const n = channels[0].length, c = channels.length, b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  for (let i = 0, o = 44; i < n; i++) for (const x of channels) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), o); o += 2; }
  fs.writeFileSync(file, b);
}
