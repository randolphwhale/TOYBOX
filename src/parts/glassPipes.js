import * as T from 'three';
import {partYaw} from '../core/math.js';
import {Entity} from '../play/Entity.js';
const V=T.Vector3,Y=new V(0,1,0),Z=new V(0,0,1);
const tones={lagoon:0x22b9b0,berry:0xf25472,honey:0xf9ac30,iris:0x8472ec,sky:0x419bea};
const ports={mouth:['forward'],tube:['back','forward'],bend:['back','right'],rise:['back','up'],drop:['forward','down'],shaft:['down','up'],fork:['back','left','right'],cross:['back','forward','left','right']};
const dir={forward:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],up:[0,1,0],down:[0,-1,0]};
const offset=new V(0,1.18,0);
const vector=name=>new V(...dir[name]);
const kind=p=>p.type.slice(6);
const names=k=>ports[k]||ports.tube;
const radius=.99;
const ring=(r,t)=>new T.TorusGeometry(r,t,7,32);
const span=p=>['tube','shaft'].includes(kind(p))?Math.min(24,Math.max(4,+p.props?.length||4)):4;
const mat=(color,opacity=1)=>new T.MeshStandardMaterial({color,roughness:.32,transparent:opacity<1,opacity,depthWrite:opacity===1,side:opacity===1?T.FrontSide:T.DoubleSide});
function mesh(p){
 const root=new T.Group(),k=kind(p),t=p.props||{},accent=tones[t.trim]||tones.lagoon;
 const body=new T.Group();body.position.copy(offset);root.add(body);
 const glass=mat(0x96ecff,.16),rim=mat(accent),white=mat(0xfffbe8),dark=mat(0x244769);
 const add=(g,m,pos,axis=Z,parent=body)=>{
  const b=new T.Mesh(g,m);b.position.copy(pos);b.quaternion.setFromUnitVectors(Z,axis);parent.add(b);return b;
 };
 const sockets=k==='mouth'?['back','forward']:names(k),r=span(p)/2;
 const ends=sockets.map(n=>vector(n).multiplyScalar(r));
 const turn=['bend','rise','drop'].includes(k);
 const curve=turn?new T.QuadraticBezierCurve3(ends[0],new V(),ends[1]):null;
 function skin(path){
  add(new T.TubeGeometry(path,turn?24:3,radius,32,false),glass,new V());
  const line=new T.TubeGeometry(path,turn?22:3,.035,6,false);
  const side=turn?ends[0].clone().cross(ends[1]).normalize():k==='shaft'?Z:path.getTangent(0).cross(Y).normalize();
  for(const sign of [-1,1])add(line,white,side.clone().multiplyScalar(sign*radius));
 }
 if(turn)skin(curve);
 else if(ends.length===2)skin(new T.LineCurve3(...ends));
 else{
  add(new T.SphereGeometry(1.36,24,16),glass,new V());
  for(const end of ends)skin(new T.LineCurve3(end.clone().setLength(.91),end));
  add(ring(1.36,.06),rim,new V(),Y);
 }
 for(const [i,end] of ends.entries()){
  const a=end.clone().normalize();
  add(ring(radius,.073),rim,end.clone().addScaledVector(a,-.09),a);
  add(ring(radius,.032),white,end.clone().addScaledVector(a,-.2),a);
  if(k==='mouth'&&!i){
   add(ring(1.065,.13),rim,end.clone().addScaledVector(a,.08),a);
   for(let j=0;j<8;j++)add(new T.SphereGeometry(.06,8,6),white,new V(1.05*Math.sin(j*Math.PI/4),1.05*Math.cos(j*Math.PI/4),-2.2));
  }
 }
 if(k==='mouth'||k==='boost'){
  for(const z of [-.54,.22,.98])for(const sign of [-1,1]){
   const b=add(new T.BoxGeometry(.14,.07,.56),rim,new V(sign*.17,-.86,z));
   b.rotation.y=-sign*.68;
  }
 }
 if(k==='coin'){
  for(const z of [-1,0,1]){
   const b=add(new T.CylinderGeometry(.28,.28,.1,20),mat(0xffbc25),new V(0,0,z));b.rotation.x=Math.PI/2;b.name='fare';
   add(ring(.21,.026),white,new V(0,-.06,0),Y,b);
  }
 }
 if(k==='patrol'){
  const crab=new T.Group();crab.name='courier';body.add(crab);
  add(new T.IcosahedronGeometry(.48,1),mat(0x914ed3),new V(),Z,crab);
  for(const sign of [-1,1]){
   for(const x of [-.18,.18]){
    add(new T.SphereGeometry(.145,10,8),white,new V(x,.08,sign*.39),Z,crab);
    add(new T.SphereGeometry(.075,9,7),dark,new V(x,.075,sign*.495),Z,crab);
   }
   add(new T.ConeGeometry(.2,.55,6),mat(0xffaf30),new V(sign*.6,.03,0),new V(sign,0,0),crab).rotation.z=-sign*Math.PI/2;
  }
  add(ring(.54,.04),mat(0xffc748),new V(),Z,crab);
 }
 if(k==='snap'){
  const jaw=new T.Group();jaw.name='snap';body.add(jaw);
  add(new T.SphereGeometry(.64,20,14),mat(0xee4055),new V(),Z,jaw);
  for(const sign of [-1,1]){
   for(const x of [-.235,.235]){
    add(new T.SphereGeometry(.17,12,8),white,new V(x,.13,sign*.55),Z,jaw);
    add(new T.SphereGeometry(.08,10,6),dark,new V(x,.11,sign*.69),Z,jaw);
   }
   for(const x of [-.2,0,.2])add(new T.ConeGeometry(.105,.25,6),white,new V(x,-.31,sign*.55),new V(0,0,-1),jaw).rotation.x=Math.PI;
  }
  for(let i=0;i<8;i++){const a=i*Math.PI/4;add(new T.ConeGeometry(.135,.31,6),dark,new V(.72*Math.sin(a),.72*Math.cos(a),0),Z,jaw).rotation.z=-a}
 }
 if(k==='gate'){
  add(ring(.88,.095),mat(0xff8a49),new V());
  for(const sign of [-1,1]){
   const g=add(new T.BoxGeometry(1.46,.58,.14),mat(0xef5265),new V(0,.34*sign,0));g.name=sign>0?'upper':'lower';
   add(new T.BoxGeometry(1.35,.09,.16),white,new V(),Z,g);
  }
 }
 return root;
}
const number=(label,value,min,max,step=1)=>({type:'number',label,default:value,min,max,step});
const select=(label,value,options)=>({type:'select',label,default:value,options});
const entries=[
 ['mouth','Dock','Walk into the large ring to ride. The paired route can deliver you here too.'],
 ['tube','Straight','Carry the rider straight through. Length can be adjusted.'],
 ['bend','Elbow','Bend from the back socket toward the right. Rotate in quarter turns.'],
 ['rise','Upturn','Curve from the back socket into a shaft above.'],
 ['shaft','Shaft','Travel vertically. Length can be adjusted.'],
 ['drop','Crest','Curve from below out through the forward socket.'],
 ['fork','Fork','Choose a branch with movement. Without input, follow the preferred open path.'],
 ['cross','Crossroads','A four-way junction. Hold a direction before reaching the centre.'],
 ['boost','Jet','Accelerate through the next stretch.'],
 ['coin','Treasure','Collect the gold trail once per run.'],
 ['gate','Shutter','A timed gate. A shut gate sends riders back or holds them until it opens.'],
 ['patrol','Courier','A prickly courier patrols connected pipes. It turns back at a dock or shutter. Switch it off to pass safely.'],
 ['snap','Puffer','A prickly passenger inflates on a rhythm. Ride through when it shrinks or bypass its tube.']
];
export const pipeDefs=entries.map(([key,title,text])=>{
 const branch=['fork','cross'].includes(key),timed=['snap','gate'].includes(key);
 return {id:'glass_'+key,category:'contraptions',label:'Glass Pipe • '+title,description:text+' Match rings on a 4 m grid. Open ends release the rider.',tags:['tube','pipe','clear','glass','route','transport'],scaleMode:'none',size:[4,2.36,4],...(key==='tube'?{measures:{z:'length'}}:key==='shaft'?{measures:{y:'length'}}:{}),
 sizeFor:p=>key==='shaft'?[2.3,span(p),2.3]:[branch||key==='bend'?4:2.3,2.36,span(p)],
 props:{
 trim:select('Band colour','lagoon',Object.keys(tones)),
 ...(key==='mouth'?{mode:select('Dock mode','both',['both','entrance','exit']),speed:number('Speed (m/s)',8,2,24,.5),launch:number('Exit lift',2,0,20,.5)}:{}),
 ...(['tube','shaft'].includes(key)?{length:number('Length (m)',4,4,24,2)}:{}),
 ...(branch?{prefer:select('Preferred socket',key==='fork'?'right':'forward',names(key)),wait:number('Decision time (s)',.55,0,4,.05),switch:{type:'channel',label:'Switch branch while ON',default:''}}:{}),
 ...(timed?{period:number('Cycle (s)',3,.6,15,.1),phase:number('Start phase',0,0,1,.05),active:number('Danger fraction',.45,.1,.9,.05),disable:{type:'channel',label:'Safe while ON',default:''}}:{}),
 ...(key==='gate'?{response:select('Closed shutter','bounce',['bounce','wait'])}:{}),
 ...(key==='coin'?{value:number('Coin reward',3,1,100)}:{}),
 ...(key==='patrol'?{speed:number('Patrol speed',3,1,12,.5),disable:{type:'channel',label:'Sleep while ON',default:''},limit:number('Turn after (pieces)',5,1,50)}:{}),
 ...(key==='boost'?{speed:number('New speed',16,2,30,.5)}:{}),
 output:{type:'channel',label:'Pulse on passage',default:''}},
 buildMesh:mesh,colliders:()=>[],create:(p,c)=>new Entity(p,c)};
});
export function pipeSockets(p){
 return names(kind(p)).map(name=>{
  const axis=vector(name).applyAxisAngle(Y,partYaw(p));
  return {name,axis,at:new V(...p.pos).addScaledVector(axis,span(p)/2)};
 });
}
export function pipeNetwork(w){
 const items=w.entities.filter(e=>e.part?.type.startsWith('glass_')&&pipeDefs.some(d=>d.id===e.part.type));
 if(!items.length)return null;
 const nodes=items.map(e=>{
  const k=kind(e.part),center=e.pos.clone().add(offset),r=span(e.part)/2;
  const socket=n=>{const axis=vector(n).applyAxisAngle(Y,e.yaw);return {name:n,axis,at:center.clone().addScaledVector(axis,r)}};
  return {e,k,center,r,last:e.pos.clone(),angle:e.yaw,t:e.part.props||{},ends:names(k).map(socket),lip:socket('back'),taken:false};
 });
 const bins=new Map(),key=v=>v.toArray().map(x=>Math.round(x*100)).join(',');
 function connect(){
 bins.clear();
 for(const n of nodes)for(const s of n.ends){s.next=null;const id=key(s.at);if(!bins.has(id))bins.set(id,[]);bins.get(id).push({n,s})}
 for(const list of bins.values())if(list.length===2&&list[0].s.axis.dot(list[1].s.axis)<-.999){
  list[0].s.next=list[1];list[1].s.next=list[0];
 }
 }
 connect();
 // Keep the actual socket vectors alive so the ride, patrols and active
 // Bezier curves all see the same moving coordinate system.
 function refresh(){
  let changed=false;
  for(const n of nodes){
   const e=n.e;
   if(e.yaw===n.angle&&e.pos.equals(n.last))continue;
   n.center.copy(e.pos).add(offset);n.last.copy(e.pos);n.angle=e.yaw;
   for(const s of [...n.ends,n.lip]){
    s.axis.copy(vector(s.name)).applyAxisAngle(Y,e.yaw);
    s.at.copy(n.center).addScaledVector(s.axis,n.r);
   }
   changed=true;
  }
  if(changed)connect();
 }
 const docks=nodes.filter(n=>n.k==='mouth'),hazards=nodes.filter(n=>n.k==='gate'||n.k==='snap');
 const active=n=>n.e.alive&&!n.e.inactive;
 let ride=null,lock=0;
 const patrols=nodes.filter(n=>n.k==='patrol').map(n=>({base:n,n,a:n.ends[0],b:n.ends[1],u:.5,steps:0,mesh:n.e.object3D.getObjectByName('courier'),at:n.center.clone(),cool:0}));
 function advance(m,dt,p){
  const {base}=m,sleep=!active(base)||base.t.disable&&w.signals.get(base.t.disable);
  if(!m.mesh)return;
  m.cool=Math.max(0,m.cool-dt);
  m.mesh.scale.setScalar(sleep ? .32 : 1);
  if(sleep)return;
  m.u+=dt*(base.t.speed||3)/Math.max(1,m.a.at.distanceTo(m.b.at));
  if(m.u>=1){
   const next=m.b.next;m.u-=1;
   if(!next||!active(next.n)||next.n.shut||next.n.k==='mouth'||++m.steps>=(base.t.limit||5)){
    [m.a,m.b]=[m.b,m.a];m.steps=0;
   }else{
    m.n=next.n;m.a=next.s;
    const choices=m.n.ends.filter(s=>s!==m.a);
    m.b=choices.find(s=>s.name===m.n.t.prefer)||choices[0];
    if(choices.length>1&&m.n.t.switch&&w.signals.get(m.n.t.switch))m.b=choices.find(s=>s!==m.b);
   }
  }
  if(m.n.ends.length>2){
   if(m.u<.5)m.at.copy(m.a.at).lerp(m.n.center,m.u*2);else m.at.copy(m.n.center).lerp(m.b.at,m.u*2-1);
  }else if(Math.abs(m.a.axis.dot(m.b.axis))<.01){
   const v=1-m.u;m.at.copy(m.a.at).multiplyScalar(v*v).addScaledVector(m.n.center,2*v*m.u).addScaledVector(m.b.at,m.u*m.u);
  }else m.at.copy(m.a.at).lerp(m.b.at,m.u);
  m.mesh.position.copy(m.at).sub(base.center).applyAxisAngle(Y,-base.e.yaw);
  m.mesh.rotation.y=Math.atan2(m.b.axis.x,m.b.axis.z)-base.e.yaw;
  m.mesh.rotation.z=.18*Math.sin(w.ctx.time*8);
  if(!m.cool&&ride&&ride.n===m.n&&m.at.distanceTo(p.pos.clone().addScaledVector(normal(p),.78))<.84){
   p.hurt(1,{reason:'Pipe courier',knockback:false});m.cool=1.4;
   [m.a,m.b]=[m.b,m.a];m.u=1-m.u;
  }
 }
 function normal(p){return p.gravityFrame?Y.clone().applyQuaternion(p.gravityFrame.q):Y}

 function route(n,start,end){
  ride.visits.set(start,(ride.visits.get(start)||0)+1);
  const bend=Math.abs(start.axis.dot(end.axis))<.01;
  const path=bend?new T.QuadraticBezierCurve3(start.at,n.center,end.at):new T.LineCurve3(start.at,end.at);
  Object.assign(ride,{n,start,end,path,len:path.getLength(),dist:0,passed:false,wait:0,choice:null,hint:false});
 }
 function leave(p,end,reset=false){
  const r=ride;ride=null;lock=.55;p.release('glass');
  p.pos.copy(end.at).addScaledVector(end.axis,.52);p.pos.addScaledVector(normal(p),-.78);
  p.vel.copy(end.axis).multiplyScalar(reset?3:Math.min(11,r.speed));
  if(!reset&&Math.abs(end.axis.dot(normal(p)))<.1)p.vel.addScaledVector(normal(p),r.n.t.launch??2);
  p.launch(p.vel.clone(),{lockMs:190});
  const tangent=p.gravityFrame?end.axis.clone().applyQuaternion(p.gravityFrame.inv):end.axis;
  p.yaw=Math.atan2(tangent.x,tangent.z);
 }
 function step(dt){
  const p=w.player;if(!p)return;
  refresh();
  lock=Math.max(0,lock-dt);
  for(const n of hazards){
   const t=n.t,cycle=((w.ctx.time/(t.period||3))+(t.phase||0))%1;
   n.shut=cycle<(t.active??.45)&&!(t.disable&&w.signals.get(t.disable));
   const root=n.e.object3D;
   if(n.k==='snap'){
    const m=root.getObjectByName('snap');if(m){m.scale.setScalar(n.shut?1:.28);m.position.y=n.shut?0:-.62;m.rotation.z=Math.sin(w.ctx.time*5)*.14}
   }else for(const s of [-1,1]){
    const m=root.getObjectByName(s>0?'upper':'lower');if(m)m.position.y=s*(n.shut ? .34 : 1.19);
   }
  }
  for(const m of patrols)advance(m,dt,p);
  if(ride&&(p.dead||!active(ride.n)||!p.isHeldBy('glass'))){p.release('glass');ride=null;lock=.6}
  if(!ride){
   if(lock||p.dead||p.held||p.mounted||p._holds?.size||w.ctx.paused||w.ctx.cutscene||w.ctx.battle?.active)return;
   const mid=p.pos.clone().addScaledVector(normal(p),.8);
   const dock=docks.find(n=>active(n)&&n.t.mode!=='exit'&&n.lip.at.distanceToSquared(mid)<1);
   if(!dock)return;
   ride={dock,speed:dock.t.speed||8,age:0,visits:new Map()};
   route(dock,dock.lip,dock.ends[0]);p.hold('glass',{hide:false});w.ctx.audio?.play?.('switch');
  }
  const r=ride,{n,start}=r;
  if((r.age+=dt)>45&&r.visits.get(start)>3){leave(p,r.dock.lip,true);w.game.toast?.('Pipe loop • Back to the dock');return}
  const half=r.len*.5,branch=n.ends.length>2;
  if(branch&&!r.hint){
   w.game.toast?.('Choose a pipe with the movement keys');
   r.hint=true;
  }
  if(branch&&!r.passed){
   const input=w.input.move;
   if(Math.hypot(input.x,input.z)>.32){
    const cam=w.camera.camera;
    const vertical=normal(p);
    const view=new V(input.x,input.z,0).applyQuaternion(cam.quaternion).projectOnPlane(vertical);
    const forward=new V(0,0,-1).applyQuaternion(cam.quaternion).projectOnPlane(vertical);
    if(forward.lengthSq()>.01)view.copy(forward.normalize()).multiplyScalar(input.z).addScaledVector(new V(1,0,0).applyQuaternion(cam.quaternion),input.x);
    const best=n.ends.filter(s=>s!==start).sort((a,b)=>b.axis.dot(view)-a.axis.dot(view))[0];
    if(best.axis.dot(view)>.3)r.choice=best;
   }
  }
  if(!r.passed&&n.shut&&n.k==='gate'&&n.t.response==='wait'&&r.dist+dt*r.speed>=half-.72){
   r.dist=half-.72;
   p.hold('glass',{hide:false,pos:n.center.clone().addScaledVector(start.axis,.72).addScaledVector(normal(p),-.78)});return;
  }
  r.dist=Math.min(r.len,r.dist+dt*r.speed);
  if(!r.passed&&r.dist>=half){
   r.dist=half;
   if(branch){
    r.wait+=dt;
    if(!r.choice&&r.wait<(n.t.wait??.55)){p.hold('glass',{hide:false,pos:n.center.clone().addScaledVector(normal(p),-.78)});return}
    const choices=n.ends.filter(s=>s!==start);
    let def=choices.find(s=>s.name===n.t.prefer)||choices.find(s=>s.axis.dot(start.axis)<-.9)||choices.at(-1);
    if(n.t.switch&&w.signals.get(n.t.switch))def=choices.find(s=>s!==def);
    r.end=r.choice||def;
   }

   r.passed=true;
   if(n.t.output)w.signals.pulse(n.t.output);
   if(n.k==='boost')r.speed=n.t.speed||16;
   if(n.k==='coin'&&!n.taken){
    n.taken=true;w.game.addCoins(n.t.value??3);n.e.object3D.traverse(o=>{if(o.name==='fare')o.visible=false});w.ctx.audio?.play?.('coin');
   }
   if(n.shut||n.k==='mouth'&&start!==n.lip&&n.t.mode==='entrance'){
    if(n.k==='snap')p.hurt(1,{reason:'Puffer'});
    if(p.dead){p.release('glass');ride=null;return}
    r.end=start;
    r.reverse=true;
   }
  }
  const point=branch||r.reverse?(r.passed?n.center.clone().lerp(r.end.at,(r.dist-half)/half):start.at.clone().lerp(n.center,r.dist/half)):r.path.getPointAt(r.dist/r.len);
  point.addScaledVector(normal(p),-.78);p.hold('glass',{pos:point,hide:false});
  const d=r.passed?r.end.axis:start.axis.clone().negate();
  const local=p.gravityFrame?d.clone().applyQuaternion(p.gravityFrame.inv):d;
  if(Math.abs(local.y)<.5)p.yaw=Math.atan2(local.x,local.z);
  if(r.dist>=r.len){
   const next=r.end.next;
   if(!next||!active(next.n)){leave(p,r.end);return}
   const end=next.n.k==='mouth'?next.n.lip:next.n.ends.find(s=>s!==next.s);
   r.reverse=false;route(next.n,next.s,end);
  }
 }
 return {step,nodes,patrols,get ride(){return ride}};
}

export function glassTour(){
 const parts=[],add=(type,pos,rot=0,props={},scale=[1,1,1])=>parts.push({id:'flow'+parts.length,type,pos,rot,yaw:0,scale,props});
 const pipe=(k,x,y,z,r=0,trim='lagoon',o={})=>add('glass_'+k,[x,y,z],r,{...o,trim});
 add('grass_block',[0,-2,-7],0,{},[4,2,8]);
 add('grass_block',[-16,-2,0],0,{},[5,2,4]);
 add('grass_block',[16,5,0],0,{},[5,3,4]);
 add('start',[0,.1,-13]);
 pipe('mouth',0,0,-8);pipe('coin',0,0,-4,0,'honey');pipe('fork',0,0,0,0,'iris',{wait:1.2,prefer:'right'});
 pipe('snap',-4,0,0,1,'berry',{period:4});
 pipe('coin',-8,0,0,1,'honey',{value:8});pipe('mouth',-12,0,0,1,'berry');
 pipe('rise',4,0,0,1);pipe('shaft',4,4,0);pipe('drop',4,8,0,1);
 pipe('boost',8,8,0,1,'sky');pipe('mouth',12,8,0,3,'sky');
 for(let j=0;j<3;j++)add('coin',[15+j,8.4,0]);
 add('goal_star',[18,8.2,0]);add('tree',[-18,0,2]);add('tree',[19,8,-2.5]);
 return {name:'Glassworks • The High Road',version:1,parts,settings:{sky:'day',killY:-35}};
}
