import assert from 'node:assert/strict';
import {course,pt,sim} from './world.mjs';
import {bakeryShowcase} from '../../../src/parts/homeBakery.js';
import {createSaveApi} from '../../../src/game/GameSave.js';
import {minifyLevel,unminifyLevel} from '../../../src/core/LevelStore.js';
const {recBox,intersects}=await import('../../../src/kits/home/layout.js');
const {compileScore}=await import('../../../src/audio/score.js');
const {getShowcases}=await import('../../../src/franchises/index.js');
const scenario=bakeryShowcase(),waltz=scenario.ext.songs.firstBatch;
const sample=getShowcases().find(s=>s.key==='meadow:homeBakery');
assert.deepEqual(sample.level,scenario);
assert.equal(compileScore(waltz).steps.length,96);
const unpacked=unminifyLevel(minifyLevel(scenario));
assert.deepEqual(unpacked.ext.songs,scenario.ext.songs);assert.equal(unpacked.parts.length,scenario.parts.length);
const find=(H,id)=>H.list('furniture').find(c=>c.f.id===id);
const action=s=>{s.inp.action.pressed=true;s.tick(1);assert(!s.inp.action.pressed);s.tick(3);};
const trio=([
  ['luxury_piano',-2.3,{song:'Gone',speaker:'local'}],['village_pie',0,{recipe:'unknown'}],['everyday_cat_pet',2.3,{}]
]).map(([id,x,props],i)=>pt('trio'+i,'home_f_'+id,[x,1,-1.4],props));
{
  const s=await sim(course('Three standalone pieces',trio)),{H,D,spot,tick,done}=s;
  const prompts=[],notes=[];
  H.toast=t=>prompts.push(t);
  s.w.ctx.events.on('homeKey',e=>notes.push(e));
  assert.equal(D.zones().length,0);assert.equal(H.list('furniture').length,3);
  spot([-2.3,1,-.25],Math.PI);assert.equal(H.near.f.id,'luxury_piano');action(s);
  assert.match(prompts.at(-1),/Song unavailable/);tick(40);assert(notes.length);
  find(H,'luxury_piano').note(7);assert.equal(notes.at(-1).pitch,7);
  spot([0,1,-.25],Math.PI);assert.equal(H.near.f.id,'village_pie');action(s);
  assert.match(prompts.at(-1),/Recipe unavailable/);assert.equal(H.bag.count('good_cake'),1);action(s);assert.equal(H.bag.count('good_cake'),1);
  spot([2.3,1,-.25],Math.PI);assert.equal(H.near.f.id,'everyday_cat_pet');action(s);
  assert.match(prompts.at(-1),/Pillow fluffed/);
  done();
  console.log('PASS three standalone objects, action prompts, music-box and manual key, house special and petless fallback');
}
// A speaker spy tests kit calls, placement gain and voice ownership. The
// separate browser check uses the actual audio director and Web Audio.
function speakers(ctx){
  const speakers=[],notes=[];
  const fallback=ctx.music;
  ctx.music={
    ...fallback,
    note:(pitch,o)=>{notes.push({pitch,...o});return ()=>{};},
    speaker:(key,opts)=>{
      const voice={key,opts,stops:0,positions:[]};speakers.push(voice);
      const stop=()=>voice.stops++;stop.place=(gain,pan,fade)=>voice.positions.push({gain,pan,fade});
      return stop;
    },
    set(){throw new Error('A local source must keep the level music');},
  };
  return {speakers,notes};
}
const start=pt('house','home_house_bakery',[0,1,0],{layout:'empty',furniture:'owned',$homeId:'supper'});
const pieces=structuredClone(trio);
for(const p of pieces)p.pos[1]=1.2;
pieces[0].props.song='firstBatch';
pieces[1].props.recipe='honey';
const demo=course('Three inside',[start,...pieces,pt('pets','bt_starter',[8,1,0])],[0,1,6],
  {calendar:{source:'story',date:'2026-05-31',start:9}});
demo.ext={songs:scenario.ext.songs};
const gameId='qa-bakery-49';
let placement;
{
  const save=createSaveApi({gameId,slot:0,data:{}}),s=await sim(demo,{save});
  const {w,H,D,p,tick,spot,done}=s,z=D.zones()[0],cal=w.ctx.clock.calendar;
  const {speakers:voices,notes}=speakers(w.ctx);
  assert(H.persistent&&z.live.length===3);
  assert.equal(cal.season,'spring');
  spot([-2.3,1.2,-.2],Math.PI);action(s);tick(18);
  const c=find(H,'luxury_piano');
  assert(c.music&&c.gain>.65);assert.equal(voices.length,1);assert.equal(voices[0].key,'song:firstBatch');
  c.phrase=[0,4,7,null,9];c.savePhrase();c.loop=true;c.beat=0;c.nextKey=0;tick(65);assert(notes.length>=3);
  const inside=c.gain;
  spot([0,1.2,2.87],Math.PI);const door=c.gain;
  spot([0,1,4.18],Math.PI);const lane=c.gain;
  assert(inside>door&&door>lane&&lane>=0);assert.equal(voices.length,1);assert.equal(voices[0].stops,0);
  spot([0,1.2,-.27],Math.PI);action(s);assert.equal(H.bag.count('good_honey'),1);
  const B=w.ctx.kits.battle,pet=B.givePet('Tumblet',4);
  pet.hp=0;spot([2.3,1.2,-.27],Math.PI);action(s);assert(pet.hp>0);
  assert(D.open(z));assert(D.pickUp(c.record));D.store();
  assert.equal(voices[0].stops,1);assert.equal(z.data().storage.length,1);assert.equal(H.bag.count('f:luxury_piano'),0);
  const index=D.stripList().findIndex(row=>row.f.id==='luxury_piano');
  assert(index>=0);D.pick(index);D.cursor.x=-2.18;D.cursor.z=.61;D.yaw=30;assert(D.place());D.close();
  tick(8);assert.equal(voices.length,2);
  assert.deepEqual(find(H,'luxury_piano').phrase,[0,4,7,null,9]);
  const before=H.day;
  cal.advance(24);tick();assert.equal(H.day,before+1);assert.equal(cal.season,'summer');
  placement=structuredClone(z.data().items);H.commit();save.commit();done();
  assert(voices.every(q=>q.stops===1));
  console.log('PASS local mix inside, doorway and lane',...[inside,door,lane].map(x=>+x.toFixed(3)),
    '• one voice through crossing, table inventory, pet healed, spring to summer and saved slot');
}
{
  const save=createSaveApi({gameId,slot:0}),s=await sim(demo,{save});
  const {w,H,D,spot,tick,done}=s,z=D.zones()[0];
  assert.equal(w.ctx.clock.calendar.season,'summer');
  assert.deepEqual(z.data().items,placement);assert.equal(H.bag.count('good_honey'),1);
  const c=find(H,'luxury_piano');assert(c.music);assert.equal(c.score.id,'song:firstBatch');
  assert.deepEqual(c.phrase,[0,4,7,null,9]);assert.equal(c.record[4],30);
  assert.equal(w.ctx.kits.battle.store.party[0].hp>0,true);
  spot([0,1.2,-.27],Math.PI);action(s);assert.equal(H.bag.count('good_honey'),2);
  assert(D.open(z));assert(D.pickUp(c.record));H.commit();save.commit();
  const mid=structuredClone(save.data);
  tick();done();
  const next=await sim(demo,{save:createSaveApi({gameId,slot:1,data:mid})});
  assert.equal(next.D.zones()[0].live.length,3);
  assert.deepEqual(find(next.H,'luxury_piano').phrase,[0,4,7,null,9]);next.done();
  console.log('PASS active save reload, moved instrument and recorded phrase, inventory, pet, next daily, save during lift');
}
{
  const s=await sim(scenario),{H,D,w,p,done,run,tick,stop,spot}=s;
  const z=D.zones()[0],boxes=z.live.map(l=>recBox(l.rec));
  assert.equal(boxes.length,23);assert.equal(D.comfort(z).score,6);
  for(let i=0;i<boxes.length;i++)for(const a of boxes.slice(i+1)){
    const b=boxes[i];
    if(a.f.layer==='rug'||b.f.layer==='rug'||b.y0>=a.y1-.018||b.y1<=a.y0+.018)continue;
    assert(!intersects(b,a),a.f.id+' crosses '+b.f.id);
  }
  run(Math.PI,52);stop();tick(32);
  assert.equal(D.zoneAt(p.pos),z);assert.equal(D.coverAt(p.pos),1);assert(D.light?.intensity>.8);
  spot([1.32,1.2,1.55],Math.PI);assert.equal(H.near?.f?.id,'nook_chair');
  const chair=H.near;w.game.hearts=1;action(s);tick(25);assert.equal(w.game.hearts,3);
  assert.equal(p.state,'held');assert(p.isHeldBy('homeSeat'));assert(!D.open(z));assert.equal(H.near.label(),'Stand up');
  action(s);assert(!D.seat&&!p._holds.size&&w.ctx.world.canStand(p.pos,p.radius,p.height));
  assert(H.near===chair,'The exit should keep the original seat in reach');w.game.hearts=1;action(s);assert.equal(w.game.hearts,1);
  assert(D.seat);p.teleport([0,1.2,0],0,true);assert(!D.seat&&!p._holds.size);assert.equal(p.pos.x,0);
  spot([1.32,1.2,1.55],Math.PI);action(s);assert(D.seat);
  run(0,25);stop();assert(!D.seat&&!p._holds.size);
  assert(D.open(z));p.teleport([0,1.2,.4],0);assert(!D.active&&!p._holds.size);
  run(0,55);stop();tick(45);
  assert(!D.zoneAt(p.pos)&&D.coverAt(p.pos)===0);assert(D.light.intensity<.005);
  done();assert(!D.light);
  console.log('PASS editable bakery, no furniture pair intersections, player entry, comfort bonus only once, seat, walk and teleport release, light fade and exit');
}
