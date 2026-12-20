// Direct start-of-attack and interception controls. No result here is a win.
import assert from 'node:assert/strict';
import {run,finish} from './controlWorld.mjs';
import {live,num,Pilot} from './drive.mjs';
const coach='champ_coach_klaxon',grand='champ_grand_champion';
const point=(w,p)=>w.gravity.aimPoint(p,p.body.height*.5,p.pos.clone());
const off=e=>e.setActive(false,{fx:false}),on=e=>e.setActive(true,{fx:false});
function course(distance,pull){
 return {prepare(level,boss){
  if(pull)for(const x of level.parts){
   if(x.type==='gravity_planet')x.props.strength=pull;
   if(x.type==='cylinder')x.props.wrapPull=pull;
  }
  const a=distance/16;boss.pos=[16*Math.cos(a),0,16*Math.sin(a)];
 }};
}
for(const shape of ['moon','column']){
 for(const [distance,pull]of [[4],[8],[12],[15],[12,.45],[12,1.8]]){
  await run('champ_dodge_baller',shape,'pitch '+distance+' x'+(pull??1),({e,w,p,local,face,row,step})=>{
   local(face);e.cd=0;step();
   const x=w.entities.find(x=>x.owner===e&&x.part.type==='champ_dodge_shot');assert(x);
   e.cd=4;row.range=num(p.pos.distanceTo(e.pos));
   let near=Infinity;
   for(let i=0;i<98&&x.alive;i++){
    near=Math.min(near,x.pos.distanceTo(point(w,p)));step();
   }
   row.closest=num(near);assert.equal(row.hits.length,1);
  },course(distance,pull));
 }
 for(const action of ['retire','return']){
  await run(coach,shape,'pitch '+action,({w,e,p,row,step})=>{
   e.setState('drill');step();
   const pitcher=e.drillTeam[0];pitcher.cd=0;step();
   const shot=w.entities.find(x=>x.owner===pitcher&&x.isProjectile&&x.alive);
   assert(shot);
   if(action==='return')w.ctx.combat.reflect(shot,p);
   w.despawn(pitcher);
   off(e);step();
   row.owner=shot.fromPlayer?'player':'pitcher';
   row.alive=shot.alive;
   assert.equal(shot.alive,action==='return');
  });
 }
 for(const distance of [4,8,12])for(const phase of [0,1]){
  await run(grand,shape,'javelin '+distance+' '+phase,({w,e,p,step,local,face,row})=>{
   if(phase)e.hp=4;
   e.setState('javelin');local(face);
   let family=[];
   w.ctx.events.on('entitySpawned',x=>{if(x.part.type==='champ_javelin')family.push(x)});
   step(42);
   row.warning=!!e.javelinCue?.mesh.visible&&e.javelinGuides.every(g=>g.mesh.visible);
   row.range=num(e.pos.distanceTo(p.pos));
   const closest=[];
   for(let k=0;k<64;k++){
    step();
    for(const [i,x]of family.entries())if(x.alive!==false)
     closest[i]=Math.min(closest[i]??Infinity,x.pos.distanceTo(point(w,p)));
   }
   row.closest=closest.map(num);row.count=family.length;
   assert.equal(row.count,phase?3:1);
   assert(row.hits.length,'shoots over a stationary runner');
   assert(row.warning,'no aim before release');
  },course(distance));
 }
 for(const event of ['javelin','discus'])for(const tactic of ['return','late sidestep']){
  const type=event==='javelin'?'champ_javelin':'champ_discus_shot';
  const distance=6;
  await run(grand,shape,event+' '+tactic,({w,e,p,step,local,face,row,input})=>{
   const pilot=new Pilot(w,{id:grand});
   const before=e.hp;
   const fake={fromPlayer:true,owner:p,part:{type}};
   assert.equal(e.onHit({kind:'pierce',damage:2,from:p,projectile:fake}),false);
   assert.equal(e.hp,before);
   e.setState(event);local(face);
   const shots=[];
   w.ctx.events.on('entitySpawned',x=>{if(x.part.type===type)shots.push(x)});
   row.gear=w.ctx.equipment.active;
   assert.equal(row.gear,'champ_tennis_racket');
   const initial=p.pos.clone();
   let swing,returned,liveAim=false;
   for(let i=0;i<96;i++){
    pilot.aim(e);
    if(event==='javelin'&&e.javelinCue?.mesh.visible||
     event==='discus'&&e.discusGuides?.length===5&&e.discusGuides.every(g=>g.mesh.visible))liveAim=true;
    if(i>=41&&i<=75&&tactic==='late sidestep')input.move.x=1;
    else input.move.x=0;
    const nearest=shots.filter(x=>x.alive&&x.owner===e)
     .sort((a,b)=>a.pos.distanceTo(p.pos)-b.pos.distanceTo(p.pos))[0];
    if(tactic==='return'&&nearest&&!swing&&nearest.pos.distanceTo(point(w,p))<2.53){
     assert.equal(e.onHit({kind:'pierce',damage:2,from:p,projectile:nearest}),false);
     assert.equal(e.hp,before);
     swing=i;pilot.fire(true);
    }else pilot.fire(false);
    step();
    returned??=shots.find(x=>x.owner===p&&x.fromPlayer);
    if(e.hp<before){row.firstDamage=i;row.vulnerable=e.pose>0;break}
   }
   row.warning=liveAim;row.shots=shots.length;
   row.step=num(p.pos.distanceTo(initial));
   row.swing=swing;row.reflected=!!returned;row.damage=before-e.hp;
   assert(row.warning);
   assert.equal(shots.length,event==='javelin'?1:5);
   assert(!row.hits.length,'injured');
   if(tactic==='return'){
    assert(returned,'no return');assert(!e.issued.has(returned),'did not cash in');
    assert(row.damage&&!row.vulnerable,'strike credited after opening');
   }else{assert(row.step>1&&row.damage===0&&!returned,'sidestep')}
  },{...course(distance),gear:'champ_tennis_racket'});
 }
 for(const mode of ['stationary','high','disable']){
  await run(coach,shape,'blast '+mode,({w,e,p,row,step,input})=>{
   step(10);assert(e._b);
   row.visible=!!e.siren?.visible;
   if(mode==='disable'){
    off(e);assert(!e.siren?.visible);step(20);
    assert(!row.hits.length);on(e);
   }else if(mode==='high'){
    step(16);input.jump.held=input.jump.pressed=true;
   }
   step(32);input.jump.held=false;step(66);
   row.ended=!e.siren?.visible;
   assert.equal(row.hits.length,mode==='high'?0:1);
   assert(row.visible&&row.ended,'warning unavailable');
  });
 }
 await run(coach,shape,'owned drill',({e,w,row,step,foreign})=>{
  const stranger=foreign('champ_dodge_baller');step();
  const players=()=>w.entities.filter(x=>x._klaxonPal&&live(x));
  for(let i=0;i<2;i++){
   e.setState('drill');e._d=false;step();
  }
  const summoned=players();row.called=summoned.length;
  off(e);step(3);row.active=summoned.filter(x=>!x.inactive).length;
  on(e);step(4);row.returned=summoned.filter(x=>!x.inactive&&live(x)).length;
  w.despawn(e);step(2);
  row.left=players().length;row.kept=live(stranger)&&!stranger.inactive;
  assert.equal(row.called,3);assert(!row.active&&row.returned===3&&!row.left&&row.kept);
 });
 await run(coach,shape,'separate teams',({w,e,row,step,foreign,p})=>{
  const other=foreign(coach);step(4);
  for(const x of [e,other]){
   x.setState('drill');x._d=false;
  }
  step(3);
  const left=[...e.drillTeam],right=[...other.drillTeam];
  assert.equal(left.length,2);assert.equal(right.length,2);
  e.hp=1;e.winded();
  w.gravity.run(e,()=>e.onHit({kind:'blunt',from:p,damage:1}),true);
  step(5);
  row.retired=left.filter(x=>!live(x)).length;
  row.unrelated=right.filter(x=>live(x)&&!x.inactive).length;
  assert.equal(row.retired,2);assert.equal(row.unrelated,2);
 });
 await run(coach,shape,'large team',({w,e,row,step})=>{
  for(let i=0;i<6;i++){e.setState('drill');e._d=false;step()}
  row.peak=e.drillTeam.length;assert.equal(row.peak,8);
 },{props:{drillCap:11}});
 for(const id of [coach,grand]){
  await run(id,shape,'ordinary counter',({e,p,row,step})=>{
   const before=e.hp;
   const hit={kind:'blunt',damage:3,from:p};
   assert.equal(e.onHit(hit),false);
   assert.equal(e.hp,before);
   if(id===coach)e.winded();else e.victory();
   assert(e.onHit(hit));row.hit=before-e.hp;
   assert.equal(row.hit,2);
   assert.equal(e.onHit(hit),false);step(3);assert.equal(before-e.hp,2);
  });
  await run(id,shape,'live shot and interruption',({w,e,local,row,step,face})=>{
   e.setState(id===coach?'medicine':'shotput');local(face);
   step(34);
   const own=w.entities.filter(x=>x.owner===e&&x.isProjectile&&live(x));
   const rings=e.bombs?.filter(b=>b.shot&&b.ring.mesh.visible)||[];
   row.rings=rings.length;row.shots=own.length;
   off(e);step(4);row.left=own.filter(live).length;
   assert(row.shots>=1&&row.rings===row.shots,'missing landing tell');
   assert(!row.left&&rings.every(x=>!x.ring.mesh.visible));
  });
 }
}
finish();
