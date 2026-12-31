/*
 * check-crowd.mjs — js/crowd.js, js/names.js and the matchmaker, without a
 * browser: SIMULATED crowds on a pretend clock with late and lost packets.
 *
 *   node tools/check-crowd.mjs
 */
import assert from 'node:assert/strict';
import { createCrowd, pack, unpack, MOVE_MS } from '../js/crowd.js';
import { clean, roll, TEST, LONGEST } from '../js/names.js';
import { serve } from './match/local.mjs';

// ---- names
assert.equal(clean('  Ola\n  Nordmann '), 'Ola Nordmann');
assert.equal(clean('ring 98765432'), 'ring 987');
assert.equal(clean('http://x.no/<b>'), 'httpxnob');
assert.equal(clean('Åse-Marie’s 🦊'), 'Åse-Marie’s');
assert.equal(clean({}), '');
for (const [a, b] of Object.values(TEST.ROLL)) for (const x of a) for (const y of b) assert.equal(clean(`${x} ${y}`), `${x} ${y}`, `${x} ${y} is over ${LONGEST}`);
assert.notEqual(roll('nb', 'x'), 'x');

// ---- the packet
const rec = { id: 4e9, t: 123456, age: 300, x: -35.5, y: 27.25, z: 44, yaw: 3, fly: true, ground: false, sit: false, busy: true, zone: 4, rev: 7 };
const back = unpack(pack([rec]))[0];
for (const k of ['id', 't', 'age', 'fly', 'ground', 'sit', 'busy', 'zone', 'rev']) assert.equal(back[k], rec[k], k);
for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(back[k] - rec[k]) < 0.002, k);
assert.deepEqual(unpack(pack([rec]).slice(0, -1)), [], 'a cut packet says nothing');
assert.deepEqual(unpack(new Uint8Array(0)), []);

// ---- a crowd
function seeded(s) { return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; }; }

function world({ seed, loss = 0.02, spread = 30, caps = () => 8 }) {
  const rand = seeded(seed), queue = [], all = new Map(), stat = { bytes: new Map(), door: 0, dials: 0 };
  let time = 0, order = 0;
  const later = (ms, fn) => { queue.push({ at: time + ms, n: order++, fn }); };
  function enter(id) {
    const g = { id, x: (rand() - 0.5) * spread, y: 0, z: (rand() - 0.5) * spread, yaw: 0, goal: null, gone: false };
    const at = () => ({ x: g.x, y: 0, z: g.z, yaw: g.yaw, fly: false, ground: true, sit: false, busy: false });
    g.trail = [];
    g.crowd = createCrowd({
      id, me: at, look: { name: `Gopher ${id % 1000}`, worn: [] }, cap: caps(id), want: caps(id) < 8 ? 8 : 24, now: () => time, rand,
      onSignal: (from, sig) => hear(g, from, sig),
      // js/door.js: a newcomer's paperwork goes by way of the doorkeeper for its first twenty seconds, and back.
      elsewhere(to, from, sig) {
        const guest = all.get(to), pipe = guest?.pipe === g && time < guest.until;
        if (pipe) return stat.door++, later(60, () => hear(guest, from, sig)), true;
        if (from !== id || !g.pipe || g.pipe.gone || time > g.until) return false;
        const k = g.pipe;
        return stat.door++, later(60, () => (to === k.id ? hear(k, id, sig) : k.crowd.pass(to, id, sig))), true;
      },
      dial: (to) => { stat.dials++; g.crowd.signal(to, 'offer'); },
    });
    all.set(id, g);
    g.until = time + 20000;
    const keeper = g.pipe = [...all.values()].find((o) => o !== g && !o.gone);
    if (keeper) g.crowd.met([keeper.id, ...[...keeper.crowd.links.keys()].sort(() => rand() - 0.5).slice(0, 7)]);
    return g;
  }
  function hear(g, from, sig) {
    if (g.gone) return;
    if (sig === 'no') return g.crowd.failed(from);
    if (sig === 'answer') return connect(all.get(from), g.id);
    if (!g.crowd.links.has(from)) g.crowd.signal(from, g.crowd.room() ? 'answer' : 'no');
  }
  function connect(b, from) {
    const a = all.get(from);
    later(400, () => {
      if (a.gone || b.gone || b.crowd.links.has(a.id) || a.crowd.links.has(b.id)) return;
      const pipe = { open: true }, end = (me, them) => ({
        id: them.id,
        send(bytes) { stat.bytes.set(me.id, (stat.bytes.get(me.id) ?? 0) + bytes.length + 70); if (rand() > loss) later(20 + rand() * 40, () => pipe.open && !them.gone && them.crowd.bytes(me.id, bytes)); },
        say(o) { const s = JSON.stringify(o); later(30 + rand() * 30, () => !them.gone && them.crowd.text(me.id, JSON.parse(s))); return true; },
        close() { later(80, () => { pipe.open = false; if (!them.gone) them.crowd.closed(me.id); }); },
      });
      a.crowd.opened(end(a, b), true);
      b.crowd.opened(end(b, a), false);
    });
  }
  function run(ms) {
    for (const stop = time + ms; time < stop;) {
      time += MOVE_MS;
      queue.sort((p, q) => p.at - q.at || p.n - q.n);
      while (queue.length && queue[0].at <= time) queue.shift().fn();
      for (const g of all.values()) {
        if (g.gone) continue;
        if (g.walks !== false) {
          if (!g.goal || Math.hypot(g.goal.x - g.x, g.goal.z - g.z) < 0.3) g.goal = { x: (rand() - 0.5) * spread, z: (rand() - 0.5) * spread };
          g.yaw = Math.atan2(g.goal.x - g.x, g.goal.z - g.z);
          g.x += Math.sin(g.yaw) * 3.4 * MOVE_MS / 1000;
          g.z += Math.cos(g.yaw) * 3.4 * MOVE_MS / 1000;
        }
        g.crowd.tick();
      }
    }
  }
  return { all, run, enter, stat, here: () => [...all.values()].filter((g) => !g.gone), time: () => time };
}
const quantile = (list, q) => list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))];

/** How far off the picture is, for the five nearest and for everybody else. */
function errors(w) {
  const near = [], far = [];
  for (const g of w.here()) {
    const others = w.here().filter((o) => o !== g).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z));
    others.forEach((o, i) => {
      const f = g.crowd.folk.get(o.id);
      if (!f) return;
      const p = g.crowd.pose(f);
      (i < 5 ? near : far).push(Math.hypot(p.x - o.x, p.z - o.z));
    });
  }
  return { near, far };
}

for (const [n, seed] of [[2, 1], [5, 2], [30, 3], [100, 4]]) {
  const w = world({ seed, spread: n > 50 ? 60 : 30 });
  for (let i = 0; i < n; i++) { w.enter(1000 + i); w.run(100); }
  w.run(15000);
  w.stat.bytes.clear(); w.stat.dials = 0;
  const near = [], far = [];
  for (let i = 0; i < 200; i++) { w.run(MOVE_MS); if (i % 5 === 0) { const e = errors(w); near.push(...e.near); far.push(...e.far); } else errors(w); }
  let tied = 0, five = 0;
  for (const g of w.here()) for (const f of g.crowd.near().slice(0, 5)) { five++; tied += g.crowd.links.has(f.id); }
  const known = w.here().map((g) => g.crowd.folk.size), links = w.here().map((g) => g.crowd.links.size);
  const up = [...w.stat.bytes.values()].map((b) => b / 10 / 1000);
  console.log(`${n} gophers: knows ${Math.min(...known)}+ of ${n - 1}, connections up to ${Math.max(...links)}, nearest five off by ${quantile(near, 0.5).toFixed(2)} m (p95 ${quantile(near, 0.95).toFixed(2)}), rest ${far.length ? quantile(far, 0.5).toFixed(2) : '-'} m, ${Math.round(100 * tied / five)} % of them connected, upload up to ${Math.max(...up).toFixed(0)} kB/s, ${(w.stat.dials * 6 / n).toFixed(0)} calls each a minute`);
  assert.ok(Math.min(...known) >= Math.ceil((n - 1) * 0.95), `${n}: somebody knows only ${Math.min(...known)}`);
  assert.ok(Math.max(...links) <= 16, `${n}: ${Math.max(...links)} connections`);
  // 1 m, except in the hundred: 0.75 m was had there with 76 calls each a minute, 1.02 m with 32, and a phone would
  // rather have the second. Everybody here sprints without a stop, which no real crowd does.
  assert.ok(quantile(near, 0.5) < (n < 100 ? 1 : 1.5), `${n}: the nearest are ${quantile(near, 0.5).toFixed(2)} m off`);
  for (const g of w.here()) for (const f of g.crowd.folk.values()) assert.equal(f.name, `Gopher ${f.id % 1000}`, `${n}: a name missing`);

  // A third leave without a word: nobody may be left standing, and nobody present forgotten.
  if (n < 30) continue;
  const lost = w.here().slice(0, Math.floor(n / 3));
  for (const g of lost) { g.gone = true; for (const o of w.here()) o.crowd.closed(g.id); }
  w.run(20000);
  for (const g of w.here()) {
    for (const o of lost) assert.ok(!g.crowd.folk.has(o.id), `${n}: a ghost`);
    assert.ok(g.crowd.folk.size >= (w.here().length - 1) * 0.95, `${n}: after the departure somebody knows only ${g.crowd.folk.size} of ${w.here().length - 1}`);
  }
}

// Somebody who says goodbye is gone at once for a neighbour; a new name reaches everybody.
{
  const w = world({ seed: 9 });
  for (let i = 0; i < 12; i++) { w.enter(10 + i); w.run(100); }
  w.run(8000);
  w.all.get(12).crowd.relook({ name: 'Nytt Navn' });
  w.run(5000);
  for (const g of w.here()) if (g.id !== 12) assert.equal(g.crowd.folk.get(12).name, 'Nytt Navn');
  const g = w.all.get(11), close = [...g.crowd.links.keys()];
  g.crowd.leave(); g.gone = true; w.run(200);
  assert.ok(close.length && close.every((k) => !w.all.get(k).crowd.links.has(11)), 'goodbye not heard');
}

// Potatoes hold fewer connections and are told of fewer.
{
  const w = world({ seed: 11, caps: (id) => (id % 2 ? 4 : 8) });
  for (let i = 0; i < 30; i++) { w.enter(100 + i); w.run(100); }
  w.run(20000);
  for (const g of w.here()) assert.ok(g.crowd.links.size <= (g.id % 2 ? 12 : 16));
}

// Late news: they walk on a little, catch up at a run, and are never guessed through the ground.
{
  let time = 0;
  const c = createCrowd({ id: 1, me: () => ({ x: 0, y: 0, z: 0, yaw: 0 }), look: { name: '', worn: [] }, dial() {}, now: () => time, rand: () => 0.5 });
  c.opened({ id: 2, send() {}, say: () => true, close() {} }, true);
  const say = (x, y) => c.bytes(2, pack([{ id: 3, t: time + 1, age: 0, x, y, z: 0, yaw: 0, zone: 0, rev: 0 }]));
  let was = null, top = 0, far = 0;
  const watch = (ms) => { for (const end = time + ms; time < end; time += 20) { const p = c.pose(c.folk.get(3)); if (was) top = Math.max(top, Math.abs(p.x - was.x) / 0.02); assert.ok(p.y >= 0, 'through the ground'); far = p.x; was = { x: p.x }; } };
  for (let i = 0; i < 20; i++) { say(i * 0.9, i === 18 ? 2 : 0); watch(300); }
  watch(1500);
  assert.ok(far > 17.1 + 0.5 && far < 17.1 + 0.95, `walked on to ${far}`);
  say(22, 0); watch(3000);
  assert.ok(top <= 6.51, `drawn at ${top.toFixed(1)} m/s`);
  assert.ok(Math.abs(far - 22) < 1.5, 'did not catch up');
  say(60, 0); watch(100); say(60, 0); watch(3000);
  assert.ok(Math.abs(far - 60) < 0.01, 'a move is shown as one');
}

// Nonsense from a neighbour does nothing.
{
  const w = world({ seed: 12 });
  const a = w.enter(1), b = w.enter(2);
  w.run(4000);
  for (const m of [null, 7, { who: 'x' }, { are: [null, [77], [3, {}, {}]] }, { is: 5, name: 'x' }, { to: 9, from: -1, sig: 1 }, { want: 1e9 }]) a.crowd.text(2, m);
  a.crowd.bytes(2, new Uint8Array(500).fill(200));
  assert.equal(a.crowd.folk.get(2).name, 'Gopher 2');
  assert.ok(b.crowd.links.has(1));
}

// ---- our own broker speaks the public one's language, over real sockets on this machine
{
  const { server, open, port } = await serve({ port: 0 });
  const knock = (name, token, origin = 'http://localhost:7777') => new Promise((done) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/peerjs?key=peerjs&id=${name}&token=${token}`, { headers: { Origin: origin } }), c = { ws, got: [] };
    ws.onmessage = (e) => { c.got.push(JSON.parse(e.data)); done(c); };
    ws.onclose = ws.onerror = () => { c.shut = true; done(c); };
  });
  const rest = () => new Promise((r) => setTimeout(r, 60));
  const a = await knock('a', 1), b = await knock('b', 2);
  assert.equal(a.got[0].type, 'OPEN');
  assert.equal((await knock('a', 3)).got[0].type, 'ID-TAKEN');
  assert.ok((await knock('c', 4, 'https://elsewhere.example')).shut, 'another site');
  b.ws.send('{"type":"HEARTBEAT"}');
  b.ws.send(JSON.stringify({ type: 'OFFER', dst: 'a', src: 'z', payload: 'x'.repeat(3000) }));
  await rest();
  assert.equal(a.got[1].src, 'b', 'stamped with the real sender');
  assert.equal(a.got[1].payload.length, 3000);
  a.ws.close(); await rest();
  assert.deepEqual([...open.keys()], ['b'], 'a name is free once its holder has gone');
  server.close();
}
console.log('crowd ok');
process.exit(0);
