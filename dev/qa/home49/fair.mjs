// Legacy saves, one-time permissions and locked preview prices.
import assert from 'node:assert/strict';
import {course,pt,sim} from './world.mjs';
import {createSaveApi} from '../../../src/game/GameSave.js';
const {ACTIONS,ACTION_UI_SPECS}=await import('../../../src/logic/actions.js');
const {COLLECTIONS}=await import('../../../src/parts/home_collections.js');
const gameId='qa-fair-49';
const old={home:{v:1,given:{legacy:true},bag:{'f:village_rack':1},plots:{Outdoors:{wall:'wall_gingham',items:[]}}}};
const legacy=JSON.stringify(old.home.plots);
const course49=course('Fair rewards',[
  pt('h','home_house_bakery',[0,1,0],{name:'Kitchen',layout:'empty',sets:'village, spring',maxItems:6,furniture:'owned',$homeId:'shop'}),
  pt('a','home_f_spring_drop_lamp',[2.23,1.2,-2],{variant:3}),
]);
let record;
{
  const save=createSaveApi({gameId,data:old});
  const s=await sim(course49,{save}),{w,D,H,done,tick}=s,z=D.zones()[0];
  assert.equal(JSON.stringify(H.home.plots.Outdoors),JSON.stringify(JSON.parse(legacy).Outdoors));
  assert(D.open(z));assert.equal(D.maxItems(),6);
  assert(D.catalogue().every(f=>['base','spring','village'].includes(f.set)));
  assert.equal(z.live[0].rec[6],3); // The author can gift one finished piece.
  D.pickUp(z.live[0].rec);assert(!D.finishLocked(D.hand));assert(D.place());
  D.pick(0);assert.equal(D.hand.f.id,'village_rack');
  for(let i=0;i<3;i++)D.recolour();
  assert(D.finishLocked(D.hand));D.cursor.x=0;D.cursor.z=-1;
  const balance=H.sparks;assert(!D.place());assert(!D.order);
  assert.equal(H.bag.count('f:village_rack'),1);assert.equal(H.sparks,balance);
  assert.match(D.msg,/fair finish/);
  const awards=[];w.ctx.events.on('homeFinish',e=>awards.push(e.sets));
  assert(!D.awardFinish('not a set'));assert(!D.awardFinish('__proto__'));
  assert.equal(ACTION_UI_SPECS.awardHomeFinish.slots[0].options.length,9);
  ACTIONS.awardHomeFinish({ctx:w.ctx},{value:'village'});
  ACTIONS.awardHomeFinish({ctx:w.ctx},{value:'village'});
  assert.deepEqual(awards,[['village']]);assert(!D.finishLocked(D.hand));
  assert(D.place());assert.equal(H.bag.count('f:village_rack'),0);
  D.doUndo();assert(H.home.fair.village);assert.equal(H.bag.count('f:village_rack'),1);
  D.doRedo();D.close();tick();
  record=structuredClone(z.data().items.find(r=>r[0]==='village_rack'));
  assert.equal(record[6],3);H.commit();done();
  console.log('PASS old save, local limits, typed hook, locked preview kept stock and wallet, repeated grant, undo and redo');
}
{
  const {H,D,done}=await sim(course49,{save:createSaveApi({gameId})});
  const z=D.zones()[0];
  assert.deepEqual(z.data().items.find(r=>r[0]==='village_rack'),record);
  assert(!D.awardFinish('village'));assert(D.awardFinish('all',{quiet:true}));assert(!D.awardFinish('all'));
  for(const set of Object.keys(COLLECTIONS))assert.equal(H.home.fair[set],true);
  done();
  console.log('PASS earned palette in active slot, idempotent grant of all eight collections');
}
{
  const sim0=await sim(course('Fair at home',[pt('flat','home_room',[0,1,0],{furniture:'free'})]));
  const {D,H,done}=sim0,z=D.zones()[0];
  assert(D.open(z));assert(!H.first('plot'));
  D.pick(D.stripList().findIndex(r=>r.id==='f:spring_flowers'));D.cursor.z=-2;
  for(let i=0;i<3;i++)D.recolour();
  assert(D.finishLocked(D.hand));assert(!D.place());
  assert(D.awardFinish('spring'));assert(D.place());
  assert.equal(z.live[0].rec[6],3);D.close();done();
  console.log('PASS standalone home with no plot or fair sector');
}
