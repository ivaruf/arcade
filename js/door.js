/**
 * door.js — how somebody at the door meets the people inside.
 *
 * The public PeerJS broker, as in the networked games: it can hold a name for
 * one device and carry a message to whoever holds one, and that is all. It
 * keeps no list of who is here. So one visitor is the DOORKEEPER, under a name
 * everybody knows. A newcomer tries to claim that name, as neonfox's
 * js/net/quick.js does with its open rooms, and the broker's answer settles it:
 *
 *   free    nobody was here, and now this device keeps the door;
 *   taken   somebody does. Call them, be told of a few people inside, and be
 *           introduced: the doorkeeper passes the paperwork on both ways.
 *
 * Then the newcomer hangs up. Only the doorkeeper stays with the broker,
 * however many are inside, and it decides nothing: when it leaves, its
 * neighbours claim the name and the crowd never notices (meet.js).
 *
 * A doorkeeper can hold the name and not answer, asleep in a pocket, so there
 * are three doors, tried in the same order by everybody. Somebody at a later
 * one keeps trying the earlier, which is how two crowds become one.
 *
 * The trade is the games' (hub CLAUDE.md §1): the broker is a third party with
 * no promises. It sees the address of whoever knocks, never a gopher.
 */
const DOORS = 3;
const NAME = 'gophercloud-arcade-v1-door-';
const ANSWER_MS = 9000; // the broker takes five seconds to say that nobody has a name
const VISIT_MS = 20000; // long enough to be introduced to a few
const GUESTS = 60;
const PLAIN = { reliable: true, serialization: 'json' };

let library = null;
/** neonfox/vendor/peerjs.js, byte for byte. Fetched by whoever goes in with others and nobody else. */
function load() {
  library ??= new Promise((done, fail) => {
    if (window.Peer) return done(window.Peer);
    const s = document.createElement('script');
    s.src = new URL('../vendor/peerjs.js', import.meta.url).href;
    s.dataset.handled = 'peerjs';
    s.onload = () => (window.Peer ? done(window.Peer) : fail(new Error('no Peer')));
    s.onerror = () => fail(new Error('peerjs did not load'));
    document.head.append(s);
  }).catch((e) => { library = null; throw e; });
  return library;
}

/**
 * broker        PeerJS options for a broker of our own, or null for the public one
 * ice()         the connection servers, as for any neighbour
 * inside()      the numbers a newcomer is told: ours first, then a few more
 * met(ids)      we were told these
 * take(from, sig)      paperwork for us
 * pass(to, from, sig)  paperwork from a guest, for somebody inside
 * kept()        this device keeps a door now
 */
export function createDoor({ id, broker, ice, inside, met, take, pass, kept }) {
  let held = 0, keeper = null, visit = null, busy = false, over = false;
  const guests = new Map(); // number -> pipe

  /** Resolves with a peer that has its name, or null if somebody else has it. */
  async function open(name) {
    const Peer = await load(), config = await ice();
    if (over) throw new Error('left');
    const peer = new Peer(name, { ...broker, config, debug: 0 });
    return new Promise((done, fail) => {
      // Settled once: a keeper's later troubles are keep()'s to mend, not a reason to throw the peer away.
      let settled = false;
      const settle = (end, value, good) => {
        if (settled) return;
        settled = true;
        clearTimeout(late);
        if (!good) peer.destroy();
        end(value);
      };
      const late = setTimeout(() => settle(fail, new Error('no broker')), ANSWER_MS);
      peer.on('open', () => (over ? settle(fail, new Error('left')) : settle(done, peer, true)));
      peer.on('error', (e) => (e.type === 'unavailable-id' ? settle(done, null) : settle(fail, e)));
    });
  }

  function keep(peer, k) {
    const old = keeper;
    keeper = peer;
    held = k;
    old?.destroy();
    peer.on('connection', (pipe) => {
      let who = 0;
      pipe.on('data', (m) => {
        if (keeper !== peer || !m || typeof m !== 'object') return;
        if (!who && Number.isInteger(m.hi) && m.hi > 0 && m.hi <= 0xffffffff) {
          who = m.hi;
          // Somebody back again takes their own place, last in the row. Otherwise, when it is full, the oldest visit ends.
          const out = guests.has(who) ? who : guests.size >= GUESTS ? guests.keys().next().value : 0, old = guests.get(out);
          guests.delete(out);
          old?.close();
          guests.set(who, pipe);
          pipe.send({ in: inside(who) });
          // They hang up by themselves before this. A page that died never does, and would keep its place for good.
          setTimeout(() => { gone(); pipe.close(); }, VISIT_MS + 5000);
        } else if (who && Number.isInteger(m.to) && m.sig) m.to === id ? take(who, m.sig) : pass(m.to, who, m.sig);
      });
      const gone = () => { if (guests.get(who) === pipe) guests.delete(who); };
      pipe.on('close', gone);
      pipe.on('error', gone);
    });
    // The broker forgets a name when its line is cut: a locked screen will do. Ask for it back once at once and then
    // slowly, never in a loop; if somebody has taken it meanwhile, we are a visitor like the rest.
    let pause = 0;
    peer.on('disconnected', () => {
      setTimeout(() => { if (keeper === peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, pause);
      pause = Math.min(60000, pause * 2 || 5000);
    });
    peer.on('open', () => { pause = 0; });
    peer.on('error', (e) => { if (e.type === 'unavailable-id' && keeper === peer) { release(); knock(); } });
    kept();
  }
  function release() {
    keeper?.destroy();
    keeper = null;
    held = 0;
    guests.clear();
  }

  function hangUp() {
    if (!visit) return;
    clearTimeout(visit.timer);
    visit.peer.destroy();
    visit = null;
  }

  /** Ask at door k. False if nobody there answers. */
  async function call(k) {
    hangUp();
    const peer = await open(`gophercloud-arcade-v1-${id}-${Math.floor(Math.random() * 1e9)}`);
    if (!peer) return false;
    const pipe = peer.connect(NAME + k, PLAIN);
    const told = await new Promise((done) => {
      setTimeout(done, ANSWER_MS, null);
      peer.on('error', () => done(null));
      pipe.on('open', () => pipe.send({ hi: id }));
      pipe.on('data', (m) => {
        if (Array.isArray(m?.in)) done(m.in);
        else if (Number.isInteger(m?.from) && m.sig) take(m.from, m.sig);
      });
    });
    if (!told || over) { peer.destroy(); return false; }
    visit = { peer, pipe, timer: setTimeout(hangUp, VISIT_MS) };
    met(told.slice(0, 12));
    return true;
  }

  /** Go to the first door that is free or answers. True if we are in. */
  async function knock() {
    if (busy) return true;
    busy = true;
    try {
      for (let k = 1; k <= DOORS; k++) {
        if (held === k) return true;
        const peer = await open(NAME + k);
        if (peer) { keep(peer, k); return true; }
        if (await call(k)) { release(); return true; }
        if (over) return false;
      }
      return false;
    } catch { return false; } finally { busy = false; }
  }

  return {
    knock,
    get held() { return held; },
    /** is this one at our door now? */
    guest: (who) => !!guests.get(who)?.open,
    /** by way of the doorkeeper we are visiting, or to a guest of ours; false if neither */
    send(to, from, sig) {
      const pipe = guests.get(to) ?? (from === id ? visit?.pipe : null);
      if (!pipe?.open) return false;
      pipe.send(pipe === visit?.pipe ? { to, sig } : { from, sig });
      return true;
    },
    close() { over = true; release(); hangUp(); },
  };
}
