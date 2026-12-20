// Curved worlds use actual input throughout. Obstruction and ground
// probes below use placed shapes to isolate the support from aiming.
import {V,Q,part,room,run,suite,tick,round,arr} from '../flight45/common.mjs';
import {getSpell} from '../../../src/systems/api.js';
const space=await import('../../../src/play/spellSpace.js').catch(()=>null);
const cases=[],Y=new V(0,1,0);
for(const face of ['down','right','up'])for(const ceil of [false,true]){
 const {parts,at,slab,up}=room(face);
 if(ceil)parts.push(slab('roof',0,3.5,0,10,1,10));
 parts[0].pos=at(0,.45).toArray();
 const settings={killY:-100,spellTerrain:{waitForEmpty:true,channel:'done'}};
 cases.push([face+(ceil?' rising under roof':' held floor'),()=>run(parts,(w,p,c)=>{
  let pulse=0;c.signals.on('done',x=>{if(x)pulse++});
  const s=w.spawn('cb_temp_shape',{pos:at(),props:{shape:'disc',w:2,d:2,h:.4,rise:ceil?2.6:0,life:1}});
  let on=0,peak=-1,bad=0;
  for(let i=0;i<168;i++){
   tick(w);
   if(p.grounded&&p.groundCollider?.owner===s)on++;
   peak=Math.max(peak,p.pos.clone().sub(at()).dot(up)+p.height);
   if(p.dead||!s.alive)bad++;
  }
  const rise=s.pos.clone().sub(at()).dot(up),held=!!s.alive&&pulse===0;
  w.input.simulateKey('KeyW',true);tick(w,85);
  return {on,peak:round(peak),rise:round(rise),bad,held,pulse,alive:s.alive,
   ok:on>=150&&!bad&&held&&pulse===1&&!s.alive&&(!ceil||peak<=3.51&&rise>1.25)};
 },{settings})]);
}
for(const face of ['down','right','up','front']){
 const {parts,at,q,up}=room(face);
 cases.push([face+' rotated narrow rope',()=>run(parts,(w,p)=>{
  tick(w,3);
  const a=.61,r=q.clone().multiply(new Q().setFromAxisAngle(Y,a));
  const base=at(0,2,3);
  const e=w.spawn('cb_temp_shape',{pos:base,props:{shape:'rope',yaw:a,w:.42,h:.25,d:6,life:10}});
  tick(w,4);
  const pose=e.object3D.getWorldQuaternion(new Q()).angleTo(r);
  const test=(x,z)=>{
   const point=new V(x,.6,z).applyQuaternion(r).add(base);
   const hit=w.gravity.groundAt({q},point,.5);
   return hit?.collider?.owner===e;
  };
  const ends=[test(0,2.9),test(.18,-2.8),test(-.3,1.4),test(.3,0)];
  return {pose:round(pose),ends,ok:pose<1e-6&&ends.join()==='true,true,false,false'};
 })]);
}
for(const kind of ['still','slide','spin']){
 const motion=kind==='slide'?{kind:'line',period:7,pts:[[0,0,0],[2,0,0]],mode:'pingpong'}:
  kind==='spin'?{kind:'spin',period:26,axis:'y'}:null;
 cases.push(['moon '+kind,()=>run([
  part('moon','gravity_planet',[0,-16,0],{spots:0,...(motion?{$motion:motion}:{})},[2,2,2]),
  part('start','start',[0,16.05,0]),part('gift','spell_cb_beanstalk',[0,16.04,0])
 ],(w,p,c)=>{
  tick(w,120);
  const key=(k,on=true)=>w.input.simulateKey(k,on);
  key('KeyF');tick(w,5);key('KeyF',false);tick(w);
  const [s,cap]=w.entities.filter(e=>e.isTempShape),moon=w.entities.find(e=>e.id==='moon');
  const first=s.pos.clone();
  let grip=false,lift=0,launch=0,dot=1,miss=0,drift=0,last=p.pos.clone(),peak=0;
  key('KeyW');
  for(let i=0;i<380;i++){
   tick(w);peak=Math.max(peak,last.distanceTo(p.pos));last.copy(p.pos);
   const n=s.pos.clone().sub(moon.pos).sub(new V(0,16,0)).normalize();
   dot=Math.min(dot,n.dot(Y.clone().applyQuaternion(s.object3D.getWorldQuaternion(new Q()))));
   miss=Math.max(miss,cap.pos.distanceTo(s.pos.clone().addScaledVector(n,6)));
   drift=Math.max(drift,s.pos.distanceTo(first));
   if(p.climb?.collider?.owner===s){
    grip=true;lift=Math.max(lift,p.pos.clone().sub(s.pos).dot(n));
   }
   if(grip&&p.vel.dot(n)>11){launch=p.vel.dot(n);break}
  }
  const moved=kind==='still'||drift>.05;
  return {first:arr(first),grip,lift:round(lift),launch:round(launch),dot:round(dot),miss:round(miss),drift:round(drift),peak:round(peak),
   ok:grip&&launch>11&&lift>3.5&&dot>.9999&&miss<.002&&moved&&peak<.25};
 })]);
}
cases.push(['24 seconds continuous Grove grip',()=>{
 const {parts,at}=room('right');
 parts.push(part('grant','spell_cb_beanstalk',at(0,.04).toArray()));
 const settings={killY:-80,startSpells:['cb_lilypad_hop','cb_bramble_fence']};
 return run(parts,(w,p,c)=>{
  const key=(k,on=true)=>w.input.simulateKey(k,on);
  let on=0,off=0,held=0,warn=0;
  c.events.on('playerClimb',e=>{if(e.kind==='pole')e.on?on++:off++});
  tick(w,65,60);key('KeyF');tick(w,3,60);key('KeyF',false);tick(w,1,60);
  const [pole,top]=w.entities.filter(e=>e.isTempShape);
  key('KeyW');let lived=0;
  for(;lived<1510&&pole.alive;lived++){
   tick(w,1,60);
   if(p.climb?.collider?.owner===pole){if(++held===28)key('KeyW',false)}
   if(pole.alive&&pole.ring.material.color.getHex()===0xff8338)warn++;
  }
  tick(w,36,60);
  return {on,off,held,warn,lived,pole:pole.alive,cap:top.alive,
   ok:held>1270&&Math.abs(lived-1440)<=2&&Math.abs(warn-120)<=2&&on===1&&off===1&&!pole.alive&&!top.alive&&!p.climb&&p.grounded};
 },{settings});
}]);
cases.push(['shape card clocks',()=>run(room('right').parts,(w,p,c)=>{
 tick(w,10);const errors=[];let n=0;
 const expected={cb_beanstalk:12,cb_lilypad_hop:8,cb_bramble_fence:10,cb_springcap:12,
  cb_rime_floe:[10,12,14],cb_spout:[8,10,12],cb_kiln_hand:[10,14,18],cb_icicle_rungs:10};
 for(const grow of [1,2]){
  if(grow===2)for(const id of ['cb_beanstalk','cb_bramble_fence','cb_lilypad_hop'])c.spells.add(id);
  for(const [id,base] of Object.entries(expected))for(const lv of [1,2,3]){
   const ordinary=id==='cb_kiln_hand'||id==='cb_icicle_rungs',scale=ordinary?1:grow;
   const life=(base[lv-1]||base)*scale;
   const aim={point:new V(-4,12,3),normal:new V(0,0,-1)};
   const ix=w.entities.length;
   const made=w.gravity.run(p,()=>getSpell(id).cast(p,c,aim,lv),true);
   const shapes=w.entities.slice(ix).filter(e=>e.isTempShape),display=space?.cardTerrain(id,lv,grow);
   if(!made||!shapes.length||display?.life!==life||display?.warning!==scale||shapes.some(s=>s.life!==life||s.warning!==scale))errors.push([id,lv,scale]);
   n+=shapes.length;
   for(const s of shapes)s.destroy();
  }
 }
 return {n,errors,ok:!errors.length&&n>50};
})]);
await suite(process.argv[2]?cases.filter(([n])=>n.includes(process.argv[2])):cases);
