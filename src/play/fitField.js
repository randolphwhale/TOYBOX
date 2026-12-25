// "Fit to what it surrounds": gives a Gravity Shape piece the size and place of the solid pieces it overlaps.
import {partYaw} from '../core/math.js';
import {canTurnOutward} from './fieldShapes.js';
import {BENDS} from './bends.js';
import {fieldPiece,planetSize} from './surfaceMoon.js';

const FIELD=8; // the Gravity Shape's normal size (parts/gravityShape.js)
const ROOM=.25; // metres it stands proud of what it is fitted to
const HEAD=4,SIDE=1; // a Flat pull works only inside its box: height for Lad to walk and jump in, and a little at the sides

// A piece's box in the field's own directions, from the field's bottom middle: [lo, hi]
function boxOf(part,def,field){
 const [w,h,d]=planetSize(def,part),a=partYaw(part)-partYaw(field),b=-partYaw(field),x=part.pos[0]-field.pos[0],z=part.pos[2]-field.pos[2];
 const cx=x*Math.cos(b)+z*Math.sin(b),cz=-x*Math.sin(b)+z*Math.cos(b),y=part.pos[1]-field.pos[1],c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
 const hx=(c*w+s*d)/2,hz=(s*w+c*d)/2;return [[cx-hx,y,cz-hz],[cx+hx,y+h,cz+hz]];
}
// Shapes with a way through: a pull toward the middle, as from a ball or a log, leaves nothing underfoot in there and swings Lad from side
// to side. Fitted to one of these, the field takes over its shape, so that he can walk on every face of it, inside and out.
const OPEN=new Set([...BENDS,'donut']);
const volume=(lo,hi)=>lo.reduce((v,l,i)=>v*Math.max(0,hi[i]-l),1);
const solid=(part,def)=>{try{return !!def&&!fieldPiece(part)&&!def.isVolume&&def.colliders?.(part)?.some(c=>c.flags?.solid!==false&&!c.flags?.sensor&&!c.flags?.water)}catch{return false}};

// -> {pos, scale, yaw, rot, shape: the one it should have, parts: the pieces it was fitted to}, or null when it overlaps nothing solid
export function fitField(field,parts,getDef){
 const [W,H,D]=planetSize({size:[FIELD,FIELD,FIELD]},field),own=[[-W/2,0,-D/2],[W/2,H,D/2]],found=[];
 for(const part of parts){
  const def=part.id===field.id?null:getDef(part.type);if(!def||!part.pos)continue;
  const box=boxOf(part,def,field),lo=box[0].map((v,i)=>Math.max(v,own[0][i])),hi=box[1].map((v,i)=>Math.min(v,own[1][i]));
  if(hi.some((v,i)=>v-lo[i]<.02)||!solid(part,def))continue;
  const shared=volume(lo,hi);found.push({part,def,box,shared,share:shared/volume(...box)});
 }
 if(!found.length)return null;
 // What lies mostly inside it. Ground it only dips into does not count, unless that is all there is.
 let on=found.filter(f=>f.share>=.25);if(!on.length)on=[found.reduce((a,b)=>b.shared>a.shared?b:a)];
 const p=field.props||{},only=on.length===1?on[0]:null,itself=only?.def.planetKind,was=p.shape||'ball',kind=OPEN.has(itself)&&was!=='flat'&&!p.outward?itself:was,turn={yaw:field.yaw,rot:field.rot};
 const result=(pos,size,at=turn)=>({pos:pos.map(v=>+v.toFixed(4)),scale:size.map(v=>+(Math.max(.1,v)/FIELD).toFixed(5)),...at,shape:kind,parts:on.map(f=>f.part)});
 // One piece of just this shape: the very pull it has when it is made into a planet
 if(itself===kind&&!p.outward)return result(only.part.pos,planetSize(only.def,only.part),{yaw:only.part.yaw,rot:only.part.rot});
 const lo=[0,1,2].map(i=>Math.min(...on.map(f=>f.box[0][i]))),hi=[0,1,2].map(i=>Math.max(...on.map(f=>f.box[1][i])));
 if(kind==='flat'){
  const way=p.toward||'down',up={down:[1,1],up:[1,-1],left:[0,1],right:[0,-1],front:[2,-1],back:[2,1]}[way]||[1,1];
  for(const i of [0,1,2])if(i===up[0]){if(up[1]>0)hi[i]+=HEAD;else lo[i]-=HEAD}else{lo[i]-=SIDE;hi[i]+=SIDE}
 }else if(!(p.outward&&canTurnOutward(kind)))for(const i of [0,1,2]){lo[i]-=ROOM;hi[i]+=ROOM}
 let [w,h,d]=hi.map((v,i)=>v-lo[i]);const mid=hi.map((v,i)=>(v+lo[i])/2);
 // Round shapes have sides that are equal
 if(kind==='ball')w=h=d=Math.max(w,h,d);
 else if(kind==='log'||kind==='tunnel')w=h=Math.max(w,h);
 else if(kind==='acorn'){w=d=Math.max(w,d,h/1.24);h=w*1.24}
 else if(kind!=='flat'&&kind!=='block'&&canTurnOutward(kind))w=d=Math.max(w,d);
 const y=partYaw(field),x=mid[0]*Math.cos(y)+mid[2]*Math.sin(y),z=-mid[0]*Math.sin(y)+mid[2]*Math.cos(y);
 return result([field.pos[0]+x,field.pos[1]+mid[1]-h/2,field.pos[2]+z],[w,h,d]);
}
