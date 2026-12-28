// Land bent along a curve: an arch, a tunnel, a half-pipe and a loop. Each is one strip with round edges. Its inner shape is the
// strip's middle sheet, which has no thickness, so Lad is pulled to the nearest part of the strip on either side of it.
//
// The curve lies in the x, y plane as straight lines and arcs, and the strip is as wide along z everywhere. A loop's lanes also
// drift sideways, so that the way out passes beside the way in. (Then z is measured along the axis its ring is bent round, and
// the whole is turned by `lean`, so that both lanes run along the piece.)
//
// A loop is a stretch of road: its ends are cut square, to lie flush against other ground, and its pull stops there too. Lad runs
// on at one end and off at the other. The other three pull him all the way round, over their rims and ends.
import {Vector3 as V} from 'three';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),TAU=Math.PI*2;
export const BENDS=['arch','tunnel','halfpipe','loop'];

const line=(ax,ay,bx,by)=>({ax,ay,ux:(bx-ax),uy:(by-ay),len:Math.hypot(bx-ax,by-ay)});
const arc=(cx,cy,R,from,sweep)=>({cx,cy,R,from,sweep,len:R*Math.abs(sweep)});
// The point of a piece of the curve at s metres along it, and the way it runs there
function spot(g,s,out){
 if(g.R){const a=g.from+s/g.R*Math.sign(g.sweep),k=Math.sign(g.sweep),c=Math.cos(a),n=Math.sin(a);out.x=g.cx+g.R*c;out.y=g.cy+g.R*n;out.tx=-n*k;out.ty=c*k}
 else{out.tx=g.ux/g.len;out.ty=g.uy/g.len;out.x=g.ax+out.tx*s;out.y=g.ay+out.ty*s}
 return out;
}
// How far along a piece of the curve its nearest point to (x, y) is
function nearestOn(g,x,y){
 if(!g.R)return clamp(((x-g.ax)*g.ux+(y-g.ay)*g.uy)/g.len,0,g.len);
 let a=(Math.atan2(y-g.cy,x-g.cx)-g.from)*Math.sign(g.sweep);a=((a%TAU)+TAU)%TAU;
 const all=Math.abs(g.sweep);return g.R*(a<=all?a:a-all<TAU-a?all:0); // past the ends: the nearer one
}

// path: pieces that follow on one another. half: half the flat width. drift: metres sideways per metre along
function strip(kind,size,r,path,half,{drift=0,lean=0,closed=false,foot=false,cut=0,hold=0}={}){
 const segs=path.filter(g=>g.len>1e-6);let long=0;for(const g of segs){g.s0=long;long+=g.len;g.k=g.R?drift*(1-r/g.R):drift} // (Lad runs round the inside of a loop, which is shorter)
 let aside=0;for(const g of segs){g.z0=aside;aside+=g.k*g.len}
 let last=segs[0],lastAt=0; // where core() found its last answer
 const cos=Math.cos(lean),sin=Math.sin(lean),q={},side=(g,s)=>g.z0+g.k*s-aside/2,v=new V();
 const inside=(p,o)=>o.set(p.x*cos-p.z*sin,p.y,p.x*sin+p.z*cos),outside=(p,o)=>o.set(p.x*cos+p.z*sin,p.y,-p.x*sin+p.z*cos);
 const far=(g,s,z)=>{spot(g,s,q);return (v.x-q.x)**2+(v.y-q.y)**2+Math.max(0,Math.abs(z-side(g,s))-half)**2};
 // The same, straight to it by the slope of the distance, for a point near the lane. null when that is not sure to find the nearest
 function along(g,s,z){
  if(g.R){const ro=Math.hypot(v.x-g.cx,v.y-g.cy);if(ro<g.R*.6||ro>g.R*1.6||Math.abs(z-side(g,s))-half>g.R*.3)return null}
  for(let i=0;i<8;i++){
   spot(g,s,q);const dz=z-side(g,s),over=Math.max(0,Math.abs(dz)-half),x=q.x-v.x,y=q.y-v.y;
   const slope=x*q.tx+y*q.ty-Math.sign(dz)*g.k*over,bend=(g.R?1-(x*(q.x-g.cx)+y*(q.y-g.cy))/(g.R*g.R):1)+(over>0?g.k*g.k:0);if(!(bend>.2))return null;
   const to=clamp(s-slope/bend,0,g.len),by=Math.abs(to-s);s=to;if(by<1e-8)return s;
  }
  return s;
 }
 function core(p,out=new V()){
  inside(p,v);let best=Infinity,seg=segs[0],at=0;
  for(const g of segs){
   let s=nearestOn(g,v.x,v.y),d=far(g,s,v.z);
   if(drift&&Math.abs(v.z-side(g,s))>half&&(v.x-q.x)**2+(v.y-q.y)**2<best){ // (q: its nearest point as seen from the side. No other is nearer)
    // Past the edge of a lane that drifts, a little further along can be nearer
    const quick=along(g,s,v.z);if(quick!==null){const e=far(g,quick,v.z);if(e<d){d=e;s=quick}if(d<best){best=d;seg=g;at=s}continue}
    const n=g.R?10:1;let lo=0,hi=g.len;
    if(n>1){let k=0,m=Infinity;for(let i=0;i<=n;i++){const e=far(g,g.len*i/n,v.z);if(e<m){m=e;k=i}}lo=g.len*Math.max(0,k-1)/n;hi=g.len*Math.min(n,k+1)/n}
    for(let i=0;i<34;i++){const a=lo+(hi-lo)*.382,b=lo+(hi-lo)*.618;if(far(g,a,v.z)<far(g,b,v.z))hi=b;else lo=a}
    const t=(lo+hi)/2,e=far(g,t,v.z);if(e<d){d=e;s=t}
   }
   if(d<best){best=d;seg=g;at=s}
  }
  spot(seg,at,q);last=seg;lastAt=at;const z=side(seg,at);
  return outside(v.set(q.x,q.y,clamp(v.z,z-half,z+half)),out);
 }
 // The middle sheet at s metres along and z metres across: the point, the way along the curve (t, without the drift), the way
 // up from it (n), and past the long edge on the far side the way out (o)
 const spare=cut?half*Math.abs(sin)*cos+r:0;
 function at(s,z=0){
  let g=segs[0];for(const k of segs)if(s>=k.s0-1e-9)g=k;
  if(cut&&!g.R){const end=g===segs[0]?0:1,far=end?(s-g.s0)/g.len:1-s/g.len;s-=z*sin*cos*Math.min(1,far*g.len/(g.len-spare))} // square to the lane at its end
  const wide=Math.hypot(1,g.k),m=spot(g,g.R?clamp(s-g.s0,0,g.len):s-g.s0,{}),turn=(x,y,w)=>outside(new V(x,y,w),new V());
  return {p:turn(m.x,m.y,side(g,s-g.s0)+z),t:turn(m.tx,m.ty,0),n:turn(-m.ty,m.tx,0),o:turn(-m.tx*g.k/wide,-m.ty*g.k/wide,1/wide)};
 }
 // past(v): metres past the ends, where the pull stops. holds(v): inside a ring, where the pull reaches all the way across
 return {kind,size,r,rad:()=>r,core,strip:{from:spare,to:long-spare,half,closed,at,segs,flat:foot||!!cut,
  // the way up from the middle sheet at the last point that core() gave
  up:out=>{spot(last,lastAt,q);return outside(new V(-q.ty,q.tx,0),out)}},
  clip:foot?p=>-p.y:cut?p=>Math.abs(p.x)-cut:null,past:cut?p=>Math.abs(p.x)-cut:null,
  hold,holds:hold?p=>(inside(p,v),Math.hypot(v.x,v.y-size[1]/2)<hold&&Math.abs(p.z)<size[2]/2):null};
}

// How much deeper the earth is drawn than the grass (gfx/bentLand.js), and on which face of ordinary land there is no grass at all
// (1 the upper or outer one, -1 the other). `covered` land is grass all over.
export const turfOf=(shape,props)=>props?.sides==='covered'?0:clamp(shape.r*.16,.05,.16),grassFace=shape=>shape.kind==='tunnel'?-1:1;
// The earth that lies deeper: {side: the face without grass, 0 when both have it, in: how much deeper}. It does so round the edge as well,
// between the lips of the grass, and that is where he stands there: on what is drawn.
export const bareFace=(shape,props)=>shape.strip&&turfOf(shape,props)?{side:props?.planet?0:-grassFace(shape),in:turfOf(shape,props)}:null;
// How deep at a spot of the surface. c: 1 on the upper face, 0 at the rim, -1 on the lower face. A lip ends .62 round the edge, more or less.
export function earthAt(bare,c){
 const a=Math.acos(clamp(bare.side?-c*bare.side:Math.abs(c),-1,1)),t=clamp((a-.45)/.4,0,1);return bare.in*t*t*(3-2*t);
}
// The same for the pull of one that is a planet, which carries him on its surface
export function lipped(shape,props){
 const bare=bareFace(shape,props),up=new V(),d=new V();
 if(bare)shape.rad=(v,c)=>{const l=d.copy(v).sub(c).length();return l<1e-9?shape.r:shape.r-earthAt(bare,d.dot(shape.strip.up(up))/l)};
 return shape;
}

// size: the piece's real size in metres. planet false: an arch stands on feet cut flat
export function bentShape(kind,size,planet=true){
 const [w,h,d]=size;
 if(kind==='tunnel'){
  const r=Math.min(w*.07,d*.3),R=w/2-r;
  return strip(kind,[w,w,d],r,[arc(0,w/2,R,-Math.PI/2,TAU)],d/2-r,{closed:true,hold:R});
 }
 if(kind==='halfpipe'){
  const r=Math.min(.06*Math.min(w,2*h),d*.3),x=w/2-r,R=Math.min(h-2*r,x);
  return strip(kind,size,r,[line(-x,h-r,-x,r+R),arc(-x+R,r+R,R,Math.PI,Math.PI/2),line(-x+R,r,x-R,r),arc(x-R,r+R,R,-Math.PI/2,Math.PI/2),line(x,r+R,x,h-r)],d/2-r);
 }
 if(kind==='arch'){
  const r=Math.min(.06*Math.min(w,2*h),d*.3),x=w/2-r,low=planet?r:0,top=h-r,R=Math.min(top-low,x);
  return strip(kind,size,r,[line(-x,low,-x,top-R),arc(-x+R,top-R,R,Math.PI,-Math.PI/2),line(-x+R,top,x-R,top),arc(x-R,top-R,R,Math.PI/2,-Math.PI/2),line(x,top-R,x,low)],d/2-r,{foot:!planet});
 }
 // A loop: in along the ground, once round, and out beside where it came in
 const r=Math.min(h*.052,d*.07),R=h/2-r,gap=r*.7,lean=Math.asin(Math.min(.6,(d+gap)/4/(Math.PI*(R-r)))),cos=Math.cos(lean),move=Math.PI*(R-r)*Math.sin(lean); // each lane lies this far from the middle
 const half=Math.max(.2,(Math.min(move-gap/2,d/2-move)-r)/cos),run=(w/2-move*Math.tan(lean))*cos+half*Math.sin(lean)*cos+r;
 return strip(kind,size,r,[line(-run,r,0,r),arc(0,h/2,R,-Math.PI/2,TAU),line(0,r,run,r)],half,{drift:Math.tan(lean),lean,cut:w/2,hold:R});
}
