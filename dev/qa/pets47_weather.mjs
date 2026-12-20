// Pure weather ownership checks. Real walk-throughs live in pets47_habitat.mjs.
import assert from 'node:assert/strict';
import {createWeather} from '../../src/systems/weather.js';
const events=[],renders=[];
const ctx={settings:{weather:{kind:'rain',intensity:.7,windDir:90,windSpeed:3,cold:false}},events:{emit:(what,kind)=>events.push([what,kind])}};
const w=createWeather(ctx,{env:{setWeather:info=>renders.push(info)}});
const state=()=>[w.kind,w.intensity,w.windDir,w.windSpeed,w.cold];
const baseline=state();
const same=(a,b)=>assert.deepEqual(a,b);
const pass=label=>console.log('PASS',label);
same(baseline,['rain',.7,90,3,false]);
const a=w.push('fog',{intensity:.3}),b=w.push('snow',{intensity:1});
const n=renders.length,notices=events.length;
w.pop(a);
console.log('After leaving fog while still in snow',state());
same(state(),['snow',1,90,3,false]);
same([renders.length,events.length],[n,notices]);
w.pop(a);w.pop('missing');
same(state(),['snow',1,90,3,false]);
w.pop(b);
same(state(),baseline);
pass('leaving an older zone preserves the active one without restarting weather effects');

const one=w.push('snow',{intensity:.5,windDir:0,windSpeed:11,cold:true});
const two=w.push('snow',{intensity:.96,windDir:180,windSpeed:4,cold:true});
w.pop(one);
same(state(),['snow',.96,180,4,true]);
w.pop(two);
same(state(),baseline);
assert(Math.abs(w.windVec.x-3*(.4+.6*.7))<1e-9&&Math.abs(w.windVec.z)<1e-9);
pass('overlapping blizzards restore the ambient direction, velocity and cold setting');

const cold=w.push('snow',{windDir:0,windSpeed:11,cold:true});
const sheltered=w.push('clear',{intensity:0});
same(state(),['clear',0,0,11,true]);
w.pop(cold);
same(state(),['clear',0,90,3,false]);
w.pop(sheltered);
same(state(),baseline);
pass('removing a lower layer removes its inherited wind and temperature');

const circle=w.push('fog',{intensity:.3});
const spell=w.push('snow',{intensity:.95});
const last=events.length,before=renders.length;
w.set('storm',{intensity:.9});
same(state(),['snow',.95,90,3,false]);
same([renders.length,events.length],[before,last]);
w.pop(spell);same(state(),['fog',.3,90,3,false]);
w.pop(circle);same(state(),['storm',.9,90,3,false]);
assert(w.storm&&w.wet&&!w.snowing);
pass('a new ambient forecast waits under a zone and a temporary spell');

const permutations=list=>list.length?list.flatMap((v,i)=>permutations(list.filter((_,j)=>i!==j)).map(rest=>[v,...rest])):[[]];
for(const order of permutations([0,1,2,3])){
  const kinds=['fog','snow','wind','clear'];
  const tokens=kinds.map(kind=>w.push(kind));
  const alive=new Set([0,1,2,3]);
  for(const i of order){
    w.pop(tokens[i]);alive.delete(i);
    same(w.kind,alive.size?kinds[Math.max(...alive)]:'storm');
  }
}
pass('all 24 exit orders of four active temporary sources');
const first={},second={};
w.setMachine(first,'wind',{intensity:.4});
const tunnel=w.push('fog');
w.setMachine(second,'snow');
w.set('rain',{intensity:.25});
same(w.kind,'fog');
w.pop(tunnel);same(w.kind,'snow');
w.setMachine(second,'level');
same([w.kind,w.intensity],['wind',.4]);
w.setMachine(second,'level');same(w.kind,'wind');
w.setMachine(first,'level');
same([w.kind,w.intensity],['rain',.25]);
pass('switch machines, local tunnel and calendar each release their own weather');
w.set('constructor');
same(w.kind,'clear');assert(Number.isFinite(w.visibility));
w.dispose();
same(renders.at(-1),null);
pass('invalid imported weather falls back to clear and cleanup releases the sky');
