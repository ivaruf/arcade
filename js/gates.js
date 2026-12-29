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
 * in the opening, and what turns and drifts.
 * ========================================================================== */

import { GATES, SEAM, ZONE_LOOK, assignZone, currentZone, fromGate, maskOf } from './room.js';
import { board, enamel, lettering, redraws } from './signs.js';
import { watch } from './moving.js';
import { t } from './i18n.js';

const HOME = 'together';
const SWIRL = { y: 1.1, r: 0.86 }; // the middle of the arch, and just inside it
const SLACK = 0.3; // past the seam before the zone changes, so standing on it does not flicker
const TUBE = 3; // how wide the crossing is, for whoever flies it
const RAIL = 0.62;

const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** Which way along a gate the bridge runs: out from the main island, back from a landing. */
const wayOf = (zone) => (zone === HOME ? 1 : -1);

/** Three arms of light winding in to a clear middle, and out to nothing at the rim. */
function swirlTexture(scene) {
  const S = 256;
  const texture = new BABYLON.DynamicTexture('Portal swirl', { width: S, height: S }, scene, true);
  const c = texture.getContext();
  c.fillStyle = '#000';
  c.fillRect(0, 0, S, S);
  c.globalCompositeOperation = 'lighter';
  for (let arm = 0; arm < 3; arm++) {
    for (let i = 0; i < 240; i++) {
      const k = i / 240;
      const a = arm / 3 * Math.PI * 2 + k * 4.4;
      const r = 14 + k * 108;
      const strength = Math.sin(k * Math.PI) ** 1.2 * 0.17;
      const size = 6 + k * 16;
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      const dot = c.createRadialGradient(x, y, 0, x, y, size);
      dot.addColorStop(0, `rgba(255,255,255,${strength})`);
      dot.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = dot;
      c.fillRect(x - size, y - size, size * 2, size * 2);
    }
  }
  c.globalCompositeOperation = 'multiply';
  const rim = c.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
  rim.addColorStop(0, '#fff');
  rim.addColorStop(1, '#000');
  c.fillStyle = rim;
  c.fillRect(0, 0, S, S);
  texture.update();
  texture.getAlphaFromRGB = true;
  return texture;
}

function sparkTexture(scene) {
  const texture = new BABYLON.DynamicTexture('Portal spark', { width: 32, height: 32 }, scene, true);
  const c = texture.getContext();
  const dot = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  dot.addColorStop(0, 'rgba(255,255,255,1)');
  dot.addColorStop(0.35, 'rgba(255,255,255,.55)');
  dot.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = dot;
  c.fillRect(0, 0, 32, 32);
  texture.hasAlpha = true;
  texture.update();
  return texture;
}

export function createGates(scene) {
  const B = BABYLON;
  const arms = swirlTexture(scene);
  const spark = sparkTexture(scene);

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

    // Two swirls, one inside the other and turning against it.
    const swirls = [[1, 0.8, 1], [0.8, 0.55, -1]].map(([size, strength, turn], i) => {
      const disc = B.MeshBuilder.CreatePlane(`Portal swirl ${zone} ${end} ${i}`, { size: SWIRL.r * 2 * size, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      const mat = new B.StandardMaterial(disc.name, scene);
      mat.emissiveColor = i ? B.Color3.Lerp(tint, B.Color3.White(), 0.6) : tint;
      mat.diffuseColor = mat.specularColor = B.Color3.Black();
      mat.disableLighting = true;
      mat.opacityTexture = arms;
      mat.alphaMode = B.Constants.ALPHA_ADD;
      mat.disableDepthWrite = true;
      mat.fogEnabled = false; // light added to mist would only make a brighter mist: fade() takes it out instead
      disc.material = mat;
      disc.parent = node;
      disc.position.set(0, SWIRL.y, (i - 0.5) * 0.06);
      if (turn < 0) disc.scaling.x = -1;
      disc.isPickable = false;
      for (const layer of scene.effectLayers || []) layer.addExcludedMesh?.(disc);
      return { disc, mat, strength, turn };
    });

    // Sparks off the rim of the opening, drifting through it and up.
    const sparks = new B.ParticleSystem(`Portal sparks ${zone} ${end}`, 40, scene);
    const s = Math.sin(yaw), c = Math.cos(yaw);
    sparks.particleTexture = spark;
    sparks.emitter = new B.Vector3(gate.x, SWIRL.y, gate.z);
    sparks.startPositionFunction = (_world, at) => {
      const a = Math.random() * Math.PI * 2, side = Math.cos(a) * SWIRL.r * 0.95;
      at.set(gate.x + c * side, SWIRL.y + Math.max(-0.95, Math.sin(a) * SWIRL.r * 0.95), gate.z - s * side);
    };
    sparks.startDirectionFunction = (_world, dir) => {
      const along = (Math.random() - 0.5) * 0.7, side = (Math.random() - 0.5) * 0.3;
      dir.set(s * along + c * side, 0.12 + Math.random() * 0.25, c * along - s * side);
    };
    sparks.minEmitPower = sparks.maxEmitPower = 1;
    sparks.minSize = 0.025;
    sparks.maxSize = 0.07;
    sparks.minLifeTime = 1.2;
    sparks.maxLifeTime = 2.6;
    sparks.emitRate = 14;
    sparks.updateSpeed = 1 / 60;
    sparks.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    sparks.color1 = new B.Color4(tint.r, tint.g, tint.b, 1);
    sparks.color2 = new B.Color4(1, 0.95, 0.85, 1);
    sparks.colorDead = new B.Color4(tint.r * 0.4, tint.g * 0.4, tint.b * 0.4, 0);
    sparks.layerMask = maskOf(where);

    assignZone(node, where);
    return {
      where, zone, gate, swirls, sparks,
      seen: watch(scene, [gate.x - 1.2, 0, gate.z - 1.2], [gate.x + 1.2, 2.4, gate.z + 1.2], { range: 20 }),
    };
  }
  const names = Object.fromEntries(Object.keys(GATES).map((zone) => [zone, named(`zone.${zone}`, ZONE_LOOK[zone].tint)]));
  const portals = Object.keys(GATES).flatMap((zone) => [portal(zone, 'main'), portal(zone, 'home')]);

  // ---- the wheels: "Turning gear <where> <number> <teeth>", meshing by turning against the next
  const gears = [];
  for (const mesh of scene.meshes) {
    const [, set, number, teeth] = mesh.name.match(/^Turning gear (\w+) (\d+) (\d+)/) ?? [];
    if (!set) continue;
    mesh.computeWorldMatrix(true);
    const stand = set === 'stand';
    const yaw = stand ? GATES.action.home.yaw + 98 * Math.PI / 180 : GATES.action.main.yaw;
    const axis = new B.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    // Into the mesh's own space: the file's root is mirrored, and its axes with it.
    B.Vector3.TransformNormalToRef(axis, B.Matrix.Invert(mesh.parent.getWorldMatrix()), axis);
    gears.push({ mesh, axis: axis.normalize(), rate: 5 / teeth * (number % 2 ? 1 : -1), where: stand ? 'action' : HOME, seen: null });
  }
  for (const gear of gears) {
    const { x, y, z } = gear.mesh.getAbsolutePosition();
    gear.seen = watch(scene, [x - 0.6, y - 0.6, z - 0.6], [x + 0.6, y + 0.6, z + 0.6], { range: 16 });
  }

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
     * Has somebody at `p` walked past the seam? Then the zone they are in now,
     * how much the world has turned about them, and `carry`, which moves a
     * point from the one bridge to the same place on the other.
     */
    crossing(p) {
      const way = wayOf(currentZone());
      for (const [zone, from] of showing()) {
        const past = fromGate(from, p.x, p.z).out * way - SEAM;
        if (past < SLACK || past > 2 || fromSeam(from, p) > TUBE) continue;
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
     * its portal, and the heading that runs along it.
     */
    along(p) {
      if (p.y < -0.5 || p.y > 1.2) return null;
      const way = wayOf(currentZone());
      for (const [, gate] of showing()) {
        const { out, side } = fromGate(gate, p.x, p.z);
        if (out * way > -1.1 && out * way < SEAM + 2 && Math.abs(side) < 0.9) return { past: out * way, yaw: gate.yaw };
      }
      return null;
    },

    /** Every frame: what turns, and what the mist takes away. */
    animate(dt, fog, eye) {
      const zone = currentZone();
      for (const one of portals) {
        // Light is added on top of the fog, so what fog would have hidden has to be hidden here.
        const on = one.where === zone && one.seen();
        const clear = on ? Math.exp(-((fog * one.seen.distance) ** 2)) : 0;
        const lit = clear > 0.4;
        if (lit !== one.lit) { one.lit = lit; if (lit) one.sparks.start(); else { one.sparks.stop(); one.sparks.reset(); } }
        if (!on) continue;
        for (const { disc, mat, strength, turn } of one.swirls) {
          disc.rotation.z += turn * dt * 0.55;
          mat.alpha = strength * clear * Math.min(1, 0.3 + one.seen.distance / 4); // no flash in the eye on the way through
        }
      }
      for (const gear of gears) if (gear.where === zone && gear.seen()) gear.mesh.rotate(gear.axis, gear.rate * dt);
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
