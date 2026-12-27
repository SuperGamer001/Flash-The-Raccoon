// The backend's own line to Ably, over plain HTTPS. This is the only place that uses the key itself.

export class Ably {
  // fetch is wrapped because Cloudflare refuses it as a method of another object
  constructor(key, { base = 'https://main.realtime.ably.net', fetch: f = (...a) => fetch(...a) } = {}) { this.key = key; this.base = base; this.fetch = f; }
  async post(path, body) { // clientType=server: this is not a player, so Ably does not count it as one
    const r = await this.fetch(`${this.base}${path}?clientType=server`, { method: 'POST', headers: { authorization: this.key.basic, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`Ably answered ${r.status} to ${path.split('/')[1]}: ${(await r.text()).slice(0, 200)}`);
  }
  publish(channel, name, data) { return this.post(`/channels/${encodeURIComponent(channel)}/messages`, { name, data }); }
  /** Make the tokens of these players worthless at once. Needs "Revocable tokens" on the key; without it they run out by themselves. */
  revoke(ids) { return this.post(`/keys/${this.key.name}/revokeTokens`, { targets: ids.map((id) => `clientId:${id}`) }); }
}
