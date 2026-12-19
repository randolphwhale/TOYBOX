import * as THREE from 'three';
import {kartOf} from '../play/contactShape.js';

// One unlit line buffer, created only when the player asks for it.
function bodyLines(w){
 const cap=96*72,points=new THREE.BufferAttribute(new Float32Array(3*cap),3),
 colors=new THREE.BufferAttribute(new Float32Array(3*cap),3),geo=new THREE.BufferGeometry();
 geo.setAttribute('position',points);geo.setAttribute('color',colors);
 const layer=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.9,depthWrite:false}));
 layer.frustumCulled=false;layer.name='Contact guide';layer.renderOrder=800;
 w.root.add(layer);
 let n=0;
 const color=new THREE.Color(),ring=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
 function vertex(p,v,h,r){
   points.setXYZ(n,p.x+v[0]*r,p.y+h,p.z+v[1]*r);
   colors.setXYZ(n++,color.r,color.g,color.b);
 }
 function draw(e,tint){
   if(!e||n+72>cap)return;
   const b=e.body||e,p=e.pos,r=b.radius??.4,h=b.height??1.6;
   color.setHex(tint);
   for(let i=0;i<16;i++){
     const a=ring[i],z=ring[(i+1)%16];
     vertex(p,a,0,r);vertex(p,z,0,r);vertex(p,a,h,r);vertex(p,z,h,r);
     if(i%4===0){vertex(p,a,0,r);vertex(p,a,h,r)}
   }
 }
 return {layer,refresh(){
   n=0;const p=w.player;
   draw(p,0x41ffdd);draw(kartOf(p),0x41ffdd);
   for(const e of w._combatCandidates||[]){
     if(!e.isEnemy||e.dead||e.dying||e.alive===false||e.inactive||e.noContact||!e.body||e._act===2||e.pos.distanceToSquared(p.pos)>45**2)continue;
     draw(e,0xff704e);
   }
   geo.setDrawRange(0,n);points.needsUpdate=colors.needsUpdate=true;
 }};
}

export function guides(app,active){
 const w=app.world;
 if(w?._bodyLines)w._bodyLines.layer.visible=!!(active&&app.bodyGuide);
 if(w?.player&&active&&app.bodyGuide)(w._bodyLines||=bodyLines(w)).refresh();
 if(!active||!app.showStats){
   if(app._stats){app._stats.box.remove();app._stats=null}
   return;
 }
 let s=app._stats;
 if(s?.world!==w){
   s?.box.remove();
   const box=document.createElement('output');box.className='tb-frame-meter';
   box.setAttribute('aria-live','off');
   box.style.cssText='position:fixed;left:12px;bottom:15%;z-index:12;pointer-events:none;white-space:pre-line;font:600 12px/1.5 monospace;padding:7px 11px;background:#132646ed;color:#f6fcff;border-left:4px solid #4ad8c1;border-radius:7px';
   document.body.append(box);box.textContent='Measuring frames…';
   s=app._stats={box,world:w,last:0,samples:[],start:performance.now()};
 }
 const now=performance.now();
 if(s.last)s.samples.push(now-s.last);s.last=now;
 if(now-s.start<1000||!s.samples.length)return;
 const sorted=s.samples.sort((a,b)=>a-b),info=app.renderer.info.render;
 const fps=1000*sorted.length/(now-s.start);
 s.box.textContent=Math.round(fps)+' fps   p95 '+sorted[Math.ceil(sorted.length*.95)-1].toFixed(1)+' ms\nSlowest '+sorted.at(-1).toFixed(1)+' ms\n'+info.calls.toLocaleString()+' draws   '+info.triangles.toLocaleString()+' triangles';
 const regions=w?._batch?.stats;
 if(regions?.regions)s.box.textContent+='\nScenery '+regions.resident+' / '+regions.regions+' regions';
 s.start=now;s.samples.length=0;
}
