import {makeWorld,stubInput,setInput,engine} from './lib.mjs';
const {registry}=await engine(); await registry.ensureAll();
const part=(type,pos,scale=[1,1,1])=>({id:type,type,pos,props:{},scale,yaw:0});
for(const hz of [30,60,144]) for(const test of ['ledge','posts','leaves','trunk','rain']){
 const ledge=test==='ledge',rain=test==='rain',willow=test==='leaves'||test==='trunk';
 const x=test==='posts'?1.15:test==='leaves'?1.6:0;
 const prop=willow?part('gloom_willow',[0,0,0]):rain?part('rain_cloud',[0,1,0]):part('vw_ledge',[0,ledge?1.4:3,0]);
 if(rain)prop.props.drift=0;
 const w=await makeWorld({version:1,name:test,settings:{},parts:[
  part('start',[x,rain?4:0,ledge||rain?0:-4]),part('ground_slab',[0,-1,0],[5,1,5]),prop]});
 try {
  const p=w.player,input=stubInput();setInput(w,input);let bounce=0;
  for(let n=0;n<hz*1.8;n++){
   if(ledge){input.jump.held=n<hz*.7;if(n===Math.floor(hz*.12))input.jump.pressed=true;}
   else if(!rain)input.move.z=1;
   w.update(1/hz);bounce=Math.max(bounce,p.vel.y);
  }
  const ok=ledge?p.grounded&&Math.abs(p.pos.y-1.8)<.05:rain?bounce>5:test==='trunk'?p.pos.z<-.3:p.pos.z>2;
  console.log(test,hz,p.pos.toArray().map(v=>v.toFixed(2)),bounce.toFixed(2),ok?'PASS':'FAIL');
  if(!ok)process.exitCode=1;
 }finally{w.dispose()}
}
