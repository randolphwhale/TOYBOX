// Same controlled walk in the actual Clover Common level in Node and offline Chromium.
// Pick a reachable wander target instead of waiting for a particular Math.random roll.
// The real NPC brain, turning, acceleration, slowing, physics and rig all run.
export function followGrubb(w,hz,age){
  const steps=grubbWalk(w,hz,age);
  let r;
  do {r=steps.next()} while(!r.done)
  return r.value;
}
export function* grubbWalk(w,hz,age){
  const n=w.entities.find(e=>e.part.type==='npc_meadow_mole'),r=n.refs;
  const dt=1/hz, step=()=>w.update(dt), round=x=>+x.toFixed(6);
  for(const e of w.entities)if(e.isNPC)e.pauseT=100;
  n.t=age-Math.round(.5*hz)*dt;
  for(let i=0;i<Math.round(.5*hz);i++)step();
  // Change only the accumulated animation clock. Leave the ground, yaw, hitbox and rate alone.
  n.t=age; n.state='walk';n.stateT=0;n.target.copy(n.home);n.target.x+=2.9;
  const rows=[],track=[],peaks={left:0,right:0,arm:0,lift:0},cross=[],segments=[0,0,0];
  let maxYaw=0,maxStep=0,end=null,prev=null;
  for(let i=0;i<=Math.round(2.95*hz);++i){
    if(i)step();
    if(n.state==='idle'&&end===null)end=i;
    const speed=Math.hypot(n.body.vel.x,n.body.vel.z),p=n.pos;
    const pose={left:r.legL.rotation.x,right:r.legR.rotation.x,arm:r.armL.rotation.x,lift:r.bod.position.y};
    const seg=end!=null?2:i<=.55*hz?0:1;
    if(prev){
      for(const k in pose)peaks[k]=Math.max(peaks[k],Math.abs(pose[k]-prev[k]));
      if(speed>.4&&pose.left*prev.left<0)cross.push(i);
      segments[seg]+=Math.abs(pose.left-prev.left);
      maxYaw=Math.max(maxYaw,Math.abs(n.yaw-prev.yaw));
      maxStep=Math.max(maxStep,p.distanceTo(prev.pos));
    }
    prev={...pose,yaw:n.yaw,pos:p.clone()};
    track.push([...p.toArray(),n.yaw,speed].map(round));
    rows.push([i,...Object.values(pose).map(round)]);
    yield {i,n};
    if(w._pErr||w.entities.some(e=>e._errd)||!Number.isFinite(speed+pose.left+pose.right+pose.arm+pose.lift+n.yaw))throw Error('non-finite or failed actor '+i);
  }
  const metrics={hz,age,end,peakAngles:[peaks.left,peaks.right,peaks.arm].map(round),lift:round(peaks.lift),swings:cross.length,travel:segments.map(round),maxStep:round(maxStep),maxYaw:round(maxYaw),at:track.at(-1)};
  return {metrics,track,rows,cross};
}
