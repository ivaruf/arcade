/* =============================================================================
 * dispenser.js — the take-home machine that stands beside a cabinet.
 *
 * A game played in the arcade is inside an iframe, and a framed document CANNOT
 * be installed: `beforeinstallprompt` only fires for a top-level page and a
 * framed manifest is ignored outright. So nothing in here installs anything.
 * What it does is send you to the game's own front door and then say, in the
 * words your particular device uses, what to do when you get there.
 *
 * It is an object rather than a menu entry on purpose. "Install this as an app"
 * is a settings sentence; a little machine beside the cabinet that hands you a
 * copy to take home is the same offer in the arcade's own language, asked at
 * the moment somebody has just decided they like the game next to it.
 *
 * ONE PER CABINET. It was tried beside NeonFox first and read well enough to
 * keep, so MACHINES below has one for every cabinet that can be installed. A game added to games.json does
 * NOT get one automatically: its machine is a position on a platform, and
 * where a thing stands is a judgement about that platform rather than
 * something a registry can work out. The placements were solved against every
 * blocker in room.js rather than eyeballed; see MACHINES.
 *
 * WHY THE DEVICE SNIFFING IS DUPLICATED. install.js asks the same question
 * about the arcade and explains the iPad trap at length — read it there. It
 * cannot be imported: it is a plain IIFE behind its own <script> tag rather
 * than a module, deliberately, so that a filename some blocklist dislikes takes
 * the install offer down and not the whole sky (hub CLAUDE.md §2). The two
 * copies must agree; if the trap is ever refined, refine both.
 * ========================================================================== */

import { container, blockerFor, mergeUnder, assignZone, currentZone, zoneOf, PLACEMENT } from './room.js';
import { accentFor, realizeInstances, stillParts, foldBody, shareBody } from './cabinets.js';
import { t } from './i18n.js';

/**
 * One beside every cabinet, in world metres, each facing the way its cabinet
 * faces — Babylon's 0 looks down +Z — with `y` the platform's own height,
 * because a reach that ignores height is a reach through a cloud.
 *
 * These were solved rather than eyeballed, against every blocker in room.js,
 * and three rules decide them. **Beside**, within 40 degrees of square to the
 * cabinet, so a machine is never in front of a screen nor round a back where
 * nobody walks. **Reachable**, with its standing place more than 2.15m from
 * the cabinet's — a cabinet answers E from 1.75m away and wins, so any closer
 * and standing at the machine would sometimes start the game instead.
 * **Clear**, with a quarter-metre of air around the box and nothing between it
 * and where you stand at it.
 *
 * NeonFox's is where it was put by hand and liked; the other six came out of
 * that solve at 2.1 to 2.4m. MiniMaze's joined them once the game had a
 * manifest to install from: 2.4m west of its cabinet and square to it, as
 * Lobbots' is, which puts its standing place 2.41m from the cabinet's and
 * leaves 0.36m of air to the maze plinth and the brass lane open. Geometry
 * Pong's came the same way: 2.4m along the far apron from its cabinet, square
 * to it and facing back over the court, its standing place a metre short of the
 * arena's east bumper. HEIST's stands 2.4m south of its cabinet in front of the
 * bank, square to it and facing the hub, its box inside the block's kerb so
 * the police car's street stays clear. Starswing's stands 2.4m north of its
 * cabinet on the far apron, square to it and facing back at the star ladder.
 * Sugarflip's stands 2.4m west of its pinball table in front of the factory,
 * square to it and facing the hub, between the table and the lollipop.
 * Ordhagen's stands 2.4m west of its cabinet at the back of the lawn, square
 * to it and facing the hub, clear of every blocker the garden puts down.
 * Battle Maze's stands 2.4m east of its cabinet along the same curtain wall.
 */
const MACHINES = [
  { slug: 'battle_maze', title: 'BATTLE MAZE', x: 18.75, z: 21.7, y: 1, yaw: Math.PI },
  { slug: 'lobbots', title: 'LOBBOTS', x: -22, z: 15.6, y: .5, yaw: Math.PI / 2 },
  { slug: 'neonfox', title: 'NeonFox', x: -22, z: -21, y: 2, yaw: Math.PI / 2 },
  { slug: 'maxgear', title: 'MAXGEAR', x: -21.85, z: -0.4, y: 1.5, yaw: 1.4581 },
  { slug: 'fishtank', title: 'Fishtank', x: 5.7, z: -19.3, y: -2.5, yaw: -0.1882 },
  { slug: 'dam_break', title: 'DAM BREAK', x: 13.3, z: -21.53, y: 1, yaw: 0 },
  { slug: 'supermine', title: 'SUPERMINE', x: 25.32, z: 1.63, y: -5.5, yaw: -Math.PI / 2 },
  { slug: 'supermine_adventure', title: 'SUPERMINE ADVENTURE', x: 24.03, z: 21.04, y: -5.5, yaw: Math.PI },
  { slug: 'swirls', title: 'swirls', x: -2.19, z: 19.29, y: 6, yaw: -Math.PI },
  { slug: 'minimaze', title: 'MiniMaze', x: -18.4, z: 20.5, y: 2.5, yaw: Math.PI },
  { slug: 'geometry_pong', title: 'Geometry Pong', x: 24.3, z: -18.6, y: 4, yaw: -Math.PI / 2 },
  { slug: 'heist', title: 'HEIST', x: -16.15, z: -22.4, y: 3, yaw: Math.PI / 2 },
  { slug: 'starswing', title: 'Starswing', x: 24.3, z: -0.8, y: 3, yaw: -Math.PI / 2 },
  { slug: 'sugarflip', title: 'Sugarflip', x: -3, z: -19.4, y: 2.5, yaw: 0 },
  { slug: 'ordhagen', title: 'Ordhagen', x: -18.5, z: -3, y: 3.5, yaw: 0 },
];

/**
 * The model, measured rather than assumed: 0.72 wide, 0.746 deep including the
 * tray that sticks out at the front, 1.242 tall. Its front is +Z once Babylon
 * has it, the same way a cabinet's is, and the box below is in those local
 * metres — the tray pushes the centre 7cm forward of the post, so this is not
 * symmetric and blockerFor turns it with the machine.
 */
const BOX = { x: 0, z: .073, hx: .36, hz: .373 };
const TALL = 1.25;

/**
 * No clips ship with it — the pivots are there and the motion is ours. Which
 * way each one goes was measured on the real file rather than derived from
 * Blender's axes, because the exporter's Y-up conversion and Babylon's mirrored
 * __root__ both sit between the two: local +Z is out of the front, local -Z is
 * into the machine, and a positive rotation about local X swings the flap
 * inward. The cartridge keeps its 90-degree rest rotation and is only ever
 * translated.
 */
const PARTS = ['InstallButtonPivot', 'DeliveryFlapPivot', 'DispenseCartridgePivot'];

/** How far out in front the gopher stands, and how close it has to be. */
const STEP = 1.1;
const REACH = 1.05;

/** Same three answers as install.js, and the same iPad trap. See the header. */
const UA = navigator.userAgent || '';
const IPAD = /iPad/.test(UA) || (/Macintosh/.test(UA) && (navigator.maxTouchPoints || 0) > 1);
const IOS = IPAD || /iPhone|iPod/.test(UA);
const DEVICE = IOS ? 'ios' : /Android/.test(UA) ? 'android' : 'desktop';

/** True when the arcade is itself an installed app, which changes the advice. */
function inStandaloneArcade() {
  try {
    return window.ArcadeExit?.standalone() === true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// The object
// ---------------------------------------------------------------------------

/**
 * Stand the machines up. The model is Astra's — assets/3d/TAKE-HOME-DISPENSER.md
 * documents it and source/build_take_home.py builds it — and on any visit where
 * it fails to load the procedural stand-in below has the same silhouette and
 * the same reach, because a missing asset must cost the arcade a nice object
 * and never the platform it stands on.
 */
export async function createDispensers(scene, shadows, games = new Map()) {
  let held = null;
  try {
    held = await container('take-home-dispenser.glb', scene);
  } catch (err) {
    // A missing model costs a nice object, never the platform under it.
    console.warn('[cloudnine] take-home-dispenser.glb did not load; plain one instead', err);
  }

  // The first machine's still body, kept as the source the other eight draw
  // as instances (cabinets.js foldBody and shareBody).
  let body = null;
  let firstTint = null;

  const built = MACHINES.map((machine) => {
    // The registry already worked out where this game really lives — siblings
    // first, games.json's `origin` if there is no sibling there — which is the
    // same resolution the iframe uses. Hardcoding `../neonfox/` was right only
    // where the arcade happens to sit one directory below the games, so it
    // 404s against a server rooted at the arcade itself and would have been a
    // dead button for anyone who forked this.
    const known = games.get(machine.slug);
    const spec = {
      ...machine,
      title: known?.title || machine.title,
      url: known?.url || `../${machine.slug}/`,
    };
    // A dark cabinet still gets a machine, in the arcade's own mint rather than
    // in a colour derived from a game nothing answered for.
    const accent = known ? accentFor(known) : BABYLON.Color3.FromHexString('#12d9b8');
    const root = new BABYLON.TransformNode(`Take-home machine (${spec.slug})`, scene);
    root.position.set(spec.x, spec.y, spec.z);
    root.rotation.y = spec.yaw;

    const parts = {};
    if (held) {
      const copy = held.instantiateModelsToScene((name) => `${spec.slug}:${name}`, false);
      for (const node of copy.rootNodes) node.parent = root;
      realizeInstances(root);
      // Nothing is auto-played here — there is nothing to play — but a future
      // clip would be, so this stays as the mailbox's does.
      for (const group of copy.animationGroups) group.stop();
      for (const node of root.getDescendants()) {
        const part = PARTS.find((name) => node.name.endsWith(name));
        if (part) parts[part] = node;
      }
      let tint = null;
      for (const mesh of root.getChildMeshes()) {
        mesh.isPickable = false;
        mesh.receiveShadows = true;
        // Astra left one material named for this. The colour is not chosen
        // here: accentFor is what gives a cabinet its neon, so the machine
        // beside it is lit by the same hue rather than by a hex somebody typed
        // twice. Cloned per machine, because instantiating shares materials and
        // a shared one would repaint every dispenser in the sky at once.
        if (/recolor per game/i.test(mesh.material?.name || '')) {
          if (!tint) {
            tint = mesh.material.clone(`${spec.slug} accent`);
            tint.albedoColor = accent.scale(.85);
            if (tint.emissiveColor && !tint.emissiveColor.equals(BABYLON.Color3.Black())) {
              tint.emissiveColor = accent.scale(.55);
            }
          }
          mesh.material = tint;
        }
      }
      // Ninety-eight meshes a machine, eight machines, and every one of them
      // was a shadow caster: 784 extra draws into the shadow map each frame,
      // under a comment in main.js saying only the gopher casts. Fold the
      // still parts into one mesh per material and let only what is left
      // cast — the button, flap and cartridge stay loose because work()
      // moves them.
      // The moving parts get the same treatment under their own pivots, so
      // the cartridge's forty contacts and screws are one draw, not forty.
      const moving = new Set();
      for (const [name, part] of Object.entries(parts)) {
        mergeUnder(part, `Take-home ${spec.slug} ${name}`);
        for (const m of part.getChildMeshes?.() || []) moving.add(m);
      }
      // ONE BODY, NINE MACHINES (2026-10-11). The still parts of all nine are
      // the same model in the same place on each, ~33k triangles of it, and
      // each machine used to fold its own copy: nine sets of identical vertex
      // buffers and nine draw calls per material wherever two machines are in
      // view. Now the first machine folds its body and the rest draw that one
      // as instances — one draw per material for every machine on screen,
      // each still culled on its own. The accent is the one exception: it is
      // this machine's colour, so it borrows the geometry and keeps its own
      // tint, one draw each.
      // (cabinets.js stillParts/foldBody/shareBody, which the cabinets use
      // the same way.)
      const still = stillParts(root, (m) => moving.has(m));
      const label = `Take-home ${spec.slug}`;
      let shell;
      if (!body) {
        shell = body = foldBody(root, still, label);
        firstTint = tint;
      } else {
        for (const m of still) m.dispose(false, false);
        shell = body.map((source) => shareBody(source, root, tint && source.material === firstTint ? tint : null, label));
      }
      for (const m of shell) shadows?.addShadowCaster(m, false);
      // The shell and anything left loose beside it never move.
      for (const m of root.getChildMeshes()) if (!moving.has(m)) m.freezeWorldMatrix();
      // The button, flap and cartridge stand still until somebody presses
      // the button: frozen until then, and again once they have settled.
      for (const m of moving) { m.freezeWorldMatrix(); shadows?.addShadowCaster(m, false); }
      movingOf.set(parts, [...moving]);
    } else {
      plainDispenser(root, scene, shadows);
    }
    assignZone(root, zoneOf(PLACEMENT[spec.slug]));

    const stand = {
      x: spec.x + Math.sin(spec.yaw) * STEP,
      z: spec.z + Math.cos(spec.yaw) * STEP,
    };
    return {
      spec,
      stand,
      blocker: blockerFor(
        { x: spec.x, z: spec.z, yaw: spec.yaw, base: spec.y },
        { ...BOX, top: spec.y + TALL },
      ),
      inReach(p) {
        return zoneOf(PLACEMENT[spec.slug]) === currentZone() && Math.abs(p.y - spec.y) < .3 && Math.hypot(p.x - stand.x, p.z - stand.z) < REACH;
      },
      /** Press the button, swing the flap in, slide a cartridge into the tray. */
      dispense() { work(parts, true); },
      /** Tidy itself up behind the player rather than staying gaping open. */
      reset() { work(parts, false); },
    };
  });

  return {
    blockers: built.map((m) => m.blocker),
    /** The machine the gopher is standing at, or null. */
    near(position) {
      for (const machine of built) if (machine.inReach(position)) return machine;
      return null;
    },
  };
}

/**
 * Each machine's moving meshes, frozen at rest, and how many of its motions
 * are in flight. The first motion to start thaws them; the last to finish
 * freezes them where they stopped. Counted off Babylon's own end callbacks
 * rather than a timer, because the animation clock follows frames: on a
 * device dropping frames the cartridge is still sliding long after its 460 ms,
 * and a timer would freeze it halfway.
 */
const movingOf = new WeakMap();
const inFlight = new WeakMap();
function hold(parts) {
  const n = inFlight.get(parts) || 0;
  if (!n) for (const m of movingOf.get(parts) || []) m.unfreezeWorldMatrix();
  inFlight.set(parts, n + 1);
}
function release(parts) {
  const n = Math.max(0, (inFlight.get(parts) || 1) - 1);
  inFlight.set(parts, n);
  if (!n) for (const m of movingOf.get(parts) || []) if (!m.isDisposed()) m.freezeWorldMatrix();
}

/** One animation, started and forgotten: Babylon holds the last frame. */
function move(parts, node, property, from, to, ms) {
  hold(parts);
  const running = BABYLON.Animation.CreateAndStartAnimation(
    `${node.name}:${property}`, node, property, 60, Math.max(1, Math.round(ms * 0.06)),
    from, to, BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT,
    new BABYLON.CubicEase(), () => release(parts),
  );
  if (!running) release(parts);
}

/**
 * The whole performance, forwards or backwards. Rest values are read off the
 * nodes the first time rather than written down here, so a rebuild of the model
 * that nudges a pivot does not quietly move the animation with it.
 */
const rests = new WeakMap();
function work(parts, out) {
  const flap = parts.DeliveryFlapPivot;
  const button = parts.InstallButtonPivot;
  const cartridge = parts.DispenseCartridgePivot;

  if (button) {
    const rest = restOf(button).position;
    // In is -Z, and it comes straight back: a button that stays pressed is a
    // broken button.
    move(parts, button, 'position', rest.clone(), rest.add(new BABYLON.Vector3(0, 0, out ? -.014 : 0)), 110);
    if (out) {
      // Held across the gap, so nothing freezes between press and return.
      hold(parts);
      setTimeout(() => { move(parts, button, 'position', button.position.clone(), rest.clone(), 130); release(parts); }, 130);
    }
  }
  if (flap) {
    // glTF gives these quaternions, and animating `rotation` on a node that has
    // one does nothing at all. Drop it once, keeping the euler it stood at.
    if (flap.rotationQuaternion) {
      flap.rotation = flap.rotationQuaternion.toEulerAngles();
      flap.rotationQuaternion = null;
    }
    const rest = restOf(flap).rotation;
    move(parts, flap, 'rotation.x', flap.rotation.x, out ? rest.x + .55 : rest.x, 320);
  }
  if (cartridge) {
    const rest = restOf(cartridge).position;
    move(parts, cartridge, 'position', cartridge.position.clone(), out ? rest.add(new BABYLON.Vector3(0, 0, .11)) : rest.clone(), 460);
  }
}

function restOf(node) {
  if (!rests.has(node)) {
    rests.set(node, {
      position: node.position.clone(),
      rotation: (node.rotationQuaternion ? node.rotationQuaternion.toEulerAngles() : node.rotation).clone(),
    });
  }
  return rests.get(node);
}

/** A cabinet's little sibling in five boxes: a body, a hood, a window, a slot
 *  and a light. No clips, because a machine that cannot whirr still dispenses. */
function plainDispenser(root, scene, shadows) {
  const B = BABYLON;
  const paint = (name, hex, metal, glow) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(hex).toLinearSpace();
    m.metallic = metal; m.roughness = .5;
    if (glow) m.emissiveColor = B.Color3.FromHexString(glow).toLinearSpace().scale(.6);
    return m;
  };
  const shell = paint('Dispenser enamel', '#123039', .3);
  const brass = paint('Dispenser trim', '#b9a06e', .4);
  const glass = paint('Dispenser window', '#0a1c24', .1, '#39daf2');
  const box = (name, w, h, d, x, y, z, mat) => {
    const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.parent = root; m.position.set(x, y, z); m.material = mat; m.isPickable = false;
    shadows?.addShadowCaster(m, false);
    return m;
  };
  box('Dispenser body', .7, 1.55, .58, 0, .775, 0, shell);
  box('Dispenser hood', .78, .12, .66, 0, 1.61, 0, brass);
  box('Dispenser window', .5, .72, .04, 0, 1.12, .30, glass);
  box('Dispenser slot', .34, .06, .05, 0, .52, .30, brass);
  box('Dispenser foot', .74, .07, .62, 0, .035, 0, brass);
}

// ---------------------------------------------------------------------------
// The card it hands you
// ---------------------------------------------------------------------------

/**
 * Three devices, three honest answers, and one caveat that only bites inside an
 * installed arcade: a link out of the arcade's own scope opens in a Custom Tab
 * on Android, which offers no install at all. Saying so is better than handing
 * somebody steps that lead to a menu without the item in it.
 */
function steps(title) {
  // Each list is one function in js/i18n.js, because the game's name sits in a
  // different place in the Norwegian sentence than in the English one.
  return t(DEVICE === 'ios' ? 'take.ios' : DEVICE === 'android' ? 'take.android' : 'take.desktop', title);
}

export function createTakeawayPanel({ onShut }) {
  const el = document.getElementById('takeaway-dialog');
  const heading = document.getElementById('takeaway-title');
  const blurb = document.getElementById('takeaway-blurb');
  const list = document.getElementById('takeaway-steps');
  const note = document.getElementById('takeaway-note');
  const go = document.getElementById('takeaway-go');
  const shut = document.getElementById('takeaway-shut');
  let game = null;

  go.addEventListener('click', () => {
    if (!game) return;
    // A new tab rather than this one: the arcade is probably mid-session behind
    // this card, and taking somebody out of it to read an instruction is rude.
    window.open(game.url, '_blank', 'noopener');
  });
  shut.addEventListener('click', () => onShut());
  el.addEventListener('cancel', (event) => { event.preventDefault(); onShut(); });

  return {
    open(spec) {
      game = spec;
      // Painted at open, in whatever language is current: the switch lives on
      // the welcome card and in the menu, so it cannot change under this card.
      heading.textContent = t('take.heading', spec.title);
      blurb.textContent = t('take.blurb', spec.title);
      list.replaceChildren(...steps(spec.title).map((line) => {
        const item = document.createElement('li');
        item.textContent = line;
        return item;
      }));
      note.textContent = DEVICE === 'android' && inStandaloneArcade() ? t('take.note') : '';
      note.hidden = !note.textContent;
      go.textContent = t('take.go', spec.title);
      el.showModal();
    },
    close() { el.close(); },
  };
}
