// "Make into a planet": plain solid land that gets a pull of its own. The pull and the solid surface both come from the
// piece's inner shape (play/planetShapes.js), and the model is rounded to match (gfx/planetMesh.js).
import {ovalGap} from '../play/groundShapes.js';
import {terrainOrbit,uncoupledSetting} from './orbitSettings.js';
import {number} from '../systems/tuning.js';
import {cyl,surface} from '../collision/shapes.js';
import {cylChain} from '../gfx/curvekit.js';
import {sweptStrip} from '../collision/sweptSection.js';
import {canBePlanet,planetOf,planetSize} from '../play/surfaceMoon.js';
import {earthAt,RIDES,rimOf} from '../play/bends.js';
import {columnOf,onSkin,shapeGap,throughShape} from '../play/planetShapes.js';
import {Vector3 as V} from 'three';
import {planetSkin} from '../gfx/planetMesh.js';

// Whole blocks with one plain box for a hitbox
const blocks=new Set(['block','grass_block','sand_block','snow_block','ground_slab','terrain_block','ice_block','vw_block','vw_dungeon_wall']);
// Scenery that never made sense as a planet: thin, or a shape Lad cannot walk round. Old levels keep what they set.
export const plainGravity=new Set(['fence','garden_fence','signpost','tree','land_tree']);
const own=new Set(['surfaceMoon','moonLink','rounding']);

// Where a planet's usual settings differ from the older block moons
const usual={reach:10,falloff:.2,enemies:true};

// At least how far a point is from the surface (metres). An acorn's radius varies, and the slices stand out a little from their curve
const gapOf=shape=>{const at=new V(),[mx,mz]=shape.at||[0,0];return (x,y,z)=>shapeGap(shape,at.set(x+mx,y,z+mz))*(shape.kind==='acorn'?.7:1)-.05};
// A bent strip (play/bends.js) in short closed slices, because it can lie above or beside itself
// bare: {side, in} from bareFace (play/bends.js), the earth that lies a little deeper than the grass
function bentColliders(shape,k,flags,bare){
 const {strip,r}=shape,out=[],rim=rimOf(shape),n=Math.max(bare?Math.ceil(10/bare.tight):4,Math.ceil(Math.PI/2/Math.acos(1-Math.min(1,.12/r)))),half=Math.ceil(n/2),quarter=Math.PI/2*r,thick=rim.all-2*quarter>1e-6; // a thick rim takes more sides to stay round
 const round=(thick?[...Array.from({length:half+1},(_,i)=>i/half*quarter),...Array.from({length:half+1},(_,i)=>rim.all-quarter+i/half*quarter)]:Array.from({length:n+1},(_,i)=>i/n*rim.all)).map(rim.at);
 const ring=(s,on=0,rr=r)=>{const pts=[];for(const side of [1,-1])for(const m of side>0?round:[...round].reverse()){
  const e=strip.at(s,side*strip.half),d=(bare?rr-earthAt(bare,m.nu):rr)-r,p=e.p.addScaledVector(e.n,m.up+m.nu*d).addScaledVector(e.o,side*(m.out+m.no*d)).addScaledVector(e.t,on);pts.push([p.x/k[0],p.y/k[1],p.z/k[2]])}
  return pts};
 const rings=[],cap=[.35,.7,.94].map(v=>[v*r,Math.sqrt(1-v*v)*r]),open=!strip.closed&&!strip.flat;
 if(open)for(const [on,rr] of [...cap].reverse())rings.push(ring(strip.from,-on,rr));
 for(const g of strip.segs){const a=Math.max(strip.from,g.s0),b=Math.min(strip.to,g.s0+g.len),n=g.R?Math.ceil(Math.abs(g.sweep)/Math.min(.13,Math.sqrt(.5/(g.R+shape.thick/2)))):1;for(let i=0;i<n;i++)rings.push(ring(a+(b-a)*i/n))}
 rings.push(ring(strip.to));
 if(open)for(const [on,rr] of cap)rings.push(ring(strip.to,on,rr));
 // Whoever stands on it stands on the curve itself, not on the flat slices. The earth lies a little deeper, as in ring() above
 const up=new V(),dip=bare&&(n=>r-earthAt(bare,n.dot(strip.up(up))));
 sweptStrip(out,rings,flags,{k,most:.05+r*.15,meet:onSkin(shape,dip),gap:gapOf(shape)});
 return out;
}

// Upright colliders that follow the rounded surface, for the camera and for anything the planet does not pull.
// Written for a piece whose own scale is k, because the scale is applied again when they are placed.
export function planetColliders(shape,k=[1,1,1],flags={},bare=null){
 if(shape.strip)return bentColliders(shape,k,flags,bare);
 const [w,h,d]=shape.size,[mx,mz]=shape.at||[0,0],through=throughShape(shape),along=(ox,oy,oz,dx,dy,dz,out)=>through(mx+ox*w/2,oy*h,mz+oz*d/2,dx*w/2,dy*h,dz*d/2,out);
 if(shape.kind==='donut'){
  const r=shape.r,R=shape.ring,rise=(x,z)=>Math.sqrt(Math.max(0,r*r-(Math.hypot(x,z)-R)**2)),n=Math.max(20,Math.round(Math.PI*2*R/(r*.6)));
  const ring=Array.from({length:n},(_,i)=>[Math.cos(i/n*Math.PI*2)*R,Math.sin(i/n*Math.PI*2)*R]);
  // Standing on its side the ring is met as one piece, and not link by link
  const flat=(u,v)=>rise(u*w/2,v*d/2)/h,whole=surface(w/k[0],h/k[1],d/k[2],(u,v)=>r/h+flat(u,v),[0,0,0],flags,(u,v)=>r/h-flat(u,v));whole.along=along;whole.gap=gapOf(shape);
  return cylChain(ring,r,{h,top:(x,z)=>r+rise(x,z),bottom:(x,z)=>r-rise(x,z),flags}).map(c=>({...c,offset:c.offset.map((v,i)=>v/k[i]),radius:c.radius/Math.max(k[0],k[2]),h:h/k[1],whole}));
 }
 if(shape.column){ // any outline tells its own heights
  const beside=[-1e6,1e6],at=m=>(u,v)=>{const c=shape.column(mx+u*w/2,mz+v*d/2,m);return c?c[m]/h:beside[m]},c=surface(w/k[0],h/k[1],d/k[2],at(0),[mx/k[0],0,mz/k[2]],flags,at(1));
  c.along=along;c.gap=gapOf(shape);return [c];
 }
 // Heights on a grid that is finer toward the edges, where the surface drops away
 const round=shape.kind==='acorn'||shape.kind==='cone',hole=shape.kind==='ring',hill=hole||shape.kind==='hill',n=48,cache=new Map();
 const at=i=>Math.sin((i/n-.5)*Math.PI),spot=u=>(Math.asin(Math.max(-1,Math.min(1,u)))/Math.PI+.5)*n;
 const grid=(i,j)=>{
  const key=i*(n+1)+j;let c=cache.get(key);
  if(c===undefined)cache.set(key,c=columnOf(shape,at(i)*w/2*.99999,round?0:at(j)*d/2*.99999)||(shape.foot?[0,0]:[.5,.5]));
  return c;
 };
 const meet=onSkin(shape);let exact=m=>{const near=heights(m);return (u,v)=>{const y=near(u,v);return y>0&&y<1?meet(u*w/2,0,v*d/2,0,h,0,y,.12):y}};
 const heights=m=>(u,v)=>{
  const a=spot(round?Math.hypot(u,v):u),b=round?0:spot(v),i=Math.min(n-1,Math.floor(a)),j=Math.min(n-1,Math.floor(b)),s=a-i,t=b-j;
  const near=grid(i,j)[m]*(1-s)+grid(i+1,j)[m]*s;
  return round||t<1e-9?near:near*(1-t)+(grid(i,j+1)[m]*(1-s)+grid(i+1,j+1)[m]*s)*t;
 };
 if(hill){ // round, but not always as wide as it is deep: a grid of turns and of shares of the way out to its rim (from its hole, if it has one), and nothing at all beyond that
  const Q=Math.PI/2,M=Math.abs(w-d)<.01?12:Math.min(72,Math.round(24*Math.max(w/d,d/w))),cells=new Map(),solidAt=(l,j)=>columnOf(shape,l*Math.cos(j/M*Q),l*Math.sin(j/M*Q)),r=shape.r,A=w/2-r,B=d/2-r,b=hole?shape.band-2*r:0; // it reaches r past the oval that its inner shape ends at
  const edge=(p,q,out)=>j=>{const c=Math.cos(j/M*Q),s=Math.sin(j/M*Q),l=1/Math.hypot(c/p,s/q);let lo=l,hi=Math.max(0,l+out*r*2);if(out>0)hi+=r;for(let i=0;i<30;i++){const m=(lo+hi)/2;if(ovalGap(p,q,m*c,m*s)<r)lo=m;else hi=m}return lo};
  const all=Array.from({length:M+1},(_,j)=>j),rims=all.map(edge(A,B,1)),holes=all.map(hole?edge(A-b,B-b,-1):()=>0);
  const span=(i,j)=>hole?holes[j]+(rims[j]-holes[j])*(.5-.5*Math.cos(i/n*Math.PI)*.99999):Math.sin(i/n*Q)*rims[j]*.99999;
  const cell=(i,j)=>{const key=i*(M+1)+j;let c=cells.get(key);if(!c)cells.set(key,c=solidAt(span(i,j),j)||[shape.r/h,shape.r/h]);return c};
  const rough=m=>(u,v)=>{const x=Math.abs(u)*w/2,z=Math.abs(v)*d/2,l=Math.hypot(x,z),b=Math.atan2(z,x)/Q*M,j=Math.min(M-1,Math.floor(b)),t=b-j,R=rims[j]*(1-t)+rims[j+1]*t,O=holes[j]*(1-t)+holes[j+1]*t;if(l>=R||l<O)return m?1e6:-1e6;
   const a=hole?Math.acos(1-2*(l-O)/(R-O))/Math.PI*n:Math.asin(l/R)/Q*n,i=Math.min(n-1,Math.floor(a)),s=a-i,at=q=>cell(i,q)[m]*(1-s)+cell(i+1,q)[m]*s;return at(j)*(1-t)+at(j+1)*t};
  exact=m=>{const near=rough(m);return (u,v)=>{const y=near(u,v);return y>0&&y<1?meet(u*w/2,0,v*d/2,0,h,0,y,.12):y}};
 }
 const c=round?cyl(w/2/Math.max(k[0],k[2]),h/k[1],[0,0,0],flags):surface(w/k[0],h/k[1],d/k[2],null,[0,0,0],flags);
 c.top=exact(0);c.bottom=exact(1);c.along=along;c.gap=gapOf(shape);return [c];
}
export function planetOptions(d,more){
 if(blocks.has(d.id))d.planetKind='block';
 if(!d.planetKind)return;
 more.planet={type:'bool',label:'Make into a planet',default:false,tip:'Give this piece its own gravity: Lad can walk all the way round it. Its edges become round, more so on a bigger piece. Needs to be at least half a metre thick.',
  showIf:p=>canBePlanet(p.props)&&!p.props?.surfaceMoon&&!p.props?.wrapGravity&&!p.props?.gravityUncoupled};
 more.gravityUncoupled=uncoupledSetting;
 if(d.planetKind==='block')more.planetEdge=number('Edge rounding (m)',0,0,32,.1,'Zero picks it from the size.');
 if(more.planetEdge)more.planetEdge.showIf=p=>!!p.props?.planet;
 for(const [key,spec] of Object.entries(terrainOrbit))if(!own.has(key)){
  const at=d.props?.[key]?d.props:more;
  at[key]=Object.hasOwn(usual,key)?{...spec,default:usual[key],defaultFor:p=>p.props?.planet||RIDES.has(p.type)?usual[key]:key==='reach'?10:spec.default}:spec;
 }
 const build=d.buildMesh,solid=d.colliders;
 if(d.planetKind==='block'){
  d.buildMesh=function(part,...a){const s=planetOf(d,part);return s?planetSkin(d,part,s,()=>build.call(this,part,...a),...a):build.call(this,part,...a)};
 }
 const kept=new WeakMap();
 d.colliders=function(part,...a){
  const base=solid.call(this,part,...a),s=d.planetKind==='block'?planetOf(d,part):null;
  if(!s)return base; // the round pieces (planetLand.js) already build theirs from the same shape
  const key=s.size.join()+'|'+s.r;let made=kept.get(part);
  if(made?.key!==key)kept.set(part,made={key,list:planetColliders(s,planetSize({size:[1,1,1]},part),base[0]?.flags)});
  return made.list.map(c=>({...c,flags:{...base[0]?.flags,...c.flags}}));
 };
}
