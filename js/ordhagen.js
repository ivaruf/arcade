/* =============================================================================
 * ordhagen.js — the word garden: Ordhagen's island, built in code.
 *
 * Ordhagen is a word search in a cottage garden, so the island is the garden,
 * cut out and floated over the neon arena in a giant terracotta flowerpot.
 * The deck is a mown lawn in stripes. Along its two far edges, a hedge with a
 * white picket fence in front of it, and beds of hollyhocks, tulips, lavender
 * and daisies, a sunflower in the corner turned to the hub. In the middle the
 * game's own board: a wooden planter whose soil is an eight-by-eight grid of
 * cream letter tiles, two words already found under bands of flower colour
 * (ROSE, GRESS), and a flower bloomed on the rim for every word found. Two
 * garden gnomes keep it, one with his spade, one holding a rose; a watering
 * can, a potted geranium and stepping stones from the landing corner to the
 * cabinet. A string of warm bulbs is looped round the lawn's edge, over the
 * pot's rim: with the pot, what the hub sees of the garden from below.
 *
 * WHAT MOVES. One band plays the game. It is dragged along a word letter by
 * letter (SOL down the diagonal, LILJE down a column, TULIPAN along a row),
 * holds a moment in that word's flower colour, lifts, and finds the next.
 *
 * COST (PERFORMANCE.md, CLAUDE.md §5). The ratified shape for an island:
 * flat colour by vertex, one material per glow colour.
 *   - Everything still is returned in `statics` for room.js to merge: lawn,
 *     pot, hedge, fence, flowers, planter, tiles, letters, gnomes and mast are
 *     ONE vertex-coloured matte; the bulbs are the one glow material. Two
 *     draws for the lot. The letters are flat strokes in a single mesh, not
 *     a texture, so they merge with the rest.
 *   - The one moving part is the band, one mesh on that same matte. Its
 *     colour is a vertex buffer rewritten in place when it moves to the next
 *     word, from arrays made once; while it is dragged, the far end's handful
 *     of vertices are moved in a buffer allocated once.
 *   - animate() allocates nothing and does nothing at all while the planter
 *     is out of view or beyond FAR metres (moving.js).
 *   - Nothing casts a shadow, nothing is a thin instance, nothing is built
 *     hidden for later.
 *
 * Coordinates: island-local (u, v) = (x − cx, z − cz). The welcome cloud lies
 * to the south-east, at +u +v, so the far edges are north (−v) and west (−u).
 * A slot at yaw 0 faces +z, as in room.js.
 * ========================================================================== */

import { FAR, watch } from './moving.js';

/** The game's palette (ordhagen DESIGN.md §2). */
const ROSE = '#e8577a', SUN = '#f5c542', LILAC = '#a782d8', SKY_BLUE = '#5aa9e6', CORAL = '#f08a4b',
  MINT = '#4fbf94', INK = '#2f3b1f';
/** Flat colours, a shade under the game's where the sky's light (a 1.0
 * hemisphere plus a 1.15 sun, room.js SKY_LOOK) would wash them out. */
const LAWN = '#4a8a2e', STRIPE = '#58993a', SOIL = '#5e4029', SOIL_DK = '#3f2a1a', HEDGE = '#356b24',
  HEDGE_DK = '#2a5a1c', HEDGE_LT = '#427f2c', PICKET = '#eeeae0', WOOD = '#a8723f', WOOD_DK = '#6e4524',
  WOOD_LT = '#bf8a52', POST = '#e2ded2', SHADE = '#3a7024', TILE = '#efe4c2', TILE_SIDE = '#bfae86', STEM = '#4f8a32', LEAF = '#5f9e3a',
  SAGE = '#7a9a6a', LAVENDER = '#8a6bc7', LAVENDER_LT = '#a98ae0', WHITE = '#f4f1e6', TERRA = '#b85f33',
  TERRA_LT = '#cd7440', TERRA_DK = '#934626', STONE = '#b0a998', BROWN = '#5e3f22', PETAL_DK = '#e8a92a',
  COAT = '#3566ad', HAT = '#d23a3a', BEARD = '#f1efe8', SKIN = '#f0bf98', NOSE = '#e0896a',
  BOOT = '#4a2e1a', BELT = '#5a3a1c', HANDLE = '#8a5a2a', STEEL = '#b9c2c8', TIN = '#a3b0b7',
  BULB = '#ffd98a';

/** The board, row by row from the north: a real grid with five words in it. */
const GRID = [
  'MLAUDTPE',
  'GIAROSEU',
  'ULHSNDAG',
  'PJTMOHUR',
  'TEDANLIE',
  'HAMUTGDS',
  'TULIPANS',
  'EDNRHMAU',
];
/** Found already: a band over each, and a flower on the rim. */
const FOUND = [
  { r: 1, c: 3, dr: 0, dc: 1, n: 4, colour: ROSE },  // ROSE
  { r: 2, c: 7, dr: 1, dc: 0, n: 5, colour: MINT },  // GRESS
];
/** Found again and again by the moving band, each in its own colour. */
const SWEEPS = [
  { r: 2, c: 3, dr: 1, dc: 1, n: 3, colour: SUN },   // SOL
  { r: 0, c: 1, dr: 1, dc: 0, n: 5, colour: LILAC }, // LILJE
  { r: 6, c: 0, dr: 0, dc: 1, n: 7, colour: CORAL }, // TULIPAN
];

/**
 * A stroke font on a 4 × 4 grid (x right, y up), one polyline per stroke,
 * every letter the grid above uses. Straight strokes and cut corners: it is
 * read from a few metres away, never up close.
 */
const GLYPHS = {
  A: [[0, 0, 2, 4, 4, 0], [1, 1.6, 3, 1.6]],
  D: [[0, 0, 0, 4, 2.6, 4, 4, 2.8, 4, 1.2, 2.6, 0, 0, 0]],
  E: [[4, 4, 0, 4, 0, 0, 4, 0], [0, 2, 3, 2]],
  G: [[4, 3.2, 3.2, 4, .8, 4, 0, 3.2, 0, .8, .8, 0, 3.2, 0, 4, .8, 4, 2, 2.2, 2]],
  H: [[0, 0, 0, 4], [4, 0, 4, 4], [0, 2, 4, 2]],
  I: [[2, 0, 2, 4], [1, 4, 3, 4], [1, 0, 3, 0]],
  J: [[3.4, 4, 3.4, .8, 2.6, 0, .8, 0, 0, .8]],
  L: [[0, 4, 0, 0, 4, 0]],
  M: [[0, 0, 0, 4, 2, 1.8, 4, 4, 4, 0]],
  N: [[0, 0, 0, 4, 4, 0, 4, 4]],
  O: [[.9, 0, 3.1, 0, 4, .9, 4, 3.1, 3.1, 4, .9, 4, 0, 3.1, 0, .9, .9, 0]],
  P: [[0, 0, 0, 4, 3.2, 4, 4, 3.3, 4, 2.5, 3.2, 1.8, 0, 1.8]],
  R: [[0, 0, 0, 4, 3.2, 4, 4, 3.3, 4, 2.5, 3.2, 1.8, 0, 1.8], [2, 1.8, 4, 0]],
  S: [[4, 3.2, 3.2, 4, .8, 4, 0, 3.2, 0, 2.8, .8, 2, 3.2, 2, 4, 1.2, 4, .8, 3.2, 0, .8, 0, 0, .8]],
  T: [[0, 4, 4, 4], [2, 4, 2, 0]],
  U: [[0, 4, 0, .9, .9, 0, 3.1, 0, 4, .9, 4, 4]],
};

const PU = -.7, PV = .9;          // the planter's middle
const PITCH = .46, TILE_W = .4;   // tile spacing and size
const TILE_TOP = .58;             // height of the tiles' faces
const BAND_R = .19;               // half the band's width
const STEP = .26;                 // seconds per letter as a band is dragged
const HOLD = 2.2, GAP = .8;       // seconds: shown once found, then gone

export function createOrdhagenIsland(scene, island, { mast } = {}) {
  const B = BABYLON;
  const floor = island.y;
  const W = island.x[1] - island.x[0];
  const D = island.z[1] - island.z[0];
  const cx = island.x[0] + W / 2, cz = island.z[0] + D / 2;
  const blockers = [];
  const statics = [];

  // ---- materials ----------------------------------------------------------
  const matte = new B.StandardMaterial('Ordhagen matte', scene);
  matte.diffuseColor = new B.Color3(1, 1, 1); // the vertex colour carries it
  matte.specularColor = new B.Color3(.05, .05, .04);
  const bulbMat = new B.StandardMaterial('Ordhagen bulbs', scene);
  bulbMat.disableLighting = true;
  bulbMat.diffuseColor = B.Color3.Black();
  bulbMat.specularColor = B.Color3.Black();
  bulbMat.emissiveColor = B.Color3.FromHexString(BULB);

  // ---- builders -----------------------------------------------------------
  /** Flat colour into the vertices; faces looking up take `top`, the rest `side`. */
  function colours(mesh, top, side = top) {
    const a = B.Color3.FromHexString(top), b = B.Color3.FromHexString(side);
    const normals = mesh.getVerticesData(B.VertexBuffer.NormalKind);
    const n = mesh.getTotalVertices();
    const rgba = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const c = top === side || normals[i * 3 + 1] > .5 ? a : b;
      rgba[i * 4] = c.r; rgba[i * 4 + 1] = c.g; rgba[i * 4 + 2] = c.b; rgba[i * 4 + 3] = 1;
    }
    return rgba;
  }
  /** A still mesh, placed in (u, height, v): matte when `look` is a hex string, a light when a material. */
  function still(mesh, look, u, y, v, side) {
    mesh.position.set(cx + u, floor + y, cz + v);
    if (typeof look === 'string') {
      mesh.setVerticesData(B.VertexBuffer.ColorKind, colours(mesh, look, side), false);
      // No textures anywhere here: UVs would only stop the merge.
      mesh.removeVerticesData(B.VertexBuffer.UVKind);
      mesh.material = matte;
    } else mesh.material = look;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.computeWorldMatrix(true);
    statics.push(mesh);
    return mesh;
  }
  /** Rotation goes in before the placement, so the bounds it is measured by are the turned ones. */
  const turned = (mesh, rx = 0, ry = 0, rz = 0) => { mesh.rotation.set(rx, ry, rz); return mesh; };
  const box = (look, u, y, v, width, height, depth, side, ry = 0, rx = 0, rz = 0) =>
    still(turned(B.MeshBuilder.CreateBox('Ordhagen part', { width, height, depth }, scene), rx, ry, rz),
      look, u, y, v, side);
  const round = (look, u, y, v, top, bottom, height, sides = 12, rx = 0, ry = 0, rz = 0) =>
    still(turned(B.MeshBuilder.CreateCylinder('Ordhagen part',
      { diameterTop: top, diameterBottom: bottom, height, tessellation: sides }, scene), rx, ry, rz), look, u, y, v);
  /** An ellipsoid: `diameter` across, squashed or stretched by (sx, sy, sz), turned by ry.
   * Three segments (a hundred triangles) by default: hundreds of these are a
   * hand's width across, and Babylon's own default is two and a half times that. */
  const ball = (look, u, y, v, diameter, sy = 1, sx = 1, sz = 1, ry = 0, segments = 3) => {
    const mesh = B.MeshBuilder.CreateSphere('Ordhagen part', { diameter, segments }, scene);
    mesh.scaling.set(sx, sy, sz);
    return still(turned(mesh, 0, ry), look, u, y, v);
  };
  const solid = (u, v, hu, hv, top) =>
    blockers.push({ x: cx + u, z: cz + v, hx: hu, hz: hv, base: floor, top: floor + top });
  /** A repeatable scatter: the same garden every visit. */
  const hash = (i, k) => Math.abs(Math.sin(i * k) * 43758.5453) % 1;

  /**
   * A mesh lying flat and facing up, from triangles given in any winding:
   * Babylon's own normals say which way the first one faces, and the lot is
   * turned over if that is down.
   */
  function flat(name, positions, indices, updatable = false) {
    const normals = [];
    B.VertexData.ComputeNormals(positions, indices, normals);
    if (normals[1] < 0) {
      for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i + 2]] = [indices[i + 2], indices[i]];
      for (let i = 1; i < normals.length; i += 3) normals[i] = -normals[i];
    }
    const mesh = new B.Mesh(name, scene);
    const data = new B.VertexData();
    Object.assign(data, { positions, indices, normals });
    data.applyToMesh(mesh, updatable);
    return mesh;
  }
  /** The game's band: a flat stadium along +x from 0 to `length`, `BAND_R` round its ends. */
  const CAP = 8;
  function stadium(name, length, updatable = false) {
    const positions = [];
    for (const [x0, a0] of [[0, Math.PI / 2], [length, -Math.PI / 2]]) {
      for (let i = 0; i <= CAP; i++) {
        const a = a0 + i / CAP * Math.PI;
        positions.push(x0 + Math.cos(a) * BAND_R, 0, Math.sin(a) * BAND_R);
      }
    }
    const indices = [];
    for (let i = 1; i < 2 * CAP + 1; i++) indices.push(0, i, i + 1);
    return flat(name, positions, indices, updatable);
  }
  /**
   * A tile's middle, and a word's run across the board. The board is read
   * facing north, from the cabinet or the hub, and Babylon is left-handed:
   * facing north, east (+x) is on your LEFT. So columns run west, −u.
   */
  const tileU = (c) => PU - (c - 3.5) * PITCH, tileV = (r) => PV + (r - 3.5) * PITCH;
  const run = ({ r, c, dr, dc, n }) => ({
    u: tileU(c), v: tileV(r), length: (n - 1) * PITCH * Math.hypot(dr, dc),
    // Babylon turns local +x to (cos ry, −sin ry) in (x, z); the run goes (−dc, dr).
    ry: Math.atan2(-dr, -dc),
  });
  /** Two colours mixed, as a band of one lies over a tile of the other. */
  const mix = (a, b, f) => B.Color3.Lerp(B.Color3.FromHexString(a), B.Color3.FromHexString(b), f).toHexString();
  /**
   * A soft shadow on the grass under something `tall` metres high, thrown the
   * way main.js's sun throws it (−x, +z): painted, because nothing here casts.
   */
  function shade(u, v, tall, width, depth = width, square = false) {
    const su = u - .35 * tall * .4, sv = v + .28 * tall * .4;
    if (square) return box(SHADE, su, .005, sv, width, .002, depth);
    const disc = B.MeshBuilder.CreateCylinder('Ordhagen part', { diameter: 1, height: .002, tessellation: 20 }, scene);
    disc.scaling.set(width, 1, depth);
    return still(disc, SHADE, su, .005, sv);
  }

  // ---- the lawn, and the pot it grows in ----------------------------------
  box(LAWN, 0, -.25, 0, W, .5, D, SOIL);
  // A lip of turf over the soil, so the deck reads green from below too.
  box(LAWN, 0, -.04, 0, W + .06, .08, D + .06);
  // Mown stripes, a metre wide, each a hair proud of the lawn.
  for (let i = 0; i < W / 2; i++) box(STRIPE, -W / 2 + .5 + i * 2, .002, 0, 1, .004, D - .04);
  // The pot: a rolled rim, a tapering body, a saucer, and its drainage hole,
  // which is what you see of it from straight underneath.
  round(TERRA_LT, 0, -.85, 0, 10.8, 10.8, .7, 36);
  round(TERRA_DK, 0, -1.22, 0, 10.1, 10.1, .04, 36);
  round(TERRA, 0, -2.55, 0, 10.1, 6.4, 2.6, 36);
  round(TERRA_DK, 0, -3.98, 0, 7.2, 6.8, .26, 36);
  round(SOIL_DK, 0, -4.12, 0, 1.3, 1.3, .02, 16);
  // Moss on the pot's shoulder, and ivy hanging off the lawn over its rim on
  // the two sides the hub sees.
  for (let i = 0; i < 7; i++) {
    const a = .2 + i * .9 + hash(i, 3.3) * .4, y = -1.5 - hash(i, 7.1) * 1.2;
    const r = 5.05 - (y + 1.25) / -2.6 * 1.85 - .02;
    ball(i % 2 ? HEDGE_LT : LEAF, Math.cos(a) * r, y, Math.sin(a) * r, .9, .45, .9, .35, -a + Math.PI / 2, 4);
  }
  for (let i = 0; i < 6; i++) {
    const along = -4.5 + i * 1.8 + hash(i, 5.9) * .6, east = i % 2 === 0;
    for (let k = 0; k < 4; k++) {
      const out = W / 2 + .06 + k * .02, y = -.15 - k * .24 - hash(i + k, 2.2) * .05;
      const [u, v] = east ? [out, along + (k % 2) * .08] : [along + (k % 2) * .08, out];
      ball(k % 2 ? LEAF : HEDGE_LT, u, y, v, .2, 1.1, east ? .4 : 1, east ? 1 : .4);
    }
  }
  // Festoon lights looped round the lawn's edge, sagging between hooks.
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 24; i++) {
      const f = (i + .5) / 24, along = -W / 2 + f * W, sag = Math.sin(((i % 3) + .5) / 3 * Math.PI) * .1;
      const out = W / 2 + .08;
      const [u, v] = [[along, out], [along, -out], [out, along], [-out, along]][side];
      ball(bulbMat, u, -.16 - sag, v, .11, 1.2, 1, 1, 0, 2);
    }
  }

  // ---- the far edges: hedge, fence, beds ----------------------------------
  const edge = W / 2;
  for (const north of [true, false]) {
    // Along the north edge, or down the west one; the corner is the north's.
    const len = north ? W : D - .9, mid = north ? 0 : .45;
    const place = (along, across) => (north ? [along, across] : [across, along]);
    const hedge = (along, y, across, size) => {
      const [u, v] = place(along, across);
      return ball(HEDGE_DK, u, y, v, size, .8, 1, 1, along, 4);
    };
    let [u, v] = place(mid, -edge + .45);
    box(HEDGE, u, .55, v, north ? len : .9, 1.1, north ? .9 : len, HEDGE_DK);
    // A rounded, uneven top, and leafy lumps on the face toward the garden.
    for (let i = 0; i < len / .5; i++) {
      const along = mid - len / 2 + .25 + i * .5;
      hedge(along, 1.08 + hash(i, north ? 1.7 : 2.3) * .1, -edge + .45 + (hash(i, 9.1) - .5) * .2,
        .62 + hash(i, 4.4) * .3);
      if (i % 2) hedge(along, .5 + hash(i, 6.6) * .3, -edge + .88, .45);
    }
    // The fence: pickets with pointed tops, two rails, a post every two metres.
    const fence = -edge + 1.05, from = north ? -edge + 1.05 : -edge + 1.13, to = edge - .1;
    for (let along = from; along <= to; along += .3) {
      [u, v] = place(along, fence);
      box(PICKET, u, .42, v, north ? .09 : .03, .84, north ? .03 : .09);
      box(PICKET, u, .84, v, .064, .064, .03, undefined, north ? 0 : Math.PI / 2, 0, Math.PI / 4);
    }
    for (const y of [.28, .64]) {
      [u, v] = place((from + to) / 2, fence + .03);
      box(PICKET, u, y, v, north ? to - from : .03, .07, north ? .03 : to - from);
    }
    for (let along = from; along <= to; along += 2.1) {
      [u, v] = place(along, fence + .02);
      box(POST, u, .47, v, .11, .94, .11);
      box(POST, u, .96, v, .15, .04, .15);
    }
    // The bed in front of it.
    [u, v] = place(mid + (north ? .1 : 0), -edge + 1.6);
    box(SOIL, u, .02, v, north ? len - .2 : .9, .05, north ? .9 : len, SOIL_DK);
    // Hedge, fence and bed in one: hop it or fly it, there is no walking in.
    [u, v] = place(mid, -edge + 1.02);
    solid(u, v, north ? len / 2 : 1.02, north ? 1.02 : len / 2, 1.15);
  }

  // ---- what grows in the beds ---------------------------------------------
  function hollyhock(u, v, h, colour) {
    round(STEM, u, h / 2, v, .04, .06, h, 6);
    // Broad leaves round the foot and a few up the lower stalk.
    for (let k = 0; k < 6; k++) {
      const a = k * 2.1, y = k < 3 ? .14 : .35 + (k - 3) * .25, out = k < 3 ? .17 : .12;
      ball(LEAF, u + Math.cos(a) * out, y, v + Math.sin(a) * out, k < 3 ? .38 : .26, .16, 1, .7, -a);
    }
    // Open cups packed up the stalk, largest at the bottom, buds at the top.
    const n = 16, light = mix(colour, WHITE, .3);
    for (let k = 0; k < n; k++) {
      const f = k / (n - 1), y = .55 + f * (h - .6), d = .3 - f * .18, a = k * 2.4, off = .03 + d * .3;
      ball(f > .85 ? LEAF : k % 3 === 1 ? light : colour, u + Math.cos(a) * off, y, v + Math.sin(a) * off, d, .7);
    }
  }
  function tulips(u, v, colour, i) {
    for (let k = 0; k < 3; k++) {
      const du = (hash(i * 3 + k, 1.3) - .5) * .4, dv = (hash(i * 3 + k, 2.9) - .5) * .4, h = .3 + .07 * k;
      round(STEM, u + du, h / 2, v + dv, .02, .025, h, 5);
      ball(colour, u + du, h + .05, v + dv, .11, 1.35, 1, 1, 0, 3);
      ball(LEAF, u + du + .04, .12, v + dv, .07, 3, 1, .4, k * 2, 3);
    }
  }
  function lavender(u, v) {
    ball(SAGE, u, .1, v, .5, .5, 1, 1, 0, 4);
    for (let k = 0; k < 7; k++) {
      const a = k * .9, lean = .32;
      round(k % 2 ? LAVENDER : LAVENDER_LT, u + Math.cos(a) * .16, .38, v + Math.sin(a) * .16, .025, .045, .34, 5,
        Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    }
  }
  function daisies(u, v, i) {
    ball(LEAF, u, .06, v, .42, .35, 1, 1, 0, 4);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6 + hash(i, 3.7), du = Math.cos(a) * .12, dv = Math.sin(a) * .12;
      round(WHITE, u + du, .14, v + dv, .11, .11, .015, 8);
      round(SUN, u + du, .15, v + dv, .035, .035, .02, 6);
    }
  }
  /** The sunflower: tallest thing in the garden, its face turned toward the hub. */
  function sunflower(u, v, h) {
    round(STEM, u, h / 2, v, .06, .09, h, 8);
    for (let k = 0; k < 3; k++) ball(LEAF, u + Math.cos(k * 2.3) * .2, .8 + k * .55, v + Math.sin(k * 2.3) * .2, 1, .05, .42, .2, -k * 2.3);
    // Its frame: n faces out, W is its up and R its right.
    const n = new B.Vector3(1, -.35, 1).normalize();
    const Wv = new B.Vector3(0, 1, 0).subtract(n.scale(n.y)).normalize();
    const R = B.Vector3.Cross(Wv, n);
    const hu = u + n.x * .06, hy = h + .12, hv = v + n.z * .06;
    const disc = B.MeshBuilder.CreateCylinder('Ordhagen part', { diameter: .5, height: .1, tessellation: 16 }, scene);
    disc.rotation = B.Vector3.RotationFromAxis(R, n, Wv.scale(-1));
    still(disc, BROWN, hu, hy, hv);
    for (let ring = 0; ring < 2; ring++) {
      for (let k = 0; k < 14; k++) {
        const a = (k + ring * .5) / 14 * Math.PI * 2, reach = .34 - ring * .05;
        const t = R.scale(Math.sin(a)).subtract(Wv.scale(Math.cos(a)));
        const d = R.scale(Math.cos(a)).add(Wv.scale(Math.sin(a)));
        const petal = B.MeshBuilder.CreateSphere('Ordhagen part', { diameter: 1, segments: 3 }, scene);
        petal.scaling.set(.12, .26, .04);
        petal.rotation = B.Vector3.RotationFromAxis(t, d, n);
        still(petal, ring ? SUN : PETAL_DK, hu + d.x * reach - n.x * .02 * (1 - ring),
          hy + d.y * reach - n.y * .02 * (1 - ring), hv + d.z * reach - n.z * .02 * (1 - ring));
      }
    }
  }
  sunflower(-4.4, -4.4, 2.9);
  // North bed, west to east, then the west bed, north to south.
  const BED = [
    ['lavender'], ['hollyhock', ROSE, 2.3], ['tulips', SUN], ['hollyhock', CORAL, 2.0], ['lavender'],
    ['hollyhock', mix(ROSE, WHITE, .35), 2.4], ['tulips', ROSE], ['daisies'], ['tulips', CORAL], ['lavender'],
    ['daisies'],
  ];
  const WEST = [
    ['tulips', LILAC], ['hollyhock', CORAL, 2.2], ['lavender'], ['daisies'], ['hollyhock', ROSE, 2.5],
    ['tulips', SUN], ['lavender'], ['hollyhock', LILAC, 2.1], ['tulips', ROSE], ['daisies'], ['lavender'],
  ];
  [...BED.map((p, i) => [p, -3.4 + i * .9, -4.4]), ...WEST.map((p, i) => [p, -4.4, -3.4 + i * .9])]
    .forEach(([[kind, colour, h], u, v], i) => {
      if (kind === 'hollyhock') hollyhock(u, v, h, colour);
      else if (kind === 'tulips') tulips(u, v, colour, i);
      else if (kind === 'lavender') lavender(u, v);
      else daisies(u, v, i);
    });

  // ---- the planter: the game's board --------------------------------------
  const inner = 8 * PITCH + .1, wall = .14, outer = inner + 2 * wall, h = .62;
  for (const s of [-1, 1]) {
    box(WOOD, PU, h / 2, PV + s * (inner / 2 + wall / 2), outer, h, wall, WOOD_DK);
    box(WOOD, PU + s * (inner / 2 + wall / 2), h / 2, PV, wall, h, inner, WOOD_DK);
    // Plank seams on the outer faces, and the top board, a lighter wood.
    for (const y of [.21, .42]) {
      box(WOOD_DK, PU, y, PV + s * (outer / 2 + .003), outer - .2, .018, .01);
      box(WOOD_DK, PU + s * (outer / 2 + .003), y, PV, .01, .018, outer - .2);
    }
    box(WOOD_LT, PU, h + .02, PV + s * (inner / 2 + wall / 2), outer + .08, .04, wall + .08);
    box(WOOD_LT, PU + s * (inner / 2 + wall / 2), h + .02, PV, wall + .08, .04, inner);
  }
  // Corner posts, and their nail heads.
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      box(WOOD_DK, PU + su * (outer / 2 - .02), .36, PV + sv * (outer / 2 - .02), .2, .72, .2);
      for (const y of [.18, .5]) {
        ball(INK, PU + su * (outer / 2 + .08), y, PV + sv * (outer / 2 - .02), .035, 1, .5, 1, 0, 4);
        ball(INK, PU + su * (outer / 2 - .02), y, PV + sv * (outer / 2 + .08), .035, 1, 1, .5, 0, 4);
      }
    }
  }
  solid(PU, PV, outer / 2 + .1, outer / 2 + .1, h + .04);
  shade(PU, PV, h, outer + .14, outer + .14, true);
  box(SOIL_DK, PU, .5, PV, inner, .06, inner);
  // The tiles: cream faces, darker sides, a little gap of soil between.
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) box(TILE, tileU(c), TILE_TOP - .03, tileV(r), TILE_W, .06, TILE_W, TILE_SIDE);
  }
  // The letters: every stroke of all sixty-four, one flat mesh.
  {
    const positions = [], indices = [], half = .018, gw = .2 / 4, gh = .26 / 4, y = floor + TILE_TOP + .006;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const ox = cx + tileU(c) + .1, oz = cz + tileV(r) + .13;
        for (const line of GLYPHS[GRID[r][c]]) {
          for (let k = 0; k + 3 < line.length; k += 2) {
            // Glyph x is the reader's right, −x (see tileU); glyph y is up the tile, north, −z.
            const x1 = ox - line[k] * gw, z1 = oz - line[k + 1] * gh, x2 = ox - line[k + 2] * gw, z2 = oz - line[k + 3] * gh;
            const len = Math.hypot(x2 - x1, z2 - z1), dx = (x2 - x1) / len * half, dz = (z2 - z1) / len * half;
            const at = positions.length / 3;
            positions.push(x1 - dx + dz, y, z1 - dz - dx, x2 + dx + dz, y, z2 + dz - dx,
              x2 + dx - dz, y, z2 + dz + dx, x1 - dx - dz, y, z1 - dz + dx);
            indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
          }
        }
      }
    }
    still(flat('Ordhagen letters', positions, indices), INK, -cx, -floor, -cz);
  }
  // Two words found: a band of flower colour over each, as if seen through.
  for (const word of FOUND) {
    const { u, v, length, ry } = run(word);
    still(turned(stadium('Ordhagen band', length), 0, ry), mix(TILE, word.colour, .62), u, TILE_TOP + .003, v);
  }
  // A flower bloomed on the rim for every word found, the sweeping band's too.
  const RIM = [[-1.5, 1], [-.2, 1], [1.1, 1], [1, -.7], [1, .6]];
  [ROSE, MINT, SUN, LILAC, CORAL].forEach((colour, i) => {
    const [a, b] = RIM[i], edgeAt = inner / 2 + wall / 2;
    const u = PU + (b === 1 ? a : edgeAt), v = PV + (b === 1 ? edgeAt : b);
    for (let k = 0; k < 5; k++) {
      const t = k / 5 * Math.PI * 2 + i;
      ball(colour, u + Math.cos(t) * .11, h + .08, v + Math.sin(t) * .11, .19, .35);
    }
    ball(i === 2 ? CORAL : SUN, u, h + .1, v, .1, .6);
    ball(LEAF, u + .12, h + .05, v - .1, .16, .2, 1, .5, i);
  });

  // ---- about the lawn -----------------------------------------------------
  // Stepping stones from the landing corner up to the cabinet's front.
  [[5, 5], [4.55, 3.7], [4.15, 2.4], [3.85, 1.1], [3.6, -.2], [3.45, -1.35]].forEach(([u, v], i) => {
    const d = .62 + hash(i, 8.3) * .14;
    round(STONE, u, .02, v, d, d, .05, 10, 0, hash(i, 2.7) * 3);
  });
  // A birdbath on the east lawn, with a robin on its rim.
  const BATH = [5.1, 2.3];
  round(STONE, BATH[0], .36, BATH[1], .14, .26, .72, 12);
  round(STONE, BATH[0], .05, BATH[1], .4, .44, .1, 12);
  round(STONE, BATH[0], .8, BATH[1], .72, .3, .16, 16);
  round(mix(SKY_BLUE, WHITE, .25), BATH[0], .87, BATH[1], .6, .6, .01, 16);
  ball('#6b4a2e', BATH[0] - .3, .95, BATH[1] + .05, .12, .9, 1.3, 1, .3);
  ball(CORAL, BATH[0] - .26, .94, BATH[1] + .07, .08, 1, 1, 1);
  ball('#6b4a2e', BATH[0] - .23, 1.01, BATH[1] + .07, .075);
  round(SUN, BATH[0] - .19, 1.01, BATH[1] + .08, 0, .02, .05, 4, 0, 0, -Math.PI / 2);
  solid(BATH[0], BATH[1], .36, .36, .95);
  shade(BATH[0], BATH[1], .9, .5);
  // Daisies in the grass, kept off the stones, the board and the cabinet.
  const TAKEN = [BATH, [-3.25, 3.75], [2.35, 4.75], [.7, 3.55], [-3.3, -.1]];
  for (let i = 0, made = 0; made < 22 && i < 200; i++) {
    const u = -3.6 + hash(i, 12.9898) * 9.3, v = -3.6 + hash(i, 78.233) * 9.3;
    if (Math.abs(u - PU) < outer / 2 + .3 && Math.abs(v - PV) < outer / 2 + .3) continue;
    if (u > 2.5 && v > -3.8 && v < -1.2) continue;          // the cabinet's floor
    if (Math.abs(u - 4.1 + (v - 1) * .25) < .5) continue;   // the stones
    if (TAKEN.some(([tu, tv]) => Math.hypot(u - tu, v - tv) < .5)) continue;
    round(WHITE, u, .008, v, .08, .08, .01, 6);
    made++;
  }
  // A potted geranium by the board.
  round(TERRA, -3.3, .21, -.1, .48, .34, .42, 16);
  round(TERRA_LT, -3.3, .43, -.1, .54, .54, .08, 16);
  ball(LEAF, -3.3, .58, -.1, .5, .55, 1, 1, 0, 4);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    ball(k % 2 ? ROSE : CORAL, -3.3 + Math.cos(a) * .15, .72 + hash(k, 3.1) * .05, -.1 + Math.sin(a) * .15, .13);
  }
  solid(-3.3, -.1, .3, .3, .8);
  shade(-3.3, -.1, .5, .62);
  // The watering can, its spout to the board.
  {
    const cu = .7, cv = 3.55, yaw = Math.PI + .5, s = Math.sin(yaw), c = Math.cos(yaw);
    const at = (x, z) => [cu + x * c + z * s, cv - x * s + z * c];
    round(TIN, cu, .17, cv, .3, .34, .34, 16);
    round(STEEL, cu, .345, cv, .2, .3, .03, 16);
    let [u, v] = at(0, .3);
    round(TIN, u, .3, v, .035, .07, .42, 8, 1.0, yaw);
    [u, v] = at(0, .48);
    round(STEEL, u, .43, v, .11, .07, .05, 10, 1.0, yaw);
    const handle = B.MeshBuilder.CreateTorus('Ordhagen part', { diameter: .3, thickness: .035, tessellation: 16 }, scene);
    [u, v] = at(0, -.04);
    still(turned(handle, 0, yaw, Math.PI / 2), TIN, u, .36, v);
    solid(cu, cv, .3, .3, .5);
    shade(cu, cv, .4, .5);
  }

  // ---- the gnomes ---------------------------------------------------------
  /** A garden gnome `s` metres tall, facing `yaw`: red hat, white beard, blue coat. */
  function gnome(u0, v0, s, yaw, holds) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    // Gnome-local x is his right, z his front: placed and turned with him.
    const at = (mesh, look, x, y, z, rx = 0, rz = 0) =>
      still(turned(mesh, rx, yaw, rz), look, u0 + (x * c + z * sn) * s, y * s, v0 + (-x * sn + z * c) * s);
    const sphere = (d, sy = 1) => {
      const m = B.MeshBuilder.CreateSphere('Ordhagen gnome', { diameter: d * s, segments: 6 }, scene);
      m.scaling.y = sy;
      return m;
    };
    const cyl = (top, bottom, height, sides = 12) => B.MeshBuilder.CreateCylinder('Ordhagen gnome',
      { diameterTop: top * s, diameterBottom: bottom * s, height: height * s, tessellation: sides }, scene);
    const cube = (w, hh, d) => B.MeshBuilder.CreateBox('Ordhagen gnome', { width: w * s, height: hh * s, depth: d * s }, scene);
    for (const x of [-.085, .085]) at(sphere(.17, .55), BOOT, x, .045, .05);
    at(cyl(.2, .34, .36, 16), COAT, 0, .25, 0);
    at(cyl(.26, .26, .05, 16), BELT, 0, .33, 0);
    at(cube(.07, .05, .02), SUN, 0, .33, .13);
    for (const x of [-1, 1]) {
      at(cyl(.075, .075, .22, 8), COAT, x * .15, .33, .02, 0, x * .5);
      at(sphere(.075), SKIN, x * .2, .23, .05);
    }
    at(sphere(.2), SKIN, 0, .53, 0);
    for (const x of [-.045, .045]) at(sphere(.028), INK, x, .565, .088);
    at(cyl(.22, .02, .27, 10), BEARD, 0, .4, .075);
    at(sphere(.12, .5), BEARD, 0, .495, .095);
    at(sphere(.07), NOSE, 0, .52, .105);
    at(cyl(.235, .235, .04, 16), HAT, 0, .6, -.005);
    at(cyl(0, .23, .4, 12), HAT, 0, .79, -.03, -.15, .12);
    if (holds === 'spade') {
      at(cyl(.03, .03, .62, 6), HANDLE, .24, .33, .1);
      at(cube(.13, .17, .02), STEEL, .24, .06, .1);
      at(cube(.12, .03, .03), HANDLE, .24, .645, .1);
    } else {
      at(cyl(.02, .02, .3, 5), STEM, -.2, .36, .1);
      at(sphere(.11), ROSE, -.2, .53, .1);
      at(sphere(.04), SUN, -.2, .535, .15);
    }
    solid(u0, v0, .22 * s, .22 * s, s);
    shade(u0, v0, s * .5, .5 * s, .42 * s);
  }
  gnome(-3.25, 3.75, 1, Math.PI / 4, 'spade');
  gnome(2.35, 4.75, .82, .35, 'flower');

  // ---- the name-board mast ------------------------------------------------
  if (mast) {
    box(WOOD_DK, mast.x - cx, mast.top / 2, mast.z - cz, .16, mast.top, .16);
    solid(mast.x - cx, mast.z - cz, .1, .1, mast.top);
  }

  // ---- what moves ---------------------------------------------------------
  // The band, built as long as the longest word it finds so its bounds hold
  // all of them; animate() pulls its far end back along it.
  const sweeps = SWEEPS.map((word) => ({ ...run(word), word }));
  const longest = Math.max(...sweeps.map((s) => s.length));
  const band = stadium('Ordhagen sweep', longest, true);
  band.material = matte;
  band.isPickable = false;
  band.receiveShadows = true;
  const shape = Float32Array.from(band.getVerticesData(B.VertexBuffer.PositionKind));
  const pos = Float32Array.from(shape);
  const far = CAP + 1; // the far cap's vertices are the second half
  const tints = sweeps.map((s) => colours(band, mix(TILE, s.word.colour, .62)));
  band.setVerticesData(B.VertexBuffer.ColorKind, tints[0], true);
  let at = -1, clock = 0;

  function place(i) {
    const s = sweeps[i];
    band.position.set(cx + s.u, floor + TILE_TOP + .004, cz + s.v);
    band.rotation.y = s.ry;
    band.updateVerticesData(B.VertexBuffer.ColorKind, tints[i]);
  }
  function stretch(length) {
    for (let i = far; i < far * 2; i++) pos[i * 3] = shape[i * 3] - longest + length;
    band.updateVerticesData(B.VertexBuffer.PositionKind, pos);
  }

  const reach = outer / 2 + .2;
  const seen = watch(scene, [cx + PU - reach, floor, cz + PV - reach], [cx + PU + reach, floor + 1, cz + PV + reach], { range: FAR });

  function animate(dt) {
    if (dt > 0 && !seen()) return;
    clock += Math.min(dt, .05);
    const s = sweeps[Math.max(at, 0)], drag = (s.word.n - 1) * STEP;
    if (at < 0 || clock >= drag + HOLD + GAP) {
      at = (at + 1) % sweeps.length;
      clock = 0;
      place(at);
      band.setEnabled(true);
      stretch(0);
      return;
    }
    if (clock < drag) stretch(s.length * clock / drag);
    else if (clock < drag + HOLD) { if (clock - dt < drag) stretch(s.length); }
    else band.setEnabled(false);
  }
  animate(0);
  for (const mat of [matte, bulbMat]) mat.freeze();
  for (const mesh of statics) mesh.freezeWorldMatrix();
  return { blockers, statics, animate };
}
