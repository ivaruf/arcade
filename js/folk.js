/**
 * folk.js — the other gophers, drawn.
 *
 * ONE RIG'S WORTH OF DRAW CALLS, HOWEVER MANY THERE ARE. The gopher is some
 * forty meshes, and forty times a crowd is what would take an old tablet down.
 * So the model is folded once into one mesh per joint (body, head, two arms,
 * two legs, tail, cloud), painted by vertex (moving.js foldRigid), and every
 * gopher is instances of those eight on joints of its own. Hats are the same:
 * built once per item, folded to one painted mesh and worn as instances. Left
 * at one mesh per colour they were 168 of the 190 draw calls twenty gophers
 * cost (2026-12-29); they give up only their own degree of gloss.
 *
 * What a remote gopher gives up against yours (gopher.js): it does not blink,
 * its scarf hangs still, and its walk is read off how fast it is moving.
 *
 * How many are drawn follows the quality tier: a potato sees the nearest four.
 * Names are DOM over the canvas, like every other word in the arcade.
 */
import { foldRigid, whiteCopy } from './moving.js';
import { makeAccessories, ACCESSORIES } from './wardrobe.js';
import { tier } from './quality.js';

const DRAWN = { full: 24, lighter: 12, potato: 4 };
export const drawn = () => DRAWN[tier()] ?? 12;
const NAMED = 14, NAME_RANGE = 16, NAME_HIGH = 22; // how many names at once, how near in metres, and a tag's height in px
const JOINTS = ['Body', 'Head', 'ArmL', 'ArmR', 'LegL', 'LegR', 'Tail', 'Cloud'];
const PARENT = { Head: 'Body', ArmL: 'Body', ArmR: 'Body', LegL: 'Body', LegR: 'Body', Tail: 'Body' };
const LIFT = 0.2759; // how much higher the riding model stands than the walking one
const FADE_MS = 4000; // unheard of for this long: on the way out
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export async function createFolk(scene, shadows, names) {
  const B = BABYLON;
  const loaded = await B.SceneLoader.ImportMeshAsync('', './assets/3d/', 'gopher-scarf-cloud.glb', scene);
  for (const g of loaded.animationGroups) g.stop();
  const root = loaded.meshes[0];
  const all = root.getDescendants(false);
  const node = Object.fromEntries(JOINTS.map((n) => [n, all.find((d) => d.name === n)]));
  // Which joint moves this mesh: the nearest one above it, itself included.
  const jointOf = (m) => { let n = m; while (n && !JOINTS.includes(n.name)) n = n.parent; return n?.name; };
  const rest = {}, parts = {};
  for (const j of JOINTS) rest[j] = node[j].position.clone();
  const fur = root.getChildMeshes().find((m) => m.material?.name === 'CreamFur').material;
  const white = whiteCopy(fur, 'folkFur');
  const groups = Object.fromEntries(JOINTS.map((j) => [j, []]));
  for (const m of root.getChildMeshes()) if (m.getTotalVertices() > 0) groups[jointOf(m)]?.push(m);
  // Each fold is made in its joint's own space: stand-in nodes, because the joints are themselves among the meshes.
  const rootScale = root.scaling.clone(), rootTurn = root.rotationQuaternion?.clone() ?? B.Quaternion.Identity();
  for (const j of JOINTS) {
    node[j].computeWorldMatrix(true);
    const stand = new B.TransformNode(`folk:${j}`, scene);
    node[j].getWorldMatrix().decompose(stand.scaling, stand.rotationQuaternion = new B.Quaternion(), stand.position);
    parts[j] = { stand };
  }
  // Folding throws the parts away, and a mesh thrown away takes its children with it: the body would take the head.
  for (const list of Object.values(groups)) for (const m of list) m.setParent(null);
  for (const j of JOINTS) {
    const one = foldRigid(parts[j].stand, groups[j], white, `folk ${j}`) ?? single(groups[j][0], parts[j].stand);
    one.isVisible = false; // the mould; only its instances are seen
    parts[j].mesh = one;
  }
  root.dispose(false, false);

  /** A joint that is only one mesh (the tail) needs no folding, just the same paint and place. */
  function single(mesh, stand) {
    const c = mesh.material.albedoColor, n = mesh.getTotalVertices(), rgba = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) rgba.set([c.r, c.g, c.b, 1], i * 4);
    mesh.makeGeometryUnique();
    mesh.setVerticesData(B.VertexBuffer.ColorKind, rgba, false);
    mesh.material = white;
    mesh.setParent(stand);
    mesh.isPickable = false;
    return mesh;
  }

  const dummy = new B.TransformNode('folk:hats', scene);
  const paints = new Map();
  const wardrobe = makeAccessories(dummy, scene, null, { fold: true, materials: paints });
  const felt = whiteCopy(fur, 'folkHat');
  felt.roughness = 0.45;
  const lit = (m) => m.material.name !== 'Glass highlight' && m.material.emissiveColor.toLuminance() > 0;
  const made = {};
  function mould(id) {
    if (made[id]) return made[id];
    wardrobe.set({ ...Object.fromEntries(Object.keys(made).map((k) => [k, true])), [id]: true });
    const all = wardrobe.nodes[id].getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
    for (const m of all) m.setParent(null); // as above: folding one must not take another with it
    const one = foldRigid(wardrobe.nodes[id], all.filter((m) => !lit(m)), felt, `hat ${id}`);
    made[id] = one ? [one, ...all.filter((m) => !m.isDisposed())] : all;
    for (const m of made[id]) { m.computeWorldMatrix(true); m.isVisible = false; }
    return made[id];
  }

  /** The mould's own place under its stand, copied onto an instance. */
  function cast(mesh, matrix, parent) {
    const i = mesh.createInstance(mesh.name);
    i.rotationQuaternion = new B.Quaternion();
    matrix.decompose(i.scaling, i.rotationQuaternion, i.position);
    i.parent = parent;
    i.isPickable = false;
    shadows?.addShadowCaster(i, false);
    return i;
  }

  function build() {
    const pivot = new B.TransformNode('somebody', scene), holder = new B.TransformNode('holder', scene), turned = new B.TransformNode('turned', scene);
    holder.parent = pivot;
    turned.parent = holder;
    turned.scaling.copyFrom(rootScale);
    turned.rotationQuaternion = rootTurn.clone();
    const J = {};
    for (const j of JOINTS) {
      J[j] = new B.TransformNode(j, scene);
      J[j].parent = PARENT[j] ? J[PARENT[j]] : turned;
      J[j].position.copyFrom(rest[j]);
      parts[j].mesh.computeWorldMatrix(true);
      cast(parts[j].mesh, parts[j].mesh.getWorldMatrix().multiply(B.Matrix.Invert(parts[j].stand.computeWorldMatrix(true))), J[j]);
    }
    return { pivot, holder, J, hats: [], worn: '', phase: 0, run: 0, air: 0, vx: 0, vy: 0, vz: 0, last: null, size: 0, id: 0, at: {} };
  }

  function dress(g, worn) {
    const known = worn.filter((w) => ACCESSORIES.some((a) => a.id === w)), key = known.join();
    if (g.worn === key) return;
    for (const h of g.hats) { shadows?.removeShadowCaster(h, false); h.dispose(); }
    g.worn = key;
    g.hats = known.flatMap((id) => mould(id).map((m) => cast(m, m.getWorldMatrix(), g.J.Head)));
  }

  function pose(g, f, t, dt) {
    const speed = Math.min(1.75, Math.hypot(g.vx, g.vz) / 3.4), P = g.J, turn = (n, x, y = 0, z = 0) => P[n].rotation.set(x, y, z);
    P.Cloud.setEnabled(f.fly);
    P.Body.position.y = rest.Body.y + (f.fly ? LIFT : 0);
    P.Body.position.z = rest.Body.z;
    if (f.fly) {
      const s = Math.min(1, speed);
      g.holder.rotation.set(damp(g.holder.rotation.x, 0.22 * s - 0.05 * g.vy, 6, dt), 0, 0);
      g.holder.position.y = Math.sin(t * 2.4 + g.id) * 0.05;
      turn('LegL', -1.2); turn('LegR', -1.2);
      turn('ArmL', -0.5 - 0.3 * s, 0, -0.55); turn('ArmR', -0.5 - 0.3 * s, 0, 0.55);
      turn('Head', -0.05 * g.vy + Math.sin(t * 1.1 + g.id) * 0.03); turn('Tail', 0, Math.sin(t * (3 + 4 * s)) * 0.35);
      const p = 1 + Math.sin(t * 3.1 + g.id) * 0.03;
      P.Cloud.scaling.set(p, 1 / p, p);
      return;
    }
    g.holder.rotation.setAll(0);
    g.holder.position.y = 0;
    if (f.sit) {
      turn('LegL', -1.35, 0, -0.07); turn('LegR', -1.35, 0, 0.07); turn('ArmL', -0.35, 0, -0.12); turn('ArmR', -0.35, 0, 0.12);
      turn('Head', 0.03, Math.sin(t * 0.5 + g.id) * 0.07); turn('Tail', 0, Math.sin(t * 1.5) * 0.12);
      return;
    }
    g.run = damp(g.run, speed, 10, dt);
    g.air = damp(g.air, f.ground ? 0 : 1, 14, dt);
    if (speed > 0.05) g.phase += dt * (6 + 8 * speed);
    const s = Math.sin(g.phase), idle = 1 - Math.min(1, g.run), reach = f.busy ? 1 : 0;
    const leg = s * 0.9 * g.run * (1 - g.air), arm = s * 0.6 * g.run, tuck = -0.9 * g.air;
    turn('LegL', leg + tuck); turn('LegR', -leg + tuck);
    turn('ArmL', -arm - 1.1 * reach); turn('ArmR', arm - 1.1 * reach); // at a machine: hands on the controls
    P.Body.position.y += Math.abs(s) * 0.06 * g.run;
    turn('Head', 0.12 * g.run + Math.sin(t * 0.9 + g.id) * 0.03 * idle, Math.sin(t * 0.5 + g.id) * 0.06 * idle);
    turn('Tail', 0, Math.sin(g.phase * 2) * 0.35 * g.run + Math.sin(t * 2.2 + g.id) * 0.25 * idle);
  }

  const free = [], shown = new Map(); // id -> rig
  const tags = Array.from({ length: NAMED }, () => {
    const el = document.createElement('span');
    el.className = 'folk-name';
    el.hidden = true;
    names.append(el);
    return { el, text: '', x: 0, y: 0, w: 0 };
  });
  const over = new B.Vector3(), screen = new B.Vector3(), one = B.Matrix.Identity();
  let crowdWas = null, list = [], sorted = -1;

  function letGo(id, g) {
    g.pivot.setEnabled(false);
    shown.delete(id);
    free.push(g);
  }

  return {
    get count() { return shown.size; },
    /** crowd: crowd.js's, or null when nobody is being met. labels: whether names may show. zone: the number of the one showing; only its people and those on common ground are drawn. */
    animate(crowd, t, dt, labels, zone) {
      if (crowd !== crowdWas) { for (const [id, g] of shown) letGo(id, g); crowdWas = crowd; sorted = -1; }
      if (!crowd) { for (const tag of tags) tag.el.hidden = true; return; }
      const now = performance.now();
      // Who is nearest changes slowly; asking twice a second is plenty.
      if (now - sorted > 500) {
        sorted = now;
        list = crowd.near().filter((f) => !f.zone || f.zone === zone).slice(0, drawn());
        const keep = new Set(list.map((f) => f.id));
        for (const [id, g] of shown) if (!keep.has(id)) letGo(id, g);
      }
      for (const f of list) {
        if (!crowd.folk.has(f.id)) { const g = shown.get(f.id); if (g) letGo(f.id, g); continue; }
        let g = shown.get(f.id);
        const p = crowd.pose(f, g?.at);
        if (!g) {
          g = free.pop() ?? build();
          shown.set(f.id, g);
          Object.assign(g, { id: f.id % 1000, size: 0, vx: 0, vy: 0, vz: 0, last: null });
          Object.assign(g.at, p);
          g.pivot.setEnabled(true);
        }
        dress(g, f.worn);
        const L = g.last;
        if (L && dt > 0) {
          const jump = Math.hypot(p.x - L.x, p.z - L.z) > 1;
          g.vx = damp(g.vx, jump ? 0 : (p.x - L.x) / dt, 12, dt);
          g.vy = damp(g.vy, jump ? 0 : Math.max(-6, Math.min(6, (p.y - L.y) / dt)), 12, dt);
          g.vz = damp(g.vz, jump ? 0 : (p.z - L.z) / dt, 12, dt);
        }
        g.last = Object.assign(L ?? {}, { x: p.x, y: p.y, z: p.z });
        g.size = damp(g.size, now - f.fresh > FADE_MS ? 0 : 1, 6, dt); // grows in, shrinks out: never pops
        g.pivot.scaling.setAll(Math.max(0.001, g.size));
        g.pivot.position.set(p.x, p.y, p.z);
        g.pivot.rotation.y = p.yaw;
        pose(g, f, t, dt);
      }
      paintNames(labels);
    },
  };

  function paintNames(labels) {
    const cam = scene.activeCamera, engine = scene.getEngine();
    const w = engine.getRenderWidth(), h = engine.getRenderHeight(), canvas = engine.getRenderingCanvas();
    const view = cam.viewport.toGlobal(w, h), sx = canvas.clientWidth / w, sy = canvas.clientHeight / h;
    let used = 0;
    if (labels) for (const f of list) {
      if (used === NAMED) break;
      const g = shown.get(f.id);
      if (!g || !f.name || g.size < 0.5) continue;
      over.set(g.pivot.position.x, g.pivot.position.y + (f.fly ? 1.35 : 1.07) + (g.hats.length ? 0.3 : 0), g.pivot.position.z);
      const d = B.Vector3.Distance(over, cam.globalPosition);
      if (d > NAME_RANGE || d < 1) continue;
      B.Vector3.ProjectToRef(over, one, scene.getTransformMatrix(), view, screen);
      if (screen.z < 0 || screen.z > 1) continue;
      const tag = tags[used], x = screen.x * sx, y = screen.y * sy;
      tag.el.hidden = false;
      if (tag.text !== f.name) { tag.el.textContent = tag.text = f.name; tag.w = tag.el.offsetWidth; }
      // In a crowd the nearest keep their names. One already showing may be
      // covered a little before it goes, or names would blink at the edge.
      const give = g.named ? 0.7 : 1;
      let clear = true;
      for (let i = 0; i < used && clear; i++) clear = Math.abs(tags[i].x - x) > (tags[i].w + tag.w) / 2 * give || Math.abs(tags[i].y - y) > NAME_HIGH * give;
      g.named = clear;
      if (!clear) continue; // the next one takes this tag, or the loop below hides it
      tag.x = x; tag.y = y;
      used++;
      tag.el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      tag.el.style.opacity = Math.min(1, (NAME_RANGE - d) / 4).toFixed(2);
    }
    for (; used < NAMED; used++) tags[used].el.hidden = true;
  }
}
