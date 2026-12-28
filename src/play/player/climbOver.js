// Hand-over-edge motion shared by plane grabs and pole caps. Both endpoints
// live in collider-local space so a moving ladder can meet a moving deck.
// Progress always means height in the animation, even on the way down.
import { Vector3 } from 'three';
import { clamp, angleApproach, wrapAngle } from '../../core/math.js';

const dir = [0, 0, 0], point = new Vector3(), probe = new Vector3();
const smooth = k => { k = clamp(k, 0, 1); return k*k*(3-2*k); };
// The enclosing footprint changes size as a tilted collider rotates.
// A point fixed to that footprint slides across the actual surface.
// Carry ledge contacts by the same material transform as a standing foot,
// including projection into the player's current gravity frame.
function carryPoint(c,p,dt) {
  if (!c._prev && !c.angVel && !c.vel?.lengthSq()) return true;
  c.pointDelta(p.x,p.y,p.z,dt,dir);
  const [x,y,z]=dir;
  if (!(x*x+y*y+z*z<=25)) return false;
  p.x+=x; p.y+=y; p.z+=z;
  return true;
}
// Ledge movement bypasses moveBody. Inspect the swept route before
// applying a mover's displacement. Ignore only the rim itself, which
// has already advanced to the end of the substep. The regular standing
// checks still test against it at the new grip and pull-up poses.
function clearCarry(pl,c,target,dt) {
  const dist=target.distanceTo(pl.pos);
  if(dist<1e-7)return true;
  if(dist>.38*pl.scale+dt*18)return false;
  const n=Math.max(1,Math.ceil(dist/Math.max(.04,.4*pl.radius)));
  const options={ignore:c,owner:pl,skin:.01,stepClear:.05};
  for(let j=1;j<=n;j++){
    probe.lerpVectors(pl.pos,target,j/n);
    if(!pl.ctx.world.canStand(probe,pl.radius,pl.height,options))return false;
  }
  return true;
}
export function followRim(pl,dt) {
  const L=pl.ledge,c=L.col;
  point.copy(pl.pos);
  if(!carryPoint(c,point,dt)||!clearCarry(pl,c,point,dt)||
     !carryPoint(c,L.from,dt)||!carryPoint(c,L.to,dt))return false;
  L.n.set(L.from.x-L.to.x,0,L.from.z-L.to.z);
  if(L.n.lengthSq()<.01*pl.scale*pl.scale)return false;
  L.n.normalize();L.y=L.to.y;pl.pos.copy(point);
  return true;
}
function pin(c, p, rim) {
  if(rim)return {c,rim,pos:p.clone()};
  c.toLocal(p.x, p.z, dir);
  return { c, u:dir[0], v:dir[1], y:p.y-c.maxY, pos:p.clone() };
}
function read(pin,dt) {
  const {c,u,v,y,pos} = pin;
  if (!c || c.removed || c.enabled === false) return false;
  if(pin.rim)return carryPoint(c,pos,dt);
  c.dirToWorld(u,v,dir);
  pos.set(c.cx+dir[0], c.maxY+y, c.cz+dir[1]);
  return true;
}
function sample(T, f, out) {
  const a = T.low.pos, b = T.high.pos;
  // Keep weight over the hands until the shoes clear the lip. A small
  // vertical arc peaks during the weight transfer, then settles onto it.
  const x = smooth((f-T.inset)/(1-T.inset)), y = Math.min(1,f/.625);
  const lift = smooth(y) + T.startSlope*y*(1-y)*(1-y);
  const arc = smooth((f-.22)/.405) * (1-smooth((f-.625)/.375));
  out.lerpVectors(a,b,x);
  out.y = a.y + (b.y-a.y)*lift + arc*T.arc;
  return out;
}

// Call from either end with the two *actual* poses. Refuse low ceilings,
// intervening rails, and the far side of a solid face before committing.
export function planOver(pl, C, low, high, deck, t, down=false, jump=false) {
  const pole = C.kind === 'pole', ledge = C.kind === 'ledge', rise = high.y-low.y, s = pl.scale;
  if (rise < .05*s || !deck || Math.hypot(high.x-low.x,high.z-low.z)>2.35*s) return null;
  const duration = ledge
    ? (jump ? t.vaultTime : t.climbTime)*clamp(rise/(t.ledgeHang*s),.96,1.28)
    : (pole ? t.poleOverTime : t.climbOverTime) * (jump ? .87 : 1) * clamp(rise/(1.55*s),.88,1.3);
  const T = {
    low:pin(C.collider, low, ledge), high:pin(deck, high, ledge), pole, down, duration, f:down ? 1 : 0,
    heading:ledge?Math.atan2(high.x-low.x,high.z-low.z):null,
    startSlope:clamp((down ? 0 : pl.vel.y)*duration*.625/rise,0,1),
    arc:(ledge ? .055 : jump ? .18 : pole ? .085 : .075)*s, inset:pole ? .58 : .535,
    jump, scale:s, oldDistance:low.distanceTo(high)
  };
  for (let i=0; i<=16; ++i) {
    sample(T,i/16,point);
    if (!pl._standRoom(point.x,point.y,point.z,C.collider)) return null;
  }
  return T;
}
export function beginOver(pl, C, T) {
  C.top = T;
  C.pull = null;
  C.slideV = 0;
  pl.setState('climbUp');
  pl._audio(T.jump ? 'jump' : 'kick', {pitch:T.down ? .95 : 1.28,volume:T.jump ? .46 : .24});
}
export function advanceOver(pl,T,dt) {
  if (!T || !read(T.low,dt) || !read(T.high,dt) || Math.abs(T.low.pos.distanceTo(T.high.pos)-T.oldDistance)>.65*T.scale)
    return false;
  T.f=clamp(T.f+(T.down ? -1 : 1)*dt/T.duration,0,1);
  const target=sample(T,T.f,point);
  // Movers can remove a platform or close a passage after the initial
  // clearance check. Return physics at the last free position.
  if (target.distanceToSquared(pl.pos)>(.38*T.scale+dt*18)**2 || !pl._standRoom(target.x,target.y,target.z))
    return false;
  if (T.low.rim&&T.low.c.moving&&!clearCarry(pl,T.low.c,target,dt)) return false;
  if(T.heading!=null){
    const a=T.low.pos,b=T.high.pos,heading=Math.atan2(b.x-a.x,b.z-a.z);
    pl.yaw+=wrapAngle(heading-T.heading);T.heading=heading;
  }
  pl.vel.subVectors(target,pl.pos).multiplyScalar(1/dt);
  pl.pos.copy(target);
  return true;
}
export function stepOver(pl, C, dt, input, w, t) {
  const T=C.top;
  if (!advanceOver(pl,T,dt)) return pl._letGo(0);
  if (T.pole && !T.down && pl.bufferT>0 && pl.moveEnabled('climbLeap')) T.jumpPending=true;
  const c=C.collider;
  if (T.pole) {
    if (c.angVel) C.theta += c.angVel*dt;
    C.normal.set(Math.sin(C.theta),0,Math.cos(C.theta));
  } else {
    c.dirToWorld(0,C.side,dir);
    C.normal.set(dir[0],0,dir[1]);
  }
  const toward=Math.atan2(-C.normal.x,-C.normal.z);
  pl.yaw=angleApproach(pl.yaw,toward,dt*13);
  if (T.down ? T.f>1e-6 : T.f<1-1e-6) return true;
  C.top=null;
  if (T.down) {
    C.y=pl.pos.y;
    pl.setState(C.kind);
    pl.vel.set(0,0,0);
    if (T.release) return pl._letGo();
    return true;
  }
  pl._audio('land',{pitch:1.3,volume:.22});
  if (T.pole) {
    pl.setState('polePerch');
    pl.vel.set(0,0,0);
    if (T.jumpPending) pl.bufferT=t.buffer;
    return true;
  }
  const g=pl._ground(pl.pos.x,pl.pos.z,pl.pos.y+.08,.17);
  if (!g || Math.abs(g.y-pl.pos.y)>.09 || (g.normal?.y ?? 1)<.7) return pl._letGo(0);
  pl.pos.y=g.y;
  pl._leaveClimb();
  pl.grounded=pl.body.grounded=true;
  pl.groundCollider=pl.body.groundCollider=g.collider;
  if (g.normal) pl.groundNormal.copy(g.normal);
  const speed=(input.move?.z || 0)>.25 ? t.vaultExit*w.mag : 0;
  pl.vel.set(-C.normal.x*speed,0,-C.normal.z*speed);
  pl.coyoteT=0; pl.sinceLand=0; pl.setState(speed ? 'run' : 'idle');
  pl._dust(3,1);
  return true;
}
