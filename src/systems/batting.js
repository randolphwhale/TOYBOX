// Ordinary swings, custom sports moves and charged drives share one contact
// test. The actor query expresses positions and velocities in the player's
// current gravity frame, including a pitch that crossed between fields.
import {Vector3} from 'three';
import {MASK} from '../core/constants.js';
import {bodyPoint,fromBody} from '../play/actorFrame.js';
import {getAim} from './aim.js';

const canReturn=e=>{
  if(!e.isProjectile||!e.body?.vel||e._done||e.dead||e.dying||e.inactive||e.alive===false||e._act===2)return false;
  if(e.fromPlayer||e.fromPlayerShot||e.stuckT>0||e._lodged||e._cbPath?.length)return false;
  return e.reflectable!==false&&e.rec?.reflectable!==false;
};
const friendly=(e,p)=>e===p||e?.isPlayer||e==='player'||e?.isPal||e?.isCompanion||e?.friendly||e?.team==='player'||e?._borrowed||e?.ctrl?._borrowed;

export function batWindow(rec,step,t){
  const pad=rec.batWindow??0;
  return t>=step.active[0]-pad-1e-6&&t<=step.active[1]+pad+1e-6;
}

function openLane(ctx,origin,dir,length){
  if(length<.04)return true;
  return !ctx.world.raycast(origin,dir,length-.01,MASK.SOLID,{skipOneWay:true});
}
// Estimate a contact only while the next tap is available. The guide never
// takes ownership or extends a swing. New steering, gravity or a bounce can
// change the prediction between updates, so resample an inbound pitch.
const origin=new Vector3(),offset=new Vector3(),flight=new Vector3(),drop=new Vector3(),trial=new Vector3();
function prediction(lo,rec,step){
  const p=lo.player,ctx=lo.ctx;
  bodyPoint(ctx,p,Math.min(1,p.body?.height*.62||1),origin);
  const shots=ctx.world.entitiesInRadius(origin,17,canReturn);
  if(!shots.length)return '';
  const range=rec.returnReach??step.range,arc=rec.returnArc??step.arcDeg;
  const x=Math.sin(p.yaw),z=Math.cos(p.yaw),cos=Math.cos(arc*Math.PI/360);
  const pad=rec.batWindow??0,start=Math.max(0,step.active[0]-pad),end=Math.min(step.time,step.active[1]+pad);
  const g=ctx.worldRef?.gravity;
  let seen=false;
  for(const s of shots){
    if(friendly(s.owner,p)||friendly(s.spawner,p)||s.model?.visible===false)continue;
    bodyPoint(ctx,s,s.rec?.radius??(s.body.height??0)*.5,offset).sub(origin);
    const speed=s.body.vel;
    if(offset.dot(speed)>=0)continue;
    flight.copy(speed).sub(p.vel);
    const grav=g&&s.gravityFrame?.orbit?g.shotGravity(s):s.rec?.gravity??s.gravity??0;
    fromBody(ctx,s,drop.set(0,-grav*(ctx.gravityScale??1),0));
    if(offset.length()>range+flight.length()*(end+.37)+Math.abs(grav)*.24)continue;
    for(let i=0;i<=Math.ceil((end+.37)*60);i++){
      const t=i/60;
      trial.copy(offset).addScaledVector(flight,t).addScaledVector(drop,.5*t*t);
      if(trial.dot(speed)+t*trial.dot(drop)>=0)break;
      if(trial.lengthSq()>range*range||trial.x*x+trial.z*z<cos*Math.hypot(trial.x,trial.z))continue;
      if((i===0&&rec.returnImmediate)||t+1e-6>=start){
        const length=offset.length();
        if(!openLane(ctx,origin,offset.divideScalar(length),length))break;
        if(t<=end+1e-6)return 'swing';
        seen=true;break;
      }
    }
  }
  return seen?'incoming':'';
}
export function batGuide(lo,rec){
  const now=lo.ctx.time||0;
  if(now<lo._batNotice)return 'returned';
  if(rec.batGuide===false||lo.swing||lo.cd>0||lo.holding||lo._useHold||!lo.player.grounded)return '';
  if(now<lo._batCheck)return lo.batCue;
  const step=rec.combo[rec.onUse?lo._useI%rec.combo.length:lo.comboT>.45?0:lo.comboI]??rec.combo[0];
  const next=step?prediction(lo,rec,step):'';
  lo._batCheck=now+(next ? .016 : .04);
  return next;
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
  const drive=mode==='drive'||mode==='spike',lo=p.loadout;
  const gain=(options.gain??(drive?1.3*power:rec?.returnGain??1.2))*(rec?.batSpeed??1);
  const origin=bodyPoint(ctx,p,Math.min(1,p.body?.height*.62||1),new Vector3());
  const shots=ctx.world.entitiesInRadius(origin,range+1,canReturn);
  if(!shots.length)return 0;
  const x=Math.sin(p.yaw),z=Math.cos(p.yaw),cos=Math.cos(Math.min(360,arcDeg)*Math.PI/360);
  const d=new Vector3(),center=new Vector3();
  const force=rec?.batDirection;
  const aimed=force==='crosshair'||(force!=='thrower'&&(options.aimed||lo?._batSteer||lo?.aiming||drive&&lo?.famInfo?.(rec)?.archetype==='racket'));
  let n=0;
  for(const shot of shots){
    if(options.only&&!options.only(shot))continue;
    if(friendly(shot.owner,p)||friendly(shot.spawner,p))continue;
    bodyPoint(ctx,shot,shot.rec?.radius??(shot.body.height??0)*.5,center);
    const length=d.subVectors(center,origin).length(),vel=shot.body.vel;
    if(length>range||length<.001||d.dot(vel)>=0||d.x*x+d.z*z<cos*Math.hypot(d.x,d.z))continue;
    if(!openLane(ctx,origin,d.divideScalar(length),length))continue;
    const speed=Math.max(drive?14:8,vel.length())*gain;
    const out=outgoing(ctx,p,shot,center,speed,force==='thrower'&&mode==='drive'?'tap':mode,aimed);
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
    if(lo){lo.batCue='returned';lo._batNotice=ctx.time+.36;}
    ctx.combat.emit?.('batted',{weapon:rec?.id??null,n,mode});
    if(rec?.batSignal)ctx.signals.pulse(rec.batSignal);
    rec?.onBatted?.(p,ctx,n);
  }
  return n;
}
