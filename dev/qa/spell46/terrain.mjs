// Born from the cast key, then approached on foot. Only expiry policy cases
// shorten the countdown after a real grab. Each case has a fresh world.
import {V,Q,part,room,run,suite,tick,ups,round,arr} from '../flight45/common.mjs';
const cases=[],dirs=['plain',...Object.keys(ups)],Y=new V(0,1,0);
function setup(dir,id,body,extra={}){
 const stage=room(dir==='plain'?'down':dir),{parts,at}=stage;
 if(dir==='plain')parts.splice(1,1);
 parts.push(part('card','spell_'+id,at(0,.04).toArray()));
 return run(parts,(w,p,ctx)=>{
  const key=(code,on=true)=>w.input.simulateKey(code,on);
  tick(w,125);
  const mana=ctx.spells.mana,arms=[],burst=ctx.particles.burst;
  ctx.particles.burst=function(k,p,o){if(k==='sparkle'&&o?.count===6)arms.push(p.clone());return burst.apply(this,arguments)};
  key('KeyF');tick(w,5);key('KeyF',false);tick(w);
  ctx.particles.burst=burst;
  const shapes=w.entities.filter(e=>e.isTempShape),paid=ctx.spells.lastCast?.id===id&&ctx.spells.mana<mana-5;
  const watch=(fn,n=300)=>{while(!fn()&&--n>=0)tick(w);return !!fn()};
  const local=v=>v.clone().sub(stage.origin).applyQuaternion(stage.q.clone().invert());
  const result=body({...stage,w,p,ctx,shapes,arms,key,watch,local});
  return {paid,count:shapes.length,...result,ok:paid&&result.ok};
 },{settings:{killY:-100,...extra}});
}
for(const dir of dirs){
 cases.push([dir+' bean',()=>setup(dir,'cb_beanstalk',({up,w,p,key,watch,local,arms,shapes:[stalk,top]})=>{
  const pole=local(stalk.pos),dot=Y.clone().applyQuaternion(stalk.object3D.getWorldQuaternion(new Q())).dot(up);
  const height=top.pos.clone().sub(stalk.pos).dot(up);
  const gap=arms[0]?.distanceTo(stalk.pos.clone().addScaledVector(up,.4))??Infinity;
  key('KeyW');const grip=watch(()=>p.climb?.collider?.owner===stalk);
  const lift=grip&&watch(()=>local(p.pos).y>2.5);
  const spring=lift&&watch(()=>p.vel.dot(up)>12);
  key('KeyW',false);
  const lateral=p.vel.clone().addScaledVector(up,-p.vel.dot(up)).length();
  return {pole:arr(pole),dot:round(dot),height:round(height),gap:round(gap),grip,lift,spring,lateral:round(lateral),
    ok:Math.abs(pole.y)<.1&&dot>.999999&&Math.abs(height-6)<1e-5&&gap<1e-5&&lift&&spring&&lateral<2};
 })]);
 cases.push([dir+' spout',()=>setup(dir,'cb_spout',({up,w,p,key,watch,local,shapes:[cap]})=>{
  const home=cap.pos.clone(),dot=Y.clone().applyQuaternion(cap.object3D.getWorldQuaternion(new Q())).dot(up);
  const z=local(home).z;
  key('KeyW');watch(()=>local(p.pos).z>z-2.1,145);
  key('Space');tick(w,4);key('Space',false);
  watch(()=>local(p.pos).z>z-1.4,120);
  key('KeyW',false);key('KeyS');tick(w,13);key('KeyS',false);
  const board=watch(()=>p.grounded&&p.groundCollider?.owner===cap,126);
  if(board)tick(w,85);
  const d=cap.pos.clone().sub(home),rise=d.dot(up),drift=d.addScaledVector(up,-rise).length();
  const still=p.grounded&&p.groundCollider?.owner===cap;
  const height=p.pos.clone().sub(cap.pos).dot(up);
  return {dot:round(dot),rise:round(rise),drift:round(drift),height:round(height),board,still,offset:arr(p.pos.clone().sub(home)),
   ok:dot>.999999&&rise>1.6&&drift<1e-5&&still&&Math.abs(height-.4)<.02};
 })]);
}
for(const dir of ['plain','right','up'])for(const expiry of ['vanish','boost','wait']){
 const waitForEmpty=expiry==='wait',spellTerrain={waitForEmpty,channel:'fades',expiry:waitForEmpty?'vanish':expiry};
 cases.push([dir+' '+expiry,()=>setup(dir,'cb_beanstalk',({up,w,p,ctx,key,watch,local,shapes:[stalk,top]})=>{
  let on=0,off=0,pulse=0;
  w.events.on('playerClimb',e=>{if(e.kind==='pole'){if(e.on)on++;else off++}});
  w.signals.on('fades',v=>{if(v)pulse++});
  const life=stalk.life0,capLife=top.life0;
  key('KeyW');const hold=watch(()=>p.climb?.collider?.owner===stalk&&local(p.pos).y>2.4);
  key('KeyW',false);
  if(!hold)return {ok:false,hold,life,capLife};
  stalk.life=top.life=1.7;tick(w,6);
  const warned=stalk.ring.scale.x/stalk.ringR>=.75;
  stalk.life=top.life=.04;tick(w,12);
  const stayed=!!p.climb&&stalk.alive&&top.alive&&pulse===0,vy=p.vel.dot(up);
  if(waitForEmpty){key('KeyE');tick(w,2);key('KeyE',false)}
  tick(w,36);
  const clear=!p.climb&&!stalk.alive&&!top.alive&&!p.dead;
  return {life,capLife,hold,warned,stayed,vy:round(vy),on,off,pulse,clear,
   ok:life===24&&capLife===life&&warned&&stayed===waitForEmpty&&on===1&&off===1&&clear&&pulse===1&&(waitForEmpty||(expiry==='boost'?vy>5:vy<0))};
 },{spellTerrain,startSpells:['cb_bramble_fence','cb_lilypad_hop']})]);
}
await suite(process.argv[2]?cases.filter(([n])=>n.startsWith(process.argv[2])):cases);
