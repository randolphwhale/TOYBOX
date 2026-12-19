import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,props={})=>({id:type+pos.join('_'),type,pos,scale:[1,1,1],props,yaw:0,rot:0});
for(const kind of ['tube','adjacent','moving']){
 const parts=[part('start',[0,1.1,0])];
 if(kind==='tube')parts.push(part('water_tube',[0,0,0],{preset:'straight',span:16,rise:0,radius:2}));
 else parts.push(part('water_blob',[0,0,0],kind==='moving'?{$motion:{kind:'bob',amp:.5,period:3}}:{}));
 if(kind==='adjacent')parts.push(part('water_blob',[0,4.4,0]));
 const w=await makeWorld({name:kind,version:1,settings:{killY:-50},parts});
 const p=w.player,i=stubInput();setInput(w,i);let n=0;
 const events=[];
 w.ctx.particles.burst=(k,pos,o)=>{if(k==='splash')events.push([n,pos.y])};
 for(;n<120;n++){if(n===60)i.jump.held=true;if(n===82)i.jump.pressed=true;if(n===85)i.jump.held=false;w.update(1/60);i.clearEdges()}
 console.log(kind,events,p.state,p.pos.toArray());
 assert.equal(events.length,kind==='adjacent'?2:1);if(kind==='adjacent')assert.equal(p.state,'swim');
 w.dispose()
}
