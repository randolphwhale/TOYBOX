// Measure projected size and verify that the pooled instance colours are
// marked for upload when a different effect recycles the same slot.
import assert from 'node:assert/strict';
import * as T from 'three';
import {Particles} from '../../src/gfx/particles.js';
const fx=new Particles(new T.Scene()),m=new T.Matrix4(),point=new T.Vector3();
const cam=new T.PerspectiveCamera(76,1.6,.035,100);
cam.position.set(2,4,3);
const red=new T.Color(0xdd1122),blue=new T.Color(0x0022ff);
let count=0;
const size=(pool,j)=>{
 pool.mesh.getMatrixAt(j,m);
 return Math.hypot(m.elements[0],m.elements[1],m.elements[2]);
};
try{
 for(const [shape,pool] of Object.entries(fx.pools)){
  const flat=shape==='ring';
  for(const fov of [23,55,76,96])for(const roll of [0,Math.PI,1.36]){
   cam.fov=fov;cam.rotation.set(.62,.44,roll);cam.updateMatrixWorld();
   const depth=[-.1,.04,.2,.62,1.18,6];
   for(const d of depth){
    point.set(0,0,-d).applyMatrix4(cam.matrixWorld);
    fx.spawn(shape,fx.base(point,{size:1,flat,color:red}));
   }
   fx.update(.12);
   const ordinary=size(pool,0);
   assert(Math.abs(ordinary-(shape==='puff'||shape==='glowPuff'?2:1))<.0001);
   const version=pool.mesh.instanceColor.version;
   for(const p of pool.list)p.color.copy(blue);
   fx.update(0,cam);
   assert(pool.mesh.instanceColor.version>version,'colour upload');
   assert(pool.mesh.instanceColor.getZ(0)>.99);
   for(const [j,d] of depth.entries()){
    const s=size(pool,j);
    if(flat||d>3)assert(Math.abs(s-ordinary)<.0001,'preserve ring radius and far scale');
    else if(d<.05)assert(s<.0001,'eye');
    else{
     const width=s/(d*Math.tan(Math.PI*fov/360));
     assert(width>0&&width<=(shape==='soft'?.601:.181),'angular scale');
    }
    assert.equal(pool.list[j].life,.12);
   }
   fx.update(0);
   assert(Math.abs(size(pool,1)-ordinary)<.0001,'exit first person without resetting the pool');
   fx.update(1);
   assert(!pool.mesh.visible&&pool.list.length===0);
   count++;
  }
  console.log('PASS',shape,'12 lenses');
 }
 console.log('particle pools',count,'cases');
}finally{fx.dispose()}
