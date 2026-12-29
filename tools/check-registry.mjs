/** Registry regression: bundled cabinet art must survive missing game metadata.
 * Run from any directory with node tools/check-registry.mjs. No server needed.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const config = JSON.parse(await readFile(new URL('../games.json', import.meta.url)));
const entry = config.games.find((game) => game.slug === 'lobbots');
assert.ok(entry, 'Lobbots is registered');
globalThis.location = new URL('http://localhost:8000/arcade/');
let available = false;
globalThis.fetch = async (url) => {
  if (url === './games.json') return { ok: true, text: async () => JSON.stringify({ ...config, games: [entry] }) };
  if (available && String(url).endsWith('/manifest.webmanifest')) {
    return { ok: true, text: async () => JSON.stringify({ name: 'LOBBOTS', start_url: './' }) };
  }
  return { ok: false };
};
const { loadMachines } = await import('../js/registry.js');
const [offline] = await loadMachines();
assert.equal(offline.icon, 'http://localhost:8000/arcade/assets/games/lobbots-192.png');
assert.equal(offline.url, 'http://localhost:8000/lobbots/');
assert.equal(offline.tagline, 'Big robots, bigger lobs.');
assert.ok(offline.description);
// The Norwegian card rides through the resolver untouched, reachable or not.
assert.equal(offline.nb?.tagline, entry.nb.tagline, 'registry passes games.json `nb` through');
available = true;
const [online] = await loadMachines();
assert.equal(online.icon, offline.icon);
assert.equal(online.nb?.tagline, entry.nb.tagline, 'a reachable manifest does not drop the Norwegian');
assert.equal(online.url, offline.url);
await readFile(new URL(`../${entry.icon}`, import.meta.url));
// Every bundled cabinet face is committed, not only Lobbots': a game that is
// registered before it is deployed (MiniMaze, Zoodoku) has nothing else to show.
for (const game of config.games) {
  if (typeof game === 'object' && game.icon && !/^https?:/.test(game.icon)) {
    await readFile(new URL(`../${game.icon}`, import.meta.url));
  }
}
// The worker preloads every island model under exactly the URL room.js requests; the
// runtime cache keys on the query string, so a version bumped on one side and
// not the other silently turns the preload into dead weight.
const room = await readFile(new URL('../js/room.js', import.meta.url), 'utf8');
const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
for (const game of config.games) {
  if (typeof game === 'object' && game.icon && !/^https?:/.test(game.icon)) {
    assert.ok(sw.includes(`'./${game.icon}'`), `sw.js precaches ${game.slug}'s cabinet art`);
  }
}
assert.ok(sw.includes("'./js/zoodoku.js'"), 'sw.js precaches the Zoodoku island module');
const block = room.slice(room.indexOf('export const ISLAND_MODELS'), room.indexOf('];', room.indexOf('export const ISLAND_MODELS')));
const asked = [...block.matchAll(/file: '([^']+\.glb\?v=[^']+)'/g)].map((m) => m[1]);
assert.ok(asked.some((f) => f.startsWith('lobbots-island.glb')), 'room.js loads the Lobbots island');
for (const file of asked) assert.ok(sw.includes(`'./assets/3d/${file}'`), `sw.js preloads ${file}`);
// Two languages, Norwegian first (hub §2). An entry may carry an `nb` block
// beside its English; where it does, it holds strings and only the fields the
// arcade reads. A bare slug stays legal — adding one to games.json is the whole
// registration step (hub §5) — it simply shows its English card in both.
let norwegian = 0;
for (const game of config.games) {
  const nb = typeof game === 'object' ? game.nb : undefined;
  if (nb === undefined) continue;
  assert.ok(nb && typeof nb === 'object', `${game.slug}: nb is an object`);
  assert.ok(typeof nb.tagline === 'string' && nb.tagline.trim(), `${game.slug} has a Norwegian tagline`);
  if ('description' in nb) assert.equal(typeof nb.description, 'string', `${game.slug}'s nb description is a string`);
  for (const key of Object.keys(nb)) assert.ok(['tagline', 'description'].includes(key), `${game.slug}: nb.${key} is not a field anything reads`);
  norwegian++;
}
// Zones: every game stands in exactly one, none is overfull, no two islands of
// one zone share a place, and a game says what it is played with in words we know.
globalThis.document ??= { documentElement: {}, addEventListener() {}, querySelectorAll: () => [] };
const { PLATFORMS, GATES, SEAM, LANDING, fromGate, platformAt, setZone, ZONES, MAX_PER_ZONE, PLACEMENT, SLOTS, BEACONS, zoneOf } = await import('../js/room.js');
const words = await readFile(new URL('../js/i18n.js', import.meta.url), 'utf8');
const perZone = Object.fromEntries(ZONES.map((zone) => [zone, []]));
for (const game of config.games) {
  const slug = typeof game === 'string' ? game : game.slug;
  const id = PLACEMENT[slug];
  assert.ok(SLOTS[id]?.length && BEACONS[id], `${slug} has a standing and a name board`);
  assert.ok(perZone[zoneOf(id)], `${slug}'s island is in a zone`);
  perZone[zoneOf(id)].push(slug);
  for (const mode of game.modes ?? []) assert.ok(['online', 'screen'].includes(mode), `${slug}: ${mode} is a mode`);
}
for (const zone of ZONES) {
  assert.ok(perZone[zone].length <= MAX_PER_ZONE, `${zone} is full: make room before adding to it`);
  assert.equal(words.split(`'zone.${zone}':`).length, 3, `${zone} has a name in both languages`);
}
const cross = (a, b) => a[0] < b[1] && b[0] < a[1];
for (const a of PLATFORMS) for (const b of PLATFORMS) {
  // The bridges touch what they join, which is the point of them.
  if (a.id >= b.id || a.bridge || b.bridge || !(a.zone === b.zone || !a.zone || !b.zone)) continue;
  assert.ok(!(cross(a.x, b.x) && cross(a.z, b.z) && Math.abs(a.y - b.y) < 7), `${a.id} and ${b.id} would run into each other`);
}
// A bridge is walkable from the one gate to the seam, and from there to the other.
for (const [zone, { main, home }] of Object.entries(GATES)) {
  for (const [gate, where, way] of [[main, 'together', 1], [home, zone, -1]]) {
    setZone(where);
    for (let d = -0.4; d <= SEAM + 1; d += 0.05) for (const side of [-0.6, 0, 0.6]) {
      const x = gate.x + Math.sin(gate.yaw) * d * way + Math.cos(gate.yaw) * side;
      const z = gate.z + Math.cos(gate.yaw) * d * way - Math.sin(gate.yaw) * side;
      assert.ok(platformAt(x, z, 0)?.y === 0, `${zone}: a hole in the ${where} bridge ${d.toFixed(2)} m out`);
      const seen = fromGate(gate, x, z);
      assert.ok(Math.abs(seen.out - d * way) < 1e-9 && Math.abs(seen.side - side) < 1e-9, 'fromGate undoes it');
    }
  }
  assert.ok(Math.hypot(home.x, home.z) < LANDING, `${zone}'s portal home stands on its landing`);
}
console.log(ZONES.map((zone) => `${zone}: ${perZone[zone].join(', ')}`).join('\n'));
console.log('Registry artwork and launch URLs pass with reachable and missing manifests.');
console.log(`${norwegian} of ${config.games.length} machines carry a Norwegian tagline.`);
console.log(`The worker preloads every island room.js asks for (${asked.join(', ')}).`);
