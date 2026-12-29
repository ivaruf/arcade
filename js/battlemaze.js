import { watch } from './moving.js';

/* =============================================================================
 * battlemaze.js — the two knights fencing on Battle Maze's island.
 *
 * The island itself is a model (battle_maze_island.py) and never moves. The
 * duel is the game's own knights, posed by the game's own animation code and
 * baked to one skinned mesh with a seven-second loop
 * (assets/3d/source/battle_maze_figures.mjs), so there is nothing to simulate
 * here: put the pair on the arena's sun, play the clip, and stop it whenever
 * nobody can see it.
 * ========================================================================== */

/** The middle of the sun inlaid in the arena floor; AX, AZ in the island's script. */
const ARENA = { x: 22.7, z: 18.3 };
const SIZE = 0.8;
/** Side by side as seen from the welcome cloud, rather than one behind the other. */
const TURN = 42 * Math.PI / 180;

export function createBattleMazeDuel(scene, platform) {
  const mesh = scene.getMeshByName('Battle Maze duel');
  const clip = scene.getAnimationGroupByName('Duel');
  // The model did not arrive: an empty arena is still an arena.
  if (!mesh || !clip) return { blockers: [], animate() {} };

  const ring = new BABYLON.TransformNode('Battle Maze arena', scene);
  ring.position.set(ARENA.x, platform.y + 0.04, ARENA.z);
  ring.rotation.y = TURN;
  ring.scaling.setAll(SIZE);
  let root = mesh;
  while (root.parent) root = root.parent;
  root.parent = ring;

  // Every piece hangs off a bone, so the vertices' own bounds say nothing
  // about where the fight is. This box holds all of it, in the pair's metres.
  mesh.setBoundingInfo(new BABYLON.BoundingInfo(new BABYLON.Vector3(-2.7, 0, -2.7), new BABYLON.Vector3(2.7, 2.7, 2.7)));

  const seen = watch(scene, [ARENA.x - 2, platform.y, ARENA.z - 2], [ARENA.x + 2, platform.y + 2.3, ARENA.z + 2]);
  clip.start(true);
  let playing = true;
  return {
    blockers: [{ x: ARENA.x, z: ARENA.z, hx: 1.25, hz: 1.25, top: platform.y + 1.7, base: platform.y }],
    /** `here` is false while another zone is showing. */
    animate(here) {
      const want = here && seen();
      if (want === playing) return;
      playing = want;
      if (want) clip.play(true); else clip.pause();
    },
  };
}
