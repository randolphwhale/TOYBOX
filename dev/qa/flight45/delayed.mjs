// Delayed magic uses the frame at launch, or the owner's current axes
// when following the player. Inspect actual spawns and pickup movement.
import {V,Q,part,room,run,tick,suite,round,ups} from './common.mjs';
const cases=[],Y=new V(0,1,0);
for(const dir of ['down','right','up','front']){
 for(const id of ['star_rain','summon_sprite','treasure_magnet']){
  cases.push([dir+' '+id,()=>{
   const {parts,q,at}=room(dir),turn=dir==='front'?'right':'front';
   Object.assign(parts[1].props,{signal:'turn',override:turn});
   parts.push(part('grant','spell_'+id,at(0,.04).toArray()));
   if(id==='treasure_magnet'){
    parts.push(part('coin','coin',at(0,.3,5).toArray()),part('goal','goal_star',at(1,.15,5).toArray()),
     part('card','spell_heal',at(-2,.2,5).toArray(),{takeWhen:'display only'}),
     part('locked','spell_blink',at(2,.2,4).toArray(),{collectSignal:'open'}));
   }
   return run(parts,(w,p,ctx)=>{
    tick(w,35);
    const mana=ctx.spells.mana,start=p.pos.clone(),born=[],bursts=[];
    w.events.on('entitySpawned',e=>{
     if(e.part.type==='magic_star_drop'){
      const axis=Y.clone().applyQuaternion(e.gravityFrame?.q||new Q());
      born.push({pos:e.pos.clone().addScaledVector(axis,e.body.height/2),dir:e.body.vel.clone().normalize()});
     }else if(e.part.type==='magic_helper_sprite')born.push(e);
    });
    const burst=ctx.particles.burst;
    ctx.particles.burst=function(k,v,o){
     if(k==='ring'&&o?.color===0xffe36b)bursts.push(v.clone());
     return burst.call(this,k,v,o);
    };
    const atCard=id==='treasure_magnet'?['card','locked','goal'].map(k=>{
     const e=w.byId.get(k);return [e,e.pos.clone()];
    }):[];
    w.input.simulateKey('KeyF',true);tick(w,5);w.input.simulateKey('KeyF',false);tick(w);
    if(ctx.spells.mana>=mana-5)throw Error('Cast failed');
    if(id==='treasure_magnet'){
     const c=w.byId.get('coin'),initial=c.pos.clone(),chest=start.clone().addScaledVector(Y.clone().applyQuaternion(q),.6);
     tick(w,15);
     const move=c.pos.clone().sub(initial),toward=move.clone().normalize().dot(chest.clone().sub(initial).normalize());
     tick(w,49);
     const shifted=Math.max(...atCard.map(([e,v])=>e.pos.distanceTo(v)));
     const coins=w.game.coins,deck=ctx.spells.deck.length;
     return {toward:round(toward),coins,shifted:round(shifted),deck,ok:toward>.999&&coins===1&&shifted<1e-4&&deck===1};
    }
    w.signals.set('turn',true);p.hold('stationary',{hide:false});
    tick(w,id==='summon_sprite'?120:80);
    if(id==='star_rain'){
     const center=new V(1.5,13,6).applyQuaternion(q).add(start);
     const direction=new V(-.12,-1,0).normalize().applyQuaternion(q),up=Y.clone().applyQuaternion(q);
     let height=0,radius=0,angle=0;
     for(const s of born){
      height=Math.max(height,Math.abs(s.pos.clone().sub(center).dot(up)));
      radius=Math.max(radius,s.pos.distanceTo(center));
      angle=Math.max(angle,s.dir.angleTo(direction));
     }
     return {count:born.length,height:round(height),radius:round(radius),angle:round(angle),
      ok:born.length===7&&Math.max(height,angle)<1e-4&&radius<=4.3001};
    }
    const e=born[0],up=new V(...ups[turn]);
    const gap=bursts[0]?.distanceTo(new V(1,2,0).applyQuaternion(q).add(start))??Infinity;
    const angle=Y.clone().applyQuaternion(e.object3D.getWorldQuaternion(new Q())).angleTo(up);
    const offset=e.pos.clone().sub(p.pos),height=offset.dot(up),radius=offset.projectOnPlane(up).length();
    const counted=ctx.spells.summons===1;
    w.despawn(e);tick(w,2);
    const released=ctx.spells.summons===0;
    return {gap:round(gap),angle:round(angle),height:round(height),radius:round(radius),counted,released,
     ok:gap<1e-4&&angle<1e-4&&height>1.65&&height<2.15&&Math.abs(radius-1.4)<.08&&counted&&released};
   });
  }]);
 }
}
await suite(cases);
