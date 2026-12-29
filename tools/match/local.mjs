/*
 * local.mjs — a broker of our own, for tests: the part of PeerJS's server that
 * js/door.js uses, so that what is tested is the code that runs live and the
 * public one is left in peace. No packages.
 *
 *   node tools/match/local.mjs [port] [address]     8795; this machine, and that address too
 */
import http from 'node:http';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function serve({ port = 8795, host = '127.0.0.1' } = {}) {
  const open = new Map(); // name -> { ws, token }
  function enter(ws, name, token) {
    const had = open.get(name);
    if (had && had.token !== token) { ws.send('{"type":"ID-TAKEN","payload":{"msg":"ID is taken"}}'); return ws.close(); }
    open.set(ws.name = name, { ws, token });
    ws.send('{"type":"OPEN"}');
  }
  function hear(ws, text) {
    const m = JSON.parse(text);
    if (!m.dst) return; // a heartbeat
    const to = open.get(m.dst);
    if (to) to.ws.send(JSON.stringify({ ...m, src: ws.name }));
    // The real one keeps it five seconds in case the name turns up.
    else if (m.type === 'OFFER') setTimeout(() => ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: ws.name })), 5000).unref();
  }
  const server = http.createServer((_, res) => res.writeHead(426).end());
  const upgrade = (req, socket) => {
    // Any page this machine or the tailnet serves on 7777, and nothing on the public web.
    if (!/^http:\/\/(localhost|127\.0\.0\.1|100\.[\d.]+|192\.168\.[\d.]+|[a-z0-9-]+)(:\d+)?$/.test(req.headers.origin ?? '')) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    const key = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
    const frame = (op, body) => {
      const n = body.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
      if (socket.writable) socket.write(Buffer.concat([head, body]));
    };
    let held = Buffer.alloc(0);
    const ws = {
      send: (s) => frame(1, Buffer.from(s)),
      close: () => { leave(); frame(8, Buffer.from([3, 232])); socket.end(); },
    };
    const leave = () => { if (open.get(ws.name)?.ws === ws) open.delete(ws.name); };
    const gone = () => { leave(); socket.destroy(); };
    socket.on('close', gone).on('error', gone).on('data', (chunk) => {
      held = Buffer.concat([held, chunk]);
      for (;;) {
        if (held.length < 6) return;
        const op = held[0] & 15, short = held[1] & 127, at = short === 126 ? 4 : 2;
        // Browsers never split messages this small, and nothing here is bigger than 64 KB.
        if (short === 127 || !(held[1] & 128) || !(held[0] & 128)) return gone();
        const n = short === 126 ? held.readUInt16BE(2) : short;
        if (held.length < at + 4 + n) return;
        const mask = held.subarray(at, at + 4), body = Buffer.from(held.subarray(at + 4, at + 4 + n)).map((b, i) => b ^ mask[i & 3]);
        held = held.subarray(at + 4 + n);
        if (op === 8) return ws.close();
        if (op !== 1) continue;
        try { hear(ws, body.toString()); } catch { return gone(); }
      }
    });
    const q = new URL(req.url, 'http://x').searchParams;
    enter(ws, q.get('id') ?? '', q.get('token'));
  };
  server.on('upgrade', upgrade);
  return new Promise((r) => server.listen(port, host, () => r({ server, open, upgrade, port: server.address().port })));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { port, upgrade } = await serve({ port: +(process.argv[2] ?? 8795) }), also = process.argv[3];
  // One door, two ways to it: a phone on the tailnet meets whoever sits at localhost.
  if (also) http.createServer((_, res) => res.writeHead(426).end()).on('upgrade', upgrade).listen(port, also);
  console.log(`matchmaker for tests on ${port}`);
}
