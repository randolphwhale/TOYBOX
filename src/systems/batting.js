// Ordinary swings, custom sports moves and charged drives share one contact
// test. The actor query expresses positions and velocities in the player's
// current gravity frame, including a pitch that crossed between fields.
import {Vector3} from 'three';
import {MASK} from '../core/constants.js';
import {bodyPoint} from '../play/actorFrame.js';
import {getAim} from './aim.js';

const canReturn=e=>{
  if(!e.isProjectile||!e.body?.vel||e._done||e.dead||e.dying||e.inactive||e.alive===false||e._act===2)return false;
  if(e.fromPlayer||e.fromPlayerShot||e.stuckT>0||e._lodged||e._cbPath?.length)return false;
  return e.reflectable!==false&&e.rec?.reflectable!==false;
};
const friendly=(e,p)=>e===p||e?.isPlayer||e==='player'||e?._borrowed||e?.ctrl?._borrowed;

function openLane(ctx,origin,dir,length){
  if(length<.04)return true;
  return !ctx.world.raycast(origin,dir,length-.01,MASK.SOLID,{skipOneWay:true});
}
function outgoing(ctx,p,shot,at,speed,mode,aimed){
  const dir=new Vector3();
  if(mode==='spike')return dir.set(Math.sin(p.yaw)*.4,-1,Math.cos(p.yaw)*.4).setLength(speed);
  const source=shot.owner?.pos?shot.owner:shot.spawner;
  const aim=getAim(ctx);
  let target;
  if(aimed){
    const trace=aim.trace({max:32});
    // A wall or target between the eye and the ball must not turn the
    // redirected shot back through the wielder.
    if(dir.subVectors(trace.point,at).dot(trace.camDir)<.05)return dir.copy(trace.camDir).multiplyScalar(speed);
    target=trace.point;
  }else if(mode==='drive'){
    return dir.set(Math.sin(p.yaw),.15,Math.cos(p.yaw)).setLength(speed);
  }else if(source?.pos&&!source.dead&&source.alive!==false){
    target=bodyPoint(ctx,source,Math.min(.8,(source.body?.height??1.6)*.5),new Vector3());
  }
  if(!target||target.distanceToSquared(at)<1e-6)return dir.copy(shot.body.vel).negate().setLength(speed);
  const g=ctx.worldRef?.gravity;
  const gravity=g&&shot.gravityFrame?.orbit?g.shotGravity(shot):shot.rec?.gravity??shot.gravity??0;
  aim.shotDir(at,target,speed,gravity,dir);
  return dir.multiplyScalar(speed);
}

export function batContact(p,ctx,rec,options={}){
  const {mode='tap',power=1,range=1.9,arcDeg=120}=options;
  const drive=mode!=='tap',lo=p.loadout;
  const gain=options.gain??(drive?1.3*power:rec?.returnGain??1.2);
  const origin=bodyPoint(ctx,p,Math.min(1,p.body?.height*.62||1),new Vector3());
  const shots=ctx.world.entitiesInRadius(origin,range+1,canReturn);
  if(!shots.length)return 0;
  const x=Math.sin(p.yaw),z=Math.cos(p.yaw),cos=Math.cos(Math.min(360,arcDeg)*Math.PI/360);
  const d=new Vector3(),center=new Vector3();
  const aimed=lo?.aiming||drive&&lo?.famInfo?.(rec)?.archetype==='racket';
  let n=0;
  for(const shot of shots){
    if(options.only&&!options.only(shot))continue;
    if(friendly(shot.owner,p)||friendly(shot.spawner,p))continue;
    bodyPoint(ctx,shot,shot.rec?.radius??(shot.body.height??0)*.5,center);
    const length=d.subVectors(center,origin).length(),vel=shot.body.vel;
    if(length>range||length<.001||d.dot(vel)>=0||d.x*x+d.z*z<cos*Math.hypot(d.x,d.z))continue;
    if(!openLane(ctx,origin,d.divideScalar(length),length))continue;
    const speed=Math.max(drive?14:8,vel.length())*gain;
    const out=outgoing(ctx,p,shot,center,speed,mode,aimed);
    if(!ctx.combat.reflect(shot,p,out))continue;
    n++;
    if(drive){
      shot.life=Math.max(shot.life,2);
      const damage=shot.hitOverride?.damage??shot.rec?.hit?.damage??1;
      shot.hitOverride={...shot.hitOverride,...lo._famHitExtra(rec),damage:damage*1.5*power};
    }
    if(rec&&lo?._fx?.(rec)?.batPierce)shot.pierceLeft=99;
    ctx.particles?.burst('star',center.clone(),{count:6,color:rec?.color??0xffd23f});
  }
  if(n){
    ctx.combat.emit?.('batted',{weapon:rec?.id??null,n,mode});
    rec?.onBatted?.(p,ctx,n);
  }
  return n;
}
