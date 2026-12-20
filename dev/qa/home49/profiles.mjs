// Geometry review, intentionally independent of the renderer and its materials.
// --out directory writes small diagnostic PNGs in catalogue order (Node 22+).
// --slots groups the same furniture function across different themes.
// --baseline reports design flags without failing. Similarity is a prompt for
// visual inspection, never a claim that a model or interaction is good enough.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import * as zlib from 'node:zlib';
import {strict as assert} from 'node:assert';
import {flag,opt} from '../lib.mjs';
import {THREE,kit} from './world.mjs';
const {FURNITURE}=await import('../../../src/parts/kit_home.js');
const {furnitureMotion}=await import('../../../src/kits/home/furnitureMotion.js');
const {buildFurniture}=await import('../../../src/kits/home/models/furniture.js');

const out=opt('out',''),baseline=flag('baseline'),extras=flag('extras'),legacy=flag('legacy')||extras,n=80;
// Packed bitset for Jaccard. Four different angles catch common flat fronts,
// shelves, base plates, ceiling filaments and the profile of a turned piece.
const views=[[0,0],[Math.PI/2,0],[.57,.4],[0,Math.PI/2]];
const slot=flag('slots')?f=>f.builder:f=>f.set;
const pieces=FURNITURE.filter(f=>extras?f.builder==='extra':legacy?!['extra','collection'].includes(f.builder):f.builder==='collection'),sets=[...new Set(pieces.map(slot))];
let animated=0;
const errs=[],labels=new Set(),profiles=[];
const word=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b;};
function save(name,w,h,data){
  const chunk=(t,d)=>{
    const raw=Buffer.concat([Buffer.from(t),d]);
    return Buffer.concat([word(d.length),raw,word(zlib.crc32(raw))]);
  };
  const header=Buffer.concat([word(w),word(h),Buffer.from([8,2,0,0,0])]);
  const lines=Array.from({length:h},(_,i)=>Buffer.concat([Buffer.from([0]),data.subarray(i*w*3,(i+1)*w*3)]));
  writeFileSync(join(out,name+'.png'),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(Buffer.concat(lines))),chunk('IEND',Buffer.alloc(0))]));
}
function raster(g,f,ang,pitch,size,pixel){
  const z=new Float32Array(size*size).fill(-Infinity),mask=new Uint32Array(size*size/32);
  const c=Math.cos(ang),s=Math.sin(ang),d=Math.cos(pitch),t=Math.sin(pitch);
  const [w,h,l]=f.size,U=w*c+l*s,V=h*d+(l*c+w*s)*t;
  const scale=.94*size/Math.max(U,V),v=new THREE.Vector3();
  const light=new THREE.Vector3(-.35,.65,.7).normalize();
  g.traverseVisible(o=>{
    if(!o.isMesh)return;
    const {attributes,index}=o.geometry,P=attributes.position,I=index?.array;
    const base=o.material.color?.getHex()??0x442211;
    const A=new Float32Array(P.count*3);
    for(let j=0,k=0;j<P.count;j++){
      v.fromBufferAttribute(P,j).applyMatrix4(o.matrixWorld);
      const L=v.z*c+v.x*s;
      A[k++]=size/2+(v.x*c-v.z*s)*scale;
      A[k++]=size/2-((v.y-h/2)*d-L*t)*scale;
      A[k++]=((v.y-h/2)*t+L*d)*scale;
    }
    const end=Math.min(I?.length??P.count,o.geometry.drawRange.start+o.geometry.drawRange.count);
    for(let j=o.geometry.drawRange.start;j<end;j+=3){
      const i0=3*(I?I[j]:j),i1=3*(I?I[j+1]:j+1),i2=3*(I?I[j+2]:j+2);
      const x0=A[i0],y0=A[i0+1],x1=A[i1],y1=A[i1+1],x2=A[i2],y2=A[i2+1];
      const a=x1-x0,b=x2-x0,e=y1-y0,q=y2-y0,det=a*q-b*e;
      if(det>=-1e-7)continue;
      const minX=Math.max(0,Math.ceil(Math.min(x0,x1,x2)-.5)),maxX=Math.min(size-1,Math.floor(Math.max(x0,x1,x2)-.5));
      const minY=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5)),maxY=Math.min(size-1,Math.floor(Math.max(y0,y1,y2)-.5));
      if(maxX<minX||maxY<minY)continue;
      const z0=A[i0+2],m=A[i1+2]-z0,k=A[i2+2]-z0;
      let brightness=1;
      if(pixel){
        const normal=v.set(m*q-e*k,m*b-a*k,-det).normalize();
        brightness=.59+.47*Math.max(0,normal.dot(light));
      }
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const X=x+.5-x0,Y=y+.5-y0;
        const u=(q*X-b*Y)/det,r=(a*Y-e*X)/det;
        if(u<0||r<0||u+r>1)continue;
        const depth=z0+m*u+k*r,id=y*size+x;
        if(z[id]>=depth)continue;
        z[id]=depth;mask[id>>5]|=1<<(id&31);
        if(pixel)pixel(x,y,base,brightness);
      }
    }
  });
  return mask;
}
function count(x){
  x-=x>>>1&0x55555555;x=(x&0x33333333)+(x>>>2&0x33333333);
  return ((x+(x>>>4)&0x0f0f0f0f)*0x01010101)>>>24;
}
function jaccard(a,b){
  let intersection=0,union=0;
  for(let i=0;i<a.length;i++){union+=count(a[i]|b[i]);intersection+=count(a[i]&b[i]);}
  return intersection/union;
}
function describe(g){
  let triangles=0,draws=0,finish='';
  g.traverseVisible(o=>{
    if(!o.isMesh)return;
    const count=(o.geometry.index||o.geometry.attributes.position).count;
    triangles+=count/3;draws++;finish+=(o.material.color?.getHexString()||'-')+'|'+count+' ';
  });
  return {triangles,draws,finish};
}
if(out)mkdirSync(out,{recursive:true});
for(const set of sets){
  const range=pieces.filter(f=>slot(f)===set);
  const tile=168,W=8*tile,H=Math.ceil(range.length/8)*tile;
  const data=out&&Buffer.alloc(W*H*3,240);
  for(const [i,f] of range.entries()){
    const label=legacy?f.id:f.label;assert(!labels.has(label),label);labels.add(label);
    const g=buildFurniture(kit,f);
    const bounds=new THREE.Box3().setFromObject(g,true);
    const {triangles,draws,finish}=describe(g);
    const [w,h,d]=f.size,epsilon=.012;
    if(!triangles||bounds.min.y< -epsilon||bounds.max.y>h+epsilon||
      bounds.min.x< -w/2-epsilon||bounds.max.x>w/2+epsilon||
      bounds.min.z< -d/2-epsilon||bounds.max.z>d/2+epsilon)errs.push(f.id+' overhang '+[...bounds.min.toArray(),...bounds.max.toArray()].map(a=>+a.toFixed(3)));
    const styles=new Set([finish]);
    for(let v=1;v<(legacy?3:4);v++)styles.add(describe(buildFurniture(kit,f,v)).finish);
    if(styles.size<(legacy?3:4))errs.push(f.id+' only '+styles.size+' colourways');
    const mask=new Uint32Array(views.length*n*n/32);
    views.forEach(([ang,pitch],j)=>mask.set(raster(g,f,ang,pitch,n),j*n*n/32));
    if(out)raster(g,f,.57,.38,tile,(x,y,c,k)=>{
      const index=3*((Math.floor(i/8)*tile+y)*W+i%8*tile+x);
      for(let j=0;j<3;j++)data[index+j]=Math.min(255,Math.round(k*((c>>>(16-j*8))&255)));
    });
    const moving=[];g.traverse(o=>{if(o.name.startsWith('anim'))moving.push(o);});
    if(moving.length){
      animated++;
      const world=new THREE.Box3(),clock={hour:0},player={pos:new THREE.Vector3(2,0,0)};
      const animate=furnitureMotion(clock,{player},{pos:new THREE.Vector3(),yaw:0},f,moving);
      for(let j=0;j<24;j++){
        const t=j/24;
        clock.hour=j+t;
        player.pos.x=5*Math.sin(2*Math.PI*t);
        animate?.({t:t*6,spin:f.verb==='petcare'?1.4*t:4-t,pulse:.38*(1-t),openT:t,music:true,fold:j/23,fall:Array(5).fill(j/23),bookPull:j===0?1:0,launchAt:0,left:j%2===0,wave:{x:.47,z:0,at:0}},Math.PI/36);
        for(const a of moving)if(a.name.startsWith('animKey:'))a.rotation.x=.105*Math.abs(Math.sin(2*Math.PI*t));
        world.setFromObject(g,true);
        if(world.min.x< -w/2-epsilon||world.max.x>w/2+epsilon||
          world.min.z< -d/2-epsilon||world.max.z>d/2+epsilon||world.min.y< -epsilon||
          world.max.y>h+.074)errs.push(f.id+' sweep '+j+' '+[...world.min.toArray(),...world.max.toArray()].map(a=>+a.toFixed(3)));
      }
    }
    profiles.push({f,triangles,draws,mask});
  }
  if(out)save(set,W,H,data);
}
const pairs=[];
for(let i=1;i<profiles.length;i++)for(let j=0;j<i;j++){
  const a=profiles[i],b=profiles[j],s=jaccard(a.mask,b.mask);
  assert(Number.isFinite(s));
  pairs.push({s,a:a.f.id,b:b.f.id});
}
pairs.sort((a,b)=>b.s-a.s);
console.log('Measured',pieces.length,'catalogue entries,',views.length,'oriented masks at',n,'px per piece,',pairs.length,'pairs.');
for(const key of ['triangles','draws']){
  const a=profiles.map(x=>x[key]).sort((a,b)=>a-b);
  console.log(key,'mean',+(a.reduce((a,b)=>a+b,0)/a.length).toFixed(1),'median',a[a.length>>1],'max',a.at(-1));
}
console.log('Jaccard similarity at 100%, 99%, 98%, 95%, 90%',...[1,.99,.98,.95,.9].map(t=>pairs.filter(p=>p.s>=t).length));
for(const p of pairs.slice(0,20))console.log(p.s.toFixed(5),p.a,p.b);
console.log('Checked 24 poses for',animated,'animated pieces, including clock hands, turntables, riders, rail and springs where present.');
console.log('Bounds or finish issues',errs.length);
for(const e of errs.slice(0,35))console.log(e);
if(out)writeFileSync(join(out,'review.json'),JSON.stringify({issues:errs,closest:pairs.slice(0,200),models:profiles.map(({f,draws,triangles})=>({id:f.id,label:f.label,draws,triangles}))},null,2));
if(!baseline){assert.equal(errs.length,0);assert(pairs[0].s<1);}
