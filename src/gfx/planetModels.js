// Models for the round land pieces (parts/planetLand.js). Each is wrapped tightly over the piece's own shape, so what you see is
// exactly what is solid. A pattern grows with its piece: the same
// streaks, rings, drips and sprinkles at every size, while their edges stay as crisp as on a small one (inks.js).
import * as THREE from 'three';
import {terrainMaterial} from './terrainMaterial.js';
import {terrainEarth} from './terrainBlock.js';
import {pickedColour} from './paletteShades.js';
import {BARK,BARK_HALF,BARK_FLAT,WOOD,PLANKS,barkUV} from './inks.js';
import {geometry,grassSkin,toPart,scaleOf} from './planetMesh.js';

const TAU=Math.PI*2,V=THREE.Vector3;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const random=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
// A colour the maker picked comes out as picked. painted() warms the colours it is given (dark ones most, see terrainMaterial.js), so that is taken off first
const pick=(part,key,design,warmed=true)=>{
 const own=pickedColour(part?.props?.$look?.palette?.[key]),c=new THREE.Color(own||design);
 return own&&warmed?c.setRGB(c.r**(1/.75),c.g**(1/.9),c.b):c;
};

const mats={};
// Painted: the terrain's own light and broad drift of colour. Glossy: a soft wide shine, for a nut's shell and icing.
const painted=(ink=null)=>mats['painted'+(ink?.key||'')]||=terrainMaterial({rotate:false,warm:[1.06,1.02,.96],cool:[.92,.94,.98],freq:[1/9,1/9,1/9],ink});
const glossy=(key,shine,light,own=0)=>mats[key]||=new THREE.MeshPhongMaterial({vertexColors:true,shininess:shine,specular:light,emissive:own}); // own: a little self-light, so that the side away from the sun stays warm
function mesh(geo,mat){const m=new THREE.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;return m}
const tone=(c,k)=>c.clone().multiplyScalar(k),blend=(a,b,t)=>a.clone().lerp(b,clamp(t,0,1));

// ---- a bent sheet. at(u, v) -> {p: point in metres, c: colour}; u and v run 0..1. round: u closes on itself.
// Normals come from the bent sheet itself, so modelled ridges and lips catch the light. out(p): roughly which way is outward.
// cuts: row numbers where the sheet is divided into several, for several materials. The pieces share their edge points and
// normals exactly, so nothing shows between them; the answer is then a list.
function sheet(cols,rows,at,{round=false,out,cuts}={}){
 const pts=[],pos=[],nor=[],uv=[],col=[],W=cols+1,a=new V(),b=new V(),n=new V();
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const q=at(i/cols,j/rows);pts.push(round&&i===cols?{...q,p:pts[j*W].p,c:pts[j*W].c}:q)}
 const P=(i,j)=>pts[clamp(j,0,rows)*W+(round?(i+cols)%cols:clamp(i,0,cols))].p;
 let turn=0;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const {p,c,t}=pts[j*W+i];a.subVectors(P(i+1,j),P(i-1,j));b.subVectors(P(i,j+1),P(i,j-1));
  if(a.lengthSq()<1e-8){const k=j?rows-1:1;a.subVectors(P(i+1,k),P(i-1,k))} // the row has closed to a point
  n.crossVectors(a,b).normalize();turn+=n.dot(out(p));pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push(...(t||[i/cols,j/rows]));col.push(c.r,c.g,c.b);
 }
 const flip=turn<0;if(flip)for(let i=0;i<nor.length;i++)nor[i]=-nor[i];
 const make=(from,to)=>{
  const idx=[],part=(a,k)=>a.slice(from*W*k,(to+1)*W*k);
  for(let j=0;j<to-from;j++)for(let i=0;i<cols;i++){const A=j*W+i,B=A+1,C=A+W,D=C+1;if(flip)idx.push(A,C,B,B,C,D);else idx.push(A,B,C,B,D,C)}
  return geometry(part(pos,3),part(nor,3),part(uv,2),idx,part(col,3));
 };
 if(!cuts)return make(0,rows);
 const ends=[0,...cuts,rows];return ends.slice(1).map((to,i)=>make(ends[i],to));
}
// The outline of a shape turned round an upright axis: from the bottom middle to the top middle, as points {q, y, nq, ny, run}
function outlineRings(shape,steps){
 // Walk the directions round the middle and find the skin on each, then measure along it
 const mid=shape.size[1]*.5,top=Math.hypot(shape.size[0]/2,shape.size[1])+1,p=new V(),c=new V(),rings=[];
 const gap=(q,y)=>{shape.core(p.set(q,y,0),c);return p.distanceTo(c)-shape.rad(p,c)};
 for(let i=0;i<=steps;i++){
  const a=-Math.PI/2+Math.PI*i/steps,dq=Math.max(0,Math.cos(a)),dy=Math.sin(a);let lo=0,hi=top;
  for(let k=0;k<30;k++){const m=(lo+hi)/2;if(gap(dq*m,mid+dy*m)<0)lo=m;else hi=m}
  const q=dq*lo,y=mid+dy*lo,e=.004,nq=gap(q+e,y)-gap(Math.max(-1,q-e),y),ny=gap(q,y+e)-gap(q,y-e),l=Math.hypot(nq,ny)||1;
  const end=i===0||i===steps;rings.push({q:end?0:q,y,nq:end?0:nq/l,ny:end?Math.sign(dy):ny/l});
 }
 let run=0;rings.forEach((r,i)=>{if(i)run+=Math.hypot(r.q-rings[i-1].q,r.y-rings[i-1].y);r.run=run});
 return rings;
}
// A point of that outline by its distance along it, lifted off the skin
function along(rings){
 const total=rings.at(-1).run;
 const find=s=>{s=clamp(s,0,total);let i=1;while(i<rings.length-1&&rings[i].run<s)i++;const a=rings[i-1],b=rings[i],t=(s-a.run)/((b.run-a.run)||1),m=k=>a[k]+(b[k]-a[k])*t,l=Math.hypot(m('nq'),m('ny'))||1;return {q:m('q'),y:m('y'),nq:m('nq')/l,ny:m('ny')/l}};
 const at=(s,a,lift=0)=>{const r=find(s),q=r.q+r.nq*lift;return new V(Math.cos(a)*q,r.y+r.ny*lift,Math.sin(a)*q)};
 const where=y=>{for(let i=1;i<rings.length;i++)if(rings[i].y>=y){const a=rings[i-1],b=rings[i];return a.run+(b.run-a.run)*(y-a.y)/((b.y-a.y)||1)}return total};
 return {total,find,at,where};
}
// A lip: how far a sheet stands off what it lies on, m metres in from its edge. It rises in a short round curve.
const lipRise=(m,thick)=>{const t=clamp(m/thick,0,1);return thick*Math.sqrt(1-(1-t)*(1-t))};

export function acornModel(shape,part){
 const [w,h]=shape.size,g=new THREE.Group(),scale=scaleOf(part),nut=pick(part,'nut','#eba454'),cap=pick(part,'cap','#a06a40');
 const o=along(outlineRings(shape,64)),mid=new V(0,h*.5,0),out=p=>new V().subVectors(p,mid),seam=o.where(.6*w),knob=o.total-.105*w,cols=clamp(Math.round(24+w*1.6),30,60);
 // The nut, one smooth shell: pale at its tip, warm at the belly, in the cap's shade at the top
 g.add(mesh(toPart(sheet(cols,26,(u,v)=>{const t=v*1.06,s=seam*t;return {p:o.at(s,u*TAU),c:tone(nut,1.18+.3*(1-smooth(t/.2))-.5*smooth((t-.8)/.2))}},{round:true,out}),scale),glossy('nut',26,0x6a5236,0x4a2a10)));
 // The cap: rows of scales like roof shingles, each row tucked under the one above. The rows overlap, so none has to match the next.
 const rows=clamp(Math.round(6+w*.03),6,8),len=(knob-seam)/rows,thick=clamp(w*.02,.07,.2);
 g.add(mesh(toPart(sheet(cols,14,(u,v)=>({p:o.at(seam*.985+(o.total-seam*.985)*v,u*TAU),c:tone(cap,.55)}),{round:true,out}),scale),painted()));
 for(let k=0;k<rows;k++){
  const low=seam+len*k-(k?len*.22:len*.3),q=o.find(low+len*.6).q,n=Math.max(7,Math.round(q*TAU/(len*1.25))),side=w>12?10:6,shift=(k&1)*.5,long=k===rows-1?knob-low+len*.25:len*1.62,steps=[0,.035,.09,.18,.34,.6,1];
  const light=.92+.16*k/rows;
  g.add(mesh(toPart(sheet(n*side,steps.length-1,(u,v)=>{
   const f=u*n%1,x=Math.abs(2*f-1),t=steps[Math.round(v*(steps.length-1))],tip=len*.5*(1-Math.sqrt(Math.max(0,1-x*x*.98))),s=low+tip+(long-tip)*t;
   const puff=1-.55*x**4,rise=lipRise(t*long,thick)*(1-.96*smooth((t-.12)/.88))*puff; // tapers away under the next row
   return {p:o.at(s,(u*n+shift)/n*TAU,rise+.004),c:tone(cap,light*(1.12-.5*smooth((t-.3)/.35))*(1-.2*x**6))};
  },{round:true,out}),scale),painted()));
 }
 // The stalk, broken off short: it follows the knob that Lad stands on, with a pale broken end
 const stem=tone(cap,.74),from=knob-.012*w,prof=[[0,-.004],[.03,.012],[.2,.014],[.5,.012],[.66,.012],[.72,.008],[.74,.003],[1,.003]];
 g.add(mesh(toPart(sheet(24,prof.length-1,(u,v)=>{const j=Math.round(v*(prof.length-1)),[t,lift]=prof[j];return {p:o.at(from+(o.total-from)*t,u*TAU,lift*Math.min(w,15)),c:j>5?tone(nut,1.2):tone(stem,j?.9+.25*t:.6)}},{round:true,out}),scale),painted()));
 return g;
}

export function logModel(shape,part){
 const [w,,d]=shape.size,R=w/2,r=shape.r,g=new THREE.Group(),scale=scaleOf(part),bark=pick(part,'bark','#b27a4c'),wood=pick(part,'wood','#f7d99c');
 const out=p=>new V(p.x,p.y-R,0),ridges=clamp(Math.round(R*TAU/1.15),9,30),deep=clamp(R*.05,.05,.13);
 // How far the bark runs: along the side and part of the way round the edge
 const arc=.62,flat=d/2-r,total=flat+r*arc,over=(s)=>{const e=Math.abs(s)-flat;if(e<=0)return {q:R,z:s,nq:1,nz:0};const a=e/r;return {q:R-r+r*Math.cos(a),z:Math.sign(s)*(flat+r*Math.sin(a)),nq:Math.cos(a),nz:Math.sign(s)*Math.sin(a)}};
 const spot=(s,a,lift)=>{const k=over(s),q=k.q+k.nq*lift;return new V(Math.cos(a)*q,R+Math.sin(a)*q,k.z+k.nz*lift)};
 const size=R/1.5;if(size>1.01){bigLog();return g}
 // Bark: long grooves that waver from end to end. The mesh follows them, so a groove is never chopped up between its points.
 const cut=clamp(R*.05,.07,.16),long=clamp(Math.round(d/.9),8,44),ends=[0,.3,.8,1.6,3].map(k=>k*cut/(2*total)),wave=i=>{const k=(i%ridges)*2.39996;return m=>{const s=m/size;return .24*Math.sin(s*.5+k*3)+.13*Math.sin(s*1.15+k*5)}},waves=Array.from({length:ridges},(_,i)=>wave(i));
 const steps=[...ends,...Array.from({length:long},(_,i)=>ends.at(-1)+(1-2*ends.at(-1))*(i+1)/(long+1)),...ends.map(k=>1-k).reverse()],side=[0,.13,.3,.5,.7,.87];
 g.add(mesh(toPart(sheet(ridges*side.length,steps.length-1,(u,v)=>{
  const s=-total+2*total*steps[Math.round(v*(steps.length-1))],m=total-Math.abs(s),n=Math.round(u*ridges*side.length)%(ridges*side.length),i=Math.floor(n/side.length),f=side[n%side.length];
  const a=(i+f+waves[i](s)*(1-f)+waves[(i+1)%ridges](s)*f)/ridges*TAU,groove=1-smooth(Math.min(f,1-f)/.27);
  const lift=m<1e-6?-.09:lipRise(m,cut)-groove*deep*smooth(m/(cut*2));
  return {p:spot(s,a,lift),c:tone(bark,(1.04-.36*groove)*(m<cut*.5?1.08:1))};
 },{round:true,out}),scale),painted()));
 // Cut ends: pale wood, growth rings a little off centre, darker toward the bark
 const rim=over(total),rq=rim.q+.02,n=44,ringsN=clamp(Math.round(R*1.3),3,7);
 for(const e of [-1,1])g.add(mesh(toPart(sheet(n,ringsN*6+2,(u,v)=>{
  const a=u*TAU,q=rq*v,k=Math.max(0,q-(R-r)),z=e*(d/2-r+Math.sqrt(Math.max(0,r*r-k*k))),t=v*(ringsN+.45)*(1+.05*Math.sin(a+1)*(1-v)),line=1-smooth((.5-Math.abs(t%1-.5))/.17);
  return {p:new V(Math.cos(a)*q,R+Math.sin(a)*q,z),c:tone(v>.94?blend(wood,bark,.35):wood,t<.3?.84:1.12-.18*line)};
 },{round:true,out:()=>new V(0,0,e)}),scale),painted()));
 return g;
 // A log thicker than normal: the same grooves and rings, enlarged, on a smooth skin. The shader draws them, with edges as many
 // metres wide as if the log had more and smaller marks instead
 function bigLog(){
  const cut=clamp(R*.05,.07,.16),ends=[0,.3,.8,1.6,3].map(k=>k*cut/(2*total)),long=clamp(Math.round(d/3),4,24),sharp=Math.max(1,ridges/PLANKS),cols=clamp(Math.round(28+R*4),36,72);
  const steps=[...ends,...Array.from({length:long},(_,i)=>ends.at(-1)+(1-2*ends.at(-1))*(i+1)/(long+1)),...ends.map(k=>1-k).reverse()];
  const z=steps.length-1,skins=sheet(cols,z,(u,v)=>{
   const s=-total+2*total*steps[Math.round(v*(steps.length-1))],m=total-Math.abs(s);
   return {p:spot(s,u*TAU,m<1e-6?-.09:lipRise(m,cut)),c:tone(bark,m<cut*.5?1.08:1),t:barkUV(u*PLANKS,s/size,sharp,deep)};
  },{round:true,out,cuts:[3,4,z-4,z-3]});
  [BARK_FLAT,BARK_HALF,BARK,BARK_HALF,BARK_FLAT].forEach((ink,i)=>g.add(mesh(toPart(skins[i],scale),painted(ink))));
  const rim=over(total),rq=rim.q+.02,rings=3,clear=clamp(Math.round(R*1.3),3,7)/rings,rows=12,band=.25/(rows*clear),outs=[...Array.from({length:rows},(_,i)=>i/rows*(.94-band)),.94-band,.94+band,1];
  for(const e of [-1,1])g.add(mesh(toPart(sheet(cols,outs.length-1,(u,v)=>{
   const j=Math.round(v*(outs.length-1)),x=outs[j],a=u*TAU,q=rq*x,k=Math.max(0,q-(R-r)),z=e*(d/2-r+Math.sqrt(Math.max(0,r*r-k*k)));
   return {p:new V(Math.cos(a)*q,R+Math.sin(a)*q,z),c:j>rows?blend(wood,bark,.35):wood,t:[x*(rings+.45)*(1+.05*Math.sin(a+1)*(1-x)),clear]};
  },{round:true,out:()=>new V(0,0,e)}),scale),painted(WOOD)));
 }
}

export function donutModel(full,part){
 // Worked out as a donut of normal thickness and enlarged (big), so that it has the same drips and sprinkles. What makes an edge crisp
 // keeps its size in metres (fine): the icing's lip, and the gap under it.
 const big=Math.abs(full.r/1.6-1)<1e-6?1:full.r/1.6,fine=1/Math.max(1,big),r=full.r/big,R=full.ring/big,g=new THREE.Group(),scale=scaleOf(part).map(v=>v/big),iced=(part?.props?.coat||'iced')!=='grass';
 const around=clamp(Math.round(24+R*big*3),36,80),tube=clamp(Math.ceil(Math.PI/Math.acos(1-.015/Math.max(full.r,.2))),14,40);
 const dough=pick(part,'dough','#f2ba70'),icing=pick(part,'icing','#ff8fb8',false);
 // The icing's wavy edge: broad round drips, fewer round the tight inside of the ring. Outside: side 0, inside: side 1
 const k1=Math.max(5,Math.round(R*TAU/7)),k2=Math.max(3,Math.round(k1*.62)),i1=Math.max(4,Math.round((R-r)*TAU/6)),i2=Math.max(3,Math.round(i1*.6));
 const edge=(a,side)=>side?.12+.12*Math.sin(a*i1+1.7)+.06*Math.sin(a*i2+5):.10+.16*Math.sin(a*k1)+.09*Math.sin(a*k2+1);
 const sheet=(from,to,lift,color,cols=around,steps=null)=>{
  const rows=steps?steps.length-1:tube;
  const pos=[],nor=[],uv=[],col=[],idx=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const a=i/cols*TAU,f=steps?steps[j]:j/rows,t=from(a)+(to(a)-from(a))*f,c=Math.cos(t),s=Math.sin(t),q=R+(r+lift(f,a,t))*c,k=color(a,t,f);
   pos.push(Math.cos(a)*q,r+(r+lift(f,a,t))*s,Math.sin(a)*q);nor.push(Math.cos(a)*c,s,Math.sin(a)*c);
   uv.push(a*R/4,t*r/4);col.push(k.r,k.g,k.b);
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const A=j*(cols+1)+i,B=A+1,C=A+cols+1,D=C+1;idx.push(A,C,B,B,C,D)}
  return geometry(pos,nor,uv,idx,col);
 };
 if(!iced){
  const white=new THREE.Color(1,1,1);
  return grassSkin(sheet(()=>-Math.PI/2,()=>Math.PI*1.5,()=>0,()=>white),part,scale);
 }
 // The dough drops away under the icing, so that it never shows through
 const under=(f,a,t)=>-.15*fine*smooth((Math.min(t-edge(a,0),Math.PI-edge(a,1)-t)*r/fine-.1)/.5);
 g.add(mesh(toPart(sheet(()=>-Math.PI/2,()=>Math.PI*1.5,under,(a,t)=>{const m=Math.abs(Math.sin(t)+.12)/.2;return tone(blend(dough,new THREE.Color('#ffe6b0'),.75*(1-smooth(m))),.97+.1*Math.sin(t))}),scale),painted()));
 // Icing: a sheet that rises out of the dough in one short round lip
 const thick=.07*fine,wide=r*2.6,lips=[[0,-.1],[.05,.02],[.14,.055],[.34,.07]].map(p=>p.map(v=>v*fine));
 const steps=[...lips.map(([m])=>m/wide),...Array.from({length:11},(_,i)=>.34*fine/wide+(1-.68*fine/wide)*(i+1)/12),...lips.map(([m])=>1-m/wide).reverse()];
 const lip=f=>{const m=Math.min(f,1-f)*wide;for(let i=1;i<lips.length;i++)if(m<=lips[i][0]+1e-6){const [x,p]=lips[i-1],[y,q]=lips[i];return p+(q-p)*(m-x)/(y-x)}return thick};
 const gloss=glossy('icing',55,0x553344,0x301420);
 g.add(mesh(toPart(sheet(a=>edge(a,0),a=>Math.PI-edge(a,1),lip,(a,t,f)=>icing.clone().multiplyScalar(Math.min(f,1-f)*wide<.1*fine?.9:1),Math.max(around,k1*14,96),steps),scale),gloss));
 g.add(sprinkles(R,r,thick,edge,scale,big));return g;
}
// Sprinkles: little rods, spread evenly over the icing. They shrink and grow with the donut, but on a big one they stand up no higher.
function sprinkles(R,r,thick,edge,scale,big){
 const flat=1/Math.max(1,big),round=big>1.5;
 const onIcing=(p,up)=>{const l=Math.hypot(p.x,p.z)||1,x=p.x/l*R,z=p.z/l*R,k=p.x-x,y=p.y-r,m=p.z-z,d=(r+up)/(Math.hypot(k,y,m)||1);p.set(x+k*d,r+y*d,z+m*d)}; // a big one bends with the icing under it
 const rnd=random(77),area=TAU*R*r*2.4,count=clamp(Math.round(area/6),16,220),colors=['#fff6da','#6fd3e8','#ffe05c','#9be37a','#ff6d6d','#b79bff'].map(c=>new THREE.Color(c));
 const rod=new THREE.CapsuleGeometry(.13,.42,round?4:1,round?12:6),P=rod.attributes.position,N=rod.attributes.normal,pos=[],nor=[],uv=[],col=[],idx=[],v=new V(),q=new THREE.Quaternion(),spin=new THREE.Quaternion(),up=new V(0,1,0),n=new V(),used=[],spots=[];
 for(let i=0,tries=0;i<count&&tries<count*6;tries++){
  const a=rnd()*TAU,t=.5+rnd()*(Math.PI-1);if(t<edge(a,0)+.12||t>Math.PI-edge(a,1)-.12)continue;
  const at=new V(Math.cos(a)*(R+r*Math.cos(t)),r+r*Math.sin(t),Math.sin(a)*(R+r*Math.cos(t)));
  if(used.some(u=>u.distanceToSquared(at)<2.2))continue;used.push(at);spots.push(at.toArray());
  n.set(Math.cos(a)*Math.cos(t),Math.sin(t),Math.sin(a)*Math.cos(t));
  q.setFromUnitVectors(up,n).multiply(spin.setFromAxisAngle(up,rnd()*TAU)).multiply(spin.setFromAxisAngle(new V(1,0,0),Math.PI/2));
  const c=colors[i%colors.length],start=pos.length/3,lift=thick+.02/Math.max(1,big);if(!round)at.addScaledVector(n,lift);
  for(let k=0;k<P.count;k++){v.fromBufferAttribute(P,k).applyQuaternion(q);const up=v.dot(n)*flat;v.addScaledVector(n,up/flat*(flat-1)).add(at);if(round)onIcing(v.addScaledVector(n,-up),lift+up);pos.push(v.x,v.y,v.z);v.fromBufferAttribute(N,k).applyQuaternion(q);nor.push(v.x,v.y,v.z);uv.push(0,0);col.push(c.r,c.g,c.b)}
  for(const k of rod.index.array)idx.push(start+k);i++;
 }
 rod.dispose();const m=mesh(toPart(geometry(pos,nor,uv,idx,col),scale),mats.sprinkle||=new THREE.MeshLambertMaterial({vertexColors:true}));m.name='sprinkles';m.userData.spots=spots;return m;
}

// A hill in one of the Terrain Block's looks. Covered: grass all over. Stepped and Strata: bare earth with a cap of grass
// hanging over it. The earth is one closed skin from the tip to the middle of the underside.
export function coneModel(shape,part){
 const [w,h]=shape.size,g=new THREE.Group(),scale=scaleOf(part),planet=!shape.foot,pal=part?.props?.$look?.palette,look=part?.props?.sides||'stepped';
 const all=outlineRings(shape,Math.round((planet?72:96)*clamp(w/h,1,4))).filter(r=>r.y>=0),mid=new V(0,h*.35,0),out=p=>new V().subVectors(p,mid),cols=Math.max(clamp(Math.round(22+w*1.8),30,64),Math.min(160,Math.ceil(Math.PI*Math.sqrt(w/2/.06)))),white=new THREE.Color(1,1,1);
 // As ordinary land it ends in a sharp rim on the ground
 if(!planet){const k=all.findIndex(r=>r.y>.01);all.splice(0,k,{q:w/2,y:0,nq:all[k].nq,ny:all[k].ny});let run=0;all.forEach((r,i)=>{if(i)run+=Math.hypot(r.q-all[i-1].q,r.y-all[i-1].y);r.run=run})}
 const o=along(all),foot=planet?o.where(shape.r*.6):0;
 const base=mat=>{if(!planet)g.add(mesh(toPart(sheet(cols,1,(u,v)=>({p:v?o.at(0,u*TAU):new V(),c:tone(white,.8),t:[.37,.37]}),{round:true,out:()=>new V(0,-1,0)}),scale),mat))};
 if(look==='covered'){
  const n=clamp(Math.round(o.total/(planet?1.2:.5)),14,48);
  if(!planet)base(terrainEarth(pal).strata());
  g.add(grassSkin(sheet(cols,n,(u,v)=>{const s=o.total*v;return {p:o.at(s,u*TAU),c:planet?white:tone(white,.7+.3*smooth(s/1.1))}},{round:true,out}),part,scale));return g;
 }
 const capAt=o.where(h*.6),earth=terrainEarth(pal),hide=capAt+h*.06; // above this the earth sinks away under the grass
 const layers=look==='stepped'?earth.stepped(hide-foot).map(l=>({...l,s1:hide-l.from,s0:hide-l.to})):[{inset:0,s1:hide,s0:foot,mat:earth.strata()}];
 layers.at(-1).s0=0;layers[0].s1=o.total;layers.reverse(); // now from the bottom up
 // How far the skin lies in at s: each layer at its own depth, with a soft round groove where two meet
 const soft=.26,sunk=s=>{
  let i=layers.findIndex(l=>s<l.s1);if(i<0)i=layers.length-1;const l=layers[i];let d=l.inset,groove=0;
  for(const [k,at] of [[i-1,l.s0],[i+1,l.s1]])if(layers[k]){const t=smooth(Math.abs(s-at)/soft);d+=(layers[k].inset-l.inset)/2*(1-t);groove=Math.max(groove,1-t)}
  return {d:d*.8+.06*groove+.22*smooth((s-hide)/(h*.06)),groove};
 };
 const lines=[0],cuts=[];
 layers.forEach((l,i)=>{
  const a=i?l.s0:0,b=l.s1,near=[.08,.17,soft];if(i){cuts.push(lines.length-1);for(const k of near)if(a+k<(a+b)/2)lines.push(a+k)}
  const from=lines.at(-1),to=i<layers.length-1?b-soft:b,n=Math.max(1,Math.ceil((to-from)/(planet?Math.min(1.3,shape.r*.3):1.3)));for(let k=1;k<=n;k++)if(from+(to-from)*k/n>from+.01)lines.push(from+(to-from)*k/n);
  if(i<layers.length-1){for(const k of [.17,.08])if(b-k>lines.at(-1)+.01)lines.push(b-k);lines.push(b)}
 });
 // Down the skin the painting follows its own metres, but stands still where the skin lies flat: that is one layer, cut through
 const run=[0];for(let i=1;i<lines.length;i++){const m=o.find((lines[i]+lines[i-1])/2);run.push(run[i-1]+(lines[i]-lines[i-1])*(1-smooth((Math.abs(m.ny)-.75)/.2)))}
 const wide=Math.max(...all.map(r=>r.q))*TAU,tiles=earth.seam(wide),down=look==='strata'?earth.band:earth.tile;
 const skins=sheet(cols,lines.length-1,(u,v)=>{
  const j=Math.round(v*(lines.length-1)),s=lines[j],k=sunk(s),y=o.find(s).y;
  return {p:o.at(s,u*TAU,!planet&&s===0?0:-k.d),c:tone(white,(.82+.18*smooth(y/h*1.6))*(1-.2*k.groove)),t:[u*tiles,run[j]/down]};
 },{round:true,out,cuts});
 skins.forEach((k,i)=>g.add(mesh(toPart(k,scale),layers[i].mat)));base(layers[0].mat);
 // Grass over the peak, with a scalloped, rounded lip
 // (the scallops keep their size in metres: a larger hill has more of them, and a thin one shallower ones)
 const about=o.find(capAt).q*TAU,lobes=clamp(Math.round(about/2.6),6,120),drop=Math.min(clamp(h*.06,.25,.7),about/lobes*.28),thick=clamp(h*.024,.13,.21);
 const lip=a=>capAt-drop*(.5+.5*Math.sin(a*lobes))-drop*.45*Math.sin(a*Math.max(2,Math.round(lobes*.4))+1),edge=[0,.1,.28,.55,.8,1.05],body=10;
 g.add(grassSkin(sheet(Math.max(cols,lobes*10),edge.length+body-1,(u,v)=>{
  const a=u*TAU,j=Math.round(v*(edge.length+body-1)),from=lip(a),m=j<edge.length?edge[j]*thick*1.4:thick*1.47+(o.total-from-thick*1.47)*(j-edge.length+1)/body;
  const s=from+m,fade=smooth((o.total-s)/(h*.25));
  return {p:o.at(s,a,j?lipRise(m,thick)*(.25+.75*fade):-.16),c:tone(white,j===0?.55:j===1?.72:j===2?.9:1)};
 },{round:true,out}),part,scale));
 return g;
}
