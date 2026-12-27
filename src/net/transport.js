// The line between the players. This is the only file that knows Ably; the rest of the game
// would not notice if something else carried the messages.
// https://ably.com/docs/getting-started/javascript

import { channelsOf } from './protocol.js';

/**
 * Join the channels of a room.
 *   Ably       the library (src/net/vendor/ably.min.js)
 *   getToken   asks the backend for a token. Ably calls it now, and again before each token runs out
 *   realtime   where the servers are. Empty for the real Ably; the stand-in on your own computer needs it
 *   on         room(data) from the backend, move(id, data) from a player, here(ids) who is connected,
 *              state(name, gone) of the connection, gap() when messages may have been missed
 */
export function connect({ Ably, room, me, getToken, realtime, on }) {
  const names = channelsOf(room), client = Ably.createClient({
    clientId: me, echoMessages: false, queueMessages: false, ...realtime, logLevel: 0, disconnectedRetryTimeout: 3000, suspendedRetryTimeout: 10000,
    authCallback: (_, done) => getToken().then((t) => done(null, t), (e) => done({ code: e.status === 403 || e.status === 404 ? 40300 : 40170, statusCode: e.status === 403 || e.status === 404 ? 403 : 500, message: e.message }, null)), // 403 tells Ably to give up, anything else to try again
  });
  const server = client.channels.get(names.server), moves = client.channels.get(names.moves), quiet = () => {}; let closed = false;
  const roll = () => server.presence.get().then((list) => { if (!closed) on.here(new Set(list.map((m) => m.clientId))); }, quiet);
  client.connection.on((c) => { if (closed) return; if (c.current === 'failed') console.warn('Ably: ' + c.reason?.message); on.state(c.current, c.current === 'failed' || c.reason?.statusCode === 403); });
  server.on('attached', (c) => { if (closed) return; server.presence.enter().catch(quiet); if (!c.resumed) on.gap(); roll(); }); // the first time counts too: the room may have changed since we asked for the token
  server.subscribe('room', (m) => { if (!closed) on.room(m.data); }).catch(quiet);
  server.presence.subscribe(() => { if (!closed) roll(); }).catch(quiet);
  moves.subscribe('m', (m) => { if (!closed && m.clientId) on.move(m.clientId, m.data); }).catch(quiet); // Ably fills in clientId from the token, so nobody can write as somebody else
  return {
    /** Positions are only worth something right now, so they are dropped while the line is down. */
    send(data) { if (!closed && client.connection.state === 'connected' && moves.state === 'attached') moves.publish('m', data).catch(quiet); },
    close() { closed = true; client.close(); },
  };
}
