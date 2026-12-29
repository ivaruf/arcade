import { FURNISH, inFront, mergeStatic } from './room.js';
import { t } from './i18n.js';
// wardrobe.js imports nothing, which is what makes its fold safe to borrow:
// it bakes normals the way the shader lights a squashed sphere, and a pet is
// almost nothing but squashed spheres. See foldByMaterial there.
import { foldByMaterial } from './wardrobe.js';

/** Session-only companions. Shared geometry for the machine, preview and follower. */
export const PETS = [
  { id: 'nyan', name: 'Nyan Cat', description: 'A pastry cat with a flying rainbow.', color: '#a8aeba' },
  { id: 'pip', name: 'Pip', description: 'A leaf-eared woodland rabbit with cotton tail.', color: '#6ed9b4' },
  { id: 'noodle', name: 'Noodle', description: 'A frilly-gilled axolotl with a swishing fin tail.', color: '#b699ee' },
];
/**
 * One material per name per scene. The machine's Pip and the Pip that follows
 * you are the same colours, and used to be twelve materials where six do.
 */
const paints = new WeakMap();
function material(scene, name, color, metal = 0) {
  if (!paints.has(scene)) paints.set(scene, new Map());
  const cache = paints.get(scene);
  if (cache.has(name)) return cache.get(name);
  const m = new BABYLON.PBRMaterial(name, scene);
  m.albedoColor = BABYLON.Color3.FromHexString(color).toLinearSpace();
  m.roughness = .65; m.metallic = metal;
  cache.set(name, m);
  return m;
}

/**
 * Sphere segments for a part `size` across (its largest scaled dimension, in
 * pet units), in the sky. At 16 segments every ball was ~1,300 triangles, the
 * same for a pet's whole body as for a 2.8 cm eye glint, and the three pets on
 * the machine came to 208k triangles — the heaviest object in the sky. A part
 * a tenth of a pet across, on a machine you stand a metre and a half from at
 * 0.57 scale, is a handful of pixels: 8 segments draws it identically. The
 * picker's close-up preview keeps 16 throughout (`lite` false), because there
 * a pet fills the window.
 */
const segmentsFor = (lite, size, full) => !lite ? full : size >= .3 ? full : size >= .12 ? Math.round(full * .7) : 8;

/**
 * A pet. `lite` for the two that live in the sky (on the machine and at your
 * heels): fewer segments on the small parts, and folded to one mesh per
 * colour per moving part, so a pet is a dozen-odd draws rather than fifty to
 * ninety. The preview's pet is neither, and is thrown away with its window.
 */
function creature(scene, id, lite = false) {
  const pet = id === 'nyan' ? nyanCreature(scene, lite) : softCreature(scene, id, lite);
  // Whatever animate() moves by itself stays loose (pet.loose); everything
  // else folds into the node it hangs from — body, ear, foot, gill, tail — and
  // still moves with it.
  if (lite) foldByMaterial(pet.root, (m) => pet.loose.has(m));
  return pet;
}
function softCreature(scene, id, lite) {
  const B=BABYLON,root=new B.TransformNode(`Pet ${id}`,scene);
  const body=new B.TransformNode(`${id} body`,scene);body.parent=root;
  const fur=material(scene,`${id} skin`,id==='pip'?'#6ed9b4':'#b699ee');
  const cream=material(scene,`${id} belly`,'#fff0d1'),dark=material(scene,`${id} eyes`,'#182c39');
  const pink=material(scene,`${id} accents`,id==='pip'?'#f3b1bd':'#ed8cc5');
  const white=material(scene,`${id} cloud`,'#f3faff'),leaf=material(scene,`${id} leaf veins`,'#379f83');
  function ball(name,parent,mat,pos,scale) {
    const m=B.MeshBuilder.CreateSphere(`${id} ${name}`,{diameter:1,segments:segmentsFor(lite,Math.max(...scale),16)},scene);
    m.parent=parent;m.material=mat;m.position.set(...pos);m.scaling.set(...scale);m.isPickable=false;return m;
  }
  function smile(width,y,z) {
    const path=Array.from({length:17},(_,i)=>{
      const u=i/8-1;
      return new B.Vector3(u*width/2,y+.018*u*u,z-.008*u*u);
    });
    const mouth=B.MeshBuilder.CreateTube(`${id} gentle smile`,{path,radius:.006,tessellation:8,cap:B.Mesh.CAP_ALL},scene);
    mouth.parent=body;mouth.material=dark;mouth.isPickable=false;
  }
  const feet=[],ears=[];
  let tail;
  if(id==='pip') {
    // Upright woodland rabbit: separate head, pear body and oversized hind paws.
    ball('pear body',body,fur,[0,.29,-.035],[.44,.49,.36]);
    ball('bib',body,cream,[0,.32,.137],[.29,.33,.095]);
    ball('round head',body,fur,[0,.65,.035],[.52,.43,.40]);
    for(const side of [-1,1]) {
      const ear=new B.TransformNode('Pip leaf ear pivot',scene);ear.parent=body;ear.position.set(side*.15,.79,.01);ear.rotation.z=-side*.22;ears.push(ear);
      ball('leaf ear',ear,fur,[0,.17,0],[.15,.48,.075]);
      ball('leaf inset',ear,leaf,[0,.17,.034],[.093,.36,.018]);
      ball('leaf vein',ear,cream,[0,.17,.046],[.014,.31,.01]);
      feet.push(ball('long hind paw',body,fur,[side*.16,.075,.085],[.20,.15,.35]));
      ball('little arm',body,fur,[side*.205,.35,.105],[.10,.23,.13]).rotation.z=side*.3;
      ball('muzzle',body,cream,[side*.067,.574,.219],[.16,.12,.08]);
      ball('eye',body,dark,[side*.124,.686,.213],[.083,.12,.04]);
      ball('eye glint',body,white,[side*.124-.014,.709,.234],[.028,.032,.012]);
      ball('cheek',body,pink,[side*.204,.604,.165],[.072,.042,.032]);
      roundedPetBox(scene,'Pip tooth',body,white,[side*.025,.508,.235],[.041,.056,.025],.8,segmentsFor(lite,.056,20));
    }
    ball('nose',body,pink,[0,.595,.267],[.057,.04,.034]);
    smile(.19,.546,.263);
    tail=ball('cotton tail',body,cream,[0,.24,-.245],[.23,.22,.23]);
  } else {
    // Low, long axolotl: four splayed feet, broad smile, feathery gills and fin tail.
    ball('long body',body,fur,[0,.23,-.13],[.46,.35,.72]);
    ball('belly',body,cream,[0,.17,-.06],[.35,.17,.59]);
    ball('wide head',body,fur,[0,.36,.24],[.64,.36,.43]);
    ball('muzzle',body,cream,[0,.285,.425],[.40,.11,.06]);
    for(const side of [-1,1]) {
      for(const z of [-.32,.22]) {
        const foot=new B.TransformNode('Noodle foot pivot',scene);foot.parent=body;foot.position.set(side*.24,.07,z);feet.push(foot);
        ball('splayed foot',foot,fur,[0,0,0],[.22,.13,.19]);
        for(let toe=0;toe<3;toe++)ball('toe',foot,pink,[side*(.05+toe*.015),-.015,.065-toe*.05],[.075,.063,.065]);
      }
      ball('eye',body,dark,[side*.178,.398,.432],[.092,.104,.038]);
      ball('eye glint',body,white,[side*.178-.016,.42,.453],[.027,.029,.012]);
      ball('blush',body,pink,[side*.254,.313,.366],[.073,.04,.035]);
      for(let i=0;i<3;i++) {
        const gill=new B.TransformNode('Noodle gill pivot',scene);gill.parent=body;
        gill.position.set(side*.275,.34,.18);gill.rotation.z=-side*(.40+i*.65);ears.push(gill);
        ball('gill stem',gill,pink,[0,.135,0],[.045,.27,.048]);
        for(let j=0;j<3;j++)for(const branch of [-1,1])ball('gill frond',gill,pink,[branch*.041,.09+j*.065,0],[.09,.035,.037]).rotation.z=branch*.4;
      }
    }
    smile(.19,.279,.462);
    tail=new B.TransformNode('Noodle fin tail',scene);tail.parent=body;tail.position.set(0,.22,-.40);
    for(let i=0;i<5;i++)ball('tail segment',tail,fur,[Math.sin(i*.5)*.06,0,-i*.085],[.23-i*.037,.21-i*.032,.18]);
    ball('translucent-look tail fin',tail,pink,[.035,.04,-.21],[.055,.31,.42]);
    for(let i=0;i<4;i++)ball('dorsal scallop',body,pink,[0,.40,-.08-i*.1],[.055,.13-i*.015,.16]);
  }
  const cloud=new B.TransformNode(`${id} personal cloud`,scene);cloud.parent=root;
  for(const [x,y,z,s] of [[0,-.08,0,1],[-.28,-.04,0,.65],[.28,-.04,.02,.65],[0,-.02,-.18,.7],[0,-.07,.22,.65]])ball('cloud puff',cloud,white,[x,y,z],[.76*s,.26*s,.59*s]);
  cloud.setEnabled(false);
  const footRest=feet.map(foot=>({y:foot.position.y,z:foot.position.z}));
  let tuck=0,lastPoseTime=null;
  // Pip's paws and tail are single balls that animate() turns themselves.
  const loose=new Set([...feet,tail].filter(n=>n instanceof B.Mesh));
  return {root,cloud,loose,animate(t,moving,flying){
    const dt=lastPoseTime===null?1/60:Math.max(0,Math.min(.1,t-lastPoseTime));
    lastPoseTime=t;
    tuck+=((flying?1:0)-tuck)*(1-Math.exp(-12*dt));
    body.position.y=flying?Math.sin(t*3)*.025:Math.abs(Math.sin(t*(id==='pip'?9:6)))*(id==='pip'?.065:.015)*moving;
    body.rotation.z=flying?Math.sin(t*2.4)*.018:Math.sin(t*6)*.025*moving;
    feet.forEach((foot,i)=>{
      const walk=flying?0:Math.sin(t*12+i*Math.PI)*.3*moving;
      foot.rotation.x=walk*(1-tuck)-(id==='pip'?1.05:.85)*tuck;
      foot.position.y=footRest[i].y+.075*tuck;
      foot.position.z=footRest[i].z+.04*tuck;
    });
    ears.forEach((ear,i)=>ear.rotation.x=Math.sin(t*3+i*.5)*.09);
    tail.rotation.y=Math.sin(t*(id==='pip'?5:7))*(id==='pip'?.2:.4);
  }};
}

/** Soft cuboid silhouette, with rounded corners instead of hard box edges. */
function roundedPetBox(scene,name,parent,mat,pos,size,exponent=.35,segments=20) {
  const B=BABYLON,m=B.MeshBuilder.CreateSphere(name,{diameter:2,segments},scene);
  const positions=m.getVerticesData(B.VertexBuffer.PositionKind);
  for(let i=0;i<positions.length;i++)positions[i]=Math.sign(positions[i])*Math.pow(Math.abs(positions[i]),exponent)*size[i%3]/2;
  const normals=[];B.VertexData.ComputeNormals(positions,m.getIndices(),normals);
  m.setVerticesData(B.VertexBuffer.PositionKind,positions);
  m.setVerticesData(B.VertexBuffer.NormalKind,normals);
  m.parent=parent;m.material=mat;m.position.set(...pos);m.isPickable=false;return m;
}

const PLACE = FURNISH.pets, STAND = inFront(PLACE, 1.6);
function station(scene) {
  const B = BABYLON, root = new B.TransformNode('Pet companion machine', scene);
  root.position.set(PLACE.x,0,PLACE.z); root.rotation.y = PLACE.yaw;
  const teal=material(scene,'Pet enamel','#25465b'), brass=material(scene,'Pet brass','#d6ae6d',.35);
  const dark=material(scene,'Pet recess','#132a38'), mint=material(scene,'Pet buttons','#70d9bb');
  function box(name,w,h,d,x,y,z,mat) {
    const m=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);
    m.parent=root;m.position.set(x,y,z);m.material=mat;m.isPickable=false;return m;
  }
  box('Pet machine base',2.1,.25,1.3,0,.125,0,brass);
  box('Pet display backing',1.95,2.05,.35,0,1.22,-.43,dark);
  // Sit on the plinth with a 3 cm side reveal. The old panels extended into
  // it with identical outer X faces, causing camera-dependent depth flicker.
  for(const x of [-.94,.94]) box('Pet rounded-side housing',.16,2.20,1.25,x,1.35,0,teal);
  box('Pet console',1.85,.28,.6,0,.76,.37,teal);
  box('Pet marquee housing',2.12,.46,1.3,0,2.45,0,teal);
  for(const x of [-.6,-.2,.2,.6]) {
    const b= B.MeshBuilder.CreateCylinder('Pet selection button',{diameter:.17,height:.08,tessellation:20},scene);
    b.parent=root;b.position.set(x,.94,.48);b.material=mint;b.isPickable=false;
  }
  const texture=new B.DynamicTexture('Pet machine lettering',{width:1024,height:224},scene,false);
  // Drawn once now and once per language switch, never per frame; the word is
  // shrunk to fit because KJÆLEDYR is twice as long as PETS.
  const letter=()=>{
    const ctx=texture.getContext();ctx.fillStyle='#142d3b';ctx.fillRect(0,0,1024,224);
    const word=t('sign.pets');let size=105;ctx.font=`bold ${size}px system-ui`;
    const wide=ctx.measureText(word).width;if(wide>900){size*=900/wide;ctx.font=`bold ${size}px system-ui`;}
    ctx.fillStyle='#e8f9e8';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(word,512,146);texture.update();
  };
  letter();document.addEventListener('arcade:lang',letter);
  const ink=new B.StandardMaterial('Pet sign ink',scene);ink.disableLighting=true;
  ink.emissiveTexture=texture;ink.emissiveColor=B.Color3.Black();ink.diffuseColor=B.Color3.Black();
  const face=B.MeshBuilder.CreatePlane('PETS sign',{width:1.84,height:.39},scene);
  face.parent=root;face.position.set(0,2.45,.66);face.rotation.y=Math.PI;face.material=ink;face.isPickable=false;
  for(const layer of scene.effectLayers || []) layer.addExcludedMesh?.(face);
  const displays=PETS.map((spec,i)=>{
    const pet=creature(scene,spec.id,true);pet.root.parent=root;pet.root.position.set((i-(PETS.length-1)/2)*.60,1.03,.05);pet.root.scaling.setAll(.57);return pet;
  });
  // The cabinet is a few dozen still parts around three pets that animate:
  // fold the cabinet (room.js mergeStatic), leave the pets to their own fold.
  const alive=new Set(displays.flatMap((p)=>p.root.getChildMeshes(false)));
  const cabinet=mergeStatic(root.getChildMeshes(false),{keep:(m)=>alive.has(m),cell:1e6,label:'Pet machine'});
  // The cabinet never moves, and neither do the pets until someone is close
  // enough to see them breathe (see createPets' animate): freeze the lot.
  // (mergeStatic hands its meshes back unparented, hence the two lists.)
  for(const m of [...cabinet,...root.getChildMeshes(false)]) m.freezeWorldMatrix();
  return { displays, alive:[...alive], cabinet, blocker:{x:PLACE.x,z:PLACE.z,hx:.7,hz:1.1,base:0,top:2.7},
    inReach(p){return Math.abs(p.y)<.3 && Math.hypot(p.x-STAND.x,p.z-STAND.z)<1.2;} };
}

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
 * How near the camera has to be for the machine's pets to move at all. Their
 * biggest motion is Pip's 1.3 cm hop at 0.57 scale, which past about fifteen
 * metres is less than a pixel on any screen this runs on: animating it from
 * further is world-matrix work for nothing. Out of the frustum counts as far.
 */
const DISPLAY_RANGE = 15;

export function createPets(scene) {
  const machine=station(scene);
  // Built the first time somebody chooses one, not three at boot to sit
  // disabled in the scene graph for every visitor who never visits the machine.
  const followers={};
  const followerFor=(id)=>{
    if(!followers[id]){followers[id]=creature(scene,id,true);followers[id].root.setEnabled(false);}
    return followers[id];
  };
  const centre=new BABYLON.Vector3(PLACE.x,1.3,PLACE.z);
  let displaysLive=false;
  /** Wake the machine's pets when the camera can see them, and freeze them
   *  when it cannot: a frozen mesh skips its world matrix every frame. */
  function displaysInView() {
    const camera=scene.activeCamera;
    if(!camera || BABYLON.Vector3.Distance(camera.globalPosition,centre)>DISPLAY_RANGE) return false;
    const planes=scene.frustumPlanes;
    return !planes || !machine.cabinet.length || machine.cabinet.some(m=>m.isInFrustum(planes));
  }
  let selected=null, spawned=false, preview=null, closeHandler=null;
  const dialog=document.getElementById('pets-dialog'), status=document.getElementById('pet-status');
  const choices=[...dialog.querySelectorAll('[data-pet]')];
  function choose(id) {
    if(id && !PETS.some(p=>p.id===id)) return;
    selected=id;spawned=false;
    if(id) followerFor(id);
    Object.entries(followers).forEach(([key,pet])=>pet.root.setEnabled(key===id));
    choices.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.pet=== (id || ''))));
    paintChoice();
    preview?.show(id);
  }
  /** The two lines that name the choice, in the current language. Pet names are names and stay. */
  function paintChoice() {
    const name=selected ? PETS.find(p=>p.id===selected).name : '';
    status.textContent=selected ? t('pets.chosen',name) : t('pets.alone');
    dialog.querySelector('.pet-preview > span').textContent = selected ? t('pets.previewOf',name) : t('pets.choose');
  }
  document.addEventListener('arcade:lang',paintChoice);
  choices.forEach(button=>button.addEventListener('click',()=>choose(button.dataset.pet || null)));
  function stopPreview() {preview?.dispose();preview=null;}
  function close(){if(!dialog.open)return;dialog.close();stopPreview();closeHandler?.();closeHandler=null;}
  dialog.querySelector('[data-pet-done]').addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  choose(null);
  return { ...machine, close,
    open(onClose){
      closeHandler=onClose;dialog.showModal();
      // Only allocate a second renderer while the picker is open.
      try {preview=createPreview(dialog.querySelector('canvas'));preview.show(selected);}
      catch(error){stopPreview();console.warn('[pets] Preview unavailable',error);}
      choices.find(b=>b.dataset.pet===(selected || '')).focus();
    },
    /** Bring the follower along when the player crosses to another zone (gates.js). */
    carry(move){if(selected)move(followers[selected].root.position);},
    animate(dt,t,player,state,groundAt,blockers){
      const live=displaysInView();
      if(live!==displaysLive){
        displaysLive=live;
        for(const m of machine.alive) live ? m.unfreezeWorldMatrix() : m.freezeWorldMatrix();
      }
      if(live) machine.displays.forEach(p=>p.animate(t,.2,false));
      if(!selected || !player)return;
      const pet=followers[selected],p=pet.root.position;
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
      pet.cloud.setEnabled(onCloud);
      const dx=p.x-ox,dz=p.z-oz,speed=Math.hypot(dx,dz)/Math.max(dt,.001);
      if(speed>.08){const angle=Math.atan2(dx,dz);pet.root.rotation.y+=Math.atan2(Math.sin(angle-pet.root.rotation.y),Math.cos(angle-pet.root.rotation.y))*blend;}
      pet.animate(t,Math.min(1,speed/2),onCloud);
    },
  };
}

function createPreview(canvas) {
  const B=BABYLON,engine=new B.Engine(canvas,true,{stencil:false});
  engine.setHardwareScalingLevel(Math.max(1,window.devicePixelRatio/1.5));
  const scene=new B.Scene(engine);scene.clearColor=new B.Color4(.055,.12,.16,1);
  const camera=new B.ArcRotateCamera('Pet preview camera',Math.PI/2,1.28,2.5,new B.Vector3(0,.38,0),scene);
  camera.lowerRadiusLimit=1.8;camera.upperRadiusLimit=3.5;
  new B.HemisphericLight('Pet preview sky',new B.Vector3(0,1,0),scene).intensity=1.3;
  const light=new B.DirectionalLight('Pet preview sun',new B.Vector3(-1,-2,-2),scene);light.intensity=2;
  const models=Object.fromEntries(PETS.map(p=>[p.id,creature(scene,p.id)]));
  let id=null,t=0;
  const resize=()=>{engine.resize();const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);camera.radius=Math.max(2.5,1.1/Math.max(.2,aspect));};
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  engine.runRenderLoop(()=>{
    t+=Math.min(.05,engine.getDeltaTime()/1000);
    if(id){models[id].root.rotation.y=(id==='nyan' ? -.65 : 0)+Math.sin(t*.55)*.45;models[id].animate(t,.25,true);}
    scene.render();
  });
  return {show(next){id=next;Object.entries(models).forEach(([key,p])=>{p.root.setEnabled(key===next);p.cloud.setEnabled(true);});},
    dispose(){observer.disconnect();engine.stopRenderLoop();scene.dispose();engine.dispose();}};
}

/** Rounded pastry cat based on the reference, with no cloud geometry. */
function nyanCreature(scene, lite = false) {
  const B=BABYLON,root=new B.TransformNode('Pet nyan',scene);
  const body=new B.TransformNode('Nyan cat body',scene);body.parent=root;
  const grey=material(scene,'Nyan grey','#90959f'), crust=material(scene,'Nyan pastry crust','#fff0ab');
  const icing=material(scene,'Nyan pink icing','#ffb1eb'), sprinkles=material(scene,'Nyan sprinkles','#ec30cd');
  const black=material(scene,'Nyan eyes','#172331'),white=material(scene,'Nyan glints','#ffffff');
  function box(name,pos,size,mat) {
    return roundedPetBox(scene,name,body,mat,pos,size,name.includes('pixel')?.18:.35,segmentsFor(lite,Math.max(...size),20));
  }
  box('Nyan pastry',[0,.38,-.10],[.58,.51,.78],crust);
  for(const x of [-.30,.30]) {
    box('Nyan frosted side',[x,.39,-.10],[.045,.40,.65],icing);
    for(let i=0;i<8;i++)box('Nyan candy pixel',[x*1.05,.28+(i%3)*.1,-.33+Math.floor(i/3)*.20],[.025,.035,.045],sprinkles);
  }
  box('Nyan frosting top',[0,.64,-.10],[.48,.04,.65],icing);
  box('Nyan head',[0,.39,.36],[.56,.43,.33],grey);
  for(const x of [-.17,.17]) {
    const ear=B.MeshBuilder.CreateCylinder('Nyan pointed ear',{diameterTop:0,diameterBottom:.19,height:.23,tessellation:3},scene);
    ear.parent=body;ear.position.set(x,.66,.34);ear.rotation.y=Math.PI/2;ear.material=grey;ear.isPickable=false;
    box('Nyan inner ear',[x,.662,.401],[.065,.08,.015],icing);
    box('Nyan eye',[x*.76,.435,.526],[.065,.075,.018],black);
    box('Nyan eye glint',[x*.76-.012,.455,.54],[.018,.021,.009],white);
    box('Nyan cheek',[x*1.12,.343,.514],[.095,.065,.025],icing);
  }
  box('Nyan nose',[0,.37,.537],[.035,.026,.02],black);
  box('Nyan smile bottom',[0,.286,.521],[.16,.021,.018],black);
  for(const x of [-.076,.076])box('Nyan smile corner',[x,.305,.522],[.025,.054,.018],black);
  const feet=[];
  for(const x of [-.20,.20])for(const z of [-.34,.24])feet.push(box('Nyan paw',[x,.105,z],[.15,.16,.20],grey));
  const tail=new B.TransformNode('Nyan curved tail',scene);tail.parent=body;tail.position.set(0,.37,-.54);
  // One continuous swept surface: a gentle upward curl and a rounded, tapered tip.
  const tailPath=Array.from({length:25},(_,i)=>{
    const t=i/24;
    return new B.Vector3(.11*t*t,.16*t*t,-.32*t);
  });
  const tailMesh=B.MeshBuilder.CreateTube('Nyan smooth tail',{
    path:tailPath,tessellation:16,cap:B.Mesh.CAP_ALL,
    radiusFunction:i=>.06*Math.sqrt(Math.max(.002,1-Math.pow(i/24,6))),
  },scene);
  tailMesh.parent=tail;tailMesh.material=grey;tailMesh.isPickable=false;
  // Empty interface node: callers can toggle flight support without a cloud.
  const cloud=new B.TransformNode('Nyan flight support (empty)',scene);cloud.parent=root;
  let rainbow=null;
  // The paws are boxes that animate() swings themselves.
  return {root,cloud,loose:new Set(feet),animate(t,moving,flying){
    body.position.y=Math.sin(t*(flying?7:12))*.025*(flying?1:moving);
    feet.forEach((p,i)=>p.rotation.x=Math.sin(t*13+i*Math.PI)*.35*(flying?1:moving));
    tail.rotation.y=Math.sin(t*9)*.4;
    if(flying && !rainbow)rainbow=createRainbow(scene,root);
    rainbow?.update(t,flying);
  }};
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
