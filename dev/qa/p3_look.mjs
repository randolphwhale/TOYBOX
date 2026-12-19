import assert from 'node:assert/strict';
import { makeWorld } from './lib.mjs';
import { getBindings } from '../../src/input/Bindings.js';
import { glyphText, setFamily } from '../../src/input/glyphs.js';
import { plainSignText } from '../../src/gfx/signText.js';
const msg='Turn the view with {lookLeft} {lookRight}. Press {recentre} to snap it behind you.';
let failed=0;
for(const [scheme,key] of [['km','KeyC'],['th','ShiftRight']]){
  const b=getBindings(); b.setScheme(scheme); setFamily(scheme);
  const sign=plainSignText(msg);
  console.log(scheme,sign);
  if(sign!==glyphText(msg,{html:false})||sign.includes('[Mouse] [Mouse]')||sign.includes('[?]')||sign.split('[').length!==(scheme==='km'?3:4)) failed++;
  for(const hz of [30,60,144]){
    const w=await makeWorld({version:1,name:'Turn',settings:{},parts:['ground_slab','start'].map((type,i)=>({id:'p'+i,type,pos:[0,i*1.1,0],scale:[1,1,1],yaw:0,rot:0,props:{}}))});
    for(let i=0;i<hz;i++) w.update(1/hz);
    w.camera.yaw = w.player.yaw + 1.5;
    w.input.simulateKey(key,true);w.input.simulateKey(key,false);
    for(let i=0;i<Math.ceil(hz*.35);i++) w.update(1/hz);
    const d=Math.acos(Math.cos(w.camera.yaw-w.player.yaw));
    console.log(hz,'rad',d);
    if(!(d<.05))failed++;
    w.dispose();
  }
}
assert.equal(failed,0);
