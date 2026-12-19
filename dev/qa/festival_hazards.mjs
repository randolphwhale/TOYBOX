// Fresh worlds. Check each moving mesh against the actual hazard adapter.
// Include resizing, signal lockout, phase, actor height and real HP changes.
import assert from 'node:assert/strict';
import { engine, makeWorld, heavySlot } from './lib.mjs';
heavySlot('festival_hazards');
const {registry,THREE,kit}=await engine();
const defs=registry.allDefs().filter(d=>d.id.startsWith('festival_'));
assert.equal(defs.length,48);
// Inactive decorative nodes still contribute to some mesh bounds. Keep
// them close to the real hazard so editor previews stay legible.
for (const d of defs) {
  const mesh=d.buildMesh({type:d.id,props:{}},kit);
  const bounds=new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3());
  assert.ok(Math.max(...bounds.toArray()) < 12,d.id+' preview bounds');
  assert.ok(mesh.userData.refs.parts.some(a=>a.node.visible), d.id+' preview shows danger');
}
let samples=0, worlds=0;
const part = (type,pos,props={},yaw=0,scale=[1,1,1])=>({id:type,type,pos,props,yaw,rot:0,scale});
async function world(type,props={},yaw=0,scale) {
  const w=await makeWorld({name:type,version:1,settings:{},parts:[
    part('ground_slab',[0,0,0],{},0,[4,1,4]),part('start',[0,1,9]),
    part(type,[0,1,0],props,yaw,scale),
  ]},{noBatch:true});
  worlds++;return w;
}
const probe = (x,y,z,height=1.6) => [{x,y,z},{isWalker:true,actor:{body:{height,radius:.36}}}];
for(const d of defs) for(const flip of [false,true]){
  const scale=flip?(d.scaleMode==='xz'?[1.4,1,.7]:[1.2,1.2,1.2]):[1,1,1];
  const w=await world(d.id,{mode:'while ON',reverse:flip,phase:flip?45:0,period:4},flip?73:0,scale);
  const h=w.byId.get(d.id);
  assert.ok(h?.kartHit,d.id);
  h.update(.65,w.ctx);
  assert.ok(h.refs.parts.every(a=>!a.live),d.id+' signal off');
  h.onSignal('A',true);
  h.update(.18,w.ctx);
  assert.ok(h.refs.parts.every(a=>!a.live),d.id+' initial warning');
  assert.ok(h.warn,d.id+' warning flag');
  const checked=new Set();
  for(let f=0;f<260;f++){
    h.update(1/60,w.ctx);
    assert.equal(h._errd,undefined,d.id);
    h.object3D.updateMatrixWorld(true);
    for(const a of h.refs.parts){
      assert.equal(a.live,a.node.visible,d.id);
      if(!a.live)continue;
      checked.add(a);
      const v=a.node.position.clone().multiply(h.scale);
      const k=probe(v.x,v.y,v.z);
      assert.ok(h.kartHit(...k),d.id+' centre contact');
      assert.equal(h.kartHit(...k),null,d.id+' no repeated hit');
      assert.ok(h.kartHit(v,{}),d.id+' kart contact');
      assert.equal(h.kartHit(...probe(v.x,20,v.z)),null,d.id+' jump clearance');
      assert.equal(h.kartHit(...probe(17,v.y,v.z)),null,d.id+' lateral clearance');
      samples++;
    }
  }
  assert.ok(checked.size,d.id+' never active');
  h.onSignal('A',false); h.update(1/60,w.ctx);
  assert.ok(h.refs.parts.every(a=>!a.live),d.id+' can disable');
  w.dispose();
}
const gate=await world('festival_split',{effect:'hurt'});
const h=gate.byId.get('festival_split');
for(let i=0;i<45;i++)gate.update(1/60);
assert.equal(h.kartHit(...probe(-1.5,.4,0,.9)),null,'duck under the high beam');
assert.ok(h.kartHit(...probe(-1.5,.4,0,1.7)),'high beam stops a standing player');
gate.player.pos.set(1.5,1,0);
let struck=0;
const old=gate.player.hurt.bind(gate.player);
gate.player.hurt=(...args)=>{struck++;return old(...args)};
for(let i=0;i<8;i++)gate.update(1/60);
assert.equal(struck,1,'real walker bridge and cooldown');
gate.dispose();
console.log('PASS',defs.length,'festival hazards,',worlds,'worlds and',samples,'moving contact samples');
