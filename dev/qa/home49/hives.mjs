import assert from 'node:assert/strict';
import {course,pt,sim,registry} from './world.mjs';
import {createSaveApi} from '../../../src/game/GameSave.js';
const hive=(x,z,r)=>pt('bees'+x,'home_f_clover_beehive',[x,1,z],r==null?{}:{pollinationRadius:r});
const makeBed=(name,x=0,z=0,cols=3)=>pt(name,'home_garden_bed',[x,1,z],{name,cols,rows:1});
const turnip='crop_turnip';
const fill=(b,k,age=2)=>{b.tiles()[k]=[turnip,age,1,0,0];b.refresh();};
const focus=(s,b,k)=>{
  const v=b.tilePos(k);s.spot([v.x,1.2,v.z+.6],Math.PI);
  assert(b.interact.when());return b.interact.label();
};
assert.equal(registry.getDef('home_f_clover_beehive').props.pollinationRadius.default,4);
for(const mode of ['plain','story']){
  const gameId='qa-b49-hives-'+mode;
  const settings=mode==='story'?{calendar:{source:'story',date:'2028-02-27',start:8}}:{};
  const level=course('Apiary '+mode,[hive(-1.7,-1.53),hive(2,-1.3),makeBed('Heads'),makeBed('Tails',0,-3,1)],[0,1,4],settings);
  const s=await sim(level,{save:createSaveApi({gameId})}),{H,w,inp,tick}=s;
  const [a,b]=H.list('garden'),box=H.first('furniture');
  const got=[],events=[];H.hud.catchCard=card=>got.push(card);
  const listener=w.ctx.events.on('homeHarvest',e=>{events.push(e);assert.equal(a.harvest(0),false);});
  fill(a,0,1);assert.match(focus(s,a,0),/1 day.*hive \+1/);
  fill(a,0);fill(a,1);fill(b,0);
  assert.match(focus(s,a,0),/Harvest Turnip.*hive \+1/);assert.equal(H.near,a);
  inp.action.pressed=true;tick(2);
  assert.equal(H.bag.count(turnip),2);assert.equal(H.home.stats.harvested,2);
  assert.match(got[0].fact,/Hive bonus \+1/);assert.equal(events[0].n,2);
  assert.doesNotMatch(focus(s,a,1),/hive/);
  assert.match(focus(s,b,0),/hive \+1/);
  b.harvest(0);assert.equal(H.bag.count(turnip),4);
  assert.match(box.interact.label(),/within 4 m/);
  box.interact.act();box.interact.act();assert.equal(H.bag.count('good_honey'),1);
  listener?.();H.commit();s.done();
  const again=await sim(level,{save:createSaveApi({gameId})});
  const bed=again.H.first('garden'),bag=again.H.bag,cal=again.w.ctx.clock?.calendar;
  assert.doesNotMatch(focus(again,bed,1),/hive/);
  assert(bed.harvest(1));assert.equal(bag.count(turnip),5);
  fill(bed,2,1);
  const day=again.H.day;
  if(mode==='story'){
    cal.advance(24*17);again.tick(20);
    assert(again.H.day>day);assert.equal(bag.count(turnip),5);assert.equal(bag.count('good_honey'),1);
  }else again.H.newDay('test');
  assert.match(focus(again,bed,2),/Harvest Turnip.*hive \+1/);
  assert(bed.harvest(2));assert.equal(bag.count(turnip),7);
  fill(bed,2);assert.doesNotMatch(focus(again,bed,2),/hive/);
  if(mode==='story'){
    const date=cal.date;cal.setDate('2028-02-27');again.tick();cal.setDate(date);again.tick();
    assert.doesNotMatch(focus(again,bed,2),/hive/);
  }
  assert(bed.harvest(2));assert.equal(bag.count(turnip),8);
  again.done();
  console.log('PASS',mode,'visible +1 before pick, two hives, two beds, re-entry, reload, no passive gifts, daily reset and repeated day');
}
{
  const s=await sim(course('Window box',[
    pt('h','home_room',[4,1,0],{w:5,d:6,adopt:false}),hive(2.25,0,8),hive(-1,.1,0),hive(0,-2,1),makeBed('Window',0,0,1)
  ]));
  const b=s.H.first('garden'),box=s.H.list('furniture')[2];
  fill(b,0);assert.doesNotMatch(focus(s,b,0),/hive/);
  box.ent.setPose([0,1,-.92],0);assert.match(focus(s,b,0),/hive/);
  box.ent.setActive(false);assert.doesNotMatch(focus(s,b,0),/hive/);
  b.harvest(0);assert.equal(s.H.bag.count(turnip),1);s.done();
  console.log('PASS room barrier, disabled range, moved hive and hidden hive');
}
