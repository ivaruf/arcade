/* =============================================================================
 * gates.js — the ways between the zones: portals, and the cloud their bridges
 * run into.
 *
 * Three portals stand round the main island, each with a bridge behind it. The
 * bridge goes into a bank of cloud, and where the mist is thickest there is
 * nothing to see but your own gopher and the planks. There the zone changes:
 * everybody and everything that travels is moved from the main island's bridge
 * to the matching stretch of the landing's, turned the same way, still walking.
 * The two stretches are the same planks (gateways.py builds both with one
 * function), so when the mist clears you have simply arrived somewhere else.
 * The way back is the same walk the other way.
 *
 * The owner turned down the first version, arches that warped you: "I need it
 * to feel like a different part of the sky, and you need to walk back".
 *
 * The models are portals.glb and landing-*.glb (room.js, ISLAND_MODELS). Built
 * here is what they cannot hold: the names, in the arcade's language, the light
 * in the opening.
 * ========================================================================== */

import { BRIDGE, GATES, SEAM, ZONE_LOOK, assignZone, currentZone, fromGate, maskOf } from './room.js';
import { board, enamel, lettering, redraws } from './signs.js';
import { watch } from './moving.js';
import { t } from './i18n.js';

const HOME = 'together';
const LIGHT = { y: 1.1, r: 0.86 }; // the middle of the arch, and just inside it
const SLACK = 0.3; // past the seam before the zone changes, so standing on it does not flicker
const RAIL = 0.62;

const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** Which way along a gate the bridge runs: out from the main island, back from a landing. */
const wayOf = (zone) => (zone === HOME ? 1 : -1);

/** Light round the rim of the opening, and a clear middle to see the bridge through. */
function rimTexture(scene) {
  const S = 128;
  const texture = new BABYLON.DynamicTexture('Portal light', { width: S, height: S }, scene, true);
  const c = texture.getContext();
  const rim = c.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S / 2);
  rim.addColorStop(0, '#000');
  rim.addColorStop(0.85, '#fff');
  rim.addColorStop(1, '#000');
  c.fillStyle = rim;
  c.fillRect(0, 0, S, S);
  texture.update();
  texture.getAlphaFromRGB = true;
  return texture;
}

export function createGates(scene) {
  const B = BABYLON;
  const rim = rimTexture(scene);

  // ---- names: the zone's on the way out, the main island's on the way back
  const named = (key, tint) => {
    const texture = new B.DynamicTexture(`Gate ${key}`, { width: 960, height: 256 }, scene, true);
    const draw = () => {
      const c = texture.getContext();
      enamel(c, 960, 256, tint);
      c.fillStyle = '#fff8e9';
      lettering(c, t(key), 480, 138, 850, 124, 700);
      texture.update();
    };
    draw();
    redraws.push(draw);
    return texture;
  };
  const homeName = named('gate.home', ZONE_LOOK[HOME].tint);

  /** One portal: `where` is the zone it stands in, `zone` the one its bridge belongs to. */
  function portal(zone, end) {
    const where = end === 'main' ? HOME : zone;
    const gate = GATES[zone][end];
    const { yaw } = gate;
    const tint = B.Color3.FromHexString(ZONE_LOOK[end === 'main' ? zone : HOME].tint);
    const node = new B.TransformNode(`Portal ${zone} ${end}`, scene);
    node.position.set(gate.x, 0, gate.z);
    node.rotation.y = yaw;

    // The board's front is toward whoever walks outward, its back toward whoever comes home.
    const sign = board(`Gate name ${zone} ${end}`, names[zone], 1.9, 0.5, scene, homeName);
    sign.parent = node;
    sign.position.y = 2.62;
    for (const mesh of sign.getChildMeshes()) mesh.freezeWorldMatrix();

    // One still ring of light. It used to be two swirls and a stream of sparks;
    // the owner: "simpler portals, especially the moving parts".
    const disc = B.MeshBuilder.CreatePlane(`Portal light ${zone} ${end}`, { size: LIGHT.r * 2, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
    const mat = new B.StandardMaterial(disc.name, scene);
    mat.emissiveColor = tint;
    mat.diffuseColor = mat.specularColor = B.Color3.Black();
    mat.disableLighting = true;
    mat.opacityTexture = rim;
    mat.alphaMode = B.Constants.ALPHA_ADD;
    mat.disableDepthWrite = true;
    mat.fogEnabled = false; // light added to mist would only make a brighter mist: animate() takes it out instead
    disc.material = mat;
    disc.parent = node;
    disc.position.y = LIGHT.y;
    disc.isPickable = false;
    for (const layer of scene.effectLayers || []) layer.addExcludedMesh?.(disc);

    assignZone(node, where);
    return {
      where, mat,
      seen: watch(scene, [gate.x - 1.2, 0, gate.z - 1.2], [gate.x + 1.2, 2.4, gate.z + 1.2], { range: 20 }),
    };
  }
  const names = Object.fromEntries(Object.keys(GATES).map((zone) => [zone, named(`zone.${zone}`, ZONE_LOOK[zone].tint)]));
  const portals = Object.keys(GATES).flatMap((zone) => [portal(zone, 'main'), portal(zone, 'home')]);

  // ---- the banks of cloud, which thin out for a camera that is inside one
  const banks = scene.meshes.filter((m) => /^Cloud bank/.test(m.name)).map((mesh) => {
    const zone = mesh.name.match(/^Cloud bank (\w+)/)[1];
    const where = mesh.layerMask === maskOf(HOME) ? HOME : zone;
    return { mesh, where, gate: GATES[zone][where === HOME ? 'main' : 'home'] };
  });

  /** How far a point is from the middle of the mist on the bridge that starts at `gate`. */
  const fromSeam = (gate, p) => {
    const { out, side } = fromGate(gate, p.x, p.z);
    return Math.hypot(out - wayOf(currentZone()) * SEAM, side, p.y - 0.8);
  };
  /** The bridges in the zone that is showing, as [zone, gate]. */
  const showing = () => (currentZone() === HOME
    ? Object.entries(GATES).map(([zone, { main }]) => [zone, main])
    : [[currentZone(), GATES[currentZone()].home]]);

  return {
    blockers: Object.entries(GATES).flatMap(([zone, ends]) => Object.entries(ends).flatMap(([end, gate]) =>
      [-1.45, -1.05, 1.05, 1.45].map((side) => ({
        zone: end === 'main' ? HOME : zone,
        x: gate.x + Math.cos(gate.yaw) * side, z: gate.z - Math.sin(gate.yaw) * side,
        hx: 0.18, hz: 0.18, top: 2.2, base: 0,
      })))),

    /** Keep somebody walking a bridge between its rails. */
    rail(p) {
      if (p.y < -0.3 || p.y > 0.65) return;
      const way = wayOf(currentZone());
      for (const [, gate] of showing()) {
        const { out, side } = fromGate(gate, p.x, p.z);
        if (out * way < 0.9 || out * way > SEAM + 2 || Math.abs(side) <= RAIL || Math.abs(side) > 1.1) continue;
        const back = Math.sign(side) * RAIL - side;
        p.x += Math.cos(gate.yaw) * back;
        p.z -= Math.sin(gate.yaw) * back;
        return;
      }
    },

    /**
     * Has somebody walking at `p` passed the seam on the planks? Then the zone they are in now,
     * how much the world has turned about them, and `carry`, which moves a
     * point from the one bridge to the same place on the other.
     */
    crossing(p) {
      const way = wayOf(currentZone());
      for (const [zone, from] of showing()) {
        const { out, side } = fromGate(from, p.x, p.z);
        const past = out * way - SEAM;
        // On the planks and nowhere else: past them, or flying over, it is only a cloud.
        if (past < SLACK || past > 2 || Math.abs(side) > BRIDGE.half || p.y < -0.3 || p.y > 1.2) continue;
        const to = GATES[zone][way > 0 ? 'home' : 'main'];
        return {
          zone: way > 0 ? zone : HOME,
          turn: to.yaw - from.yaw,
          carry(v) {
            const { out, side } = fromGate(from, v.x, v.z);
            const along = out - way * 2 * SEAM;
            v.x = to.x + Math.sin(to.yaw) * along + Math.cos(to.yaw) * side;
            v.z = to.z + Math.cos(to.yaw) * along - Math.sin(to.yaw) * side;
          },
        };
      }
      return null;
    },

    /** How deep in the mist `p` is, 0 to 1. */
    mist(p) {
      let near = Infinity;
      for (const [, gate] of showing()) near = Math.min(near, fromSeam(gate, p));
      return smooth((5.6 - near) / 3.6);
    },

    /**
     * How far along a bridge somebody walking is, or null off it: metres past
     * its portal, and the heading that runs along it. Somebody who `was` on it
     * still counts until the camera behind them is through the portal too.
     */
    along(p, was) {
      if (p.y < -0.5 || p.y > 1.2) return null;
      const way = wayOf(currentZone());
      for (const [, gate] of showing()) {
        const { out, side } = fromGate(gate, p.x, p.z);
        if (out * way > (was ? -4.8 : -1.1) && out * way < SEAM + 2 && Math.abs(side) < (was ? 1.6 : 0.9)) return { past: out * way, yaw: gate.yaw };
      }
      return null;
    },

    /** Every frame: what the mist takes away. */
    animate(fog, eye) {
      const zone = currentZone();
      for (const one of portals) {
        // Light is added on top of the fog, so what fog would have hidden has to be hidden here.
        const on = one.where === zone && one.seen();
        const clear = on ? Math.exp(-((fog * one.seen.distance) ** 2)) : 0;
        if (on) one.mat.alpha = 0.35 * clear * Math.min(1, 0.3 + one.seen.distance / 4); // no flash in the eye on the way through
      }
      // The bank lies from a little before the seam to well past it: gone for an eye anywhere inside.
      for (const bank of banks) {
        if (bank.where !== zone) continue;
        const { out, side } = fromGate(bank.gate, eye.x, eye.z);
        const deep = out * wayOf(zone) - SEAM;
        const off = Math.hypot(deep < 0 ? deep : Math.max(0, deep - 7), side, eye.y - 0.8);
        bank.mesh.visibility = smooth((off - 3.2) / 1.8);
      }
    },
  };
}
