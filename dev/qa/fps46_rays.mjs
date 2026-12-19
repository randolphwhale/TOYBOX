// Primary trigger and projectile geometry at the launch instant. Do not
// confuse a later ballistic drop, homing turn or bounce with an aim error.
// Use --all to include all five surfaces and --ids id1,id2 to select gear.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {engine,makeWorld,stubInput,setInput,seedRandom,opt} from './lib.mjs';
import {allWeapons} from '../../src/systems/api.js';

seedRandom(461);
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const part=(type,pos,scale=[1,1,1],props={})=>({type,id:type,pos,scale,props,yaw:0,rot:0});
const only=opt('ids','').split(',').filter(Boolean),csv=opt('csv','');
const defs=allWeapons().filter(x=>x.slot!=='back'&&x.kind==='ranged'&&(!only.length||only.includes(x.id)));
const rows=[],bad=[];
const places=['flat','wall','side','south','cylinder'];
const n=x=>Number(x.toFixed(5));
for(const place of places){
 if(place!=='flat'&&!process.argv.includes('--all'))continue;
 const begin=rows.length;
 for(const rec of defs){
  const flat=place==='flat';
  const start=flat?[0,.1,0]:place==='south'?[0,-8.1,0]:[8.1,0,0];
  const floor=flat?[part('block',[0,-2,0],[40,2,40])]:
   place==='wall'?[part('block',[7,-10,0],[1,20,20]),
     part('gravity_field',[0,-10,0],[4,4,4],{direction:'left',enemies:true})]:
   place==='cylinder'?[part('cylinder',[0,-8,0],[8,8,8],{wrapGravity:true,wrapEnemies:true})]:
   [part('gravity_planet',[0,-8,0],[1,1,1],{enemies:true})];
  const row={place,id:rec.id,custom:!!rec.onUse};
  let w;
  try{
   w=await makeWorld({name:'Range',version:1,settings:{sky:'day',killY:-70},
    ext:{view:{preset:'first'}},parts:[part('start',start),...floor,part('gear_'+rec.id,[0,40,-20])]});
   const i=stubInput(),p=w.player,c=w.ctx,eq=c.equipment,fp=c.firstPerson;
   setInput(w,i);const go=(n=1)=>{while(n-->0){w.update(1/60);i.clearEdges();}};
   assert.ok(eq.give(rec.id));go(45);
   assert.ok(fp.active&&p.grounded&&(flat||p.gravityFrame),'setup');
   fp.yaw=.57;fp.pitch=place==='south'?-1.34:place==='wall'?.4:-.46;
   go(2);
   const camera=w.camera.camera,forward=camera.getWorldDirection(new V()),origin=camera.position.clone();
   const startCount=eq.ammo(rec.id)+eq.clip(rec.id);
   const fire=c.combat.fire,shots=[];
   c.combat.fire=function(id,o){
    const e=fire.call(this,id,o);
    if(o.owner!==p)return e;
    const q=w.gravity?.inFrame?.q,from=e.pos.clone(),dir=e.body.vel.clone().normalize();
    from.y+=e.rec.radius;
    if(q){from.applyQuaternion(q);dir.applyQuaternion(q)}
    shots.push({id,from,dir});
    return e;
   };
   // A dynamite stick is a reusable prop, so observe the manufacturer's
   // chosen velocity when its attack callback completes.
   if(rec.id==='gulch_dynamite_satchel')c.events.on('entitySpawned',e=>{
    if(e.part.type!=='gulch_dynamite')return;
    const offset=new V(0,.25,0);
    if(p.gravityFrame)offset.applyQuaternion(p.gravityFrame.q);
    shots.push({id:e.part.type,from:e.pos.clone().add(offset),dir:e.body.vel.clone().normalize()});
   });
   const charge=rec.id==='champ_archery_bow'||rec.id==='champ_javelin_thrower'?1:rec.charge;
   i.attack.pressed=i.attack.held=true;go(charge?Math.ceil(charge*60)+1:1);
   i.attack.held=false;i.attack.released=true;go(3);
   row.projectile=shots[0]?.id;row.count=shots.length;
   row.ammo=Number.isFinite(startCount)?startCount-eq.ammo(rec.id)-eq.clip(rec.id):'unlimited';
   assert.ok(shots.length,'nothing launched');
   const dots=shots.map(x=>x.dir.dot(forward));
   row.worst=n(Math.min(...dots));row.best=n(Math.max(...dots));
   row.eyeError=n(Math.max(...shots.map(s=>s.from.distanceTo(origin))));
   const fan=rec.id==='realm_frost_staff'||rec.id==='stomp_megaphone';
   assert.equal(shots.length,fan?3:rec.pellets,'volley count');
   assert.ok(row.eyeError<.025,'eye origin '+row.eyeError);
   assert.ok(row.best>.95&&row.worst>.8,'initial direction '+row.best+' / '+row.worst);
   if(fan)assert.ok(Math.abs(row.worst-Math.cos(.25))<.003,'folded fan at a steep angle');
   if(Number.isFinite(startCount))assert.equal(row.ammo,1,'rounds used');
   assert.ok(!p.dead,'self damage');
   row.result='pass';
  }catch(err){
   row.result=err.message.split('\n')[0].replaceAll(',',' ');
   bad.push(row);console.log('FAIL',place,rec.id,row.result);
  }finally{w?.dispose();rows.push(row)}
 }
 const group=rows.slice(begin);
 console.log(place,group.filter(r=>r.result==='pass').length,'of',group.length);
}
console.log('launches',rows.length-bad.length,'passed of',rows.length,'errors',bad.length);
if(csv){
 const columns='place id custom projectile count ammo worst best eyeError result'.split(' ');
 writeFileSync(csv,[columns.join(','),...rows.map(r=>columns.map(k=>r[k]).join(','))].join('\n')+'\n');
}
if(bad.length)process.exitCode=1;
