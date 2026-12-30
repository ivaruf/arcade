/**
 * meet.js — going in with others: the browser's half of crowd.js.
 *
 * Nothing here runs until the player goes in with the switch on. Then:
 *
 *   1. a knock on the door (door.js) for the numbers of a few who are inside;
 *   2. a direct connection to each neighbour, two lanes on it: `fast` may lose
 *      a packet and never waits for one, `sure` carries names and goodbyes;
 *   3. everything after that goes between the browsers.
 *
 * The trade, stated plainly (hub CLAUDE.md §1): neighbours' browsers learn each
 * other's internet addresses, as in the hub's networked games, which is why
 * the welcome card says so above the button. Cloudflare's relay is offered
 * beside the direct way, as in the games, and WebRTC only uses it when nothing
 * else connects.
 *
 * If the broker cannot be reached the player is alone in the arcade, which is
 * the arcade as it always was, and we knock again now and then.
 */
import { createCrowd, MOVE_MS } from './crowd.js';
import { createDoor } from './door.js';

const LIVE = /^(gophercloud\.games|ivaruf\.github\.io)$/.test(location.hostname);
/** Live, the public one. Anywhere else our own, tools/match/local.mjs, on the machine that served the page. */
const BROKER = LIVE ? null : { host: location.hostname, port: 8795, path: '/', secure: false };
const TURN_URL = 'https://gopher-cloud-turn.ivar-fredriksen.workers.dev';
const STUN = { urls: ['stun:stun.l.google.com:19302'] };
const ALONE_MS = 5000; // and how soon somebody with no neighbour does, twice as long each time
const ROUND_MS = 45000; // how often one of us, whoever it is, looks at the door again
const HIDDEN_MS = 60000; // a tab put away for longer than this has left

/** From neonfox/js/net/webrtc.js: the relay's hour-long pass, fetched only by somebody who is going in. */
let pass = null;
async function ice() {
  // Tests stay off other people's servers: two tabs on one machine need none.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return { iceServers: [] };
  if (LIVE && (!pass || Date.now() - pass.at > 45 * 60000)) {
    try {
      const r = await fetch(TURN_URL, { signal: AbortSignal.timeout(3000), cache: 'no-store' });
      const servers = r.ok ? (await r.json()).iceServers : null;
      if (Array.isArray(servers) && servers.length) pass = { at: Date.now(), servers };
    } catch { /* STUN alone: most pairs still connect */ }
  }
  return { iceServers: pass?.servers ?? [STUN] };
}

/** me(), look: see crowd.js. onChange(status): 'off' | 'knocking' | 'in' | 'alone'. stay: for test gophers, which do not leave with their window */
export function createMeeting({ me, look, cap, want, onChange, stay = false }) {
  let crowd = null, door = null, timer = 0, retry = 0, wait = 0, hidden = 0, status = 'off', asked = 0;
  const calls = new Map(); // id -> { pc, n, mine, early, batch }

  const say = (s) => {
    if (s === status) return;
    status = s;
    onChange?.(s);
  };

  function post(to, sig) {
    crowd?.signal(to, sig);
  }

  /** `n` names one attempt, so a late candidate from an older one is not mistaken for this one's. */
  async function begin(id, mine, n) {
    end(id);
    const call = { pc: null, at: performance.now(), n, mine, early: [], batch: [] };
    calls.set(id, call);
    const config = await ice();
    if (calls.get(id) !== call) return null;
    let pc;
    // A browser has a ceiling on these. Meeting it costs one neighbour, not the visit.
    try { pc = new RTCPeerConnection(config); } catch { calls.delete(id); if (mine) crowd?.failed(id); return null; }
    call.pc = pc;
    // Agreed beforehand on both sides, so no lane can open before somebody listens on it.
    const sure = pc.createDataChannel('sure', { negotiated: true, id: 0 });
    const fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    fast.binaryType = 'arraybuffer';
    const over = () => {
      if (calls.get(id) === call) { calls.delete(id); crowd?.failed(id); }
      if (crowd?.links.get(id) === link) crowd.closed(id);
      // The doorkeeper left. Whoever claims the name first has it; the rest find it taken and say hello.
      if (link.keeper && link.why !== 'dropped') { link.keeper = false; setTimeout(knock, 500 + Math.random() * 3000); }
      pc.close();
    };
    const link = {
      id,
      // A line that is already behind gets nothing more to be behind with: the next packet is newer anyway.
      send(data) { if (fast.readyState === 'open' && fast.bufferedAmount < 8000) fast.send(data); },
      say(o) { if (sure.readyState !== 'open') return false; sure.send(JSON.stringify(o)); return true; },
      close() { setTimeout(() => pc.close(), 200); }, // let the goodbye out first
      cut() { pc.close(); }, // no time for that: the page is going
    };
    let ready = 0;
    sure.onopen = fast.onopen = () => {
      if (++ready < 2 || calls.get(id) !== call) return;
      calls.delete(id);
      if (!crowd) return pc.close();
      crowd.opened(link, mine);
      if (door.held) link.say({ door: 1 });
      if (LIVE) setTimeout(async () => { link.relay = await relayed(pc); }, 2500);
    };
    fast.onmessage = (e) => { if (e.data instanceof ArrayBuffer) crowd?.bytes(id, new Uint8Array(e.data)); };
    sure.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data.length > 20000) return;
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.door) link.keeper = true;
      else crowd?.text(id, m);
    };
    sure.onclose = over;
    let down = 0;
    pc.onconnectionstatechange = () => {
      clearTimeout(down);
      if (pc.connectionState === 'failed') over();
      else if (pc.connectionState === 'disconnected') down = setTimeout(over, 6000);
    };
    // Candidates come in a flurry; sent together they are one message to pass on rather than eight.
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      if (!call.batch.length) setTimeout(() => post(id, { k: 'ice', n, c: call.batch.splice(0) }), 120);
      call.batch.push(e.candidate.toJSON());
    };
    return call;
  }

  function end(id) {
    calls.get(id)?.pc?.close();
    calls.delete(id);
  }

  async function dial(id) {
    const n = Math.floor(Math.random() * 1e9), call = await begin(id, true, n);
    if (!call) return;
    try {
      await call.pc.setLocalDescription(await call.pc.createOffer());
      post(id, { k: 'offer', n, d: call.pc.localDescription.toJSON() });
    } catch { if (calls.get(id) === call) { end(id); crowd?.failed(id); } } // a newer call to them is not ours to end
  }

  async function take(id, sig) {
    if (!crowd || !sig || typeof sig !== 'object') return;
    let call = calls.get(id);
    try {
      if (sig.k === 'offer') {
        if (crowd.links.has(id)) return;
        // Both called at once: the lower number's call stands.
        if (call?.mine && crowd.id < id) return;
        if (!call && !crowd.room()) return post(id, { k: 'no', n: sig.n });
        const early = call && call.n === sig.n ? call.early : [];
        call = await begin(id, false, sig.n);
        if (!call) return;
        call.early.unshift(...early);
        await call.pc.setRemoteDescription(sig.d);
        await call.pc.setLocalDescription(await call.pc.createAnswer());
        post(id, { k: 'answer', n: sig.n, d: call.pc.localDescription.toJSON() });
      } else if (!call || call.n !== sig.n) return;
      else if (sig.k === 'answer' && call.mine) await call.pc.setRemoteDescription(sig.d);
      else if (sig.k === 'no') { end(id); return crowd.failed(id); }
      else if (sig.k === 'ice' && Array.isArray(sig.c)) call.early.push(...sig.c.slice(0, 40));
      if (call.pc?.remoteDescription) for (const c of call.early.splice(0)) await call.pc.addIceCandidate(c).catch(() => {});
    } catch { /* one neighbour's bad paperwork; the caller's own clock gives up on it */ }
  }

  async function knock() {
    clearTimeout(retry);
    const d = door;
    if (!d || !crowd) return;
    const ok = await d.knock();
    if (door !== d) return;
    if (ok) {
      wait = 0;
      if (!crowd.links.size) asked = performance.now(); // those we were told of get their time first
      return say('in');
    }
    if (!crowd.links.size) say('alone');
    wait = Math.min(60000, (wait || 2500) * 2);
    retry = setTimeout(knock, wait);
  }

  let lonely = 0; // times asked since we last had a neighbour
  function tick() {
    if (!crowd) return;
    crowd.tick();
    const at = performance.now();
    // Rung for long enough. crowd.js gives up on its own calls at the same time; these are the ones we answered too.
    for (const [id, call] of calls) if (at - call.at > 12000) end(id);
    // Inside, with nobody at all? Then ask again soon. Not while the first knock is out, nor after one that failed: that has its own clock.
    const alone = status === 'in' && !crowd.links.size && !wait && door.held !== 1;
    if (crowd.links.size) lonely = 0;
    if (at - asked < (alone ? Math.min(ROUND_MS, ALONE_MS * 2 ** lonely) : ROUND_MS)) return;
    if (alone) lonely++;
    // Calls nobody has answered make room for those the door tells of now.
    if (alone) for (const [id, call] of calls) if (call.mine && !call.pc?.remoteDescription && at - call.at > 4000) { end(id); crowd.failed(id); }
    asked = at;
    // The first door's keeper is where everybody comes. A later one's tries the earlier, somebody who knows nobody
    // tries again, and out of all the rest one or so has a look: is it kept, and by somebody we know?
    if (door.held !== 1 && (door.held || !crowd.links.size || Math.random() < 1 / crowd.folk.size)) knock();
  }

  function join() {
    if (crowd) return;
    crowd = createCrowd({ id: crypto.getRandomValues(new Uint32Array(1))[0] || 1, me, look, cap, want, dial, onSignal: take, atDoor: (to) => !!door?.guest(to), elsewhere: (to, from, sig) => !!door?.send(to, from, sig) });
    const c = crowd;
    door = createDoor({
      id: c.id, broker: BROKER, ice, take, met: c.met, pass: c.pass,
      inside: (who) => [c.id, ...[...c.links.keys()].filter((k) => k !== who).sort(() => Math.random() - 0.5).slice(0, 7)],
      kept() { for (const l of c.links.values()) l.say({ door: 1 }); },
    });
    asked = performance.now();
    wait = lonely = 0;
    say('knocking');
    knock();
    timer = setInterval(tick, MOVE_MS);
  }

  function leave() {
    if (!crowd) return;
    clearInterval(timer);
    clearTimeout(retry);
    const c = crowd;
    crowd = null;
    c.leave();
    for (const id of [...calls.keys()]) end(id);
    door.close();
    door = null;
    say('off');
  }

  document.addEventListener('visibilitychange', () => {
    clearTimeout(hidden);
    if (stay) return;
    if (document.hidden) hidden = setTimeout(() => { if (crowd) { leave(); hidden = -1; } }, HIDDEN_MS);
    else if (hidden === -1) { hidden = 0; join(); }
  });
  addEventListener('pagehide', () => { const all = [...(crowd?.links.values() ?? [])]; leave(); for (const l of all) l.cut(); });
  addEventListener('pageshow', (e) => { if (e.persisted && wanted) join(); });

  let wanted = false;
  return {
    join() { wanted = true; join(); },
    leave() { wanted = false; if (hidden === -1) hidden = 0; leave(); },
    get crowd() { return crowd; },
    get status() { return status; },
    /** which door this device keeps, if any */
    get door() { return door?.held ?? 0; },
  };
}

/** Is this connection going through the relay? */
async function relayed(pc) {
  try {
    const stats = await pc.getStats();
    let pair = null;
    stats.forEach((s) => { if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId); });
    stats.forEach((s) => { if (!pair && s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pair = s; });
    return [pair?.localCandidateId, pair?.remoteCandidateId].some((k) => stats.get(k)?.candidateType === 'relay');
  } catch { return false; }
}
