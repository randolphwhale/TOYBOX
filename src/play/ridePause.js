import {Quaternion,Vector3} from 'three';

// A zip line, moving platform or other seat can be mountable without
// owning a motor. Its motion and release controls still belong to the room.
export const pausesRide=e=>e.pausable!==false &&
  (e.isVehicle||e.isKart||e.isMount||e.isCraft||e.isRival);

const delta=[0,0,0],turn=new Quaternion(),up=new Vector3(0,1,0);
function movePoint(p,surface,dt,carry){
  if(carry){p.copy(carry.move(p));return}
  surface.pointDelta(p.x,p.y,p.z,dt,delta);
  p.x+=delta[0];p.y+=delta[1];p.z+=delta[2];
}

// The support can still move while the motor is stopped. Use the same
// material displacement as CollisionWorld, leaving velocity, throttle
// and local timers untouched until the driver resumes.
export function carryStoppedRide(e,player,dt){
  const b=e.kb?.body||e.body,ground=b?.groundCollider,source=ground?.original||ground;
  if(!b?.grounded||!source?.enabled||source.removed||source.flags?.noCarry)return;
  const seated=player?.mounted===e,carry=seated&&e.gravityFrame?.orbit?.carry;
  if(!carry&&!source._prev&&!source.angVel&&!source.vel?.lengthSq())return;
  movePoint(e.pos,source,dt,carry);
  if(seated&&player.pos!==e.pos)movePoint(player.pos,source,dt,carry);
  // Orbit transport has already turned the reference frame itself.
  if(carry||!source.angVel)return;
  const a=(ground.angVel||0)*dt;
  e.yaw+=a;if(seated)player.yaw+=a;
  if(e.kb||e.chassis){
    turn.setFromAxisAngle(up,a);
    if(e.chassis)e.chassis.premultiply(turn);
    if(e.kb){
      const k=e.kb;
      k.yaw+=a;k.camYaw+=a;k.fwd.applyQuaternion(turn);k.quat.premultiply(turn);
    }
  }
}
