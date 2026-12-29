/* =============================================================================
 * signs.js — the name board on each platform.
 *
 * There used to be a signpost on the welcome cloud too, with one arm per
 * platform turned to point at the real thing. It is gone, and what removed it
 * was not code: the four game islands now sit at the compass points AROUND the
 * welcome cloud, one per side, so every one of them is already in view from
 * where you arrive. Arms pointing at things you can see are clutter, and the
 * middle of the arrival island is the last place to put clutter.
 *
 * What remains is the beacons: a board on the mast of every platform, big
 * enough to read from the welcome cloud, in that platform's own colour. So you
 * do not hunt for a game — you look around, read the four boards, and fly.
 *
 * They are built here rather than in Blender for the same reason the cabinet
 * marquees are: only games.json knows what they should say, and a slug added
 * there has to grow a board without anyone opening Blender.
 *
 * Every board is TWO single-sided planes back to back rather than one
 * double-sided one. A double-sided plane shows the same UVs from behind, so
 * half the time you would be reading the text mirrored — which is exactly the
 * sort of thing that looks like a rendering bug rather than a sign.
 *
 * The lettering speaks the arcade's language (js/i18n.js). Each board keeps a
 * `draw` that paints its canvas from scratch, run once when it goes up and
 * once more on every `arcade:lang` — a language switch is a handful of canvas
 * redraws and texture uploads, and the render loop never hears about it
 * (PERFORMANCE.md: nothing per frame). Game names are names and stay; only
 * the platform names and the welcome board's sentences change.
 * ========================================================================== */

import { BEACONS, PLATFORMS, assignZone, zoneOf, NEWEST } from './room.js';
import { t, modeText } from './i18n.js';
import './version.js';

/** Every board's redraw, for the language switch. */
export const redraws = [];
document.addEventListener('arcade:lang', () => {
  for (const redraw of redraws) redraw();
});

const css = (c) => `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;

/** Fit full titles by sizing the type, rather than truncating game names. */
export function lettering(ctx, label, x, y, width, size, weight = 650) {
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const measured = ctx.measureText(label).width;
  if (measured > width) ctx.font = `${weight} ${size * width / measured}px system-ui, sans-serif`;
  ctx.fillText(label, x, y);
}

/**
 * Painted metal that can stand on the welcome cloud. PBR like the models, not
 * StandardMaterial: the two lamps over the cloud (main.js) fall off with
 * distance only for PBR, and anything else under them burns out to white.
 */
export function paint(scene, name, hex) {
  const mat = new BABYLON.PBRMaterial(name, scene);
  mat.albedoColor = BABYLON.Color3.FromHexString(hex).toLinearSpace();
  mat.metallic = 0.2;
  mat.roughness = 0.45;
  return mat;
}

/** Enamel face, brass reveal and a solid backing; distinct front/back faces. */
export function board(name, texture, width, height, scene, reverseTexture = texture) {
  const node = new BABYLON.TransformNode(name, scene);
  const edge = paint(scene, `${name}:edge`, '#574226');
  const body = BABYLON.MeshBuilder.CreateBox(`${name}:frame`, { width: width + .065, height: height + .065, depth: .09 }, scene);
  body.material = edge; body.parent = node; body.isPickable = false;
  for (const [turn, image] of [[0, texture], [Math.PI, reverseTexture]]) {
    image.hasAlpha = false;
    image.anisotropicFilteringLevel = 8;
    image.updateSamplingMode(BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
    const mat = new BABYLON.StandardMaterial(`${name}:ink:${turn}`, scene);
    mat.diffuseTexture = image; mat.emissiveTexture = image;
    mat.emissiveColor = BABYLON.Color3.White();
    mat.disableLighting = true; mat.specularColor = BABYLON.Color3.Black();
    const face = BABYLON.MeshBuilder.CreatePlane(`${name}:face`, { width, height }, scene);
    face.rotation.y = turn; face.position.z = turn === 0 ? -.047 : .047;
    face.material = mat; face.isPickable = false; face.parent = node;
    // Keep printed lettering crisp while the surrounding neon still glows.
    for (const layer of scene.effectLayers || []) if (layer.addExcludedMesh) layer.addExcludedMesh(face);
  }
  return node;
}

export function enamel(ctx, w, h, tint) {
  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, '#193639'); wash.addColorStop(1, '#0c2025');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#9d8966'; ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = tint; ctx.fillRect(w * .1, h * .08, w * .8, 3);
  for (const x of [21, w - 21]) for (const y of [21, h - 21]) {
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fillStyle = '#c2ae87'; ctx.fill();
  }
}

/** The lettered face of a shop on the main island; the board it sits on is in main-island.glb (gateways.py). */
export function shopSign(parent, key, width, height, y, z, tint) {
  const scene = parent.getScene();
  const W = 1024, H = Math.round(1024 * height / width);
  const texture = new BABYLON.DynamicTexture(`Shop ${key}`, { width: W, height: H }, scene, true);
  texture.anisotropicFilteringLevel = 8;
  const draw = () => {
    const c = texture.getContext();
    enamel(c, W, H, tint);
    c.fillStyle = '#fff1d2';
    lettering(c, t(key), W / 2, H * .55, W * .84, H * .58, 750);
    texture.update();
  };
  draw();
  redraws.push(draw);
  const ink = new BABYLON.StandardMaterial(`Shop ink ${key}`, scene);
  ink.disableLighting = true;
  ink.emissiveTexture = texture;
  ink.emissiveColor = ink.diffuseColor = ink.specularColor = BABYLON.Color3.Black();
  const face = BABYLON.MeshBuilder.CreatePlane(`Shop face ${key}`, { width, height }, scene);
  face.parent = parent; face.position.set(0, y, z); face.rotation.y = Math.PI;
  face.material = ink; face.isPickable = false;
  for (const layer of scene.effectLayers || []) layer.addExcludedMesh?.(face);
  return face;
}

function drawBeacon(ctx, w, h, titles, subtitle, modes, tint) {
  enamel(ctx, w, h, tint);
  ctx.fillStyle = '#c3b291';
  // "The marble garden" boards as MARBLE GARDEN; Norwegian names carry their
  // article on the end ("Kulehagen") and have nothing to strip.
  lettering(ctx, subtitle.replace(/^The /, '').toUpperCase(), w / 2, h * .22, w * .83, h * .1, 550);
  ctx.fillStyle = '#fff8e9';
  titles.forEach((title, i) => lettering(ctx, title, w / 2, h * (.51 + (i - (titles.length - 1) / 2) * .24), w * .85, h * (titles.length > 1 ? .18 : .27)));
  ctx.fillStyle = tint;
  lettering(ctx, modes, w / 2, h * .81, w * .85, h * .15, 600);
}

/**
 * Put up every sign in the sky. `cabinets` is what the machines actually
 * ended up as, so the signs describe the arcade that exists rather than the
 * one games.json hoped for.
 */
export function raiseSigns(scene, cabinets) {
  raiseWelcomeSign(scene);
  const byPlatform = new Map();
  for (const cabinet of cabinets) {
    if (!cabinet.game) continue;
    if (!byPlatform.has(cabinet.room)) byPlatform.set(cabinet.room, []);
    byPlatform.get(cabinet.room).push(cabinet);
  }

  // ---- the beacons --------------------------------------------------------
  for (const [id, mast] of Object.entries(BEACONS)) {
    const here = byPlatform.get(id);
    if (!here?.length) continue;
    const platform = PLATFORMS.find((p) => p.id === id);
    const tint = css(here[0].accent);

    const texture = new BABYLON.DynamicTexture(`beacon:${id}`, { width: 1536, height: 512 }, scene, true);
    const draw = () => {
      drawBeacon(
        texture.getContext(),
        1536, 512,
        here.map((c) => c.game.title),
        platform ? t(`platform.${platform.id}`) : '',
        modeText(here[0].game),
        tint,
      );
      texture.update();
    };
    draw();
    redraws.push(draw);

    const sign = board(`beacon:${id}`, texture, 4.8, 1.6, scene);
    sign.position.set(mast.x, mast.y + mast.top + 0.9, mast.z);
    // Face the welcome cloud, which is where anyone reading it is standing.
    sign.rotation.y = Math.atan2(-mast.x, -mast.z) + Math.PI;
    // Placed once and never moved again: no world matrix to recompute.
    for (const mesh of sign.getChildMeshes()) mesh.freezeWorldMatrix();
    assignZone(sign, zoneOf(id));
  }
  if (byPlatform.has('welcome')) raiseNewSign(scene, css(byPlatform.get('welcome')[0].accent));
}

/** Over the newest game's machine on the welcome cloud. */
function raiseNewSign(scene, tint) {
  const texture = new BABYLON.DynamicTexture('newest', { width: 768, height: 192 }, scene, true);
  const draw = () => {
    const ctx = texture.getContext();
    enamel(ctx, 768, 192, tint);
    ctx.fillStyle = '#fff8e9';
    lettering(ctx, t('sign.new'), 384, 104, 640, 88);
    texture.update();
  };
  draw();
  redraws.push(draw);
  const sign = board('newest', texture, 1.12, .28, scene);
  sign.position.set(NEWEST.x, 2.42, NEWEST.z + .1);
  sign.rotation.y = NEWEST.yaw + Math.PI;
  for (const mesh of sign.getChildMeshes()) mesh.freezeWorldMatrix();
}

/** The lettering on the board behind you as you arrive (main_island() in gateways.py). */
function raiseWelcomeSign(scene) {
  const texture = new BABYLON.DynamicTexture('welcome:version', { width: 1536, height: 800 }, scene, true);
  const ctx = texture.getContext();
  const draw = () => {
    enamel(ctx, 1536, 800, '#82ebd7');
    ctx.fillStyle = '#a9c8c4';
    lettering(ctx, t('sign.welcome'), 768, 125, 1260, 52, 550);
    ctx.fillStyle = '#fff8e9';
    lettering(ctx, 'Gopher Cloud', 768, 275, 1280, 150, 750);
    ctx.fillStyle = '#82ebd7';
    lettering(ctx, `${globalThis.GOPHER_CLOUD_VERSION}  —  BETA`, 768, 430, 1250, 84, 650);
    ctx.strokeStyle = '#567b77'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(270, 525); ctx.lineTo(1266, 525); ctx.stroke();
    ctx.fillStyle = '#cfddd6';
    lettering(ctx, t('sign.fly'), 768, 610, 1230, 66, 550);
    lettering(ctx, t('sign.find'), 768, 700, 1230, 46, 450);
    texture.update();
  };
  texture.hasAlpha = false;
  texture.anisotropicFilteringLevel = 8;
  draw();
  redraws.push(draw);
  const mat = new BABYLON.StandardMaterial('welcome:version ink', scene);
  mat.disableLighting = true;
  // StandardMaterial adds the emissive color to its texture: no added white.
  mat.emissiveColor = BABYLON.Color3.Black();
  mat.emissiveTexture = texture;
  mat.diffuseColor = mat.specularColor = BABYLON.Color3.Black();
  const face = BABYLON.MeshBuilder.CreatePlane('welcome:version face', { width: 2.30, height: 1.20 }, scene);
  face.position.set(0, 1.12, 6.75 - 0.125); // its front is toward the island's middle
  face.material = mat;
  face.isPickable = false;
  for (const layer of scene.effectLayers || []) layer.addExcludedMesh?.(face);
  face.freezeWorldMatrix();
}
