// First, so <html lang> and the static page are in the right language before
// any other module paints a word (js/i18n.js says why Norwegian is the default).
import { t, getLang, bindLangButtons, modeText } from './i18n.js';
import { createParentsSign } from './parents.js';
import { seatNear } from './seating.js';
import { createPets } from './pets.js';
import { createCustomizationStation, ACCESSORIES, accessoryPreviews } from './customization.js';
import { createMailbox, createLetterPanel } from './mailbox.js';
import { createDispensers, createTakeawayPanel } from './dispenser.js';
import { createRockets } from './rockets.js';
/* =============================================================================
 * main.js — the arcade floor: boot, movement, camera, and the coin.
 *
 * The room and the machines are 3D; the words are DOM. What lives here is the
 * part that is neither: the state the player is in, the physics of a small
 * gopher on a tiled floor, and the camera move that turns "standing in front of
 * a cabinet" into "playing the game".
 *
 * States, and the only legal moves between them:
 *
 *      boot -> title -> floor <-> paused
 *                         |
 *                         +-> diving -> playing -> rising -> floor
 *
 * `diving` and `rising` are the camera flying to the glass and back. They exist
 * as states rather than as an animation callback because input has to be dead
 * for their duration: a hop pressed halfway through a dive would otherwise be
 * waiting for you when you came back out of the game.
 *
 * Physics is a hand-rolled fixed set of rules, not an engine: horizontal
 * acceleration toward a target velocity, gravity, and circle-versus-box
 * pushout against a list of blockers. A box only blocks while the gopher is
 * below its top, which is what makes the dance pad something you hop onto and
 * the cabinets something you fly over.
 * ========================================================================== */

import { loadMachines } from './registry.js';
import {
  buildWorld, groundAt, insideSky, platformNear, PLATFORMS,
  SKY, SKY_LOOK, SPAWN, ZONES, ZONE_LOOK, currentZone, setZone, zoneOf, zoneAt, cameraMask, maskOf, COMMON, MIST,
} from './room.js';
import { raiseSigns } from './signs.js';
import { createGates } from './gates.js';
import { placeCabinets, setLit, animateCabinets } from './cabinets.js';
import { createGopher } from './gopher.js';
import * as input from './controls.js';
import * as sfx from './audio.js';
import { createLauncher, hashSlug, pushSlug, dropSlug } from './launcher.js';
import { setupScreen, registerWorker } from './screen.js';
import * as quality from './quality.js';
import { createMeeting } from './meet.js';
import { createFolk, drawn } from './folk.js';
import { clean, roll, savedName, saveName } from './names.js';

// ---------------------------------------------------------------------------
// Tuning. A gopher is about 0.8 m tall, so these are small numbers on purpose:
// the room is 17 x 13 m of walkable floor and crossing it should take a moment.
// ---------------------------------------------------------------------------

const WALK_SPEED = 3.4;
const SPRINT = 1.75;
const ACCEL = 20;
const DECEL = 24;
const JUMP = 5.2;
const GRAVITY = 16;

const FLY_SPEED = 6;
const FLY_ACCEL = 12;
const FLY_DECEL = 9;
const ASCEND = 4;
const DESCEND = 4.6;
const VERTICAL_RATE = 6;
const TAKEOFF_BOOST = 2.6;

const RADIUS = 0.32; // the gopher's collision circle
const TURN_RATE = 12;
const MAX_DT = 0.05;

/** How close to a cabinet's mark counts as standing at it. */
const REACH = 1.75;

/**
 * How long the gopher may fall before the cloud comes for it.
 *
 * This is the rule that makes the sky safe: there is no death, no damage and
 * no reset, because this is a launcher and you should not be able to get
 * stuck in one. Half a second is long enough for stepping off an edge to
 * register as a mistake and short enough that it never becomes a fall.
 */
const CATCH_AFTER = 0.5;

/**
 * The title shot orbits inside the room, so its radius has to be small enough
 * that the camera never reaches a wall: 6.4 m about the middle of an 18 x 14 m
 * floor keeps it indoors at every angle. Zooming out on the floor is capped for
 * the same reason — past about 8 m you are looking at the room from the car park.
 */
const CAMERA = { height: 0.62, radius: 5, beta: 1.16, titleRadius: 6.4, titleBeta: 1.25, maxRadius: 8 };

/**
 * Whether the welcome card is shown at all, in the key family the arcade's
 * other settings already use (§6: `<slug>.<thing>.v<n>`).
 *
 * Declared up here with the tuning rather than beside the two functions that
 * read it, because `boot()` asks before the module body has finished running.
 * That works today only because boot awaits the machines and the models first;
 * a `const` reached later would be a temporal-dead-zone throw the day someone
 * makes boot return sooner, and the failure would look like the arcade not
 * opening at all.
 */
const WELCOME_KEY = 'arcade.cloudnine.welcome.v1';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const smooth = (t) => t * t * (3 - 2 * t);

function wrapAngle(a) {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------

// Tell the watchdog in index.html that the modules parsed and are running.
// Set before anything that can throw, so a later failure reports itself
// through the boot card rather than being mistaken for a dead module.
window.__cloudnineBooted = true;

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $('stage'),
  boot: $('boot'),
  bootLine: $('boot-line'),
  title: $('title'),
  walkIn: $('walk-in'),
  hud: $('hud'),
  hudCount: $('hud-count'),
  hudFolk: $('hud-folk'),
  hudRoom: $('hud-room'),
  prompt: $('prompt'),
  promptTitle: $('prompt-title'),
  promptCue: $('prompt-cue'),
  pause: $('pause'),
  resume: $('resume'),
  games: $('games'),
  gamesList: $('games-list'),
  menuBtn: $('menu-btn'),
  muteBtn: $('mute-btn'),
  soundBoard: $('sound-board'),
  volMusic: $('vol-music'),
  volMusicVal: $('vol-music-val'),
  volSfx: $('vol-sfx'),
  volSfxVal: $('vol-sfx-val'),
  soundNote: $('sound-note'),
  soundMuted: $('sound-muted'),
  stats: $('stats'),
  touch: $('touch'),
  cabinet: $('cabinet'),
  pill: document.querySelector('.pill'),
};

const say = (text) => {
  ui.bootLine.textContent = text;
};

if (typeof BABYLON === 'undefined') {
  say(t('boot.noBabylon'));
  throw new Error('Babylon.js missing');
}

// ---------------------------------------------------------------------------
// Engine and scene
// ---------------------------------------------------------------------------

// Antialiasing stays on everywhere, which is not the obvious call on a tablet.
// Apple and Mali GPUs are tile-based: they resolve MSAA inside tile memory and
// never pay for it in bandwidth, so turning it off saves close to nothing and
// costs every thin mast and railing in the sky. Resolution is the knob that
// actually moves a frame here, and quality.js owns it.
const engine = new BABYLON.Engine(ui.canvas, true, { stencil: false, powerPreference: 'high-performance' });

const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.02, 0.03, 0.05, 1);
scene.ambientColor = new BABYLON.Color3(0.08, 0.1, 0.14);
// Haze rather than a hard horizon, and the same colour is what the camera
// sees past the last cloud. dressTheSky() sets the real values at boot.
scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
scene.fogColor = new BABYLON.Color3(0.02, 0.03, 0.05);
scene.fogDensity = 0;

const cameraTarget = new BABYLON.TransformNode('cameraTarget', scene);
cameraTarget.position.set(0, 1.7, 0);

const camera = new BABYLON.ArcRotateCamera('camera', Math.PI / 2, CAMERA.titleBeta, CAMERA.titleRadius, cameraTarget.position.clone(), scene);
camera.lockedTarget = cameraTarget;
camera.lowerRadiusLimit = 2.4;
camera.upperRadiusLimit = CAMERA.maxRadius;
// Beta is measured from straight up, so 1.5 stopped the camera a hair short of
// level with the gopher — you could never get UNDER it and look up, which is
// the one view flying actually wants. 2.6 is about 150 degrees: well below and
// looking up, and still short of the pole where an orbit camera's roll goes
// strange. Nothing under a cloud to clip into up here, so the same range works
// standing still as it does in the air.
camera.lowerBetaLimit = 0.62;
camera.upperBetaLimit = 2.6;
camera.wheelDeltaPercentage = 0.02;
camera.pinchDeltaPercentage = 0.0015;
camera.panningSensibility = 0;
camera.minZ = 0.08;
camera.maxZ = 60;
// `false` is noPreventDefault, so Babylon DOES call preventDefault on the
// camera's own pointer events. With `true` a drag on the canvas was left for
// the browser to interpret as well, and on a phone that means a text
// selection and the iOS magnifier coming up over the sky while you are trying
// to look around. Nothing on this page is text anyone wants to select — the
// CSS in style.css says so too, and this is the other half of it.
camera.attachControl(ui.canvas, false);
camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput'); // WASD is ours

const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, 0), scene);
hemi.intensity = 0.55;
hemi.diffuse = new BABYLON.Color3(0.62, 0.72, 0.95);
hemi.groundColor = new BABYLON.Color3(0.1, 0.14, 0.2);

const sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.35, -1, 0.28).normalize(), scene);
sun.intensity = 0.9;
sun.diffuse = new BABYLON.Color3(0.86, 0.92, 1);
sun.autoCalcShadowZBounds = true;

// Two pools of light down the room, so crossing the floor is not uniform.
// Held in a list because the lighter tier switches them off: a point light is
// not a local cost, it is another term in the shader of every lit pixel on
// screen, and four lights over an untextured PBR world is most of a frame.
const lamps = [-3.4, 2.6].map((z) => {
  const lamp = new BABYLON.PointLight(`lamp${z}`, new BABYLON.Vector3(0, 4.7, z), scene);
  lamp.intensity = 34;
  lamp.range = 16;
  lamp.diffuse = new BABYLON.Color3(0.55, 0.85, 0.82);
  lamp.specular = new BABYLON.Color3(0.2, 0.3, 0.35);
  return lamp;
});

// Casters: the gopher (gopher.js), its accessories, and the take-home
// machines' merged bodies (dispenser.js) — not every part of every machine,
// which is what it quietly was until 2026-10-02. So the map itself is a cheap pass at any
// size. What costs is the filter, which every receiving pixel in the sky runs;
// quality.js picks it per tier.
const shadows = new BABYLON.ShadowGenerator(input.IS_TOUCH ? 1024 : 2048, sun);
shadows.bias = 0.004;
shadows.normalBias = 0.03;

/*
 * THE SHADOW FOLLOWS THE GOPHER.
 *
 * Left to itself a directional light stretches its one shadow map over every
 * caster it has, and the take-home machines stand on islands all round the
 * sky: the map covered 62 m, so a texel was 3 cm on a desktop and 6 cm on a
 * tablet, and with no filter on the lighter tier the gopher's shadow came out
 * in visible stairs. A player put it better — the "minecraft" shadow
 * (PERFORMANCE.md, "No blocky shadows on any tier"). More texels is the
 * expensive answer. Spending them where somebody is looking is the free one.
 *
 * So the map is a fixed SHADOW.span square that rides with the gopher, led a
 * little toward where the camera is looking: 20 m at 1024 is 2 cm a texel,
 * three times finer than before, at 2048 one. Two details keep it honest:
 *
 *  - The square moves in whole texels. A shadow map that slides by fractions
 *    of a texel re-rasterises every edge differently each frame, and a
 *    walking gopher's shadow would crawl. Snapping the light's position to the
 *    texel grid (in the light's own x/y, the axes Babylon's LookAtLH builds
 *    from the sun's direction) holds every edge still while it moves.
 *  - Depth is fixed rather than fitted: the light sits SHADOW.back metres up
 *    the beam from the focus and sees SHADOW.depth of it, which covers any
 *    caster within reach of the gopher, flying or not. Fitting it to the
 *    caster list (autoCalcShadowZBounds) walked every caster every frame.
 *
 * WHAT IT COSTS: a static caster more than ~10 m from the gopher — a take-home
 * machine on another island, the mailbox seen from across the sky — casts
 * nothing until the gopher comes near, and fades in at the square's edge
 * (frustumEdgeFalloff) rather than switching on. At that distance the old
 * shadow was a few blurred texels; nobody misses it.
 */
const SHADOW = { span: 20, lead: 3, back: 30, depth: 60, falloff: 0.25 };
sun.autoUpdateExtends = false;
sun.autoCalcShadowZBounds = false;
sun.shadowFrustumSize = SHADOW.span;
sun.shadowMinZ = 0;
sun.shadowMaxZ = SHADOW.depth;
shadows.frustumEdgeFalloff = SHADOW.falloff;
const shadowAxes = (() => {
  const z = sun.direction.normalizeToNew();
  const x = BABYLON.Vector3.Cross(BABYLON.Vector3.Up(), z).normalize();
  return { x, y: BABYLON.Vector3.Cross(z, x), z };
})();
const shadowTexel = SHADOW.span / shadows.getShadowMap().getSize().width;

/** Put the shadow map over `focus` (x, y, z), on whole texels. No allocation. */
function followShadow(x, y, z) {
  const { x: ax, y: ay, z: az } = shadowAxes;
  const u = Math.round((x * ax.x + y * ax.y + z * ax.z) / shadowTexel) * shadowTexel;
  const v = Math.round((x * ay.x + y * ay.y + z * ay.z) / shadowTexel) * shadowTexel;
  const w = x * az.x + y * az.y + z * az.z - SHADOW.back;
  sun.position.set(
    ax.x * u + ay.x * v + az.x * w,
    ax.y * u + ay.y * v + az.y * w,
    ax.z * u + ay.z * v + az.z * w,
  );
}
followShadow(SPAWN.x, SPAWN.y, SPAWN.z);

/*
 * Only casters inside that square are drawn into it. A render target draws its
 * whole render list every frame with no frustum test of its own, so the
 * take-home machines, the mailbox and the dresser all over the sky each cost
 * a shadow draw call every frame while landing nowhere on the map. The test
 * is the square itself, in the light's own axes, padded by each caster's
 * bounding radius; one reused array, no allocation.
 */
const shadowList = [];
shadows.getShadowMap().getCustomRenderList = (layer, list, count) => {
  shadowList.length = 0;
  const { x: ax, y: ay, z: az } = shadowAxes;
  const p = sun.position;
  const half = SHADOW.span / 2;
  for (let i = 0; i < count; i++) {
    const mesh = list[i];
    // Nor from a zone that is not showing: the take-home machines are instances of one body, so a hidden one
    // asked for its shadow was drawn with the rest, in mid air, whenever the first one was in view.
    if (!mesh || !(mesh.layerMask & camera.layerMask)) continue;
    const sphere = mesh.getBoundingInfo().boundingSphere;
    const c = sphere.centerWorld;
    const r = sphere.radiusWorld;
    const dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z;
    if (Math.abs(dx * ax.x + dy * ax.y + dz * ax.z) > half + r) continue;
    if (Math.abs(dx * ay.x + dy * ay.y + dz * ay.z) > half + r) continue;
    const w = dx * az.x + dy * az.y + dz * az.z;
    if (w < -r || w > SHADOW.depth + r) continue;
    shadowList.push(mesh);
  }
  return shadowList;
};

// The neon in this kit is emissive material, not lights. A glow layer is what
// turns that into the bloom the Blender renders have, and it costs one blur
// pass rather than a light per tube.
const glow = new BABYLON.GlowLayer('glow', scene, { blurKernelSize: 28, mainTextureRatio: 0.5 });
glow.intensity = 0.5;

/** Everything quality.js is allowed to turn down, in one place. */
const knobs = { engine, shadows, lamps, glow };
quality.apply(knobs);
// The lighter tier's resolution follows the frame rate from here on, and
// ?perf=1 shows it doing so; both are quality.js's, explained in its header.
quality.govern(knobs);
quality.startOverlay({ engine, scene });

// Nothing in the arcade asks what is under the pointer: the gopher's world is
// our own arithmetic (blockers, platforms), the camera reads raw pointer
// deltas, and the one onPointerObservable below reads only down/up. Left on,
// Babylon would ray-cast the scene on every pointer MOVE — a drag to look
// around is a hundred of those a second — to fill in a pick nobody reads.
scene.skipPointerMovePicking = true;
scene.skipPointerDownPicking = true;
scene.skipPointerUpPicking = true;

// ---------------------------------------------------------------------------
// Player state, shared with the animation code
// ---------------------------------------------------------------------------

const state = {
  seated: false,
  mode: 'walk', // 'walk' | 'fly'
  vx: 0, vy: 0, vz: 0,
  grounded: true,
  yaw: Math.PI,
  yawRate: 0,
  speed01: 0,
  vertical01: 0,
};

let phase = 'boot';

/** What the others are told about this gopher, and how it is found and drawn among them. */
const look = { name: '', worn: [] };
const meeting = createMeeting({
  me: () => {
    const p = gopher.pivot.position;
    return { x: p.x, y: p.y, z: p.z, yaw: gopher.pivot.rotation.y, fly: state.mode === 'fly', ground: state.grounded, sit: state.seated, busy: phase === 'playing', zone: zoneNumber() };
  },
  look,
  cap: drawn() < 8 ? 4 : 8,
  want: drawn(),
  onChange: () => paintTogether(),
});
let folk = null;
let time = 0;
let settleUntil = 0;

/**
 * A framing the camera drifts toward for a couple of seconds after something
 * changes what the player is doing: walking in, taking off, landing. On foot
 * the camera wants to be above and behind; on a cloud it wants to be level and
 * further out, both because that is the nicer shot and because a high camera
 * over a flying gopher ends up in the roof.
 */
let ease = { until: 0, beta: CAMERA.beta, radius: CAMERA.radius, alpha: null };
const easeCamera = (beta, radius, seconds, alpha = null) => {
  ease = { until: time + seconds, beta, radius, alpha };
};

/**
 * Watching a rocket go up. The bursts happen seven to nine metres over the far
 * side of Spectacles (rockets.js) and are eight across, well above anything
 * the shoulder camera frames, so the rig backs off, comes round behind the
 * gopher to face the way the tubes lean (alpha -π/2 puts cameraForward on +z)
 * and looks up from low down until the sky is quiet again. The lift is what
 * keeps a camera that looks up from sinking into the deck.
 * A drag still wins, as it does for every ease.
 */
const ROCKET_VIEW = { beta: 1.82, lift: 3.2 };
function watchRockets() {
  watchingRockets = true;
  easeCamera(ROCKET_VIEW.beta, CAMERA.maxRadius, 2.5, -Math.PI / 2);
}

/** Which platform the gopher is over, for the HUD. */
let platform = null;

/** How long it has been falling with nothing underneath. */
let falling = 0;

let stepPhase = 0;
let cabinets = [];
let customizationStation = null;
let nearCustomization = false;
let pets = null;
let parentsSign = null;
let nearParents = false;
let mailbox = null;
let letter = null;
let nearMailbox = false;
let dispensers = null;
let takeaway = null;
let nearDispenser = null;
let atDispenser = null;
let nearPets = false;
let rockets = null;
let nearRockets = false;
/** True while the camera is looking up at rockets the player launched. */
let watchingRockets = false;
/** How far above the gopher the camera aims while watching: eased, metres. */
let lookLift = 0;
let nearSeat = null;
let seatReturn = null;
let standMotion = null;
let sitMotion = null;
let outfitCamera = null;
/** Width over height of the dresser's preview pane; fitOutfitPreview measures it. */
let outfitAspect = 1;
let gopher = null;
/** Every solid thing in all four skies, and the ones in the sky that is showing. */
let allBlockers = [];
let blockers = [];
let gates = null;
let near = null;

/**
 * The camera move in progress, or null. It is cleared the moment it finishes,
 * because a finished dive left lying around gets stepped through again by the
 * next frame and fires its arrival a second time — which launched the game
 * twice, pushed a second history entry and left two iframes in the document.
 */
let dive = null;

/** The cabinet the camera is parked at, for as long as it is parked there. */
let atMachine = null;

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot() {
  say(t('boot.clouds'));
  const machinesPromise = loadMachines();
  const world = await buildWorld(scene);
  animateWorld = world.animate;

  say(t('boot.machines'));
  const machines = await machinesPromise;

  say(t('boot.cabinets', machines.length));
  cabinets = await placeCabinets(scene, shadows, machines);
  const before = new Set([...scene.meshes, ...scene.particleSystems]);
  customizationStation = createCustomizationStation(scene, shadows);
  pets = await createPets(scene, shadows);
  parentsSign = createParentsSign(scene);
  mailbox = await createMailbox(scene, shadows);
  letter = createLetterPanel({
    onShut: closeMailbox,
    onRead: () => mailbox.lowerFlag(),
  });
  // Deliberately not awaited: a letter waiting in the sky is worth a flag, not
  // a slower boot, and the flag going up a second after the gopher lands reads
  // as the post arriving rather than as a page still loading.
  letter.checkMail().then((waiting) => { if (waiting) mailbox.raiseFlag(); });
  // The machines take the registry's own resolved URLs, so "open it on its own"
  // points wherever the game actually loaded from rather than where it would be
  // if the arcade sat one directory below it.
  dispensers = await createDispensers(scene, shadows, new Map(
    cabinets.filter((c) => c.game).map((c) => [c.game.slug, c.game]),
  ));
  takeaway = createTakeawayPanel({ onShut: closeTakeaway });
  rockets = createRockets(scene, sfx, PLATFORMS.find((p) => p.id === 'spectacles'), maskOf('together'));
  // The furniture of the main island: a landing stands on the same coordinates.
  const furnish = () => {
    for (const list of [scene.meshes, scene.particleSystems]) {
      for (const one of list) if (!before.has(one) && one.layerMask === COMMON) one.layerMask = maskOf('together');
    }
  };
  gates = createGates(scene);
  allBlockers = [...world.blockers, ...gates.blockers, customizationStation.blocker, pets.blocker, parentsSign.blocker, mailbox.blocker, rockets.blocker, ...dispensers.blockers, ...cabinets.flatMap((c) => c.blockers)]
    // Zoned once: the riders' boxes move every frame, but never off their island.
    .map((box) => ({ box, zone: box.zone ?? zoneAt(box.x, box.base ?? 0, box.z) }));
  raiseSigns(scene, cabinets);
  furnish();

  say(t('boot.gopher'));
  gopher = await createGopher(scene, shadows);
  gopher.pivot.position.set(SPAWN.x, SPAWN.y, SPAWN.z);
  gopher.pivot.rotation.y = state.yaw;
  platform = platformNear(SPAWN.x, SPAWN.z, SPAWN.y);
  paintPlatform();
  paintGames();

  // No environment map ships with this page, and a PBR material that is mostly
  // metal with nothing to reflect renders black. The kit only pushes past this
  // on brushed metal trim, so the metals are dialled back rather than faked.
  for (const mat of scene.materials) {
    if (mat instanceof BABYLON.PBRMaterial && mat.metallic > 0.25) {
      mat.metallic = 0.25;
      mat.roughness = Math.max(mat.roughness ?? 0.4, 0.42);
    }
  }

  // Every material now exists: give the lighter tier its leaner PBR (quality.js).
  quality.shade(scene);

  paintCount();
  ui.boot.hidden = true;

  // Nothing on this floor swaps a texture or a blend mode after boot; the only
  // material change per frame is the screens' emissiveColor, which is a uniform
  // and keeps working. So stop Babylon re-checking 104 materials for shader
  // recompiles it is never going to need. Pure CPU, nothing visible.
  scene.blockMaterialDirtyMechanism = true;

  dressTheSky();
  showZone();
  // The sky's own materials are final now (room.js says which, and why).
  // Frozen, Babylon stops re-checking and re-uploading each of them every
  // frame; quality.setTier thaws everything frozen around a tier change.
  for (const mat of world.materials ?? []) mat.freeze();
  engine.runRenderLoop(render);
  window.addEventListener('resize', () => engine.resize());
  // Fullscreen changes the viewport without firing resize on every browser,
  // so screen.js calls back rather than us hoping.
  setupScreen(() => engine.resize());

  // A #play= link is a link to a machine: skip the title and put a coin in.
  const wanted = cabinets.find((c) => c.game && c.game.slug === hashSlug());
  if (wanted) {
    enterFloor(false);
    if (zoneOf(wanted.room)) { setZone(zoneOf(wanted.room)); showZone(); }
    standAt(wanted);
    startDive(wanted, true);
  } else if (welcomeWanted()) {
    phase = 'title';
    ui.title.hidden = false;
  } else {
    // Waved away, so walk in for them. Everything the Play button does, minus
    // the sound: no click happened, so there is no gesture to start an
    // AudioContext with and the browser would refuse. armSound waits for the
    // first one the player makes instead of starting silent for ever.
    enterFloor(false);
    easeCamera(CAMERA.beta, CAMERA.radius, 1.8, Math.PI / 2);
    if (input.IS_TOUCH) ui.touch.hidden = false;
    armSound();
    if (togetherSaved() === 'on') goTogether();
  }
}

boot().catch((err) => {
  console.error('[cloudnine]', err);
  ui.boot.hidden = false;
  say(t('boot.failed', err.message));
});

// ---------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------

function enterFloor(withSound = true) {
  phase = 'floor';
  ui.title.hidden = true;
  ui.pause.hidden = true;
  // And the corner comes back with it — menu, mute, fullscreen. It was handed
  // to the framed game rather than taken from the player; see updateDive.
  ui.hud.hidden = false;
  settleUntil = time + 1.4;
  easeCamera(CAMERA.beta, CAMERA.radius, 1.6);
  if (withSound) {
    sfx.unlock();
    sfx.startAmbience();
    sfx.startMusic().then(paintAudio);
    sfx.duckMusic(false);
  }
}

/**
 * Start the room's sound on the first gesture the player makes, whenever that
 * is. Only used when the welcome card was skipped: every other way in goes
 * through a button, and a button IS the gesture.
 *
 * Not wired unconditionally at boot, because a deliberate `enterFloor(false)`
 * elsewhere means what it says — a #play= link dives straight into a game, and
 * the arcade's music has no business starting over it.
 */
let soundArmed = false;
function armSound() {
  if (soundArmed) return;
  soundArmed = true;
  const events = ['pointerdown', 'keydown'];
  const go = () => {
    for (const event of events) window.removeEventListener(event, go);
    sfx.unlock();
    sfx.startAmbience();
    sfx.startMusic().then(paintAudio);
    sfx.duckMusic(false);
  };
  for (const event of events) window.addEventListener(event, go);
}

// What had the focus when the menu opened, so closing it can hand it back.
let pauseOpener = null;

function pause() {
  if (phase !== 'floor') return;
  phase = 'paused';
  input.clear();
  pauseOpener = document.activeElement;
  ui.pause.hidden = false;
  ui.prompt.hidden = true;
  ui.resume.focus();
  sfx.click();
}

function unpause() {
  if (phase !== 'paused') return;
  phase = 'floor';
  ui.pause.hidden = true;
  ui.games.hidden = true;
  pauseOpener?.focus?.();
  pauseOpener = null;
  sfx.click();
}

/** Put the gopher on a cabinet's mark, facing it, at a standstill. */
function standAt(cabinet) {
  standOn(cabinet.stand.x, cabinet.floor, cabinet.stand.z, cabinet.faceYaw);
}

function standOn(x, y, z, yaw) {
  gopher.pivot.position.set(x, y, z);
  platform = platformNear(x, z, y) || platform;
  paintPlatform();
  state.yaw = yaw;
  gopher.pivot.rotation.y = state.yaw;
  state.vx = state.vy = state.vz = 0;
  state.speed01 = 0;
  state.grounded = true;
  if (state.mode === 'fly') land(true);
}

// ---------------------------------------------------------------------------
// Zones: one sky at a time (room.js), changed at a gate or from the list
// ---------------------------------------------------------------------------

/** What the others are told, 1-4. */
const zoneNumber = () => ZONES.indexOf(currentZone()) + 1;

/** Everything that follows from which zone is showing. */
function showZone() {
  const zone = currentZone();
  camera.layerMask = cameraMask(zone);
  blockers = allBlockers.filter((b) => !b.zone || b.zone === zone).map((b) => b.box);
  mist = -1;
  weather(gopher.pivot.position);
  paintCount();
}

/** Behind the gopher at once, where easeCamera would swing round through scenery. */
function cameraBehind() {
  camera.alpha = Math.atan2(-Math.cos(state.yaw), -Math.sin(state.yaw));
  camera.beta = CAMERA.beta;
  camera.radius = CAMERA.radius;
  const p = gopher.pivot.position;
  cameraTarget.position.set(p.x, p.y + CAMERA.height, p.z);
  ease.until = 0;
}

/** Over the seam in the middle of a bridge (gates.js): the same stride, in another part of the sky. */
function cross({ zone, turn, carry }) {
  const p = gopher.pivot.position;
  carry(p);
  carry(cameraTarget.position);
  pets.carry(carry);
  const { vx, vz } = state;
  state.vx = vx * Math.cos(turn) + vz * Math.sin(turn);
  state.vz = vz * Math.cos(turn) - vx * Math.sin(turn);
  state.yaw += turn;
  gopher.pivot.rotation.y = state.yaw;
  camera.alpha -= turn;
  if (ease.alpha != null) ease.alpha -= turn;
  setZone(zone);
  showZone();
  quality.hold(2);
}

/** The zone's own air, and the white of the cloud between them the deeper in it you are. */
let mist = -1, evening = 0;
/** What the sky goes to while there are fireworks in it (rockets.js dusk()), and how much of its light is left. */
const EVENING = { air: [0.055, 0.075, 0.2], hemi: 0.34, sun: 0.22, glow: 0.75 };
const steady = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function weather(p, dt = Infinity) {
  // Only for whoever walks the planks: a flyer is going nowhere, and would see nothing but white.
  const goal = state.mode === 'walk' ? gates.mist(p) : 0;
  const now = mist < 0 ? goal : mist + Math.max(-2 * dt, Math.min(2 * dt, goal - mist));
  const dusk = currentZone() === ZONES[0] ? rockets?.dusk() ?? 0 : 0;
  if (now === mist && !dusk && !evening) return;
  mist = now;
  evening = dusk;
  // A burst lights the whole sky for a moment, but not for whoever asked for a quiet screen.
  const flash = steady ? 0 : rockets?.glare() ?? 0;
  const lit = (from, to) => from + (to - from) * dusk;
  const { air, hemi: light } = ZONE_LOOK[currentZone()];
  const toward = (from, to) => from + (to - from) * mist;
  const [r, g, b] = air.map((v, i) => toward(lit(v, EVENING.air[i]) + (dusk && rockets.flare[i] * flash * 0.09), MIST[i]));
  scene.fogColor.set(r, g, b);
  scene.clearColor.set(r, g, b, 1);
  hemi.diffuse.set(...light.map((v, i) => toward(v * lit(1, EVENING.hemi) + (dusk && rockets.flare[i] * flash * 0.5), 1)));
  hemi.groundColor.set(...SKY_LOOK.groundColour.map((v) => v * lit(1, EVENING.hemi)));
  sun.intensity = SKY_LOOK.sun * lit(1, EVENING.sun);
  scene.fogDensity = toward(SKY_LOOK.fog, 0.25);
  glow.intensity = lit(SKY_LOOK.glow, EVENING.glow) * (1 - mist);
}

/** Every game by zone, behind the menu: the way to one you know the name of, and into the archive. */
function paintGames() {
  ui.gamesList.replaceChildren(...ZONES.map((zone) => {
    const group = document.createElement('section');
    group.style.setProperty('--tint', ZONE_LOOK[zone].tint);
    const head = document.createElement('h2');
    head.textContent = t(`zone.${zone}`);
    group.append(head);
    for (const cabinet of cabinets.filter((c) => c.game && c.room !== 'welcome' && zoneOf(c.room) === zone)) {
      const button = document.createElement('button');
      button.type = 'button';
      const icon = document.createElement('img');
      icon.src = cabinet.game.icon;
      icon.alt = '';
      const words = document.createElement('span');
      words.textContent = cabinet.game.title;
      const modes = document.createElement('small');
      // A pair breaks between the two, never inside one.
      modes.append(...modeText(cabinet.game).split(/(?<= · )/).map((mode) => {
        const one = document.createElement('i');
        one.textContent = mode;
        return one;
      }));
      words.append(modes);
      button.append(icon, words);
      button.addEventListener('click', () => visit(cabinet));
      group.append(button);
    }
    return group;
  }));
}

function visit(cabinet) {
  if (state.seated) standFromSeat(true);
  unpause();
  if (zoneOf(cabinet.room) !== currentZone()) {
    setZone(zoneOf(cabinet.room));
    showZone();
  }
  standAt(cabinet);
  cameraBehind();
  quality.hold(2);
}

function openGames() {
  ui.pause.hidden = true;
  ui.games.hidden = false;
  $('games-back').focus();
  sfx.click();
}
function closeGames() {
  ui.games.hidden = true;
  ui.pause.hidden = false;
  $('all-games').focus();
  sfx.click();
}
$('all-games').addEventListener('click', openGames);
$('games-back').addEventListener('click', closeGames);

// ---------------------------------------------------------------------------
// The coin: camera to the glass, then the game
// ---------------------------------------------------------------------------

function startDive(cabinet, silent = false) {
  if (state.seated) standFromSeat(true);
  phase = 'diving';
  atMachine = cabinet;
  input.clear();
  ui.prompt.hidden = true;
  setLit(cabinet, true);
  if (!silent) {
    sfx.unlock();
    sfx.coin();
  }

  // The arc camera can express the destination exactly: put the target on the
  // glass and the camera one cabinet-length out along the machine's facing.
  camera.lockedTarget = null;
  camera.detachControl();
  camera.lowerRadiusLimit = null;
  camera.upperRadiusLimit = null;
  camera.lowerBetaLimit = 0.01;
  camera.upperBetaLimit = Math.PI - 0.01;

  // A dive sweeps the camera across half the sky in under a second; frames
  // spent on that are not a verdict on the GPU (quality.js, the governor).
  quality.hold(silent ? 1 : 2);
  dive = {
    t: 0,
    duration: silent ? 0.01 : 0.95,
    out: false,
    from: {
      alpha: camera.alpha,
      beta: camera.beta,
      radius: camera.radius,
      target: camera.target.clone(),
    },
    to: {
      alpha: cabinet.cameraAlpha,
      // Slightly below the screen's centre: a gopher looks UP at a cabinet.
      // A table says otherwise: there the player looks down at the playfield.
      beta: cabinet.cameraBeta ?? Math.PI / 2 + 0.16,
      radius: cabinet.cameraRadius,
      target: cabinet.screenPoint.clone(),
    },
  };
}

function startRise() {
  if (!atMachine) return;
  phase = 'rising';
  const cabinet = atMachine;
  quality.hold(2);
  // The rise ends EXACTLY where the follow rig in updateCamera() wants to be —
  // the gopher's position plus CAMERA.height, at CAMERA.beta and .radius — so
  // the handover at the end is a no-op rather than a second move. It used to
  // aim at CAMERA.height as an absolute world height, which on a cloud floating
  // 6–12 m up is a point under the floor: the camera sank toward it and the
  // rig then dragged it back up over 1.4 s, a visible drop and refocus.
  const p = gopher ? gopher.pivot.position : null;
  const home = new BABYLON.Vector3(
    p ? p.x : cabinet.stand.x,
    (p ? p.y : cabinet.floor) + CAMERA.height,
    p ? p.z : cabinet.stand.z,
  );
  dive = {
    t: 0,
    // A touch longer than the dive in: coming away is a breath out, and the
    // smoothstep below starts and lands at rest either way.
    duration: 1.0,
    out: true,
    from: {
      alpha: camera.alpha,
      beta: camera.beta,
      radius: camera.radius,
      target: camera.target.clone(),
    },
    to: {
      alpha: cabinet.cameraAlpha,
      beta: CAMERA.beta,
      radius: CAMERA.radius,
      target: home,
    },
  };
}

function updateDive(dt) {
  dive.t = Math.min(1, dive.t + dt / dive.duration);
  const k = smooth(dive.t);
  // The fourth argument is `cloneAlphaBetaRadius`, and it is not optional for
  // us: without it setTarget rebuilds alpha, beta and radius from the camera's
  // current position, so every frame would throw away the three values we set
  // on the next two lines and the dive would never arrive.
  camera.setTarget(BABYLON.Vector3.Lerp(dive.from.target, dive.to.target, k), false, false, true);
  camera.alpha = lerpAngle(dive.from.alpha, dive.to.alpha, k);
  camera.beta = dive.from.beta + (dive.to.beta - dive.from.beta) * k;
  camera.radius = dive.from.radius + (dive.to.radius - dive.from.radius) * k;

  if (dive.t < 1) return;
  const { out, to } = dive;
  dive = null; // consumed: see the note where it is declared

  if (!out) {
    phase = 'playing';
    sfx.boot();
    sfx.stopAmbience();
    sfx.duckMusic(true);
    // THE CORNER CHANGES OWNER HERE, AND THAT IS NOT THE SAME AS GOING AWAY.
    //
    // The hub's rule is that menu, mute and fullscreen are in the top right of
    // every cabinet, always, and this line hides all three — which reads like a
    // violation and is the opposite of one. A game framed here brings its OWN
    // corner cluster, drawn in its own colours, wired to its own audio and its
    // own pause; leaving ours on top would put two menu plates and two mutes in
    // one corner, and the top one would be the wrong one, silencing a room the
    // player cannot currently hear while the game they ARE hearing plays on.
    //
    // From the player's side nothing goes anywhere: the corner is continuously
    // present and always means the same thing, which is the entire point of the
    // rule. What changes is which document owns it, and that changes exactly
    // when the thing on screen changes. It is the same call the back-to-arcade pill
    // makes one file over — launcher.js offers it only to a game that turns out
    // to have no way out of its own, rather than stacking ours over theirs.
    //
    // enterFloor() is where the cluster comes back, and it comes back with the
    // HUD because it is part of it.
    ui.hud.hidden = true;
    ui.touch.hidden = true;
    pushSlug(atMachine.game.slug);
    launcher.open(atMachine);
  } else {
    // Give the camera its rig and its limits back. The rig is already where
    // the rise left it, so nothing should move on this frame.
    cameraTarget.position.copyFrom(to.target);
    camera.lockedTarget = cameraTarget;
    camera.lowerRadiusLimit = 2.4;
    camera.upperRadiusLimit = CAMERA.maxRadius;
    camera.lowerBetaLimit = 0.62;
    camera.upperBetaLimit = 2.6;
    camera.attachControl(ui.canvas, false); // noPreventDefault: see the rig above
    setLit(atMachine, false);
    atMachine = null;
    enterFloor();
    if (input.IS_TOUCH) ui.touch.hidden = false;
  }
}

/** Leave whatever machine is running and come back to the floor. */
async function stepAway() {
  if (phase !== 'playing') return;
  phase = 'rising';
  sfx.back();
  await launcher.close(render);
  sfx.unlock();
  sfx.startAmbience();
  startRise();
}

/**
 * The one way out of a game, wherever the request came from. It goes through
 * the history entry rather than straight to stepAway so the pill, Escape and
 * the back button all leave exactly the same trail.
 */
function leaveGame() {
  if (phase !== 'playing') return;
  if (history.state?.cloudnine) {
    dropSlug(); // popstate calls stepAway
    return;
  }
  // A deep link straight to #play=<slug> pushed nothing, so there is no entry
  // of ours to unwind and going back would leave the arcade altogether. Clear
  // the hash where it stands — or the URL keeps claiming a game while the
  // gopher is on the cloud, and a reload drops the player straight back in —
  // and then step away directly, since no popstate is coming to do it for us.
  dropSlug();
  stepAway();
}

// Published for the game inside the cabinet. Every game's own quit button
// calls this through exit.js, and it has to be this function rather than
// history.back(): the branch above is the whole point, and a deep link
// straight to #play=<slug> has no entry of ours to unwind.
window.arcadeLeave = leaveGame;

const launcher = createLauncher({
  engine,
  scene,
  canvas: ui.canvas,
  root: ui.cabinet,
  pill: ui.pill,
  onLeft: leaveGame,
});

// ---------------------------------------------------------------------------
// Walking, hopping, flying
// ---------------------------------------------------------------------------

/** Camera forward on the floor plane, from the orbit angle. */
const cameraForward = () => ({ x: -Math.cos(camera.alpha), z: -Math.sin(camera.alpha) });

function accelerateToward(tx, tz, maxDelta) {
  const dx = tx - state.vx;
  const dz = tz - state.vz;
  const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d < 1e-9) {
    state.vx = tx;
    state.vz = tz;
    return;
  }
  state.vx += (dx / d) * maxDelta;
  state.vz += (dz / d) * maxDelta;
}

function steer(dt, maxSpeed, accel, decel) {
  const axes = input.moveAxes();
  const fwd = cameraForward();
  // Right is (fwd.z, -fwd.x) in this handedness.
  const dirX = fwd.x * axes.y + fwd.z * axes.x;
  const dirZ = fwd.z * axes.y - fwd.x * axes.x;
  const len = Math.hypot(dirX, dirZ);
  const strength = Math.min(1, len);

  if (len > 1e-6) accelerateToward((dirX / len) * maxSpeed * strength, (dirZ / len) * maxSpeed * strength, accel * dt);
  else accelerateToward(0, 0, decel * dt);

  const pos = gopher.pivot.position;
  const fromX = pos.x;
  const fromZ = pos.z;
  pos.x += state.vx * dt;
  pos.z += state.vz * dt;
  return { fromX, fromZ };
}

/**
 * Circle against every blocker we are not already above, then the room. The
 * velocity component pointing into whatever we hit is removed, so sliding
 * along a row of cabinets feels like sliding rather than stopping dead.
 */
function collide(pos, fromX, fromZ) {
  for (const b of blockers) {
    if (pos.y >= b.top) continue; // above it: hop or fly over
    // Below the floor it stands on: a bench on the cloud deck is not in your
    // way while you are in the basement under it.
    if (pos.y < (b.base ?? 0) - 0.6) continue;
    const cx = clamp(pos.x, b.x - b.hx, b.x + b.hx);
    const cz = clamp(pos.z, b.z - b.hz, b.z + b.hz);
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= RADIUS * RADIUS) continue;

    let nx;
    let nz;
    if (d2 > 1e-9) {
      const d = Math.sqrt(d2);
      nx = dx / d;
      nz = dz / d;
      pos.x += nx * (RADIUS - d);
      pos.z += nz * (RADIUS - d);
    } else {
      // Dead inside the box: leave through the nearest face.
      const left = pos.x - (b.x - b.hx);
      const right = b.x + b.hx - pos.x;
      const behind = pos.z - (b.z - b.hz);
      const ahead = b.z + b.hz - pos.z;
      const m = Math.min(left, right, behind, ahead);
      if (m === left) { nx = -1; nz = 0; pos.x = b.x - b.hx - RADIUS; }
      else if (m === right) { nx = 1; nz = 0; pos.x = b.x + b.hx + RADIUS; }
      else if (m === behind) { nx = 0; nz = -1; pos.z = b.z - b.hz - RADIUS; }
      else { nx = 0; nz = 1; pos.z = b.z + b.hz + RADIUS; }
    }
    const into = state.vx * nx + state.vz * nz;
    if (into < 0) {
      state.vx -= nx * into;
      state.vz -= nz * into;
    }
  }

  confine(pos, fromX, fromZ);
}

/**
 * Keep the gopher inside the sky. One box now, where the building needed a
 * union of nine: the only thing out here to be stopped by is the edge of the
 * world, and it stops you softly on whichever axis you crossed so flying
 * along the boundary slides rather than sticks.
 */
function confine(pos, fromX, fromZ) {
  if (insideSky(pos.x, pos.y, pos.z)) return;
  if (insideSky(fromX, pos.y, pos.z)) {
    pos.x = fromX;
    state.vx = 0;
    return;
  }
  if (insideSky(pos.x, pos.y, fromZ)) {
    pos.z = fromZ;
    state.vz = 0;
    return;
  }
  pos.x = fromX;
  pos.z = fromZ;
  state.vx = 0;
  state.vz = 0;
}

function faceTravel(dt, minSpeed) {
  const speed = Math.hypot(state.vx, state.vz);
  const previous = state.yaw;
  if (speed > minSpeed) state.yaw = lerpAngle(state.yaw, Math.atan2(state.vx, state.vz), 1 - Math.exp(-TURN_RATE * dt));
  state.yawRate = damp(state.yawRate, wrapAngle(state.yaw - previous) / dt, 10, dt);
  gopher.pivot.rotation.y = state.yaw;
  return speed;
}

function takeOff() {
  state.mode = 'fly';
  state.grounded = false;
  state.vy = Math.max(state.vy, TAKEOFF_BOOST);
  gopher.use('fly');
  gopher.squash();
  sfx.takeoff();
  easeCamera(1.42, 6.2, 2.4);
}

function land(silent = false) {
  state.mode = 'walk';
  state.grounded = true;
  state.vy = 0;
  state.vertical01 = 0;
  const under = groundAt(gopher.pivot.position.x, gopher.pivot.position.z, gopher.pivot.position.y);
  if (under !== -Infinity) gopher.pivot.position.y = under;
  falling = 0;
  gopher.use('walk');
  gopher.squash();
  easeCamera(CAMERA.beta, CAMERA.radius, 1.8);
  if (!silent) sfx.land();
}

function updateWalk(dt) {
  const { fromX, fromZ } = steer(dt, WALK_SPEED * (input.sprintHeld() ? SPRINT : 1), ACCEL, DECEL);
  const pos = gopher.pivot.position;
  collide(pos, fromX, fromZ);

  if (input.tookHop()) {
    if (state.grounded) {
      state.vy = JUMP;
      state.grounded = false;
      gopher.squash();
      sfx.hop();
    } else {
      takeOff();
      return;
    }
  }

  const ground = groundAt(pos.x, pos.z, pos.y);
  if (state.grounded && ground === -Infinity) state.grounded = false;

  if (!state.grounded) {
    state.vy -= GRAVITY * dt;
    pos.y += state.vy * dt;
    if (ground !== -Infinity && pos.y <= ground) {
      pos.y = ground;
      state.vy = 0;
      state.grounded = true;
      falling = 0;
      gopher.squash();
      sfx.land();
    } else if (state.vy < 0) {
      // Walked off a cloud. Fall for a beat so it registers as a mistake,
      // then the cloud comes and you are flying — never a death, never a
      // reset, because this is a launcher and you should not be able to get
      // stuck in one.
      falling += dt;
      if (falling >= CATCH_AFTER) {
        takeOff();
        return;
      }
    }
  } else {
    falling = 0;
  }

  const speed = faceTravel(dt, 0.3);
  state.speed01 = clamp(speed / WALK_SPEED, 0, 1.75);

  // Footsteps come off the run cycle rather than a timer, so they land with
  // the feet at any speed.
  if (state.grounded && state.speed01 > 0.12) {
    stepPhase += dt * (3 + 4 * state.speed01);
    if (stepPhase >= 1) {
      stepPhase -= 1;
      sfx.step();
    }
  } else {
    stepPhase = 0.6;
  }
}

function updateFly(dt) {
  input.tookHop(); // Space means "rise" up here; swallow the edge
  const { fromX, fromZ } = steer(dt, FLY_SPEED, FLY_ACCEL, FLY_DECEL);
  const pos = gopher.pivot.position;

  const up = input.isDown('Space') || input.isDown('pad:hop');
  const down = input.sprintHeld();
  state.vy = damp(state.vy, up && !down ? ASCEND : down && !up ? -DESCEND : 0, VERTICAL_RATE, dt);

  // No lids up here. The only limit is the top of the sky.
  pos.y += state.vy * dt;
  if (pos.y > SKY.y[1]) {
    pos.y = SKY.y[1];
    state.vy = Math.min(state.vy, 0);
  }

  collide(pos, fromX, fromZ);
  const speed = faceTravel(dt, 0.3);
  state.speed01 = clamp(speed / FLY_SPEED, 0, 1);
  state.vertical01 = clamp(state.vy / ASCEND, -1, 1);

  const under = groundAt(pos.x, pos.z, pos.y);
  if (under !== -Infinity && pos.y <= under) land();
  if (pos.y < SKY.y[0] + 0.5) {
    // Nothing down here but sky. Stop the descent rather than let the world
    // run out underneath somebody enjoying themselves.
    pos.y = SKY.y[0] + 0.5;
    state.vy = Math.max(state.vy, 0);
  }
}

// ---------------------------------------------------------------------------
// What the gopher is standing in front of
// ---------------------------------------------------------------------------

function findNear() {
  if (state.mode !== 'walk' || !state.grounded) return null;
  const pos = gopher.pivot.position;
  let best = null;
  let bestDistance = REACH;
  for (const cabinet of cabinets) {
    // Islands of other zones, and other storeys, share the ground plan.
    if (!cabinet.game || zoneOf(cabinet.room) !== currentZone() || Math.abs(pos.y - cabinet.floor) > 1) continue;
    const d = Math.hypot(pos.x - cabinet.stand.x, pos.z - cabinet.stand.z);
    if (d < bestDistance) {
      bestDistance = d;
      best = cabinet;
    }
  }
  return best;
}

/**
 * The callout's two lines, written only when they change. updatePrompt runs
 * every frame the gopher is on the floor, and rewriting the same innerHTML
 * sixty times a second is DOM work for nothing; a language switch clears the
 * cache (see `arcade:lang` below) so the next frame writes the new words.
 */
let promptTitleNow = null;
let promptCueNow = null;
function setPrompt(title, cueHtml) {
  ui.prompt.hidden = false;
  if (title !== promptTitleNow) ui.promptTitle.textContent = promptTitleNow = title;
  if (cueHtml !== promptCueNow) ui.promptCue.innerHTML = promptCueNow = cueHtml;
}
/** "tap <kbd>SPILL</kbd>" on a touch screen, "<kbd>E</kbd> spill" with keys. */
const cue = (action, words) => (input.IS_TOUCH ? t('cue.tap', t(`glyph.${action}`)) : `<kbd>E</kbd> ${words}`);

function updatePrompt(dt) {
  if (state.seated) {
    near = null; nearParents = nearPets = nearCustomization = nearMailbox = nearRockets = false; nearSeat = nearDispenser = null;
    gopher.setReach(0, dt);
    setPrompt(
      t(sitMotion ? 'prompt.sitting' : standMotion ? 'prompt.standing' : 'prompt.resting'),
      standMotion || sitMotion ? '' : input.IS_TOUCH ? t('cue.standTouch', t('glyph.stand')) : t('cue.standKeys'),
    );
    input.setAction('stand'); return;
  }
  const p = gopher.pivot.position;
  const on = state.mode === 'walk' && state.grounded;
  // The landings stand on the main island's coordinates, so its furniture is only near somebody on it.
  const home = on && currentZone() === 'together';
  nearParents = home && parentsSign.inReach(p);
  nearSeat = on ? seatNear(p, currentZone()) : null;
  nearPets = home && pets.inReach(p);
  nearCustomization = home && customizationStation.inReach(p);
  nearMailbox = home && mailbox.inReach(p);
  nearDispenser = on ? dispensers.near(p) : null;
  nearRockets = home && rockets.inReach(p);
  const previous = near;
  near = findNear();
  if (previous && previous !== near) setLit(previous, false);
  if (near) setLit(near, true);
  gopher.setReach(near ? 1 : 0, dt);

  // Standing still at a machine, the gopher turns to face it. Without this it
  // keeps whatever heading it arrived on and ends up reaching for a coin slot
  // over its shoulder.
  if (near && state.speed01 < 0.2) {
    state.yaw = lerpAngle(state.yaw, near.faceYaw, 1 - Math.exp(-7 * dt));
    gopher.pivot.rotation.y = state.yaw;
  }

  // There is no way out of the sky, on purpose. A ring on the welcome cloud
  // used to close an INSTALLED arcade, and it worked once per launch at best:
  // a browser only lets a page close a window whose session history holds a
  // single entry, and playing any machine pushes a #play entry that going back
  // never removes — so from the first game onward window.close() was refused
  // for the rest of the session, and on iOS it is refused from the start. A
  // way out that works for the first thirty seconds is worse than none, so
  // the arcade closes the way every installed app does: from the system. The
  // games keep their own quit (exit.js), which hands them back to the sky.
  if (near) {
    setPrompt(near.game.title, cue('play', t('cue.play')));
  } else if (nearPets) {
    setPrompt(t('prompt.pets'), cue('pets', t('cue.pets')));
  } else if (nearCustomization) {
    setPrompt(t('prompt.dress'), cue('dress', t('cue.dress')));
  } else if (nearParents) {
    setPrompt(t('prompt.parents'), cue('read', t('cue.read')));
  } else if (nearMailbox) {
    // The flag is up for a reason, and the prompt says the reason out loud
    // rather than making the player work out what changed about the model.
    const mail = letter.hasUnread();
    setPrompt(
      t(mail ? 'prompt.mailboxAnswer' : 'prompt.mailbox'),
      input.IS_TOUCH
        ? `${t('cue.tap', t('glyph.write'))}${mail ? t('cue.toRead') : ''}`
        : `<kbd>E</kbd> ${t(mail ? 'cue.readAnswer' : 'cue.write')}`,
    );
  } else if (nearDispenser) {
    setPrompt(t('prompt.take', nearDispenser.spec.title), cue('take', t('cue.take')));
  } else if (nearRockets && !watchingRockets) { // the sky is what to look at while it burns; E still sends up the next
    // An empty pad still says what it is, and that more are coming.
    setPrompt(t('prompt.rockets'), rockets.loaded() ? cue('launch', t('cue.launch')) : t('cue.reloading'));
  } else if (nearSeat) {
    setPrompt(t(`seat.${nearSeat.key}`), cue('sit', t('cue.sit')));
  } else {
    ui.prompt.hidden = true;
  }

  // The one button under UP says what the gopher can actually do from here.
  // Being at a machine beats everything, because it is the point of the place;
  // otherwise the air means sink and the ground means run.
  input.setAction(near ? 'play' : nearPets ? 'pets' : nearCustomization ? 'dress' : nearParents ? 'read' : nearMailbox ? 'write' : nearDispenser ? 'take' : nearRockets ? 'launch' : nearSeat ? 'sit' : state.mode === 'fly' ? 'descend' : 'run');
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------

/** True while a finger or the mouse is dragging the orbit: then it is theirs. */
let dragging = false;
scene.onPointerObservable.add((info) => {
  if (info.type === BABYLON.PointerEventTypes.POINTERDOWN) dragging = true;
  else if (info.type === BABYLON.PointerEventTypes.POINTERUP) dragging = false;
});

let onBridge = false;
function updateCamera(dt) {
  if (phase === 'pets') {
    // The gopher and whoever stands beside it, in the middle of the pane.
    const over = pets.pose(dt, time), { stand, yaw } = pets;
    cameraTarget.position.set(stand.x + Math.cos(yaw) * over, .72, stand.z - Math.sin(yaw) * over);
    camera.radius = Math.max(3.1, (.5 + over * 1.1) / (Math.tan(camera.fov / 2) * outfitAspect));
    return;
  }
  if (phase === 'reading' || phase === 'writing' || phase === 'taking') return;
  // While a coin is in the machine the camera belongs to updateDive, and two
  // things writing alpha in one frame is a fight neither wins.
  if (phase === 'customizing') {
    // Back off far enough that a gopher's width fits across the preview pane,
    // whatever shape the dialog left it — a tall column beside the drawer, or
    // a short band above it on a phone. fitOutfitPreview measures the pane;
    // guessing the split a second time here is how the two used to disagree.
    camera.radius = Math.max(2.8, .50 / (Math.tan(camera.fov / 2) * outfitAspect));
    return;
  }
  if (phase === 'diving' || phase === 'playing' || phase === 'rising') return;

  const look = input.lookState();
  if (look.x || look.y) {
    camera.alpha -= look.x * dt;
    camera.beta = clamp(camera.beta - look.y * dt, camera.lowerBetaLimit, camera.upperBetaLimit);
  }

  if (phase === 'title') {
    // A slow drift around the middle of the room while the title is up.
    camera.alpha += dt * 0.055;
    cameraTarget.position.x = damp(cameraTarget.position.x, 0, 2, dt);
    cameraTarget.position.y = damp(cameraTarget.position.y, 1.7, 2, dt);
    cameraTarget.position.z = damp(cameraTarget.position.z, 0, 2, dt);
    camera.radius = damp(camera.radius, CAMERA.titleRadius, 2, dt);
    camera.beta = damp(camera.beta, CAMERA.titleBeta, 2, dt);
    return;
  }

  const p = gopher.pivot.position;
  // Right after walking in, the rig eases from the wide title shot to the
  // gopher's shoulder instead of snapping.
  const rate = time < settleUntil ? 3 : 14;
  cameraTarget.position.x = damp(cameraTarget.position.x, p.x, rate, dt);
  cameraTarget.position.z = damp(cameraTarget.position.z, p.z, rate, dt);
  lookLift = damp(lookLift, watchingRockets ? ROCKET_VIEW.lift : 0, 2.5, dt);
  cameraTarget.position.y = damp(cameraTarget.position.y, p.y + CAMERA.height + lookLift, Math.min(rate, 8), dt);

  // On a bridge: low and close enough to follow through the portal instead of
  // over it, and lined up with the planks whichever way you are looking.
  const bridge = gates.along(p, onBridge);
  if (bridge && !dragging) {
    camera.beta = damp(camera.beta, 1.43, 4, dt);
    camera.radius = damp(camera.radius, 3.9, 4, dt);
    const ahead = -Math.PI / 2 - bridge.yaw;
    const back = Math.cos(camera.alpha - ahead) < 0;
    if (bridge.past > 0) camera.alpha = lerpAngle(camera.alpha, ahead + (back ? Math.PI : 0), 1 - Math.exp(-2.5 * dt));
  } else if (onBridge && !bridge) easeCamera(CAMERA.beta, CAMERA.radius, 1.8);
  onBridge = !!bridge;

  // Drift toward the framing this activity wants, unless the player is
  // dragging the camera themselves — then it is theirs.
  if (time < ease.until && !dragging && !bridge) {
    camera.radius = damp(camera.radius, ease.radius, 2.5, dt);
    camera.beta = damp(camera.beta, ease.beta, 2.5, dt);
    if (ease.alpha != null) camera.alpha = lerpAngle(camera.alpha, ease.alpha, 1 - Math.exp(-2.5 * dt));
  }
}

/**
 * Which platform the gopher is over. Only the HUD cares now — there are no
 * per-room camera distances or lighting presets left to switch, which is most
 * of what deleting the walls bought.
 */
function updatePlatform() {
  const found = platformNear(gopher.pivot.position.x, gopher.pivot.position.z, gopher.pivot.position.y);
  if (found !== platform) {
    platform = found;
    paintPlatform();
  }
}

/** The HUD's "where am I", in the current language: room.js keeps the ids. */
function paintPlatform() {
  ui.hudRoom.textContent = t(platform ? `platform.${platform.label ?? platform.id}` : 'platform.open');
}

/** "Spill sammen · 6 spill", counting the machines that actually got a game. */
function paintCount() {
  const zone = currentZone();
  ui.hudCount.textContent = t('hud.count', t(`zone.${zone}`), new Set(cabinets.filter((c) => c.game && zoneOf(c.room) === zone).map((c) => c.game)).size);
}

/** Who else is here, under it. Only while with others: alone, there is nothing to say. */
function paintFolk() {
  const on = meeting.status !== 'off';
  ui.hudFolk.hidden = !on;
  const words = on ? t(`folk.${meeting.status}`, meeting.crowd?.folk.size ?? 0) : '';
  if (ui.hudFolk.textContent !== words) ui.hudFolk.textContent = words;
}

/**
 * The sky, applied once at boot: what is the same weather everywhere. The
 * haze and the light from above change with the zone (weather).
 */
function dressTheSky() {
  hemi.intensity = SKY_LOOK.hemi;
  hemi.groundColor = BABYLON.Color3.FromArray(SKY_LOOK.groundColour);
  sun.intensity = SKY_LOOK.sun;
}

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------

let animateWorld = () => {};

function render() {
  const dt = Math.min(engine.getDeltaTime() / 1000, MAX_DT);
  if (dt > 0) {
    time += dt;
    input.pollGamepad();

    if (input.tookPause()) {
      if (phase === 'floor') pause();
      else if (phase === 'paused') { if (ui.games.hidden) unpause(); else closeGames(); }
      else if (phase === 'customizing') closeCustomization();
      else if (phase === 'pets') pets.close();
      else if (phase === 'reading') closeParents();
      else if (phase === 'writing') closeMailbox();
      else if (phase === 'taking') closeTakeaway();
    }

    if (phase === 'floor') {
      const wasSeatMoving = !!(standMotion || sitMotion);
      if (sitMotion) updateSitMotion(dt);
      else if (standMotion) updateStandMotion(dt);
      else if (!state.seated) {
        if (state.mode === 'fly') updateFly(dt);
        else updateWalk(dt);
        if (state.mode === 'walk') gates.rail(gopher.pivot.position);
        // Not before the mist has closed, for somebody who landed here from the air.
        const over = state.mode === 'walk' && mist > 0.9 && gates.crossing(gopher.pivot.position);
        if (over) cross(over);
      }
      updatePlatform();
      updatePrompt(dt);
      // Read the coin edge unconditionally, even with nothing in reach. Guarding
      // the read behind `near` short-circuits it, which banks the press: hit E in
      // the middle of the room and the next machine you walk up to would start
      // by itself.
      // One read of the coin edge, wherever the gopher is standing: guarding
      // it behind `near` short-circuits and banks the press for later.
      const coin = input.tookCoin();
      if (wasSeatMoving) {
        input.tookHop();
      } else if (state.seated) {
        const move = input.moveAxes(), hop = input.tookHop();
        if (coin || hop || Math.hypot(move.x, move.y) > .2) standFromSeat();
      } else if (near && coin) startDive(near);
      else if (nearPets && coin) openPets();
      else if (nearCustomization && coin) openCustomization();
      else if (nearParents && coin) openParents();
      else if (nearMailbox && coin) openMailbox();
      else if (nearDispenser && coin) openTakeaway(nearDispenser);
      else if (nearRockets && coin) { if (rockets.launch()) watchRockets(); }
      else if (nearSeat && coin) sitOnSeat(nearSeat);
      // Other machines carry across the sky from the platforms that have
      // them; the quiet cloud is supposed to be quiet.
      if (platform?.id !== 'calm') sfx.tickAmbience(dt);
      // Walking off, or the last burst fading, hands the camera back.
      if (watchingRockets && (!nearRockets || !rockets.busy())) {
        watchingRockets = false;
        easeCamera(CAMERA.beta, CAMERA.radius, 1.6);
      }
    } else if (phase === 'diving' || phase === 'rising') {
      if (dive) updateDive(dt);
    } else {
      input.tookCoin();
      input.tookHop();
      if (phase === 'paused') sfx.tickAmbience(dt);
    }

    updateCamera(dt);
    weather(gopher.pivot.position, dt);
    gates.animate(scene.fogDensity, camera.globalPosition);
    if (gopher) gopher.animate(time, dt, state);
    animateCabinets(cabinets, near, time);
    animateWorld(dt);
    rockets?.animate(dt);
    folk?.animate(meeting.crowd, time, dt, phase === 'floor', ZONES.indexOf(currentZone()) + 1);
    if (phase === 'floor') pets?.animate(dt, time, gopher?.pivot.position, state, groundAt, blockers);
    // Inside a game the sky is not drawn at all; anywhere else, the shadow
    // map goes where the gopher is, nudged toward what the camera faces.
    // (cameraForward() inlined: it returns a fresh object, and this is every frame.)
    if (gopher && phase !== 'playing') {
      const p = gopher.pivot.position;
      followShadow(p.x - Math.cos(camera.alpha) * SHADOW.lead, p.y, p.z - Math.sin(camera.alpha) * SHADOW.lead);
    }
  }
  scene.render();
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

input.attachKeyboard(window);
if (input.attachTouch(ui.touch)) ui.touch.hidden = phase !== 'floor';

// Tell the card which machine it is on. Both hints ship hidden, so the wrong
// one can never be the one that shows if this line is ever moved or removed.
$(input.IS_TOUCH ? 'hint-touch' : 'hint-keys').hidden = false;

/**
 * Whether the welcome card is shown at all. Its own key, in the family the
 * rest of the arcade's settings already use, and wrapped like all of them:
 * private mode throws on the getter, and a player who cannot store a
 * preference should still get an arcade rather than a blank screen. Defaulting
 * to `true` on failure is the right way to be wrong — a card that comes back
 * is a mild annoyance, a floor nobody asked for is a launcher behaving oddly.
 */
function welcomeWanted() {
  try {
    return localStorage.getItem(WELCOME_KEY) !== 'off';
  } catch {
    return true;
  }
}
function rememberWelcome(on) {
  try {
    localStorage.setItem(WELCOME_KEY, on ? 'on' : 'off');
  } catch {
    // Nothing to do and nothing worth saying: the card simply returns.
  }
}

// The card's own shortcut is offered only to an installed arcade — see the
// comment on the button. exit.js answers "installed" for the whole hub and
// answers it properly, `navigator.standalone` included, which is the iOS
// signal that matches no display-mode query. Missing means the file failed to
// load, and then we do not ask: the pause menu still holds the same setting.
ui.skipWelcome = $('skip-welcome');
try {
  if (window.ArcadeExit?.standalone() === true) {
    ui.skipWelcome.setAttribute('aria-pressed', String(!welcomeWanted()));
    ui.skipWelcome.hidden = false;
  }
} catch {
  /* not installed, or no exit.js: leave it hidden */
}

ui.skipWelcome.addEventListener('click', () => {
  const skip = ui.skipWelcome.getAttribute('aria-pressed') !== 'true';
  ui.skipWelcome.setAttribute('aria-pressed', String(skip));
  rememberWelcome(!skip);
  paintToggle(ui.welcome, 'welcome.label', !skip);
  sfx.unlock();
  sfx.click();
});

// ---------------------------------------------------------------------------
// With others (js/meet.js, js/crowd.js, js/folk.js)
//
// A switch on the welcome card, on until somebody turns it off, and the same
// one in the menu. Nothing is sent before the way in is pressed. Somebody who
// has waved the card away never sees the notice above it, so they are with
// others only if they have gone in that way before; a #play= link is a link to
// a machine and brings nobody. Pausing pauses only you.
// ---------------------------------------------------------------------------
const TOGETHER_KEY = 'arcade.together.v1';
function togetherSaved() {
  try { return localStorage.getItem(TOGETHER_KEY); } catch { return null; }
}
function rememberTogether(on) {
  try { localStorage.setItem(TOGETHER_KEY, on ? 'on' : 'off'); } catch { /* on again next time */ }
}

const wornNow = () => Object.entries(gopher.getAccessories()).filter(([, on]) => on).map(([id]) => id);

/** Load what draws the others, once, and knock. Failing to draw them must not cost anybody the arcade. */
let folkLoading = null;
function goTogether() {
  look.worn = wornNow();
  folkLoading ??= createFolk(scene, quality.settings().shadows ? shadows : null, $('folk')).then((made) => { folk = made; quality.shade(scene); });
  folkLoading.catch((err) => { console.warn('[cloudnine] the others cannot be drawn', err); folkLoading = null; });
  meeting.join();
}
function setTogether(on) {
  rememberTogether(on);
  if (on) goTogether(); else meeting.leave();
  paintTogether();
}
function paintTogether() {
  paintToggle($('together'), 'together.label', meeting.status !== 'off');
  paintFolk();
}
setInterval(paintFolk, 1000);

/** The switch on the card only says what the way in will do. */
const others = $('with-others');
function paintOthers(on) {
  others.setAttribute('aria-checked', String(on));
  // Kept in place when it is off, so the button under it does not jump.
  $('others-note').style.visibility = on ? '' : 'hidden';
}
paintOthers(togetherSaved() !== 'off');
others.addEventListener('click', () => {
  paintOthers(others.getAttribute('aria-checked') !== 'true');
  sfx.unlock();
  sfx.click();
});
$('together').addEventListener('click', () => {
  sfx.click();
  setTogether(meeting.status === 'off');
});

/** What the others call you: rolled the first time, kept here. An empty field is not a name, so the last one comes back. */
const nameFields = document.querySelectorAll('.name-field'); // the welcome card's and the menu's
function setName(name) {
  look.name = clean(name) || look.name;
  saveName(look.name);
  meeting.crowd?.relook({ name: look.name });
  for (const field of nameFields) field.value = look.name;
}
setName(savedName() || roll(getLang()));
for (const field of nameFields) {
  field.addEventListener('change', () => setName(field.value));
  // iOS slides the page up for its keyboard and does not always slide it back.
  field.addEventListener('blur', () => scrollTo(0, 0));
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.stopPropagation(); // Escape leaves the field, not the menu around it
    field.blur();
  });
}
for (const die of document.querySelectorAll('.name-die')) {
  die.addEventListener('click', () => { setName(roll(getLang(), look.name)); sfx.click(); });
}

ui.walkIn.addEventListener('click', () => {
  // iOS leaves a field focused when a button is tapped, so its change event has not come yet.
  setName($('title-name').value);
  $('title-name').blur();
  setTogether(others.getAttribute('aria-checked') === 'true');
  walkIn();
});

function walkIn() {
  sfx.unlock();
  sfx.click();
  enterFloor();
  // The title shot has been drifting for however long the player watched it,
  // and movement is relative to the camera — so hand them a camera that is
  // behind the gopher and looking into the room, or "forward" is sideways.
  easeCamera(CAMERA.beta, CAMERA.radius, 1.8, Math.PI / 2);
  if (input.IS_TOUCH) ui.touch.hidden = false;
}

ui.resume.addEventListener('click', unpause);

// The menu plate, which was the pause button. It still pauses on its way in,
// because the arcade IS yours to pause — nobody else is walking this floor —
// but what it opens is a menu and it is named for that now.
ui.menuBtn.addEventListener('click', () => (phase === 'paused' ? unpause() : pause()));

/** Reads as a label plus a state, and says so to a screen reader. `label` is a key. */
const paintToggle = (el, label, on) => {
  el.textContent = t('toggle', t(label), on);
  el.setAttribute('aria-pressed', String(on));
};

/** One dial: the thumb, the track's own fill, and the number beside the label. */
const paintDial = (slider, out, level) => {
  const pct = Math.round(level * 100);
  slider.value = String(pct);
  // The track paints itself from this: mint up to the thumb, dark after it. A
  // bare range shows the value only by where the thumb is sitting.
  slider.style.setProperty('--fill', `${pct}%`);
  out.textContent = `${pct}%`;
};

const paintAudio = () => {
  const muted = sfx.isMuted();
  paintDial(ui.volMusic, ui.volMusicVal, sfx.musicLevel());
  paintDial(ui.volSfx, ui.volSfxVal, sfx.sfxLevel());

  // aria-pressed carries the mute and the CSS draws the slash off it, so the
  // engraving and the announcement come from one write. The board dims and says
  // why, because two faders that do nothing are otherwise a mystery.
  ui.muteBtn.setAttribute('aria-pressed', String(muted));
  const muteWords = t(muted ? 'unmute' : 'mute');
  ui.muteBtn.setAttribute('aria-label', muteWords);
  ui.muteBtn.title = muteWords;
  ui.soundBoard.classList.toggle('muted', muted);
  ui.soundMuted.hidden = !muted;

  // The theme could not be fetched or decoded. Saying so beats a fader that
  // claims to be up over silence. A stale worker serving a build that asks for
  // a file since renamed lands exactly here.
  const haveTheme = sfx.isMusicAvailable();
  ui.volMusic.disabled = !haveTheme;
  ui.soundNote.textContent = t(haveTheme ? 'sound.note' : 'sound.noTheme');
};
paintAudio();

// The setting itself, which every player has whether or not the card offered
// them the shortcut. Both controls write the same key, so they paint each
// other: turning the card back on here unticks the box over there.
ui.welcome = $('welcome');
paintToggle(ui.welcome, 'welcome.label', welcomeWanted());
ui.welcome.addEventListener('click', () => {
  const on = ui.welcome.getAttribute('aria-pressed') !== 'true';
  rememberWelcome(on);
  paintToggle(ui.welcome, 'welcome.label', on);
  ui.skipWelcome.setAttribute('aria-pressed', String(!on));
  sfx.unlock();
  sfx.click();
});

/**
 * MUTE, AND IT IS A LIVE CONTROL. One press, wherever the player is: no panel
 * opens, nothing pauses, the focus does not move and the gopher does not stop.
 * Somebody silencing the room because a person walked in must not have to leave
 * the floor to do it — that is the difference between this plate and the one
 * next to it, and it is why the cutoff is a master gain rather than two levels
 * set to zero: unmuting gives back the exact mix.
 *
 * No unlock() here. Where the welcome card was skipped the AudioContext is
 * waiting on the player's first gesture anyway (see armSound), and this press
 * is one; everywhere else the way onto the floor already went through a button.
 * Asking a browser for audio in order to turn audio off would be a strange
 * thing to do.
 */
ui.muteBtn.addEventListener('click', () => {
  sfx.setMuted(!sfx.isMuted());
  paintAudio();
  if (!sfx.isMuted()) sfx.click(); // the room answering, so the press is felt
});

/**
 * A dial follows the thumb on `input` — every step, so the level is what you
 * can hear while you are still dragging — and auditions on `change`, once, when
 * the player lets go. A coin per pixel would be a rattle.
 *
 * Both write through js/audio.js, which lifts the mute for them: a fader
 * silently cancelled by the plate in the corner is worse than no fader.
 */
const dial = (slider, apply) => {
  slider.addEventListener('input', () => {
    sfx.unlock();
    apply(Number(slider.value) / 100);
    paintAudio();
  });
};

dial(ui.volMusic, (level) => {
  sfx.setMusicLevel(level);
  // The tune is its own audition, so it only has to be running. startMusic is
  // a no-op once it is, and paints again when it turns out the file is missing.
  if (level > 0) sfx.startMusic().then(paintAudio);
});

dial(ui.volSfx, (level) => sfx.setSfxLevel(level));

// The effects row has nothing playing to judge it by, so it makes a noise of
// its own. On 'change', and through the same click the menus use — a one-shot
// straight into WebAudio with no simulation-clock throttle in front of it,
// which is the trap that leaves other games' auditions firing once a session.
ui.volSfx.addEventListener('change', () => {
  if (sfx.sfxLevel() > 0) sfx.click();
});

/* How hard the sky pushes is no longer a switch here: quality.js finds it by
 * watching the frame rate (since 2026-11-29), so the pause menu has nothing
 * to offer about it. Stats below still show what it settled on. */

/** The stats readout's switch (quality.js owns the readout itself). */
const paintStats = () => {
  const on = quality.statsShown();
  ui.stats.textContent = t('toggle', t('stats.label'), on) + (quality.statsForced() ? t('fromLink') : '');
  ui.stats.setAttribute('aria-pressed', String(on));
};
paintStats();

ui.stats.addEventListener('click', () => {
  quality.showStats(!quality.statsShown());
  paintStats();
  sfx.click();
});

/**
 * THE LANGUAGE, on the welcome card and in this menu. A press repaints words
 * and nothing else: the menu stays open, the sky stays paused, a run is never
 * restarted (hub §2). The static page repaints itself inside setLang; what is
 * left is everything this file wrote at runtime, which is the list below. The
 * signs and cabinet screens in the sky redraw their own lettering off the same
 * event, once each (signs.js, cabinets.js).
 */
bindLangButtons(() => {
  sfx.unlock();
  sfx.click();
});
document.addEventListener('arcade:lang', () => {
  paintAudio();
  paintStats();
  paintToggle(ui.welcome, 'welcome.label', welcomeWanted());
  // The callout writes only on change, so forget what it last wrote and the
  // next floor frame says it again in the new words.
  promptTitleNow = promptCueNow = null;
  paintOutfitWords();
  if (!gopher) return; // still booting: boot() paints these once it is done
  paintPlatform();
  paintCount();
  paintGames();
  paintOutfit();
  paintTogether();
});

// The hash is the source of truth, so back / Escape / the pill all agree.
window.addEventListener('popstate', () => {
  if (!hashSlug() && phase === 'playing') stepAway();
});

/**
 * Escape out of a running game cannot come through the render loop, because
 * the loop is stopped while the game has the machine. It also only arrives at
 * all when this page rather than the iframe has focus — which is exactly why
 * the back-to-arcade pill exists. The key is the shortcut; the pill is the way out.
 */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && phase === 'playing') leaveGame();
});

// A tab that goes away mid-run should not keep humming.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    input.clear();
    sfx.stopAmbience();
    sfx.duckMusic(true);
  } else if (phase === 'floor' || phase === 'paused') {
    sfx.startAmbience();
    sfx.duckMusic(false);
  }
});

// ---------------------------------------------------------------------------
// Installable in its own right. The launcher's worker already covers this
// directory, but only once you have been to the launcher — arriving here
// directly left the page uncontrolled, and an uncontrolled page cannot be
// installed however good its manifest is. screen.js registers that same
// worker rather than a second one; see its header.
// ---------------------------------------------------------------------------
registerWorker();

/* ---------------------------------------------------------------------------
 * The tap that opens a panel must not also press a button inside it.
 *
 * The touch action button fires on `pointerdown`, because it is a HOLD for run
 * and descend and only a tap for E. So by the time the finger lifts, the panel
 * is already open underneath it — and iOS then synthesises a `click` at that
 * same coordinate, which `preventDefault()` on pointerdown does not reliably
 * suppress. Whatever is now under the thumb gets pressed.
 *
 * It showed up as the dresser opening and shutting in one tap, and only the
 * dresser: it is the one panel that is `100vw × 100dvh`, so "Wear this look"
 * sits on the screen's bottom edge exactly where the action button is. Pets and
 * the parents sign are 96vw × 92dvh and were saved by their own margins, which
 * is luck rather than design — the mailbox is full-bleed upright too, and its
 * POST IT is live the moment a draft is restored.
 *
 * So: for a moment after a panel opens, clicks inside it are swallowed in the
 * capture phase, before they can reach a button. Nobody reads a panel and
 * decides inside 400ms; a thumb lifting takes about 60.
 * ------------------------------------------------------------------------- */
let panelOpenedAt = -Infinity;
const GHOST = 400;
function guardOpeningTap(dialog) {
  dialog.addEventListener('click', (event) => {
    if (performance.now() - panelOpenedAt > GHOST) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

// Dress-up is a local modal, not a game launch or a persisted profile.
const outfitDialog = $('customize-dialog');
const inventory = $('outfit-items');
const outfitPane = outfitDialog.querySelector('.outfit-preview');
const petPane = $('pets-dialog').querySelector('.pet-preview');

/**
 * Put the render where the dialog left a hole for it, whatever shape that is.
 *
 * The preview half is a column beside the drawer on a desktop, a band above it
 * on an upright phone and a narrower column on a phone turned sideways, and
 * which one applies is decided by a media query in style.css. Measuring the
 * pane we were given — rather than hard-coding the same fractions a second
 * time here — means the two cannot drift apart, and it re-fits for free when
 * the phone is turned or Safari's URL bar slides away, neither of which tells
 * this file anything except through the box changing.
 *
 * Babylon's viewport is normalised against the render target and measures y
 * from the BOTTOM, which is the one conversion worth doing carefully.
 *
 * Watched with a ResizeObserver rather than window.resize: turning a phone,
 * Safari's URL bar sliding away and entering fullscreen all move this box, and
 * only some of them are a resize event. The box changing is the one signal
 * that is true in every case.
 */
function fitOutfitPreview() {
  if (phase !== 'customizing' && phase !== 'pets') return;
  const stage = ui.canvas.getBoundingClientRect();
  const pane = (phase === 'pets' ? petPane : outfitPane).getBoundingClientRect();
  if (!stage.width || !stage.height || !pane.width || !pane.height) return;
  camera.viewport = new BABYLON.Viewport(
    (pane.left - stage.left) / stage.width,
    (stage.bottom - pane.bottom) / stage.height,
    pane.width / stage.width,
    pane.height / stage.height,
  );
  outfitAspect = pane.width / pane.height;
}
for (const pane of [outfitPane, petPane]) new ResizeObserver(fitOutfitPreview).observe(pane);
for (const item of ACCESSORIES) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'outfit-item'; button.dataset.accessory = item.id;
  button.setAttribute('aria-pressed', 'false');
  // Labels are keyed rather than copied: wardrobe.js imports nothing (the games
  // borrow it), so its English names stay its own and the words live here.
  // paintOutfitWords fills them, now and on every language switch.
  button.innerHTML = '<span class="item-photo"><img alt="" hidden/><span class="item-photo-status"></span></span><span class="item-name"></span><small class="item-slot"></small>';
  button.addEventListener('click', () => {
    if (phase !== 'customizing') return;
    gopher.setAccessory(item.id, !gopher.getAccessories()[item.id]); paintOutfit(); sfx.click();
  });
  inventory.append(button);
}
/** Whether the item photos failed, so a language switch says so in the new words. */
let previewsFailed = false;
function paintOutfitWords() {
  for (const button of inventory.children) {
    const item = ACCESSORIES.find((i) => i.id === button.dataset.accessory);
    button.querySelector('.item-name').textContent = t(`acc.${item.id}`);
    button.querySelector('.item-slot').textContent = t('outfit.slotSmall', t(`slot.${item.slot}`));
    button.querySelector('.item-photo-status').textContent = t(previewsFailed ? 'outfit.noPreview' : 'outfit.loading');
  }
}
paintOutfitWords();
function paintOutfit() {
  if (!gopher) return; // a language switch can land before the gopher exists
  const worn = gopher.getAccessories();
  for (const button of inventory.children) button.setAttribute('aria-pressed', String(worn[button.dataset.accessory]));
  const count = Object.values(worn).filter(Boolean).length;
  $('outfit-count').textContent = count ? t('outfit.count', count) : t('outfit.none');
  $('outfit-clear').disabled = count === 0;
  $('outfit-slots').textContent = [...new Set(ACCESSORIES.map(i => i.slot))].map(slot => {
    const items = ACCESSORIES.filter(i => i.slot === slot);
    const on = items.find(i => worn[i.id]);
    return `${t(`slot.${slot}`)}: ${on ? t(`acc.${on.id}`) : t('outfit.empty')}`;
  }).join(' · ');
}
/** The gopher in front of a shop with its back to it, and the camera in front of the gopher, for a dialog with a window. */
function takeStage({ stand, yaw }) {
  document.body.classList.add('dressing-room');
  state.vx = state.vz = 0; state.speed01 = 0;
  gopher.pivot.position.copyFrom(stand);
  state.yaw = yaw; gopher.pivot.rotation.y = yaw;
  outfitCamera = { alpha: camera.alpha, beta: camera.beta, radius: camera.radius, viewport: camera.viewport };
  camera.detachControl();
  camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
  cameraTarget.position.copyFrom(stand);
  cameraTarget.position.y += .85;
  camera.alpha = Math.PI / 2 - yaw; camera.beta = 1.30;
}
function leaveStage() {
  input.clear(); phase = 'floor';
  document.body.classList.remove('dressing-room');
  Object.assign(camera, outfitCamera); outfitCamera = null;
  camera.attachControl(ui.canvas, false); ui.canvas.focus();
}
function openCustomization() {
  if (phase !== 'floor' || !nearCustomization) return;
  panelOpenedAt = performance.now();
  phase = 'customizing'; input.clear(); ui.prompt.hidden = true;
  takeStage(customizationStation); pets.hide();
  // The pane has no box until the dialog is open, so the fit comes after it.
  paintOutfit(); outfitDialog.showModal(); fitOutfitPreview(); inventory.firstElementChild.focus();
  accessoryPreviews().then(images => {
    for (const button of inventory.children) {
      const image = button.querySelector('img');
      image.src = images[button.dataset.accessory]; image.hidden = false;
      button.querySelector('.item-photo-status').hidden = true;
    }
  }).catch(error => {
    console.warn('[dresser] Item preview unavailable', error);
    previewsFailed = true;
    for (const status of inventory.querySelectorAll('.item-photo-status')) status.textContent = t('outfit.noPreview');
  });
}
function closeCustomization() {
  meeting.crowd?.relook({ worn: wornNow() });
  if (phase !== 'customizing') return;
  outfitDialog.close(); leaveStage();
}
$('outfit-clear').addEventListener('click', () => {
  if (phase !== 'customizing') return;
  for (const item of ACCESSORIES) gopher.setAccessory(item.id, false);
  paintOutfit();
});
for (const [id, direction] of [['outfit-left', -1], ['outfit-right', 1]]) {
  $(id).addEventListener('click', () => {
    if (phase !== 'customizing') return;
    state.yaw += direction * Math.PI / 6;
    gopher.pivot.rotation.y = state.yaw;
  });
}
for (const panel of ['customize-dialog', 'pets-dialog', 'parents-dialog', 'mailbox-dialog', 'takeaway-dialog']) {
  guardOpeningTap($(panel));
}

$('customize-done').addEventListener('click', closeCustomization);
outfitDialog.addEventListener('cancel', event => { event.preventDefault(); closeCustomization(); });

function openPets() {
  if (phase !== 'floor' || !nearPets) return;
  panelOpenedAt = performance.now();
  phase = 'pets'; input.clear(); ui.prompt.hidden = true;
  takeStage(pets);
  pets.open(leaveStage); fitOutfitPreview();
}

function sitOnSeat(seat) {
  if (state.seated || sitMotion || standMotion) return;
  seatReturn = gopher.pivot.position.clone(); // Keep the safe approach point for standing.
  sitMotion = {
    from: seatReturn.clone(),
    to: new BABYLON.Vector3(seat.x, seat.y - gopher.seatOffset, seat.z),
    fromYaw: state.yaw, toYaw: seat.yaw, elapsed: 0,
  };
  state.seated = true; state.mode = 'walk'; state.grounded = true;
  state.standProgress = 1; // Reverse the standing pose: straight legs to seated.
  state.vx = state.vy = state.vz = state.speed01 = state.vertical01 = state.yawRate = 0;
  gopher.use('walk');
  input.clear(); updatePrompt(1);
}
function updateSitMotion(dt) {
  const motion = sitMotion;
  motion.elapsed += dt;
  const p = Math.min(1, motion.elapsed / .80);
  const smooth = t => t * t * (3 - 2 * t);
  const step = smooth(Math.min(1, p / .84));
  const lift = smooth(Math.min(1, p / .65));
  // Reverse the exit arc: ease onto the seat, then gently settle the hips.
  gopher.pivot.position.set(
    motion.from.x + (motion.to.x - motion.from.x) * step,
    motion.from.y + (motion.to.y - motion.from.y) * lift + .10 * Math.sin(Math.PI * p),
    motion.from.z + (motion.to.z - motion.from.z) * step,
  );
  const turn = Math.atan2(Math.sin(motion.toYaw - motion.fromYaw), Math.cos(motion.toYaw - motion.fromYaw));
  state.yaw = motion.fromYaw + turn * smooth(Math.min(1, p / .7));
  gopher.pivot.rotation.y = state.yaw;
  state.standProgress = 1 - p;
  if (p === 1) {
    sitMotion = null; state.standProgress = null;
    updatePrompt(1);
  }
}
function standFromSeat(immediate = false) {
  if (!state.seated) return;
  if (sitMotion) {
    if (!immediate) return;
    updateSitMotion(1);
  }
  if (!standMotion) {
    standMotion = { from: gopher.pivot.position.clone(), to: seatReturn.clone(), elapsed: 0 };
    state.standProgress = 0;
    input.clear();
  }
  // A direct game launch owns the camera and player from this point onward.
  if (immediate) updateStandMotion(1);
}
function updateStandMotion(dt) {
  const motion = standMotion;
  motion.elapsed += dt;
  const p = Math.min(1, motion.elapsed / .72);
  state.standProgress = p;
  const smooth = t => t * t * (3 - 2 * t);
  // Lean first, then ease away from the seat; settle onto the approach point.
  const step = smooth(Math.max(0, (p - .16) / .84));
  const settle = smooth(Math.max(0, (p - .35) / .65));
  gopher.pivot.position.set(
    motion.from.x + (motion.to.x - motion.from.x) * step,
    motion.from.y + (motion.to.y - motion.from.y) * settle + .10 * Math.sin(Math.PI * p),
    motion.from.z + (motion.to.z - motion.from.z) * step,
  );
  if (p === 1) {
    state.seated = false; state.standProgress = null;
    standMotion = seatReturn = null;
    state.vx = state.vy = state.vz = state.speed01 = state.vertical01 = 0;
    state.grounded = true;
    updatePrompt(1);
  }
}

const parentsDialog = document.getElementById('parents-dialog');
function openParents() {
  if (phase !== 'floor' || !nearParents) return;
  panelOpenedAt = performance.now();
  phase = 'reading'; input.clear(); ui.prompt.hidden = true;
  state.vx = state.vy = state.vz = state.speed01 = state.vertical01 = 0;
  camera.detachControl();
  camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
  document.body.classList.add('reading-parents');
  parentsDialog.showModal();
  parentsDialog.querySelector('.parents-copy').scrollTop = 0;
  document.getElementById('parents-close').focus();
}
function closeParents() {
  if (phase !== 'reading') return;
  parentsDialog.close(); input.clear(); phase = 'floor';
  document.body.classList.remove('reading-parents');
  camera.attachControl(ui.canvas, false); ui.canvas.focus();
}
/**
 * The door swings with the panel, so the box in the world agrees with the
 * dialog in front of it — open while you are writing, shut when you step away.
 * The flag is the letter panel's to raise, and only a posted letter raises it.
 */
function openMailbox() {
  if (phase !== 'floor' || !nearMailbox) return;
  panelOpenedAt = performance.now();
  phase = 'writing'; input.clear(); ui.prompt.hidden = true;
  state.vx = state.vy = state.vz = state.speed01 = state.vertical01 = 0;
  camera.detachControl();
  camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
  document.body.classList.add('writing-letter');
  mailbox.openDoor();
  letter.open();
}
/** The machine beside a cabinet, which hands out a copy rather than a game. */
function openTakeaway(machine) {
  if (phase !== 'floor' || !nearDispenser) return;
  panelOpenedAt = performance.now();
  phase = 'taking'; input.clear(); ui.prompt.hidden = true;
  state.vx = state.vy = state.vz = state.speed01 = state.vertical01 = 0;
  camera.detachControl();
  camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
  document.body.classList.add('taking-home');
  // The machine does its bit while the card comes up: button in, flap open, a
  // cartridge into the tray. It is behind the dialog on a phone and beside it
  // on a desktop, and either way it is the thing that makes this an object
  // rather than a menu.
  atDispenser = machine;
  machine.dispense();
  takeaway.open(machine.spec);
}
function closeTakeaway() {
  if (phase !== 'taking') return;
  takeaway.close(); input.clear(); phase = 'floor';
  document.body.classList.remove('taking-home');
  atDispenser?.reset();
  atDispenser = null;
  camera.attachControl(ui.canvas, false); ui.canvas.focus();
}

function closeMailbox() {
  if (phase !== 'writing') return;
  letter.close(); input.clear(); phase = 'floor';
  document.body.classList.remove('writing-letter');
  mailbox.closeDoor();
  camera.attachControl(ui.canvas, false); ui.canvas.focus();
}

document.getElementById('parents-close').addEventListener('click', closeParents);
parentsDialog.addEventListener('cancel', event => { event.preventDefault(); closeParents(); });
