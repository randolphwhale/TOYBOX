import {play} from './headless.mjs';
import {through} from './skirt.mjs';
import {Vector3} from 'three';
const v=new Vector3(), samples=[];
await play({who:'lass',keys:[[10,'']]},(p,f)=>{
 if(f)return;
 const m=p.model,a=m.lad,tuck=a.tuck.bind(a);
 const real=a.crouch.bind(a);
 const st=Object.create(p,{state:{value:'crouch'},stateTime:{value:0,writable:true},vel:{value:new Vector3()}});
 for(const pitch of [1.06,1.12,1.17,1.21,1.26])for(const dy of [-.2,-.18,-.16,-.14])for(const foot of [-.08,-.11,-.14,-.17,-.2]){
  a.tuck=(T,mv)=>{tuck(T,mv);T.bodyY=dy+.023*mv;T.torsoX=pitch+.035*mv;T.headX=.30-T.torsoX};
  a.crouch=(dt,p,sp,T)=>{real(dt,p,sp,T);for(const c of a.feet)c.pos.z+=.11+foot};
  let floor=10,hits=0,crawl=0,knee=0;
  for(let i=0;i<90;i++){
   st.vel.z=i<36?0:1.5;st.stateTime=i/60;m.update(1/60,st);
   if(i<24||i%3!==0)continue;
   const n=through(m);
   if(i<36)hits+=n;else crawl+=n;
   const P=m.skirt.geometry.attributes.position;
   for(let j=0;j<P.count;j++)floor=Math.min(floor,v.fromBufferAttribute(P,j).applyMatrix4(m.skirt.matrixWorld).y);
   knee=Math.max(knee,...m.cloth.body.caps.filter(c=>c.top).map(c=>Math.abs(c.b[0])));
  }
  samples.push({pitch,dy,foot,floor:+floor.toFixed(3),hits,crawl,knee:+knee.toFixed(3),height:+(dy+.51*Math.cos(pitch)).toFixed(3)});
 }
});
for(const s of samples.sort((a,b)=>score(a)-score(b)).slice(0,14))console.log('SAMPLE',JSON.stringify(s));
function score(s){return s.height*100+Math.max(0,-s.floor)*450+s.hits*5+s.crawl*.6+Math.max(0,s.knee-.155)*300}
process.exit(0);
