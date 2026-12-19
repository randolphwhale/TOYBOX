import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={}){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
const moon=(x,r=3,props={})=>part('gravity_planet',[x,-r,0],[r/8,r/8,r/8],{reach:14,enemies:true,...props});
const b=(z=0,sz=6)=>part('block',[0,-4,z],[5,8,sz],{surfaceMoon:true,moonLink:'A',enemies:true});
for(const [type,parts,x,y,z] of [
 ['block',[b()],0,4,0],['linked',[b(-3,3),b(3,3)],0,4,-1],
 ['ring',[part('gravity_ribbon',[0,-2,0])],0,2,9],
 ['eight',[part('gravity_ribbon',[0,-2,0],[1,1,1],{path:'eight'})],0,2,0]]){
 const {p,w,i,tick}=await play([part('start',[x,y+.1,z]),...parts]);
 tick(40);i.move.z=1;
 let bad=0,peak=0,min=100,max=-100,turn=0;
 for(let j=0;j<520;j++){
  let q=p.gravityFrame?.q;tick(1);if(!p.grounded)bad++;
  const a=q&&p.gravityFrame?q.angleTo(p.gravityFrame.q):0;turn+=a;peak=Math.max(peak,a);
  min=Math.min(min,p.pos.y);max=Math.max(max,p.pos.y);
  if(j%50===0)console.log(type,j,p.pos.toArray().map(x=>+x.toFixed(2)),p.state);
 }
 console.log('trace',type,bad,peak,min,max,turn);assert.ok(!bad&&peak<.19&&turn>12&&min<-1&&max>1);w.dispose();
}
const {Particles}=await import('../../src/gfx/particles.js');
const {Matrix4}=await import('three');
const {beamPath,beginWave,wavePose}=await import('../../src/play/orbits.js');
for(const pos of [[5,0,0],[0,-4,0],[0,4,0],[0,0,6],[0,0,-6],[-5,0,0]]){
 const {w,p,tick,i}=await play([part('start',pos),b()]);tick(10);
 const pool=new Particles(),old=w.ctx.particles;w.ctx.particles=pool;
 const axis=new V(0,1,0).applyQuaternion(p.gravityFrame.q);
 w.gravity.run(p,()=>{
  p.vel.set(0,0,9);p.chain=2;p._chainDir=null;p.sinceLand=0;p.bufferT=.1;p.setState('run');
  p._tryJumpGround(i,p._t,{x:0,z:1,mag:1});assert.equal(p.state,'jump3');
  p._poundLand();
 });
 pool.update(.1);
 const m=new Matrix4(),mesh=pool.pools.ring.mesh;
 assert.equal(mesh.count,2);
 for(let j=0;j<2;j++){
  mesh.getMatrixAt(j,m);const n=new V(0,1,0).transformDirection(m);
  assert.ok(n.dot(axis)>.99999);
 }
 pool.clear();pool.burst('ring',new V());pool.update(.1);mesh.getMatrixAt(0,m);
 assert.ok(new V(0,1,0).transformDirection(m).y>.99999);
 if(pos[1]===4)w.gravity.run(p,()=>{
  const wave={r:7};beginWave(p,wave);
  const a=wavePose(p,wave,p);
  assert.ok(a.points.some(v=>v.y<2.6));
  const path=beamPath(p,0,1,12);assert.ok(path.at(-1).y<0);
  assert.equal(wavePose(p,wave,{pos:a.points[0]}).hits,true);
 });
 pool.dispose();w.ctx.particles=old;w.dispose();
}
console.log('Six faces, twelve actual shock ring matrices, six pooled resets and curved attack checks passed');
