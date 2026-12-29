/*
 * NOT USED AND NOT DEPLOYED: the arcade meets through the public broker (js/door.js).
 *
 * worker.js — the arcade's matchmaker: it stands at the door and introduces.
 *
 * A newcomer opens a socket, is told the numbers of a few who are already in,
 * and can pass a connection's paperwork to somebody by number. After that the
 * browsers talk to each other, and even new neighbours are found through old
 * ones (js/crowd.js), so this carries no positions, no names and no play.
 *
 * NOT DEPLOYED. For Cloudflare: one Worker with a Durable Object, class
 * `Door`, bound as DOOR, SQLite-backed (the free plan's kind; nothing is ever
 * stored). It hibernates between messages, and `ping` is answered without
 * waking it. The same class serves tests on this machine: local.mjs.
 *
 * Nothing is logged or kept, addresses included. Keep Workers Logs off (hub
 * CLAUDE.md §1).
 */
const ORIGINS = ['https://gophercloud.games', 'https://ivaruf.github.io'];
const INTRODUCE = 6;
const BYTES = 16384;
const BURST = 80, REFILL = 4; // messages, and messages a second

export class Door {
  constructor(ctx) {
    this.ctx = ctx;
    if (typeof WebSocketRequestResponsePair !== 'undefined')
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const id = Number(new URL(request.url).searchParams.get('id'));
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.enter(server, id);
    return new Response(null, { status: 101, webSocket: client });
  }

  who(ws) { return ws.deserializeAttachment(); }

  enter(ws, id) {
    const all = this.ctx.getWebSockets().filter((w) => w !== ws && this.who(w));
    if (!Number.isInteger(id) || id < 1 || id > 0xffffffff || all.some((w) => this.who(w).id === id)) return ws.close(4009, 'number taken');
    ws.serializeAttachment({ id, left: BURST, at: Date.now() });
    this.introduce(ws, all);
  }

  introduce(ws, all) {
    const ids = all.map((w) => this.who(w).id), some = [];
    while (some.length < INTRODUCE && ids.length) some.push(ids.splice(Math.floor(Math.random() * ids.length), 1)[0]);
    ws.send(JSON.stringify({ in: some }));
  }

  webSocketMessage(ws, data) {
    const me = this.who(ws);
    if (!me || typeof data !== 'string' || data.length > BYTES) return ws.close(4000, 'no');
    const at = Date.now(), left = Math.min(BURST, me.left + ((at - me.at) / 1000) * REFILL) - 1;
    if (left < 0) return ws.close(4029, 'too fast');
    ws.serializeAttachment({ id: me.id, left, at });
    let m;
    try { m = JSON.parse(data); } catch { return; }
    const all = this.ctx.getWebSockets().filter((w) => w !== ws && this.who(w));
    if (m?.more) return this.introduce(ws, all);
    // Stamped here: nobody can knock in another's name.
    const to = all.find((w) => this.who(w).id === m?.to);
    if (to && m.sig) to.send(JSON.stringify({ from: me.id, sig: m.sig }));
  }

  webSocketClose(ws) { try { ws.close(); } catch { /* already */ } }
  webSocketError() {}
}

export default {
  async fetch(request, env) {
    if (!ORIGINS.includes(request.headers.get('Origin'))) return new Response('forbidden', { status: 403 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('a door for sockets', { status: 426 });
    return env.DOOR.get(env.DOOR.idFromName('sky')).fetch(request);
  },
};
