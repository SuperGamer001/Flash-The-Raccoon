// Stands in for Ably on your own computer, so rooms can be tried and tested without an
// account and without the internet. The real Ably library talks to it. It checks tokens
// and what they allow just as strictly, asks for a new token before the old one runs out,
// and keeps presence. It is not a copy of Ably: no history, no batching, one process.
import crypto from 'node:crypto';
import { accept } from './sockets.mjs';

const A = { HEARTBEAT: 0, ACK: 1, NACK: 2, CONNECTED: 4, DISCONNECTED: 6, CLOSE: 7, CLOSED: 8, ERROR: 9, ATTACH: 10, ATTACHED: 11, DETACH: 12, DETACHED: 13, PRESENCE: 14, MESSAGE: 15, SYNC: 16, AUTH: 17 };
const MODE = { presence: 1 << 16, publish: 1 << 17, subscribe: 1 << 18, presence_subscribe: 1 << 19 }, HAS_PRESENCE = 1;
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b), id = () => crypto.randomBytes(8).toString('hex');

export class StandIn {
  /** key is what ABLY_API_KEY holds. renew: ask for a new token this many ms before the old one ends. */
  constructor(key, { renew = 30e3 } = {}) { [this.name, this.secret] = key.split(':'); this.basic = 'Basic ' + btoa(key); this.renew = renew; this.links = new Set(); this.counts = { in: 0, out: 0 }; this.revoked = new Map(); }

  read(token) {
    const [h, p, s] = String(token ?? '').split('.'); if (!s) return null;
    if (!same(crypto.createHmac('sha256', this.secret).update(`${h}.${p}`).digest(), Buffer.from(s, 'base64url'))) return null;
    const head = JSON.parse(Buffer.from(h, 'base64url')), t = JSON.parse(Buffer.from(p, 'base64url')); if (head.alg !== 'HS256' || head.kid !== this.name || t.exp * 1000 <= Date.now() || !t['x-ably-clientId']) return null;
    if ((this.revoked.get(t['x-ably-clientId']) ?? -1) >= t.iat * 1000) return null;
    return { clientId: t['x-ably-clientId'], can: JSON.parse(t['x-ably-capability']), exp: t.exp * 1000 };
  }

  upgrade(req, socket) {
    const q = new URL(req.url, 'http://x').searchParams, ws = accept(req, socket), link = { ws, id: id(), key: id(), on: new Map(), echo: q.get('echo') !== 'false', timers: [] }, say = (m) => ws.send(JSON.stringify(m)); link.say = say;
    const wrong = { action: A.ERROR, error: { code: 40142, statusCode: 401, message: 'Token expired or invalid' } };
    link.enter = (token) => { const who = this.read(token); if (!who || (link.who && link.who.clientId !== who.clientId)) { say(wrong); ws.close(); return false; } link.who = who; link.timers.forEach(clearTimeout);
      link.timers = [setTimeout(() => say({ action: A.AUTH }), Math.max(0, who.exp - Date.now() - this.renew)), setTimeout(() => { say({ ...wrong, action: A.DISCONNECTED }); ws.close(); }, who.exp - Date.now())]; // like Ably: a reminder first, then out
      say({ action: A.CONNECTED, connectionId: link.id, connectionKey: link.key, connectionDetails: { clientId: who.clientId, connectionKey: link.key, maxMessageSize: 65536, maxInboundRate: 50, maxFrameSize: 65536, connectionStateTtl: 120000, maxIdleInterval: 15000, serverId: 'stand-in' } }); return true; };
    ws.onClose = () => { link.timers.forEach(clearTimeout); clearInterval(link.beat); this.links.delete(link); for (const [name, c] of link.on) if (c.present) this.presence(link, name, 3); };
    if (!link.enter(q.get('access_token'))) return; this.links.add(link); link.beat = setInterval(() => say({ action: A.HEARTBEAT }), 10e3); link.beat.unref();
    ws.onText = (t) => { try { this.hear(link, JSON.parse(t)); } catch (e) { console.error('stand-in: ' + e.message); ws.close(); } };
  }
  may(link, channel, what) { const c = link.who.can[channel]; return !!c && (c.includes(what) || c.includes('*')); }
  hear(link, m) {
    const no = { code: 40160, statusCode: 401, message: 'Channel denied access based on given capability' };
    switch (m.action) {
      case A.HEARTBEAT: return link.say({ action: A.HEARTBEAT, id: m.id });
      case A.CLOSE: link.say({ action: A.CLOSED }); return link.ws.close();
      case A.AUTH: return link.enter(m.auth?.accessToken);
      case A.ATTACH: {
        if (!link.who.can[m.channel]) return link.say({ action: A.ERROR, channel: m.channel, error: no });
        const old = link.on.get(m.channel), c = { present: old?.present ?? null, serial: 0 }; link.on.set(m.channel, c); const here = this.here(m.channel);
        link.say({ action: A.ATTACHED, channel: m.channel, channelSerial: id(), flags: Object.keys(MODE).reduce((f, k) => f | (this.may(link, m.channel, k === 'presence_subscribe' ? 'subscribe' : k) ? MODE[k] : 0), here.length ? HAS_PRESENCE : 0) });
        if (here.length && this.may(link, m.channel, 'subscribe')) link.say({ action: A.SYNC, channel: m.channel, channelSerial: 'sync:', presence: here }); return;
      }
      case A.DETACH: link.on.delete(m.channel); return link.say({ action: A.DETACHED, channel: m.channel });
      case A.MESSAGE: {
        const bad = !this.may(link, m.channel, 'publish') || m.messages.some((q) => q.clientId && q.clientId !== link.who.clientId); link.say({ action: bad ? A.NACK : A.ACK, msgSerial: m.msgSerial, count: 1, ...(bad ? { error: no } : {}) }); if (bad) return;
        return this.spread(m.channel, m.messages.map((q) => ({ name: q.name, data: q.data, encoding: q.encoding, clientId: link.who.clientId })), link);
      }
      case A.PRESENCE: {
        const bad = !this.may(link, m.channel, 'presence') || m.presence.some((q) => q.clientId && q.clientId !== link.who.clientId); link.say({ action: bad ? A.NACK : A.ACK, msgSerial: m.msgSerial, count: 1, ...(bad ? { error: no } : {}) }); if (bad) return;
        for (const q of m.presence) this.presence(link, m.channel, q.action, m.msgSerial, q.data); return;
      }
    }
  }
  here(channel) { return [...this.links].flatMap((l) => { const p = l.on.get(channel)?.present; return p ? [{ ...p, action: 1 }] : []; }); }
  presence(link, channel, action, serial = 1e6, data) {
    const c = link.on.get(channel), m = { id: `${link.id}:${serial}:0`, action, clientId: link.who.clientId, connectionId: link.id, timestamp: Date.now(), data }; if (c) c.present = action === 3 ? null : m;
    for (const l of this.links) if (l.on.has(channel) && this.may(l, channel, 'subscribe')) { this.counts.out++; l.say({ action: A.PRESENCE, channel, id: `${link.id}:${serial}`, connectionId: link.id, timestamp: m.timestamp, presence: [m] }); }
  }
  spread(channel, messages, from = null) {
    this.counts.in++;
    for (const l of this.links) if (l.on.has(channel) && this.may(l, channel, 'subscribe') && (l !== from || l.echo)) { this.counts.out++; l.say({ action: A.MESSAGE, channel, id: id(), connectionId: from?.id ?? 'server', timestamp: Date.now(), channelSerial: id(), messages }); }
  }

  /** What the backend sends over plain HTTP. Returns [status, body], or null when the address is not one of Ably's. */
  rest(path, auth, text) {
    const ch = /^\/channels\/([^/]+)\/messages$/.exec(path), rv = /^\/keys\/([^/]+)\/revokeTokens$/.exec(path); if (!ch && !rv) return null; if (auth !== this.basic) return [401, { error: { code: 40101, message: 'Invalid credentials' } }];
    const body = JSON.parse(text);
    if (ch) { this.spread(decodeURIComponent(ch[1]), [{ name: body.name, data: typeof body.data === 'string' ? body.data : JSON.stringify(body.data), encoding: typeof body.data === 'string' ? undefined : 'json' }]); return [201, {}]; }
    for (const t of body.targets) { const who = t.replace(/^clientId:/, ''); this.revoked.set(who, Date.now()); for (const l of [...this.links]) if (l.who.clientId === who) { l.say({ action: A.DISCONNECTED, error: { code: 40141, statusCode: 401, message: 'Token revoked' } }); l.ws.close(); } } return [200, []];
  }
  /** Drop everybody without a word, as a bad line would. */
  cut() { for (const l of [...this.links]) l.ws.cut(); }
}
