// Pause Frame should suspend a projectile's entire motion clock. In
// particular the last effect tick cannot zero its velocity after release.
import {V,room,run,suite,tick,round,arr,ups} from '../flight45/common.mjs';
import {getSpell} from '../../../src/systems/api.js';
import {localPoint,scenePoint} from '../../../src/play/spellSpace.js';
const cases=[],id='cb_pause_frame';
const key=w=>{w.input.simulateKey('KeyF',true);tick(w,5);w.input.simulateKey('KeyF',false);tick(w)};
function bubble(c){
 let m;
 c.root.traverse(o=>{if(o.material?.color?.getHex()===0xe0c070&&o.geometry?.parameters?.radius===4)m=o});
 return m;
}
function probe(face,end,hz){
 const {parts,at,up,q}=room(face),settings={killY:-160,startSpells:[id]};
 const changed=end==='change';
 if(changed)Object.assign(parts[1].props,{signal:'change',override:face==='down'?'right':'down'});
 return run(parts,(w,p,c)=>{
  tick(w,40);
  const point=at(0,0,6),ray=c.combat.aimRay;
  if(end==='native')c.combat.aimRay=function(...args){
   const result=ray.apply(c.combat,args),t=result?.point;
   if(t){
    const length=Math.hypot(t.x-p.pos.x,t.z-p.pos.z);
    if(length>2&&length<18)point.copy(scenePoint(c,t));
   }
   return result;
  };
  const cast=()=>w.gravity.run(p,()=>getSpell(id).cast(p,c,{point:localPoint(c,point)},1),true);
  if(end==='native')key(w);else cast();
  c.combat.aimRay=ray;
  const m=bubble(c),expected=point.clone().addScaledVector(up,.5);
  if(!m)return {cast:c.spells.lastCast?.id,ok:false};
  const seen=m.getWorldPosition(new V());
  let disposals=0,disposed=0;
  m.material.addEventListener('dispose',()=>disposals++);
  m.geometry.addEventListener('dispose',()=>disposed++);
  const v=new V(.8,0,-2.2).applyQuaternion(q);
  const shoot=(at,gravity=0)=>w.spawn('base_laser',{pos:at.toArray(),vel:v.toArray(),props:{flightGravity:gravity,flightLife:10}});
  const offset=(x,y)=>point.clone().add(new V(x,y,0).applyQuaternion(q));
  const shot=shoot(offset(.2,1.2)),arc=shoot(offset(-1,1.6),14),free=shoot(offset(6,1.2));
  tick(w,4);
  const centre=e=>e.center(new V());
  const grab=centre(shot),saved=centre(arc),ref=centre(free),age=shot.age,life=shot.life;
  let max=0,arcMax=0,mesh=0,observed=0;
  const held=n=>{
   for(let j=0;j<n;j++){
    tick(w,1,hz);
    observed++;
    max=Math.max(max,grab.distanceTo(centre(shot)));
    arcMax=Math.max(arcMax,saved.distanceTo(centre(arc)));
    mesh=Math.max(mesh,m.getWorldPosition(new V()).distanceTo(expected));
   }
  };
  held(Math.ceil(.35*hz));
  if(changed)w.signals.set('change',true);
  if(end==='stack')cast();
  held(Math.ceil(.25*hz));
  const naturally=end==='natural'||end==='stack'||end==='native';
  if(naturally)held(Math.round((end==='stack'?2.52:2.15)*hz));
  const clock=Math.max(Math.abs(shot.life-life),Math.abs(shot.age-age));
  const outside=centre(free).distanceTo(ref);
  if(naturally)tick(w,Math.ceil(.45*hz),hz);
  else if(end==='restart')w.restart();
  else if(end==='dispose')w.dispose();
  else {c.spells.clearEffects();tick(w,2)}
  const gone=end==='restart'||end==='dispose';
  const speed=shot.body.vel.distanceTo(v),moved=centre(shot).distanceTo(grab);
  const clean=!shot._spellPause&&!arc._spellPause&&!bubble(c)&&disposed===1&&disposals===1;
  return {seen:arr(seen),observed,max:round(max),arcMax:round(arcMax),mesh:round(mesh),clock:round(clock),outside:round(outside),
   speed:round(speed),moved:round(moved),clean,disposals,disposed,ok:clean&&max<.001&&arcMax<.001&&clock<.001&&mesh<.001&&outside>.5&&
    (gone||shot.alive&&speed<.001&&moved>.015)};
 },{settings});
}
for(const face of Object.keys(ups))for(const end of ['native','change'])cases.push([face+' '+end,()=>probe(face,end,60)]);
for(const hz of [30,60,120])for(const end of ['natural','stack'])cases.push(['right '+end+' '+hz,()=>probe('right',end,hz)]);
for(const end of ['clear','restart','dispose'])cases.push(['front '+end,()=>probe('front',end,60)]);
const selected=process.argv[2]?cases.filter(([n])=>n.includes(process.argv[2])):cases;
if(!selected.length)throw Error('No pause cases matched');
await suite(selected);
