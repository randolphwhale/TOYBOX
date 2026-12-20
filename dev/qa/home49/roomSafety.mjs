import assert from 'node:assert/strict';
import {course,pt,sim} from './world.mjs';
const {furn}=await import('../../../src/parts/kit_home.js');
const {solve}=await import('../../../src/kits/home/layout.js');
const {buildHouseParts}=await import('../../../src/parts/homePlan.js');
const choose=(D,id)=>{
  const i=D.stripList().findIndex(r=>r.id===('f:'+id));
  assert(i>=0,id);D.pick(i);
};
const count=(D,id)=>D.owned().get(id)||0;
const clear=p=>p.ctx.world.canStand(p.pos,p.radius,p.height,{stepClear:.035});
const close=(x,y,d=.005)=>assert(Math.abs(x-y)<d,x+' differs from '+y);

let loaded=0,stocked=0;
for(const [name,n] of [['starter',7],['cosy',13],['bakery',9],['workshop',5],['lounge',7]]){
  const plot=['starter','cosy'].includes(name);
  const type=plot?'home_plot':'home_house_bakery';
  const dims=plot?[[12,10],[10,7],[4,4],[8,6,5]]:[[8,6],[8,4],[10,7],[8,4,5]];
  const level=course('All sizes '+name,dims.map(([w,d,limit],i)=>pt('p'+i,type,[i*18,1,0],{
    w,d,name:name+i,layout:name,furniture:'free',storage:'empty',doorLeaf:'swing',
    ...(limit?{maxItems:limit}:{})
  },i*22.5)));
  const {D,H,done}=await sim(level);
  assert.equal(D.zones().length,dims.length);
  const ids=[];
  for(const [i,z] of D.zones().entries()){
    const d=z.data(),records=[];
    assert.equal(d.items.length+(d.storage?.length||0),n,z.key);
    assert(d.items.length<=(dims[i][2]||80));
    for(const r of d.items){
      const s=solve(z,furn(r[0]),r[1],r[3],r[4],{items:records,zones:D.zones()});
      assert(s.ok,z.key+' '+r[0]+' '+s.why);close(s.x,r[1]);close(s.y,r[2]);close(s.z,r[3]);
      if(r[5]==='surface')assert(s.host);
      records.push(r);
    }
    loaded+=d.items.length;stocked+=d.storage?.length||0;
    assert.equal(z.live.length,d.items.length);
    const expected=d.items.concat(d.storage||[]).map(r=>r[8].uid);
    assert.equal(new Set(expected).size,n);ids.push(expected);
    assert(D.open(z));
    if(d.storage?.length){
      assert.match(D.msg,/Storage/);D.setTab('room');
      assert.equal(D.stripList().filter(r=>r.source==='room').length,d.storage.length);
    }
    const fits=!d.storage?.length;
    assert.equal(D.previewLayout(name),fits,z.key+' '+D.msg);
    if(i<2||!plot&&i===2)assert(fits,z.key);
    if(fits){assert.equal(D.order.records.length,n);D.cancelOrder();}
    D.close();
  }
  H.commit();done();
  const loadedAgain=await sim(level);
  for(const [i,z] of loadedAgain.D.zones().entries()){
    assert.deepEqual(z.data().items.concat(z.data().storage||[]).map(r=>r[8].uid),ids[i]);
    assert(!z.data().firstStored);
  }
  loadedAgain.done();
}
console.log('PASS 20 initial plans, support heights, swing clearance, limits, quote parity and stable reload.',loaded,'placed and',stocked,'stored.');
{
  const {H,D,w,done}=await sim(course('Quotation ledger',[
    pt('h','home_house_bakery',[0,1,0],{layout:'empty',furniture:'owned',$homeId:'counter'}),
    pt('t','home_f_clover_table',[0,1.2,-.2]),
    pt('m','home_f_clover_music',[0,1.98,-.2],{variant:1,song:'song:hello'}),
  ]));
  const z=D.zones()[0],d=z.data();
  H.addSparks(40000,'test');H.bag.add('f:base_stool');
  assert(D.open(z));choose(D,'base_stool');D.cursor={x:-2,z:1};assert(D.place());
  const before=structuredClone(d.items),money=H.sparks;
  const table=d.items.find(r=>r[0]==='clover_table');
  assert(D.pickUp(table,{group:true}));D.rotate(1);assert.equal(D.hand.records.length,2);
  const picked=JSON.stringify(d),held=D.hand;
  assert(!D.previewLayout('no_such_plan'));assert.equal(D.hand,held);assert.equal(JSON.stringify(d),picked);
  assert(D.previewLayout('lounge'));assert.equal(D.order.missing.length,5);assert.equal(D.msg,'');
  assert.equal(D.order.records[3][7],'song:hello');
  assert(z.live.every(l=>!l.ent.object3D.visible));
  D.cancelOrder();assert.equal(JSON.stringify(d),picked);assert.equal(D.hand,held);assert.equal(H.sparks,money);
  assert(z.live.every(l=>l.ent.object3D.visible));assert.equal(D.yaw,90);D.frame(1/60);
  assert(D.previewLayout('lounge'));const price=D.order.total;
  assert(D.acceptOrder());assert.equal(H.sparks,money-price);assert.equal(D.undo.length,2);
  assert.equal(z.live.length,7);assert(!D.hand&&!d.held);
  const check=()=>{
    for(const id of ['clover_table','clover_music','clover_sofa','clover_rug','base_stool'])assert.equal(count(D,id),1,id);
  };
  check();D.doUndo();assert.deepEqual(d.items,before);check();
  D.doUndo();assert.equal(d.items.length,2);check();
  D.doRedo();check();D.doRedo();check();assert.equal(d.items.length,7);
  D.setTab('catalogue');choose(D,'base_globe');D.cursor={x:-2,z:.9};
  assert(!D.place());assert.equal(D.order.kind,'piece');const each=D.order.total;
  assert(D.acceptOrder());assert.equal(H.sparks,money-price-each);
  const after=H.sparks;
  for(let i=0;i<3;i++){D.doUndo();check();assert.equal(count(D,'base_globe'),1);assert.equal(H.sparks,after);}
  for(let i=0;i<3;i++){D.doRedo();check();assert.equal(count(D,'base_globe'),1);assert.equal(H.sparks,after);}
  assert.equal(z.live.length,8);D.close();done();
  console.log('PASS preview cancel keeps the lifted pair, yaw, receipt and song. Paid pieces survive three undo and redo steps.');
}
{
  const house=pt('shell','home_house_bakery',[0,1,0],{name:'Moved window',layout:'empty'});
  const parts=buildHouseParts(house,'walls','Cabin');parts.forEach((p,i)=>p.id='shell'+i);
  const wall=parts.find(p=>p.type==='home_build_window'&&p.props.$homeSide==='left');
  const level=course('A moving wall',[...parts,pt('clock','home_f_clover_clock',[-3.76,2.63,-1.72],{},90)]);
  const one=await sim(level),z1=one.D.zones()[0];
  assert.equal(z1.live.length,1);const uid=z1.live[0].rec[8].uid;
  one.H.commit();one.done();
  wall.pos[2]=-1.72;
  const {w,D,done}=await sim(level),z=D.zones()[0];
  assert.equal(z.live.length,0);
  assert(D.open(z));assert.equal(D.order.kind,'resize');
  const preview=()=>w.ctx.root.children.flatMap(o=>o.children).find(o=>o.isLineSegments&&o.geometry.userData?.homePreview);
  let clean=0;
  const lines=preview();assert(lines);
  lines.geometry.addEventListener('dispose',()=>clean++);
  lines.material.addEventListener('dispose',()=>clean++);
  D.cancelOrder();assert.equal(clean,2);assert(!preview());
  assert.equal(z.data().items[0][8].uid,uid);
  D.reviewResize();assert(preview());assert(D.acceptOrder());assert(!preview());
  assert.equal(z.data().storage[0][8].uid,uid);D.doUndo();assert.equal(D.unplaced()[0][8].uid,uid);
  D.doRedo();assert(!z.live.length);D.close();done();
  console.log('PASS moved modular window, preview outline and cleanup, save on cancel, stored instance fixed through undo and redo');
}
for(const yaw of [0,38.75,180]){
  const s=await sim(course('Home exit '+yaw,[pt('h','home_house_bakery',[0,1,0],{layout:'empty'},yaw)]));
  const {p,D,tick,spot,done}=s;
  spot([0,1.23,0]);const start=p.pos.clone(),z=D.zones()[0];
  assert(clear(p));assert(D.open(z));choose(D,'clover_wardrobe');D.cursor={x:0,z:0};D.yaw=15;
  assert(D.place(),D.msg);assert(!clear(p));D.close();
  assert(clear(p));assert(p.pos.distanceTo(start)<1.5);tick(30);
  assert(clear(p));assert(!p.dead&&p.grounded&&!p._holds?.size);close(p.pos.y,1.2,.03);
  done();
}
console.log('PASS three free-yaw rooms return the hero to a nearby, supported spot after covering the former position');
{
  const level=course('No step off the pier',[
    pt('plot','home_plot',[0,1,0],{w:32,d:32,furniture:'owned',layout:'none',storage:'empty'}),
    pt('block','block',[0,0,0],{},0,.5)
  ],[0,1.05,0]);
  level.parts=level.parts.filter(p=>p.id!=='g');level.parts.at(-1).scale=[.36,1,.36];
  const {H,w,p,D,tick,done}=await sim(level);
  tick(20);assert(clear(p));close(p.pos.y,1,.03);
  const z=D.zones()[0];
  assert(D.open(z));D.setTab('catalogue');choose(D,'clover_wardrobe');
  const original=w.ctx.world.canStand;
  let checks=0;w.ctx.world.canStand=(...args)=>{checks++;return original(...args);};
  const n=H.sparks;
  assert(!D.place());assert.match(D.msg,/Leave room/);assert(!D.order);
  assert.equal(H.sparks,n);assert(!z.live.length);assert(!D.undo.length);
  assert(checks<425&&checks>10,'probes '+checks);
  D.close();tick(20);assert(!p.dead&&p.grounded&&clear(p));
  done();
  console.log('PASS an isolated platform in a 32 m plot refuses a blocking order before payment in',checks,'stand tests');
}
