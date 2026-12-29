import { FURNISH, inFront, container, maskOf } from './room.js';
import { shopSign } from './signs.js';
import { t } from './i18n.js';
import { foldByMaterial } from './wardrobe.js';

/**
 * The pets: one that walks with you, and the others waiting in the cottage on
 * the main island. They are models (pets.glb, assets/3d/source/pets.py), each
 * with loose feet, ears, wings and tail that animate() swings; the cottage is
 * in main-island.glb. The picker shows the real gopher with the real pet in
 * front of the cottage, through the arcade's own camera (main.js, openPets).
 *
 * `hop` is how high and how fast a pet bounces as it goes, `cloud` whether it
 * needs one to fly, `seat` where it waits: x, y, z, size and turn.
 */
export const PETS = [
  { id: 'pip', name: 'Pip', color: '#6fdcb4', hop: [.075, 9], cloud: true, seat: [0, .71, -.06, .62, 0] },
  { id: 'noodle', name: 'Noodle', color: '#c3a4f5', hop: [.015, 6], cloud: true, seat: [.6, .6, .02, .6, 0] },
  { id: 'nyan', name: 'Nyan Cat', color: '#a3a9b6', hop: [.025, 12], cloud: false, seat: [-.6, .64, 0, .6, .35] },
  { id: 'puff', name: 'Puff', color: '#ff8a5c', hop: [.03, 7], cloud: false, seat: [-.55, 1.3, -.25, .5, .15] },
  { id: 'mochi', name: 'Mochi', color: '#b98455', hop: [.012, 6], cloud: true, seat: [0, .145, .43, .5, -1] },
];
/** Which one walks with you: an id, or "none" for a traveller who said so. */
const KEY = 'arcade.pet.v1';
function remembered() {
  try {
    const id = localStorage.getItem(KEY);
    if (id === 'none') return null;
    if (PETS.some((p) => p.id === id)) return id;
  } catch { /* private mode: the first pet, as for anyone new */ }
  return PETS[0].id;
}

function creature(scene, held, spec) {
  const B = BABYLON, { id } = spec;
  const root = new B.TransformNode(`Pet ${id}`, scene);
  const parts = { foot: [], ear: [], wing: [], tail: [] };
  const model = held?.transformNodes.find((n) => n.name === id);
  let body;
  if (model) {
    // The loader's own turn into a left-handed world, which the copy leaves behind.
    const turn = new B.TransformNode(`${id} turn`, scene), from = held.rootNodes[0];
    turn.parent = root; turn.scaling.copyFrom(from.scaling);
    turn.rotationQuaternion = from.rotationQuaternion?.clone() ?? null;
    model.instantiateHierarchy(turn, { doNotInstantiate: true }, (source, copy) => {
      copy.name = source.name; copy.isPickable = false;
      const [, kind] = source.name.match(/^\w+ (body|foot|ear|wing|tail)( \d)?$/) ?? [];
      if (!kind) return;
      copy.rotationQuaternion = null; copy.rotation.setAll(0);
      if (kind === 'body') body = copy; else parts[kind].push(copy);
    });
  } else {
    // No model, no blank: a ball of the right colour that still follows.
    body = B.MeshBuilder.CreateSphere(`${id} body`, { diameter: .6, segments: 12 }, scene);
    body.bakeTransformIntoVertices(B.Matrix.Translation(0, .3, 0));
    body.parent = root; body.isPickable = false;
    body.material = new B.PBRMaterial(`${id} plain`, scene);
    body.material.albedoColor = B.Color3.FromHexString(spec.color).toLinearSpace(); body.material.metallic = 0;
  }
  for (const list of Object.values(parts)) list.sort((a, b) => a.name.localeCompare(b.name));
  const rest = parts.foot.map((f) => f.position.clone());
  let cloud = null, rainbow = null, tuck = 0, last = null;
  const pet = { root, cheer: 0, animate(time, moving, flying) {
    const dt = last === null ? 1 / 60 : Math.max(0, Math.min(.1, time - last)); last = time;
    tuck += ((flying ? 1 : 0) - tuck) * (1 - Math.exp(-12 * dt));
    pet.cheer = Math.max(0, pet.cheer - dt / .9);
    const [high, fast] = spec.hop, swing = Math.sin(time * 12);
    body.position.y = (flying ? Math.sin(time * 3) * .025 : Math.abs(Math.sin(time * fast)) * high * moving)
      + Math.abs(Math.sin(pet.cheer * Math.PI * 2)) * .22 * pet.cheer;
    body.rotation.z = flying ? Math.sin(time * 2.4) * .018 : Math.sin(time * 6) * .03 * moving;
    parts.foot.forEach((foot, i) => {
      // Diagonal pairs on four feet, one and then the other on two.
      foot.rotation.x = swing * (i === 0 || i === 3 ? 1 : -1) * .4 * moving * (1 - tuck) - .8 * tuck;
      foot.position.y = rest[i].y + .04 * tuck;
    });
    parts.ear.forEach((ear, i) => { ear.rotation.x = Math.sin(time * 3 + i * .5) * .09; });
    parts.wing.forEach((wing, i) => {
      wing.rotation.y = (i ? -1 : 1) * (flying ? Math.sin(time * 13) * .55 : .25 + Math.sin(time * 2) * .1);
    });
    for (const tail of parts.tail) tail.rotation.y = Math.sin(time * 5) * .3;
    if (flying && spec.cloud) cloud ??= cloudUnder(scene, root);
    cloud?.setEnabled(flying);
    if (flying && id === 'nyan') rainbow ??= createRainbow(scene, root);
    rainbow?.update(time, flying);
  } };
  return pet;
}

function cloudUnder(scene, root) {
  const B = BABYLON, cloud = new B.TransformNode('Pet cloud', scene);
  cloud.parent = root;
  const white = new B.PBRMaterial('Pet cloud', scene);
  white.albedoColor = B.Color3.FromHexString('#f3faff').toLinearSpace(); white.metallic = 0; white.roughness = .9;
  for (const [x, y, z, s] of [[0, -.08, 0, 1], [-.28, -.04, 0, .65], [.28, -.04, .02, .65], [0, -.02, -.18, .7], [0, -.07, .22, .65]]) {
    const puff = B.MeshBuilder.CreateSphere('Pet cloud puff', { diameter: 1, segments: 12 }, scene);
    puff.parent = cloud; puff.material = white; puff.isPickable = false;
    puff.position.set(x, y, z); puff.scaling.set(.76 * s, .26 * s, .59 * s);
  }
  foldByMaterial(cloud);
  return cloud;
}

/** Six reusable ribbons retain recent world positions, so turns bend the tail. */
function createRainbow(scene,root) {
  const B=BABYLON,count=36,history=[];
  const paths=Array.from({length:6},()=>[Array.from({length:count},()=>new B.Vector3()),Array.from({length:count},()=>new B.Vector3())]);
  const bands=['#ff5252','#ffa83d','#ffe15c','#67df82','#5ca9ff','#bb7af2'].map((hex,i)=>{
    const mesh=B.MeshBuilder.CreateRibbon(`Nyan rainbow ${i}`,{pathArray:paths[i],updatable:true,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    mesh.parent=root;mesh.isPickable=false;
    const mat=new B.StandardMaterial(`Rainbow ink ${i}`,scene);mat.disableLighting=true;
    mat.emissiveColor=B.Color3.FromHexString(hex).scale(.8);mat.diffuseColor=B.Color3.Black();mesh.material=mat;
    return mesh;
  });
  let last=0;
  const inverse=new B.Matrix(),worldPoint=new B.Vector3();
  return {update(t,flying){
    bands.forEach(m=>m.setEnabled(flying));
    if(!flying){history.length=0;last=0;return;}
    const world=root.computeWorldMatrix(true);world.invertToRef(inverse);
    const head=B.Vector3.TransformCoordinates(new B.Vector3(0,.40,-.57),world);
    if(!history.length || B.Vector3.Distance(head,history[0])>5){
      history.length=0;
      for(let j=0;j<count;j++)history.push(B.Vector3.TransformCoordinates(new B.Vector3(0,.4,-.57-j*.065),world));
      last=t;
    }
    // Keep the preview and hovering pet streaming a rainbow when stationary.
    const hovering=B.Vector3.Distance(head,history[0])<.006;
    if(hovering)for(let j=0;j<count;j++)history[j]=B.Vector3.TransformCoordinates(new B.Vector3(0,.4,-.57-j*.065),world);
    if(t-last>=1/30){history.pop();history.unshift(head);last=t;}
    for(let i=0;i<6;i++) {
      for(let j=0;j<count;j++) {
        const center=j===0?head:history[j],taper=1-j/(count-1);
        for(let edge=0;edge<2;edge++) {
          worldPoint.copyFrom(center);
          worldPoint.y+=(2.5-i+(edge?-.5:.5))*.068*taper + Math.sin(t*9-j*.55)*.025*(1-taper);
          B.Vector3.TransformCoordinatesToRef(worldPoint,inverse,paths[i][edge][j]);
        }
      }
      B.MeshBuilder.CreateRibbon(null,{pathArray:paths[i],instance:bands[i]},scene);
    }
  }};
}

const PLACE = FURNISH.pets, STAND = inFront(PLACE, 1.6);
/** Beside the gopher in the picker: this far to its side, a little turned toward it. */
const BESIDE = .82;
/** A pet is smaller than the gopher it follows. */
const SIZE = .72;

/** Keep the companion clear of solid props; it never becomes a player collider. */
export function avoidPetObstacles(p, blockers) {
  const radius=.28;
  for(const b of blockers) {
    if(p.y >= b.top || p.y+.65 < (b.base ?? 0)) continue;
    const left=b.x-b.hx-radius,right=b.x+b.hx+radius,back=b.z-b.hz-radius,front=b.z+b.hz+radius;
    if(p.x<=left || p.x>=right || p.z<=back || p.z>=front) continue;
    const distances=[p.x-left,right-p.x,p.z-back,front-p.z];
    const side=distances.indexOf(Math.min(...distances));
    if(side===0)p.x=left;else if(side===1)p.x=right;else if(side===2)p.z=back;else p.z=front;
  }
}

/**
 * How near the camera has to be for the cottage's pets to move at all: from
 * further their biggest hop is less than a pixel, and animating it would be
 * world-matrix work for nothing. Out of the frustum counts as far.
 */
const DISPLAY_RANGE = 15;

export async function createPets(scene, shadows) {
  const held = await container('pets.glb?v=1', scene).catch((error) => {
    console.warn('[pets] pets.glb unavailable', error); return null;
  });
  for (const m of held?.materials ?? []) if (!scene.materials.includes(m)) scene.addMaterial(m);
  const cottage = new BABYLON.TransformNode('Pet cottage', scene);
  cottage.position.set(PLACE.x, 0, PLACE.z); cottage.rotation.y = PLACE.yaw;
  shopSign(cottage, 'sign.pets', 1.54, .29, 2.1, .735, '#70d9bb');
  const waiting = PETS.map((spec) => {
    const pet = creature(scene, held, spec), [x, y, z, size, turn] = spec.seat;
    pet.root.parent = cottage; pet.root.position.set(x, y, z); pet.root.scaling.setAll(size); pet.root.rotation.y = turn;
    return pet;
  });
  // Nothing in the cottage moves until someone is near enough to see it: freeze the lot.
  const alive = waiting.flatMap((p) => p.root.getChildMeshes(false));
  for (const m of cottage.getChildMeshes(false)) { m.layerMask = maskOf('together'); m.freezeWorldMatrix(); }
  const centre = new BABYLON.Vector3(PLACE.x, 1.3, PLACE.z);
  let awake = false;
  function inView() {
    const camera = scene.activeCamera;
    if (!camera || BABYLON.Vector3.Distance(camera.globalPosition, centre) > DISPLAY_RANGE) return false;
    const planes = scene.frustumPlanes;
    return !planes || alive.some((m) => m.isInFrustum(planes));
  }
  function breathe(time) {
    const live = inView();
    if (live !== awake) {
      awake = live;
      for (const m of alive) live ? m.unfreezeWorldMatrix() : m.freezeWorldMatrix();
    }
    if (live) for (const p of waiting) if (p.root.isEnabled()) p.animate(time, .2, false);
  }

  // Built the first time it is wanted, and shown only once it has somewhere to stand.
  const followers = {};
  let selected = null, spawned = false, closeHandler = null, side = 0;
  const dialog = document.getElementById('pets-dialog'), status = document.getElementById('pet-status');
  const choices = [...dialog.querySelectorAll('[data-pet]')];
  function choose(id) {
    followers[selected]?.root.setEnabled(false);
    selected = id || null; spawned = false;
    // Whoever walks with you is not also sitting in the cottage.
    waiting.forEach((p, i) => p.root.setEnabled(PETS[i].id !== selected));
    choices.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pet === (selected ?? ''))));
    paintChoice();
  }
  /** The line that names the choice, in the current language. Pet names are names and stay. */
  function paintChoice() {
    status.textContent = selected ? t('pets.chosen', PETS.find((p) => p.id === selected).name) : t('pets.alone');
  }
  document.addEventListener('arcade:lang', paintChoice);
  function follower() {
    if (!selected) return null;
    let pet = followers[selected];
    if (!pet) {
      pet = followers[selected] = creature(scene, held, PETS.find((p) => p.id === selected));
      pet.root.scaling.setAll(SIZE);
      for (const m of pet.root.getChildMeshes(false)) shadows?.addShadowCaster(m, false);
    }
    pet.root.setEnabled(true);
    return pet;
  }
  choices.forEach((button) => button.addEventListener('click', () => {
    choose(button.dataset.pet);
    if (selected) follower().cheer = 1;
    try { localStorage.setItem(KEY, selected ?? 'none'); } catch { /* this visit only */ }
  }));
  function close() { if (!dialog.open) return; dialog.close(); spawned = true; closeHandler?.(); closeHandler = null; }
  dialog.querySelector('[data-pet-done]').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  choose(remembered());
  return {
    blocker: { x: PLACE.x, z: PLACE.z, hx: .8, hz: 1.1, base: 0, top: 2.9 },
    stand: new BABYLON.Vector3(STAND.x, 0, STAND.z), yaw: PLACE.yaw, close,
    inReach(p) { return Math.abs(p.y) < .3 && Math.hypot(p.x - STAND.x, p.z - STAND.z) < 1.2; },
    open(onClose) {
      closeHandler = onClose; side = selected ? 1 : 0; dialog.showModal();
      choices.find((b) => b.dataset.pet === (selected ?? '')).focus();
    },
    /** The picker's scene: the pet beside the gopher, both facing the camera. Returns 0..1, how far the picture has
     *  slid over to make room for it. */
    pose(dt, time) {
      breathe(time);
      side += ((selected ? 1 : 0) - side) * (1 - Math.exp(-7 * dt));
      const pet = follower();
      if (pet) {
        pet.root.position.set(STAND.x + Math.cos(PLACE.yaw) * BESIDE, 0, STAND.z - Math.sin(PLACE.yaw) * BESIDE);
        pet.root.rotation.y = PLACE.yaw - .3;
        pet.animate(time, 0, false);
      }
      return side * BESIDE / 2;
    },
    /** Out of the dressing room's picture; animate() brings it back. */
    hide() { followers[selected]?.root.setEnabled(false); },
    /** Bring the follower along when the player crosses to another zone (gates.js). */
    carry(move) { if (followers[selected]) move(followers[selected].root.position); },
    animate(dt, time, player, state, groundAt, blockers) {
      breathe(time);
      if (!player || !selected) return;
      const pet = follower(), p = pet.root.position;
      const tx=player.x-Math.sin(state.yaw)*1.25+Math.cos(state.yaw)*.65;
      const tz=player.z-Math.cos(state.yaw)*1.25-Math.sin(state.yaw)*.65;
      if(!spawned || Math.hypot(p.x-player.x,p.y-player.y,p.z-player.z)>12){p.set(tx,player.y,tz);spawned=true;}
      const ox=p.x,oz=p.z,blend=1-Math.exp(-5*dt);
      p.x+=(tx-p.x)*blend;p.z+=(tz-p.z)*blend;
      let floor=groundAt(p.x,p.z,player.y+.7);
      const airborne=state.mode==='fly' || !state.grounded || !Number.isFinite(floor);
      const targetY=airborne ? player.y+.08 : floor;
      p.y+=(targetY-p.y)*(1-Math.exp(-7*dt));
      if(Number.isFinite(floor))p.y=Math.max(p.y,floor);
      avoidPetObstacles(p,blockers);
      floor=groundAt(p.x,p.z,p.y+.1);
      const onCloud=airborne || !Number.isFinite(floor) || p.y-floor>.18;
      const dx=p.x-ox,dz=p.z-oz,speed=Math.hypot(dx,dz)/Math.max(dt,.001);
      if(speed>.08){const angle=Math.atan2(dx,dz);pet.root.rotation.y+=Math.atan2(Math.sin(angle-pet.root.rotation.y),Math.cos(angle-pet.root.rotation.y))*blend;}
      pet.animate(time, Math.min(1, speed / 2), onCloud);
    },
  };
}
