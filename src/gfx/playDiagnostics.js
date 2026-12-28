import * as THREE from 'three';
import {kartOf} from '../play/contactShape.js';
import {hitview} from '../systems/hitview.js';

// The hitbox view: what can be hit is drawn as an outline (Lad mint, foes and things orange), and every attack as a solid shape, exactly
// the space its own hit test looks at (systems/hitview.js): Lad's yellow, pale where it only shoves; anyone else's red.
// Two unlit buffers, created only when the player asks for them.
const LINGER = 0.22; // seconds an attack goes on fading after its last test, so that the shortest ones can be seen
const LAD = 0x41ffdd, BODY = 0xff704e, MINE = 0xffe11a, SHOVE = 0xfff6c0, THEIRS = 0xff2440;
function buffer(cap, lines, order){
 const points=new THREE.BufferAttribute(new Float32Array(3*cap),3),colors=new THREE.BufferAttribute(new Float32Array(4*cap),4),geo=new THREE.BufferGeometry();
 geo.setAttribute('position',points);geo.setAttribute('color',colors);
 const how={vertexColors:true,transparent:true,depthWrite:false,fog:false,toneMapped:false};
 const layer=lines?new THREE.LineSegments(geo,new THREE.LineBasicMaterial(how)):new THREE.Mesh(geo,new THREE.MeshBasicMaterial({...how,side:THREE.DoubleSide}));
 layer.frustumCulled=false;layer.renderOrder=order;layer.userData.noBatch=true;layer.castShadow=layer.receiveShadow=false;
 const color=new THREE.Color();let n=0,alpha=1;
 return {layer,left:()=>cap-n,start(){n=0},tint(hex,a){color.setHex(hex);alpha=a},
  put(x,y,z){if(n<cap){points.setXYZ(n,x,y,z);colors.setXYZW(n++,color.r,color.g,color.b,alpha)}},
  end(){geo.setDrawRange(0,n);points.needsUpdate=colors.needsUpdate=true}};
}
function bodyLines(w){
 const L=buffer(96*72+6000,true,801),F=buffer(12000,false,800),layer=new THREE.Group();
 layer.name='Contact guide';layer.add(F.layer,L.layer);w.root.add(layer);
 const ring=Array.from({length:17},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
 const line=(a,b)=>{L.put(...a);L.put(...b)},quad=(a,b,c,d)=>{for(const p of [a,b,c,a,c,d])F.put(...p)};
 function draw(e,tint){
   if(!e||L.left()<72)return;
   const b=e.body||e,p=e.pos,r=b.radius??.4,h=b.height??1.6,at=(v,y)=>[p.x+v[0]*r,p.y+y,p.z+v[1]*r];
   L.tint(tint,.9);
   for(let i=0;i<16;i++){
     line(at(ring[i],0),at(ring[i+1],0));line(at(ring[i],h),at(ring[i+1],h));
     if(i%4===0)line(at(ring[i],0),at(ring[i],h));
   }
 }
 function ball(x,y,z,r){
   const at=(i,j)=>{const a=i*Math.PI/8,b=j*Math.PI/8;return [x+Math.cos(a)*Math.sin(b)*r,y+Math.cos(b)*r,z+Math.sin(a)*Math.sin(b)*r]};
   for(let i=0;i<16;i++)for(let j=0;j<8;j++){quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1));if(j===4)line(at(i,j),at(i+1,j));if(i%4===0)line(at(i,j),at(i,j+1))}
 }
 // a flat outline (a list of [x, z]) stood up from height lo to hi, lid on, and its line on the floor
 function drum(o,y,lo,hi,mid){
   const floor=Math.min(hi,Math.max(lo,.04)),at=(p,h)=>[p[0],y+h,p[1]];
   for(let i=0;i<o.length;i++){
     const a=o[i],b=o[(i+1)%o.length];
     quad(at(a,lo),at(b,lo),at(b,hi),at(a,hi));for(const p of [at(mid,hi),at(a,hi),at(b,hi)])F.put(...p);
     line(at(a,hi),at(b,hi));line(at(a,floor),at(b,floor));
     if(i%8===0||o.length<8)line(at(a,floor),at(a,hi));
   }
 }
 function attack(s,k,p){
   const tint=s.owner===p||s.owner===p.mounted?s.soft?SHOVE:MINE:THEIRS;
   F.tint(tint,(s.soft?.16:.3)*k);L.tint(tint,(s.soft?.6:1)*k);
   if(s.ball)return ball(s.x,s.y,s.z,s.ball);
   const o=[],fx=Math.sin(s.yaw),fz=Math.cos(s.yaw);
   if(s.box){for(const [a,b] of [[-s.back,-s.box],[-s.back,s.box],[s.r,s.box],[s.r,-s.box]])o.push([s.x+fx*a+fz*b,s.z+fz*a-fx*b]);return drum(o,s.y,s.lo,s.hi,[s.x,s.z])}
   const all=s.fan>=Math.PI-1e-3,n=Math.max(8,Math.ceil(s.fan*10));
   for(let i=0;i<n+(all?0:1);i++){const a=s.yaw-s.fan+2*s.fan*i/n;o.push([s.x+Math.sin(a)*s.r,s.z+Math.cos(a)*s.r])}
   if(!all)o.push([s.x,s.z]);
   drum(o,s.y,s.lo,s.hi,[s.x,s.z]);
 }
 return {layer,refresh(){
   if(layer.parent!==w.root)w.root.add(layer); // coming back to life takes everything off the root that the level did not put there (rewind.js)
   L.start();F.start();const p=w.player,now=w.ctx.time;
   draw(p,LAD);draw(kartOf(p),LAD);
   for(const e of w._combatCandidates||[]){
     if(e===p||e.dead||e.dying||e.alive===false||e.inactive||e.noContact&&!e.punchable||!e.body||e._act===2||e.pos.distanceToSquared(p.pos)>45**2)continue;
     if(e.isProjectile){const r=e.body.radius??.2;F.tint(e.fromPlayer||e.fromPlayerShot?MINE:THEIRS,.35);L.tint(e.fromPlayer||e.fromPlayerShot?MINE:THEIRS,1);if(L.left()>400)ball(e.pos.x,e.pos.y+(e.body.height??2*r)/2,e.pos.z,r);continue}
     if(e.isEnemy||e.punchable||e.isProp||e.breakable)draw(e,BODY);
   }
   const S=hitview.shapes;
   for(let i=S.length-1;i>=0;i--){
     const s=S[i];if(s.fresh){s.fresh=false;s.t=now}
     const age=now-s.t;if(age>LINGER||age<0){S.splice(i,1);continue}
     if(L.left()>400)attack(s,1-age/LINGER,p);
   }
   L.end();F.end();
 }};
}

export function guides(app,active){
 const w=app.world;
 hitview.on=!!(w?.player&&active&&app.bodyGuide);if(!hitview.on)hitview.shapes.length=0;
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
