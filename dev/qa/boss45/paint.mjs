// Animation controls. These deliberately call poses and flashes, never scoring a win.
import {run,finish} from './controlWorld.mjs';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
const ids=['frost_aurora_stag','frost_cornice_king','boss_core','gloom_madame_cobwebb','tide_drowned_dreadnought'];
const near=(x,y)=>Math.abs(x-y)<1e-5;
function flash(e,isBoss){
 assert.equal(!!e.isBoss,isBoss);
 e.hurtFlash(.21,0xffffff);e.updateVisualFx(1/60);
 const factors=[];
 for(const {m,e:base} of e._mats){
  if(!base||!m.color||!m.emissive)continue;
  const c=['r','g','b'].find(k=>base[k]<.95);if(!c)continue;
  const factor=(m.emissive[c]-base[c])/(1-base[c]);
  const strength=isBoss?factor*Math.max(1,m.emissiveIntensity||1):factor;
  assert(isBoss?strength>=.089&&strength<=.451:near(strength,.85),'unreadable flash '+strength);
  factors.push(strength);
 }
 assert(factors.length>3);
 e.updateVisualFx(.25);
 for(const {m,e:base} of e._mats)if(base&&m.emissive)assert(m.emissive.equals(base),'lingering tint');
 return [factors.length,...[Math.min(...factors),Math.max(...factors)].map(x=>+x.toFixed(4))];
}
function bounds(root,node){
 root.updateWorldMatrix(true,true);
 const box=new Box3(),inverse=root.matrixWorld.clone().invert();
 node.traverse(o=>{
  assert(o.matrixWorld.elements.every(Number.isFinite));
  if(!o.geometry)return;
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  box.union(o.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld)));
 });
 assert(!box.isEmpty());return box;
}
for(const id of ids)for(const shape of ['moon','column']){
 await run(id,shape,'contrast and recovery',({e,foreign,row})=>{
  row.boss=flash(e,true);
  row.enemy=flash(foreign('carni_tin_drummer'),false);
 });
}
for(const shape of ['moon','column']){
 await run(ids[0],shape,'stag stride and vulnerability',({e,row,step})=>{
  const I=e.rig.inner,belly=I.children[0],neck=e.neck;
  assert(e.legs.length===4&&e.tines.length>=22&&neck.getObjectByName('stagEyes'));
  const body=bounds(I,belly);row.range=[1,-1];
  for(const state of ['circle','aim','charge','beam','dazed']){
   e.setState(state);
   for(let i=0;i<36;i++){
    e.animate(1/60);
    for(const leg of e.legs){
     assert(bounds(I,leg.children[0]).intersectsBox(body),'detached leg');
     row.range=[Math.min(row.range[0],leg.rotation.x),Math.max(row.range[1],leg.rotation.x)];
    }
    assert(bounds(I,neck).intersectsBox(body),'detached head');
   }
  }
  row.range=row.range.map(n=>+n.toFixed(3));assert(row.range[0]<-.34&&row.range[1]>.34);
  step(3);assert(e.tines.every(({m,base})=>m.emissiveIntensity<.1&&near(m.color.g,.16*base.g)));
  e.setState('circle');step(3);assert(e.tines.every(({m,base})=>m.emissiveIntensity>.4&&m.color.equals(base)));
 });
 await run(ids[1],shape,'exposed gem and eyes',({e,row,step})=>{
  const I=e.rig.inner,crown=e.crown,snow=I.children[0];
  const gem=bounds(I,e.gem).getCenter(new Vector3()),face=bounds(I,I.getObjectByName('driftEyes'));
  row.gem=gem.toArray().map(n=>+n.toFixed(3));
  assert(crown.visible&&gem.z>.48&&gem.y>2.4&&bounds(I,snow).intersectsBox(bounds(I,crown)));
  assert(face.max.z>bounds(I,snow).max.z);
  e.setState('slump');step(3);
  assert(e.gem.material.emissiveIntensity>.68&&gem.y*I.scale.y<e.body.height,'crown cannot be reached');
 });
}
finish();
