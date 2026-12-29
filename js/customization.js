import { FURNISH, inFront } from './room.js';
import { shopSign } from './signs.js';
import { ACCESSORIES, makeAccessories, paint } from './wardrobe.js';

// The items themselves live in wardrobe.js, which games import too; this file
// is the dressing room and the inventory photos.
export { ACCESSORIES, selectAccessory, makeAccessories } from './wardrobe.js';

/**
 * The dressing room on the main island. The booth itself is in main-island.glb
 * (gateways.py, shop_dress); this is the head on its dummy and the lettering.
 */
export function createCustomizationStation(scene, shadows) {
  const B=BABYLON;
  // Local +Z is the front.
  const place=FURNISH.dresser, at=inFront(place,1.55);
  const station=new B.TransformNode('Dressing room',scene);
  station.position.set(place.x,0,place.z);station.rotation.y=place.yaw;
  shopSign(station,'sign.dresser',1.9,.36,2.42,.66,'#e0808a');
  const head=new B.TransformNode('Display mannequin head',scene);head.parent=station;head.position.set(0,1.24,-.02);head.scaling.setAll(.72);
  const bust=B.MeshBuilder.CreateSphere('Display mannequin',{diameter:1,segments:16},scene);
  bust.parent=head;bust.position.y=.20;bust.scaling.set(.53,.56,.48);bust.material=paint(scene,'Dresser mannequin','#eadab4',.8);bust.isPickable=false;
  // The mannequin only ever wears these two, so only these two are built
  // (wardrobe.js builds on first wear), each already folded to one mesh per colour.
  makeAccessories(head,scene,shadows,{fold:true}).set({topHat:true,sunglasses:true});
  for(const m of station.getChildMeshes(false)) m.freezeWorldMatrix();
  const stand=new B.Vector3(at.x,0,at.z);
  return {
    stand, yaw:place.yaw,
    blocker:{x:place.x,z:place.z,hx:.8,hz:1.1,base:0,top:2.9},
    inReach(pos) {return Math.abs(pos.y)<.3&&Math.hypot(pos.x-stand.x,pos.z-stand.z)<1.15;},
  };
}

let previewPromise;
/** Render actual accessory meshes once into inventory images, then release WebGL. */
export function accessoryPreviews() {
  if (previewPromise) return previewPromise;
  previewPromise = (async () => {
    const B=BABYLON;
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=192;
    let engine, scene;
    try {
      engine=new B.Engine(canvas,true,{preserveDrawingBuffer:true,stencil:false},false);
      engine.setSize(192,192);
      scene=new B.Scene(engine);scene.clearColor=new B.Color4(.10,.18,.21,1);
      const camera=new B.ArcRotateCamera('Item photo',1.34,1.30,3,B.Vector3.Zero(),scene);
      camera.mode=B.Camera.ORTHOGRAPHIC_CAMERA;
      camera.minZ=.01; camera.maxZ=10;
      scene.activeCamera=camera;
      const light=new B.HemisphericLight('Item softbox',new B.Vector3(-.4,1,1),scene);light.intensity=1.3;
      light.groundColor=new B.Color3(.36,.39,.43);
      const head=new B.TransformNode('Item photo anchor',scene);
      const outfit=makeAccessories(head,scene,null), result={};
      for (const item of ACCESSORIES) {
        head.position.set(0,0,0);
        head.computeWorldMatrix(true);
        outfit.set({[item.id]:true});
        const min=new B.Vector3(Infinity,Infinity,Infinity),max=new B.Vector3(-Infinity,-Infinity,-Infinity);
        for (const mesh of outfit.nodes[item.id].getChildMeshes()) {
          mesh.computeWorldMatrix(true);
          const bounds=mesh.getBoundingInfo().boundingBox;
          min.minimizeInPlace(bounds.minimumWorld);max.maximizeInPlace(bounds.maximumWorld);
        }
        // Center the actual geometry, including chains/arms, instead of aiming
        // a reused orbit camera at each accessory's head-local offset.
        head.position.copyFrom(min.add(max).scale(-.5));
        head.computeWorldMatrix(true);
        const halfSize=Math.max(.08,max.subtract(min).length()*.60);
        camera.orthoLeft=-halfSize; camera.orthoRight=halfSize;
        camera.orthoBottom=-halfSize; camera.orthoTop=halfSize;
        camera.getProjectionMatrix(true);
        await scene.whenReadyAsync(); scene.render();
        result[item.id]=canvas.toDataURL('image/png');
      }
      return result;
    } finally { scene?.dispose(); engine?.dispose(); }
  })();
  return previewPromise;
}
