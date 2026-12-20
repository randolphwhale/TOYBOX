// Legacy player-controlled encounters after the Build 45 boss changes.
// Use physical possession and release, plus injected phase, damage and
// gravity-callback probes where a deterministic interruption matters.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom,opt} from './lib.mjs';
seedRandom(4642);
const {registry,THREE:T}=await engine();await registry.ensureAll();
const only=opt('only','');
const parts=['gloom_headless_coachman','gloom_countess_vesper','gulch_boiler_twins','gulch_boiler_twin_b'];
let tested=0,failed=0;
for(const type of parts)for(const mode of ['entry','ordinary','danger','drop','up','held','legacy','disabled','move','volley','court','hidden']){
 if(mode==='volley'&&!type.startsWith('gloom'))continue;
 if((mode==='court'||mode==='hidden')&&type!==parts[1])continue;
 const label=type+' '+mode;
 if(only&&!label.includes(only))continue;
 const up=mode==='up'||mode==='held';
 const prop=mode==='disabled'?{$form:'off'}:mode==='legacy'?{$form:'walker'}:{};
 const part=(type,pos,scale,props={})=>({type,id:type,pos,props,scale:scale??[1,1,1],rot:0,yaw:0});
 const block=mode==='drop'?[11,2,2.5]:[15,2,14];
 const room=[
  part('block',up?[0,8,0]:mode==='drop'?[0,-2,2]:[0,-2,0],block,
   mode==='move'?{$motion:{kind:'line',pts:[[0,0,0],[4,0,0]],mode:'pingpong',speed:2}}:{}),
  part('start',[0,up?7.94:.1,0]),
  part(type,[0,up?7.94:.1,3],null,prop),
 ];
 if(up)room.push(part('gravity_field',[0,-16,0],[6,7,6],{direction:'up',enemies:true}));
 const w=await makeWorld({name:label,version:1,settings:{killY:-5},ext:{view:{preset:'first',possession:true}},parts:room});
 const i=stubInput(),p=w.player,c=w.ctx,e=w.byId.get(type),h=w.borrow;
 const countess=type===parts[1],gloom=type.startsWith('gloom');
 const tick=(n=1)=>{for(let j=0;j<n;j++){w.update(1/60);i.clearEdges();assert(!w._pErr&&!w.entities.some(t=>t._errd),'world error')}};
 setInput(w,i);tested++;
 try{
  let tokens=0,deaths=0,wins=0;
  c.events.on('entitySpawned',r=>{if((r.entity||r).part?.type===(gloom?'gloom_token_capsule':'gulch_token'))tokens++});
  c.events.on('enemyDied',r=>{if(r.entity===e||r.entity===e.twin)deaths++});
  c.events.on('win',()=>wins++);
  if(mode!=='entry')tick(31);
  if(mode==='danger'&&gloom){
   e.setState(countess?'vanish':'windup');tick(9);
   assert(countess?e.sigil?.visible:!!e.guide,'tell started');
  }
  const owned=()=>w.entities.filter(a=>a.isProjectile&&a.alive!==false&&a.owner===e);
  if(mode==='volley'){
   e.setState(countess?'bolts':'throw');tick(countess?22:35);
   assert(owned().length===(countess?1:3),'native volley launched');
  }
  let court=[];
  if(mode==='court'){
   e.setState('bats');tick(34);court=[...e.court];
   assert.equal(court.length,3);
   p.teleport(e.pos.clone(),0,true);
  }
  if(mode==='hidden'){
   e.setState('vanish');tick(19);assert(e.alpha<.25);
  }
  const at=e.pos.clone(),base=w.byId.get('block'),initial=base.pos.clone(),hp=e.hp;
  i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;
  if(process.env.TRACE_ENCOUNTER)console.log(label,
   h.host?.part.type,h.candidate?.part.type,e._act,e.alive,e.dead,e.inactive,p.dead,p.held,e.object3D?.visible,
   p.gravityFrame?.q.toArray(),e.gravityFrame?.q.toArray(),e.state,!!e._static,p.state,h.lock);
  if(mode==='disabled'||mode==='hidden'){
   assert(h.host!==e,'override bypass');
  }else{
   assert(h.host===e,'capture');
   if(gloom){
    assert(e.isBoss&&e.state==='idle'&&!e.sigil?.visible&&(!countess||e.alpha===1),'safe interruption');
    assert.equal(owned().length,0,'unreleased volley');
    if(countess){
     assert.equal(e.hexClock,0,'fresh cadence');
     assert(!e.rig.spell.visible&&!e.court.length&&!court.some(t=>t.alive),'stale fan or court');
    }else assert(!e.headMarks.some(t=>t.shot||t.mark),'pending landing');
    if(mode==='legacy')assert.equal(h.key,'walker');
    else assert.equal(h.skill,countess?'hex':'pumpkin');
   }
   if(mode==='drop'){
    i.move.z=1;tick(22);i.crouch.held=true;
    for(let step=0;step<225&&!p.dead;step++)tick();
    assert(p.dead&&!h.host,'fall did not end turn');
    i.move.z=0;i.crouch.held=false;
   }else{
    i.move.x=1;tick(27);i.move.x=0;
    assert(e.pos.distanceTo(at)>.25,'pilot moved');
    if(mode==='held'){
     assert(w.gravity&&p.gravityFrame);
     w.gravity.run(p,()=>p.kill('fall'));tick();
    }else{i.action.pressed=true;tick()}
   }
   const expected=at.clone();
   if(mode==='move'){
    assert(initial.distanceTo(base.pos)>.5,'platform moves');
    if(!countess)expected.add(base.pos).sub(initial);
   }
   assert(!h.host&&e.alive!==false&&!e.dead,'released alive');
   assert.equal(e.hp,hp,'preserved HP');
   const destination=e._borrowReturn?.to??e.pos;
   assert(destination.distanceTo(expected)<.24,'return '+destination.distanceTo(expected).toFixed(3));
   assert.equal(tokens+deaths+wins,0,'no spurious progress');
   if(p.dead)for(let step=0;step<160&&p.dead;step++)tick();
   tick(3);assert(!p.dead&&c.firstPerson.active,'hero and camera recovered');
   p.iframes=4;
   const elapsed=e.t;tick(50);
   assert(!e._borrowReturn,'finished rejoining');
   if(gloom)assert(e.t>elapsed&&e.alpha!==0,'native AI resumes');
   const strike=actor=>actor.onHit({kind:gloom?'shot':'explosion',from:p,damage:100,dir:new T.Vector3(1,0,0)},c);
   strike(e);tick(9);assert(e.dead||e.dying,'native defeat');
   if(e.twin){assert(!tokens);strike(e.twin);tick(6)}
   assert.equal(deaths,e.twin?2:1,'death reports');
   assert.equal(tokens,1,'one token');
  }
  console.log('PASS',label);
 }catch(error){
  failed++;console.log('FAIL',label,error.message.replaceAll('\n',' ').slice(0,135),
   e.pos.toArray().map(x=>+x.toFixed(2)),p.pos.toArray().map(x=>+x.toFixed(2)));
 }finally{w.dispose()}
}
console.log('encounters',tested-failed,'of',tested);
if(failed)process.exitCode=1;
