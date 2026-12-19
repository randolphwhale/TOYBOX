import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {startPulse,drawPulse} from '../../src/play/pulseMesh.js';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,Y=new V(0,1,0),part=(type,pos,props={},s=1)=>({id:type,type,pos,props,scale:[s,s,s],yaw:0,rot:0});
let total=0;
for(const shape of ['sphere','drum','ceiling','wall']){
 const moon=shape==='sphere',drum=shape==='drum',wall=shape==='wall';
 const field=moon?part('gravity_planet',[0,-16,0],{enemies:true},2):drum?part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true},16):part('gravity_field',[0,-9,0],{direction:wall?'left':'up',enemies:true},4);
 const w=await makeWorld({name:'Pulse',version:1,settings:{killY:-65},parts:[field,part('start',drum||moon?[16,0,0]:[0,0,0])]});
 try{
  setInput(w,stubInput());w.update(1/60);
  const owner=w.player,f=owner.gravityFrame;assert(f);
  const mesh=new THREE.Mesh(new THREE.RingGeometry(),new THREE.MeshBasicMaterial());
  w.gravity.run(owner,()=>{
   for(const kart of [false,true])for(const radius of [1,4,8])for(const gap of [0,.78,1.4])for(const height of [0,1.4]){
    const wave=startPulse(owner,.1);
    const angle=(radius+gap)/16;
    const pos=f.orbit?new V(Math.cos(angle),0,Math.sin(angle)).multiplyScalar(16+height).applyQuaternion(f.inv):owner.pos.clone().add(new V(0,height,radius+gap));
    const p=kart?{mounted:{isKart:true,pos,body:{radius:.96,height:.7}},pos:pos.clone().addScaledVector(Y,3)}:{pos};
    const hit=drawPulse(owner,wave,mesh,p,radius);
    assert.equal(hit,height===0&&(gap===0||kart&&gap<1),JSON.stringify({shape,kart,radius,gap,height,hit}));
    assert.equal(drawPulse(owner,wave,mesh,p,radius),false);
    const a=mesh.geometry.attributes.position;
    for(let j=0;j<a.count;j++){
     const v=new V().fromBufferAttribute(a,j);
     const r=moon?v.length():drum?Math.hypot(v.x,v.z):v.applyQuaternion(f.inv).y-owner.pos.y;
     assert(Math.abs(r-(moon||drum?16:0))<.18);
    }
    total++;
   }
  });
 }finally{w.dispose()}
}
console.log('pulse contacts, repeat suppression and mesh alignment passed',total);
