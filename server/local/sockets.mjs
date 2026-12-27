// The little bit of WebSocket the stand-in needs, on top of Node's own http server: text
// frames, ping and close. Only for playing and testing on your own computer.
import crypto from 'node:crypto';

const frame = (op, data) => { const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : null; if (!h) throw new Error('message too large'); return Buffer.concat([h, data]); };

/** Answer an upgrade request. Returns { send(text), close(), onText, onClose }. */
export function accept(req, socket) {
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
  const ws = { open: true, onText: () => {}, onClose: () => {}, send: (t) => { if (ws.open) socket.write(frame(1, Buffer.from(t))); }, close: () => { if (!ws.open) return; socket.write(frame(8, Buffer.alloc(0))); end(); }, cut: () => end() };
  const end = () => { if (!ws.open) return; ws.open = false; socket.destroySoon?.(); ws.onClose(); };
  let buf = Buffer.alloc(0), parts = [];
  socket.setNoDelay(true); socket.on('error', end); socket.on('close', end);
  socket.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (ws.open && buf.length >= 2) {
      const op = buf[0] & 15, last = buf[0] & 128, masked = buf[1] & 128; let n = buf[1] & 127, at = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) return end();
      if (!masked) return end(); if (buf.length < at + 4 + n) return; const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) data[i] ^= mask[i & 3]; buf = buf.subarray(at + 4 + n);
      if (op === 8) return ws.close(); if (op === 9) { socket.write(frame(10, data)); continue; } if (op > 2) continue;
      parts.push(data); if (last) { const t = Buffer.concat(parts).toString(); parts = []; ws.onText(t); }
    }
  });
  return ws;
}
