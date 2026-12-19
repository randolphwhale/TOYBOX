import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {allSpells,allWeapons} from '../../src/systems/api.js';
import {spellMeta,spellPickupMesh,SPELL_PAIRS} from '../../src/systems/spells.js';
import {heldMesh} from '../../src/systems/weapons.js';
const {kit,THREE}=await engine();
const seen=new Set();
for(const r of allSpells()){
  const m=spellPickupMesh(r,kit,{}),meta=spellMeta(r);
  for(const key of [meta.school,meta.type]){
    const stamp=m.getObjectByName('seal-'+key);assert(stamp,key);
    assert(stamp.geometry.index.count>=3,key);
  }
  const box=new THREE.Box3().setFromObject(m);assert(Number.isFinite(box.max.y));seen.add(meta.school);
}
assert.equal(seen.size,8);
for(const r of allWeapons()){
 const m=heldMesh(r,kit);assert(Number.isFinite(m.tip.z),r.id);
}
console.log('models',allSpells().length,allWeapons().length);
const part=(id,type,pos,scale=[1,1,1])=>({id,type,pos,scale,yaw:0,props:{}});
const w=await makeWorld({name:'Equipment',version:1,settings:{startSpells:['fireball','ice_bolt','chain_lightning']},parts:[part('s','start',[0,1,0]),part('f','ground_slab',[0,0,0],[5,1,5])]});
const input=stubInput();setInput(w,input);
const c=w.ctx,p=w.player,lo=p.loadout,eq=c.equipment,S=c.spells;
const tick=(n=1)=>{for(let i=0;i<n;i++)w.update(1/60)};
tick(3);
for(const id of ['base_slingshot','base_bow']){
 eq.give(id);tick();
 const rig=p.model.held.stockDraw;
 const z=rig.load.position.z;
 input.attack.held=input.attack.pressed=true;tick();input.attack.pressed=false;tick(30);
 assert(rig.load.position.z<z-.1,'pull');assert(lo._motion?.group.visible);
 input.attack.held=false;input.attack.released=true;tick();input.attack.released=false;
 assert(Math.abs(rig.load.position.z-z)<.001);tick(45);
}
eq.give('base_wooden_sword');tick();
eq.imbue('shock',5);
S.imbue('fireball',lo);
assert.equal(eq.imbued('base_wooden_sword'),'fire');
assert.equal(eq.imbued('base_bow'),'shock');
for(let i=0;i<6;i++)S.releaseImbue('hit',p.pos,{zone:false});
assert.equal(eq.imbued(),'shock');
c.beat={bpm:180,phase:.5};assert(!lo._onBeat());c.beat.phase=.01;assert(lo._onBeat());
lo._startSwing(lo.activeRec,false);const sw=lo.swing;assert(sw.edgeTime>0);sw.t=sw.edgeTime+.01;lo._timingCue();assert(lo._motion.group.visible);
lo._melee(1/60,{pressed:true,held:true},lo.activeRec);assert(lo._fam.edgeNext);
lo._swingStep(1/60,input);assert(lo.swing.hit.edge);
lo.onRespawn();assert(!lo.holding&&!lo.buffered&&!lo._motion.group.visible);
S.reset();S.add('ice_bolt');S.add('gust');
let pair;c.events.on('spellPair',o=>pair=o);assert(S.cast(0));assert(S.cast(1));assert.equal(pair.label,SPELL_PAIRS.tempest[1]);
S.reset();S.mode='deck';S.handSize=1;S.setDeck(['fireball','ice_bolt']);assert(S.cast(0));
for(let i=0;i<35;i++)S.update(1/60);assert(S.deck[0].drawing);
S.update(1/60);assert(!S.deck[0].drawing);
input.cast.pressed=input.cast.held=true;S.update(1/60);assert(S.charge>0);
input.cast.pressed=false;p.dead=true;S.update(1/60);assert.equal(S.charge,0);
p.dead=false;input.cast.held=false;S.update(1/60);assert.equal(S.deck[0].cd,0);
w.dispose();console.log('PASS weapon draw, imbue ownership, rhythm, Edge, pair, redraw, cast cancellation');
const example={tide:'tide_water_jet',ember:'fireball',tempest:'gust',rime:'ice_bolt',clockwork:'levitate',grove:'quake',dawn:'shield_bubble',dusk:'blink'};
for(const [end,[start,label]] of Object.entries(SPELL_PAIRS)){
 const ww=await makeWorld({name:label,version:1,settings:{},parts:[part('s','start',[0,1,0]),part('f','ground_slab',[0,0,0],[5,1,5])]});
 setInput(ww,stubInput());ww.update(1/60);
 const sp=ww.ctx.spells;
 let outcome;ww.ctx.events.on('spellPair',o=>outcome=o);
 for(const key of [start,end]){
   assert(sp.add(example[key]),key);assert(sp.cast(sp.selected),key);
 }
 assert.equal(outcome?.label,label);
 ww.update(1/60);ww.dispose();
}
console.log('PASS all eight spell pair orders');
