// Land bent along a curve: an arch, a tunnel, a half-pipe and a loop. Each is one strip with round edges. Its inner shape is the
// strip's middle sheet, which has no thickness, so Lad is pulled to the nearest part of the strip on either side of it. A strip too
// thick for one round edge has two, with a flat wall between: its inner shape is then a slab, `core` metres to either side of the sheet.
//
// The curve lies in the x, y plane as straight lines and arcs, and the strip is as wide along z everywhere. A loop's lanes also
// drift sideways, so that the way out passes beside the way in. (Then z is measured along the axis its ring is bent round, and
// the whole is turned by `lean`, so that both lanes run along the piece.)
//
// A loop is a stretch of road: its ends are cut square, to lie flush against other ground. It comes with a pull of its own (RIDES), on
// the inside of the lane only: Lad runs on at one end, once round, and off at the other. That pull stops at the ends and the long edges,
// and there is none on the outside. As a planet a loop has round ends, and like the others it pulls him all the way round, over its rims and ends.
import {Vector3 as V} from 'three';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),TAU=Math.PI*2,NUDGE=1e-3;
export const BENDS=['arch','tunnel','halfpipe','loop','pipe'];
// Pieces that hold him to the upper side of their lane as soon as they are placed, without being a planet
export const RIDES=new Set(['land_loop']);
// The edge that every size keeps, in metres: how far down it a lip of grass hangs does not grow with the piece
export const LIP=1.08;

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
function strip(kind,size,{r,core:deep=0},path,half,{drift=0,lean=0,closed=false,foot=false,cut=0,hold=0,stop=0,ride=false}={}){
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
 const midOf=g=>{const m=spot(g,0,{});return -m.x*sin+side(g,0)*cos}; // how far aside a straight lane lies
 function core(p,out=new V()){
  inside(p,v);let best=Infinity,seg=segs[0],at=0,end=null;
  for(const g of segs){
   if(stop&&!g.R&&(g===segs[0]?-p.x:p.x)>stop){ // past the end of a lane that ends square to the way it runs, and not to its drift
    const m=midOf(g),w=half*cos,x=Math.sign(p.x)*stop,z=clamp(p.z,m-w,m+w),d=(p.x-x)**2+(p.y-g.ay)**2+(p.z-z)**2;if(d<best){best=d;seg=g;at=0;end=[x,g.ay,z]}continue;
   }
   let s=nearestOn(g,v.x,v.y),d=far(g,s,v.z);
   if(drift&&Math.abs(v.z-side(g,s))>half&&(v.x-q.x)**2+(v.y-q.y)**2<best){ // (q: its nearest point as seen from the side. No other is nearer)
    // Past the edge of a lane that drifts, a little further along can be nearer
    const quick=along(g,s,v.z);if(quick!==null){const e=far(g,quick,v.z);if(e<d){d=e;s=quick}if(d<best){best=d;seg=g;at=s;end=null}continue}
    const n=g.R?10:1;let lo=0,hi=g.len;
    if(n>1){let k=0,m=Infinity;for(let i=0;i<=n;i++){const e=far(g,g.len*i/n,v.z);if(e<m){m=e;k=i}}lo=g.len*Math.max(0,k-1)/n;hi=g.len*Math.min(n,k+1)/n}
    for(let i=0;i<34;i++){const a=lo+(hi-lo)*.382,b=lo+(hi-lo)*.618;if(far(g,a,v.z)<far(g,b,v.z))hi=b;else lo=a}
    const t=(lo+hi)/2,e=far(g,t,v.z);if(e<d){d=e;s=t}
   }
   if(d<best){best=d;seg=g;at=s;end=null}
  }
  spot(seg,at,q);last=seg;lastAt=at;if(end)return out.set(...end);const z=side(seg,at);
  if(deep)return slab(z,out);
  return outside(v.set(q.x,q.y,clamp(v.z,z-half,z+half)),out);
 }
 // The nearest point of a thick strip's slab, once core() has found the nearest one of its middle sheet. (Only a strip that does not drift)
 function slab(z,out){
  const n=(v.x-q.x)*-q.ty+(v.y-q.y)*q.tx,up=clamp(n,-deep,deep),across=clamp(v.z,z-half,z+half);
  out.set(q.x-q.ty*up,q.y+q.tx*up,across);
  if(out.distanceToSquared(v)>1e-10)return out;
  // Inside it: head for the nearest face
  const s=last.s0+lastAt,ends=closed?Infinity:Math.min(s,long-s),face=deep-Math.abs(n),edge=half-Math.abs(v.z-z);
  if(ends<face&&ends<edge){const k=s<long/2?NUDGE:-NUDGE;out.x+=q.tx*k;out.y+=q.ty*k}
  else if(edge<face)out.z-=(v.z<z?-1:1)*NUDGE;
  else{const k=(n<0?-1:1)*NUDGE;out.x+=q.ty*k;out.y-=q.tx*k}
  return out;
 }
 // The middle sheet at s metres along and z metres across: the point, the way along the curve (t, without the drift), the way
 // up from it (n), and past the long edge on the far side the way out (o)
 const spare=cut||stop?half*Math.abs(sin)*cos+r+(stop?r*cos:0):0;
 function at(s,z=0){
  let g=segs[0];for(const k of segs)if(s>=k.s0-1e-9)g=k;
  if(spare&&!g.R){const end=g===segs[0]?0:1,far=end?(s-g.s0)/g.len:1-s/g.len;s-=z*sin*cos*Math.min(1,far*g.len/(g.len-spare))} // square to the lane at its end
  const wide=Math.hypot(1,g.k),m=spot(g,g.R?clamp(s-g.s0,0,g.len):s-g.s0,{}),turn=(x,y,w)=>outside(new V(x,y,w),new V());
  return {p:turn(m.x,m.y,side(g,s-g.s0)+z),t:stop&&!g.R?new V(1,0,0):turn(m.tx,m.ty,0),n:turn(-m.ty,m.tx,0),o:turn(-m.tx*g.k/wide,-m.ty*g.k/wide,1/wide)};
 }
 // For a loop that is no planet: how far past the ends or a long edge of its lane, or on its far side, the last point is that core() was asked for
 const off=p=>{inside(p,v);spot(last,lastAt,q);const aside=2*(Math.abs(v.z-side(last,lastAt))-half),up=(v.x-q.x)*-q.ty+(v.y-q.y)*q.tx;return Math.max(Math.abs(p.x)-cut,aside,up>0?-1:1)};
 // past(v): metres past the ends, where the pull stops. holds(v): inside a ring, where the pull reaches all the way across
 return {kind,size,r,thick:2*(r+deep),rad:()=>r,core,strip:{from:spare,to:long-spare,half,closed,at,segs,flat:foot||!!cut,
  // the way up from the middle sheet at the last point that core() gave
  up:out=>{spot(last,lastAt,q);return outside(new V(-q.ty,q.tx,0),out)}},
  clip:foot?p=>-p.y:cut?p=>Math.abs(p.x)-cut:null,past:ride?off:cut?p=>Math.abs(p.x)-cut:null,ride,
  hold,holds:hold?p=>(inside(p,v),Math.hypot(v.x,v.y-size[1]/2)<hold&&Math.abs(p.z)<size[2]/2):null};
}

// Round the edge of a strip, u metres from the end of its upper face to the end of the lower one: how far up from the middle sheet and
// how far out the surface is there, and the way it faces (nu, no).
export function rimOf({r,thick}){
 const deep=thick/2-r,quarter=Math.PI/2*r,all=2*(quarter+deep);
 const at=u=>{
  if(u>quarter&&u<all-quarter)return {up:deep-(u-quarter),out:r,nu:0,no:1};
  const low=u>=all-quarter&&u>quarter,a=low?Math.PI-(all-u)/r:u/r,nu=Math.cos(a),no=Math.sin(a);return {up:(low?-deep:deep)+r*nu,out:r*no,nu,no};
 };
 // Places from a to b that are close enough together for it to look round. fine: at most this far apart near the upper or lower end, for what is painted there
 const steps=(a,b,fine=Infinity,upper=true,lower=true)=>{
  const marks=[a,...[quarter,all-quarter].filter(m=>m>a+1e-6&&m<b-1e-6&&deep),b],out=[a],round=Math.sqrt(.08*r);
  for(let i=1;i<marks.length;i++){
   const from=marks[i-1],to=marks[i],wall=deep&&from>=quarter-1e-6&&to<=all-quarter+1e-6;let u=from;
   while(u<to-1e-6){const near=upper&&u<LIP*1.4||lower&&all-u<LIP*1.4,most=Math.min(wall?2:round,near?fine:Infinity),n=Math.max(1,Math.ceil((to-u)/most-1e-6));u=n===1?to:u+(to-u)/n;out.push(u)}
  }
  return out;
 };
 return {all,at,steps};
}
// How much deeper the earth is drawn than the grass (gfx/bentLand.js), and on which face of ordinary land there is no grass at all
// (1 the upper or outer one, -1 the other, 0 when both have grass). `covered` land is grass all over.
export const turfOf=(shape,props)=>props?.sides==='covered'?0:clamp(shape.r*.16,.05,.16),grassFace=shape=>shape.grass??(shape.kind==='tunnel'?-1:1);
// The earth that lies deeper: {side: the face without grass, 0 when both have it, in: how much deeper}. It does so round the edge as well,
// between the lips of the grass, and that is where he stands there: on what is drawn.
export const bareFace=(shape,props)=>shape.strip&&turfOf(shape,props)?{side:props?.planet?0:-grassFace(shape),in:turfOf(shape,props),tight:Math.min(1,LIP/shape.r)}:null;
// How deep at a spot of the surface. c: 1 on the upper face, 0 at the rim, -1 on the lower face. A lip ends .62 round the edge, more or less.
export function earthAt(bare,c){
 const a=Math.acos(clamp(bare.side?-c*bare.side:Math.abs(c),-1,1)),k=bare.tight??1,t=clamp((a/k-.45+.15*(1-k))/(.4+.55*(1-k)),0,1);return bare.in*t*t*(3-2*t);
}
// The same for the pull of one that is a planet, which carries him on its surface
export function lipped(shape,props){
 const bare=bareFace(shape,props),up=new V(),d=new V();
 if(bare)shape.rad=(v,c)=>{const l=d.copy(v).sub(c).length();return l<1e-9?shape.r:shape.r-earthAt(bare,d.dot(shape.strip.up(up))/l)};
 return shape;
}

// How thick a strip is when nothing says so. Levels from before thickness was a setting have pieces like that: theirs came from the size.
export function usualThickness(kind,[w,h,d]){
 return 2*(kind==='tunnel'||kind==='pipe'?Math.min(w*.07,d*.3):kind==='loop'?Math.min(h*.052,d*.07):Math.min(.06*Math.min(w,2*h),d*.3));
}
// The same strip with sharp edges, for where it meets other land (terrain/pipeLand.js): its faces lie where they did, and between them the
// edges reach as far as the round ones do at their furthest. by: how far the middle sheet reaches past that of the round one
export const SHARP=.12;
export function squared(shape){
 const {strip:{segs,half,closed,flat}}=shape,by=Math.max(0,shape.r-SHARP),ends=!closed&&!flat,path=segs.map(g=>({...g})),a=spot(segs[0],0,{}),b=spot(segs.at(-1),segs.at(-1).len,{});
 if(ends){path.unshift(line(a.x-a.tx*by,a.y-a.ty*by,a.x,a.y));path.push(line(b.x,b.y,b.x+b.tx*by,b.y+b.ty*by))}
 return Object.assign(strip(shape.kind,shape.size,{r:SHARP,core:shape.thick/2-SHARP},path,half+by,{closed,foot:flat}),{grass:shape.grass,set:shape.set,by});
}
// The most a strip can be, for there to be a way through
export const mostThickness=(kind,[w,h,d])=>kind==='tunnel'?w*.4:kind==='pipe'?Math.min(w,h)*.4:kind==='loop'?Math.min(h*.2,d*.2):Math.min(w*.45,h*.6);
// size: the piece's real size in metres. planet false: an arch stands on feet cut flat. thick: metres, 0 for the usual
// A pipe: the one shape behind an arch, a tunnel and a half-pipe. Each of its settings leaves the others alone.
//   open: how much of one side is missing, 0..1. 0 is a closed tunnel. From there the two edges draw apart, and at 1 the whole side is gone,
//     so that two straight legs are left. to: the side that opens: 'down' (an arch), 'up' (a half-pipe), 'left' or 'right'
//   corner: how round it is, 0..1. 1 is as round as its width and height allow. Near 0 it has a flat top and straight walls
//   grass: 'outside', 'inside' or 'both'
export const PIPE={open:0,to:'down',corner:1,grass:'outside'};
// The same out of a piece's own settings, where the opening and the corners are percentages
// Those settings themselves, for the piece and for a pull of the same shape (parts/gravityShape.js)
export const PIPE_SETTINGS={
  opening:{type:'number',label:'Opening (%)',default:0,min:0,max:100,step:5,tip:'How much of one side is missing. 0 is a closed tunnel. At 100 the whole side is gone, as in an arch or a half-pipe.'},
  openTo:{type:'select',label:'Opens',options:[['down','Down (arch)'],['up','Up (half-pipe)'],['left','Left'],['right','Right']].map(([value,label])=>({value,label})),default:'down',tip:'Which side the opening is on.'},
  corners:{type:'number',label:'Roundness (%)',default:100,min:0,max:100,step:5,tip:'100 is as round as its size allows. Lower gives a flat top and straight walls.'}
};
export const PIPE_PROPS=Object.keys(PIPE_SETTINGS);
export const pipeSet=p=>({open:(p?.opening??0)/100,to:p?.openTo||'down',corner:(p?.corners??100)/100,grass:p?.grassOn||'outside'});
const TURNS={down:0,right:1,up:2,left:3};
function pipeShape(size,edge,t,half,planet,set){
 const {open,to,corner,grass}={...PIPE,...set},turn=TURNS[to]??0,[w,h]=size,[W,H]=turn%2?[h,w]:[w,h],{r,core:deep}=edge,x=W/2-t,gap=clamp(+open||0,0,1)*W/2,shut=gap<.02;
 // Drawn as if it opens downward, from the middle (or the left edge) of the bottom, up the left side and over. The bottom corners curl in
 // through the angle `a`, which gets less as it opens: 0 is a straight leg
 const top=H-t,foot=gap>=W/2-1e-6&&turn===0&&!planet,least=Math.min(t*1.04,x);let a=Math.PI/2,R=Math.min(x,(top-t)/2),low=t;
 const inner=Math.max(0,x-gap); // how far the bottom reaches in from the middle of a leg
 for(let i=0;i<24;i++){const full=Math.max(least,Math.min(x,(top-low)/(1+Math.sin(a))));R=least+(full-least)*clamp(+corner,0,1);const b=shut||inner>=R?Math.PI/2:Math.acos(1-inner/R);a=(a+b)/2;low=foot?0:shut?t:r+deep*Math.sin(a)}
 if(foot||a<1e-3)a=0;
 const rise=R*Math.sin(a),flat=a>Math.PI/2-1e-3?x-R:0,start=shut?0:Math.min(gap,flat),up=low+rise;if(a>Math.PI/2-1e-3)a=Math.PI/2;
 const path=[];if(flat>start)path.push(line(-start,low,-flat,low));
 if(a)path.push(arc(-x+R,up,R,-Math.PI+a,-a));
 path.push(line(-x,up,-x,top-R),arc(-x+R,top-R,R,Math.PI,-Math.PI/2),line(-x+R,top,x-R,top),arc(x-R,top-R,R,Math.PI/2,-Math.PI/2),line(x,top-R,x,up));
 if(a)path.push(arc(x-R,up,R,0,-a));
 if(flat>start)path.push(line(flat,low,start,low));
 // Turn the whole to the side that opens, about the middle of the box
 const q=turn*Math.PI/2,c=Math.round(Math.cos(q)),s=Math.round(Math.sin(q)),put=(u,v)=>{v-=H/2;return [u*c-v*s,u*s+v*c+h/2]};
 for(const g of path)if(g.R){[g.cx,g.cy]=put(g.cx,g.cy);g.from+=q}else{[g.ax,g.ay]=put(g.ax,g.ay);[g.ux,g.uy]=[g.ux*c-g.uy*s,g.ux*s+g.uy*c]}
 const shape=strip('pipe',size,edge,path,half,{closed:shut,foot,hold:shut?Math.min(x,(top-t)/2):0});
 shape.grass=grass==='both'?0:grass==='inside'?-1:1;shape.set={open,to,corner,R};return shape;
}
export function bentShape(kind,size,planet=true,thick=0,set=null){
 const [w,h,d]=size,T=thick>0?clamp(thick,.1,mostThickness(kind,size)):usualThickness(kind,size),t=T/2;
 // r: how round its edges are. All the way, up to a size where that would look like a sausage. A planet's are rounder: he runs round them
 const r=kind==='loop'?t:Math.min(t,d*.3,planet===true?Math.max(2*LIP,T*.3):Math.max(LIP,T/4)),edge={r,core:t-r<1e-6?0:t-r},half=d/2-r;
 if(kind==='pipe')return pipeShape(size,edge,t,half,planet,set);
 if(kind==='tunnel'){
  const R=w/2-t;
  return strip(kind,[w,w,d],edge,[arc(0,w/2,R,-Math.PI/2,TAU)],half,{closed:true,hold:R});
 }
 if(kind==='halfpipe'){
  const x=w/2-t,R=Math.min(h-2*t,x);
  return strip(kind,size,edge,[line(-x,h-r,-x,t+R),arc(-x+R,t+R,R,Math.PI,Math.PI/2),line(-x+R,t,x-R,t),arc(x-R,t+R,R,-Math.PI/2,Math.PI/2),line(x,t+R,x,h-r)],half);
 }
 if(kind==='arch'){
  const x=w/2-t,low=planet?r:0,top=h-t,R=Math.min(top-low,x);
  return strip(kind,size,edge,[line(-x,low,-x,top-R),arc(-x+R,top-R,R,Math.PI,-Math.PI/2),line(-x+R,top,x-R,top),arc(x-R,top-R,R,Math.PI/2,-Math.PI/2),line(x,top-R,x,low)],half,{foot:!planet});
 }
 // A loop: in along the ground, once round, and out beside where it came in
 const R=h/2-r,gap=r*.7,most=(w*.38)/(Math.PI*(R-r)),steep=Math.sqrt(1-((Math.sqrt(most*most+4)-most)/2)**2),lean=Math.asin(Math.min(.6,steep,(d+gap)/4/(Math.PI*(R-r)))),cos=Math.cos(lean),move=Math.PI*(R-r)*Math.sin(lean); // each lane lies this far from the middle
 // A short loop that is very deep: its lanes stay narrow enough for their ends to be cut square before the ring begins
 const room=((w/2-move*Math.tan(lean))*cos-.5)/(Math.sin(lean)*cos),lane=Math.max(.2,Math.min(room,(Math.min(move-gap/2,d/2-move)-r)/cos)),run=(w/2-move*Math.tan(lean))*cos+lane*Math.sin(lean)*cos+r;
 return strip(kind,size,edge,[line(-run,r,0,r),arc(0,h/2,R,-Math.PI/2,TAU),line(0,r,run,r)],lane,{drift:Math.tan(lean),lean,cut:planet===true?0:w/2,stop:planet===true?w/2-r:0,ride:planet==='ride',hold:R});
}
