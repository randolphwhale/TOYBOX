// Gate prompts share the actual entry height. Sprite scaling must not
// affect a second portal using the same material or a second camera.
import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import {nearestDoor,fitHubLabel} from '../../src/systems/hub.js';
const {registry,THREE:T}=await engine();await registry.ensureAll();
const part=(type,x,id=type)=>({id,type,pos:[x,0,0],rot:0,yaw:42,scale:[1,1,1],props:{}});
const types=['progress_door','hub_portal','link_door'];
const w=await makeWorld({version:1,name:'The high doors',settings:{},parts:[part('start',-10),...types.map((type,j)=>part(type,10*j))]});
try{
 const p=w.player;
 const gates=types.map(t=>w.byId.get(t));
 for (const g of gates) {
  assert(g.hub);assert(g.promptHeight>0);
  for(const [y,ok] of [[-1,false],[0,true],[.32,true],[g.promptHeight-.01,true],[g.promptHeight,false],[g.promptHeight+.44,false]]){
   p.pos.copy(g.world(0,y,.5));assert.equal(nearestDoor(gates,p)?.part?.id,ok?g.part.id:undefined);
  }
  p.pos.copy(g.world(0,.2,1));
  const old=p.state;
  for(const k of ['ledge','climb']){p.state=k;assert(!nearestDoor(gates,p))}
  p.state=old;
  g.used=true;assert(!nearestDoor(gates,p));g.used=false;
  const orig=g.scale.y;g.scale.y=.5;p.pos.copy(g.world(0,g.promptHeight+.45,.6));assert(!nearestDoor(gates,p));g.scale.y=orig;
  console.log('PASS',g.part.type,g.promptHeight);
 }
 const dummy=new T.Vector3();
 const visible={pos:dummy.clone().set(2,0,0),promptR:3};
 assert.equal(nearestDoor([{pos:dummy,promptHeight:2,playerLocal:()=>({y:4})},visible],{pos:dummy}),visible);
}finally{w.dispose()}
const mesh=fitHubLabel(new T.Sprite());
mesh.scale.set(4.2,1.44,1);
const clone=fitHubLabel(new T.Sprite(mesh.material));
let shots=0;
for(const ar of [4/3,16/10,16/9,21/9])for(const fov of [37,58,76])for(const scale of [.5,1,2.8])for(const z of [1,2,3,6,9,30,60]){
 const lens=new T.PerspectiveCamera(fov,ar,.1,150);lens.position.z=z;lens.updateMatrixWorld();
 mesh.scale.set(4.2*scale,1.44*scale,1);mesh.updateMatrixWorld();
 const raw=mesh.matrixWorld.clone();mesh.onBeforeRender(null,null,lens);
 const s=new T.Vector3().setFromMatrixScale(mesh.matrixWorld);
 const width=s.x*lens.projectionMatrix.elements[0]/(z*2),height=s.y*lens.projectionMatrix.elements[5]/(z*2);
 assert(width<=.2450001&&height<=.117501,[width,height,z].join());
 if(z===1)assert.equal(width,0);if(z===60&&scale<=1)assert.equal(s.x,mesh.scale.x);
 assert.equal(clone.material.opacity,1);mesh.onAfterRender();assert(mesh.matrixWorld.equals(raw));shots++;
}
console.log('PASS',shots,'draws using four aspect ratios, three lenses and three scales');
