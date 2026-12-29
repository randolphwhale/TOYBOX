// The inner shapes of planets. Lad is pulled toward the nearest point of a small inner copy of the piece, and the solid
// surface is that inner copy grown outward by a radius. Pull and hitbox come from the same shape, so they always agree.
//
// A shape: { core(v, out) -> nearest point of the inner copy to v, rad(v, c) -> distance from there to the surface in v's
// direction, r: the usual radius, reachUp: the piece's height, foot: cut off flat at the ground }. Points are metres, unturned, from the bottom centre.
// at: [x, z] of the middle of its box, for ground that does not lie round where its piece stands (Path Land)
import {Vector3 as V} from 'three';
import {BENDS,bentShape,lipped,pipeSet} from './bends.js';
import {drawnShape} from './outlineShape.js';
import {GROUNDS,groundColumn,groundSet,groundShape} from './groundShapes.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const NUDGE=1e-3;

// Edge radius of a block planet: a quarter of its shortest side, never tighter than 1.2 m where there is room for that.
export function blockEdge(size,edge=0){
 const short=Math.min(...size);
 return Math.min(short*.5-NUDGE,edge>0?Math.max(.1,edge):Math.max(short*.25,1.2));
}
function block(size,edge){
 const r=blockEdge(size,edge),lo=new V(-size[0]/2+r,r,-size[2]/2+r),hi=new V(size[0]/2-r,size[1]-r,size[2]/2-r);
 return {kind:'block',size,r,lo,hi,rad:()=>r,core(v,out=new V()){
  out.copy(v).clamp(lo,hi);
  if(out.distanceToSquared(v)>1e-10)return out;
  // Inside the inner box: head for the nearest face
  let best=Infinity,axis='y',side=1;
  for(const k of ['y','x','z'])for(const s of [1,-1]){const d=s>0?hi[k]-v[k]:v[k]-lo[k];if(d<best){best=d;axis=k;side=s}}
  out[axis]-=side*NUDGE;return out;
 }};
}

// Shapes turned round an upright axis. nearest(q,y) works in the half plane: q = distance from the axis, y = height.
function turned(kind,size,r,nearest,rad=()=>r){
 return {kind,size,r,rad,core(v,out=new V()){
  const q=Math.hypot(v.x,v.z),[a,b]=nearest(q,v.y),x=q>1e-6?v.x/q:1,z=q>1e-6?v.z/q:0;
  return out.set(x*a,b,z*a);
 }};
}
// Nearest point of a convex outline [[q,y],...] (counter-clockwise, mirrored about the axis by the caller where needed)
function outline(points){
 return (q,y)=>{
  let inside=true,best=Infinity,out=[0,0],away=[0,1];
  for(let i=0;i<points.length;i++){
   const [ax,ay]=points[i],[bx,by]=points[(i+1)%points.length],ex=bx-ax,ey=by-ay,l=ex*ex+ey*ey;
   if(l<1e-12)continue;
   if(ex*(y-ay)-ey*(q-ax)<0)inside=false;
   const t=clamp(((q-ax)*ex+(y-ay)*ey)/l,0,1),px=ax+ex*t,py=ay+ey*t,d=(q-px)**2+(y-py)**2;
   if(d<best){best=d;out=[px,py];const k=Math.sqrt(l);away=[ey/k,-ex/k]}
  }
  return inside?[q-away[0]*NUDGE,y-away[1]*NUDGE]:out;
 };
}
// Ball: a point. Disc or pillar: a smaller one of the same, upright
function ball(size){const r=Math.min(...size)/2;return {kind:'ball',size:[2*r,2*r,2*r],r,rad:()=>r,core:(v,out=new V())=>out.set(0,r,0)}}
function disc([w,h,d]){
 const R=Math.min(w,d)/2,r=Math.min(h,R)/2-NUDGE;
 return turned('disc',[2*R,h,2*R],r,outline([[-R+r,r],[R-r,r],[R-r,h-r],[-R+r,h-r]]));
}
// Donut: a ring through the middle of the tube
function donut([w,h]){
 const r=Math.min(h/2,w*.235),R=w/2-r;
 return {...turned('donut',[w,2*r,w],r,()=>[R,r]),ring:R};
}
// Cone: a smaller cone. As a planet every edge is round (half the largest ball that fits inside). As ordinary land only the tip
// is: the side runs straight down to a sharp rim on the ground, so there is no lip to catch on.
function cone([w,h],planet){
 if(!planet){
  const r=coneTip(w,h),low=h-r,a=Math.atan2(low,w/2)+Math.asin(Math.min(.99,r/Math.hypot(w/2,low))),far=(low+2*r)/Math.sin(a);
  const x=Math.cos(a)*far;return {foot:true,...turned('cone',[w,h,w],r,outline([[-x,-2*r],[x,-2*r],[0,low]]))};
 }
 // Rounding trims the tip and the rim. Start from a slightly larger cone, so that the result still fills its size.
 const round=planet==='sharp'?.15:.5,k=1-round;let b=w/2,t=h,r=0;
 for(let i=0;i<60;i++){r=b*t/(b+Math.hypot(b,t))*round;b=(w/2-r)/k;t=(h-2*r)/k}
 return turned('cone',[w,h,w],r,outline([[-b*k,r],[b*k,r],[0,r+t*k]]));
}
const coneTip=(w,h)=>Math.min(w*.07,h*.1);
// Log, lying along z: a smaller log. round: edge radius as a part of the log's radius.
function log([w,h,d],round){
 const R=w/2,r=Math.min(R*round,d*.45),near=outline([[-R+r,-d/2+r],[R-r,-d/2+r],[R-r,d/2-r],[-R+r,d/2-r]]);
 return {kind:'log',size:[w,h,d],r,rad:()=>r,core(v,out=new V()){
  const y=v.y-R,q=Math.hypot(v.x,y),[a,b]=near(q,v.z),x=q>1e-6?v.x/q:0,u=q>1e-6?y/q:1;
  return out.set(x*a,R+u*a,b);
 }};
}
// Acorn: a short upright line. The distance to the skin varies: a pointed nut, a slightly wider cap and a low knob on top.
const ACORN={low:.48,high:.768,height:1.24};
export function acornRadius(q,y){ // unit acorn, 1 across
 const {low,high}=ACORN;
 if(y<low){
  const s=Math.min(1,(low-y)/(Math.hypot(q,low-y)||1));
  return .47-.03*Math.sin(Math.PI*s**1.5)**2+.01*s**6;
 }
 if(y<=high)return .47+.03*smooth(((y-low)/(high-low)-.12)/.6);
 const s=(y-high)/(Math.hypot(q,y-high)||1),a=Math.acos(clamp(s,-1,1));
 return .5-.07*s*s+.042*Math.exp(-((a/.16)**2));
}
function acorn([w]){
 const low=ACORN.low*w,high=ACORN.high*w;
 return turned('acorn',[w,ACORN.height*w,w],.47*w,(q,y)=>[0,clamp(y,low,high)],v=>acornRadius(Math.hypot(v.x,v.z)/w,v.y/w)*w);
}

// size = the piece's real size in metres. planet:false gives the same solid with small, ordinary edges.
// planet: true for one made into a planet, false for the piece as ordinary land, 'sharp' for the pull round a piece that has kept its
// own edges: it turns there almost as sharply as the ground does, so that he never leans on a flat face
// 'ride': for a loop that is no planet, whose pull holds him to the inside of its lane and nowhere else
// props: the piece's own, for a bent planet, whose earth lies a little deeper than its grass.
// thick: how thick a bent strip is (metres), 0 for the usual. set: the props that say how a pipe opens, when they are not in `props`.
export function planetShape(kind,size,{edge=0,planet=true,props=null,thick=+props?.thickness||0,set=props}={}){
 if(BENDS.includes(kind)){const s=bentShape(kind,size,planet,thick,kind==='pipe'?pipeSet(set):null);return props?.planet&&planet===true||props&&planet==='ride'?lipped(s,props):s}
 if(kind==='drawn')return drawnShape(size,planet,set||{});
 if(GROUNDS.includes(kind))return groundShape(kind,size,planet,groundSet(set));
 switch(kind){
  case 'block':return Math.min(...size)>=.5?block(size,planet?edge||(planet==='sharp'?Math.min(.6,Math.min(...size)*.2):0):Math.min(.1,Math.min(...size)*.1)):null;
  case 'ball':return ball(size);
  case 'disc':return disc(size);
  case 'donut':return donut(size);
  case 'cone':return cone(size,planet);
  case 'log':return log(size,planet==='sharp'?.2:planet?.5:.1);
  case 'acorn':return acorn(size);
 }
 return null;
}

// Distance from a point to the surface, negative inside
const near=new V();
export function shapeGap(s,v){s.core(v,near);const l=near.distanceTo(v);const g=l-s.rad(v,near);return s.clip?Math.max(g,s.clip(v)):s.foot?Math.max(g,-v.y):g}
// The point of the surface that a planet pulls v toward, and which way is up there
export function shapeContact(s,v){
 const c=s.core(v,new V()),up=v.clone().sub(c);
 if(up.lengthSq()<1e-12)up.set(0,1,0);up.normalize();
 return {center:c,r:s.rad(v,c),up};
}

// Height of the surface above and below, as parts of the piece's height, for the ordinary (upright) colliders.
export function columnOf(s,x,z){
 const h=s.size[1],v=new V(x,0,z);
 if(GROUNDS.includes(s.kind)){const c=s.column?s.column(x,z):groundColumn(s,x,z);return c&&[c[0]/h,c[1]/h]}
 let mid=h/2,best=Infinity;
 for(let i=1;i<24;i++){v.y=h*i/24;const g=shapeGap(s,v);if(g<best){best=g;mid=v.y}}
 if(s.foot){v.y=1e-4;if(shapeGap(s,v)>0)return null;mid=1e-4} // thin at its rim: measure up from the ground
 else if(best>0)return null;
 const edge=(a,b)=>{for(let i=0;i<22;i++){const m=(a+b)/2;v.y=m;if(shapeGap(s,v)<=0)a=m;else b=m}return a};
 return [edge(mid,h+1e-4)/h,s.foot?0:Math.max(0,edge(mid,-1e-4)/h)];
}

// The true surface where a straight line meets it. A collider made of flat faces or of heights on a grid is a few millimetres off,
// and worse, it leans by several degrees from one face to the next: a kart, which lies as the ground does, then turned in clicks.
// So the faces only say about where the line meets the piece, and this moves that point onto the curve the pull is made from.
// Where the line only grazes the surface there is no telling: there the faces stay as they are, with a smooth change in between.
// dip(shape): the radius toward d, for a piece whose skin is not everywhere as far from its inner shape as its pull says.
const GRAZE=.12,CLEAR=.3; // how squarely a line has to meet the surface, as a cosine
export function onSkin(s,dip=null){
 const at=new V(),c=new V(),n=new V();
 const off=()=>{s.core(at,c);n.copy(at).sub(c);const l=n.length();if(l<1e-6)return NaN;n.multiplyScalar(1/l);return l-(dip?dip(n):s.rad(at,c))};
 // The point is p + v t (metres). most: how far from the faces the skin can be. -> the better t
 return (px,py,pz,vx,vy,vz,t,most)=>{
  const len=Math.hypot(vx,vy,vz);if(!(len>1e-9)||!Number.isFinite(t))return t;
  let to=t,square=1;
  for(let i=0;i<4;i++){
   at.set(px+vx*to,py+vy*to,pz+vz*to);if(s.clip&&s.clip(at)>-.02)return t;
   const gap=off(),along=(n.x*vx+n.y*vy+n.z*vz)/len;if(!(Math.abs(along)>GRAZE))return t;
   square=Math.min(square,Math.abs(along));const by=gap/along/len;to-=by;
   if(!(Math.abs(to-t)*len<most))return t;
   if(Math.abs(by)*len<1e-5)break;
  }
  return t+(to-t)*smooth((square-GRAZE)/(CLEAR-GRAZE));
 };
}

// Where any straight line goes into the solid and comes out of it, on the true surface: for a piece that lies on its side under a
// turned gravity. Every step along the line is as long as the way to the surface, so none is stepped over.
// -> (p, v, out): fills out with [in, out, in, out, ...] as parts of v, in order, and returns how many stretches there are.
export function throughShape(s){
 const at=new V(),mid=new V(s.at?.[0]||0,s.size[1]/2,s.at?.[1]||0),R=Math.hypot(...s.size)/2+.1,sure=s.kind==='acorn'?.7:1; // (an acorn's radius varies: no telling exactly how far)
 const cut=s.foot?v=>Math.max(shapeGap(s,v),-v.y):v=>shapeGap(s,v);
 return (px,py,pz,vx,vy,vz,out)=>{
  const len=Math.hypot(vx,vy,vz);if(!(len>1e-9))return 0;const x=vx/len,y=vy/len,z=vz/len;
  const b=(px-mid.x)*x+(py-mid.y)*y+(pz-mid.z)*z,c=(px-mid.x)**2+(py-mid.y)**2+(pz-mid.z)**2-R*R,h=b*b-c;if(h<=0)return 0;
  const end=-b+Math.sqrt(h),gap=t=>{at.set(px+x*t,py+y*t,pz+z*t);return s.about?.(at)||cut(at)};let t=-b-Math.sqrt(h),n=0,inside=false;
  for(let i=0;i<400&&t<end;i++){
   const g=gap(t);
   if(inside?g>=0:g<=0){inside=!inside;if(inside)out[n*2]=t/len;else out[n++*2+1]=t/len;t+=.002;continue}
   const go=Math.abs(g)*sure;
   if(go<.002){ // at the surface: over it if the line goes on through, along it if it only touches
    if(gap(t+.002)<0===inside){t+=.002;continue}
    let a=t,b=t+.002;for(let k=0;k<12;k++){const m=(a+b)/2;if(gap(m)<0===inside)a=m;else b=m}
    inside=!inside;if(inside)out[n*2]=a/len;else out[n++*2+1]=a/len;t=b;continue;
   }
   t+=go;
  }
  if(inside)out[n++*2+1]=t/len;return n;
 };
}
