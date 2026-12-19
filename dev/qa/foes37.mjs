import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,part=(type,pos,props={},size=1)=>({id:type,type,pos,props,scale:[size,size,size],yaw:0,rot:0});
const ordinary=registry.allDefs().filter(d=>!d.hidden&&d.category==='enemies'&&!d.boss&&!['enemy_boss','boss_core','enemy_golem'].includes(d.id));
const moon=process.argv[2]==='moon',filter=process.argv.slice(3);
let errors=0;const err=console.error;console.error=(...x)=>{errors++;err(...x)};
console.log('type,size,mode,actor,field,states,travel,minGap,maxGap,maxStep,radius,height,active,projectiles,contacts');
for(const d of ordinary){
 if(filter.length&&!filter.includes(d.id))continue;
 const size=moon||d.scaleMode!=='uniform'?1:Math.min(2,d.scaleLimits?.[1]??2);
 const ai=!moon&&size>1?{$ai:{mode:'pace',range:4,speed:3,aggro:'never'}}:{};
 const parts=[part('start',[15.2,0,5]),moon?part('gravity_planet',[0,-16,0],{enemies:true},2):part('cylinder',[0,-16,0],{wrapEnemies:true,wrapGravity:true},16),part(d.id,[16,0,0],ai,size)];
 const w=await makeWorld({name:'Inspection',settings:{killY:-64},version:1,parts});
 try{
 const e=w.byId.get(d.id);if(!e){console.log(d.id+',missing');continue}
 const p=w.player;setInput(w,stubInput());
 let min=Infinity,max=-Infinity,step=0,travel=0,field=0,live=0,contacts=0;
 const prev=e.pos.clone(),states=new Set(),shots=new Set(),touch=e.onPlayerContact;
 if(touch)e.onPlayerContact=function(...args){contacts++;return touch.apply(this,args)};
 for(let j=0;j<Number(process.env.TICKS||120);j++){
  w.update(1/60);
  if(e.alive===false||e.dead||p.dead)break;
  live++;
  if(e.gravityFrame)field++;
  states.add(e.state||'-');
  const gap=(moon?e.pos.length():Math.hypot(e.pos.x,e.pos.z))-16;
  min=Math.min(min,gap);max=Math.max(max,gap);
  if(j>0){step=Math.max(step,e.pos.distanceTo(prev));travel+=e.pos.distanceTo(prev)}
  prev.copy(e.pos);
  for(const a of w.entities)if(a.isProjectile)shots.add(a);
  if(!Number.isFinite(gap+travel+p.pos.length()))throw Error(d.id+' invalid position');
 }
 console.log([d.id,size,e.behavior?.mode||'native',+!!e.isEnemy,field,[...states].join('|'),travel,min,max,step,e.body?.radius,e.body?.height,live,shots.size,contacts].map(x=>typeof x==='number'?+x.toFixed(3):x).join(','));
 }catch(ex){console.error(d.id,ex)}finally{w.dispose()}
}
if(errors)process.exitCode=1;
