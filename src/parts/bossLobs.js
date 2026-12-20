import {getProjectile} from '../systems/api.js';
import {arenaPoint,clearBossShots,floorMark,impactRing,lobVelocity} from './bossPath.js';

// Mark the actual splash area before the projectile leaves the hand.
// The duration fixes the arc. The registered speed supplies the scale
// for combat.fire so the pose and collision simulation agree.
export function markedLob(owner,id,from,point,{time,radius,color=0xff6140,mark}={}){
  const rec=getProjectile(id);
  if(!rec?.speed)return null;
  mark??=floorMark(owner,point.clone());
  const site=arenaPoint(owner,mark);
  time??=Math.min(1.44,Math.max(.76,Math.sqrt(from.distanceTo(site)/10)));
  radius??=rec.splash||rec.radius;
  const v=lobVelocity(owner,rec,from,mark,time);
  const shot=owner.ctx.combat?.fire?.(id,{
    from,dir:v.clone().normalize(),owner,speedMul:v.length()/rec.speed
  });
  if(!shot)return null;
  const entries=owner.bombs??=[];
  let entry=entries.find(x=>!x.shot&&x.color===color);
  if(!entry){
    entry={ring:impactRing(owner,color),color};entries.push(entry);
  }
  Object.assign(entry,{mark,shot,radius});
  entry.ring.draw(site,radius,.8,mark.deck?mark.rotation:null);
  return shot;
}

// A reflected shot belongs to its new owner and no longer threatens
// the original landing circle. Reuse the inactive markers next turn.
export function trackLobs(owner,clear=false,team){
  if(clear)clearBossShots(owner,team);
  for(const x of owner.bombs||[]){
    if(!x.shot)continue;
    if(clear||x.shot.alive===false||x.shot.dead||x.shot.owner!==owner||x.shot.fromPlayer){
      x.shot=x.mark=null;x.ring.hide();
    }else x.ring.draw(arenaPoint(owner,x.mark),x.radius,.725+.258*Math.sin(owner.t*12),x.mark.deck?x.mark.rotation:null);
  }
}
