// How the editor shows a pull: its space filled with one see-through colour, and straight line segments that stream along the pull
// toward its centre. field: play/fieldShapes.js. All in the piece's own metres; k is its scale, which the holder applies again.
import {rimOf} from '../play/bends.js';
import {outlineSkin} from './groundSkin.js';
import * as T from 'three';
import {shared} from './materials.js';

const V=T.Vector3,TINT=0xb562ff,PALE=0xf3ecff,LINES=34;
// ---- surfaces: {at,n} grids as triangles
function sheet(tri,nu,nv,f){
 const at=(i,j)=>f(i/nu,j/nv);
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);tri.push(a,b,c,a,c,d)}
}
const ringAt=(a,q,y)=>new V(Math.cos(a)*q,y,Math.sin(a)*q),TAU=Math.PI*2;
// The skin of a shape with rounded edges, lift metres above it
function skinOf(shape,lift){
 const tri=[],c=new V(),[w,h,d]=shape.size,e=Math.max(.05,lift+.05);
 if(shape.kind==='donut'){
  const r=shape.r+lift;
  sheet(tri,48,20,(u,v)=>{const a=u*TAU,b=v*TAU,n=new V(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b));return {at:ringAt(a,shape.ring,shape.r).addScaledVector(n,r),n}});
  return tri;
 }
 if(shape.kind==='drawn'){const g=outlineSkin(shape,lift),P=g.attributes.position,N=g.attributes.normal;for(const i of g.index.array)tri.push({at:new V().fromBufferAttribute(P,i),n:new V().fromBufferAttribute(N,i)});return tri}
 if(shape.strip){stripSkin(tri,shape,lift);return tri}
 const on=v=>{shape.core(v,c);const n=v.clone().sub(c).normalize();return {at:c.clone().addScaledVector(n,shape.rad(v,c)+lift),n}};
 const x=w/2+e,z=d/2+e,y0=-e,y1=h+e,N=18,X=u=>(u*2-1)*x,Y=u=>y0+(y1-y0)*u,Z=u=>(u*2-1)*z;
 for(const s of [-1,1]){
  sheet(tri,N,N,(a,b)=>on(new V(s*x,Y(a),Z(b))));
  sheet(tri,N,N,(a,b)=>on(new V(X(a),s<0?y0:y1,Z(b))));
  sheet(tri,N,N,(a,b)=>on(new V(X(a),Y(b),s*z)));
 }
 return tri;
}
// Round a bent strip: both faces, and a half round between them along every edge and end
function stripSkin(tri,shape,lift){
 const {strip}=shape,rim=rimOf(shape),deep=shape.thick/2,edge=v=>{const {up,out,nu,no}=rim.at(v*rim.all);return {up:up+nu*lift,out:out+no*lift,nu,no}};
 const {from,to,half,at}=strip,long=Math.max(24,Math.min(110,Math.ceil((to-from)/.9))),mix=(e,v,way)=>{const {up,out,nu,no}=edge(v);return {at:e.p.clone().addScaledVector(e.n,up).addScaledVector(way,out),n:e.n.clone().multiplyScalar(nu).addScaledVector(way,no)}};
 for(const k of shape.ride?[1]:[1,-1])sheet(tri,long,1,(u,v)=>{const e=at(from+(to-from)*u,(v*2-1)*half);const n=e.n.multiplyScalar(k);return {at:e.p.addScaledVector(n,deep+lift),n}});
 if(shape.ride)return; // (it pulls on that side only)
 for(const k of [1,-1])sheet(tri,long,8,(u,v)=>{const e=at(from+(to-from)*u,k*half);return mix(e,v,e.o.multiplyScalar(k))});
 if(strip.closed||strip.flat)return;
 for(const k of [1,-1]){
  const s=k>0?to:from;
  sheet(tri,1,8,(u,v)=>{const e=at(s,(u*2-1)*half);return mix(e,v,e.t.multiplyScalar(k))});
  for(const m of [1,-1])sheet(tri,6,8,(u,v)=>{const e=at(s,m*half),b=u*Math.PI/2;return mix(e,v,e.t.multiplyScalar(k*Math.sin(b)).addScaledVector(e.o,m*Math.cos(b)))});
 }
}
// The walls of a flat field or a hollow, with sharp corners. open: without the front and back
function wallsOf(kind,[w,h,d],open){
 const tri=[],R=Math.min(w,d)/2,x=w/2,z=d/2,box=!kind||kind==='flat'||kind==='block';
 if(box){
  for(const s of [-1,1]){
   sheet(tri,1,1,(a,b)=>({at:new V(s*x,a*h,(b*2-1)*z),n:new V(-s,0,0)}));
   sheet(tri,1,1,(a,b)=>({at:new V((a*2-1)*x,s<0?0:h,(b*2-1)*z),n:new V(0,-s,0)}));
   if(!open)sheet(tri,1,1,(a,b)=>({at:new V((a*2-1)*x,b*h,s*z),n:new V(0,0,-s)}));
  }
 }else if(kind==='log')sheet(tri,48,1,(u,v)=>{const a=u*TAU,n=new V(-Math.cos(a),-Math.sin(a),0);return {at:new V(-n.x*x,x-n.y*x,(v*2-1)*z),n}});
 else{
  const cone=kind==='cone',l=Math.hypot(R,h);
  sheet(tri,48,1,(u,v)=>({at:ringAt(u*TAU,cone?R*(1-v):R,v*h),n:cone?ringAt(u*TAU,-h/l,-R/l):ringAt(u*TAU,-1,0)}));
  for(const y of cone?[0]:[0,h])sheet(tri,48,1,(u,v)=>({at:ringAt(u*TAU,R*v,y),n:new V(0,y?-1:1,0)}));
 }
 return tri;
}
// Evenly spread places on a skin: many are thrown at it, and those furthest apart are kept. The same ones every time.
function spread(tri,count){
 let s=9241;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,sums=[],ab=new V(),ac=new V();let sum=0;
 for(let i=0;i<tri.length;i+=3)sums.push(sum+=ab.subVectors(tri[i+1].at,tri[i].at).cross(ac.subVectors(tri[i+2].at,tri[i].at)).length());
 if(!(sum>0))return [];
 const many=[];
 for(let i=0;i<count*8;i++){
  const t=rnd()*sum;let lo=0,hi=sums.length-1;while(lo<hi){const m=lo+hi>>1;if(sums[m]<t)lo=m+1;else hi=m}
  let u=rnd(),v=rnd();if(u+v>1){u=1-u;v=1-v}
  const [a,b,c]=[tri[lo*3],tri[lo*3+1],tri[lo*3+2]],mix=k=>a[k].clone().multiplyScalar(1-u-v).addScaledVector(b[k],u).addScaledVector(c[k],v);
  many.push({at:mix('at'),n:mix('n').normalize(),near:Infinity});
 }
 const out=[];let next=many[0];
 while(out.length<count&&next){out.push(next);let far=null;for(const p of many){p.near=Math.min(p.near,p.at.distanceToSquared(next.at));if(!far||p.near>far.near)far=p}next=far}
 return out;
}
// Each stream: from, to, and at (metres along it) where the surface is that he stands on
function streams(field,body,reach){
 const [w,h,d]=field.size;
 if(field.flat){
  const up=field.sense(new V(0,h/2,0)).up,down=up.clone().negate(),long=Math.abs(up.x)*w+Math.abs(up.y)*h+Math.abs(up.z)*d;
  const [s,t]=Math.abs(up.y)>.5?[new V(w,0,0),new V(0,0,d)]:Math.abs(up.x)>.5?[new V(0,h,0),new V(0,0,d)]:[new V(w,0,0),new V(0,h,0)],step=Math.sqrt(s.length()*t.length()/16);
  const ns=Math.max(2,Math.min(14,Math.round(s.length()/step))),nt=Math.max(2,Math.min(14,Math.round(t.length()/step))),out=[];
  for(let i=0;i<ns;i++)for(let j=0;j<nt;j++){const m=new V(0,h/2,0).addScaledVector(s,(i+.5)/ns-.5).addScaledVector(t,(j+.5)/nt-.5);out.push({from:m.clone().addScaledVector(up,long/2),to:m.addScaledVector(down,long/2),ground:long})}
  return out;
 }
 const c=new V();
 if(!field.hollow)return spread(skinOf(field,0),LINES).map(({at,n})=>{const to=field.core(at,c).clone();return {from:at.clone().addScaledVector(n,reach),to,ground:reach}});
 if(body)return spread(skinOf(body,0),LINES).map(({at})=>{const from=body.core(at,c).clone();return {from,to:at,ground:from.distanceTo(at)}});
 return spread(wallsOf(field.kind,field.size,field.open),LINES).map(({at,n})=>{
  // back from the wall for as long as it is still the nearest one
  const most=Math.max(w,h,d),step=most/60,p=at.clone();let len=0;
  while(len<most){p.copy(at).addScaledVector(n,len+step);const s=field.sense(p);if(s.past>0||!s.up||s.up.dot(n)<.8)break;len+=step}
  return {from:at.clone().addScaledVector(n,len),to:at,ground:len};
 }).filter(s=>s.ground>0);
}
// ---- drawing
const live=(m,extra)=>{ // the clock and the opacity are set as it is drawn, so copies of the material (ghosts, pictures) run too
 m.onBeforeRender=(r,s,c,g,mat)=>{const u=mat.uniforms;u.opacity.value=mat.opacity;extra?.(r,u);mat.uniformsNeedUpdate=true};
 m.castShadow=m.receiveShadow=false;m.userData.noBatch=true;return m;
};
const fillMat=opacity=>new T.ShaderMaterial({transparent:true,opacity,depthWrite:false,side:T.DoubleSide,
 uniforms:{color:{value:new T.Color(TINT)},opacity:{value:opacity}},
 vertexShader:'varying vec3 vN,vP;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*p;}',
 fragmentShader:`uniform vec3 color;uniform float opacity;varying vec3 vN,vP;
void main(){float rim=1.-abs(dot(normalize(vN),normalize(vP)));gl_FragColor=vec4(color,opacity*(1.+2.2*rim*rim*rim));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
function fill(tri,k,opacity){
 const pos=[],nor=[];for(const {at,n} of tri){pos.push(at.x/k[0],at.y/k[1],at.z/k[2]);nor.push(n.x*k[0],n.y*k[1],n.z*k[2])}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
 const m=live(new T.Mesh(g,fillMat(opacity)));m.renderOrder=6;return m;
}
const size=new T.Vector4();
const lineMat=()=>new T.ShaderMaterial({transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide,
 uniforms:{color:{value:new T.Color(PALE)},opacity:{value:.9},time:{value:0},wide:{value:2},tall:{value:800},gap:{value:2}},
 vertexShader:`attribute vec3 other;attribute vec4 run;uniform float wide,tall,gap;varying vec4 vR;varying float vS;
void main(){
 vec4 p=modelViewMatrix*vec4(position,1.),o=modelViewMatrix*vec4(other,1.);vR=run;
 vec3 way=normalize((o.xyz-p.xyz)*(run.x>0.?-1.:1.)),side=cross(way,normalize(p.xyz));
 float px=max(.05,-p.z)*2./(projectionMatrix[1][1]*tall); // a screen dot at this distance, so a line is as thick near and far
 vS=gap/px; // how many dots a segment has: far away they fade out before they turn into specks
 p.xyz+=side/max(length(side),.05)*run.w*wide*.5*px;gl_Position=projectionMatrix*p;
}`,
 // run: metres along, where the ground is, its own start, side
 fragmentShader:`uniform vec3 color;uniform float opacity,time,gap;varying vec4 vR;varying float vS;
void main(){
 float s=vR.x,f=fract((s/gap)-time*.45+vR.z),e=fwidth(s/gap)*1.5;
 float a=smoothstep(0.,min(gap*.8,vR.y*.35),s)*mix(.16,1.,smoothstep(0.,e,f)*(1.-smoothstep(.5-e,.5,f)))*(1.-.85*smoothstep(vR.y,vR.y+gap*1.5,s))*smoothstep(4.,16.,vS);
 gl_FragColor=vec4(color,opacity*a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
function flow(list,k,gap){
 const pos=[],other=[],run=[],idx=[],put=(a,v)=>a.push(v.x/k[0],v.y/k[1],v.z/k[2]);
 list.forEach(({from,to,ground},i)=>{
  const long=from.distanceTo(to),n=pos.length/3,own=(i*.6180339)%1;
  for(const [p,o,s] of [[from,to,0],[to,from,long]])for(const side of [-1,1]){put(pos,p);put(other,o);run.push(s,ground,own,side)}
  idx.push(n,n+1,n+2,n+1,n+3,n+2);
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('other',new T.Float32BufferAttribute(other,3));g.setAttribute('run',new T.Float32BufferAttribute(run,4));g.setIndex(idx);
 const mat=lineMat();mat.uniforms.gap.value=gap;
 const m=live(new T.Mesh(g,mat),(r,u)=>{u.time.value=shared.time.value;r.getCurrentViewport(size);u.tall.value=size.w;u.wide.value=Math.max(1.3,size.w/290)});
 m.renderOrder=7;m.raycast=()=>{};return m;
}
// body: the plain shape of a hollow ball, ring or acorn, whose skin is its wall
export function fieldLook(field,k,{reach=10,body=null}={}){
 const g=new T.Group(),big=Math.min(...field.size),IN=.05; // just inside the walls and under the ground, so the skin never flickers against them
 if(field.sense)g.add(fill(body?skinOf(body,-IN):wallsOf(field.kind,field.size.map(v=>v-IN),field.open),k,.13));
 else{const inner=fill(skinOf(field,-IN*2),k,.16);g.add(fill(skinOf(field,reach),k,.09),inner)}
 g.add(flow(streams(field,body,reach),k,Math.max(.8,Math.min(9,field.sense?big*.3:(reach+big/2)*.28))));
 return g;
}
