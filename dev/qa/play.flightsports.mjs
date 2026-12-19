// node dev/qa/play.flightsports.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry, quiet, THREE } from '../A/movement.lib.mjs';
await registry.ensureAll?.();
const { interceptPoint } = await import('../../src/systems/flightLead.js');
const { RaceState } = await import('../../src/systems/racing.js');
const { Court } = await import('../../src/systems/volley.js');
const { GoalSensor } = await import('../../src/systems/sports.js');
const V = THREE.Vector3;
const nose = new V(0,0,1);
for (const vel of [new V(12,0,0), new V(0,0,-30), new V(0,0,10)]) {
  const target = { pos:new V(0,-1,36), body:{height:2, vel} };
  const hit = interceptPoint(new V(),nose,target,30,new V());
  assert(hit && hit.distanceTo(new V(0,0,36).addScaledVector(vel,hit.length()/30)) < 1e-6);
}
assert.equal(interceptPoint(new V(),nose,{pos:new V(0,0,-20)},30,new V()),null);
assert.equal(interceptPoint(new V(),nose,{pos:new V(0,0,20), vel:new V(0,0,40)},30,new V()),null);
const race = Object.assign(Object.create(RaceState.prototype),{path:{},gates:[{pos:new V(),n:nose,half:1}],t:4});
const rec = {isPlayer:true, lapStart:0, next:0, prev:new V(0,0,-1),hasPrev:true};
assert.equal(race.checkGates(rec,new V(1.5,0,1)),'gate');
rec.next = 0; rec.prev.set(2,0,-1);
assert.equal(race.checkGates(rec,new V(0.5,0,1)),null);
rec.prev.set(0,0,-1); race.t = 12; rec.lapStart = 9;
assert.equal(race.checkGates(rec,new V(0,0,1)),'gate');
assert.equal(rec.delta,-1);
const hoop = new GoalSensor({pos:new V(),yaw:0},{ring:{r:1,y:3},descending:true});
const ball = {isProp:true,pos:new V(0,4,0),body:{vel:new V(0,-30,0)}};
const ctx = {world:{entitiesInRadius:()=>[ball]}};
assert.equal(hoop.step(ctx).length,0); ball.pos.y = 1;
assert.equal(hoop.step(ctx).length,1); ball.pos.y = 3;
assert.equal(hoop.step(ctx).length,0); ball.pos.set(3,3,0); hoop.step(ctx); ball.pos.set(0,2.5,0);
assert.equal(hoop.step(ctx).length,0);
const court = Object.assign(Object.create(Court.prototype),{ctx:{player:{pos:new V(0,0,-3)}},state:'rally',ball,D:{reach:2,hitH:1},c:new V(),A:nose,L:new V(1,0,0)});
ball.pos.set(0,1,-2.1);
assert.match(court.swingHint(),/Sweet spot/);
court.lastHitter = 'player'; assert.equal(court.swingHint(),'');
for (const id of ['vh_puddlejumper','vh_nova_lancer','vh_sprocket']) {
  const s = mkWorld([...flat(400),P(id,[0,0,2.2])],[0,0.05,0],0,{silent:true});
  const e = s.w.entities.find(x=>x.part?.type === id);
  s.run(10); s.p.teleport([e.pos.x,e.pos.y+.05,e.pos.z-1.3],0); s.run(3);
  s.run(2,f=>f===0?s.inp.press('action'):s.inp.release('action')); s.run(3);
  assert(s.p.mounted===e);
  if (id==='vh_sprocket') {
    s.run(5,()=>{s.inp.move.x=s.inp.move.z=Math.SQRT1_2;});
    assert(Math.abs(e.throttle-1)<1e-6);
    e.fuel=0; s.inp.move.z=1; e.update(1/60); assert.equal(s.inp.move.z,1);
  } else {
    let peak=0;
    s.run(195,()=>{s.inp.move.z=1;peak=Math.max(peak,e.pos.y);});
    console.log(id, 'W-only takeoff peak', peak.toFixed(2));
    assert(peak>1.2);
  }
  quiet(()=>s.w.dispose());
}
console.log('PASS flight lead, race gate & split, hoop, court hints, takeoff, diagonal steering, fuel input');
