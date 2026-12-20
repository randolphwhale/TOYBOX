import assert from 'node:assert/strict';
import {pt,sim,course,registry} from './world.mjs';
const {furn,FURNITURE}=await import('../../../src/parts/kit_home.js');
const {finishMat}=await import('../../../src/kits/home/finishes.js');
const {makeRecord,solve,recBox}=await import('../../../src/kits/home/layout.js');
const {homeOffset}=await import('../../../src/parts/homePlan.js');

const picker=(D,key,source)=>{
  const idx=D.stripList().findIndex(r=>r.id===key&&(!source||r.source===source));
  assert(idx>=0,'Missing '+key+' in '+D.tab+' ('+source+')');D.pick(idx);
};
const held=(D,x,d,yaw)=>{
  D.cursor.x=x;D.cursor.z=d;if(yaw!=null)D.yaw=yaw;
  assert(D.place(),D.msg||'Not placed');
};
const sample=pt('h','home_house_bakery',[0,1,0],{layout:'empty',name:'Study',furniture:'owned',$homeId:'study'});
const study=course('Adopt and move',[
  sample,
  pt('desk','home_f_base_round_table',[0,1.2,0],{variant:2},17.5,1.5),
  pt('lamp','home_f_base_lantern',[0,2.325,0],{lit:false,lightMode:'channel',solidity:'pass through',lightChannel:'Q',paletteWash:'plum'},28,1.25),
  pt('pie','home_f_village_pie',[2,1.2,0]),
  pt('switch','home_f_base_floor_lamp',[2,1.2,-2],{lit:true}),
  pt('piano','home_f_luxury_piano',[-2.5,1.2,-1.9],{song:'Waltz'}),
]);
let saved;
{
  const {D,H,w,p,done}=await sim(study);
  const z=D.zones()[0],get=fid=>z.live.find(l=>l.rec[0]===fid);
  assert.equal(z.live.length,5);
  const lamp=get('base_lantern');
  assert.equal(lamp.ent.part.props.paletteWash,'plum');assert.equal(lamp.ent.part.props.lightMode,'channel');
  assert.equal(lamp.ent.part.props.lightChannel,'Q');assert.equal(lamp.ent.colliders.length,0);
  assert.equal(lamp.ent.scale.x,1.25);assert.equal(lamp.rec[2],1.325);
  const manual=get('base_floor_lamp');manual.ent.c.interact.act();assert(!manual.ent.c.on);
  const counter=get('village_pie');counter.ent.c.interact.act();assert.equal(H.bag.count('good_cake'),1);
  const table=get('base_round_table').rec;
  assert.equal(table[4],17.5);assert.equal(table[6],2);
  assert(D.open(z));assert(D.pickUp(table,{group:true}));assert.equal(D.hand.records.length,2);
  assert.equal(z.data().held.length,2);
  held(D,-1.9,.6,107.5);
  assert.equal(D.undo.length,1);
  assert.equal(get('base_lantern').rec[4],118);
  assert.equal(get('base_lantern').rec[1],-1.9);
  assert.equal(get('base_lantern').ent.part.props.lightChannel,'Q');
  assert.equal(get('base_round_table').ent.scale.x,1.5);
  D.doUndo();assert.equal(get('base_round_table').rec[1],0);assert.equal(get('base_lantern').rec[1],0);
  D.doRedo();assert.equal(get('base_lantern').rec[1],-1.9);
  D.pickUp(get('village_pie').rec);held(D,1.1,0,0);get('village_pie').ent.c.interact.act();
  assert.equal(H.bag.count('good_cake'),1);
  D.pickUp(get('village_pie').rec);D.store();
  assert.equal(z.data().storage.length,1);assert(!H.bag.count('f:village_pie'));
  picker(D,'f:village_pie','room');held(D,1.5,.4,0);
  get('village_pie').ent.c.interact.act();assert.equal(H.bag.count('good_cake'),1);
  D.doUndo();assert.equal(z.data().storage.length,1);D.doRedo();
  D.pickUp(get('luxury_piano').rec);D.store();
  picker(D,'f:luxury_piano','room');held(D,-2.45,-1.7,15);
  assert.equal(get('luxury_piano').ent.part.props.song,'Waltz');
  D.close();
  assert(!get('base_floor_lamp').ent.c.on);
  saved=structuredClone(z.data().items);H.commit();done();
  console.log('PASS scale, variant, fine yaw, light channel, solidity, palette, grouped move, undo and redo, storage, song and daily receipt');
}
{
  const {D,H,done}=await sim(study);
  const z=D.zones()[0];assert.deepEqual(z.data().items,saved);
  assert.equal(z.live.find(l=>l.rec[0]==='base_floor_lamp').ent.c.on,false);
  const c=z.live.find(l=>l.rec[0]==='village_pie').ent.c;
  c.interact.act();assert.equal(H.bag.count('good_cake'),1);
  H.newDay('test');c.interact.act();assert.equal(H.bag.count('good_cake'),2);
  done();
  console.log('PASS receipt rejects repeat after reload, pays on next day');
}
{
  const a=pt('a','home_room',[0,1,0],{name:'Old room',w:9,d:7});
  const table=pt('table','home_f_base_round_table',[3.5,1.2,0]);
  const lvl=course('Saved resize',[a,table]);
  const one=await sim(lvl);assert.equal(one.D.zones()[0].live.length,1);
  one.done();
  a.props.w=5;
  const {D,H,done}=await sim(lvl),z=D.zones()[0];
  assert.equal(z.data().items.length,1);assert.equal(z.live.length,0);
  assert(D.open(z));assert.equal(D.order.kind,'resize');D.cancelOrder();D.close();
  assert.equal(z.data().items.length,1);assert(!H.bag.count('f:base_round_table'));
  D.open(z);assert(D.acceptOrder());assert.equal(z.live.length,0);assert.equal(z.data().items.length,0);
  assert.equal(H.bag.count('f:base_round_table'),1);
  D.doUndo();assert.equal(D.unplaced().length,1);assert(!H.bag.count('f:base_round_table'));
  D.doRedo();D.close();done();
  console.log('PASS legacy name save, reduced bounds, preview, cancel, confirm, undo and redo');
}
{
  const parts=['a','b'].map((id,i)=>pt(id,'home_room',[i*15,1,0],{name:'Guest wing '+i,independent:false,shareName:'Guest hall',cutaway:false,$homeId:id},i*90));
  parts.push(pt('chair','home_f_base_stool',[0,1.2,0]));
  const {D,H,done}=await sim(course('Mirrors',parts));
  const [a,b]=D.zones();
  assert.equal(a.data(),b.data());assert.equal(D.placedCount(),1);
  assert(D.open(a));D.pickUp(a.data().items[0]);held(D,1,0,90);
  assert.equal(b.live.length,1);assert(Math.abs(b.live[0].ent.pos.z+1)<.001);
  H.bag.add('w:wall_sky');H.bag.add('w:wall_mint');D.setTab('finishes');
  picker(D,'w:wall_sky');assert(D.place());D.finishSide='left';
  picker(D,'w:wall_mint');assert(D.place());
  const colors=z=>{
    const result={};z.ent.object3D.traverse(m=>{if(m.userData.fin==='wall')result[m.userData.side]=m.material===finishMat('wall_mint')?'mint':m.material===finishMat('wall_sky')?'sky':'other';});
    return result;
  };
  assert.deepEqual(colors(a),{back:'sky',front:'sky',left:'mint',right:'sky'});assert.deepEqual(colors(a),colors(b));
  D.doUndo();assert.equal(colors(b).left,'sky');D.doRedo();assert.equal(colors(a).left,'mint');
  D.close();done();
  console.log('PASS intentional shared layout, rotated live mirror, independent face paper and undo');
}
{
  const {D,H,done}=await sim(course('Slots and doors',[pt('h','home_house_bakery',[0,1,0],{layout:'empty',doorLeaf:'swing',$homeId:'slot'})]));
  const z=D.zones()[0];assert(D.open(z));
  picker(D,'f:base_bookcase');held(D,0,-1.5,90);
  const b=z.data().items[0];
  const lamp=furn('base_lantern');
  const q=D.solve(z,lamp,0,-1.5,90);assert(q.ok&&q.slot==='Shelf 1 of 2'&&q.y===2);
  picker(D,'f:base_lantern');held(D,0,-1.5,90);held(D,0,-1.5,90);
  assert(!D.solve(z,lamp,0,-1.5,90).ok);
  assert(!D.solve(z,furn('luxury_piano_clock'),0,-1.5,90).ok);
  assert(!D.solve(z,furn('base_stool'),0,2.2,0).ok);
  assert(!D.solve(z,furn('clover_clock'),-3.8,0,0).ok);
  assert(D.solve(z,furn('clover_clock'),-3.8,-2,0).ok);
  picker(D,'f:clover_rug');held(D,1,0,0);held(D,1,0,15);
  assert.equal(z.data().items.at(-1)[2],.208);
  assert(D.pickUp(b,{group:true}));assert.equal(D.hand.records.length,3);
  held(D,2.7,-1,45);assert.equal(z.data().items.length,5);
  D.doUndo();assert.deepEqual(z.data().items.map(r=>r[4]),[90,90,90,0,15]);
  D.close();done();
  console.log('PASS two shelf slots, held stack, oversized refusal, door sweep, clear window and layered rugs');
}
{
  const {D,H,done}=await sim(course('Quotes',[pt('h','home_house_bakery',[0,1,0],{layout:'empty',furniture:'owned',$homeId:'cart'})]));
  const z=D.zones()[0];H.bag.add('f:base_stool');H.addSparks(30000,'test');
  assert(D.open(z));D.setTab('catalogue');
  const n=D.stripList().length;assert(n>=640);
  D.setFilters({verb:'sit',layer:'floor',footprint:'small',height:'low',quantity:'1',price:150});
  const list=D.stripList();assert.equal(list.length,1);assert.equal(list[0].id,'f:base_stool');
  D.setFilters({season:'winter'});assert.equal(D.stripList().length,24);
  D.setFilters({season:'summer',search:'melon'});assert.equal(D.stripList().length,3);
  D.setFilters({});
  const money=H.sparks;
  assert(D.previewLayout('bakery'),D.msg);assert.equal(D.order.missing.length,8);
  const bill=D.order.total;
  D.cancelOrder();assert.equal(H.sparks,money);assert(!z.live.length);
  H.marketPrice=price=>price*2;
  assert(D.previewLayout('bakery'));assert.equal(D.order.total,bill*2);
  H.marketPrice=undefined;assert.equal(D.acceptOrder(),false);assert.equal(H.sparks,money);
  assert(D.previewLayout('bakery'));assert(D.acceptOrder());
  assert.equal(H.sparks,money-bill);assert.equal(z.live.length,9);
  D.doUndo();assert(!z.live.length);assert.equal(H.sparks,money-bill);
  assert.equal(H.bag.count('f:base_stool'),2);assert.equal(D.stock().reduce((sum,r)=>sum+r.n,0),9);
  D.doRedo();assert.equal(z.live.length,9);assert(!D.stock().length);
  assert(D.previewLayout('bakery'));assert(!D.order.missing.length);D.cancelOrder();
  D.close();done();
  console.log('PASS filters on',n,'entries, 8-item purchase, quote refresh, one-step arrangement undo and no double charge');
}
