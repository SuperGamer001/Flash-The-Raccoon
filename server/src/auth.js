// Who somebody is, and what they may do. Uses Web Crypto only, so it runs in Node and on Cloudflare.
//
// A pass is how the backend recognizes a player again: a random id with a signature. The
// player's game keeps it, but cannot make or change one. An Ably token is what the player
// shows to Ably: one player, one room, ten minutes.

import { capabilityOf } from '../../src/net/protocol.js';

export const TOKEN_FOR = 600, PASS_FOR = 400 * 86400; // seconds
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hmac = (raw, uses) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, uses);
const sign = async (raw, text) => crypto.subtle.sign('HMAC', await hmac(raw, ['sign']), enc.encode(text));

/** ABLY_API_KEY is "app.key:secret". null when it is missing or does not look like that. */
export function readKey(text) {
  const m = /^([\w-]+\.[\w-]+):([\w-]+)$/.exec(String(text ?? '').trim());
  return m ? { name: m[1], secret: m[2], basic: 'Basic ' + btoa(m[0]) } : null;
}
export const randomId = (bytes = 12) => b64(crypto.getRandomValues(new Uint8Array(bytes)));

/** Passes are signed with a key of their own that follows from the Ably key, so there is only one secret to look after. */
const passKey = (key) => sign(enc.encode(key.secret), 'flash guest pass, version 1');
export async function makePass(key, id, now) {
  const body = b64(enc.encode(JSON.stringify({ id, iat: Math.floor(now / 1000) }))); return `${body}.${b64(await sign(await passKey(key), body))}`;
}
/** The player id in a pass, or null when the pass is not one of ours. */
export async function readPass(key, pass, now) {
  const [body, sig, more] = String(pass ?? '').split('.'); if (!body || !sig || more !== undefined || pass.length > 300) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await hmac(await passKey(key), ['verify']), unb64(sig), enc.encode(body)))) return null;
    const { id, iat } = JSON.parse(dec.decode(unb64(body))), age = now / 1000 - iat; return typeof id === 'string' && age > -300 && age < PASS_FOR ? id : null;
  } catch { return null; }
}

/** An Ably JWT for one player in one room. https://ably.com/docs/auth/token/jwt */
export async function ablyToken(key, playerId, roomId, now) {
  const iat = Math.floor(now / 1000), part = (o) => b64(enc.encode(JSON.stringify(o)));
  const text = `${part({ typ: 'JWT', alg: 'HS256', kid: key.name })}.${part({ iat, exp: iat + TOKEN_FOR, 'x-ably-capability': JSON.stringify(capabilityOf(roomId)), 'x-ably-clientId': playerId })}`;
  return `${text}.${b64(await sign(enc.encode(key.secret), text))}`;
}
