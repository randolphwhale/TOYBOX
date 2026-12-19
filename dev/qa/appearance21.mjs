import {makeWorld,engine} from './lib.mjs';
import assert from 'node:assert/strict';
import {palette} from '../../src/gfx/appearance.js';
const {kit,registry}=await engine();
const part=(type,i)=>({type,id:type+i,props:{},scale:[1,1,1],pos:[i*4,0,0],yaw:0});
const parts=[part('start',-4)];
for(const type of ['grass_block','enemy_walker','coin','champ_bleachers','travel_trotter','stable_saddle_royal']){
 const p=part(type,parts.length),d=registry.getDef(type);
 const keys=palette(d.buildMesh(p,kit));assert(keys.length,type);
 p.props.$look={colors:Object.fromEntries(keys.map(k=>[k,'#fb45ce'])),channel:'Reveal',shadow:'on',invisible:true};
 parts.push(p,part(type,parts.length+1));
}
const w=await makeWorld({version:1,settings:{},parts});
const mats=e=>{const a=[];e.object3D.traverse(o=>{if(o.isMesh)a.push(...[o.material].flat())});return a};
for(const on of [false,true,false]){
 w.signals.set('Reveal',on);w.update(1/60);
 for(let k=1;k<parts.length;k+=2){
  const e=w.byId.get(parts[k].id),m=mats(e);
  assert(m.length&&m.some(x=>x.color?.getHexString()==='fb45ce'),e.id+' colour');
  assert(m.every(x=>x.colorWrite===on),e.id+' visibility');
  assert(!mats(w.byId.get(parts[k+1].id)).some(x=>x.color?.getHexString()==='fb45ce'),e.id+' leak');
  assert(!e.inactive&&e.alive,e.id+' presence');
  e.object3D.traverse(o=>{if(o.isMesh)assert(o.castShadow,e.id+' shadow')});
 }
}
assert(w.byId.get(parts[1].id).colliders.length);
w.dispose();console.log('PASS colours, isolation, signal transitions, active bodies, shadow flags in six families');
