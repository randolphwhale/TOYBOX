// The same range on six distinct chamber floors. Keep targets at their
// authored feet. Use physical attacks through the active World controller.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,opt} from './lib.mjs';
const {registry,THREE:T}=await engine();
await registry.ensureAll();
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
const only=opt('only','');
let n=0,failed=0;
for(const [direction,up] of Object.entries(axes)){
 const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...up));
 const inv=q.clone().invert();
 const at=(x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(q);
 const local=v=>v.clone().applyQuaternion(inv);
 const fmt=v=>local(v).toArray().map(x=>+x.toFixed(3)).join('/');
 for(const type of ['relay','covered','supplies','nest','rack','zone']){
  const label=direction+' '+type;
  if(only&&!label.includes(only))continue;
  const parts=[];
  const add=(type,at,scale=[1,1,1],props={},yaw=0)=>{
   const part={id:'test'+parts.length,type,pos:at.toArray(),props,scale,rot:0,yaw};
   parts.push(part);return part;
  };
  const floor=(x,y,z,w,h,d)=>{
   const p=at(x,y,z),[a,b,c]=at(w,h,d).toArray().map(Math.abs);
   p.y-=b*.5;
   add('block',p,[a*.5,b,c*.5]);
  };
  floor(0,-.5,0,50,1,50);
  add('gravity_field',new T.Vector3(0,-28,0),[6,6,6],{direction,enemies:true});
  add('start',at(-3,.1,1),[1,1,1],{},90);
  const cache=type==='supplies',blocked=type==='covered',zone=type==='zone';
  const guard=type==='nest'||type==='rack';
  const pos=at(cache?-3:6,0,1);
  if(!zone){
   add('watch_'+(blocked?'relay':type),pos,[1,1,1],
    guard?{range:18,focus:.75,rest:3,output:'Alarm',damage:2}:{output:'Bell',hits:1,clips:1});
   if(blocked)floor(5.62,1.3,1,.09,2.6,4);
  }else{
   const centre=at(4,1.1,1),[a,b,c]=at(4.6,6,8).toArray().map(Math.abs);
   centre.y-=b*.5;
   add('vw_view_zone',centre,[a/16,b/10,c/16],{view:'free',blend:.2});
  }
  const w=await makeWorld({name:label,version:1,parts,settings:{killY:-80},ext:{view:{preset:'first'}}});
  const c=w.ctx,p=w.player,f=c.firstPerson,e=c.equipment,i=stubInput(),signals=[];
  setInput(w,i);
  const target=w.entities.find(x=>x.part.type.startsWith('watch_'));
  const tick=(count=1)=>{while(count-->0){w.update(1/60);i.clearEdges()}};
  c.signals.on(guard?'Alarm':'Bell',s=>signals.push(s));
  n++;
  try{
   const gun='gallery_rail';
   assert(e.give(gun,{tuneShots:true,shotSpread:0}));tick(24);
   assert(f.active&&p.grounded&&f.gun?.visible);
   if(guard){
    tick(94);assert.deepEqual(signals,[true,false]);
    assert.equal(c.game.hearts,c.game.maxHearts-2,'authored damage');
   }else if(cache){
    e.addAmmo(gun,-5);const stored=e.ammo(gun);tick(2);
    assert.deepEqual(signals,[true,false]);assert.equal(e.ammo(gun),stored+2);
   }else if(zone){
    w.input.bindings?.reset('keys');
    let exits=0,entries=0,first=true;
    for(let k=0;k<125;k++){
     i.move.z=1;tick();
     if(first!==f.active){
      first=f.active;
      if(first){entries++;assert(f.gun.visible&&!p.object3D.visible)}
      else{exits++;assert(!f.gun.visible&&p.object3D.visible)}
     }
    }
    assert.equal(exits,1,'enter third person');assert.equal(entries,1,'return to first person');
   }else{
    i.attack.pressed=i.attack.held=true;tick();i.attack.held=false;tick(28);
    assert.deepEqual(signals,blocked?[]:[true,false]);
    assert.equal(e.clip(gun),1);
   }
   if(target)assert(target.pos.distanceTo(pos)<.02,'authored prop shifted to '+fmt(target.pos));
   assert(!w._pErr&&!p.dead&&!w.entities.some(x=>x._errd));
   console.log('PASS',label);
  }catch(error){
   failed++;
   console.log('FAIL',label,error.message.slice(0,100).replaceAll('\n',' '),'hero',fmt(p.pos),
    'part',target?fmt(target.pos):'-','sight',fmt(w.camera.camera.getWorldDirection(new T.Vector3())));
  }finally{w.dispose()}
 }
}
console.log('range gravity',n-failed,'of',n);
if(failed)process.exitCode=1;
