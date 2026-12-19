import * as THREE from 'three';
const hasDom=()=>typeof document!=='undefined'&&!!document.createElement&&!document.__qaStub;
let pinTex = null;
export function texture() {
  if (pinTex || !hasDom()) return pinTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 80; const g = c.getContext('2d');
  g.fillStyle = '#ffd23f'; g.strokeStyle = '#2b1636'; g.lineWidth = 4; g.beginPath(); g.moveTo(10, 6); g.lineTo(54, 6); g.lineTo(54, 50); g.lineTo(36, 50); g.lineTo(32, 74); g.lineTo(28, 50); g.lineTo(10, 50); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#2b1636'; for (const y of [18, 28, 38]) g.fillRect(18, y, 28, 4);
  pinTex = new THREE.CanvasTexture(c); pinTex.colorSpace = THREE.SRGBColorSpace; return pinTex;
}

// Flag placement aids before static merging. The editor uses a separate model.
export function registerGuides(world,e){
  const root=e.object3D;
  if(!root?.traverse)return;
  root.traverse(o=>{
    if(o.name!=='editorOnly' && !o.userData?.editorOnly)return;
    // A zone may use the root for activation and LOD. Keep the hidden
    // state independent of that root so waking an entity cannot reveal it.
    if(o===root && o.isGroup){
      for(const child of o.children)register(child);
    }else register(o);
  });
  function register(o){
    (e._makerGuides??=[]).push(o);
    o.visible=!!world._showGuides;
    e.noBatch=true;
  }
}

let material;
export function showMakerPins(world,on){
  if(!world?.root)return;
  world._showGuides=!!on;
  for(const e of world.entities||[])if(e._makerGuides)for(const o of e._makerGuides)o.visible=!!on;
  if(world._makerPins){world._makerPins.visible=!!on;return;}
  const notes=world.level?.ext?.editor?.notes;
  if(!on||!Array.isArray(notes)||!notes.length)return;
  material??=new THREE.SpriteMaterial({map:texture(),depthTest:false,depthWrite:false,transparent:true});
  const pins=world._makerPins=new THREE.Group();
  pins.name='play-note-pins';
  for(const n of notes){
    if(!Array.isArray(n?.at)||n.at.length<3||!n.at.every(Number.isFinite))continue;
    const sp=new THREE.Sprite(material);
    sp.position.fromArray(n.at);sp.position.y+=.56;
    sp.scale.set(.9,1.125,1);sp.renderOrder=999;sp.raycast=()=>{};
    pins.add(sp);
  }
  world.root.add(pins);
}
