import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
for(const fps of [60,30,120])for(const mode of ['tap','rise','side','pill','down','left','up','planet']){
 const planet=mode==='planet',field=['left','up'].includes(mode);
 const parts=[part('start',[0,3,0]),part('water_blob',[0,0,0],mode==='pill'?[1.5,1,.75]:[1,1,1],{shape:mode==='pill'?'pill':'sphere'})];
 if(field)parts.push(part('gravity_field',[0,-2,0],[3,3,3],{direction:mode}));
 if(planet)parts.push(part('gravity_planet',[-11,-6,0]));
 const w=await makeWorld({name:mode,version:1,parts,settings:{killY:-45}}),i=stubInput(),p=w.player;setInput(w,i);
 const events=[],fx=[];
 w.ctx.particles.burst=(kind,pos,opt)=>{if(kind==='splash')fx.push([n,pos.toArray().map(x=>+x.toFixed(2)),opt.speed])};
 let n=0;
 const tick=()=>{const state=p.state;w.update(1/fps);i.clearEdges();if(state!==p.state)events.push([n,p.state]);n++};
 tick();
 const axis=new THREE.Vector3(0,1,0);if(p.gravityFrame)axis.applyQuaternion(p.gravityFrame.q);
 const center=new THREE.Vector3(0,2,0);
 p.pos.copy(center).addScaledVector(axis,-.9);p.vel.set(0,0,0);
 for(;n<fps*.3;)tick();
 events.length=fx.length=0;
 if(mode==='side'||mode==='pill')i.move.x=1;
 else if(mode==='down')i.crouch.held=true;
 else i.jump.held=true;
 for(let j=0;j<fps*(mode==='pill'?1.46:.85);j++){
  if(mode==='tap'&&j===Math.round(.36*fps))i.jump.pressed=true;
  tick();
 }
 console.log(fps,mode,JSON.stringify(events),JSON.stringify(fx),p.pos.toArray().map(x=>+x.toFixed(2)));
 assert.equal(fx.length,1);
 assert.equal(events.filter(x=>x[1]==='jump3').length,1);
 assert(!events.some(x=>x[1]==='swim'));
 if(mode!=='pill')assert(Math.abs(new THREE.Vector3(...fx[0][1]).distanceTo(center)-2)<.03);
 w.dispose();
}
