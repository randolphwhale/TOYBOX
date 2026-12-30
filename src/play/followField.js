// "Follow the piece": a Gravity Shape that was given no shape of its own takes the shape of whatever solid piece it is put round, and
// goes on having it when that piece moves, turns or is switched off. So a field round a tunnel pulls just as the tunnel does once it
// is made into a planet, and nobody has to pick a shape. Round several pieces, each of them pulls. Round none, the field is a ball.
import {partYaw} from '../core/math.js';
import {PIPE_PROPS} from './bends.js';
import {GROUND_PROPS} from './groundShapes.js';
import {planetShape} from './planetShapes.js';
import {canBePlanet,fieldPiece,planetOf,planetSize,supportRotation} from './surfaceMoon.js';

const FIELD=8; // the Gravity Shape's normal size (parts/gravityShape.js)
const OVER=2; // metres that one block's pull goes on over the next, so that it has changed over before it bends
const BESIDE=1; // metres away from a piece that still count as put on it
const MANY=40; // round more pieces than this it stays one ball
// The editor writes every setting's usual value into a piece as it is placed. For the Gravity Shape that was 'ball', so a field that
// says 'ball' is one that nobody chose a shape for, and it follows. A Ball that was chosen is a 'sphere'.
export const plain=shape=>!shape||shape==='ball'||shape==='follow';
export const following=part=>fieldPiece(part)&&plain(part.props?.shape)&&!part.props?.outward;

// How far the middle of a piece lies from where it stands, in the world (Path Land bends away from it)
export function middleOf(def,part){
 const at=def.baseFor?.(part);if(!at)return [0,0];const k=part.scale||[1,1,1],a=partYaw(part),x=at[0]*Math.abs(k[0]),z=at[2]*Math.abs(k[2]);
 return [x*Math.cos(a)+z*Math.sin(a),-x*Math.sin(a)+z*Math.cos(a)];
}
// A piece's box in the field's own directions, from the field's bottom middle: [lo, hi]
function boxOf(part,def,field){
 const [w,h,d]=planetSize(def,part),a=partYaw(part)-partYaw(field),b=-partYaw(field),[ox,oz]=middleOf(def,part),x=part.pos[0]+ox-field.pos[0],z=part.pos[2]+oz-field.pos[2];
 const cx=x*Math.cos(b)+z*Math.sin(b),cz=-x*Math.sin(b)+z*Math.cos(b),y=part.pos[1]-field.pos[1],c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
 const hx=(c*w+s*d)/2,hz=(s*w+c*d)/2;return [[cx-hx,y,cz-hz],[cx+hx,y+h,cz+hz]];
}
const volume=(lo,hi)=>lo.reduce((v,l,i)=>v*Math.max(0,hi[i]-l),1);
const solid=(part,def)=>{try{return !!def&&!fieldPiece(part)&&!def.isVolume&&def.colliders?.(part)?.some(c=>c.flags?.solid!==false&&!c.flags?.sensor&&!c.flags?.water)}catch{return false}};
// The solid pieces a field overlaps -> [{part, def, box, shared: cubic metres, share: how much of the piece lies inside}]
export function overlaps(field,parts,getDef){
 const [W,H,D]=planetSize({size:[FIELD,FIELD,FIELD]},field),own=[[-W/2,0,-D/2],[W/2,H,D/2]],found=[];
 for(const part of parts){
  const def=!part||part===field||part.id!=null&&part.id===field.id?null:getDef(part.type,part);if(!def||!part.pos)continue;
  const box=boxOf(part,def,field),lo=box[0].map((v,i)=>Math.max(v,own[0][i])),hi=box[1].map((v,i)=>Math.min(v,own[1][i]));
  if(hi.some((v,i)=>v-lo[i]<.02)||!solid(part,def))continue;
  const shared=volume(lo,hi);found.push({part,def,box,shared,share:shared/volume(...box),fills:shared/volume(...own)});
 }
 return found;
}
// What it is put round: whatever lies mostly inside it, and not ground that it only dips into
export const surrounded=(field,parts,getDef)=>overlaps(field,parts,getDef).filter(f=>f.share>=.25);
// Those whose shape it can take: solid land only. A small field put into a big piece counts as well, and one that was only set down on a
// piece or against it takes the nearest. But not wide ground, most of which lies beyond its pull.
export function followed(field,parts,getDef){
 if(!following(field))return [];
 const land=parts.filter(p=>p&&p!==field&&p.pos&&getDef(p.type,p)?.planetKind&&canBePlanet(p.props)),all=overlaps(field,land,getDef);
 const on=all.filter(f=>f.share>=.25||f.fills>=.5);if(on.length)return on.length<=MANY?on:[];
 const [W,H,D]=planetSize({size:[FIELD,FIELD,FIELD]},field),lo=[-W/2,0,-D/2],hi=[W/2,H,D/2],reach=+(field.props?.reach??10),near=[];
 for(const part of land){
  const def=getDef(part.type,part),box=boxOf(part,def,field),gap=Math.max(...lo.map((v,i)=>Math.max(box[0][i]-hi[i],v-box[1][i])));
  if(gap>BESIDE)continue;
  const within=volume(box[0].map((v,i)=>Math.max(v,lo[i]-reach)),box[1].map((v,i)=>Math.min(v,hi[i]+reach)))/volume(...box);
  if(within>=.5&&solid(part,def))near.push({part,def,box,gap:Math.max(0,gap),shared:all.find(f=>f.part===part)?.shared||0});
 }
 return near.sort((a,b)=>a.gap-b.gap||b.shared-a.shared).slice(0,1);
}

// Blocks that lie flush against one another pull as one, so that nothing tips at the joint
function join(all){
 const blocks=all.filter(f=>f._surface.shape.lo);
 const was=blocks.map(f=>{const {lo,hi,r}=f._surface.shape;return {f,r,lo:lo.clone().addScalar(-r),hi:hi.clone().addScalar(r)}});
 for(const a of was)for(const b of was){
  if(a===b||a.f._surface.q.angleTo(b.f._surface.q)>.0001)continue;
  const off=b.f.pos.clone().sub(a.f.pos).applyQuaternion(a.f._surface.inv),L=off.clone().add(b.lo),H=off.add(b.hi),S=a.f._surface.shape;
  for(const k of ['x','y','z']){
   if(!['x','y','z'].every(j=>j===k||L[j]<=a.lo[j]+.01&&H[j]>=a.hi[j]-.01))continue;
   if(Math.min(Math.abs(L[k]-a.hi[k]),Math.abs(H[k]-a.lo[k]))<.01)a.f._surface.joined=true; // neither holds on to him over the joint
   if(Math.abs(L[k]-a.hi[k])<.01)S.hi[k]=Math.max(S.hi[k],Math.min(a.hi[k]+OVER,H[k]-b.r)); // (as far as the other is flat itself)
   if(Math.abs(H[k]-a.lo[k])<.01)S.lo[k]=Math.min(S.lo[k],Math.max(a.lo[k]-OVER,L[k]+b.r));
  }
 }
}
// The pull of one of them. A piece that kept its own edges has nearly as sharp a turn of gravity round them.
const shapeOf=(field,{part,def})=>def.planetShape?def.planetShape(part,planetOf(def,part)?true:'sharp'):planetShape(def.planetKind,planetSize(def,part),{edge:+field.props?.edge||+part.props?.planetEdge||0,thick:+part.props?.thickness||0,set:part.props,planet:planetOf(def,part)?true:'sharp'});
// For the editor's picture of it (parts/gravityShape.js): where each of them is, and its shape
export const followShapes=(field,parts,getDef)=>followed(field,parts,getDef).map(f=>({part:f.part,shape:shapeOf(field,f)}));
export const followKey=(field,parts,getDef)=>JSON.stringify(followed(field,parts,getDef).map(({part:p})=>[p.type,p.pos,p.rot,p.yaw,p.scale,p.props?.planet,p.props?.planetEdge,p.props?.thickness,...[...PIPE_PROPS,...GROUND_PROPS,'rise','$band'].map(k=>p.props?.[k]),p.props?.sectionCount]));
// In play: the fields that stand in for one that follows, one for each piece. Such a field is the piece itself (where it is, how it
// lies, how it moves) with the pull and the settings of the Gravity Shape.
export function makeFollowers(field,entities){
 const at=new Map();for(const e of entities)if(e.part&&!at.has(e.part))at.set(e.part,e);
 const all=followed(field.part,[...at.keys()],(type,part)=>at.get(part)?.def).map(({part,def})=>{
  const piece=at.get(part),q=supportRotation(piece),shape=shapeOf(field.part,{part,def});
  return Object.defineProperties(Object.create(piece),{
   part:{value:field.part},_follows:{value:piece},
   alive:{get:()=>field.alive!==false&&piece.alive!==false},inactive:{get:()=>!!field.inactive||!!piece.inactive},
   _surface:{value:{q,inv:q.clone().invert(),yaw:piece.yaw,tilt:piece._colTilt,shape,r:shape.r,tight:shape.r<1.6}}
  });
 });
 join(all);return all;
}
