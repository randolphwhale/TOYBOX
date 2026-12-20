// Use the Skye hero's actual standing Action, including maker-selected
// gravity. Compare takeoff, ride, late catch and natural expiry.
import {V,run,room,tick,suite,round} from './common.mjs';
const cases=[];
for(const [dir,hz] of [['down',60],['right',30],['front',120]]){
 for(const gravity of [.2,.7,1,1.1,1.5])cases.push([dir+' '+hz+'Hz ×'+gravity,()=>{
  const {parts,up}=room(dir);
  return run(parts,(w,p)=>{
   tick(w,hz/2,hz);
   const start=p.pos.clone();
   const act=held=>w.input.simulateKey('KeyE',held);
   let peak=0,first=0,late=Infinity,lateral=0,overlap=0;
   for(let i=0;i<3*hz;i++){
    if(i===0)act(true);
    if(i===2)act(false);
    tick(w,1,hz);
    const delta=p.pos.clone().sub(start),h=delta.dot(up);
    peak=Math.max(peak,h);
    if(i===hz-1)first=h;
    if(i>=hz*2.6)late=Math.min(late,h);
    lateral=Math.max(lateral,delta.projectOnPlane(up).length());
    overlap=Math.max(overlap,p.suitPropsOf('hero_updraft').length);
   }
   tick(w,Math.ceil(.4*hz),hz);
   const gone=!p.suitPropsOf('hero_updraft').length&&p.vel.dot(up)<-1;
   return {first:round(first),peak:round(peak),late:round(late),lateral:round(lateral),overlap,gone,
    ok:first>2&&peak<=9.4&&late>8&&lateral<.01&&overlap===1&&gone};
  },{settings:{hero:'skye',gravity}});
 }]);
 // Controlled re-entry after a drop. A miss just outside the column
 // must continue falling, while the same descent inside is arrested.
 for(const x of [0,1.5])cases.push(['late drop '+dir+' at '+x,()=>{
  const {parts,q,up}=room(dir);
  return run(parts,(w,p)=>{
   tick(w,hz/2,hz);const start=p.pos.clone();
   w.input.simulateKey('KeyE',true);tick(w,2,hz);w.input.simulateKey('KeyE',false);
   tick(w,hz/2,hz);
   p.teleport(start.clone().add(new V(x,7,.2).applyQuaternion(q)));
   p.vel.copy(up).multiplyScalar(-12);
   tick(w,hz,hz);
   const lift=p.pos.clone().sub(start).dot(up),speed=p.vel.dot(up);
   return {lift:round(lift),speed:round(speed),ok:x?lift<.03:lift>5&&speed>1};
  },{settings:{hero:'skye',gravity:1.5}});
 }]);
}
await suite(cases);
