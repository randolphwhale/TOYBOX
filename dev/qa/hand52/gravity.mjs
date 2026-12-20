// A native lookout tracks, locks and fires in each face of the chamber.
// No direct hit calls, velocity edits or aim corrections in the test.
import assert from 'node:assert/strict';
import {test,finish,bat,racket,T,V,part} from './core.mjs';
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
for(const [direction,up] of Object.entries(axes)){
 const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),new V(...up));
 const pos=(x,y,z)=>new V(x,y,z).applyQuaternion(q);
 const floor=pos(0,-.5,0),[a,b,c]=pos(50,1,50).toArray().map(Math.abs);
 floor.y-=b*.5;
 for(const id of [bat,racket])for(const type of ['watch_nest','watch_rack']){
  const byGuide=process.argv.includes('--guide');
  const label=[byGuide?'prompt':'position',direction,id,type].join(' ');
  const level={name:label,version:1,settings:{killY:-80},ext:{view:{preset:'first'}},parts:[
   part('block',floor.toArray(),[a*.5,b,c*.5]),
   part('gravity_field',[0,-28,0],[6,6,6],{direction,enemies:true}),
   part('start',pos(-3,.1,1).toArray(),undefined,{},90),
   part(type,pos(6,0,1).toArray(),[1,1,1],{range:18,focus:.75,rest:5,output:'Lock',hp:8})
  ]};
  await test(label,id,({c,w,p,events,tick,tap})=>{
   const target=w.entities.find(e=>e.part.type===type);
   const hp=target.hp,player=c.game.hearts;
   let shot;
   for(let k=0;k<120;k++){
    const current=w.entities.filter(e=>e.isProjectile&&e.owner===target);
    // The middle pellet has the most direct path to the player.
    shot=current.sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0];
    if(shot&&(byGuide?p.loadout.batCue==='swing':shot.pos.distanceTo(p.pos)<(type==='watch_nest'?6:3.7)))break;
    tick();
   }
   assert(shot,'lookout did not fire');
   if(byGuide)assert.equal(p.loadout.batCue,'swing');
   tap();tick(72);
   assert(shot.owner===p,'no return');
   assert(events.some(e=>e.name==='batted'));
   assert.equal(c.game.hearts,player,'took damage');
   assert(target.hp<hp,'missed lookout');
  },{first:true,level,setup:w=>w.ctx.equipment.give(id)});
 }
}
finish();
