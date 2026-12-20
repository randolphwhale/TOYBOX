// Two overlapping attacks can share a support and a footprint without
// sharing a lifetime. A transformed or spread attack must remain removable.
import {part,room,run,tick,suite} from './common.mjs';
const cases=[];
for(const dir of ['down','right','up']){
 for(const kind of ['puddle','flame'])cases.push([dir+' '+kind,()=>{
  const {parts,at}=room(dir),site=at(3,.01,0);
  parts.push(part('placed','cb_surface',site.toArray(),{kind,regrow:false}));
  return run(parts,(w,p,ctx)=>{
   tick(w,8);
   const el=ctx.elements,placed=w.byId.get('placed'),a={},b={};
   const create=from=>w.gravity.run(p,()=>{
    const local=site.clone();
    if(p.gravityFrame)local.applyQuaternion(p.gravityFrame.inv);
    return el.surface(local,1,kind,8,{from});
   });
   const puzzle=placed.made;
   const player=create(),first=create(a),second=create(b),same=create(a);
   const distinct=new Set([puzzle,player,first,second]).size===4;
   const merged=same===first&&first.r>1&&player.r===1&&second.r===1;
   const remove=()=>{for(const s of [...el.surfaces()])if(s.from===a)el._removeSurface(s)};
   if(kind==='puddle'){
    w.gravity.run(p,()=>el.react(first,'shock'));
    tick(w,18);
   }else w.gravity.run(p,()=>el.react(first,'wind'));
   const transformed=el.surfaces().filter(s=>s.from===a);
   const owned=kind==='flame'?transformed.length===2:transformed.length===1&&transformed[0].kind==='charged';
   if(kind==='puddle')tick(w,495);
   const drained=kind==='flame'||el.surfaces().some(s=>s.from===a&&s.kind==='puddle'&&!s.permanent);
   remove();
   const left=el.surfaces();
   const isolated=left.length===3&&[puzzle,player,second].every(s=>left.includes(s)&&!!s.mesh)&&second.from===b;
   return {distinct,merged,owned,drained,isolated,ok:distinct&&merged&&owned&&drained&&isolated};
  });
 }]);
}
await suite(cases);
