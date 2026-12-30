// A kart that follows a path of paths.mjs by itself: does it stay on it, without a bump? For dev/qa/successor/road.test.mjs
import { PATHS } from './paths.mjs';
export async function kartFollows(nm, { makeWorld, stubInput, setInput, THREE, carpet = false, top = 14, level = null, which = 0, props = {}, high = 0, trace = null, bumps = null }) {
 const V=(...a)=>new THREE.Vector3(...a), P=(id,type,pos,scale=[1,1,1],props={},yaw=0)=>({id,type,pos,rot:0,yaw,scale,props}), c=PATHS[nm]||{}, y=carpet?0:0.15+high;
 const land=[P('g','terrain_block',[0,-1,0],[40,1,40]),P('h1','land_hill',[-20,0,-8],[3,2,3]),P('h2','land_hill',[18,0,4],[2.4,1.6,2.4])];
 const parts=[P('s','start',[70,0.1,70]),...land.slice(0,carpet?3:1),P('k','kart_racer',[60,0.1,60]),P('r','land_road',[0,y,0],[1,1,1],{width:10,...c,lay:carpet?'carpet':'free',look:carpet?'path':'tarmac',...props})];
 const w=await makeWorld(level || {version:1,settings:{},parts},{noBatch:true}), I=stubInput(); setInput(w,I); const e=w.entities.find(x=>x.isKart); w.update(1/60); w.player.mount(e); w.update(1/60); const k=e.kb, L=w._roads.lines[which]; if(!L) return null;
 const at=(s)=>{ if(L.closed) s=((s%L.long)+L.long)%L.long; const A=L.at; let i=0; while(i<A.length-2&&A[i+1].s<=s) i++; const a=A[i],b=A[i+1],t=Math.min(1,Math.max(0,(s-a.s)/Math.max(1e-6,b.s-a.s))); return {p:V(...a.p).lerp(V(...b.p),t),t:V(...a.t)}; };
 const q=at(1); e.respawnAt(q.p.clone().add(V(0,0.15,0)),Math.atan2(q.t.x,q.t.z)); let s=1,air=0,jump=0,n=0,kinds={},modes={},stuck=0,off=0; const was=V(),wv=V(); let py=null;
 for(let i=0;i<60*60;i++){ // where on the line
  let bd=1e9,bs=s; for(let d=-2;d<6;d+=0.25){const c=at(s+d).p.distanceTo(k.pos); if(c<bd){bd=c;bs=s+d;}} s=bs; if(!L.closed&&s>L.long-4||L.closed&&s>L.long+2) break;
  const g=at(s+Math.max(4,k.speed*0.35)).p.sub(k.pos), r=V().crossVectors(k.fwd,k.up); const x=g.dot(r),z=g.dot(k.fwd); I.move.x=Math.max(-1,Math.min(1,Math.atan2(x,z)*2.5)); const turn=Math.abs(Math.atan2(x,z)); I.move.z=k.speed>(turn>0.7?5:top)?-0.0:1; if(k.speed>(turn>0.7?7:top+2)) I.move.z=-1;
  was.copy(k.pos); w.update(1/60); n++; trace?.(n,s,k,L); if(k.airborne) air++; modes[k.mode]=(modes[k.mode]||0)+1; const id=k.surface?.id; kinds[id]=(kinds[id]||0)+1; if(k.mode==='crane'){off++; }
  const v=k.pos.clone().sub(was); if(i>5){ const j=v.clone().sub(wv).dot(k.up); if(Math.abs(j)>0.08) bumps?.push([+s.toFixed(1),+j.toFixed(3),+k.speed.toFixed(1)]); jump=Math.max(jump,Math.abs(j)); } wv.copy(v); }
 const out={done:+(s/L.long).toFixed(2),secs:+(n/60).toFixed(1),air,crane:off,bump:+jump.toFixed(3),kinds}; w.dispose?.(); return out;
}
