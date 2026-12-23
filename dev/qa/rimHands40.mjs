// Native running jump, key release before the catch, hold, shimmy and
// climb. Read back each boot position and hand mesh on the moving slab.
// Shimmying is hand over hand: one mitten at a time leaves the lip, the other
// one always holds it. At rest and while pulling up, both hold it.
import {engine,makeWorld} from './lib.mjs';
import {Vector3 as V,Quaternion as Q} from 'three';
import {handGap} from './gravity40/handGap.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const u=new V(0,1,0);
const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,props,rot:0,yaw:0});
let pass=0,fail=0;
const frames={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
for(const [key,up] of Object.entries(frames))for(const mode of ['stationary','translating','rotating',...(key==='down'?['yaw']:[])]){
 const moving=mode!=='stationary',turn=mode==='rotating'||mode==='yaw',name=key+' '+mode;
 if(process.argv[2]&&!name.includes(process.argv[2]))continue;
 const q=new Q().setFromUnitVectors(u,new V(...up)),inv=q.clone().invert();
 const at=(x,y,z)=>new V(x,y,z).applyQuaternion(q).toArray();
 const block=(id,x,y,z,width,h,depth,props)=>{
  const xyz=at(x,y+h/2,z),size=at(width,h,depth).map(Math.abs);
  xyz[1]-=size[1]/2;
  return part(id,'block',xyz,[size[0]/2,size[1],size[2]/2],props);
 };
 const shift={$motion:turn?{kind:'spin',period:29,axis:mode==='yaw'?'y':at(0,1,0),delay:1.55}:
  {kind:'line',period:3,pts:[[0,0,0],at(1,0,0)],delay:1.1,ease:'smooth',mode:'pingpong'}};
 const w=await makeWorld({version:1,name:'Rim and mittens',settings:{killY:-50},parts:[
  part('field','gravity_field',[0,-25,0],[8,6,8],{direction:key}),
  block('ground',0,-1,0,30,1,30),part('p','start',at(0,.1,-4.27)),
  block('deck',0,0,3,8,3.3,4,moving?shift:{})]});
 const p=w.player,i=w.input,deck=w.byId.get('deck');
 let n=0,hi=-Infinity,lo=Infinity,samples=0,pulls=0,rebuilds=0,old,peak=0,x0,travel=0,z0,drift=0,lift=0,steps=0,wasUp=false,still=0;
 const local=()=>p.pos.clone().applyQuaternion(inv);
 const material=()=>{
  const rot=new Q().setFromAxisAngle(u,deck.yaw);
  if(deck._colTilt)rot.multiply(new Q().fromArray(deck._colTilt));
  return p.pos.clone().sub(deck.pos).applyQuaternion(rot.invert()).applyQuaternion(inv);
 };
 const frames=(count,keys='')=>{
  i.simulateKey('KeyW',keys.includes('w'));i.simulateKey('KeyA',keys.includes('a'));
  i.simulateKey('KeyD',keys.includes('d'));i.simulateKey('Space',keys.includes('j'));
  for(let j=0;j<count;j++){
   w.update(1/60);n++;
   if(process.env.TRACE===key&&n%10===0)console.log(n,p.state,local().toArray());
   if(p.state==='ledge'&&p.stateTime>.16||p.state==='climb'&&p.ledge?.path?.f<.145){
    if(old&&p.ledge.col!==old)rebuilds++;
    old=p.ledge.col;
    const pos=turn?p.yaw:old.cx;
    x0??=pos;travel=Math.max(travel,Math.abs(pos-x0));
    const z=material().z;
    z0??=z;drift=Math.max(drift,Math.abs(z-z0));
    const g=handGap(p);
    if(p.state==='climb')pulls++;
    const by=g.map(Math.abs).sort((a,b)=>a-b),up=g.some(v=>v>.035);
    still=keys.includes('a')||keys.includes('d')?0:still+1;
    if(up&&!wasUp)steps++;wasUp=up;lift=Math.max(lift,...g);
    lo=Math.min(lo,...g);hi=Math.max(hi,by[0],...(still>26?g:[]));samples++;
    peak=Math.max(peak,p.model.root.position.distanceTo(p.pos));
   }
  }
 };
 try{
  i.bindings.setScheme('th');frames(42);assert(p.grounded);
  frames(8,'w');frames(16,'wj');frames(32);
  assert.equal(p.state,'ledge');
  const anchor=material().x;
  frames(15,'d');const right=material().x;frames(22,'a');const left=material().x;
  assert(anchor-right>.24&&left-right>.25,'shimmy controls');
  frames(34);
  frames(2,'j');frames(36);
  assert(p.grounded&&!p.dead&&Math.abs(local().y-3.3)<.025,'landing');
  assert(samples>48&&pulls>=2);
  if(moving&&key!=='down')assert(rebuilds>20);
  assert(moving?travel>.1:travel<.002,'support movement '+travel);
  assert(peak<.02&&drift<.012,'material drift');
  for(const arm of p.model.limbs.arm)assert(Math.abs(arm.stretch-1)<.02,'hand not released '+arm.stretch);
  assert(steps>=3&&lift>.05&&lift<.2,'hand over hand '+steps+' '+lift);
  assert(Math.max(-lo,hi)<.035,'missed lip');
  console.log('PASS',name,JSON.stringify({samples,pulls,rebuilds,steps,lift:+lift.toFixed(3),travel:+travel.toFixed(3),drift:+drift.toFixed(6),lo:+lo.toFixed(4),hi:+hi.toFixed(4)}));pass++;
 }catch(e){console.error('FAIL',name,e.message.slice(0,80),JSON.stringify({n,samples,pulls,rebuilds,travel,drift,lo,hi,local:local().toArray()}));fail++}
 finally{i.simulateBlur();w.dispose()}
}
if(!pass&&!fail)throw Error('No matching hand cases');
console.log('Rim contact',pass,'passed',fail,'failed');if(fail)process.exitCode=1;
