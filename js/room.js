import { createAquariumSwimmers } from './aquarium.js';
import { createGearAnimation } from './gears.js';
import { createIslandSwirls } from './swirls.js';
import { createNeonFoxFloor } from './neonfox.js';
import { createFoxRace } from './foxrace.js';
import { createMiniMazeIsland } from './minimaze.js';
import { createZoodokuIsland } from './zoodoku.js';
import { createGeometryPongIsland } from './geometrypong.js';
import { createHeistIsland } from './heist.js';
import { createStarswingIsland } from './starswing.js';
import { createSugarflipIsland } from './sugarflip.js';
import { createOrdhagenIsland } from './ordhagen.js';
import { createSpectaclesIsland } from './spectacles.js';
import { createBattleMazeDuel } from './battlemaze.js';

/* =============================================================================
 * room.js — the sky: islands in four zones, one big volume, nothing underneath.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS SO MUCH SMALLER THAN IT WAS
 * ---------------------------------------------------------------------------
 * This used to describe a building: nine interlocking volumes, arches, a
 * skylight, a stairwell, a ceiling height per room, a roof to hide when the
 * camera rose past it, and camera fitting to stop the chase view filming from
 * inside a wall. Every one of those existed because flight had been bolted on
 * to a place with walls.
 *
 * Making the sky the level deleted all of it. There is one volume — the air
 * you are allowed to be in — and a list of platforms to stand on. No lids, no
 * openings, no occlusion. That is the whole model.
 *
 * ---------------------------------------------------------------------------
 * COORDINATES
 * ---------------------------------------------------------------------------
 * `assets/3d/source/build_clouds.py` authors in GAME coordinates and converts
 * once on export, so the numbers here and the numbers there are the same
 * numbers. Move a platform in one, move it in the other.
 *
 * The kit's own models (the cabinets, the gopher) are Blender Z-up and the
 * glTF loader mirrors X, which composes to:
 *
 *   babylon.x = -blender.x,  babylon.y = blender.z,  babylon.z = -blender.y
 *   babylon.rotation.y = -blender.rotation.z
 *
 * The welcome cloud is the origin, and a cabinet at yaw 0 faces +Z.
 * ========================================================================== */

const ASSETS = './assets/3d/';

/**
 * The platforms. Each is a rectangle you can stand on with nothing but air
 * around it — the ground query takes the highest one at or below you, and off
 * the edge there is simply nothing, which is what makes the cloud-catch in
 * main.js the only thing between the player and an endless drop.
 *
 * They are deliberately CLOSE: 17 to 22 m from the welcome cloud, three or
 * four seconds of flight. You can see a whole zone from where you arrive, so
 * finding a game is never the puzzle. The fun is the flying, not the hunting.
 *
 * ZONES (since 2026-12-29). Fifteen islands round one cloud was a crowd: two
 * storeys of them, old beside new, and no telling which you could play with
 * somebody. So the sky is four places, each with an island in its middle and
 * its games in an arc round it: the welcome cloud with the games you play
 * together, and three landings you reach over a bridge (GATES below). They
 * share these coordinates and one is showing at a time; js/gates.js makes the
 * change where the bridge is deepest in cloud, so to whoever crosses they are
 * simply far apart. Two zones may use the same place, two islands of one zone
 * may not, and MAX_PER_ZONE is where a zone is full: an island more than that
 * means a new zone or something for the archive.
 */
export const PLATFORMS = [
  // ---- the main island and what lies round it: the games you play together
  { id: 'welcome', zone: 'together', name: 'The welcome cloud', x: [-7.6, 7.6], z: [-7.6, 7.6], y: 0, round: 7.6 },
  { id: 'water', zone: 'together', name: 'The aquarium', x: [-6.5, 6.5], z: [-24, -14], y: -2.5 },
  { id: 'neonfox', zone: 'together', name: 'The neon arena', x: [-25, -13], z: [-24, -12], y: 2 },
  { id: 'lobbots', zone: 'together', name: 'The proving ground', x: [-25, -13], z: [12, 24], y: .5 },
  // A hexagon arena on a black deck (js/geometrypong.js).
  { id: 'geometry_pong', zone: 'together', name: 'The hexagon court', x: [11.5, 25], z: [-24.75, -12.25], y: 4 },
  // A night-blue deck with a ladder of five stars standing over it and a
  // comet swinging up them (js/starswing.js).
  { id: 'starswing', zone: 'together', name: 'The star ladder', x: [14, 26], z: [-6, 6], y: 3 },
  // A stone labyrinth with a knights' arena in its keep's corner (battle_maze_island.py).
  { id: 'battle_maze', zone: 'together', name: 'The labyrinth', x: [14.5, 28.5], z: [10, 24], y: 1 },
  // Where the shows go up (js/spectacles.js): beyond it is open sky to the
  // edge of the world (SKY z 45), to grow into.
  { id: 'spectacles', zone: 'together', name: 'Spectacles', x: [4.5, 14], z: [25, 34], y: 2 },

  // ---- action
  { id: 'race', zone: 'action', name: 'The gyro hangar', x: [-23.5, -14.5], z: [-4, 4], y: 1.5 },
  // A comic-book city block at night, its bank facing east (js/heist.js).
  { id: 'heist', zone: 'action', name: 'The night bank', x: [-25, -11], z: [-25, -11], y: 3 },
  // A candy factory on a chocolate bar on a waffle cone (js/sugarflip.js).
  { id: 'sugarflip', zone: 'action', name: 'The candy factory', x: [-5.5, 5.5], z: [-25.5, -14.5], y: 2.5 },
  { id: 'dam', zone: 'action', name: 'The reservoir', x: [12.5, 23.5], z: [-23.5, -12.5], y: 1 },

  // ---- calm and puzzles
  // A cottage garden in a terracotta flowerpot (js/ordhagen.js).
  { id: 'ordhagen', zone: 'calm', name: 'The word garden', x: [-25.5, -13.5], z: [-6, 6], y: 3.5 },
  { id: 'minimaze', zone: 'calm', name: 'The marble garden', x: [-25, -13], z: [13, 23], y: 2.5 },
  { id: 'calm', zone: 'calm', name: 'The quiet cloud', x: [-4.5, 4.5], z: [13.5, 22.5], y: 6 },
  // Exactly nine 1.2 m cells square: the deck is the board (js/zoodoku.js).
  { id: 'zoodoku', zone: 'calm', name: 'The puzzle meadow', x: [14.6, 25.4], z: [12.6, 23.4], y: 4 },

  // ---- the archive
  { id: 'mine', zone: 'archive', name: 'The outcrop', x: [12, 28], z: [-6, 6], y: -5.5 },
  { id: 'adventure', zone: 'archive', name: 'The mining company', x: [14, 26], z: [12, 24], y: -5.5 },
  { id: 'mine_bridge', zone: 'archive', name: 'The miners’ bridge', x: [20.8, 23.2], z: [6, 12], y: -5.5 },
];

/**
 * How far you may go. One box, generous enough that flying feels open and
 * bounded so you cannot leave the world — and shallow enough at the bottom
 * that "down" is somewhere you come back from rather than somewhere you fall
 * out of.
 */
export const SKY = { x: [-36, 36], z: [-34, 45], y: [-20, 28] };

/**
 * The three ways off the welcome cloud. `yaw` is the way you walk on the way
 * out: at `main`, over the welcome cloud's edge, and at `home`, where the same
 * bridge comes in over the landing's edge, facing the middle of that zone's
 * arc of islands. SEAM is how far along the bridge the two places meet, in the
 * thick of the cloud. In step with assets/3d/source/gateways.py.
 */
const turn = (degrees) => degrees * Math.PI / 180;
export const SEAM = 7;
export const BRIDGE = { from: 0, to: SEAM + 1.3, half: 0.85 };
export const LANDING = 5.6; // radius
const homeGate = (degrees) => ({ x: -Math.sin(turn(degrees)) * (LANDING - 0.5), z: -Math.cos(turn(degrees)) * (LANDING - 0.5), yaw: turn(degrees) });
export const GATES = {
  action: { main: { x: 3.96, z: -5.65, yaw: turn(145) }, home: homeGate(202) },
  calm: { main: { x: -3.96, z: -5.65, yaw: turn(215) }, home: homeGate(-21) },
  // To the side: there when you look for it, not front and centre.
  archive: { main: { x: -6.9, z: 0, yaw: turn(270) }, home: homeGate(67) },
};

/** Where a point lies seen from a gate: metres `out` along the way you walk through it, and `side`ways. */
export function fromGate(gate, x, z) {
  const s = Math.sin(gate.yaw), c = Math.cos(gate.yaw), dx = x - gate.x, dz = z - gate.z;
  return { out: dx * s + dz * c, side: dx * c - dz * s };
}

// The landings, and the bridges at both ends. A landing is `round`; a bridge is
// a strip from a gate, `way` 1 the way you walk through it or -1 back.
for (const [zone, { main, home }] of Object.entries(GATES)) {
  const around = (r) => [-r, r];
  PLATFORMS.push({ id: `landing_${zone}`, zone, x: around(LANDING), z: around(LANDING), y: 0, round: LANDING });
  for (const [gate, way, where] of [[main, 1, 'together'], [home, -1, zone]]) {
    const end = (axis, trig) => [BRIDGE.from, BRIDGE.to].map((d) => gate[axis] + trig(gate.yaw) * way * d);
    const span = (ends) => [Math.min(...ends) - BRIDGE.half, Math.max(...ends) + BRIDGE.half];
    PLATFORMS.push({ id: `bridge_${zone}_${way > 0 ? 'out' : 'home'}`, label: 'bridge', zone: where, x: span(end('x', Math.sin)), z: span(end('z', Math.cos)), y: 0, bridge: { gate, way } });
  }
}

export const ZONES = ['together', 'action', 'calm', 'archive'];
export const MAX_PER_ZONE = 6;

/**
 * Each zone's own weather, so you know which sky you are in before reading a
 * word. MIST is what all four look like from inside the cloud between them.
 */
export const MIST = [0.90, 0.93, 0.97];
export const ZONE_LOOK = {
  together: { tint: '#38cdf2', air: [0.46, 0.62, 0.86], hemi: [0.88, 0.93, 1.0] },
  action: { tint: '#ff7a3c', air: [0.91, 0.67, 0.53], hemi: [1.0, 0.89, 0.82] },
  calm: { tint: '#7fdc8a', air: [0.53, 0.78, 0.75], hemi: [0.88, 1.0, 0.95] },
  archive: { tint: '#d9b56c', air: [0.42, 0.41, 0.58], hemi: [0.84, 0.84, 1.0] },
};

let zone = ZONES[0];
/** The zone that is showing. */
export const currentZone = () => zone;
/** Show another. main.js showZone() does the rest: camera, blockers, weather. */
export function setZone(id) { if (ZONES.includes(id)) zone = id; }
const showing = (p) => p.zone === zone;
/** A platform's zone by its id. */
export const zoneOf = (id) => PLATFORMS.find((p) => p.id === id)?.zone;

/*
 * HIDING A ZONE is Babylon's layerMask: a mesh is drawn only by a camera whose
 * mask shares a bit with it. One number on the camera switches the whole sky,
 * the culling, shadow and glow passes all obey it, and it does not touch
 * setEnabled, which some islands use for effects of their own. The low four
 * bits are the zones; what is in all of them, the loose clouds and whoever walks
 * about, keeps Babylon's default, which has them all.
 */
export const COMMON = 0x0fffffff;
export const maskOf = (id) => (id ? 1 << ZONES.indexOf(id) : COMMON);
export const cameraMask = (id) => 0x0ffffff0 | maskOf(id);

/** Everything under `node` belongs to `id`'s zone. */
export function assignZone(node, id) {
  const mask = maskOf(id);
  if ('layerMask' in node) node.layerMask = mask;
  for (const mesh of node.getChildMeshes(false)) mesh.layerMask = mask;
}

const outside = (v, [lo, hi]) => Math.max(lo - v, 0, v - hi);
/** The zone of whatever stands at a point: its nearest platform's. */
export function zoneAt(x, y, z, among = PLATFORMS) {
  let best = null;
  let least = Infinity;
  for (const p of among) {
    const d = Math.hypot(outside(x, p.x), y === null ? 0 : p.y - y, outside(z, p.z));
    if (d < least) { least = d; best = p; }
  }
  return best.zone;
}

/** Where the gopher arrives, and where the world puts it back if it must. */
export const SPAWN = { x: 0, y: 0, z: 1.4, yaw: Math.PI };

/**
 * Where the main island's furniture stands: everything at the edge, in two
 * groups, and the middle kept open (the owner, 2026-12-29: "its very
 * crowded"). To your left as you arrive, what you do to your gopher; behind
 * you, what there is to read and write. Each faces inward, `yaw` being the
 * way it looks.
 */
export const FURNISH = {
  dresser: { x: 6.1, z: 1.5, yaw: -Math.PI / 2 },
  pets: { x: 6.1, z: -1.3, yaw: -Math.PI / 2 },
  parents: { x: -2.95, z: 6.1, yaw: turn(154) },
  mailbox: { x: 2.95, z: 6.1, yaw: turn(-154) },
};
/** The place `d` metres in front of a piece of it. */
export const inFront = ({ x, z, yaw }, d) => ({ x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d });

/** Masts carrying each platform's name board; matches build_clouds.py. */
export const BEACONS = {
  minimaze: { x: -19, y: 2.5, z: 22.3, top: 5.2 },
  zoodoku: { x: 25, y: 4, z: 20.4, top: 5.2 },
  geometry_pong: { x: 24.7, y: 4, z: -24.3, top: 5.2 },
  heist: { x: -24.7, y: 3, z: -11.3, top: 5.2 },
  starswing: { x: 25.7, y: 3, z: -5.7, top: 5.2 },
  sugarflip: { x: 4.9, y: 2.5, z: -24.9, top: 5.2 },
  ordhagen: { x: -13.95, y: 3.5, z: -5.55, top: 5.2 },
  // On the keep, over its battlements.
  battle_maze: { x: 26.95, y: 1, z: 22.45, top: 6.1 },
  lobbots: { x: -24.5, y: .5, z: 18, top: 5.2 },
  neonfox: { x: -24.5, y: 2, z: -18, top: 5.4 },
  dam: { x: 23, y: 1, z: -18, top: 5.0 },
  water: { x: 0, y: -2.5, z: -23.5, top: 5.4 },
  race: { x: -23, y: 1.5, z: 0, top: 5.0 },
  adventure: { x: 25.5, y: -5.5, z: 18, top: 5.2 },
  mine: { x: 27.5, y: -5.5, z: 0, top: 5.2 },
  calm: { x: 0, y: 6, z: 22.0, top: 4.6 },
};

/**
 * A game's platform, by slug. Anything not named here takes the first free
 * standing anywhere, so a new entry in games.json still gets a machine. The
 * welcome cloud has one, and it is not for placing: the newest game gets a
 * second machine there (NEWEST), so that what is new is the first thing you
 * walk up to and is never moved to find out what is old.
 */
export const PLACEMENT = {
  minimaze: 'minimaze',
  zoodoku: 'zoodoku',
  geometry_pong: 'geometry_pong',
  heist: 'heist',
  starswing: 'starswing',
  sugarflip: 'sugarflip',
  ordhagen: 'ordhagen',
  battle_maze: 'battle_maze',
  lobbots: 'lobbots',
  neonfox: 'neonfox',
  maxgear: 'race',
  fishtank: 'water',
  dam_break: 'dam',
  supermine: 'mine',
  supermine_adventure: 'adventure',
  swirls: 'calm',
};

/**
 * Screens face local +Z. Most cabinets face the welcome cloud; where scenery
 * defines a walking lane, face back along that lane instead.
 */
const facingHub = (x, z) => Math.atan2(-x, -z);
const stand = (x, z) => ({ x, z, yaw: facingHub(x, z) });

/** Between the gates, facing the way you arrive. */
export const NEWEST = { x: 0, z: -6.3, yaw: 0 };

export const SLOTS = {
  // Land by the brazier, walk past the duel, and play with your back to it, the
  // curtain wall behind the machine.
  battle_maze: [{ x: 16.3, z: 21.7, yaw: Math.PI }],
  minimaze: [{ x: -16, z: 20.5, yaw: Math.PI }],
  // Land on the open northwest corner, cross the board past the givens with
  // the animals on your left, and play facing back the way you came.
  zoodoku: [{ x: 22.6, z: 20.4, yaw: -Math.PI / 2 }],
  // Land on the hub side, cross the court between the paddles, and play on
  // the far apron facing back over it.
  geometry_pong: [{ x: 24.3, z: -16.2, yaw: -Math.PI / 2 }],
  // Land on the hub side, cross the street at the zebra crossing, and play in
  // front of the bank, facing back the way you came, the vault door on your
  // right as you walk up.
  heist: [{ x: -16.15, z: -20, yaw: Math.PI / 2 }],
  // Land on the hub side, walk in under the ladder of stars, and play on the
  // far apron facing back at it, the comet swinging over your head.
  starswing: [{ x: 24.3, z: 1.6, yaw: -Math.PI / 2 }],
  // The table stands in front of the factory facing the hub, between the
  // lollipop and the conveyor: land on the hub side and it is right there,
  // the backglass lit toward you and the factory behind it.
  sugarflip: [{ x: -0.6, z: -19.4, yaw: 0 }],
  // Land on the hub corner, follow the stepping stones past the planter,
  // and play at the back of the lawn, the hollyhocks and the hedge behind
  // the machine. West of it is clear for the take-home machine.
  ordhagen: [{ x: -16.1, z: -3, yaw: 0 }],
  lobbots: [{ x: -22, z: 18, yaw: Math.PI / 2 }],
  neonfox: [{ x: -22, z: -18, yaw: Math.PI / 2 }],
  // Enter from the southwest, pass the reservoir on the right, then play.
  dam: [{ x: 15, z: -20.3, yaw: 0 }],
  water: [stand(4.0, -21.0), stand(4.0, -17.0)],
  race: [stand(-21.2, -2.4)],
  mine: [stand(24.0, 0.0)],
  // Arrive via the bridge, pass the assay office and minerals, then play.
  adventure: [{ x: 22, z: 20.5, yaw: Math.PI }],
  // Walk through the pergola and across the floor inlay to reach Swirls.
  calm: [stand(0.0, 20.0)],
};

/**
 * What the weather has in common in every zone; ZONE_LOOK has what differs.
 * The building needed a lighting preset per room; up here every platform of a
 * zone is under the same sky, and what tells them apart is
 * their own materials and their own neon rather than the light.
 */
export const SKY_LOOK = {
  hemi: 1.0,
  groundColour: [0.58, 0.66, 0.82],
  sun: 1.15,
  glow: 0.42,
  fog: 0.0075,
};

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

function inRect(p, x, z) {
  if (x < p.x[0] || x > p.x[1] || z < p.z[0] || z > p.z[1]) return false;
  if (p.round) return Math.hypot(x, z) <= p.round;
  if (!p.bridge) return true;
  const { out, side } = fromGate(p.bridge.gate, x, z);
  return out * p.bridge.way >= BRIDGE.from && out * p.bridge.way <= BRIDGE.to && Math.abs(side) <= BRIDGE.half;
}

export const insideSky = (x, y, z) =>
  x >= SKY.x[0] && x <= SKY.x[1] && z >= SKY.z[0] && z <= SKY.z[1] && y >= SKY.y[0] && y <= SKY.y[1];

/** The platform under a point, or null. Highest at or below, small tolerance. */
export function platformAt(x, z, y) {
  let best = null;
  for (const p of PLATFORMS) {
    if (!showing(p) || !inRect(p, x, z)) continue;
    if (p.y <= y + 0.25 && (!best || p.y > best.y)) best = p;
  }
  return best;
}

/** The height of that platform, or -Infinity when there is only air. */
export function groundAt(x, z, y) {
  const p = platformAt(x, z, y);
  return p ? p.y : -Infinity;
}

/** Whichever platform the gopher is over, for the HUD. */
export function platformNear(x, z, y) {
  let nearest = null;
  for (const p of PLATFORMS) {
    if (!showing(p) || !inRect(p, x, z)) continue;
    if (!nearest || Math.abs(p.y - y) < Math.abs(nearest.y - y)) nearest = p;
  }
  return nearest;
}

/**
 * A local box, placed and turned by a slot, as an axis-aligned blocker.
 * Babylon's Y rotation maps local (x, z) to (x·cos + z·sin, -x·sin + z·cos);
 * the half-extents grow to the turned box's bounding box, which is exact for
 * the right angles we use and safely generous for anything else.
 */
export function blockerFor(slot, local) {
  const c = Math.cos(slot.yaw);
  const s = Math.sin(slot.yaw);
  return {
    x: slot.x + local.x * c + local.z * s,
    z: slot.z - local.x * s + local.z * c,
    hx: Math.abs(local.hx * c) + Math.abs(local.hz * s),
    hz: Math.abs(local.hx * s) + Math.abs(local.hz * c),
    top: local.top,
    base: slot.base ?? 0,
  };
}

/**
 * Per-kind footprints in cabinet-local metres, generous by a few centimetres
 * so the gopher never visually clips a bevel. Only the upright is used: the
 * kit's racer carries a seat and its dance kind a floor pad, and both stick a
 * metre and a half into a platform that is only nine metres across.
 */
const FOOTPRINT = {
  double: [{ x: 0, z: .11, hx: 1.2, hz: .62, top: 2.32 }],
  classic: [{ x: 0, z: 0.11, hx: 0.6, hz: 0.62, top: 2.32 }],
  // Sugarflip's pinball table (js/pinball.js): longer than an upright is
  // wide, its backbox overhanging the back.
  table: [{ x: 0, z: -.06, hx: .46, hz: .8, top: 1.76 }],
};

export const footprintOf = (kind) => FOOTPRINT[kind] || FOOTPRINT.classic;

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

/**
 * Meshes whose emissive has to come down hard. The kit authors its neon for
 * Cycles, where a bright emission plus area lights reads as a glass tube;
 * under a glow layer, any emissive surface broader than a strip blooms into a
 * flat white slab. Thin pieces — edge lights, rails, ore veins — are exactly
 * what the glow layer is good at and are left alone.
 */
const BROAD_EMISSIVE = ['Tank water', 'Stool seat', 'Cart ore', 'Pavilion rim', 'Pergola rim'];
const BROAD_FACTOR = 0.25;

/**
 * Merge static meshes that share a material, cell by cell.
 *
 * WHY. The sky was 3,400 meshes and 2,500 draw calls a frame, most of them
 * cubes of a hundred-odd triangles — and the glow layer draws every one a
 * second time. On an old tablet that is the whole frame spent in the CPU
 * telling the GPU about cubes; fewer pixels (quality.js) cannot touch it.
 * Measured 2026-10-02 in headless Chrome. One draw call per material per
 * CELL-metre square instead keeps the count in the low hundreds while still
 * letting the camera cull whole islands it is not looking at, which merging
 * the entire sky per material would throw away.
 *
 * WHAT STAYS OUT. Anything a later line finds by name or by reference, or
 * that moves: pass those in `keep`. Anything with children (disposing it would
 * take them along), instances or instanced, skinned or morphing, disabled or
 * invisible. A group whose meshes do not share the same vertex attributes is
 * split by attributes, because MergeMeshes will not join a mesh with UVs to
 * one without. If a merge fails anyway the originals are left exactly as they
 * were — a slower sky, never a missing one.
 *
 * NORMALS. MergeMeshes bakes each mesh's world matrix into its vertices, and
 * it turns the normals with that same matrix. That is only right while the
 * scale is uniform; a box squashed to a plank, or a cylinder stretched to a
 * rail, has its sloped normals tilted toward the long axis and relights a
 * shade off (lane C found it, 2026-10-11). The correct matrix for a normal is
 * the inverse transpose, so a mesh whose scale is not uniform has its normals
 * pre-turned by W⁻ᵀ·W⁻¹ first, and MergeMeshes' W then lands them exactly on
 * W⁻ᵀ. Uniformly scaled meshes — nearly all of them — are not touched.
 *
 * Returns the merged meshes, for the caller to set shadows and freeze.
 */
export function mergeStatic(meshes, { keep = () => false, cell = 12, label = 'Merged' } = {}) {
  const groups = new Map();
  for (const m of meshes) {
    if (m.getClassName() !== 'Mesh' || m.isDisposed() || keep(m)) continue;
    if (!m.isEnabled() || !m.isVisible || m.visibility !== 1 || !m.material) continue;
    if (!m.getTotalVertices() || m.skeleton || m.morphTargetManager) continue;
    if (m.getChildren().length || m.instances?.length || m.billboardMode) continue;
    // A mesh a glow layer was told to skip (a sign face, a marquee) would
    // lose that exclusion inside a merged mesh and bloom white.
    if (m.getScene().effectLayers?.some((l) => l._excludedMeshes?.includes(m.uniqueId))) continue;
    m.computeWorldMatrix(true);
    const c = m.getBoundingInfo().boundingBox.centerWorld;
    const kinds = m.getVerticesDataKinds().slice().sort().join(',');
    const key = `${m.material.uniqueId}|${kinds}|${m.receiveShadows}|${m.renderingGroupId}|${m.layerMask}|` +
      `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)},${Math.floor(c.y / cell)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const merged = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const { material, receiveShadows, layerMask } = group[0];
    try {
      for (const m of group) preturnNormals(m);
      const one = BABYLON.Mesh.MergeMeshes(group, true, true);
      if (!one) continue;
      one.name = `${label}: ${material.name}`;
      one.material = material;
      one.isPickable = false;
      one.receiveShadows = receiveShadows;
      one.layerMask = layerMask;
      merged.push(one);
    } catch (error) {
      console.warn(`[arcade] could not merge ${group.length} × ${material.name}; left as they were`, error);
    }
  }
  return merged;
}

/** See NORMALS above. Allocates, but only once per mesh at load. */
function preturnNormals(mesh) {
  const normals = mesh.getVerticesData(BABYLON.VertexBuffer.NormalKind);
  if (!normals) return;
  // The linear part only: left in, the translation would leak into the 3×3
  // through the transpose and turn every normal of a mesh that is merely
  // moved, not scaled.
  const inv = mesh.getWorldMatrix().clone().setTranslationFromFloats(0, 0, 0).invert();
  const turn = inv.transpose().multiply(inv);
  // Uniform scale (with any rotation) gives a multiple of the identity:
  // nothing to correct, and the common case.
  const r = turn.m;
  const s = r[0];
  const near = (a, b) => Math.abs(a - b) <= 1e-4 * Math.abs(s);
  if (near(r[5], s) && near(r[10], s) && near(r[1], 0) && near(r[2], 0) && near(r[4], 0) &&
      near(r[6], 0) && near(r[8], 0) && near(r[9], 0)) return;
  const v = new BABYLON.Vector3();
  const out = new Float32Array(normals.length);
  for (let i = 0; i < normals.length; i += 3) {
    BABYLON.Vector3.TransformNormalFromFloatsToRef(normals[i], normals[i + 1], normals[i + 2], turn, v);
    out[i] = v.x; out[i + 1] = v.y; out[i + 2] = v.z;
  }
  // Shared geometry would carry the change to every other mesh using it.
  if ((mesh.geometry?.meshes.length ?? 1) > 1) mesh.makeGeometryUnique();
  mesh.setVerticesData(BABYLON.VertexBuffer.NormalKind, out, false);
}

/**
 * The same, for a part that MOVES: everything under `node` folded into one
 * mesh per material and put back under `node`, so the gear still turns and
 * the flap still swings — as one draw call instead of a dozen teeth.
 */
export function mergeUnder(node, label) {
  node.computeWorldMatrix(true);
  const merged = mergeStatic(node.getChildMeshes(false), { cell: 1e6, label });
  for (const m of merged) m.setParent(node);
  return merged;
}

/** True if the node or any ancestor's name matches `pattern`. */
function hasAncestorNamed(node, pattern) {
  for (let n = node; n; n = n.parent) if (pattern.test(n.name)) return true;
  return false;
}

/** Load one GLB as a container we can stamp out repeatedly. */
export async function container(file, scene) {
  return BABYLON.SceneLoader.LoadAssetContainerAsync(ASSETS, file, scene);
}

/**
 * Things on the platforms the gopher bumps into, kept by hand in step with
 * build_clouds.py. `base` is the platform they stand on, so a stool in the
 * aquarium is not in your way on the cloud ten metres above it.
 */
const FURNITURE = [
  // The proving ground, in step with lobbots_island.py. Everything stands
  // along the rear and the two west corners, so the east and north
  // approaches, the landing pad and the cabinet lane stay open. The walkers
  // face north with their guns on the east side, hence the +.1 in x.
  ...[-18.5, -15.5].map((x) =>
    ({ x: x + .1, z: 21.6, hx: .9, hz: 1.5, top: 3.6, base: .5 })),
  { x: -24.5, z: 18, hx: .16, hz: .16, top: 5.7, base: .5 },        // name-board mast
  { x: -19, z: 23.5, hx: 6, hz: .48, top: 2.75, base: .5 },          // the berm
  { x: -23.6, z: 21.75, hx: .75, hz: 1.32, top: 1.85, base: .5 },    // nuke on its cradle
  { x: -24.25, z: 13.4, hx: .4, hz: 1.05, top: 1.7, base: .5 },      // shell rack
  { x: -13.85, z: 21.38, hx: .45, hz: .75, top: 1.85, base: .5 },    // ammo crates
  { x: -20.9, z: 21.9, hx: .85, hz: 1.5, top: 1.4, base: .5 },       // the cooked-off wreck
  { x: -13.55, z: 12.55, hx: .1, hz: .1, top: 3.3, base: .5 },       // wind sock
  // Gyro-wedge landing display and its rear diagnostics console.
  { x: -18, z: 1.05, hx: 1.6, hz: 1.6, top: 3.05, base: 1.5 },
  { x: -20.15, z: 2.48, hx: .42, hz: .31, top: 2.85, base: 1.5 },
  // Mining-company office, mineral beds and cargo; central route stays clear.
  { x: 17, z: 18.5, hx: 2.25, hz: 2.3, top: -1, base: -5.5 },
  ...[[24, 15.4], [24, 18.3], [16, 14]].map(([x, z]) =>
    ({ x, z, hx: .85, hz: .85, top: -3.8, base: -5.5, island: 'adventure' })),
  { x: 16.5, z: 21.4, hx: 1, hz: .5, top: -4.7, base: -5.5 },
  // Continuous bridge rails protect the sides, with both ends open.
  ...[20.85, 23.15].map((x) =>
    ({ x, z: 9, hx: .105, hz: 3.1, top: -4.25, base: -5.5 })),
  // Miniature dam and reservoir, east of the western walking lane.
  { x: 20, z: -19.7, hx: 3.3, hz: 3.2, top: 3.45, base: 1, island: 'dam' },
  // Steamworks plant stays at the west/south perimeter, clear of cabinet fronts.
  { x: -22, z: 2, hx: 0.8, hz: 0.75, top: 4.91, base: 1.5 },
  { x: -21.75, z: .72, hx: .55, hz: .4, top: 3, base: 1.5 },
  { x: -18.35, z: 3.48, hx: 2.15, hz: .3, top: 3.6, base: 1.5 },
  // the aquarium: the tank, and the stools you watch from
  { x: -3.6, z: -19, hx: 1.1, hz: 3.8, top: 1.3, base: -2.5 },
  ...[-21.7, -19.9, -18.1, -16.3].map((z) => ({ x: 1.4, z, hx: 0.3, hz: 0.3, top: -1.8, base: -2.5 })),
  // Rig parked along the north edge; central entrance-to-cabinet lane stays open.
  { x: 18, z: -3.7, hx: 2.6, hz: 1.95, top: -2.7, base: -5.5, island: 'supermine' },
  { x: 14.85, z: -3.7, hx: .75, hz: 1.95, top: -4.25, base: -5.5, island: 'supermine' },
  { x: 13.85, z: -3.6, hx: .5, hz: 1.95, top: -4.3, base: -5.5, island: 'supermine' },
  ...[[22, -4.5], [25.7, 3.6], [18, 4.65]].map(([x, z]) =>
    ({ x, z, hx: 1.15, hz: 1, top: -3.7, base: -5.5, island: 'supermine' })),
  { x: 14.2, z: 4.2, hx: .65, hz: .68, top: -4.4, base: -5.5, island: 'supermine' },
  ...[[13.2, -.9], [20, -4.7]].map(([x, z]) =>
    ({ x, z, hx: .25, hz: .25, top: -2.8, base: -5.5, island: 'supermine' })),
  // the quiet cloud: pergola posts and two benches
  ...[-3, 3].flatMap((x) => [15, 21].map((z) => ({ x, z, hx: 0.13, hz: 0.13, top: 9.1, base: 6 }))),
  ...[[-2.2, 20.2], [2.2, 20.2]].map(([x, z]) => ({ x, z, hx: 0.85, hz: 0.32, top: 6.4, base: 6 })),
];

/**
 * Islands that ship as models of their own rather than inside cloud-world.
 *
 * WHY SEPARATE FILES. cloud-world.glb is 19 MB; rebuilding it to change one
 * island makes every visitor download all of it again, and risks moving
 * islands nobody asked to touch. An island here is its own small GLB with its
 * own ?v= (the worker's runtime cache keys on it, and sw.js preloads every
 * file listed here — tools/check-registry.mjs holds the two in step).
 *
 * `replaces` names the cloud-world meshes the new model stands in for, by
 * prefix; they are switched off before mergeStatic, which skips anything
 * disabled. `blockers` are the new model's solid props, and FURNITURE entries
 * tagged with the same `island` are the old props' — swapped together, and
 * ONLY when the new file actually arrived. A failed download keeps the old
 * island and the old blockers: it costs a nicer look, never a platform.
 * The old geometry is still inside cloud-world.glb until the next time that
 * file is rebuilt anyway; polish_environment.py says which scripts to drop.
 */
export const ISLAND_MODELS = [
  { id: 'lobbots', zone: 'together', file: 'lobbots-island.glb?v=4', replaces: [], blockers: [] },
  {
    // A slice cut from a Dam Break level: banded terrain, the reservoir in the
    // game's depth bands, a player-built crib dam about to fail, the house it
    // is protecting. dam_island_v2.py. Prefixes checked against every node in
    // cloud-world — a bare 'Dam ' would also take the floor and the mast.
    id: 'dam',
    zone: 'action',
    file: 'dam-island.glb?v=2',
    replaces: ['Dam wall segment', 'Dam crown ', 'Dam handrail post', 'Dam stepped buttress',
      'Dam diorama foundation', 'Dam control hut', 'Control hut ', 'Reservoir ', 'Spillway gate',
      'Gate ', 'Downstream ', 'Stilling block', 'Channel side'],
    blockers: [
      { x: 19.775, z: -19.875, hx: 2.5, hz: 3.375, top: 3.45, base: 1 },  // ridge, reservoir, dam
      { x: 19.775, z: -15.325, hx: 2.5, hz: 1.175, top: 1.6, base: 1 },   // floodplain, stockpile
      { x: 17.6, z: -16.72, hx: .06, hz: .24, top: 2.23, base: 1 },       // signpost
      { x: 17.95, z: -15.88, hx: .31, hz: .31, top: 2.77, base: 1 },      // pine
      { x: 21.45, z: -15.31, hx: .33, hz: .33, top: 2.27, base: 1 },      // round tree
      { x: 19.55, z: -15.22, hx: .68, hz: .63, top: 2.35, base: 1 },      // house
      { x: 21.4, z: -14.62, hx: .28, hz: .28, top: 2.57, base: 1 },       // pine
      { x: 18.55, z: -14.5, hx: .31, hz: .31, top: 2.19, base: 1 },       // round tree
      { x: 17.6, z: -14.92, hx: .25, hz: .25, top: 2.42, base: 1 },       // pine
    ],
  },
  {
    // The mining company's claim: six of the game's own minerals on plinths,
    // a strata face studded with deposits, and the game's auger rig parked
    // east of the lane. adventure_island_v2.py. The assay office, its crates
    // and the miners' bridge stay in cloud-world and keep their blockers.
    id: 'adventure',
    zone: 'archive',
    file: 'adventure-island.glb?v=2',
    replaces: ['Adventure specimen', 'Adventure mineral', 'Adventure AMETHYST', 'Adventure COPPER ORE',
      'Adventure QUARTZ'],
    blockers: [
      { x: 14.5, z: 14.25, hx: .5, hz: 1.95, top: -3.95, base: -5.5 },   // strata face
      { x: 17.47, z: 14.0, hx: 2.52, hz: .3, top: -4.0, base: -5.5 },    // specimen row
      { x: 24.75, z: 14.53, hx: 1.02, hz: 2.13, top: -4.2, base: -5.5 }, // the rig
    ],
  },
  {
    // The outcrop: the game's own rig with ten of its upgrades fitted, an ore
    // bank of the game's minerals in their baked sprite outlines, and a skip
    // per ore. supermine_island_v2.py. 'Supermine ' (with the space) is every
    // old prop and nothing else; floor, mast and bridge are all 'Mine …'.
    id: 'supermine',
    zone: 'archive',
    file: 'supermine-island.glb?v=2',
    replaces: ['Supermine '],
    blockers: [
      { x: 17.03, z: -3.30, hx: 3.17, hz: 1.65, top: -3.45, base: -5.5 },  // rig hull, hopper, conveyor, drills
      { x: 18.10, z: -3.30, hx: 1.25, hz: 2.72, top: -4.55, base: -5.5 },  // blade drum, side grinders
      { x: 16.02, z: -3.30, hx: 0.58, hz: 2.65, top: -4.05, base: -5.5 },  // magnet arms
      { x: 23.45, z: -3.85, hx: 3.15, hz: 2.10, top: -4.48, base: -5.5 },  // the ore bank
      { x: 16.65, z: 4.75, hx: 3.77, hz: 0.44, top: -4.60, base: -5.5 },   // six ore skips
    ],
  },
  {
    // The neon arena's rim, corner pylons and scoreboard (neonfox_island_v2.py),
    // and a low-poly "NF Rider", the fallback template foxrace.js clones when
    // the game-derived rider below has not arrived. The old island was floor.
    id: 'neonfox',
    zone: 'together',
    file: 'neonfox-island.glb?v=2',
    replaces: [],
    dynamic: /^NF (Game )?Rider/,
    blockers: [
      // Rim walls, leaving a 3 m gap on the north and east edges.
      { x: -22.725, z: -12.15, hx: 2.225, hz: .1, top: 2.225, base: 2 },
      { x: -15.275, z: -12.15, hx: 2.225, hz: .1, top: 2.225, base: 2 },
      { x: -19.0, z: -23.85, hx: 5.95, hz: .1, top: 2.225, base: 2 },
      { x: -24.85, z: -18.0, hx: .1, hz: 5.75, top: 2.225, base: 2 },
      { x: -13.15, z: -21.625, hx: .1, hz: 2.125, top: 2.225, base: 2 },
      { x: -13.15, z: -14.375, hx: .1, hz: 2.125, top: 2.225, base: 2 },
      // Gate posts at the gaps' ends.
      ...[[-20.62, -12.15], [-17.38, -12.15], [-13.15, -19.62], [-13.15, -16.38]].map(([x, z]) =>
        ({ x, z, hx: .12, hz: .12, top: 2.35, base: 2 })),
      // Corner pylons and the scoreboard.
      ...[[-24.6, -23.6], [-13.4, -23.6], [-24.6, -12.4], [-13.4, -12.4]].map(([x, z]) =>
        ({ x, z, hx: .15, hz: .15, top: 4.895, base: 2 })),
      { x: -24.0, z: -13.2, hx: .368, hz: .46, top: 4.885, base: 2 },
    ],
  },
  {
    // The fireworks ground: a plank deck dressed like a travelling show, a
    // striped pyro canopy, mortar racks, shell crates, a plunger console,
    // twin searchlights, festoons and a blank marquee whose name spectacles.js
    // letters. spectacles_island.py. Nothing in cloud-world to replace; without
    // the file spectacles.js builds its plain island instead.
    id: 'spectacles',
    zone: 'together',
    file: 'spectacles-island.glb?v=1',
    replaces: [],
    blockers: [
      ...[[4.9, 25.5], [4.9, 29.5], [13.6, 25.5], [13.6, 29.5]].map(([x, z]) =>
        ({ x, z, hx: .16, hz: .16, top: 4.36, base: 2 })),                  // festoon posts
      ...[4.9, 13.6].map((x) => ({ x, z: 33.5, hx: .16, hz: .16, top: 5.87, base: 2 })), // flagpoles
      { x: 9.25, z: 33.04, hx: 2.11, hz: .35, top: 5.70, base: 2 },        // marquee
      { x: 5.65, z: 27.45, hx: .56, hz: .59, top: 2.88, base: 2 },         // mortar rack
      { x: 12.85, z: 31.45, hx: .56, hz: .59, top: 2.88, base: 2 },        // mortar rack
      { x: 13.1, z: 26.735, hx: .40, hz: .75, top: 3.24, base: 2 },        // shell crates
      { x: 5.55, z: 32.56, hx: .97, hz: 1.22, top: 4.58, base: 2 },        // pyro canopy
      ...[12.45, 13.35].map((x) => ({ x, z: 33.14, hx: .35, hz: .45, top: 3.51, base: 2 })), // searchlights
      { x: 13.05, z: 29.35, hx: .52, hz: .37, top: 3.65, base: 2 },        // plunger console
      { x: 5.55, z: 29.83, hx: .42, hz: .42, top: 2.84, base: 2 },         // cable reel
      { x: 7.13, z: 32.3, hx: .46, hz: .49, top: 2.80, base: 2 },          // sandbags and bucket
    ],
  },
  {
    // The game's own fox, posed mid-stride and lightened 413k -> 12k
    // triangles (neonfox_rider_from_game.py): the template for the four foxes
    // racing on the glass roof (foxrace.js). Nothing in the world to block.
    id: 'neonfox-rider',
    zone: 'together',
    file: 'neonfox-rider.glb?v=1',
    replaces: [],
    dynamic: /^NF (Game )?Rider/,
    blockers: [],
  },
  {
    // The labyrinth: a keep and two gatehouses with the game's braziers and
    // banners, the arena's inlaid sun, a hedge-high maze to walk, a mage, a
    // captain and a rack of the game's own weapons. battle_maze_island.py,
    // which prints these boxes.
    id: 'battle_maze',
    zone: 'together',
    file: 'battle-maze-island.glb?v=1',
    replaces: [],
    blockers: [
      { x: 18.19, z: 23.35, hx: 3.24, hz: 0.3, top: 3.35, base: 1 }, { x: 25.06, z: 23.35, hx: 0.89, hz: 0.3, top: 3.35, base: 1 },
      { x: 27.85, z: 16.24, hx: 0.3, hz: 0.69, top: 3.35, base: 1 }, { x: 27.85, z: 20.56, hx: 0.3, hz: 0.89, top: 3.35, base: 1 },
      { x: 21.64, z: 23.35, hx: 0.36, hz: 0.55, top: 4.5, base: 1 }, { x: 23.96, z: 23.35, hx: 0.36, hz: 0.55, top: 4.5, base: 1 },
      { x: 22.8, z: 23.35, hx: 0.9, hz: 0.12, top: 1.8, base: 1 }, { x: 27.85, z: 17.14, hx: 0.55, hz: 0.36, top: 4.5, base: 1 },
      { x: 27.85, z: 19.46, hx: 0.55, hz: 0.36, top: 4.5, base: 1 }, { x: 27.85, z: 18.3, hx: 0.12, hz: 0.9, top: 1.8, base: 1 },
      { x: 26.95, z: 22.45, hx: 1.37, hz: 1.37, top: 5.7, base: 1 }, { x: 23.95, z: 10.5, hx: 4.1, hz: 0.23, top: 2.06, base: 1 },
      { x: 28, z: 12.76, hx: 0.23, hz: 1.99, top: 2.06, base: 1 }, { x: 24.15, z: 14.52, hx: 2.5, hz: 0.23, top: 2.06, base: 1 },
      { x: 19.9, z: 11.66, hx: 0.23, hz: 0.89, top: 2.06, base: 1 }, { x: 22.56, z: 12.5, hx: 2.54, hz: 0.23, top: 2.06, base: 1 },
      { x: 24.9, z: 13.13, hx: 0.23, hz: 0.36, top: 2.06, base: 1 }, { x: 26.45, z: 11.19, hx: 0.23, hz: 0.42, top: 2.06, base: 1 },
      { x: 20.88, z: 11.5, hx: 0.42, hz: 0.42, top: 2.9, base: 1 }, { x: 18.75, z: 20, hx: 0.32, hz: 0.32, top: 2.7, base: 1 },
      { x: 26.05, z: 16.05, hx: 0.38, hz: 0.38, top: 2.8, base: 1 }, { x: 15.45, z: 16.4, hx: 0.4, hz: 0.4, top: 2.5, base: 1 },
      { x: 15.1, z: 18.85, hx: 0.3, hz: 1.25, top: 2.25, base: 1 }, { x: 19.15, z: 15.85, hx: 0.33, hz: 0.33, top: 2.3, base: 1 },
      { x: 26.05, z: 21.55, hx: 0.33, hz: 0.33, top: 2.3, base: 1 }, { x: 14.9, z: 14.1, hx: 0.2, hz: 0.2, top: 3.9, base: 1 },
      { x: 19, z: 10.4, hx: 0.2, hz: 0.2, top: 3.9, base: 1 },
    ],
  },
  {
    // The two knights on the sun (battlemaze.js); one skinned mesh.
    id: 'battle_maze-duel',
    zone: 'together',
    file: 'battle-maze-duel.glb?v=1',
    replaces: [],
    dynamic: /^Battle Maze duel/,
    blockers: [],
  },
  {
    // The main island: a round deck with the arcade's cloud in the middle and a
    // trail in each portal's colour from there to it. gateways.py, like the
    // portals. The cloud-world's own, square and half the size, goes.
    id: 'welcome',
    zone: 'together',
    file: 'main-island.glb?v=1',
    replaces: ['Welcome '],
    blockers: [
      { zone: 'together', x: 6.73, z: -2.62, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 6.5, z: -3.14, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 6.24, z: -3.64, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 5.93, z: -4.12, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -5.93, z: -4.12, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.24, z: -3.64, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.5, z: -3.14, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.73, z: -2.62, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.82, z: 2.37, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.62, z: 2.87, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.39, z: 3.36, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -6.12, z: 3.83, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -5.82, z: 4.27, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -5.48, z: 4.7, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: -5.12, z: 5.09, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 5.63, z: 4.52, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 5.97, z: 4.06, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 6.27, z: 3.58, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 6.53, z: 3.08, hx: 0.3, hz: 0.3, top: 0.3, base: 0 },
      { zone: 'together', x: 6.58, z: -1.89, hx: 0.16, hz: 0.16, top: 2.4, base: 0 },
      { zone: 'together', x: -6.58, z: -1.89, hx: 0.16, hz: 0.16, top: 2.4, base: 0 },
      { zone: 'together', x: -4.22, z: 5.4, hx: 0.16, hz: 0.16, top: 2.4, base: 0 },
      { zone: 'together', x: 4.22, z: 5.4, hx: 0.16, hz: 0.16, top: 2.4, base: 0 },
      { zone: 'together', x: 4.38, z: 4.38, hx: 0.8, hz: 0.8, top: 0.46, base: 0 },
      { zone: 'together', x: -4.38, z: 4.38, hx: 0.8, hz: 0.8, top: 0.46, base: 0 },
      { zone: 'together', x: 0, z: 6.75, hx: 1.28, hz: 0.22, top: 1.85, base: 0 },
    ],
  },
  {
    // The three portals off the main island, their bridges and the cloud they
    // run into. gateways.py builds this and the landings; js/gates.js hangs
    // the names and the light, and thins the cloud.
    id: 'portals',
    zone: 'together',
    file: 'portals.glb?v=1',
    replaces: [],
    dynamic: /^Cloud bank/,
    blockers: [],
  },
  {
    // A deck of steel round a brass wheel, with a boiler and what it drives.
    id: 'landing_action',
    zone: 'action',
    file: 'landing-action.glb?v=1',
    replaces: [],
    dynamic: /^Cloud bank/,
    blockers: [
      { zone: 'action', x: -2.13, z: 3.68, hx: 0.85, hz: 0.85, top: 2, base: 0 },
      { zone: 'action', x: 4.14, z: 1.34, hx: 0.95, hz: 0.75, top: 1.5, base: 0 },
      { zone: 'action', x: 4.49, z: -1.37, hx: 0.6, hz: 0.6, top: 0.9, base: 0 },
      { zone: 'action', x: -4.11, z: 2.38, hx: 0.5, hz: 0.7, top: 1.4, base: 0 },
    ],
  },
  {
    // A garden: grass round a flower of stone, a pond, two cherries in blossom.
    id: 'landing_calm',
    zone: 'calm',
    file: 'landing-calm.glb?v=1',
    replaces: [],
    dynamic: /^Cloud bank/,
    blockers: [
      { zone: 'calm', x: 3.72, z: -0.46, hx: 0.85, hz: 0.85, top: 0.3, base: 0 },
      { zone: 'calm', x: -1.54, z: -4.01, hx: 0.28, hz: 0.28, top: 2.9, base: 0 },
      { zone: 'calm', x: 3.69, z: -2.99, hx: 0.28, hz: 0.28, top: 2.3, base: 0 },
      { zone: 'calm', x: -4.64, z: -0.74, hx: 0.28, hz: 0.28, top: 1.4, base: 0 },
      { zone: 'calm', x: 3.94, z: 2.56, hx: 0.28, hz: 0.28, top: 1.4, base: 0 },
      { zone: 'calm', x: -3.6, z: -2.16, hx: 0.55, hz: 0.75, top: 0.44, base: 0 },
    ],
  },
  {
    // A library without a roof: shelves in an arc round the carpet, and two old
    // machines under dust sheets.
    id: 'landing_archive',
    zone: 'archive',
    file: 'landing-archive.glb?v=1',
    replaces: [],
    dynamic: /^Cloud bank/,
    blockers: [
      { zone: 'archive', x: -4.72, z: -0.08, hx: 0.23, hz: 0.84, top: 2.15, base: 0 },
      { zone: 'archive', x: -4.28, z: 1.99, hx: 0.53, hz: 0.89, top: 2.45, base: 0 },
      { zone: 'archive', x: -2.97, z: 3.67, hx: 0.8, hz: 0.69, top: 1.8, base: 0 },
      { zone: 'archive', x: -3.34, z: -3.34, hx: 0.66, hz: 0.66, top: 2.15, base: 0 },
      { zone: 'archive', x: -1.54, z: -4.46, hx: 0.92, hz: 0.46, top: 2.45, base: 0 },
      { zone: 'archive', x: 0.72, z: -4.54, hx: 0.58, hz: 0.58, top: 1.75, base: 0 },
      { zone: 'archive', x: 2.59, z: -3.98, hx: 0.58, hz: 0.58, top: 1.6, base: 0 },
      { zone: 'archive', x: -0.53, z: 4.32, hx: 0.62, hz: 0.62, top: 1.2, base: 0 },
      { zone: 'archive', x: 0.6, z: 4.86, hx: 0.2, hz: 0.2, top: 0.4, base: 0 },
      { zone: 'archive', x: 3.81, z: -3.08, hx: 0.2, hz: 0.2, top: 0.42, base: 0 },
      { zone: 'archive', x: -0.34, z: -3.93, hx: 0.2, hz: 0.2, top: 0.3, base: 0 },
      { zone: 'archive', x: -3.11, z: 2.52, hx: 0.2, hz: 0.2, top: 0.25, base: 0 },
    ],
  },
];

/**
 * Bring the sky in. One file, one position, nothing that moves. Static
 * geometry gets its world matrix frozen and picking turned off: the gopher's
 * collisions are our own arithmetic rather than ray casts.
 */
export async function buildWorld(scene) {
  const dimmed = new Map();
  const islandMeshes = [];
  const dynamicMeshes = new Set();
  // What a mesh is tagged with has to be settled before anything is merged:
  // mergeStatic never joins two masks. `claim` hands every mesh made since the
  // last call to one island's zone, which is how the ones built in code get
  // theirs without each having to know about zones.
  const known = new Set();
  const claim = (id) => {
    const mask = maskOf(zoneOf(id));
    for (const list of [scene.meshes, scene.particleSystems]) {
      for (const one of list) if (!known.has(one)) { known.add(one); if (id) one.layerMask = mask; }
    }
  };
  const held = await container('cloud-world.glb?v=centered-welcome-bench-3', scene);
  held.addAllToScene();

  // The islands that are models of their own (ISLAND_MODELS), fetched side by
  // side. Each one that arrives switches off what it replaces in cloud-world.
  const loaded = new Set();
  await Promise.all(ISLAND_MODELS.map(async (island) => {
    try {
      const model = await container(island.file, scene);
      model.addAllToScene();
      islandMeshes.push(...model.meshes);
      for (const mesh of model.meshes) {
        mesh.isPickable = false;
        mesh.receiveShadows = true;
        mesh.layerMask = maskOf(island.zone);
        // `dynamic` names what the runtime moves (the NeonFox riders): not
        // frozen in place, and kept out of mergeStatic below.
        if (island.dynamic && hasAncestorNamed(mesh, island.dynamic)) { dynamicMeshes.add(mesh); continue; }
        mesh.freezeWorldMatrix();
      }
      loaded.add(island.id);
    } catch (error) {
      console.warn(`[arcade] assets/3d/${island.file} unavailable; keeping what cloud-world has`, error);
    }
  }));
  // Disposed rather than switched off: a disabled mesh still costs memory
  // and still sits in the list the engine walks every frame, and three old
  // islands are several hundred of them. Dropped from the container's list
  // too, so nothing below ever touches a disposed mesh.
  const replaced = ISLAND_MODELS.filter((island) => loaded.has(island.id) && island.replaces.length);
  if (replaced.length) {
    // Over a COPY: disposing a mesh takes it out of held.meshes as well, so
    // walking the live array skipped every second one — half of each old
    // island survived, standing inside the new one (found 2026-10-02).
    for (const mesh of [...held.meshes]) {
      if (replaced.some((island) => island.replaces.some((prefix) => mesh.name.startsWith(prefix)))) mesh.dispose();
    }
    held.meshes = held.meshes.filter((mesh) => !mesh.isDisposed());
  }
  // These have no old island underneath, so a failed download would leave
  // nothing to stand on visibly: give them a plain deck instead.
  for (const id of ['lobbots', 'battle_maze', 'landing_action', 'landing_calm', 'landing_archive']) {
    if (loaded.has(id)) continue;
    const { x, y, z } = PLATFORMS.find((p) => p.id === id);
    const deck = BABYLON.MeshBuilder.CreateBox(`${id} fallback deck`,
      { width: x[1] - x[0], height: .5, depth: z[1] - z[0] }, scene);
    deck.position.set((x[0] + x[1]) / 2, y - .25, (z[0] + z[1]) / 2);
    deck.isPickable = false;
    deck.layerMask = maskOf(zoneOf(id));
    const mat = new BABYLON.StandardMaterial(`${id} fallback steel`, scene);
    mat.diffuseColor = BABYLON.Color3.FromHexString('#555b62');
    deck.material = mat;
    deck.freezeWorldMatrix();
  }

  // The base sky predates the southwest island. Clear decorative clouds by
  // their full bounds, not their centres: Drifting cloud.007 reaches into the
  // sign even though its centre sits outside the deck. Keep this at load time
  // too so an older cached cloud-world.glb cannot obscure a newly added island.
  const newIslands = PLATFORMS.filter((p) => p.bridge || p.round || ['lobbots', 'battle_maze', 'minimaze', 'zoodoku', 'geometry_pong', 'heist', 'starswing', 'sugarflip', 'ordhagen', 'spectacles'].includes(p.id));
  for (const mesh of held.meshes) {
    if (!/^(Near cloud|Drifting cloud)/.test(mesh.name)) continue;
    mesh.computeWorldMatrix(true);
    const { minimumWorld: lo, maximumWorld: hi } = mesh.getBoundingInfo().boundingBox;
    if (newIslands.some((p) => hi.x > p.x[0] - 3 && lo.x < p.x[1] + 3 &&
        hi.z > p.z[0] - 3 && lo.z < p.z[1] + 3 &&
        hi.y > p.y - 2 && lo.y < p.y + 9)) {
      mesh.setEnabled(false);
    }
  }

  // cloud-world holds the first eight islands, all of them on the lower
  // storey, so the ground plan alone says whose a mesh is. Its loose clouds
  // are weather and belong to every zone.
  const lower = PLATFORMS.filter((p) => ['neonfox', 'welcome', 'water', 'race', 'mine', 'adventure', 'mine_bridge', 'dam', 'calm'].includes(p.id));
  for (const mesh of held.meshes) {
    if (/^(Near cloud|Drifting cloud)/.test(mesh.name) || !mesh.getTotalVertices()) continue;
    mesh.computeWorldMatrix(true);
    const c = mesh.getBoundingInfo().boundingBox.centerWorld;
    mesh.layerMask = maskOf(zoneAt(c.x, null, c.z, lower));
  }
  claim();

  const swimmers = createAquariumSwimmers(held);
  claim('water');
  const gears = createGearAnimation(held);
  claim('race');
  for (const mesh of held.meshes) {
    mesh.isPickable = false;
    mesh.receiveShadows = true;

    const mat = mesh.material;
    if (mat?.emissiveColor && BROAD_EMISSIVE.some((n) => mesh.name.startsWith(n))) {
      if (!dimmed.has(mat)) {
        const quiet = mat.clone(`${mat.name} (broad)`);
        quiet.emissiveColor = mat.emissiveColor.scale(BROAD_FACTOR);
        dimmed.set(mat, quiet);
      }
      mesh.material = dimmed.get(mat);
    }
    if (!swimmers.movingMeshes.has(mesh) && !gears.movingMeshes.has(mesh)) mesh.freezeWorldMatrix();
  }

  // Now that every material is final, fold the static sky into a few hundred
  // meshes (see mergeStatic). The fish and gears stay loose because
  // they move; anything an animation group drives for the same reason.
  const animated = new Set();
  for (const group of held.animationGroups) {
    for (const t of group.targetedAnimations) {
      const target = t.target;
      if (target?.getChildMeshes) { animated.add(target); for (const c of target.getChildMeshes()) animated.add(c); }
    }
  }
  const keep = (m) => dynamicMeshes.has(m) || swimmers.movingMeshes.has(m) || gears.movingMeshes.has(m) || animated.has(m);
  const worldMeshes = [...held.meshes, ...islandMeshes];
  const skyMerged = mergeStatic(worldMeshes, { keep, label: 'Sky' });
  for (const one of skyMerged) one.freezeWorldMatrix();

  // Every material the sky itself paints with, for main.js to freeze once the
  // last boot-time edit has been made to them (the metal clamp). A frozen
  // material skips its per-frame readiness check and uniform upload — about
  // half a millisecond of CPU a frame over the sky's few hundred. Nothing in
  // the world changes a material after boot; the riders are the exception
  // that proves it — foxrace.js tints their copies — so `dynamic` meshes'
  // materials stay out. Tier changes unfreeze and refreeze (quality.js).
  const materials = new Set();
  for (const m of [...worldMeshes, ...skyMerged]) {
    if (m.material && !m.isDisposed() && !dynamicMeshes.has(m)) materials.add(m.material);
  }

  claim(); // the merged sky carries its masks already

  const minimaze = createMiniMazeIsland(scene, PLATFORMS.find((p) => p.id === 'minimaze'));
  // The board's walls, planks and screws: seventy-odd static boxes folded the
  // same way as Zoodoku's below. `?? []` so an older minimaze.js that does not
  // hand its statics over yet still builds — just in more draw calls.
  for (const one of mergeStatic(minimaze.statics ?? [], { label: 'MiniMaze', cell: 1e6 })) one.freezeWorldMatrix();
  claim('minimaze');
  // Built in code like MiniMaze, but some two hundred small static meshes, so
  // they are folded by material the same way as the rest of the sky.
  const zoodoku = createZoodokuIsland(scene, PLATFORMS.find((p) => p.id === 'zoodoku'),
    { mast: BEACONS.zoodoku, cabinet: SLOTS.zoodoku[0] });
  for (const one of mergeStatic(zoodoku.statics, { label: 'Zoodoku', cell: 1e6 })) one.freezeWorldMatrix();
  claim('zoodoku');
  // The same again: one vertex-coloured matte and one draw per neon colour.
  const geometryPong = createGeometryPongIsland(scene, PLATFORMS.find((p) => p.id === 'geometry_pong'),
    { mast: BEACONS.geometry_pong });
  for (const one of mergeStatic(geometryPong.statics, { label: 'Geometry Pong', cell: 1e6 })) one.freezeWorldMatrix();
  claim('geometry_pong');
  // And HEIST's block: one matte for street, stone and thief, one per glow.
  const heist = createHeistIsland(scene, PLATFORMS.find((p) => p.id === 'heist'), { mast: BEACONS.heist });
  for (const one of mergeStatic(heist.statics, { label: 'Heist', cell: 1e6 })) one.freezeWorldMatrix();
  claim('heist');
  // And Starswing's ladder: one matte for the deck, one draw per star colour.
  const starswing = createStarswingIsland(scene, PLATFORMS.find((p) => p.id === 'starswing'), { mast: BEACONS.starswing });
  for (const one of mergeStatic(starswing.statics, { label: 'Starswing', cell: 1e6 })) one.freezeWorldMatrix();
  claim('starswing');
  // And Sugarflip's factory: one matte for chocolate and candy, one draw per glow.
  // Culled by box and not only by sphere, Babylon's default: the factory, its
  // smoke and its cone make one tall mesh whose sphere reaches down into the
  // title shot and the aquarium's view, which never see the island at all.
  // One cell of Infinity, not 1e6: this island straddles x = 0, and a cell
  // floors -0.5 and 0.5 into different cells, which split every draw in two.
  const sugarflip = createSugarflipIsland(scene, PLATFORMS.find((p) => p.id === 'sugarflip'), { mast: BEACONS.sugarflip });
  for (const one of mergeStatic(sugarflip.statics, { label: 'Sugarflip', cell: Infinity })) {
    one.freezeWorldMatrix();
    one.cullingStrategy = BABYLON.AbstractMesh.CULLINGSTRATEGY_STANDARD;
  }
  claim('sugarflip');
  // And Ordhagen's garden: one matte for the lot, one draw for the bulbs.
  // Box-culled like Sugarflip's: its pot hangs a tall sphere over the arena.
  const ordhagen = createOrdhagenIsland(scene, PLATFORMS.find((p) => p.id === 'ordhagen'), { mast: BEACONS.ordhagen });
  for (const one of mergeStatic(ordhagen.statics, { label: 'Ordhagen', cell: 1e6 })) {
    one.freezeWorldMatrix();
    one.cullingStrategy = BABYLON.AbstractMesh.CULLINGSTRATEGY_STANDARD;
  }
  claim('ordhagen');
  // Spectacles: the name on its marquee, and the plain island only if its
  // model did not arrive. The rocket pad on it is main.js's, because it is
  // something the gopher uses rather than scenery.
  const spectacles = createSpectaclesIsland(scene, PLATFORMS.find((p) => p.id === 'spectacles'),
    { model: loaded.has('spectacles') });
  for (const one of mergeStatic(spectacles.statics, { label: 'Spectacles', cell: 1e6 })) one.freezeWorldMatrix();
  claim('spectacles');
  const swirls = createIslandSwirls(scene, PLATFORMS.find((p) => p.id === 'calm'));
  claim('calm');
  const neonfox = createNeonFoxFloor(scene, PLATFORMS.find((p) => p.id === 'neonfox'));
  const foxrace = createFoxRace(scene, PLATFORMS.find((p) => p.id === 'neonfox'));
  claim('neonfox');
  const duel = createBattleMazeDuel(scene, PLATFORMS.find((p) => p.id === 'battle_maze'));
  // What moves, by zone: a hidden island costs nothing.
  const movers = {
    together: [swimmers, neonfox, foxrace, geometryPong, starswing],
    action: [gears, heist, sugarflip],
    calm: [swirls, minimaze, zoodoku, ordhagen],
    archive: [],
  };
  // Old props' blockers go with the old props; the new model's come in.
  const swapped = ISLAND_MODELS.filter((island) => loaded.has(island.id));
  const swappedIds = new Set(swapped.map((island) => island.id));
  return {
    materials,
    blockers: [
      ...FURNITURE.filter((b) => !swappedIds.has(b.island)),
      ...swapped.flatMap((island) => island.blockers),
      // Live: the riders move these every frame (neonfox.js).
      ...neonfox.blockers,
      ...minimaze.blockers,
      ...zoodoku.blockers,
      ...geometryPong.blockers,
      ...heist.blockers,
      ...starswing.blockers,
      ...sugarflip.blockers,
      ...ordhagen.blockers,
      ...duel.blockers,
      ...spectacles.blockers,
    ],
    animate(dt) {
      for (const mover of movers[zone]) mover.animate(dt);
      duel.animate(zone === 'together');
    },
  };
}
