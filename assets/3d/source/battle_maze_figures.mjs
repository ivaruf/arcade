/*
 * battle_maze_figures.mjs: Battle Maze's own fighters, out of the game's own code.
 *
 *   node assets/3d/source/battle_maze_figures.mjs
 *
 * The game has no model files: battle_maze/js/render/knights.js cuts every piece from flat faces and poses it on the
 * CPU. So this runs that file with a pretend Babylon that only remembers what it is given, plays a short fight written
 * out below, and keeps where every piece was. Nothing about the figures is remade by hand: change the game, run this.
 *
 * It writes two things:
 *   ../battle-maze-duel.glb      two knights as one skinned mesh, one bone per rigid piece, and the fight as a loop
 *   battle_maze_still.json       a mage and a captain standing, for battle_maze_island.py to set in the scene
 *
 * Axes: the game is Babylon's left-handed space; glTF is right-handed and Babylon's loader mirrors x on the way in,
 * so x is mirrored here on the way out.
 */
import { writeFile } from 'node:fs/promises';

const meshes = [];
class Mesh {
  constructor(name) { this.name = name; meshes.push(this); }
  thinInstanceSetBuffer(kind, data) { this[kind] = data; }
  thinInstanceBufferUpdated() {}
}
globalThis.BABYLON = { Mesh, VertexData: class { applyToMesh(m) { m.data = { ...this }; } } };
// The game's idle phase is random; the island should be the same every build.
let seed = 7;
Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const game = new URL('../../../../battle_maze/js/', import.meta.url);
const { createKnights } = await import(new URL('render/knights.js', game).href);
const { WEAPONS, TEAMS } = await import(new URL('config.js', game).href);

const HZ = 30, DUST = new Set(['shade', 'halo', 'mark']);
const fighter = (o) => ({ alive: true, vx: 0, vz: 0, px: o.x, pz: o.z, state: 'none', t: 0, wind: 1, up: false, using: null, safe: 0, firm: 0, cold: 0, size: 1, tier: 3, role: 'knight', ...o });

/** Every solid piece on show now: { mesh, i, m: 16 floats, tint } */
function pieces() {
  const out = [];
  for (const mesh of meshes) {
    if (!mesh.matrix || DUST.has(mesh.name) || mesh.name.startsWith('sweep')) continue;
    for (let i = 0; i < mesh.thinInstanceCount; i++) out.push({ mesh, key: `${mesh.name}#${i}`, m: [...mesh.matrix.subarray(i * 16, i * 16 + 16)], tint: [...mesh.tint.subarray(i * 4, i * 4 + 3)] });
  }
  return out;
}

const linear = (v) => Math.min(1, v) ** 2.2;
/** colour as the arcade paints it: the dyed share takes the side's colour, and a lift, since the game's own light is stronger */
const paint = (c, tint) => [0, 1, 2].map((k) => linear((c[k] * (1 - c[3]) + c[k] * tint[k] * c[3]) * (c[3] > 0.5 ? 1.35 : 1.25)));

function show(units, script, ticks, record) {
  meshes.length = 0;
  const world = { units, knights: units, zones: [], stands: [], tick: 0 };
  const look = createKnights({}, {}, world, []);
  for (const u of units) { const m = look.mind[u.id]; m.x = u.x; m.z = u.z; m.yaw = u.yaw; m.fade = 1; }
  for (let i = 0; i < ticks; i++) {
    world.tick = i; script?.(i);
    look.frame(1 / HZ, i / HZ, 0, null, null, () => true, () => true, 0, 0);
    record?.(i, pieces());
  }
  return pieces();
}

/* ---------- the fight ---------- */
// Seconds are ticks / 30. Teal opens with the sword and is blocked; Coral answers with the axe over the shield, a perfect
// guard throws them off balance, and both step back to where they began.
const LOOP = 210, GAP = 0.98;
const teal = fighter({ id: 0, team: 0, weapon: 'sword', shield: true, x: -GAP, z: 0, yaw: Math.PI / 2 });
const coral = fighter({ id: 1, team: 1, weapon: 'axe', shield: false, x: GAP, z: 0, yaw: -Math.PI / 2 });
function blow(k, at, i) { // windup, active, recover, from tick `at`, a little slower than in play: it is to be watched
  const W = WEAPONS[k.weapon], slow = 1.7, a = Math.round(W.windup * slow), b = W.active + 1, c = Math.round(W.recover * slow), t = i - at;
  if (t < 0 || t >= a + b + c) return false;
  if (t < a) Object.assign(k, { state: 'windup', wind: a, t: a - t });
  else if (t < a + b) Object.assign(k, { state: 'active', t: (W.active * (a + b - t)) / b });
  else Object.assign(k, { state: 'recover', t: (W.recover * (a + b + c - t)) / c });
  return true;
}
/** where along the line each stands: keyframes [tick, metres from the middle], eased */
const step = (keys, i) => { let k = 0; while (k < keys.length - 2 && i >= keys[k + 1][0]) k++; const [a, p] = keys[k], [b, q] = keys[k + 1], s = Math.min(1, Math.max(0, (i - a) / (b - a))), e = s * s * (3 - 2 * s); return p + (q - p) * e; };
const TEAL = [[0, 1.35], [26, 1.35], [44, 0.85], [78, 0.85], [96, 1.0], [150, 0.95], [185, 1.35], [LOOP, 1.35]];
const CORAL = [[0, 1.35], [40, 1.3], [60, 1.05], [92, 1.0], [106, 0.85], [122, 0.9], [150, 1.45], [LOOP, 1.35]];
function fight(tick) {
  const i = tick % LOOP;
  for (const [k, keys, s] of [[teal, TEAL, -1], [coral, CORAL, 1]]) {
    const was = k.x; k.px = k.x = s * step(keys, i); k.vx = tick ? (k.x - was) * HZ : 0;
    k.state = 'none'; k.up = false;
  }
  blow(teal, 40, i) || blow(teal, 134, i);
  coral.up = i > 34 && i < 66;
  if (!blow(coral, 84, i) && i >= 118 && i < 160) coral.state = i < 146 ? 'stagger' : 'none';
  teal.up = i > 88 && i < 122;
}

const frames = [];
show([teal, coral], fight, LOOP * 3, (i, now) => { if (i >= LOOP * 2 && (i - LOOP * 2) % 2 === 0) frames.push(new Map(now.map((p) => [p.key, p]))); });
frames.push(frames[0]); // the last frame is the first
const bones = [...frames[0].keys()];
for (const f of frames) if (f.size !== bones.length) throw new Error('a piece came or went during the fight');

/* ---------- glTF, by hand: one mesh, one skin, one clip ---------- */
/** mirrored in x, taken apart into place, turn and size */
function parts(m) {
  const R = [0, 1, 2].map((r) => [0, 1, 2].map((c) => m[r * 4 + c] * ((r === 0) !== (c === 0) ? -1 : 1)));
  const s = R.map((r) => Math.hypot(...r)), [a, b, c] = R.map((r, i) => r.map((v) => v / s[i]));
  const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  if (det < 0.99) throw new Error(`a piece is mirrored or skewed (${det.toFixed(3)})`);
  // rows are the axes, so this is the transpose of the usual column form
  const t = a[0] + b[1] + c[2]; let q;
  if (t > 0) { const k = Math.sqrt(t + 1) * 2; q = [(b[2] - c[1]) / k, (c[0] - a[2]) / k, (a[1] - b[0]) / k, k / 4]; }
  else if (a[0] > b[1] && a[0] > c[2]) { const k = Math.sqrt(1 + a[0] - b[1] - c[2]) * 2; q = [k / 4, (b[0] + a[1]) / k, (c[0] + a[2]) / k, (b[2] - c[1]) / k]; }
  else if (b[1] > c[2]) { const k = Math.sqrt(1 + b[1] - a[0] - c[2]) * 2; q = [(b[0] + a[1]) / k, k / 4, (c[1] + b[2]) / k, (c[0] - a[2]) / k]; }
  else { const k = Math.sqrt(1 + c[2] - a[0] - b[1]) * 2; q = [(c[0] + a[2]) / k, (c[1] + b[2]) / k, k / 4, (a[1] - b[0]) / k]; }
  return { t: [-m[12], m[13], m[14]], q, s };
}
const track = bones.map((key) => { let was = null; return frames.map((f) => { const p = parts(f.get(key).m); if (was && was.reduce((n, v, i) => n + v * p.q[i], 0) < 0) p.q = p.q.map((v) => -v); was = p.q; return p; }); });

const pos = [], nor = [], col = [], joint = [], weight = [], idx = [];
bones.forEach((key, bone) => {
  const { mesh, tint } = frames[0].get(key), d = mesh.data, base = pos.length / 3, n = d.positions.length / 3;
  for (let i = 0; i < n; i++) {
    pos.push(-d.positions[i * 3], d.positions[i * 3 + 1], d.positions[i * 3 + 2]);
    nor.push(-d.normals[i * 3], d.normals[i * 3 + 1], d.normals[i * 3 + 2]);
    col.push(...paint(d.colors.slice(i * 4, i * 4 + 4), tint), 1);
    joint.push(bone, 0, 0, 0); weight.push(1, 0, 0, 0);
  }
  for (let i = 0; i < d.indices.length; i += 3) {
    const [a, b, c] = d.indices.slice(i, i + 3).map((v) => v + base), P = (v) => pos.slice(v * 3, v * 3 + 3), A = P(a), U = P(b).map((v, k) => v - A[k]), V = P(c).map((v, k) => v - A[k]);
    const N = nor.slice(a * 3, a * 3 + 3), out = N[0] * (U[1] * V[2] - U[2] * V[1]) + N[1] * (U[2] * V[0] - U[0] * V[2]) + N[2] * (U[0] * V[1] - U[1] * V[0]);
    idx.push(...(out >= 0 ? [a, b, c] : [a, c, b]));
  }
});

const bin = [], views = [], accessors = []; let at = 0;
function put(data, type, componentType, extra = {}, target) {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength), pad = (4 - (bytes.length % 4)) % 4;
  views.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, ...(target ? { target } : {}) });
  bin.push(bytes, Buffer.alloc(pad)); at += bytes.length + pad;
  accessors.push({ bufferView: views.length - 1, componentType, count: data.length / { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], type, ...extra });
  return accessors.length - 1;
}
const F = (a) => new Float32Array(a), lo = [0, 1, 2].map((k) => pos.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), 9)), hi = [0, 1, 2].map((k) => pos.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -9));
const attributes = {
  POSITION: put(F(pos), 'VEC3', 5126, { min: lo, max: hi }, 34962), NORMAL: put(F(nor), 'VEC3', 5126, {}, 34962),
  COLOR_0: put(new Uint8Array(col.map((v) => Math.round(v * 255))), 'VEC4', 5121, { normalized: true }, 34962),
  JOINTS_0: put(new Uint8Array(joint), 'VEC4', 5121, {}, 34962), WEIGHTS_0: put(F(weight), 'VEC4', 5126, {}, 34962),
};
const indices = put(new Uint16Array(idx), 'SCALAR', 5123, {}, 34963);
const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], bind = put(F(bones.flatMap(() => one)), 'MAT4', 5126);
const last = ((frames.length - 1) * 2) / HZ, times = put(F(frames.map((_, i) => (i * 2) / HZ)), 'SCALAR', 5126, { min: [0], max: [last] });
const samplers = [], channels = [];
bones.forEach((_, b) => { for (const [path, k, type] of [['translation', 't', 'VEC3'], ['rotation', 'q', 'VEC4']]) { samplers.push({ input: times, output: put(F(track[b].flatMap((p) => p[k])), type, 5126), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: b + 1, path } }); } });
const json = {
  asset: { version: '2.0', generator: 'battle_maze_figures.mjs' }, scene: 0, scenes: [{ nodes: [0, 1, ...bones.slice(1).map((_, i) => i + 2)] }],
  nodes: [{ name: 'Battle Maze duel', mesh: 0, skin: 0 }, ...bones.map((name, b) => ({ name: `Duel ${name}`, translation: track[b][0].t, rotation: track[b][0].q, scale: track[b][0].s }))],
  meshes: [{ primitives: [{ attributes, indices, material: 0 }] }], skins: [{ joints: bones.map((_, b) => b + 1), inverseBindMatrices: bind }],
  materials: [{ name: 'Battle Maze figures', pbrMetallicRoughness: { metallicFactor: 0.15, roughnessFactor: 0.5 } }],
  animations: [{ name: 'Duel', samplers, channels }], accessors, bufferViews: views, buffers: [{ byteLength: at }],
};
let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, data]); };
const body = Buffer.concat([chunk('JSON', text), chunk('BIN\0', Buffer.concat(bin))]), head = Buffer.alloc(12);
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(body.length + 12, 8);
await writeFile(new URL('../battle-maze-duel.glb', import.meta.url), Buffer.concat([head, body]));

/* ---------- the ones that stand still ---------- */
/** posed, coloured triangles in the figure's own space, feet at the origin, facing +z */
function still(unit, tint) {
  const tris = [];
  for (const { mesh, m, tint: own } of show([unit], null, 90)) {
    const d = mesh.data, put3 = (i) => { const [x, y, z] = d.positions.slice(i * 3, i * 3 + 3); return [0, 1, 2].map((c) => +(x * m[c] + y * m[4 + c] + z * m[8 + c] + m[12 + c]).toFixed(4)); };
    for (let i = 0; i < d.indices.length; i += 3) { const v = d.indices.slice(i, i + 3); tris.push([...v.flatMap(put3), ...paint(d.colors.slice(v[0] * 4, v[0] * 4 + 4), tint ?? own).map((c) => +c.toFixed(3))]); }
  }
  return tris;
}
const at0 = { x: 0, z: 0, yaw: 0 }, prop = (name) => { const out = []; show([fighter({ id: 0, team: 2, weapon: 'sword', ...at0 })], null, 1); const d = meshes.find((m) => m.name === name).data; for (let i = 0; i < d.indices.length; i += 3) { const v = d.indices.slice(i, i + 3); out.push([...v.flatMap((k) => d.positions.slice(k * 3, k * 3 + 3).map((n) => +n.toFixed(4))), ...paint(d.colors.slice(v[0] * 4, v[0] * 4 + 4), TEAMS[1].rgb).map((c) => +c.toFixed(3))]); } return out; };
const figures = {
  mage: still(fighter({ id: 0, team: 0, role: 'mage', weapon: 'ice', ...at0 })),
  captain: still(fighter({ id: 0, team: 1, kind: 'captain', size: 1.2, weapon: 'maul', ...at0 })),
  // single pieces, in their own space: the weapons for the rack and the prize, the straw man
  ...Object.fromEntries(['sword', 'axe', 'mace', 'staff', 'ember', 'ice', 'shield', 'dummy'].map((n) => [n, prop(n)])),
};
await writeFile(new URL('battle_maze_still.json', import.meta.url), JSON.stringify(figures));
console.log(`duel: ${bones.length} pieces, ${idx.length / 3} triangles, ${last} s, ${((at + text.length) / 1024).toFixed(0)} KB;`, Object.entries(figures).map(([k, v]) => `${k} ${v.length}`).join(', '));
