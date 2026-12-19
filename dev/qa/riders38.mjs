import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,Y=new V(0,1,0),part=(type,pos,props={},s=1)=>({id:type,type,pos,props,scale:[s,s,s],yaw:0,rot:0});
const ids=['cloud_cw_barometer_bobber','fern_cw_dragonfly','fern_cw_snapjaw','gulch_cw_freight_beetle','meadow_cw_bumblebarge','tide_reef_ray','volt_cw_pixel_flock','cw_dozer'];
for(const type of ids)for(const moon of [true,false]){
 const shell=moon?part('gravity_planet',[0,-16,0],{enemies:true},2):part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true},16);
 const w=await makeWorld({name:'Deck',version:1,settings:{killY:-90},parts:[shell,part(type,[16,0,0]),part('start',[16,0,-5])]});
 try{
 const p=w.player,e=w.byId.get(type);setInput(w,stubInput());
 for(let j=0;j<40;j++)w.update(1/60);
 const normal=Y.clone().applyQuaternion(e.gravityFrame?.q||new THREE.Quaternion());
 p.pos.copy(e.pos).addScaledVector(normal,Math.min(6,(e.body?.height||2)+.9));p.vel.set(0,0,0);
 let first=-1,longest=0,run=0,travel=0,origin,last;
 for(let j=0;j<210&&!p.dead;j++){
  w.update(1/60);
  const a=p.groundCollider?.owner||p.body.groundCollider?.owner;
  if(p.grounded&&a&&(a===e||a.ctrl===e)){
   if(first<0)first=j;
   if(!run)origin=p.pos.clone();
   longest=Math.max(longest,++run);travel=Math.max(travel,p.pos.distanceTo(origin));
  }else run=0;
  if(a)last=a.part?.type;
 }
 console.log(type,moon?'sphere':'cylinder',first,longest,travel.toFixed(2),last);
 }finally{w.dispose()}
}
