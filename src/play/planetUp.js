// For the editor: is this placed piece a planet, and which way is up at a point beside it?
// Works from the level's own part data, with no running level. It covers every kind of planet: the Pocket Planet, pieces made
// into planets, and the older "Walk all faces", "Gravity follows terrain" and round moon settings.
import {Vector3 as V,Quaternion as Q} from 'three';
import {Collider} from '../collision/Collider.js';
import {partYaw} from '../core/math.js';
import {orbitalPart,sources} from './orbits.js';
import {makeShells,shellProbe} from './terrainGravity.js';
import {prepareSurfaces,support,uncoupled,fieldPiece,rides} from './surfaceMoon.js';

const Y=new V(0,1,0);
// A planet whose pull has been taken away from it ("Uncouple gravity fields") is an ordinary piece again for placing.
export const coupled=part=>!uncoupled(part);

function ghost(part,def){
 const s=part.scale,k=Array.isArray(s)?s:[s??1,s??1,s??1];
 const e={part,def,alive:true,pos:new V(...(part.pos||[0,0,0])),yaw:partYaw(part),scale:new V(+k[0]||1,+k[1]||1,+k[2]||1),colliders:[]};
 let list=[];try{list=def?.colliders?.(part)||[]}catch{/* a piece that cannot say what is solid is not a planet */}
 e.colliders=list.map(d=>new Collider(d,e));return e;
}

// null when the piece is not a planet, or its pull is uncoupled from it. Otherwise:
//   up(point)     -> unit Vector3, the way up at that point
//   stand(point)  -> {point, up, gap}: the spot on the surface straight below, the way up there, and the height above it
//   turn(point, heading = 0) -> Quaternion that stands a piece on the surface there, turned by heading (radians) about up
//   within(point) -> true where the planet's pull reaches
// Points are world metres, as [x, y, z] or Vector3. Make a new one after the piece is moved, turned, resized or changed.
export function planetAt(part,def){
 if(!part||!def||!coupled(part)||fieldPiece(part)||rides(part))return null; // a pull with no ground of its own is nothing to build on, and a loop's holds on one side only
 const e=ghost(part,def);
 if(!orbitalPart(e))return null;
 prepareSurfaces([e]);makeShells([e]);
 const shell=e._surface?.shell,balls=e._surface?null:sources(e);
 if(balls&&!balls.length)return null;
 const at=p=>p?.isVector3?p.clone():new V(...p);
 const find=p=>{
  if(shell)return shellProbe(shell,p,()=>true,Infinity,true);
  if(e._surface)return support(e,p);
  return balls.reduce((a,b)=>p.distanceTo(b.center)-b.r<p.distanceTo(a.center)-a.r?b:a);
 };
 const stand=q=>{
  const p=at(q),s=find(p);if(!s)return null;
  const up=p.clone().sub(s.center),far=up.length();if(far<1e-6)up.copy(Y);else up.divideScalar(far);
  return {point:s.center.clone().addScaledVector(up,s.r),up,gap:far-s.r};
 };
 const reach=part.props?.wrapGravity?part.props.wrapReach??8:part.props?.reach??10;
 return {part,stand,up:q=>stand(q)?.up||Y.clone(),within:q=>(stand(q)?.gap??Infinity)<=reach,
  turn:(q,heading=0)=>new Q().setFromUnitVectors(Y,stand(q)?.up||Y).multiply(new Q().setFromAxisAngle(Y,heading))};
}
export const isPlanet=(part,def)=>!!planetAt(part,def);
