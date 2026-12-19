import {KartRace} from '../../src/kits/kart/race/race.js';
import {Vector3} from 'three';
import assert from 'node:assert/strict';
function run(speed,yaw,otherSpeed,otherYaw,mode='balloon',state='racing'){
 const racer=(z,speed,yaw)=>({handle:{pos:new Vector3(0,0,z),speed,yaw,place(){}},fx:{},_bumpCd:10});
 const racers=[racer(0,speed,yaw),racer(1.6,otherSpeed,otherYaw)];
 const hits=[];
 const race={racers,mode,state,raceT:4,hitRacer(target,how,source){assert.equal(how,'wobble');assert.notEqual(target,source);hits.push(racers.indexOf(target))}};
 for(let i=0;i<8;i++)KartRace.prototype._contacts.call(race,.016);
 return hits;
}
const side=Math.PI/2;
assert.deepEqual(run(12,0,8,side),[1]);
assert.deepEqual(run(8,side,12,Math.PI),[0]);
assert.deepEqual(run(12,0,12,Math.PI),[]);
assert.deepEqual(run(12,0,11,0),[]);
assert.deepEqual(run(3,0,0,side),[]);
assert.deepEqual(run(12,0,0,side,'coins'),[]);
assert.deepEqual(run(12,0,0,side,'balloon','countdown'),[]);
console.log('PASS both directions, sustained contact, head-on, speed, mode and countdown');
