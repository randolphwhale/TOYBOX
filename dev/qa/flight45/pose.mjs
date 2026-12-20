// Compare both part-placement helpers against live geometry, then move
// real bodies onto turned plates. No renderer matrix from the helper is
// used to construct the expected points.
import {V,run,room,part,tick,suite,round} from './common.mjs';
import {toLocal,toWorld} from '../../../src/parts/mech_util.js';
import {toWorld as scene} from '../../../src/gfx/partkit.js';
const cases=[];
for(const axis of ['x','z',[.6,.7,-.1]])for(const yaw of [0,47])for(const follow of [false,true]){
 cases.push(['tilt '+axis+' yaw '+yaw+(follow?' group':' solo'),()=> {
  const motion={kind:'spin',axis,period:2.4,rigid:follow};
  const parts=[
   part('p','start',[-8,.03,-8]),part('floor','block',[-8,-1,-8],{},[2,1,2]),
   part('deck','logic_pressure_plate',[10,5,4],{$group:'A',...(!follow&&{$motion:motion})},[2,.45,1.3],yaw),
  ];
  if(follow)parts.push(part('base','block',[8,3,2],{$group:'A',$motion:motion},[1,2,3],17));
  return run(parts,(w,p)=>{
   const e=w.byId.get('deck'),sample=new V(.6,.18,-.48);
   let error=0,render=0,back=0;
   for(let i=0;i<25;i++){
    tick(w,12);
    const visible=e._motionTilt.localToWorld(sample.clone());
    error=Math.max(error,toWorld(e,sample).distanceTo(visible));
    render=Math.max(render,scene(e,...sample.toArray()).distanceTo(visible));
    back=Math.max(back,toLocal(e,visible).distanceTo(sample));
   }
   return {error:round(error),render:round(render),back:round(back),ok:Math.max(error,render,back)<1e-5};
  });
 }]);
}
for(const dir of ['down','right','up','front'])for(const who of ['player','items','settled','enemies']){
 cases.push([who+' '+dir,()=>{
  const {parts,at}=room(dir),plate=who==='items'||who==='settled'?'logic_item_plate':'logic_pressure_plate';
  const motion={kind:'spin',axis:dir==='front'?'x':'z',phase:{down:0,right:.25,up:.5,front:.75}[dir],period:36000};
  Object.assign(parts[1].props,{enemies:true});
  parts.push(part('plate',plate,at(0,-.09,0).toArray(),{$motion:motion,who:who==='settled'?'items':who,out:'P',settled:who==='settled'}));
  // The target is 0.9 m from the centre along the visible side, which
  // can put it outside the old world-height band on a wall.
  const spot=at(dir==='front'?0:.91,.1,dir==='front'?.91:0).toArray();
  if(who==='player')parts[0].pos=spot;
  else {
   parts[0].pos=at(-6,.08,0).toArray();
   parts.push(part('weight',who==='enemies'?'tinker_dummy':'base_crate',spot,{localGravity:true}));
  }
  return run(parts,(w,p)=>{
   tick(w,48);
   const e=w.byId.get('plate'),body=w.byId.get('weight')||p;
   const sample=e._motionTilt.worldToLocal(body.pos.clone());
   const actual=!!w.signals.get('P');
   const supported=(body.body?.groundCollider||body.groundCollider)?.owner===e;
   if(body===p)p.teleport(at(-5,.08,0));
   else {body.pos.copy(at(4,.12,0));body.body?.vel?.set(0,0,0)}
   tick(w,24);
   const released=!w.signals.get('P');
   return {actual,supported,released,y:round(sample.y),ok:actual&&released&&(who!=='settled'||supported)&&Math.abs(sample.y-.1)<.05};
  });
 }]);
}
await suite(cases);
