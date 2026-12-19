import assert from 'node:assert/strict';
import {engine} from './lib.mjs';
await engine();
const {ArcadeMachine}=await import('../../src/ui/arcade/engine.js');
const {GAMES,beatTapper}=await import('../../src/ui/arcade/games.js');
const {wallet}=await import('../../src/ui/arcade/prizes.js');
const {Course}=await import('../../src/kits/challenge/course.js');
let reports=0;
const save={active:true,data:{},commit(){}};
const opts={save,target:100,board:'Loft',practicePercent:60,onTarget(){reports++},onOver(){reports++}};
for (const game of GAMES) {
  const m=new ArcadeMachine([game],opts);
  m.update(.3,{up:true});assert.ok(m.practice);
  m.start();
  for(let i=0;i<25;i++)m.update(1/60,{x:0,y:0});
  assert.equal(m._errd,undefined);
  m.api.score(6000);m._over();
  assert.ok(m.hiscore()>=6000);assert.equal(m.targetHit,false);
  m.update(.3,{up:true});assert.equal(m.practice,false);
  assert.equal(m.hiscore(),0);
}
assert.equal(reports,0);assert.equal(wallet(save).earned,0);
const m=new ArcadeMachine([beatTapper],opts);
m.start();
const chart=m.s.notes.map(n=>n.t);
assert.ok(chart.every(t=>Math.abs(t/m.s.beat-Math.round(t/m.s.beat))<1e-6));
m.update(.05,{left:true});assert.equal(m.s.hp,60,'count-in harmless');
m.s.time=chart[0]-.01;
m.update(.01,{left:true});assert.equal(m.score,100);assert.equal(m.s.judge,'PERFECT');
m.api.score(5400);m._over();assert.equal(reports,2);assert.equal(wallet(save).earned,3);
const m2=new ArcadeMachine([beatTapper],{...opts,board:'Other'});
assert.equal(m2.hiscore(),0);
m2.start();m2.api.score(5400);m2._over();
assert.equal(wallet(save).earned,3,'no double payouts');
m2.practice=true;m2.start();assert.deepEqual(chart,m2.s.notes.map(n=>n.t));
const K={ctx:{level:{id:'TEST'},save},score:0,fire(){},sfx(){}};
const c=new Course(K,'laps');
const mid={part:{id:'split'}},goal={part:{id:'finish'},pp:{winLevel:false}};
c.addSplit(mid);c.setStart({pp:{gold:20}});
function run(t1,t2){
 c.begin(); c.update(t1);c.split(mid);c.time-=1;c.update(t2);assert.ok(c.finish(goal));
}
run(4,8);run(5,7);
assert.deepEqual(c.result.improvement,{section:1,gap:1});
assert.equal(c.record.legs['["split","finish"]'],7);
console.log('PASS all eight practice modes, Beat Tapper timing, named scores, ticket isolation and section pacing');
