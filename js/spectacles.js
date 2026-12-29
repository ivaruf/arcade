/* =============================================================================
 * spectacles.js — Spectacles: the island the shows are put on from.
 *
 * Started 2026-10-30 with one thing on it, the free rockets (rockets.js), and
 * meant to grow: the arcade may one day put on bigger shows, and this is where
 * they start. Whatever lands here keeps to the one rule the idea was found
 * with: shows are watched, never played, and no price ever appears in the sky.
 *
 * WHERE. Straight behind the main island (+z), a little above it, so its sign
 * is what you see over the parents' board when you turn round, and nothing is
 * behind it but sky for the rockets.
 *
 * WHAT IT LOOKS LIKE is a model of its own (assets/3d/spectacles-island.glb,
 * from assets/3d/source/spectacles_island.py, loaded through room.js
 * ISLAND_MODELS with its blockers). This file letters the sign, whose face the
 * model leaves empty, in the player's language, and builds a plain island and
 * board only when the model did not arrive.
 *
 * COST (PERFORMANCE.md, CLAUDE.md §5): the model is three vertex-coloured
 * finishes and three glows. The sign's face is its own mesh, kept out of the
 * glow layer, and is repainted only on a language switch. Nothing here moves.
 * ========================================================================== */
import { t } from './i18n.js';

const DECK = '#2a2350', FIELD = '#1f1a3d', RAY = '#5a4a2a', RIM = '#f6c945',
  KEEL = '#1b1638', POST = '#3a3360', BOARD = '#141a3d';
const BULBS = ['#ff5fb4', '#ffd23f', '#38e1f0'];

export function createSpectaclesIsland(scene, island, { model = false } = {}) {
  const B = BABYLON;
  const floor = island.y;
  const W = island.x[1] - island.x[0];
  const D = island.z[1] - island.z[0];
  const cx = island.x[0] + W / 2, cz = island.z[0] + D / 2;
  const blockers = [];
  const statics = [];

  const matte = new B.StandardMaterial('Spectacles matte', scene);
  matte.diffuseColor = new B.Color3(1, 1, 1); // the vertex colour carries it
  matte.specularColor = new B.Color3(.06, .06, .08);
  const bulbMats = BULBS.map((c, i) => {
    const mat = new B.StandardMaterial(`Spectacles bulb ${i + 1}`, scene);
    mat.disableLighting = true;
    mat.diffuseColor = B.Color3.Black();
    mat.specularColor = B.Color3.Black();
    mat.emissiveColor = B.Color3.FromHexString(c);
    return mat;
  });

  function paint(mesh, colour) {
    const c = B.Color3.FromHexString(colour);
    const n = mesh.getTotalVertices();
    const rgba = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      rgba[i * 4] = c.r; rgba[i * 4 + 1] = c.g; rgba[i * 4 + 2] = c.b; rgba[i * 4 + 3] = 1;
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind, rgba, false);
    // No textures anywhere here: UVs would only stop the merge.
    mesh.removeVerticesData(B.VertexBuffer.UVKind);
  }
  /** A still mesh: matte when `look` is a hex string, glowing when it is a material. */
  function still(mesh, look, solid = false) {
    if (typeof look === 'string') { paint(mesh, look); mesh.material = matte; } else mesh.material = look;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    statics.push(mesh);
    if (solid) {
      const { minimumWorld: lo, maximumWorld: hi } = mesh.getBoundingInfo().boundingBox;
      blockers.push({ x: (lo.x + hi.x) / 2, z: (lo.z + hi.z) / 2, hx: (hi.x - lo.x) / 2,
        hz: (hi.z - lo.z) / 2, base: floor, top: hi.y });
    }
    return mesh;
  }
  function box(name, x, y, z, width, height, depth, look, yaw = 0, solid = false) {
    const mesh = B.MeshBuilder.CreateBox(`Spectacles ${name}`, { width, height, depth }, scene);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.computeWorldMatrix(true);
    return still(mesh, look, solid);
  }
  function disc(name, x, y, z, top, bottom, height, look, sides = 32) {
    const mesh = B.MeshBuilder.CreateCylinder(`Spectacles ${name}`,
      { diameterTop: top, diameterBottom: bottom, height, tessellation: sides }, scene);
    mesh.position.set(x, y, z);
    mesh.computeWorldMatrix(true);
    return still(mesh, look);
  }

  // ---- the name board -------------------------------------------------------
  // SIGN in spectacles_island.py: 4.75 behind the middle, its empty face .17
  // in front of that. A plane's front looks down its local −z, toward the hub.
  const bx = cx, bz = cz + 4.75;
  const texture = new B.DynamicTexture('Spectacles name', { width: 1024, height: 224 }, scene, true);
  const letter = () => {
    const ctx = texture.getContext();
    ctx.fillStyle = BOARD; ctx.fillRect(0, 0, 1024, 224);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    const name = t('platform.spectacles');
    ctx.font = '700 150px system-ui, sans-serif';
    // A long name gets smaller type rather than fillText squashing it narrow.
    ctx.font = `700 ${Math.min(150, 150 * 960 / ctx.measureText(name).width)}px system-ui, sans-serif`;
    ctx.fillText(name, 512, 120, 960);
    texture.update();
  };
  letter();
  document.addEventListener('arcade:lang', letter);
  const ink = new B.StandardMaterial('Spectacles name ink', scene);
  ink.disableLighting = true;
  ink.emissiveTexture = texture;
  ink.emissiveColor = ink.diffuseColor = ink.specularColor = B.Color3.Black();
  const plate = B.MeshBuilder.CreatePlane('Spectacles name face', { width: 4.16, height: .91 }, scene);
  plate.position.set(bx, floor + 2.93, model ? bz - .18 : bz - .05);
  plate.material = ink;
  plate.isPickable = false;
  for (const layer of scene.effectLayers || []) layer.addExcludedMesh?.(plate);
  plate.freezeWorldMatrix();

  // Everything else comes from the model (spectacles-island.glb, room.js
  // ISLAND_MODELS). What follows is the plain island, built only when the
  // model did not arrive: a failed download costs the look, never the deck.
  if (model) return { statics, blockers };

  // ---- the deck -------------------------------------------------------------
  disc('deck', cx, floor - .25, cz, W, W, .5, DECK, 40);
  disc('rim', cx, floor - .06, cz, W + .08, W + .08, .1, RIM, 40);
  // The keel: a rounded cone of night under the deck, for anyone below.
  disc('keel', cx, floor - 1.6, cz, Math.min(W, D) * .95, Math.min(W, D) * .3, 2.2, KEEL, 24);

  // ---- the launch field -----------------------------------------------------
  // Centred on the pad (rockets.js padOn), the rays running out from it.
  const pad = padOn(island);
  disc('launch field', pad.x, floor + .004, pad.z, 5.2, 5.2, .02, FIELD, 40);
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6;
    box('ray', pad.x + Math.cos(a) * 1.75, floor + .016, pad.z + Math.sin(a) * 1.75, 1.6, .006, .07, RAY, -a);
  }

  // ---- the bulbs ------------------------------------------------------------
  // Round the edge, with the side toward the hub left open to walk in.
  const ring = [];
  for (let k = 2; k <= 22; k++) {
    const a = Math.PI + k * Math.PI / 12;
    ring.push([cx + Math.sin(a) * (W / 2 - .35), cz + Math.cos(a) * (W / 2 - .35)]);
  }
  ring.forEach(([x, z], i) => {
    box('post', x, floor + .45, z, .12, .9, .12, POST, 0, true);
    const bulb = B.MeshBuilder.CreateSphere('Spectacles bulb', { diameter: .24, segments: 8 }, scene);
    bulb.position.set(x, floor + 1.0, z);
    still(bulb, bulbMats[i % bulbMats.length]);
  });

  // ---- the plain board -------------------------------------------------------
  // Legs behind the board, or they stand in front of the ends of a long name.
  for (const s of [-1, 1]) box('board leg', bx + 1.55 * s, floor + 1.4, bz + .2, .14, 2.8, .14, POST, 0, true);
  box('board back', bx, floor + 2.93, bz + .05, 4.3, 1.02, .1, BOARD);
  box('board frame', bx, floor + 2.93, bz + .06, 4.4, 1.12, .08, RIM);

  return { statics, blockers };
}

/** Where the launch stand is: the middle. Shared with rockets.js so the launch field and the stand cannot drift apart. */
export function padOn(island) {
  return { x: (island.x[0] + island.x[1]) / 2, z: (island.z[0] + island.z[1]) / 2, y: island.y };
}
