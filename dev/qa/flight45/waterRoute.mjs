// Native held travel through two separate touching pools, one on a wall.
// A control with no second pool must still release the swimmer at the seam.
import {V,Q,run,part,tick,round,suite} from './common.mjs';
const cases=[],id=new Q();
for(const hz of [20,30,60,120])for(const mode of ['forward','reverse','dash','dry']){
 const d=mode==='reverse'?-1:1,dash=mode==='dash',dry=mode==='dry';
 const parts=[
  part('p','start',d===1?[0,-.8,-4.2]:[.8,0,4.2]),
  part('a','gravity_field',[0,-5,-4],{direction:'down'},[1.5,1,.66]),
  part('b','gravity_field',[0,-5,4],{direction:'right',priority:2},[1.5,1,.68]),
  part('w1','water',[0,-3,-4],{flow:2.5*d},[1.5,6,2.01])
 ];
 if(!dry)parts.push(part('w2','water',[3,0,4],{flow:2.5*d,
  $motion:{kind:'spin',axis:'z',phase:.25,period:6,channel:'hold'}},[1.5,6,2.01]));
 cases.push([mode+' '+hz+'Hz',()=>run(parts,(w,p)=>{
  tick(w,5,hz);
  const enter=p._enterSwim,heading=new V();
  let entries=0,dashes=0,jolt=0,peak=0,turns=0,last=p.gravityFrame?.field,wet=0,launched=false;
  p._enterSwim=function(...a){entries++;return enter.apply(this,a)};
  w.input.testPointerLock=true;w.input.simulateKey(d===1?'KeyW':'KeyS',true);
  for(let i=0;i<hz*3;i++){
   if(dash&&p.pos.z>-1.6&&!launched){
    w.input.simulateKey('KeyD',true);
    w.input.simulateMouse(0,true);
    launched=true;
   }else if(launched)w.input.simulateMouse(0,false);
   const z=p.vel.z;
   tick(w,1,hz);
   if(p.gravityFrame?.field!==last){
    turns++;last=p.gravityFrame?.field;
    jolt=Math.max(jolt,Math.abs(z-p.vel.z));
   }
   if(p._dash){
    const at=new V().copy(p._dash).applyQuaternion(p.gravityFrame?.q||id);
    // Held steering deliberately bends a dash. Bound the turning rate
    // between adjacent samples, including the tick gravity changed.
    if(dashes)peak=Math.max(peak,heading.angleTo(at)*hz);
    heading.copy(at);dashes++;
   }
   if(p.body.water?.body?.id===(d===1?'w2':'w1'))wet++;
   if(p.pos.z*d>(dry?1:4.3))break;
  }
  const ok=turns===1&&entries===0&&p.pos.z*d>(dry?1:4.3)&&
   (dry?p.state!=='swim'&&!p.swimSub:p.state==='swim'&&wet>0&&(dash?dashes>1&&peak<=p._t.swimDashTurn+.001:jolt<.001));
  return {turns,entries,wet,dashes,peak:round(peak),jolt:round(jolt),z:round(p.pos.z),state:p.state,ok};
 })]);
}
await suite(cases);
