// The real tracker runs in post-update. Use isolated in-memory store data.
import {V,part,room,run,suite,tick,round} from '../flight45/common.mjs';
import {store,installStickers} from '../../../src/systems/stickers.js';
const cases=[];
function visit(parts,body){
 return run(parts,(w,p,c)=>{
  const s=store();s.reset();
  const t=installStickers(c),awards=[];
  w.events.on('sticker',event=>awards.push(event.id));
  try{return body({w,p,c,s,t,awards})}finally{s.flush()}
 });
}
const swim=[part('p','start',[0,-.8,-4.2]),
 part('a','gravity_field',[0,-5,-4],{direction:'down'},[1.5,1,.66]),
 part('b','gravity_field',[0,-5,6],{direction:'right',priority:2},[1.5,1,1.02]),
 part('w1','water',[0,-3,-4],{},[1.5,6,2.01]),
 part('w2','water',[3,0,6],{$motion:{kind:'spin',axis:'z',phase:.25,period:6,channel:'hold'}},[1.5,6,3.01])];
for(const hz of [30,60,120])cases.push(['swimming across gravity '+hz,()=>visit(swim,({w,p,s,t})=>{
 let wet=0,turn=false;
 w.input.simulateKey('KeyW',true);
 for(let i=0;i<hz*2.5;i++){
  tick(w,1,hz);if(p.isSwimming)wet++;
  if(p.gravityFrame?.field?.id==='b'){turn=true;w.input.simulateKey('KeyW',false)}
 }
 const max=s.data.stats.maxAir10??0;
 return {wet,turn,max,ok:turn&&wet>=hz*2.5-1&&!s.has('air_2')&&t.sess.air===0&&max<=1};
})]);
for(const face of ['down','front','right'])cases.push(['traverse '+face,()=>{
 const {parts,at,q}=room(face);
 return visit(parts,({w,p,s})=>{
  tick(w,68);
  const before=s.data.stats.dist||0,origin=p.pos.clone(),axis=new V(0,0,1).applyQuaternion(q);
  w.input.simulateKey('KeyW',true);tick(w,77);
  const walk=p.pos.clone().sub(origin).dot(axis),credited=(s.data.stats.dist||0)-before;
  return {walk:round(walk),credited:round(credited),ok:p.grounded&&walk>3&&Math.abs(walk-credited)<.02};
 });
}]);
cases.push(['supported and restrained states',()=>visit(room('right').parts,({w,p,t,s})=>{
 tick(w,25);let errors=[];
 // Controlled state matrix, no claim of playing through each move.
 p.grounded=false;
 for(const state of ['held','mounted','wallslide','wallrun','wallcrawl','poster','ceilwalk','ledge','climb','bars','rope','ladder','net','pole','polePerch','climbUp','swim','spark','swing']){
  p.state=state;t.sys.update(.05);if(t.sess.air>0)errors.push(state);
 }
 p.state='fall';t.sys.update(.25);const active=t.sess.air;
 p.dead=true;t.sys.update(.5);const dead=t.sess.air;
 return {errors,active,dead,ok:!errors.length&&active===.25&&!dead&&!s.has('air_2')};
})]);
cases.push(['pivot at rest',()=>{
 const {parts}=room('down');
 Object.assign(parts[1].props,{signal:'turn',override:'right'});
 return visit(parts,({w,p,s})=>{
  tick(w,50);const prev=s.data.stats.dist||0;w.signals.set('turn',true);tick(w);
  const moved=(s.data.stats.dist||0)-prev;
  return {moved:round(moved),ok:p.gravityFrame?.field?.id==='field'&&moved<.01};
 });
}]);
cases.push(['real fall earns once',()=>visit([part('p','start',[0,60,0]),part('ground','block',[0,-1,0],{},[5,1,5])],({w,p,s,t,awards})=>{
 tick(w,370);
 const max=s.data.stats.maxAir10??0,n=awards.filter(v=>v==='air_2').length;
 return {max,n,landed:p.grounded,ok:max>=20&&n===1&&s.has('air_2')&&p.grounded&&!t.sess.air};
})]);
await suite(cases);
