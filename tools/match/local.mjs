/*
 * local.mjs — our own matchmaker, for tests: worker.js's Door behind a small
 * WebSocket server, so what is tested is what would be deployed. No packages.
 *
 *   node tools/match/local.mjs [port] [address]     8795; this machine, and that address too
 */
import http from 'node:http';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Door } from './worker.js';

export function serve({ port = 8795, host = '127.0.0.1' } = {}) {
  const open = new Set();
  const door = new Door({ getWebSockets: () => [...open] });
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
    let note = null, held = Buffer.alloc(0);
    const ws = {
      send: (s) => frame(1, Buffer.from(s)),
      close: (code = 1000) => { open.delete(ws); frame(8, Buffer.from([code >> 8, code & 255])); socket.end(); },
      serializeAttachment: (v) => { note = v; },
      deserializeAttachment: () => note,
    };
    const gone = () => { open.delete(ws); socket.destroy(); };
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
        const text = body.toString();
        if (text === 'ping') ws.send('pong');
        else door.webSocketMessage(ws, text);
      }
    });
    open.add(ws);
    door.enter(ws, Number(new URL(req.url, 'http://x').searchParams.get('id')));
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
