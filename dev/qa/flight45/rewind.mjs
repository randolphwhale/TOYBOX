// Starter pickup and actual Action/Cast. Controlled teleport between two
// separated, identically built chambers isolates recall from the crossing.
// The signal variant turns the original chamber while its history runs.
import {V,Q,run,room,round,part,tick,suite} from './common.mjs';
const cases=[],Y=new V(0,1,0);
const axis=o=>Y.clone().applyQuaternion(o.getWorldQuaternion(new Q()));
const tap=(w,key,n=3)=>{w.input.simulateKey(key,true);tick(w,n);w.input.simulateKey(key,false);tick(w)};
function exercise(src,dst,ability,variant='cross'){
 const A=room(src),B=room(dst),{parts,at}=A;
 const suit=ability==='ticktock',mark=ability==='cb_rewind_mark',turn=variant==='turn';
 const plain=variant==='plain',blocked=variant==='blocked';
 parts[1].scale[2]=1.7;
 const delta=new V(0,0,26);
 const card=part('grant',(suit?'suit_':'spell_')+ability,at(0,.04).toArray());
 if(plain)parts.splice(1,1);
 else if(turn)Object.assign(parts[1].props,{signal:'turn',override:dst});
 else for(const b of B.parts.slice(1)){
  b.pos[2]+=delta.z;b.id+='2';
  if(b.type==='gravity_field'){b.scale[2]=1.7;b.props.group='B'}
  parts.push(b);
 }
 parts.push(card);
 return run(parts,(w,p,ctx)=>{
  tick(w,43);
  if(suit&&!p.suit?.data?.buf)throw Error('Suit pickup did not register');
  if(!suit&&ctx.spells.deck[0]?.id!==ability)throw Error('Card pickup did not register');
  if(mark)tap(w,'KeyF');
  // Capture a known sample with meaningful velocity by crossing a new
  // checkpoint once running, then let go before the controlled transfer.
  if(suit){
   w.input.simulateKey('KeyW',true);tick(w,23);
   w.game.checkpoint={id:'history-start'};
  }
  let recorded=p.pos.clone(),speed=p.vel.clone(),yaw=p.yaw;
  if(suit){
   for(let i=0;i<5;i++){
    recorded.copy(p.pos);speed.copy(p.vel);yaw=p.yaw;
    tick(w);
    if(p.suit.data.buf.length)break;
   }
   w.input.simulateKey('KeyW',false);
  }
  tick(w,80);
  let ghost=0,angle=0,line=0;
  if(suit){
   const t=p.model._ttTrail;
   ghost=t.ghost.getWorldPosition(new V()).distanceTo(recorded);
   angle=axis(t.ghost).angleTo(A.up);
   const attr=t.line.geometry.attributes.position;
   line=t.line.localToWorld(new V().fromBufferAttribute(attr,0)).distanceTo(recorded.clone().addScaledVector(A.up,.9));
   if(!t.group.visible)throw Error('Missing four-second trail');
  }else if(mark){
   const ring=ctx.spells._cbMark.obj;
   ghost=ring.getWorldPosition(new V()).distanceTo(recorded.clone().addScaledVector(A.up,.05));
   angle=axis(ring).angleTo(A.up);
  }
  if(turn)w.signals.set('turn',true);
  else{
   p.teleport(plain?at(0,.02,4):B.at(0,.02).add(delta),1.1);
   w.gravity?.select(p,false,{keepFeet:true});
  }
  tick(w,12);
  if(variant==='checkpoint')w.game.checkpoint={id:'history-end'};
  if(blocked)w.spawn('block',{pos:recorded.clone().add(new V(0,-1,0)),scale:[1.2,4,1.2]});
  const before=p.pos.clone();
  tap(w,suit?'KeyE':'KeyF');
  const n=Y.clone().applyQuaternion(p.gravityFrame?.q||new Q());
  const blockedReturn=blocked||variant==='checkpoint';
  const ownUp=turn?B.up:A.up;
  const expected=recorded.clone();
  if(turn)expected.addScaledVector(A.up,p.height/2).addScaledVector(B.up,-p.height/2);
  const gap=p.pos.distanceTo(blockedReturn?before:expected);
  const upError=n.angleTo(blockedReturn?B.up:ownUp);
  const velocity=suit&&!blockedReturn?p.vel.distanceTo(speed.clone().applyQuaternion(A.q.clone().invert()).applyQuaternion(turn?B.q:A.q)):0;
  const facing=blockedReturn?0:Math.abs(Math.sin((p.yaw-yaw)/2))*2;
  const metrics={ghost,angle,line,gap,upError,velocity,facing};
  const fit=w.gravity?!w.gravity.standBlocker(w.gravity.sample(p),p.pos,p.radius,p.height):true;
  const after=p.pos.clone();tick(w);const drift=p.pos.distanceTo(after);
  // A blocked Hourglass keeps the ordinary slow-time fallback, whose
  // effect starts on the substep after the cast.
  const active=suit?p.suit.data.cd>5.8:mark?!ctx.spells._cbMark:ctx.spells.lastCast?.id===ability&&w.timeScale===1;
  const fallback=ability==='dune_hourglass'&&blocked?w.timeScale<.5:true;
  return {...Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,round(v)])),drift:round(drift),fit,active,
   ok:fallback&&active===!blockedReturn&&Math.max(ghost,angle,line,upError,velocity,facing)<1e-4&&gap<.003&&fit&&drift<.15};
 });
}
for(const ability of ['ticktock','dune_hourglass','cb_rewind_mark']){
 for(const [src,dst,variant] of [
  ['down','down','plain'],['right','down'],['down','right'],['up','front'],['front','right'],
  ['right','down','turn'],['down','right','turn'],['right','front','blocked'],
  ...(ability==='ticktock'?[['right','front','checkpoint']]:[])
 ]){
  cases.push([[ability,src,dst,variant||'cross'].join(' '),()=>exercise(src,dst,ability,variant)]);
 }
}
for(const hz of [30,60,120])cases.push(['walk moon and recall '+hz,()=>run([
 part('p','start',[0,8.03,0]),part('moon','gravity_planet',[0,-8,0],{spots:0}),
 part('card','spell_cb_rewind_mark',[0,8.04,0])
],(w,p,ctx)=>{
 tick(w,50);tap(w,'KeyF');
 const pos=p.pos.clone(),orientation=p.gravityFrame.q.clone();
 w.input.simulateKey('KeyW',true);tick(w,hz,hz);w.input.simulateKey('KeyW',false);
 const arc=p.gravityFrame.q.angleTo(orientation);
 tap(w,'KeyF');
 const gap=p.pos.distanceTo(pos),angle=p.gravityFrame.q.angleTo(orientation);
 tick(w,10,hz);
 const drift=p.pos.distanceTo(pos),grounded=p.grounded;
 return {arc:round(arc),gap:round(gap),angle:round(angle),drift:round(drift),grounded,
  ok:arc>.6&&Math.max(gap,angle,drift)<.01&&grounded&&!ctx.spells._cbMark};
})]);
await suite(cases);
