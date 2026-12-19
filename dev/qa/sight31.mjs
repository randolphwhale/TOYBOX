import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const guns=registry.allDefs().filter(d=>d.id.startsWith('gear_gallery_'));
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,rot:0,yaw:0,props});
for(const where of ['side','south','cylinder','wall'])for(const d of guns){
 const p0=where==='south'?[0,-8.1,0]:[8.1,0,0];
 const base=where==='cylinder'?[part('cylinder',[0,-8,0],[8,8,8],{wrapGravity:true,wrapEnemies:true})]:where==='wall'?[part('block',[7,-10,0],[1,20,20]),part('gravity_field',[0,-10,0],[4,4,4],{direction:'left',enemies:true})]:[part('gravity_planet',[0,-8,0],[1,1,1],{enemies:true})];
 const w=await makeWorld({name:'Rotated range',version:1,ext:{view:{preset:'first',injury:true}},parts:[part('start',p0),...base,part(d.id,[0,40,0])],settings:{killY:-60}});
 try{
 const p=w.player,i=stubInput();setInput(w,i);
 const go=n=>{while(n-->0){w.update(1/60);i.clearEdges()}};
 w.ctx.equipment.give(d.weaponId);go(50);
 assert.ok(w.ctx.firstPerson.active&&p.gravityFrame&&!p.dead);
 const cam=w.camera.camera,fwd=cam.getWorldDirection(new THREE.Vector3());
 i.attack.held=i.attack.pressed=true;go(1);
 const shots=w.entities.filter(e=>e.isProjectile);
 const aim=shots.map(s=>s.body.vel.clone().normalize().dot(fwd));
 console.log(where,d.id,shots.length,Math.min(...aim).toFixed(3),p.grounded);
 assert.equal(shots.length,w.ctx.equipment.activeRec.pellets);assert.ok(aim.every(a=>a>.84));
 }finally{w.dispose()}
}
