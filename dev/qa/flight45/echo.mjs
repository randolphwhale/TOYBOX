// Hold Action in room B after leaving a trace in room A. Check the same
// moving replay against its mesh and a first-hit scene collision query.
import {V,Q,run,room,part,tick,suite,round} from './common.mjs';
const cases=[],Y=new V(0,1,0);
function echo(src,dst,who=null,ride=false){
 const A=room(src),B=room(dst),{parts,at}=A,delta=new V(0,0,26);
 parts[1].scale[2]=1.7;
 for(const b of B.parts.slice(1)){
  b.pos[2]+=delta.z;b.id+='2';
  if(b.type==='gravity_field'){b.scale[2]=1.7;b.props.group='B'}
  parts.push(b);
 }
 if(who){
  parts.push(part('plate','logic_pressure_plate',at(0,-.1).toArray(),{out:'echo',who}));
  parts.push(part('item','logic_item_plate',at(0,-.1).toArray(),{out:'item',settled:false}));
 }
 parts.push(part('grant','suit_ticktock',at(0,.04).toArray()));
 return run(parts,(w,p,ctx)=>{
  const atB=(x=0)=>B.at(x,.02).add(delta);
  const warp=pos=>{p.teleport(pos);w.gravity.select(p,false,{keepFeet:true})};
  tick(w,114);
  const a=p.pos.clone();warp(atB());tick(w,32);
  const b=p.pos.clone(),vacant=!w.signals.get('echo');
  w.input.simulateKey('KeyE',true);tick(w,60);w.input.simulateKey('KeyE',false);tick(w,18);
  const replay=p.suitPropsOf('tt_echo')[0];
  const error=(pos,n)=>{
   const mesh=replay.mesh;
   const hit=ctx.world.raycast(pos.clone().addScaledVector(n,1.9),n.clone().negate(),.75);
   if(hit?.collider.owner!==replay)return Infinity;
   return Math.max(replay.pos.distanceTo(pos),mesh.getWorldPosition(new V()).distanceTo(pos),
    Y.clone().applyQuaternion(mesh.getWorldQuaternion(new Q())).angleTo(n),
    hit.point.distanceTo(pos.clone().addScaledVector(n,1.5)));
  };
  const source=error(a,A.up),pressed=!!w.signals.get('echo'),item=!!w.signals.get('item');
  const count=replay.colliders.length;
  if(ride){
   warp(a.clone().addScaledVector(A.up,1.85));tick(w,30);
   const gap=p.pos.distanceTo(a.clone().addScaledVector(A.up,1.5));
   const standing=p.grounded&&p.groundCollider?.owner===replay;
   return {source:round(source),gap:round(gap),standing,count,ok:source<1e-4&&gap<.02&&standing&&count===1};
  }
  warp(atB(-4));
  let flight=0;
  for(let i=0;i<112;i++){tick(w);flight=Math.max(flight,replay.colliders[0].vel?.length()||0)}
  const dest=error(b,B.up),released=!w.signals.get('echo');
  tick(w,185);
  const gone=!replay.alive&&!replay.mesh.parent&&!replay.colliders.length&&!p.suitPropsOf('tt_echo').length;
  const ok=Math.max(source,dest)<1e-4&&count===1&&flight<35&&gone&&vacant&&!item&&pressed===(who==='anything')&&released;
  return {source:round(source),dest:round(dest),count,flight:round(flight),vacant,pressed,item,released,gone,ok};
 });
}
for(const [a,b] of [['right','down'],['down','right'],['up','front'],['front','up']]){
 for(const ride of [false,true])cases.push([[a,b,ride?'ride':'path'].join(' '),()=>echo(a,b,null,ride)]);
}
for(const who of ['anything','player','enemies','items'])cases.push(['echo plate '+who,()=>echo('down','right',who)]);
for(const who of ['anything','player'])cases.push(['twin plate '+who,()=>{
 const {parts,at}=room('down');
 parts.push(part('twin','suit_twinling',at(0,.04).toArray()));
 parts.push(part('plate','logic_pressure_plate',at(0,-.1,2.4).toArray(),{out:'here',who}));
 return run(parts,(w,p)=>{
  tick(w,42);
  const tw=p.suitPropsOf('twin')[0],gap=tw.pos.distanceTo(at(0,0,2.4)),pressed=!!w.signals.get('here');
  p.takeSuit();tick(w,14);
  const released=!w.signals.get('here');
  return {gap:round(gap),pressed,released,ok:gap<.02&&pressed===(who==='anything')&&released};
 });
}]);
await suite(cases);
