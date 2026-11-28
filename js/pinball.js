/* =============================================================================
 * pinball.js — Sugarflip's machine: the arcade's first that is not an upright.
 *
 * Sugarflip is a pinball table, so its machine is one: a chocolate cabinet on
 * four chrome legs, standing a little higher at the back as a real table
 * does, with a coin door, a lockdown bar, a flipper button in each side and a
 * candy-cane plunger. Under the glass, the playfield is the game's own table in
 * miniature — the arch, three lollipop bumpers, the row of gummy bears, the
 * conveyor climbing the left side and crossing the top, the mixing vat, the
 * candy floss in the right orbit, the four sweet jars, two marshmallows, two
 * wooden spoons and a gumball — laid out from the game's js/table.js numbers
 * and painted in its palette. At the far end stands the lit backbox, its
 * backglass the candy factory at night with its chimneys puffing candy-coloured
 * smoke under the SUGARFLIP wordmark, and a dot-matrix strip along the bottom
 * that carries the arcade's tagline and PLAY, the two things on it that speak.
 *
 * WHY IN CODE AND NOT FROM THE BLENDER KIT. The kit's cabinets are uprights
 * with their lettering baked in, and cabinets.js spends a page undoing that.
 * The islands since MiniMaze are built in code, flat colour by vertex, and a
 * table is boxes, cylinders and two canvases: the same few lines, no GLB to
 * download, preload and keep a `?v=` in step for.
 *
 * HOW IT PLUGS IN. cabinets.js builds every machine the same way and only
 * asks a kind three things: how to build its body (`build`), where its screen
 * is and how to paint it (`screen`, `texture`, `draw`), and where the camera
 * dives to (`look`, `beta`). For an upright that is the CRT; here the screen
 * is the backglass, which breathes and lights up exactly as a CRT does, and the
 * dive goes not to the glass but down onto the playfield, where a player of
 * pinball actually looks.
 *
 * COST (PERFORMANCE.md, CLAUDE.md §5).
 *   - The body is ONE vertex-coloured matte mesh (cabinet, legs, rails, door,
 *     backbox), plus one mesh per glow colour: the game's neon along the sides
 *     and the backbox, and lemon in the coin slots. Merged once, frozen.
 *   - The playfield is one plane and one canvas, drawn ONCE. It is lit by the
 *     sky like anything else plus a little of its own light, and kept out of
 *     the glow layer, which would bloom a metre of cream into a white slab.
 *   - The backglass is the cabinet's screen: a canvas drawn twice in a visit
 *     (attract and lit) and again on a language switch, never per frame. Its
 *     breathing is the sine on emissive in cabinets.js animateCabinets.
 *   - Nothing moves, nothing casts (no cabinet does), nothing is instanced:
 *     there is one table in the sky.
 *
 * Coordinates: cabinet-local, as in cabinets.js — the front faces +Z and the
 * player stands there looking toward -Z, so the player's right is -X. Parts of
 * the cabinet hang from a node tilted by SLOPE; the backbox stands upright.
 * ========================================================================== */

import { mergeStatic } from './room.js';
import { t, gameText } from './i18n.js';

/** The game's palette (sugarflip DESIGN.md §5). */
const CHOC_DEEP = '#2b1610', CHOC = '#5b3322', CREAM = '#fff3df', PINK = '#ff5fa2',
  PINK_SOFT = '#ffb3d1', MINT = '#6fe0c0', LEMON = '#ffd84a', SKY = '#74c4ff',
  CHERRY = '#e8364f', GRAPE = '#9b6bff';
/** The game's wordmark face: system fonts only (hub §1). */
const ROUNDED = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif';
/** Flat colours for the body, a shade under the game's: the sky's light is a
 * 1.0 hemisphere plus a 1.15 sun (room.js SKY_LOOK), and true colour reads pale. */
const WOOD = '#4a2718', WOOD_DK = '#1e0f0a', CHROME = '#c9c6c4', CREAM_DK = '#eadbc0', CHERRY_DK = '#c62a40',
  SIDE_ART = '#e98bb5';

const W = .80;          // cabinet width
const D = 1.40;         // cabinet depth, front to back
const MID = .80;        // height of the tub's middle
const TUB = .22;        // the tub's height
const SLOPE = .07;      // rad: the back of the table stands higher than the front
const BB_Y = .94;       // the backbox's foot
const BB_H = .80;       // and its height
const BB_FRONT = -.60;  // its front face
const BB_D = .24;
const PF_BACK = -.62, PF_FRONT = .64, PF_W = .70; // the playfield, in the tilted frame

/** The playfield's canvas, sized to its plane's aspect. */
const PF_TEX = { width: 568, height: 1024 };

/**
 * The kind cabinets.js builds: see the header. `look` is the middle of the
 * playfield in cabinet-local metres, and `beta` the dive's angle from
 * straight up — a player standing at a table, looking down along it.
 */
export const TABLE = {
  kind: 'table',
  stand: 1.3,
  cinema: 1.5,
  beta: .95,
  screen: { y: BB_Y + .12 + .29, z: BB_FRONT + .004, width: .74, height: .58, tilt: 0 },
  texture: { width: 512, height: 400 },
  look: { y: .91, z: .02 },
  build: buildTable,
  draw: drawBackglass,
};

// ---------------------------------------------------------------------------
// The body
// ---------------------------------------------------------------------------

function buildTable(scene, holder, accent, label) {
  const B = BABYLON;
  const parts = [];

  const matte = new B.StandardMaterial(`${label} matte`, scene);
  matte.diffuseColor = new B.Color3(1, 1, 1); // the vertex colour carries it
  matte.specularColor = new B.Color3(.08, .07, .07);
  function glow(name, colour) {
    const mat = new B.StandardMaterial(`${label} ${name}`, scene);
    mat.disableLighting = true;
    mat.diffuseColor = B.Color3.Black();
    mat.specularColor = B.Color3.Black();
    mat.emissiveColor = colour;
    return mat;
  }
  const neon = glow('neon', accent.scale(.9));
  const lemon = glow('lemon', B.Color3.FromHexString(LEMON));

  const tilt = new B.TransformNode(`${label} tilt`, scene);
  tilt.parent = holder;
  tilt.position.y = MID;
  tilt.rotation.x = SLOPE; // positive lifts the -Z end: the back

  function part(mesh, look, parent, x, y, z) {
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    if (typeof look === 'string') {
      const c = B.Color3.FromHexString(look);
      const n = mesh.getTotalVertices();
      const rgba = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        rgba[i * 4] = c.r; rgba[i * 4 + 1] = c.g; rgba[i * 4 + 2] = c.b; rgba[i * 4 + 3] = 1;
      }
      mesh.setVerticesData(B.VertexBuffer.ColorKind, rgba, false);
      mesh.removeVerticesData(B.VertexBuffer.UVKind); // untextured: UVs would only stop the merge
      mesh.material = matte;
    } else mesh.material = look;
    parts.push(mesh);
    return mesh;
  }
  const box = (look, parent, x, y, z, width, height, depth) =>
    part(B.MeshBuilder.CreateBox(`${label} part`, { width, height, depth }, scene), look, parent, x, y, z);
  const rod = (look, parent, x, y, z, diameter, height, sides = 12) =>
    part(B.MeshBuilder.CreateCylinder(`${label} part`, { diameter, height, tessellation: sides }, scene), look, parent, x, y, z);

  // ---- the tub, tilted ----------------------------------------------------
  box(WOOD, tilt, 0, 0, 0, W, TUB, D);
  for (const side of [-1, 1]) {
    // Side art: a stripe of icing pink, and the game's neon above it.
    box(SIDE_ART, tilt, side * (W / 2 + .003), -.035, 0, .006, .05, D - .08);
    box(neon, tilt, side * (W / 2 + .006), .055, 0, .012, .018, D - .06);
    // Side rails standing proud of the playfield, and a flipper button each.
    box(CHROME, tilt, side * (W / 2 - .025), .135, 0, .05, .09, D);
    rod(neon, tilt, side * (W / 2 + .013), .05, .56, .05, .026).rotation.z = Math.PI / 2;
  }
  box(CHROME, tilt, 0, .165, D / 2 - .04, W, .045, .08); // the lockdown bar
  // The coin door, two lit slots, and the candy cane on the player's right.
  box(WOOD_DK, tilt, 0, -.02, D / 2 + .007, .34, .16, .014);
  for (const x of [-.07, .07]) box(lemon, tilt, x, -.015, D / 2 + .016, .04, .06, .01);
  rod(CREAM_DK, tilt, -.27, .045, D / 2 + .045, .024, .09, 8).rotation.x = Math.PI / 2;
  part(B.MeshBuilder.CreateSphere(`${label} part`, { diameter: .06, segments: 8 }, scene),
    CHERRY_DK, tilt, -.27, .045, D / 2 + .095);

  // ---- four chrome legs, the back two longer ------------------------------
  // Each leg's top is a corner of the tub's underside, carried through the
  // tilt, so the legs meet it whatever SLOPE says.
  const c = Math.cos(SLOPE), s = Math.sin(SLOPE);
  for (const x of [-.34, .34]) {
    for (const z of [-.62, .62]) {
      const top = MID - (TUB / 2) * c - z * s;
      const at = -(TUB / 2) * s + z * c;
      rod(CHROME, holder, x, top / 2, at, .05, top);
      rod(WOOD_DK, holder, x, .015, at, .09, .03); // levelling foot
    }
  }

  // ---- the backbox, upright -----------------------------------------------
  const bz = BB_FRONT - BB_D / 2;
  box(WOOD, holder, 0, BB_Y + BB_H / 2, bz, W, BB_H, BB_D);
  // Speaker panel under the backglass: two grilles.
  for (const x of [-.25, .25]) {
    rod(WOOD_DK, holder, x, BB_Y + .06, BB_FRONT + .004, .075, .008, 16).rotation.x = Math.PI / 2;
  }
  // Neon up both front edges and along the top.
  for (const side of [-1, 1]) box(neon, holder, side * (W / 2 + .004), BB_Y + BB_H / 2, BB_FRONT + .004, .014, BB_H, .014);
  box(neon, holder, 0, BB_Y + BB_H + .004, BB_FRONT + .004, W + .022, .014, .014);

  // ---- the playfield ------------------------------------------------------
  const tex = new B.DynamicTexture(`${label} playfield`, PF_TEX, scene, true);
  tex.hasAlpha = false;
  drawPlayfield(tex.getContext(), PF_TEX.width, PF_TEX.height);
  tex.update();
  // Seen along its length from a few metres off, so worth the sharper filter.
  tex.anisotropicFilteringLevel = 8;
  const pfMat = new B.StandardMaterial(`${label} playfield`, scene);
  pfMat.diffuseTexture = tex;
  pfMat.emissiveTexture = tex;
  // Lit by the sky, plus enough of its own that it reads as a lit table.
  pfMat.emissiveColor = new B.Color3(.42, .42, .42);
  // The glass over it, as a highlight: no transparent mesh to sort.
  pfMat.specularColor = new B.Color3(.15, .15, .15);
  pfMat.specularPower = 48;
  const playfield = B.MeshBuilder.CreatePlane(`${label} playfield`, { width: PF_W, height: PF_FRONT - PF_BACK }, scene);
  playfield.parent = tilt;
  playfield.position.set(0, TUB / 2 + .002, (PF_BACK + PF_FRONT) / 2);
  // A plane faces -Z with its texture's top at +Y. Pitch it face-up, which
  // puts the top toward the player, then turn it round: top to the far end.
  playfield.rotation.set(Math.PI / 2, Math.PI, 0);
  playfield.material = pfMat;
  playfield.isPickable = false;
  playfield.receiveShadows = true;
  for (const layer of scene.effectLayers || []) layer.addExcludedMesh?.(playfield);

  // ---- fold ---------------------------------------------------------------
  holder.computeWorldMatrix(true);
  tilt.computeWorldMatrix(true);
  // One cell of Infinity: a slot near x or z = 0 would split a cell of 1e6 in two.
  for (const m of mergeStatic(parts, { cell: Infinity, label })) m.setParent(holder);
  for (const m of holder.getChildMeshes()) m.freezeWorldMatrix();
  tilt.freezeWorldMatrix();
  for (const mat of [matte, neon, lemon, pfMat]) mat.freeze();
}

// ---------------------------------------------------------------------------
// The playfield, in the game's own table units (sugarflip/js/table.js)
// ---------------------------------------------------------------------------

/** The conveyor's path, x and y from the game's RAMP.path. */
const RAMP = [[100, 470], [100, 410], [100, 350], [100, 290], [102, 230], [110, 175], [130, 128], [165, 92],
  [205, 70], [234, 64], [263, 70], [303, 92], [338, 128], [368, 170], [390, 215], [400, 265], [403, 320],
  [403, 380], [402, 440], [402, 500], [402, 560], [402, 610], [402, 652]];

function drawPlayfield(ctx, w, h) {
  const line = (pts, colour, width) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke();
  };
  const disc = (x, y, r, colour) => dot(ctx, x, y, r, colour);

  // The wood round the edge, then the table in its own units, scaled to fit.
  ctx.fillStyle = CHOC;
  ctx.fillRect(0, 0, w, h);
  const k = h / 1040;
  ctx.save();
  ctx.translate((w - 500 * k) / 2, 4 * k);
  ctx.scale(k, k);

  const field = new Path2D();
  field.moveTo(12, 1040);
  field.lineTo(12, 250);
  field.arc(250, 250, 238, Math.PI, 0);
  field.lineTo(488, 1040);
  field.closePath();
  // The game's own floor since its repaint: deep berry, not cream.
  const floor = ctx.createLinearGradient(0, 0, 0, 1040);
  floor.addColorStop(0, '#2c0b28');
  floor.addColorStop(0.35, '#561743');
  floor.addColorStop(0.7, '#4a133a');
  floor.addColorStop(1, '#25091c');
  ctx.fillStyle = floor;
  ctx.fill(field);
  // Candy stripes, faint, under everything.
  ctx.save();
  ctx.clip(field);
  ctx.fillStyle = 'rgba(255,140,200,.08)';
  for (let x = -1100; x < 560; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 1040); ctx.lineTo(x + 26, 1040); ctx.lineTo(x + 1066, 0); ctx.lineTo(x + 1040, 0);
    ctx.fill();
  }
  // The rainbow pinwheel under the bumpers, and the giant peppermint with
  // its chocolate pool under the jars, as the game paints them.
  [PINK, LEMON, MINT, SKY, GRAPE, CHERRY].forEach((colour, i) => {
    for (const j of [i, i + 6]) {
      ctx.beginPath();
      ctx.moveTo(234, 248);
      ctx.arc(234, 248, 132, j * Math.PI / 6, (j + 1) * Math.PI / 6);
      ctx.fillStyle = colour;
      ctx.fill();
    }
  });
  disc(234, 606, 142, '#fbf3f6');
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(234, 606);
    ctx.arc(234, 606, 142, i * Math.PI / 4, i * Math.PI / 4 + 0.32);
    ctx.fillStyle = CHERRY;
    ctx.fill();
  }
  disc(234, 606, 100, CHOC);
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 6;
    disc(234 + Math.cos(a) * 120, 606 + Math.sin(a) * 110, 7, i % 2 ? PINK : LEMON);
  }
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#a86e48';
  ctx.stroke(field);

  // Walls, guides and the deflector.
  line([[456, 1040], [456, 300]], CHOC, 7);
  line([[412, 492], [412, 290]], CHOC, 7);
  line([[456, 300], [488, 282]], CREAM_DK, 4);
  line([[12, 292], [64, 344]], PINK, 10);
  for (const x of [159, 209, 259, 309]) line([[x, 96], [x, 140]], CHOC, 5);
  line([[12, 560], [44, 612]], CHOC, 6);
  line([[456, 560], [424, 612]], CHOC, 6);
  line([[48, 650], [48, 800], [148, 858]], CHOC, 6);
  line([[420, 650], [420, 800], [320, 858]], CHOC, 6);

  // The conveyor: a belt with its slats, on its base block.
  ctx.fillStyle = CHOC;
  ctx.fillRect(76, 380, 48, 90);
  line(RAMP, CREAM_DK, 34);
  line(RAMP, '#7a4128', 26);
  ctx.setLineDash([3, 7]);
  line(RAMP, '#a8693f', 20);
  ctx.setLineDash([]);

  // Top lanes: three sugar cubes, a lamp under each.
  for (const x of [184, 234, 284]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(x - 13, 105, 26, 26, 5); ctx.fill();
    ctx.strokeStyle = '#e8d8c8'; ctx.lineWidth = 2; ctx.stroke();
    disc(x, 160, 7, LEMON);
  }

  // The lollipops: a pink spiral on white, and the two gumdrops by the vat.
  [[184, 215, CREAM], [284, 215, CREAM], [234, 290, CREAM]].forEach(([x, y, colour]) => {
    disc(x + 3, y + 4, 26, 'rgba(10,0,8,.35)');
    disc(x, y, 25, colour);
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = i / 60 * Math.PI * 5, r = 2 + i / 60 * 20;
      if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x, y);
    }
    ctx.strokeStyle = PINK; ctx.lineWidth = 4.5; ctx.stroke();
  });
  [[336, 196, GRAPE], [358, 254, '#ff9a3c']].forEach(([x, y, colour]) => {
    disc(x + 3, y + 4, 17, 'rgba(10,0,8,.35)');
    disc(x, y, 16, colour);
    disc(x - 5, y - 5, 5, 'rgba(255,255,255,.55)');
  });
  // The stand-ups: jelly beans on the left wall, chocolate chips by the vat.
  [492, 518, 544].forEach((y, i) => {
    ctx.fillStyle = [PINK, LEMON, MINT][i];
    ctx.beginPath(); ctx.roundRect(16, y, 12, 18, 3); ctx.fill();
  });
  [318, 344, 370].forEach((y) => {
    ctx.fillStyle = CHOC;
    ctx.beginPath(); ctx.roundRect(400, y, 12, 18, 3); ctx.fill();
  });

  // The gummy bears.
  [[189, GRAPE], [219, CHERRY], [249, LEMON], [279, MINT]].forEach(([x, colour]) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.ellipse(x, 436, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
    disc(x, 421, 7, colour);
    disc(x - 5, 415, 3, colour);
    disc(x + 5, 415, 3, colour);
  });

  // The mixing vat, the candy floss in the orbit lane, and the gate lamps.
  disc(350, 372, 22, CHOC);
  disc(350, 372, 15, PINK);
  disc(346, 368, 6, PINK_SOFT);
  line([[412, 430], [456, 430]], CREAM_DK, 3);
  for (const [dx, dy, r] of [[0, 0, 12], [-8, -6, 8], [8, -5, 9], [0, -11, 8]]) disc(434 + dx, 428 + dy, r, SKY);
  for (let i = 0; i < 3; i++) disc(318 - i * 22, 430 + i * 22, 6, LEMON);
  disc(332, 404, 6, PINK);
  disc(100, 512, 7, LEMON);

  // The four sweet jars, filling.
  [[174, 600, PINK], [214, 612, GRAPE], [254, 612, '#7a4128'], [294, 600, SKY]].forEach(([x, y, colour]) => {
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.roundRect(x - 13, y - 15, 26, 32, 6); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(x - 11, y - 2, 22, 17, 4); ctx.fill();
    ctx.fillStyle = CHERRY;
    ctx.fillRect(x - 11, y - 20, 22, 6);
  });
  disc(234, 540, 11, LEMON);   // the party lamp
  disc(234, 846, 9, PINK);     // ball save
  for (const x of [30, 438]) disc(x, 760, 7, CHERRY);

  // Marshmallows, kickbacks, and the candy cane in the launch lane.
  for (const tri of [[[84, 690], [84, 770], [130, 800]], [[384, 690], [384, 770], [338, 800]]]) {
    ctx.beginPath(); tri.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = '#ffeef4'; ctx.fill();
    ctx.strokeStyle = PINK_SOFT; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();
  }
  for (const x of [30, 438]) { disc(x, 850, 14, CHERRY); disc(x, 850, 7, CREAM); }
  for (let y = 962; y < 1040; y += 10) {
    ctx.fillStyle = (y / 10) % 2 < 1 ? CHERRY : '#ffffff';
    ctx.fillRect(466, y, 12, 10);
  }

  // The wooden spoons, at rest.
  [[150, 872, .56], [318, 872, Math.PI - .56]].forEach(([x, y, a]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = '#c98b52';
    ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(72, -3); ctx.lineTo(72, 3); ctx.lineTo(4, 6); ctx.fill();
    ctx.fillStyle = '#d9a066';
    ctx.beginPath(); ctx.ellipse(4, 0, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b8743e';
    ctx.beginPath(); ctx.ellipse(4, 0, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  // The apron across the bottom, with its two little cards.
  ctx.fillStyle = CHOC;
  ctx.beginPath();
  ctx.moveTo(12, 1040); ctx.lineTo(12, 940); ctx.lineTo(176, 968); ctx.lineTo(292, 968); ctx.lineTo(456, 940); ctx.lineTo(456, 1040);
  ctx.fill();
  ctx.fillStyle = CREAM_DK;
  ctx.fillRect(56, 984, 70, 36);
  ctx.fillRect(342, 984, 70, 36);

  // And the gumball, mid-flight.
  disc(306, 712, 15, 'rgba(43,22,16,.22)');
  const ball = ctx.createRadialGradient(296, 700, 2, 300, 704, 13);
  ball.addColorStop(0, '#ffe3ef');
  ball.addColorStop(.35, PINK);
  ball.addColorStop(1, '#c23a78');
  disc(300, 704, 12, ball);
  ctx.restore();

  // The glass: two soft diagonal sheens across the lot.
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.beginPath(); ctx.moveTo(w * .62, 0); ctx.lineTo(w * .86, 0); ctx.lineTo(w * .2, h); ctx.lineTo(-w * .04, h); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.06)';
  ctx.beginPath(); ctx.moveTo(w * .95, 0); ctx.lineTo(w * 1.02, 0); ctx.lineTo(w * .36, h); ctx.lineTo(w * .29, h); ctx.fill();
}

// ---------------------------------------------------------------------------
// The backglass: the cabinet's screen, painted as cabinets.js paints a CRT
// ---------------------------------------------------------------------------

/** A repeatable scatter: same stars every visit. */
const hash = (i, k) => Math.abs(Math.sin(i * k) * 43758.5453) % 1;

function drawBackglass(ctx, w, h, game, accent, icon, lit) {
  ctx.save();
  // The factory on the night shift, its ovens lighting the sky pink.
  const sky = ctx.createLinearGradient(0, 0, 0, h * .8);
  sky.addColorStop(0, lit ? '#3b1d63' : '#28123f');
  sky.addColorStop(1, lit ? '#b23a78' : '#7c2656');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,243,223,.75)';
  for (let i = 0; i < 36; i++) ctx.fillRect(hash(i, 12.9898) * w, hash(i, 78.233) * h * .55, 2, 2);

  // Three candy-cane chimneys, smoke in every flavour drifting off them.
  const roof = h * .64;
  const chimneys = [[.2, .44], [.33, .38], [.46, .47]];
  const flavours = [PINK_SOFT, MINT, SKY, LEMON];
  chimneys.forEach(([fx, ft], n) => {
    const x = fx * w, top = ft * h;
    for (let k = 0; k < 4; k++) {
      const r = 9 + k * 5;
      dot(ctx, x + 8 + k * 17, top - 14 - k * 21, r, flavours[(n + k) % 4]);
      dot(ctx, x + 18 + k * 17, top - 10 - k * 21, r * .7, flavours[(n + k) % 4]);
    }
    for (let y = top, i = 0; y < roof; y += 9, i++) {
      ctx.fillStyle = i % 2 ? CREAM : CHERRY;
      ctx.fillRect(x - 10, y, 20, Math.min(9, roof - y));
    }
  });

  // The hall: a sawtooth roof, lit windows, and the conveyor out of the door.
  ctx.fillStyle = CHOC_DEEP;
  ctx.beginPath();
  ctx.moveTo(w * .06, h * .86);
  ctx.lineTo(w * .06, roof);
  const teeth = 6, span = w * .64 / teeth;
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(w * .06 + span * i, roof - h * .07);
    ctx.lineTo(w * .06 + span * (i + 1), roof);
  }
  ctx.lineTo(w * .94, roof + h * .04);
  ctx.lineTo(w * .94, h * .86);
  ctx.fill();
  ctx.fillStyle = lit ? '#ffe27a' : LEMON;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 7; i++) ctx.fillRect(w * .09 + i * w * .085, roof + h * .04 + row * h * .075, w * .05, h * .045);
  }
  ctx.fillStyle = '#120805';
  ctx.fillRect(w * .72, roof + h * .09, w * .1, h * .13);
  ctx.fillStyle = '#7a4128';
  ctx.fillRect(w * .72, h * .78, w * .28, h * .025);
  [PINK, MINT, LEMON].forEach((colour, i) => dot(ctx, w * (.77 + i * .08), h * .765, h * .017, colour));

  // The wordmark, in the game's own rounded face.
  const title = (game.title || 'Sugarflip').toUpperCase();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = h * .19;
  ctx.font = `800 ${size}px ${ROUNDED}`;
  const width = ctx.measureText(title).width;
  if (width > w * .84) size *= w * .84 / width;
  ctx.font = `800 ${size}px ${ROUNDED}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * .2;
  ctx.strokeStyle = CHOC_DEEP;
  ctx.strokeText(title, w / 2, h * .17 + size * .06);
  ctx.lineWidth = size * .12;
  ctx.strokeStyle = PINK;
  ctx.strokeText(title, w / 2, h * .17);
  ctx.fillStyle = CREAM;
  ctx.fillText(title, w / 2, h * .17);

  // The dot-matrix strip: the only words that change, in the arcade's language.
  const band = h * .86;
  ctx.fillStyle = '#140a06';
  ctx.fillRect(0, band, w, h - band);
  const dmd = lit ? '#ffb43a' : 'rgba(255,160,40,.6)';
  const tagline = gameText(game, 'tagline');
  ctx.fillStyle = dmd;
  if (tagline) {
    ctx.font = `600 ${Math.round(h * .045)}px system-ui, sans-serif`;
    ctx.fillText(fit(ctx, tagline, w * .9), w / 2, band + h * .04);
  }
  ctx.fillStyle = lit ? '#ffd08a' : 'rgba(250,145,16,.55)';
  ctx.font = `700 ${Math.round(h * .05)}px system-ui, sans-serif`;
  ctx.fillText(t('screen.play'), w / 2, band + h * .1);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  for (let y = band; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  for (let x = 0; x < w; x += 3) ctx.fillRect(x, band, 1, h - band);

  // A frame of bulbs.
  for (let x = 12; x < w; x += 25) {
    dot(ctx, x, 7, 3.5, (x / 25) % 2 < 1 ? LEMON : PINK);
  }
  for (let y = 32; y < band; y += 25) {
    dot(ctx, 7, y, 3.5, (y / 25) % 2 < 1 ? PINK : LEMON);
    dot(ctx, w - 7, y, 3.5, (y / 25) % 2 < 1 ? PINK : LEMON);
  }
  ctx.restore();
}

function dot(ctx, x, y, r, colour) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
}

function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(cut + '…').width > maxWidth) cut = cut.slice(0, -1);
  return cut + '…';
}
