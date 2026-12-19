import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {glassTour} from '../../src/parts/glassPipes.js';
const {registry,THREE}=await engine();await registry.ensureAll();
for(const mode of ['slide','rotate','disconnect']){
 const level=glassTour();level.parts=level.parts.filter(x=>x.type!=='coin');level.parts.find(p=>p.type==='glass_snap').props.active=0;
 const w=await makeWorld(level);try{
 setInput(w,stubInput());const p=w.player,net=w.pipes,axis=new THREE.Vector3(0,1,0);
 const refs=net.nodes.map(n=>[n.e,n.e.pos.clone(),n.e.yaw]);
 let held=false,end;
 for(let j=0;j<620;j++){
  if(!j)p.pos.set(0,.02,-10);
  const a=mode==='rotate'?j*.002:0;
  for(const [e,v,yaw] of refs){
   const x=mode==='slide'?j*.013:mode==='disconnect'&&e.part.type==='glass_shaft'&&j>4?4:0;
   e.setPose(v.clone().applyAxisAngle(axis,a).add(new THREE.Vector3(x,0,0)),yaw+a);
  }
  w.update(1/60);
  if(net.ride)held=true;
  else if(held){end=p.pos.clone().applyAxisAngle(axis,-a);if(mode==='slide')end.x-=j*.013;break}
 }
 console.log(mode,end?.toArray(),w.game.coins);
 assert.ok(end&&!p.isHeldBy('glass'));if(mode!=='disconnect')assert.ok(end.x>14&&end.y>8&&w.game.coins===3);else assert.ok(end.y<8);
 }finally{w.dispose()}
}
