import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
let failures=0;
for(const mode of ['down','up','north','south','wrap','rim'])for(const dir of ['cw','reverse']){
 const moon=mode==='north'||mode==='south',under=mode==='up'||mode==='south',rim=mode==='rim';
 const h=moon?under?-10:10:0;
 const parts=[part('start',rim?[6.01,-.8,0]:[1.7,h+(under?-2:.42),0]),part('ch_turntable',[0,h,0],{radius:6,dir,period:6,wrapGravity:mode==='wrap'||rim,wrapEnemies:true}),part('enemy_walker',[-3,h+.4,0],{$ai:{mode:'circle',speed:1,radius:1,aggro:'never'}},[2,2,2])];
 if(moon)parts.push(part('gravity_planet',[0,-8,0],{enemies:true}));
 else if(!rim&&mode!=='wrap')parts.push(part('gravity_field',[0,-10,0],{direction:mode,enemies:true},[4,4,4]));
 const w=await makeWorld({name:'Spin',version:1,settings:{killY:-50},parts});
 try{
 const p=w.player,d=w.entities.find(e=>e.part.type==='ch_turntable');
 setInput(w,stubInput());p.invincible=true;
 // Record separation before contact. A hit intentionally knocks Lad off
 // his original point, so verify later recovery separately.
 const enemy=w.entities.find(e=>e.part.type==='enemy_walker'),touch=enemy.onPlayerContact;
 let hits=0;
 enemy.onPlayerContact=function(...args){hits++;return touch.apply(this,args)};
 let off=0,air=0,init,travel=0;
 for(let j=0;j<360;j++){
  w.update(1/60);if(j<20)continue;
  const local=p.pos.clone().sub(d.pos).applyAxisAngle(new THREE.Vector3(0,1,0),-d.yaw);
  if(!init)init=local;
  if(!hits)off=Math.max(off,local.distanceTo(init));travel=Math.max(travel,Math.abs(p.pos.z));if(!hits&&!p.grounded)air++;
 }
 const ok=off<.23&&air===0&&travel>1&&(!hits||p.grounded&&p.pos.distanceTo(d.pos)<6.5);
 console.log(ok?'ok':'BAD',mode,dir,hits,off.toFixed(2),air,travel.toFixed(2),p.pos.toArray().map(n=>+n.toFixed(2)));if(!ok)failures++;
 }finally{w.dispose()}
}
if(failures)process.exitCode=1;
