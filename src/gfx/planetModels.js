// Models for the round land pieces (parts/planetLand.js). Each is wrapped tightly over the piece's own shape, so what you see is
// exactly what is solid. Grain, bark and sprinkles keep their size in metres however big the piece is.
import * as THREE from 'three';
import {terrainMaterial} from './terrainMaterial.js';
import {geometry,grassSkin,toPart,scaleOf} from './planetMesh.js';

const TAU=Math.PI*2,V=THREE.Vector3;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const random=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const pick=(part,key,design)=>new THREE.Color(part?.props?.$look?.palette?.[key]||design);

// ---- painted tiles: at most two close tones in big soft shapes. They are there so that running over a big plain planet
// still looks like moving. Near white, tinted by the piece's colours; each repeats without a seam.
const tiles={};
function tile(name,w,h,draw){
 if(name in tiles)return tiles[name];
 if(typeof document==='undefined')return tiles[name]=null;
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return tiles[name]=t;
}
const none=()=>null;
// Broad wavering stripes along the log
const barkTile=()=>tile('bark',256,256,(g,w,h)=>{
 g.fillStyle='#ffffff';g.fillRect(0,0,w,h);g.fillStyle='#d9cdc4';
 for(const [x,b,k] of [[30,17,0],[118,22,2],[204,15,4]])for(const u of [-w,0,w]){
  g.beginPath();for(let y=0;y<=h;y+=8){const t=y/h*TAU;g.lineTo(x+u-b+9*Math.sin(t+k),y)}
  for(let y=h;y>=0;y-=8){const t=y/h*TAU;g.lineTo(x+u+b+9*Math.sin(t+k+.7),y)}g.fill()}
});
// Big overlapping scallops
const capTile=()=>tile('cap',256,256,(g,w,h)=>{
 g.fillStyle='#ffffff';g.fillRect(0,0,w,h);const s=w/2,r=h/2;
 for(let j=3;j>=-1;j--)for(let i=-1;i<4;i++){const x=(i+(j&1)*.5)*s,y=j*r;
  const k=g.createLinearGradient(0,y,0,y+r*1.1);k.addColorStop(0,'#d8cbc0');k.addColorStop(.5,'#f6f1ec');k.addColorStop(1,'#ffffff');
  g.fillStyle=k;g.beginPath();g.moveTo(x-s*.5,y-r*.2);g.quadraticCurveTo(x-s*.5,y+r*.75,x,y+r*1.1);g.quadraticCurveTo(x+s*.5,y+r*.75,x+s*.5,y-r*.2);g.fill()}
});
const mats={};
const painted=(key,map,opts={})=>mats[key]||=terrainMaterial({map:map(),rotate:false,warm:[1.06,1.02,.96],cool:[.93,.95,.98],freq:[1/9,1/9,1/9],...opts});
function mesh(geo,mat){const m=new THREE.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;return m}

// ---- a skin wrapped round an axis. ring(i) = {q, y, nq, ny, v, color} from one end to the other; metres.
function wrap(rings,{lie=false,centre=0,tileU=2,segs=0}={}){
 const widest=Math.max(...rings.map(r=>r.q)),n=segs||clamp(Math.round(18+widest*2.2),22,60),across=Math.max(1,Math.round(widest*TAU/tileU));
 const pos=[],nor=[],uv=[],col=[],idx=[];
 for(const r of rings)for(let i=0;i<=n;i++){
  const a=i/n*TAU,c=Math.cos(a),s=Math.sin(a);
  if(lie){pos.push(c*r.q,centre+s*r.q,r.y);nor.push(c*r.nq,s*r.nq,r.ny)}else{pos.push(c*r.q,r.y,s*r.q);nor.push(c*r.nq,r.ny,s*r.nq)}
  uv.push(i/n*(r.across??across),r.v);const k=r.color;col.push(k.r,k.g,k.b);
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const A=j*(n+1)+i,B=A+1,C=A+n+1,D=C+1;if(lie)idx.push(A,B,C,B,D,C);else idx.push(A,C,B,B,C,D)}
 return geometry(pos,nor,uv,idx,col);
}
// The outline of a shape in its half plane, found from the shape itself: from each point of the inner outline, out to the skin
function outlineRings(shape,steps,color){
 // Walk the directions round the middle and find the skin on each, then measure along it
 const mid=shape.size[1]*.5,top=shape.size[1]+1,p=new V(),c=new V(),rings=[];
 const gap=(q,y)=>{shape.core(p.set(q,y,0),c);return p.distanceTo(c)-shape.rad(p,c)};
 for(let i=0;i<=steps;i++){
  const a=-Math.PI/2+Math.PI*i/steps,dq=Math.max(0,Math.cos(a)),dy=Math.sin(a);let lo=0,hi=top;
  for(let k=0;k<30;k++){const m=(lo+hi)/2;if(gap(dq*m,mid+dy*m)<0)lo=m;else hi=m}
  const q=dq*lo,y=mid+dy*lo,e=.004,nq=gap(q+e,y)-gap(Math.max(-1,q-e),y),ny=gap(q,y+e)-gap(q,y-e),l=Math.hypot(nq,ny)||1;
  const end=i===0||i===steps;rings.push({q:end?0:q,y,nq:end?0:nq/l,ny:end?Math.sign(dy):ny/l});
 }
 let run=0;rings.forEach((r,i)=>{if(i)run+=Math.hypot(r.q-rings[i-1].q,r.y-rings[i-1].y);r.run=run});
 for(const r of rings)r.color=color(r);
 return rings;
}

export function acornModel(shape,part){
 const w=shape.size[0],g=new THREE.Group(),scale=scaleOf(part),nut=pick(part,'nut','#eba454'),cap=pick(part,'cap','#a06a40');
 const steps=clamp(Math.round(24+w),28,52),all=outlineRings(shape,steps,()=>null);
 const seam=.585*w,at=all.findIndex(r=>r.y>seam);
 const shade=(c,k)=>c.clone().multiplyScalar(k);
 // The nut: pale at the tip, warm at the belly, in shade under the cap
 const low=all.slice(0,at+1).map(r=>{const t=r.y/seam;return {...r,v:r.run/4,color:shade(nut,1.12-.12*smooth(t*2)-.38*smooth((t-.84)/.16))}});
 // Its scales: whole ones round the rim, fewer rows near the top
 const high=all.slice(at).map(r=>{const t=(r.y-seam)/(shape.size[1]-seam);return {...r,v:-(r.run-all[at].run)/2,color:shade(cap,(.86+.2*smooth(t*3))*(r.q<w*.075?.82:1))}});
 g.add(mesh(toPart(wrap(low,{tileU:2}),scale),painted('nut',none)));
 // Whole bands of scales, each with fewer round it as the cap closes in, so that no scale is squeezed to a sliver
 const count=q=>Math.max(3,Math.round(q*TAU/2.6)),bands=[];let band=[high[0]],n=count(high[0].q);
 for(let i=1;i<high.length;i++){
  band.push(high[i]);
  if(i<high.length-1&&high[i].q>.3&&count(high[i].q)<n*.74&&band.length>2){bands.push([band,n]);band=[high[i]];n=count(high[i].q)}
 }
 bands.push([band,n]);
 for(const [b,across] of bands)g.add(mesh(toPart(wrap(b.map(r=>({...r,across})),{tileU:2.6,segs:0}),scale),painted('cap',capTile)));
 return g;
}

export function logModel(shape,part){
 const [w,,d]=shape.size,R=w/2,r=shape.r,g=new THREE.Group(),scale=scaleOf(part),bark=pick(part,'bark','#b27a4c'),wood=pick(part,'wood','#f7d99c');
 const n=clamp(Math.round(3+r*1.5),4,10),long=Math.max(2,Math.round((d-2*r)/3)),rings=[];
 // From the front end to the back: round the edge, along the bark, round the other edge
 const arc=(s,i)=>{const a=i/n*Math.PI/2;return {q:R-r+r*Math.sin(a),y:s*(d/2-r+r*Math.cos(a)),nq:Math.sin(a),ny:s*Math.cos(a)}};
 for(let i=0;i<=n;i++)rings.push(arc(-1,i));
 for(let i=1;i<long;i++)rings.push({q:R,y:-(d/2-r)+(d-2*r)*i/long,nq:1,ny:0});
 for(let i=n;i>=0;i--)rings.push(arc(1,i));
 const turn=.42; // how far round the edge the bark reaches
 for(const k of rings){k.v=k.y/4;k.color=bark.clone().multiplyScalar(.95)}
 const body=rings.filter(k=>k.nq>=turn-1e-6);g.add(mesh(toPart(wrap(body,{lie:true,centre:R,tileU:4}),scale),painted('bark',barkTile)));
 // Cut ends: pale wood with three broad growth rings
 const start=body[0],pale=(q,edge)=>{const k=.5+.5*Math.cos(q/R*TAU*3.2);return wood.clone().multiplyScalar(edge?.7:.9+.1*smooth(k))};
 for(const s of [-1,1]){
  const end=[],m=20;
  for(let i=0;i<=m;i++){const q=start.q*i/m,over=Math.max(0,q-(R-r)),drop=r-Math.sqrt(Math.max(0,r*r-over*over));
   end.push({q,y:s*(d/2-drop),nq:over/r,ny:s*Math.sqrt(Math.max(0,1-(over/r)**2)),v:q/4,color:pale(q,i>m-2)})}
  if(s>0)end.reverse();g.add(mesh(toPart(wrap(end,{lie:true,centre:R,tileU:4}),scale),painted('wood',none)));
 }
 return g;
}

export function donutModel(shape,part){
 const r=shape.r,R=shape.ring,g=new THREE.Group(),scale=scaleOf(part),iced=(part?.props?.coat||'iced')!=='grass';
 const around=clamp(Math.round(24+R*3),36,80),tube=clamp(Math.ceil(Math.PI/Math.acos(1-.015/Math.max(r,.2))),14,40);
 const dough=pick(part,'dough','#f2ba70'),icing=pick(part,'icing','#ff8fb8');
 // The icing's wavy edge: drips of a fixed width, never repeating exactly
 const k1=Math.max(5,Math.round(R*TAU/7)),k2=Math.max(3,Math.round(k1*.62));
 const edge=(a,side)=>.10+.16*Math.sin(a*k1+side*1.7)+.09*Math.sin(a*k2+side*4+1);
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
 const under=(f,a,t)=>-.15*smooth((Math.min(t-edge(a,0),Math.PI-edge(a,1)-t)*r-.1)/.5);
 g.add(mesh(toPart(sheet(()=>-Math.PI/2,()=>Math.PI*1.5,under,(a,t)=>dough.clone().multiplyScalar(.93+.1*Math.sin(t))),scale),painted('dough',none)));
 // Icing: a sheet that rises out of the dough in one short round lip
 const thick=.07,wide=r*2.6,lips=[[0,-.1],[.05,.02],[.14,.055],[.34,thick]];
 const steps=[...lips.map(([m])=>m/wide),...Array.from({length:11},(_,i)=>.34/wide+(1-.68/wide)*(i+1)/12),...lips.map(([m])=>1-m/wide).reverse()];
 const lip=f=>{const m=Math.min(f,1-f)*wide;for(let i=1;i<lips.length;i++)if(m<=lips[i][0]+1e-6){const [x,p]=lips[i-1],[y,q]=lips[i];return p+(q-p)*(m-x)/(y-x)}return thick};
 const gloss=mats.icing||=new THREE.MeshPhongMaterial({vertexColors:true,shininess:55,specular:0x553344});
 g.add(mesh(toPart(sheet(a=>edge(a,0),a=>Math.PI-edge(a,1),lip,(a,t,f)=>icing.clone().multiplyScalar(Math.min(f,1-f)*wide<.1?.9:1),Math.max(around,k1*8),steps),scale),gloss));
 g.add(sprinkles(R,r,thick,edge,scale));return g;
}
// Sprinkles: little rods of one size, spread evenly over the icing
function sprinkles(R,r,thick,edge,scale){
 const rnd=random(77),area=TAU*R*r*2.4,count=clamp(Math.round(area/6),16,220),colors=['#fff6da','#6fd3e8','#ffe05c','#9be37a','#ff6d6d','#b79bff'].map(c=>new THREE.Color(c));
 const rod=new THREE.CapsuleGeometry(.13,.42,1,6),P=rod.attributes.position,N=rod.attributes.normal,pos=[],nor=[],uv=[],col=[],idx=[],v=new V(),q=new THREE.Quaternion(),spin=new THREE.Quaternion(),up=new V(0,1,0),n=new V(),used=[];
 for(let i=0,tries=0;i<count&&tries<count*6;tries++){
  const a=rnd()*TAU,t=.5+rnd()*(Math.PI-1);if(t<edge(a,0)+.12||t>Math.PI-edge(a,1)-.12)continue;
  const at=new V(Math.cos(a)*(R+r*Math.cos(t)),r+r*Math.sin(t),Math.sin(a)*(R+r*Math.cos(t)));
  if(used.some(u=>u.distanceToSquared(at)<2.2))continue;used.push(at);
  n.set(Math.cos(a)*Math.cos(t),Math.sin(t),Math.sin(a)*Math.cos(t));
  q.setFromUnitVectors(up,n).multiply(spin.setFromAxisAngle(up,rnd()*TAU)).multiply(spin.setFromAxisAngle(new V(1,0,0),Math.PI/2));
  const c=colors[i%colors.length],start=pos.length/3;at.addScaledVector(n,thick+.02);
  for(let k=0;k<P.count;k++){v.fromBufferAttribute(P,k).applyQuaternion(q).add(at);pos.push(v.x,v.y,v.z);v.fromBufferAttribute(N,k).applyQuaternion(q);nor.push(v.x,v.y,v.z);uv.push(0,0);col.push(c.r,c.g,c.b)}
  for(const k of rod.index.array)idx.push(start+k);i++;
 }
 rod.dispose();return mesh(toPart(geometry(pos,nor,uv,idx,col),scale),mats.sprinkle||=new THREE.MeshLambertMaterial({vertexColors:true}));
}

export function coneModel(shape,part){
 const white=new THREE.Color(1,1,1),h=shape.size[1];
 const rings=outlineRings(shape,clamp(Math.round(24+h),30,56),()=>white).map(r=>({...r,v:r.run/4}));
 return grassSkin(wrap(rings,{tileU:4}),part,scaleOf(part));
}
