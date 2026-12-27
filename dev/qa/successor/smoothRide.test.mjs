// Curved land is smooth to ride: what holds Lad and the kart is the curve itself, not the flat faces a hitbox is cut into.
// 1. All over every curved piece, the ground under him leans as the true surface does, and lies where it does.
// 2. A kart driven round a tunnel, outside and inside, turns with the pull from one picture to the next, and never bobs.
import {engine,makeWorld,stubInput,setInput} from '../lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const {Gravity}=await import('../../../src/play/gravity.js'),{planetShape,shapeContact}=await import('../../../src/play/planetShapes.js');
const V=THREE.Vector3,Q=THREE.Quaternion,Y=new V(0,1,0);let bad=0;const check=(ok,text)=>{console.log(ok?'ok  ':'FAIL',text);if(!ok)bad++};
const field={};for(const [k,v] of Object.entries(registry.getDef('gravity_shape').props))field[k]=v.default;
const level=parts=>({name:'t',settings:{},parts:[{id:'s',type:'start',pos:[0,-30,0]},{id:'g',type:'terrain_block',pos:[0,-32,0],props:{}},...parts]});
const SET={land_slope:{curve:80},land_hill:{dome:50},land_ring:{round:60},land_pipe:{opening:50,openTo:'up',corners:60,thickness:2}};
for(const type of ['land_tunnel','land_arch','land_half_pipe','land_loop','land_log','land_donut','land_cone','land_acorn','land_pipe','land_slope','land_hill','land_ring'])for(const k of [1,2.5]){
 const def=registry.getDef(type),size=def.size.map(v=>v*k),w=await makeWorld(level([{id:'p',type,pos:[0,0,0],scale:[k,k,k],props:{sides:'covered',...SET[type]}},{id:'f',type:'gravity_shape',pos:[0,0,0],scale:size.map(v=>v/8+.3),props:{...field}}]),{noBatch:true});
 w.update(1/60);const s=planetShape(def.planetKind,size,{planet:false,props:SET[type]}),box=new V(...size);let n=0,lean=0,off=0,miss=0,at='';
 let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
 for(let i=0;i<1500&&n<250;i++){
  const v=new V(i%4?(rnd()-.5)*(box.x+1):0,rnd()*(box.y+.6),(rnd()-.5)*(box.z+1)),c=shapeContact(s,v);if(!(c.r>.05)||v.distanceTo(c.center)<c.r*.6)continue;
  const p=c.center.clone().addScaledVector(c.up,c.r);if(p.y<.3||s.clip&&s.clip(p)>-.6)continue; // (not where it is cut off flat, or lies on the ground)
  const near=shapeContact(s,p.clone().addScaledVector(c.up,.05));if(near.up.angleTo(c.up)>.01)continue; // (not the crease between two parts of it)
  // The lean of the surface itself, measured on it: an acorn's skin is not everywhere square to its pull
  const gap=q=>{const t=shapeContact(s,q);return q.distanceTo(t.center)-t.r},e=1e-3,g=new V(...[0,1,2].map(j=>{const d=new V().setComponent(j,e);return gap(p.clone().add(d))-gap(p.clone().sub(d))})).normalize();
  if(g.angleTo(c.up)>.6)continue;
  const side=new V(1,0,0).cross(g).length()>.3?new V(1,0,0).cross(g).normalize():new V(0,0,1).cross(g).normalize(),round=[side,side.clone().cross(g)].some(d=>[.06,-.06].some(m=>shapeContact(s,p.clone().addScaledVector(d,m)).up.angleTo(c.up)>.15));
  if(round)continue; // (a real edge, rounder than his shoe is long)
  const q=new Q().setFromUnitVectors(Y,c.up),hit=w.gravity.groundAt({q,orbit:null},p.clone().addScaledVector(c.up,.25),.6);n++;
  if(!hit){miss++;at+=' none at '+p.toArray().map(x=>x.toFixed(2))+' up '+c.up.toArray().map(x=>x.toFixed(2));continue}
  const up=hit.normal.clone().applyQuaternion(q),a=up.angleTo(g)*57.3,h=Math.abs(hit.y-p.clone().applyQuaternion(q.clone().invert()).y);
  if(a>lean){lean=a;at=p.toArray().map(x=>x.toFixed(2)).join()}off=Math.max(off,h);
 }
 check(n>60&&!miss&&lean<1.2&&off<.012,`${type} x${k}: ${n} places, ${miss} without ground, leans at most ${lean.toFixed(2)} degrees wrong (${at}), lies at most ${(off*1000).toFixed(1)} mm off`);w.dispose?.();
}
for(const inside of [false,true]){
 const w=await makeWorld(level([{id:'p',type:'land_tunnel',pos:[0,0,0],props:{sides:'stepped'}},{id:'f',type:'gravity_shape',pos:[0,0,0],props:{...field}},{id:'k',type:'kart_racer',pos:[0,14.2,0]}]),{noBatch:true});
 const p=w.player,si=stubInput();setInput(w,si);p.invincible=true;const kart=w.entities.find(e=>e.part?.id==='k');w.update(1/60);p.mount(kart);kart.respawnAt(new V(0,inside?1.8:14.1,0),Math.PI/2);for(let i=0;i<60;i++)w.update(1/60);
 si.move.z=1;let was=null,worst=0,lo=9,hi=0,around=0,held=0;const world=o=>{o.updateWorldMatrix(true,false);return Y.clone().applyQuaternion(o.getWorldQuaternion(new Q()))};
 for(let i=0;i<420;i++){
  w.update(1/60);const l=kart.pos.clone().sub(new V(0,7,0)),r=Math.hypot(l.x,l.y),now={pull:Y.clone().applyQuaternion(p.gravityFrame?.q||new Q()),kart:world(kart.vis),r};
  if(was&&!kart.kb.airborne&&Math.abs(r-was.r)<.2&&r<7.2&&(inside?r<5.4:l.y>-3)){held++;worst=Math.max(worst,Math.abs(now.kart.angleTo(was.kart)-now.pull.angleTo(was.pull))*57.3);lo=Math.min(lo,r);hi=Math.max(hi,r);around+=now.pull.angleTo(was.pull)*57.3}
  if(!inside&&l.y<-3)break;was=now;
 }
 check(held>60&&around>(inside?600:80)&&worst<.3&&hi-lo<.012,`kart ${inside?'inside':'outside'}: ${around.toFixed(0)} degrees round, turns at most ${worst.toFixed(2)} degrees a picture away from the pull, height within ${((hi-lo)*1000).toFixed(1)} mm`);
}
process.exit(bad?1:0);
