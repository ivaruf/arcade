/* =============================================================================
 * rockets.js — the launch stand on Spectacles, and five free rockets.
 *
 * THE POINT OF IT. A feel test, built 2026-10-30 and grown up 2026-12-29, for
 * an idea that is still mostly TBD: the arcade may one day put on paid "shows",
 * and before any of that is worth designing, a single rocket has to feel good.
 * So these are free, there is no counter, no currency and nothing to collect:
 * walk up, press E, watch. If the shows ever happen, the rule they live under
 * is that they are watched, never played, and that no price ever appears
 * inside the sky.
 *
 * WHAT IS HERE. The stand and its five tubes are the island's model
 * (spectacles_island.py, TUBES in step with this file), and so are the five
 * rockets; a plain stand and plain rockets are built only when the model did
 * not arrive. The tubes lean away from the main island (+z), which is also
 * where a camera behind the gopher is looking. From the left:
 *
 *      peony      red into gold with a blue heart, and it crackles
 *      saturn     a blue ball in a pink ring
 *      crossette  violet comets that each break into twelve
 *      willow     gold that hangs and droops, with green tips
 *      gopher     guess
 *
 * WHAT ELSE A LAUNCH DOES. Evening falls over the whole sky until the last
 * spark is out (dusk(), read by main.js weather), because nobody lets off
 * fireworks at noon; each burst lights it up for a moment in its own colour
 * (glare()); and the two brass fountains on the deck play along.
 *
 * A tube refills a few seconds after its rocket has burst, so five presses in
 * a row is a little show and a sixth has to wait. That wait is the stand being
 * reloaded, not a timer to sell around: there is nothing to buy.
 *
 * COST. fireworks.js has the drawing. Nothing in it exists before the first
 * launch, and whatever is not in the air is switched off.
 * ========================================================================== */
import { mergeStatic } from './room.js';
import { padOn } from './spectacles.js';
import { createShell } from './fireworks.js';

/** Where the gopher stands to launch, behind the stand, and how near counts. */
const STAND_BACK = 1.75;
const REACH = 1.0;

const FLIGHT = 1.35; // seconds from tube to burst
const RELOAD = 5; // seconds from burst to a fresh rocket in the tube
const GROW = 0.35; // a fresh rocket slides up out of the tube over this long

/** In step with TUBES and lean() in spectacles_island.py. */
const TUBES = [-0.76, -0.38, 0, 0.38, 0.76].map((x) => ({ x, dir: [x * 0.62, 1, 0.8] }));
/** The mouths of the two brass bowls, from the middle of the island. */
const FOUNTAINS = [[-2.45, 0.68, 2], [2.45, 0.68, 2]];

/** `burn` is how long it stays worth watching. */
const STYLES = [
  { kind: 'peony', body: '#d0453a', glare: [1, .55, .3], burn: 2.6 },
  { kind: 'saturn', body: '#3aa7b8', glare: [.7, .5, 1], burn: 2.3 },
  { kind: 'gopher', body: '#6fae4d', glare: [.4, .8, 1], burn: 3.5 },
  { kind: 'crossette', body: '#8a56b8', glare: [.75, .5, 1], burn: 2.7 },
  { kind: 'willow', body: '#eeab3f', glare: [1, .75, .35], burn: 3.6 },
];
/** The order they go in: the middle one, the gopher, is kept for last. */
const ORDER = [0, 1, 3, 4, 2];

export function createRockets(scene, sfx, island, layerMask) {
  const B = BABYLON;
  const PAD = padOn(island);
  const floor = PAD.y;
  const STAND = { x: PAD.x, z: PAD.z - STAND_BACK };
  const middle = new B.Vector3(PAD.x, floor, PAD.z);
  const models = STYLES.map((_, i) => scene.getMeshByName(`Rocket ${i} cloth`));
  const modelled = models.every(Boolean);

  const paint = (name, hex) => {
    const m = new B.PBRMaterial(`Rocket pad ${name}`, scene);
    m.albedoColor = B.Color3.FromHexString(hex).toLinearSpace();
    m.metallic = 0;
    m.roughness = 0.55;
    return m;
  };

  const up = new B.Vector3(0, 1, 0);
  const tubes = TUBES.map((spec, i) => {
    const dir = new B.Vector3(...spec.dir).normalize();
    const q = new B.Quaternion();
    B.Quaternion.FromUnitVectorsToRef(up, dir, q);
    return { dir, q, foot: middle.add(new B.Vector3(spec.x, 0.24, -0.05)), style: STYLES[i] };
  });

  if (!modelled) {
    const plinth = B.MeshBuilder.CreateCylinder('Rocket pad plinth', { diameter: 2.4, height: 0.24, tessellation: 28 }, scene);
    plinth.position.copyFrom(middle); plinth.position.y += 0.12; plinth.material = paint('navy', '#1d2a4a');
    const steel = paint('tube', '#2b2f3a');
    const parts = [plinth, ...tubes.map((tube) => {
      const one = B.MeshBuilder.CreateCylinder('Rocket pad tube', { diameter: 0.25, height: 0.98, tessellation: 12 }, scene);
      one.material = steel;
      one.rotationQuaternion = tube.q.clone();
      one.position.copyFrom(tube.foot.add(tube.dir.scale(0.49)));
      return one;
    })];
    for (const m of parts) { m.isPickable = false; m.receiveShadows = true; m.computeWorldMatrix(true); }
    for (const m of [...mergeStatic(parts, { cell: 1e6, label: 'Rocket pad' }), ...parts]) if (!m.isDisposed()) m.freezeWorldMatrix();
  }

  // The rockets, each under a node that does the flying.
  const rockets = tubes.map((tube, i) => {
    const node = new B.TransformNode(`Rocket ${i}`, scene);
    let body = models[i];
    if (modelled) {
      // Out of the model's own turned-round space and into this one.
      body.setParent(null);
      body.bakeCurrentTransformIntoVertices();
    } else {
      body = B.MeshBuilder.CreateCylinder(`Rocket ${i} body`, { diameterTop: 0.05, diameterBottom: 0.18, height: 0.7, tessellation: 10 }, scene);
      body.material = paint(`rocket ${i}`, tube.style.body);
    }
    body.parent = node;
    body.isPickable = false;
    node.rotationQuaternion = tube.q.clone();
    // Resting: the tail inside the tube, the rest showing.
    const rest = tube.foot.add(tube.dir.scale(1.14));
    node.position.copyFrom(rest);
    return {
      node, tube, rest,
      state: 'ready', // ready | flying | gone | growing
      t: 0,
      to: new B.Vector3(),
      climb: new B.Vector3(),
      wobble: 0,
      tail: null, shell: null,
    };
  });
  const queue = ORDER.map((i) => rockets[i]);
  let fountains = null;
  let night = 0, flash = 0;
  const flare = [0, 0, 0];

  const tmp = new B.Vector3();
  const aloft = (r) => r.state === 'flying' || (r.state === 'gone' && r.t < r.tube.style.burn);
  const busy = () => rockets.some(aloft);

  function launch() {
    const rocket = queue.find((r) => r.state === 'ready');
    if (!rocket) return false;
    rocket.tail ??= createShell(scene, 'tail', { flight: FLIGHT, layerMask });
    rocket.shell ??= createShell(scene, rocket.tube.style.kind, { layerMask });
    if (!busy()) {
      fountains ??= FOUNTAINS.map(([x, y, z]) => ({ at: middle.add(new B.Vector3(x, y, z)), jet: createShell(scene, 'fountain', { layerMask }) }));
      for (const { at, jet } of fountains) jet.burst(at);
      sfx.rocketFountain();
    }
    rocket.state = 'flying';
    rocket.t = 0;
    // Up its tube's lean to a height of its own, so a salvo spreads out; the gopher gets the middle of the sky.
    const last = rocket.tube.style.kind === 'gopher';
    const height = floor + (last ? 9.1 : 7.4 + Math.random() * 1.8);
    rocket.to.copyFrom(rocket.rest).addInPlace(rocket.tube.dir.scale((height - rocket.rest.y) / rocket.tube.dir.y));
    // Nearer the middle than the tube points, so a phone held upright sees them all.
    rocket.to.x = PAD.x + (rocket.to.x - PAD.x) * 0.6 + (last ? 0 : (Math.random() - 0.5) * 1.4);
    rocket.to.subtractToRef(rocket.rest, rocket.climb);
    rocket.wobble = Math.random() * Math.PI * 2;
    rocket.tail.burst(rocket.rest, rocket.climb);
    sfx.rocketLaunch();
    return true;
  }

  function burst(rocket) {
    const { kind, glare } = rocket.tube.style;
    rocket.node.setEnabled(false);
    rocket.shell.burst(rocket.node.position);
    sfx.rocketBurst(kind);
    for (let i = 0; i < 3; i++) flare[i] = glare[i];
    flash = 1;
    rocket.state = 'gone';
    rocket.t = 0;
  }

  function animate(dt) {
    const showing = busy();
    // Dark in a second, light again slowly.
    night = showing ? Math.min(1, night + dt / 1.1) : Math.max(0, night - dt / 2.6);
    flash *= Math.exp(-dt * 4.5);
    if (fountains) for (const { jet } of fountains) { if (!showing) jet.stop(); jet.animate(dt); }
    for (const r of rockets) {
      r.tail?.animate(dt);
      r.shell?.animate(dt);
      if (r.state === 'ready') continue;
      r.t += dt;
      if (r.state === 'flying') {
        const k = Math.min(1, r.t / FLIGHT);
        // Fast off the tube, easing into the apex the way a rocket coasts.
        const e = 1 - (1 - k) * (1 - k);
        B.Vector3.LerpToRef(r.rest, r.to, e, tmp);
        tmp.x += Math.sin(r.wobble + r.t * 11) * 0.03 * k;
        r.node.position.copyFrom(tmp);
        if (k >= 1) burst(r);
      } else if (r.state === 'gone' && r.t >= RELOAD) {
        r.state = 'growing';
        r.t = 0;
        r.node.position.copyFrom(r.rest);
        r.node.scaling.setAll(0.01);
        r.node.setEnabled(true);
      } else if (r.state === 'growing') {
        const k = Math.min(1, r.t / GROW);
        r.node.scaling.setAll(Math.max(0.01, k));
        // Rise out of the tube rather than appear on top of it.
        r.node.position.copyFrom(r.rest).addInPlace(r.tube.dir.scale((k - 1) * 0.3));
        if (k >= 1) r.state = 'ready';
      }
    }
  }

  return {
    blocker: { x: PAD.x, z: PAD.z + 0.1, hx: 1.05, hz: 0.7, base: floor, top: floor + 1.4 },
    inReach(p) { return Math.abs(p.y - floor) < 0.3 && Math.hypot(p.x - STAND.x, p.z - STAND.z) < REACH; },
    /** How many are in their tubes right now. */
    loaded: () => rockets.filter((r) => r.state === 'ready').length,
    /** Whether a rocket is up or has just burst: the camera keeps watching. */
    busy,
    /** How far into evening the sky is, 0 to 1. */
    dusk: () => night * night * (3 - 2 * night),
    /** The light of the last burst, added to the sky's own: its colour and how much is left. */
    glare: () => flash,
    flare,
    launch,
    animate,
  };
}
