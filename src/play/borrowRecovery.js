// Release tests use the same local cylinder and projection as the player.
// A small host may have crawled into a space Pip cannot stand in.
import { MASK } from '../core/constants.js';

export const available = e => e && e.alive !== false && !e.dead && !e.dying && !e.inactive && !(e._respawnLeft > 0);

function clearance(h, e) {
  const {player:p, ctx:c} = h.w, col = c.world.collision || h.w.col;
  const origin = p.pos.clone(), r = p.radius, height = p.height;
  const probe = {pos:origin, radius:Math.min(e.body.radius,r), height:Math.min(e.body.height,height), owner:e, stepHeight:.05};
  const fit = q => col.canStand(q,r,height) && !col.overlapCylinder(q,r,height,MASK.HAZARD,{ignore:e}).some(c => c.flags.hazard);
  // Prefer the feet of the host. This keeps jumping puzzles, momentum on
  // moving platforms, and captures beside a ledge predictable.
  if (fit(origin)) return origin;
  // Inverted gravity can place a hovering host flush with the ceiling.
  // Keep the crown in place and extend the extra height down into free air.
  if (!e.body.grounded && e.body.height<height) {
    const q=origin.clone();
    q.y-=height-e.body.height;
    if (fit(q)) return q;
  }
  // Include nearby sockets for rideable forms and the lips of low tunnels.
  // Never move through a wall or across a gap to find a larger space.
  const step = Math.max(.45, r + .1);
  const distances = new Set([step, 2*step, Math.min(2.8,r+e.body.radius+.15)]);
  // The cheeks of a crusher, bridge or bank of seats can be much wider
  // than its combat cylinder. Leave outside that solid, without granting
  // every small creature a long-range hop through an obstacle.
  const own = col.overlapCylinder(origin,r,height,MASK.SOLID,{});
  for(const c of own)if(c.owner===e){
    distances.add(r+e.body.radius+.15);
    for (const k of ['x','z']) {
      const axis=k.toUpperCase();
      const d=Math.max(c['max'+axis]-origin[k],origin[k]-c['min'+axis]);
      if(Number.isFinite(d)&&d>0)distances.add(d+r+.12);
    }
  }
  for (const distance of [...distances].sort((a,b)=>a-b)) {
    for (let i=0;i<8;i++) {
      const angle = e.yaw + i*Math.PI/4, x = Math.sin(angle), z = Math.cos(angle);
      const q = origin.clone(); q.x += distance*x; q.z += distance*z;
      // In the current tangent frame the planet curves away under a
      // lateral hop. Check support at the depth of that curve but keep
      // the departing cylinder upright until gravity selects its new up.
      const radius=p.gravityFrame?.orbit?.r;
      const drop=radius&&distance<radius ? radius-Math.sqrt(radius*radius-distance*distance) : 0;
      const g = col.groundAt(q.x,q.z,origin.y+.33,.65+drop,{ignore:e});
      if (g && !g.collider?.flags?.hazard) q.y = drop ? Math.max(q.y,g.y) : g.y;
      else if (e.body.grounded) continue;
      if (!fit(q) || col.sweepBody(probe,x,z,distance,{ignore:e})) continue;
      return q;
    }
  }
  return null;
}

// With a controller on the stack the hero is already in its tangent space.
// On a voluntary exit the caller is in world space instead.
export function releasePoint(h,e) {
  const {gravity:g,player:p} = h.w;
  if (!p.gravityFrame || g.inFrame) return clearance(h,e);
  let q;
  g.run(p,()=>{q=clearance(h,e)});
  return q?.applyQuaternion(p.gravityFrame.q);
}

// A mine will explode again on touch. When a free landing is visible,
// let the dismount carry the hero clear of it before it rearms.
export function dismountVelocity(h,e){
  const {player:p,gravity:g}=h.w, out=p.vel.clone().set(0,12,0);
  const plan=()=>{
    if(e.part.type!=='star_mag_mine'&&e.part.type!=='tide_bobber_mine')return;
    const col=h.w.ctx.world.collision||h.w.col;
    for(const turn of [0,.5,-.5,1]){
      const yaw=e.yaw+turn*Math.PI,x=Math.sin(yaw),z=Math.cos(yaw);
      const q=p.pos.clone();q.x+=x*2.5;q.z+=z*2.5;
      const b={pos:p.pos,radius:p.radius,height:p.height,owner:p,stepHeight:.05};
      if(col.sweepBody(b,x,z,2.5,{ignore:e}))continue;
      const floor=col.groundAt(q.x,q.z,q.y+.38,2.5,{ignore:e});
      if(!floor||floor.collider?.flags?.hazard)continue;
      q.y=floor.y;
      if(!col.canStand(q,p.radius,p.height))continue;
      if(col.overlapCylinder(q,p.radius,p.height,MASK.HAZARD,{ignore:e}).some(c=>c.flags.hazard))continue;
      out.x=x*5.2;out.z=z*5.2;break;
    }
  };
  if(!p.gravityFrame||g.inFrame)plan();
  else{g.run(p,plan);out.applyQuaternion(p.gravityFrame.q)}
  return out;
}

// A clockwork member must keep its place in the formation, including beat
// sync. Rejoin the live slot over a short glide. Don't move the authored
// route, rewind its clock, or turn a long return into a damaging sweep.
export function startReturn(h,e) {
  if (!available(e)) return;
  const now = h.w.ctx.time;
  e._borrowGrace = now + 1.2;
  if(e.part.type==='carni_cannon_clown'&&e.state==='aim'&&e.pos.distanceTo(e.home)>.6){
    // The cannon stays anchored. Return on foot after a borrowed launch,
    // as the native clown does after recovering from its landing.
    e.inside=false;e.setState(e.body.grounded?'back':'fly');
  }
  if (!e._borrowReturn && (e.isClockwork || e.behavior?.kinematic || e.noPhysics || e.part.type === 'volt_spam_popup')) {
    e._borrowReturn = {start:now, from:e.pos.clone(), elapsed:0};
  }
}
export function resumeRoute(e) {
  const path=e._borrowReturn;
  if (!path.driven && path.to && available(e)) e.pos.copy(path.to);
}
export function blendRoute(e,dt,ctx) {
  const path=e._borrowReturn;
  if (!available(e) || ctx.time-path.start>1) {e._borrowReturn=null;return}
  if (!path.to) {
    const d=path.from.distanceTo(e.pos);
    if (d<.28) {e._borrowReturn=null;return}
    path.time=Math.min(.72,.22+d*.025);
    path.to=e.pos.clone();
    ctx.particles?.burst?.('sparkle',path.from,{count:6,color:0xffdc50,size:.15});
  }
  path.elapsed+=dt;
  const t=Math.min(1,path.elapsed/path.time);
  if (t===1) {
    e._borrowReturn=null;
    ctx.particles?.burst?.('sparkle',e.pos,{count:6,color:0xffdc50,size:.15});
    return;
  }
  path.to.copy(e.pos);
  e.pos.lerpVectors(path.from,path.to,t*t*(3-2*t));
}
