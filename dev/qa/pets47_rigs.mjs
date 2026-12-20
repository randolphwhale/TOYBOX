// Pure geometry. No renderer, assets or running World required.
import assert from 'node:assert/strict';
import {Box3,Group,Vector3} from 'three';
import {KART_BODIES,KART_WHEELS,kartMesh} from '../../src/parts/kit_kart_track.js';
import {kartModel} from '../../src/systems/vehicles/models.js';
import {kit} from '../../src/gfx/meshkit.js';
import {kartPassenger,supportsPassenger} from '../../src/kits/battle/world/passenger.js';
import {buildPet,disposePet} from '../../src/kits/battle/world/petModel.js';
import {SPECIES_LIST} from '../../src/kits/battle/data/species.js';

const scene=new Group(),rider=kartPassenger({kit,scene});
const mounts=[],occupied=[],overlaps=[];
let seen=0,mx=0,low=1,high=0;
function check(mount,model,style) {
  assert.ok(supportsPassenger(mount));
  const base=mount.vis;
  scene.add(model);
  const size=base.children.length;
  const pet=buildPet(kit,SPECIES_LIST[seen++%SPECIES_LIST.length],{scale:.75});
  scene.add(pet);
  rider.ride(pet,mount,1/60);
  const tray=pet.parent;
  assert.ok(rider.active && pet.userData.passenger && pet.visible);
  assert.ok(tray.parent===base && tray.name==='battle-pet-carrier');
  assert.equal(base.children.length,size+1);
  scene.updateMatrixWorld();
  const box=new Box3().setFromObject(pet,true),center=tray.getWorldPosition(new Vector3());
  function occupiedHull(o){
    if(o===tray||!o.visible)return;
    if(o.isMesh){
      const b=new Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld);
      if(box.intersectsBox(b))overlaps.push([style,o.geometry.type,+(b.max.y-box.min.y).toFixed(3)]);
    }
    o.children.forEach(occupiedHull);
  }
  occupiedHull(base);
  const d=box.clone().translate(center.clone().negate());
  const cushion=new Box3().setFromObject(tray.getObjectByName('carrier-cushion'),true);
  assert.ok(Math.abs(box.min.y-cushion.max.y)<.004,pet.name+' seat contact '+(box.min.y-cushion.max.y));
  const span=Math.max(-d.min.x,d.max.x,-d.min.z,d.max.z);
  mx=Math.max(mx,span);
  low=Math.min(low,d.min.y);high=Math.max(high,d.max.y);
  if(span>.34||d.min.y<.035||d.max.y>.75)occupied.push([style,pet.name,span,d.min.y,d.max.y]);
  const axle=tray.position.clone();
  for(let i=0;i<=4;i++){
    base.rotation.set(i*Math.PI/2,i*.22,i*.35);
    rider.ride(pet,mount,1/30);
    assert.ok(pet.parent===tray);
    assert.ok(tray.position.distanceTo(axle)<1e-8);
    assert.ok(tray.getWorldPosition(new Vector3()).distanceTo(base.localToWorld(axle.clone()))<1e-6);
  }
  rider.release();
  assert.ok(pet.parent===scene && !pet.visible && !pet.userData.passenger && pet.scale.x===1);
  assert.equal(base.children.length,size);
  assert.ok(!tray.parent);
  mounts.push([style,+axle.y.toFixed(3)]);
  disposePet(pet);disposePet(model);
  assert.equal(scene.children.length,0);
}
for(const {id:body,traits} of KART_BODIES){
  for(const {id:wheels} of KART_WHEELS){
    const part={type:'kart_racer',props:{body,wheels}};
    const model=kartMesh(part,kit),refs=model.userData.refs;
    check({part,kb:{traits},refs,vis:refs.vis},model,body+' / '+wheels);
  }
}
for(const style of ['sprocket','pennant','box','tub','dodgem','van']){
  const model=kartModel(kit,{style});
  check({part:{type:'vh_kart'},isClassVehicle:true,rec:{class:'kart'},vis:model.getObjectByName('vis')},model,style);
}
assert.ok(!supportsPassenger({part:{type:'boat'},vis:new Group()}));
assert.equal(seen,KART_BODIES.length*KART_WHEELS.length+6);
console.log('Pet tray heights',Math.min(...mounts.map(x=>x[1])),Math.max(...mounts.map(x=>x[1])),
  'Maximum reach',mx.toFixed(3),'Relative bottom and top',low.toFixed(3),high.toFixed(3));
assert.deepEqual(overlaps,[],'Body overlaps the passenger');
assert.deepEqual(occupied,[],'Passenger out of the tray');
console.log('PASS',KART_BODIES.length,'racing bodies ×',KART_WHEELS.length,'wheel sets and six drift kart models with banking, loops and dismount');
