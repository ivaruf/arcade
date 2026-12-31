/**
 * crowd.js — who else is in the arcade, and how word of them gets round.
 *
 * Nobody is in charge here. Every visitor owns their own gopher and tells it
 * to a handful of neighbours, and nobody has to agree on anything: a gopher
 * drawn a hand's breadth out of place harms no one, so there is no vote, no
 * host and no roster. That is what lets the crowd have no size limit.
 *
 *   NEAR   a connection to each of the nearest few. Twenty positions a second
 *          while moving, one a second standing still.
 *   FAR    three times a second each neighbour also passes on what it knows of
 *          others, the ones nearest to whoever is listening first. So the far
 *          end of the sky is about a second late, and costs the same however
 *          many are there.
 *   LONG   two connections made at random and kept. Without them the clouds
 *          would turn into islands that never hear of each other.
 *
 * As you walk, new neighbours come near: they are dialled by way of whoever
 * told us about them, so the matchmaker is only needed at the door.
 *
 * This file knows no browser, no Babylon and no WebRTC: `dial` is handed in.
 * tools/check-crowd.mjs runs dozens of these against each other.
 */
import { clean } from './names.js';

export const MOVE_MS = 50; // twenty a second
const RELAY_MS = 200; // through Cloudflare's relay, which has a monthly allowance
const STILL_MS = 1000;
const AWAY_MS = 120; // a neighbour across the sky does not see the difference
const CLOSE = 12; // metres
const WORD_MS = 300;
const TEND_MS = 1000;
const FORGET_MS = 8000;
const KNOWN = 300; // remembered at once; the farthest are let go first
const LONG = 2;
const SPARE = 6; // room for neighbours who picked us
const RECORD = 19;
const UNIT = 500; // positions to 2 mm, +-65 m: the sky is 36 by 45
const AGE = 25; // how old news is, in steps of this many ms: up to 6 s, and nothing older than 5 is passed on
const HOPS = 5;
const PACE = 6.5; // nobody is drawn faster than this sideways, in m/s: a little over flying (6) and sprinting (5.95) in main.js
const ON_MS = 300; // when the news runs out, somebody walking is drawn walking on for this long

const FLY = 1, GROUND = 2, SIT = 4, BUSY = 8, ZONE = 4; // the zone is a number 0-7 from bit 4; 0 is common ground, and what older builds send

const number = (v) => Number.isInteger(v) && v > 0 && v <= 0xffffffff;
/** Zones share coordinates, so somebody in another one is not near however close the numbers are. */
const APART = 1e4;
const far2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 + (a.zone && b.zone && a.zone !== b.zone ? APART : 0);

function write(view, at, id, t, age, s, rev) {
  const pos = (v) => Math.max(-32767, Math.min(32767, Math.round(v * UNIT)));
  view.setUint32(at, id);
  view.setUint32(at + 4, t);
  view.setUint8(at + 8, Math.min(255, Math.round(age / AGE)));
  view.setInt16(at + 9, pos(s.x));
  view.setInt16(at + 11, pos(s.y));
  view.setInt16(at + 13, pos(s.z));
  view.setUint8(at + 15, Math.round((s.yaw / (Math.PI * 2)) * 256) & 255);
  view.setUint8(at + 16, (s.fly ? FLY : 0) | (s.ground ? GROUND : 0) | (s.sit ? SIT : 0) | (s.busy ? BUSY : 0) | ((s.zone ?? 0) << ZONE));
  view.setUint16(at + 17, rev & 0xffff);
}

function read(view, at) {
  const flags = view.getUint8(at + 16);
  return {
    id: view.getUint32(at), t: view.getUint32(at + 4), age: view.getUint8(at + 8) * AGE,
    x: view.getInt16(at + 9) / UNIT, y: view.getInt16(at + 11) / UNIT, z: view.getInt16(at + 13) / UNIT,
    yaw: (view.getUint8(at + 15) / 256) * Math.PI * 2,
    fly: !!(flags & FLY), ground: !!(flags & GROUND), sit: !!(flags & SIT), busy: !!(flags & BUSY), zone: (flags >> ZONE) & 7,
    rev: view.getUint16(at + 17),
  };
}

/** One packet: the sender's own gopher, or word of up to 255 others. */
export function pack(list) {
  const view = new DataView(new ArrayBuffer(1 + list.length * RECORD));
  view.setUint8(0, list.length);
  list.forEach((r, i) => write(view, 1 + i * RECORD, r.id, r.t, r.age, r, r.rev));
  return new Uint8Array(view.buffer);
}
export function unpack(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = bytes.byteLength ? view.getUint8(0) : 0;
  if (!n || bytes.byteLength !== 1 + n * RECORD) return []; // nothing half-read
  return Array.from({ length: n }, (_, i) => read(view, 1 + i * RECORD)).filter((r) => r.id);
}

/** What a gopher is called and wears, as another device sent it. */
function readLook(name, worn) {
  return {
    name: clean(name),
    worn: Array.isArray(worn) ? worn.filter((w) => typeof w === 'string' && w.length < 24).slice(0, 8) : [],
  };
}

/**
 * id      this visit's number, not a person: a new one every time
 * me()    { x, y, z, yaw, fly, ground, sit, busy, zone }
 * look    { name, worn: [accessory ids] }
 * dial(id)  start connecting; opened() or failed() is called later
 * elsewhere(to, from, sig)  paperwork for somebody no neighbour knows of; true if it found a way
 * atDoor(id)  is this one at our door now?
 * cap     neighbours to hold; want  how many others to be told about at a time
 */
export function createCrowd({ id, me, look, dial, onSignal = () => {}, elsewhere = () => false, atDoor = () => false, cap = 8, want = 24, now = () => performance.now(), rand = Math.random }) {
  const born = now();
  const links = new Map(); // id -> link
  const folk = new Map(); // id -> somebody we know of
  const dialling = new Map(); // id -> { at, long }
  const refused = new Map(); // id -> when to try again
  const doorstep = new Set(); // ids the matchmaker gave us
  const back = new Map(); // id -> the neighbour whose way its paperwork came: somebody new is answered before word of them gets round
  let brief = true, rev = 1, tended = -Infinity, worded = -Infinity, swapped = -Infinity, moved = null;

  const clock = () => Math.max(1, Math.round(now() - born));
  const own = () => ({ id, t: clock(), age: 0, rev, ...me() });

  function meet(rec, from, direct) {
    if (rec.id === id) return;
    const at = now();
    let f = folk.get(rec.id);
    if (!f) {
      if (rec.age > FORGET_MS) return;
      f = { id: rec.id, name: '', worn: [], lookRev: 0, rev: 0, t: 0, fresh: 0, direct: false, via: from, snaps: [], offset: Infinity, delay: direct ? 110 : 700, gap: 450, seen: at };
      folk.set(rec.id, f);
    }
    // What somebody says of themselves outranks what others say about them.
    if (!direct && links.has(rec.id)) return;
    if (rec.t <= f.t && !(direct && !f.direct)) return;
    if (direct && !f.direct) f.snaps.length = 0, f.offset = Infinity;
    f.direct = direct;
    f.via = from;
    f.t = rec.t;
    f.rev = rec.rev;
    f.fresh = at - rec.age;
    Object.assign(f, { x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw, fly: rec.fly, ground: rec.ground, sit: rec.sit, busy: rec.busy, zone: rec.zone });
    // Their clock against ours: the quickest packet so far had the least delay in it, and the slow leak lets a
    // clock that drifts, or a line that got longer for good, be believed after a while.
    f.offset = Math.min(f.offset + 1, f.fresh - rec.t);
    const last = f.snaps.at(-1);
    // How stale the picture had become when this came, on average: what the delay has to cover. The worst of late was
    // used until v2.48.0, and drew everybody farther behind than most news needs; pose() bridges the odd late piece instead.
    if (last && !direct) f.gap += (at - f.offset - last.t - f.gap) / 8;
    // Standing still is told once a second. The first step after that must not become a second-long slide.
    if (direct && last && rec.t - last.t > 300) f.snaps.push({ ...last, t: rec.t - 60 });
    f.snaps.push({ t: rec.t, x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw });
    if (f.snaps.length > 12) f.snaps.shift();
  }

  /**
   * Where to draw somebody now: a little in the past, between two places they really were. When the news is later than
   * that they walk on a little, and what they are then behind or beside is caught up at a run, never in a leap.
   */
  function pose(f, out = {}) {
    const at = now(), most = (PACE * (at - f.seen)) / 1000;
    const aim = !f.direct ? Math.min(1500, f.gap + 50) : links.get(f.id)?.relay ? 320 : far2(f, me()) < CLOSE * CLOSE ? 110 : 220;
    const step = (at - f.seen) * 0.4;
    f.seen = at;
    f.delay += Math.max(-step, Math.min(step, aim - f.delay));
    const t = at - f.offset - f.delay, S = f.snaps;
    let i = S.length - 1;
    while (i > 0 && S[i - 1].t > t) i--;
    const b = S[i], a = S[i - 1] ?? b;
    let k = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1;
    if (far2(a, b) > 64) k = 1; // stood up from a bench, or fetched by the cloud: not a flight
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    out.x = a.x + (b.x - a.x) * k;
    out.y = a.y + (b.y - a.y) * k;
    out.z = a.z + (b.z - a.z) * k;
    out.yaw = a.yaw + turn * k;
    const over = t - b.t, span = b.t - a.t;
    // Sideways only: a jump guessed onwards would go through the ground.
    if (over > 0 && span > 20 && k === 1 && !f.sit && !f.busy && far2(a, b) < 64) {
      const on = Math.min(ON_MS, over) / span;
      out.x += (b.x - a.x) * on;
      out.z += (b.z - a.z) * on;
    }
    // Height is left alone: falling is faster than any run. Over 8 m is no walk but a move, and is shown as one.
    const was = f.drawn, dx = was ? out.x - was.x : 0, dz = was ? out.z - was.z : 0, off = Math.hypot(dx, dz);
    if (off > most && far2(out, was) < 64) {
      out.x = was.x + (dx / off) * most;
      out.z = was.z + (dz / off) * most;
    }
    f.drawn = Object.assign(was ?? {}, { x: out.x, y: out.y, z: out.z });
    return out;
  }

  const near = () => {
    const here = me();
    return [...folk.values()].sort((a, b) => far2(a, here) - far2(b, here));
  };

  function hello(link) {
    link.say({ is: id, name: look.name, worn: look.worn, rev, want });
  }

  function forget(other) {
    folk.delete(other);
    doorstep.delete(other);
  }

  function drop(link, word) {
    link.say(word);
    links.delete(link.id);
    refused.set(link.id, now() + 4000);
    link.close();
  }

  function call(other, long = false) {
    if (other === id || links.has(other) || dialling.has(other)) return;
    dialling.set(other, { at: now(), long });
    dial(other);
  }

  /** Once a second: is this still the right handful of neighbours? */
  function tend() {
    const at = now(), here = me();
    for (const [k, d] of dialling) if (at - d.at > 12000) failed(k);
    for (const [k, until] of refused) if (at > until) refused.delete(k);
    for (const f of folk.values()) if (at - f.fresh > FORGET_MS && !links.has(f.id)) forget(f.id);
    const order = near();
    for (const f of order.slice(KNOWN)) if (!links.has(f.id)) folk.delete(f.id);

    const free = (k) => !links.has(k) && !dialling.has(k) && !refused.has(k);
    const mine = [...links.values()].filter((l) => l.mine);
    const long = mine.filter((l) => l.long).length + [...dialling.values()].filter((d) => d.long).length;
    if (long < LONG) {
      const pool = [...new Set([...doorstep, ...folk.keys()])].filter(free);
      if (pool.length) call(pool[Math.floor(rand() * pool.length)], true);
    }
    // The ones I want are the nearest, with a little slack at the edge so two who swap places cost nothing.
    const wanted = order.slice(0, cap - LONG), slack = new Set(order.slice(0, cap).map((f) => f.id));
    // Filling up goes quickly. After that one swap every second or so is plenty: each costs a handshake at both ends,
    // and somebody who only runs past is drawn from hearsay meanwhile.
    const full = links.size + dialling.size >= cap;
    if (!full || at - swapped > 1500) {
      for (const f of wanted) {
        if (dialling.size >= (full ? 1 : 3) || links.size + dialling.size >= cap + SPARE) break;
        if (free(f.id)) { call(f.id); swapped = at; if (full) break; }
      }
    }
    // Whoever I called and have walked away from, farthest first. Those who called me are theirs to drop.
    if (links.size > cap) {
      const stale = mine.filter((l) => !l.long && !slack.has(l.id) && at - l.since > 3000 && folk.has(l.id));
      stale.sort((x, y) => far2(folk.get(y.id), here) - far2(folk.get(x.id), here));
      for (const l of stale.slice(0, links.size - cap)) drop(l, { drop: 1 });
    }
    // Several can come through the door at once. Over the top, the farthest goes, whoever called.
    if (links.size > cap + SPARE) {
      const spare = [...links.values()].filter((l) => !l.long && folk.has(l.id)).sort((x, y) => far2(folk.get(y.id), here) - far2(folk.get(x.id), here));
      for (const l of spare.slice(0, links.size - cap - SPARE)) drop(l, { drop: 1 });
    }
    // Relayed neighbours spend the monthly allowance: three is company.
    const relayed = mine.filter((l) => l.relay);
    if (relayed.length > 3 && links.size > 3) drop(relayed.at(-1), { drop: 1 });

    const asks = new Map();
    for (const f of folk.values()) {
      if (f.lookRev === f.rev) continue;
      const who = links.has(f.id) ? f.id : f.via;
      if (links.has(who)) asks.set(who, [...(asks.get(who) ?? []), f.id]);
    }
    for (const [who, ids] of asks) links.get(who).say({ who: ids.slice(0, 20) });
  }

  /** Word of others, for one neighbour: only what is news to them. */
  function word(link, brief) {
    const at = now(), there = folk.get(link.id);
    const news = [...folk.values()].filter((f) => f.id !== link.id && f.via !== link.id && at - f.fresh < 5000 && link.told.get(f.id) !== f.t);
    if (there) news.sort((a, b) => far2(a, there) - far2(b, there));
    // In between, only those right beside them: near enough to see the lag, and perhaps not their neighbours yet.
    if (brief) news.splice(there ? Math.min(6, news.filter((f) => far2(f, there) < CLOSE * CLOSE).length) : 0);
    const list = news.slice(0, link.want);
    // A few from anywhere, so nobody is only ever known on their own cloud.
    const rest = news.slice(link.want);
    for (let i = 0; i < 6 && rest.length; i++) list.push(rest.splice(Math.floor(rand() * rest.length), 1)[0]);
    for (const f of list) link.told.set(f.id, f.t);
    for (const k of link.told.keys()) if (!folk.has(k)) link.told.delete(k);
    if (list.length) link.send(pack(list.map((f) => ({ ...f, age: at - f.fresh }))));
  }

  function tick() {
    const at = now(), s = me();
    const going = !moved || far2(moved, s) > 1e-5 || moved.yaw !== s.yaw || moved.fly !== s.fly || moved.sit !== s.sit || moved.busy !== s.busy;
    if (going) moved = { ...s, at };
    const active = at - moved.at < 300; // the last few places again, in case one was lost
    let packet = null;
    for (const l of links.values()) {
      const them = folk.get(l.id);
      const every = !active ? STILL_MS : l.relay ? RELAY_MS : !them || far2(them, s) < CLOSE * CLOSE ? MOVE_MS : AWAY_MS;
      if (at - l.sent < every - 5) continue;
      l.sent = at;
      l.send((packet ??= pack([own()])));
    }
    if (at - worded >= WORD_MS / 2 - 5) { worded = at; brief = !brief; for (const l of links.values()) word(l, brief); }
    if (at - tended >= TEND_MS) { tended = at; tend(); }
  }

  function bytes(from, data) {
    const l = links.get(from);
    if (!l) return;
    // Nobody honest sends more than about 25 packets a second.
    const at = now();
    if (at - l.window > 1000) l.window = at, l.got = 0;
    if (++l.got > 80) return;
    const list = unpack(data);
    if (list.length === 1 && list[0].id === from) return meet(list[0], from, true);
    for (const r of list) if (r.age < FORGET_MS) meet(r, from, false);
  }

  function setLook(f, name, worn, r) {
    Object.assign(f, readLook(name, worn), { lookRev: r });
  }

  function text(from, m) {
    const l = links.get(from);
    if (!l || !m || typeof m !== 'object') return;
    if (m.is === from) {
      l.want = Math.max(0, Math.min(24, m.want | 0));
      l.look = { name: m.name, worn: m.worn, rev: m.rev & 0xffff };
      const f = folk.get(from);
      if (f) setLook(f, m.name, m.worn, l.look.rev);
    } else if (Array.isArray(m.who)) {
      const are = [];
      for (const k of m.who.slice(0, 20)) {
        const f = folk.get(k);
        if (k === id) are.push([id, look.name, look.worn, rev]);
        else if (f?.lookRev) are.push([k, f.name, f.worn, f.lookRev]);
      }
      if (are.length) l.say({ are });
    } else if (Array.isArray(m.are)) {
      for (const row of m.are.slice(0, 20)) {
        if (!Array.isArray(row)) continue;
        const f = folk.get(row[0]);
        if (f && (!links.has(f.id) || f.id === from)) setLook(f, row[1], row[2], row[3] & 0xffff);
      }
    } else if (m.bye) {
      closed(from);
      forget(from);
    } else if (m.drop) {
      refused.set(from, now() + 4000);
      l.why = 'dropped';
    } else if (number(m.to) && number(m.from) && m.sig) {
      // Our own paperwork, come back because nobody knew the way. Sent on, it would go round for ever.
      if (m.from === id) return;
      if (back.size > 500) back.clear();
      back.set(m.from, from);
      if (m.to === id) onSignal(m.from, m.sig);
      else if ((m.hops | 0) < HOPS) route(m.to, m.from, m.sig, (m.hops | 0) + 1, from);
    }
  }

  function route(to, from, sig, hops, not) {
    // At our door in person: answered there, not the way they once were reached.
    if (!links.has(to) && atDoor(to) && elsewhere(to, from, sig)) return true;
    const l = links.get(to) ?? links.get(folk.get(to)?.via) ?? links.get(back.get(to));
    if (!l || l.id === not) return elsewhere(to, from, sig);
    return l.say({ to, from, sig, hops });
  }

  function failed(other) {
    dialling.delete(other);
    refused.set(other, now() + 5000);
    doorstep.delete(other);
  }

  function closed(other) {
    const why = links.get(other)?.why;
    links.delete(other);
    const f = folk.get(other);
    if (!f) return;
    f.direct = false;
    // No word of why: most likely a tab that was shut. Unless somebody else has news of them, they start to fade now.
    if (why !== 'dropped') f.fresh = Math.min(f.fresh, now() - 3000);
  }

  return {
    id, links, folk, pose, near, tick, bytes, text, failed, closed,
    /** the matchmaker's introductions */
    met(ids) {
      const strangers = ids.filter((k) => number(k) && k !== id && !folk.has(k));
      for (const k of strangers) doorstep.add(k);
      // Two at once: that is how a newcomer gets in, and how two crowds that never heard of each other become one.
      for (const k of strangers.slice(0, 2)) call(k);
    },
    /** a guest's paperwork, for somebody inside */
    pass: (to, from, sig) => route(to, from, sig, 0),
    /** may this one connect to us? */
    room: () => links.size < cap + SPARE,
    /** link: { id, send(bytes), say(object) -> sent?, close() } */
    opened(link, mine) {
      const d = dialling.get(link.id);
      dialling.delete(link.id);
      Object.assign(link, { mine, long: !!(mine && d?.long), relay: false, since: now(), sent: -Infinity, told: new Map(), want: 24, window: 0, got: 0 });
      links.set(link.id, link);
      hello(link);
      link.send(pack([own()]));
      link.sent = now();
    },
    /** pass a connection's paperwork on through people we know; false if none of them can */
    signal: (to, sig) => route(to, id, sig, 0),
    relook(next) {
      Object.assign(look, next);
      rev = (rev % 0xffff) + 1;
      for (const l of links.values()) hello(l);
    },
    leave() {
      for (const l of [...links.values()]) drop(l, { bye: 1 });
      folk.clear();
    },
  };
}
