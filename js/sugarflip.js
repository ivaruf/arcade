/* =============================================================================
 * sugarflip.js — the candy factory: Sugarflip's island, built in code.
 *
 * Sugarflip is pinball in a candy factory on the night shift, so the island
 * is the factory, cut out and floated over the aquarium on an upside-down
 * waffle cone. The deck is a bar of the game's darkest chocolate, scored into
 * squares, its edge iced in bubblegum pink with drips running down the sides,
 * and a cherry hanging from the cone's tip. At the back stands the hall: a
 * chocolate building with a zigzag roof of pink, a row of lit lemon windows,
 * and three candy-cane chimneys puffing smoke in the game's flavours — pink,
 * mint and sky. Out of its door a conveyor belt climbs toward the hub, its
 * rails in mint, to a gumball machine whose globe is full; on the other side
 * a giant lollipop. Between them, in front of the factory and facing the
 * welcome cloud, the game's own machine: the pinball table (js/pinball.js),
 * with the take-home machine beside it.
 *
 * WHAT MOVES. One gumball. It rolls out of the factory door onto the belt,
 * rides it up, hops off the end into the gumball machine's lid and drops in;
 * a moment later the next comes out of the door in the next flavour. That is
 * the game's own serve — "a gumball machine turns its crank and drops one" —
 * played backwards, the factory filling the machine.
 *
 * COST (PERFORMANCE.md, CLAUDE.md §5). The ratified shape for an island:
 * flat colour by vertex, one material per glow colour.
 *   - Everything still is returned in `statics` for room.js to merge: deck,
 *     icing, cone, factory, chimneys, smoke, belt, gumball machine, lollipop
 *     and mast are ONE vertex-coloured matte; the lit parts are one emissive
 *     material per glow colour: lemon windows, the pink line round the deck,
 *     the belt's mint rails. Four draws for the lot.
 *   - The one moving part is the gumball, one mesh. Its flavour is which of
 *     those three glow materials it wears — a pointer swap, never a new
 *     material.
 *   - animate() allocates nothing: the belt's ends and the hop are plain
 *     numbers worked out once, every pose a position.set(). It does nothing
 *     at all while the belt is out of view or beyond FAR metres (moving.js).
 *   - Nothing casts a shadow, nothing is a thin instance, nothing is built
 *     hidden for later.
 *
 * Coordinates: island-local (u, v) = (x − cx, z − cz), so +v is toward the
 * welcome cloud, which lies due south. A slot at yaw 0 faces +z, as in room.js.
 * ========================================================================== */

import { FAR, watch } from './moving.js';

/** The game's palette (sugarflip DESIGN.md §5). */
const PINK = '#ff5fa2', MINT = '#6fe0c0', LEMON = '#ffd84a', SKY = '#74c4ff', CHERRY = '#e8364f',
  GRAPE = '#9b6bff', PINK_SOFT = '#ffb3d1';
/** Flat colours, a shade under the game's where the sky's light (a 1.0
 * hemisphere plus a 1.15 sun, room.js SKY_LOOK) would wash them out. */
const CHOC_DEEP = '#2b1610', GROOVE = '#170a06', GLOSS = '#46241a', WALL = '#4f2a1b', ICING = '#f08dbb',
  ROOF = '#e2558f', CREAM = '#f4e4c8', WAFFLE = '#bf8248', WAFFLE_DK = '#8f5a2c', BELT = '#3a1f14',
  STEEL = '#c9c6c4', GLASS = '#d6ebfa', CHERRY_DK = '#c22a40', DOOR = '#140804';

const BELT_X = 2.6;                       // u of the conveyor and the gumball machine
const BELT_FROM = [-2.6, .7];             // (v, height) where the belt starts, inside the hall
const BELT_TO = [1.35, 2.2];              // and where it ends, over the gumball machine
const GLOBE_V = 2.0, GLOBE_Y = 1.37, GLOBE_R = .5;
const BALL = .28;                         // the gumball's diameter
const BELT_SPEED = .75;                   // m/s
const HOP = .5, SINK = .3, REST = 1.2;    // seconds: off the end, into the globe, before the next

export function createSugarflipIsland(scene, island, { mast } = {}) {
  const B = BABYLON;
  const floor = island.y;
  const W = island.x[1] - island.x[0];
  const D = island.z[1] - island.z[0];
  const cx = island.x[0] + W / 2, cz = island.z[0] + D / 2;
  const blockers = [];
  const statics = [];

  // ---- materials ----------------------------------------------------------
  const matte = new B.StandardMaterial('Sugarflip matte', scene);
  matte.diffuseColor = new B.Color3(1, 1, 1); // the vertex colour carries it
  matte.specularColor = new B.Color3(.06, .05, .05);
  function glow(name, colour) {
    const mat = new B.StandardMaterial(`Sugarflip ${name}`, scene);
    mat.disableLighting = true;
    mat.diffuseColor = B.Color3.Black();
    mat.specularColor = B.Color3.Black();
    mat.emissiveColor = B.Color3.FromHexString(colour);
    return mat;
  }
  const lemonMat = glow('lemon', LEMON);
  const pinkMat = glow('pink', PINK);
  const mintMat = glow('mint', MINT);

  // ---- builders -----------------------------------------------------------
  /** A still mesh, placed in (u, height, v): matte when `look` is a hex string, a light when a material. */
  function still(mesh, look, u, y, v, solid = false) {
    mesh.position.set(cx + u, floor + y, cz + v);
    if (typeof look === 'string') {
      const c = B.Color3.FromHexString(look);
      const n = mesh.getTotalVertices();
      const rgba = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        rgba[i * 4] = c.r; rgba[i * 4 + 1] = c.g; rgba[i * 4 + 2] = c.b; rgba[i * 4 + 3] = 1;
      }
      mesh.setVerticesData(B.VertexBuffer.ColorKind, rgba, false);
      // No textures anywhere here: UVs would only stop the merge.
      mesh.removeVerticesData(B.VertexBuffer.UVKind);
      mesh.material = matte;
    } else mesh.material = look;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.computeWorldMatrix(true);
    statics.push(mesh);
    if (solid) {
      const { minimumWorld: lo, maximumWorld: hi } = mesh.getBoundingInfo().boundingBox;
      blockers.push({ x: (lo.x + hi.x) / 2, z: (lo.z + hi.z) / 2, hx: (hi.x - lo.x) / 2,
        hz: (hi.z - lo.z) / 2, base: floor, top: hi.y });
    }
    return mesh;
  }
  /** Rotation goes in before the placement, so the bounds it is measured by are the turned ones. */
  const turned = (mesh, rx = 0, rz = 0) => { mesh.rotation.set(rx, 0, rz); return mesh; };
  const box = (look, u, y, v, width, height, depth, solid = false, rx = 0, rz = 0) =>
    still(turned(B.MeshBuilder.CreateBox('Sugarflip part', { width, height, depth }, scene), rx, rz),
      look, u, y, v, solid);
  const round = (look, u, y, v, top, bottom, height, sides = 16, rx = 0, rz = 0) =>
    still(turned(B.MeshBuilder.CreateCylinder('Sugarflip part',
      { diameterTop: top, diameterBottom: bottom, height, tessellation: sides }, scene), rx, rz), look, u, y, v);
  const ball = (look, u, y, v, diameter, sy = 1) => {
    const mesh = B.MeshBuilder.CreateSphere('Sugarflip part', { diameter, segments: 8 }, scene);
    mesh.scaling.y = sy;
    return still(mesh, look, u, y, v);
  };
  /** A repeatable scatter: the same island every visit. */
  const hash = (i, k) => Math.abs(Math.sin(i * k) * 43758.5453) % 1;

  // ---- the chocolate bar --------------------------------------------------
  box(CHOC_DEEP, 0, -.25, 0, W, .5, D);
  // Scored into six squares a side: a groove, and a glossy edge beside it.
  for (let i = 1; i < 6; i++) {
    const at = -W / 2 + i * W / 6;
    box(GROOVE, at, .004, 0, .07, .008, D - .3);
    box(GLOSS, at + .07, .003, 0, .07, .006, D - .3);
    box(GROOVE, 0, .005, at, W - .3, .008, .07);
    box(GLOSS, 0, .0035, at + .07, W - .3, .006, .07);
  }
  // The icing: a band just under the top, so it never shares the deck's
  // plane, with drips running down every side.
  box(ICING, 0, -.085, 0, W + .08, .16, D + .08);
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 9; i++) {
      const along = -W / 2 + .6 + i * (W - 1.2) / 8 + (hash(i + side * 9, 7.31) - .5) * .3;
      const len = .18 + hash(i + side * 9, 3.17) * .34;
      const out = W / 2 + .03;
      const [u, v] = [[along, out], [along, -out], [out, along], [-out, along]][side];
      ball(ICING, u, -.16 - len / 2, v, .14, len / .14);
    }
  }
  // A pink line round the slab's sides: what the hub sees of it.
  box(pinkMat, 0, -.36, D / 2 + .005, W - .4, .05, .02);
  box(pinkMat, 0, -.36, -D / 2 - .005, W - .4, .05, .02);
  box(pinkMat, W / 2 + .005, -.36, 0, .02, .05, D - .4);
  box(pinkMat, -W / 2 - .005, -.36, 0, .02, .05, D - .4);
  // The waffle cone, upside down, and a cherry hanging from its tip.
  round(WAFFLE, 0, -2.4, 0, 9.6, .5, 3.8, 28);
  // Three bands of the darker bake round it, each just proud of the cone.
  const cone = (y) => .5 + 9.1 * (y + 4.3) / 3.8;
  for (const y of [-.62, -1.9, -3.1]) round(WAFFLE_DK, 0, y, 0, cone(y + .05) + .12, cone(y - .05) + .12, .1, 28);
  ball(CHERRY_DK, 0, -4.55, 0, .7);

  // ---- the factory --------------------------------------------------------
  const hallU = -.5, hallV = -3.6, hallW = 8.2, hallD = 3.2, hallH = 2.6;
  box(WALL, hallU, hallH / 2, hallV, hallW, hallH, hallD, true);
  box(CHOC_DEEP, hallU, .12, hallV, hallW + .08, .24, hallD + .08);
  box(ICING, hallU, hallH - .1, hallV, hallW + .1, .22, hallD + .1);
  for (let i = 0; i < 8; i++) {
    ball(ICING, hallU - hallW / 2 + .5 + i * 1.03, hallH - .32 - hash(i, 5.7) * .12, hallV + hallD / 2 + .04,
      .16, 1.4 + hash(i, 2.9) * 1.6);
  }
  // The zigzag roof: five ridges, each a box on its edge half sunk in the hall.
  for (let i = 0; i < 5; i++) {
    box(ROOF, hallU - hallW / 2 + .82 + i * 1.64, hallH, hallV, 1.16, 1.16, hallD - .1, false, 0, Math.PI / 4);
  }
  // Lit windows along the front, and the door the belt comes out of.
  const front = hallV + hallD / 2;
  for (const u of [-3.9, -2.5, -1.1, .3]) box(lemonMat, u, 1.45, front + .02, .75, .9, .04);
  box(DOOR, BELT_X, .78, front + .02, 1.1, 1.5, .04);
  for (let i = 0; i < 6; i++) {
    box(i % 2 ? CREAM : CHERRY, BELT_X - .55 + .1 + i * .18, 1.66, front + .24, .18, .06, .5, false, .35);
  }
  // Three candy-cane chimneys on the roof, smoke in three flavours.
  const smoke = [PINK_SOFT, MINT, SKY];
  [[-3.7, -3.9, 5.2], [-2.3, -4.3, 5.9], [-.9, -3.7, 4.9]].forEach(([u, v, top], n) => {
    let i = 0;
    for (let y = hallH; y < top; y += .4, i++) {
      round(i % 2 ? CREAM : CHERRY, u, y + Math.min(.4, top - y) / 2, v, .55, .55, Math.min(.4, top - y), 16);
    }
    round(CHOC_DEEP, u, top + .06, v, .68, .68, .12, 16);
    for (let k = 0; k < 3; k++) {
      const colour = smoke[(n + k) % 3];
      const d = .65 + k * .25;
      ball(colour, u + .3 + k * .42, top + .5 + k * .62, v, d);
      ball(colour, u + .55 + k * .42, top + .38 + k * .62, v + .15, d * .7);
    }
  });

  // ---- the conveyor -------------------------------------------------------
  const [v0, y0] = BELT_FROM, [v1, y1] = BELT_TO;
  const run = v1 - v0, rise = y1 - y0, length = Math.hypot(run, rise), pitch = Math.atan2(rise, run);
  const vm = (v0 + v1) / 2, ym = (y0 + y1) / 2;
  // A positive pitch about x would lower the +v end; this one lifts it.
  box(BELT, BELT_X, ym, vm, .6, .08, length, false, -pitch);
  for (const side of [-1, 1]) box(mintMat, BELT_X + side * .32, ym + .06, vm, .04, .1, length, false, -pitch);
  for (const [v, y] of [BELT_FROM, BELT_TO]) round(STEEL, BELT_X, y, v, .16, .16, .66, 12, 0, Math.PI / 2);
  for (const v of [-1.6, -.3, .8]) {
    const h = y0 + (v - v0) / run * rise - .06;
    for (const side of [-1, 1]) box(CHOC_DEEP, BELT_X + side * .24, h / 2, v, .06, h, .06);
  }
  blockers.push({ x: cx + BELT_X, z: cz + (front + v1) / 2, hx: .36, hz: (v1 - front) / 2, base: floor, top: floor + y1 + .1 });

  // ---- the gumball machine ------------------------------------------------
  round(CHERRY_DK, BELT_X, .06, GLOBE_V, .9, .9, .12, 20);
  round(CHERRY, BELT_X, .345, GLOBE_V, .5, .6, .45, 20);
  box(CHERRY, BELT_X, .72, GLOBE_V, .62, .3, .62);
  box(CREAM, BELT_X, .72, GLOBE_V + .32, .3, .2, .03);
  round(LEMON, BELT_X + .08, .72, GLOBE_V + .35, .16, .16, .04, 12, Math.PI / 2);
  box(STEEL, BELT_X - .12, .64, GLOBE_V + .36, .12, .08, .1);
  ball(GLASS, BELT_X, GLOBE_Y, GLOBE_V, GLOBE_R * 2);
  // Full: gumballs pressed against the glass, spread by the golden angle and
  // kept off the bottom where the works are.
  const flavours = [PINK, MINT, LEMON, SKY, GRAPE, CHERRY];
  for (let i = 0; i < 22; i++) {
    const y = 1 - (i + .5) / 22 * 1.7;
    const r = Math.sqrt(1 - y * y), a = i * 2.39996;
    ball(flavours[i % 6], BELT_X + Math.cos(a) * r * .47, GLOBE_Y + y * .47, GLOBE_V + Math.sin(a) * r * .47, .17);
  }
  round(CHERRY, BELT_X, GLOBE_Y + GLOBE_R + .02, GLOBE_V, .4, .46, .14, 20);
  blockers.push({ x: cx + BELT_X, z: cz + GLOBE_V, hx: .5, hz: .5, base: floor, top: floor + GLOBE_Y + GLOBE_R + .1 });

  // ---- the giant lollipop -------------------------------------------------
  const lu = -4.3, lv = -1.0, ly = 3.4;
  round(CREAM, lu, ly / 2, lv, .12, .12, ly, 10);
  blockers.push({ x: cx + lu, z: cz + lv, hx: .12, hz: .12, base: floor, top: floor + ly });
  round(PINK, lu, ly, lv, 1.7, 1.7, .16, 32, Math.PI / 2);
  // A cream spiral on both faces.
  for (const face of [-1, 1]) {
    const path = [];
    for (let i = 0; i <= 64; i++) {
      const a = i / 64 * Math.PI * 6.4, r = .06 + i / 64 * .72;
      path.push(new B.Vector3(cx + lu + Math.cos(a) * r * face, floor + ly + Math.sin(a) * r, cz + lv + face * .085));
    }
    const spiral = B.MeshBuilder.CreateTube('Sugarflip part', { path, radius: .045, tessellation: 6 }, scene);
    // The tube is built where it stands; still() places by offset from there.
    still(spiral, CREAM, -cx, -floor, -cz);
  }

  // ---- the name-board mast ------------------------------------------------
  if (mast) box(CHOC_DEEP, mast.x - cx, mast.top / 2, mast.z - cz, .16, mast.top, .16, true);

  // ---- what moves ---------------------------------------------------------
  const gumball = B.MeshBuilder.CreateSphere('Sugarflip gumball', { diameter: BALL, segments: 10 }, scene);
  const flavour = [pinkMat, lemonMat, mintMat];
  let served = 0;
  gumball.material = flavour[0];
  gumball.isPickable = false;

  // The ball rides the belt's top surface: lifted off its centre line along
  // the belt's normal, which leans back toward the factory.
  const lift = .04 + BALL / 2;
  const nz = -Math.sin(pitch) * lift, ny = Math.cos(pitch) * lift;
  const sx = cx + BELT_X, ride = length / BELT_SPEED;
  const sz = cz + v0 + nz, sy = floor + y0 + ny, ez = cz + v1 + nz, ey = floor + y1 + ny;
  // The hop: up off the end and over into the lid, then down inside the glass.
  const lidY = floor + GLOBE_Y + GLOBE_R + .1 + BALL / 2, gz = cz + GLOBE_V;
  const hz = (ez + gz) / 2, hy = Math.max(ey, lidY) + .35;
  const sinkY = floor + GLOBE_Y;
  let clock = 0;

  function pose() {
    if (clock < REST) { gumball.position.set(sx, sy, sz); return; } // still in the hall
    let k = clock - REST;
    if (k < ride) {
      const f = k / ride;
      gumball.position.set(sx, sy + (ey - sy) * f, sz + (ez - sz) * f);
      return;
    }
    k -= ride;
    if (k < HOP) {
      const f = k / HOP, g = 1 - f;
      gumball.position.set(sx, g * g * ey + 2 * f * g * hy + f * f * lidY, g * g * ez + 2 * f * g * hz + f * f * gz);
      return;
    }
    k -= HOP;
    const f = Math.min(1, k / SINK);
    gumball.position.set(sx, lidY + (sinkY - lidY) * f, gz);
  }

  const seen = watch(scene, [sx - .5, floor, cz + front - .7], [sx + .5, floor + y1 + 1, cz + GLOBE_V + .6], { range: FAR });
  const loop = REST + ride + HOP + SINK;

  function animate(dt) {
    if (dt > 0 && !seen()) return;
    clock += Math.min(dt, .05);
    if (clock >= loop) {
      clock -= loop;
      gumball.material = flavour[++served % flavour.length];
    }
    pose();
  }
  animate(0);
  // Nothing about a material changes after this; the gumball's flavour is
  // which material it wears, not what the material holds.
  for (const mat of [matte, lemonMat, pinkMat, mintMat]) mat.freeze();
  for (const mesh of statics) mesh.freezeWorldMatrix();
  return { blockers, statics, animate };
}
