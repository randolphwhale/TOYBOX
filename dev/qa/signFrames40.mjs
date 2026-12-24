// Real Read prompts, surface meshes, camera collision and projected text corners.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine(); await registry.ensureAll();
const {Vector3:V,Quaternion:Q}=THREE;
const Y=new V(0,1,0),rad=Math.PI/180;
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
const part=(id,type,pos,scale=[1,1,1],props={},yaw=0)=>({id,type,pos,scale,props,rot:0,yaw});
const baseline=process.argv.includes('--baseline'),fail=[];
const check=(ok,msg)=>{if(!ok&&!baseline) fail.push(msg)};
const close=(a,b,d=.0001)=>Math.abs(a-b)<d;
const deg=a=>Math.round(a/rad*10)/10;
const f=x=>Math.round(x*1000)/1000;
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function sample(w,inv,sign){
 const c=w.camera.camera,ray=c.getWorldDirection(new V()).applyQuaternion(inv);
 const yaw=Math.atan2(ray.x,ray.z),eye=c.position.clone();
 const hero=w.player.pos.clone().addScaledVector(Y.clone().applyQuaternion(inv.clone().invert()),1);
 let face=null;
 sign.object3D.updateWorldMatrix(true,true);
 sign.object3D.traverse(m=>{
  if(m.geometry?.type!=='PlaneGeometry')return;
  const p=m.getWorldPosition(new V()),normal=new V(0,0,1).transformDirection(m.matrixWorld);
  const dot=normal.dot(eye.clone().sub(p).normalize());
  if(face && face.dot>=dot)return;
  const rope=eye.clone().sub(p);
  const at=p.clone().applyQuaternion(inv).sub(w.player.pos.clone().applyQuaternion(inv));
  rope.applyQuaternion(inv);
  const t=-(rope.x*at.x+rope.z*at.z)/(rope.x**2+rope.z**2);
  at.addScaledVector(rope,t);
  const lad=t>0&&t<1&&Math.hypot(at.x,at.z)<.44&&at.y<1.66&&at.y>0;
  let width=0,x=0,y=0;
  const corners=m.geometry.attributes.position;
  for(let i=0;i<4;i++){
   const pr=new V().fromBufferAttribute(corners,i).applyMatrix4(m.matrixWorld).project(c);
   x=Math.max(x,Math.abs(pr.x));y=Math.max(y,Math.abs(pr.y));
   width+=pr.x*(i%2?.5:-.5);
  }
  face={mesh:m,dot,center:p.project(c),x,y,width:Math.abs(width),lad};
 });
 return {yaw,eye,face,hero:hero.project(c),fov:c.fov};
}
// Check actual rendered vertices, including the cap and its bobble. The
// movement capsule and a ray through the board centre miss the lower line.
function hatGap(w,face){
 const p=w.player.model,cam=w.camera.camera,point=new V();
 function edge(root,high,only){
   root.updateWorldMatrix(true,true);
   let y=high?-Infinity:Infinity;
   root.traverse(node=>{
     if(only&&node!==root)return;
     const pos=node.geometry?.attributes.position;
     if(!pos)return;
     for(let i=0;i<pos.count;i++){
       point.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld).project(cam);
       y=high?Math.max(y,point.y):Math.min(y,point.y);
     }
   });
   return y;
 }
 return (edge(face.mesh,false,true)-edge(p.hat,true,false))*300;
}
async function probe(label,options={}){
 const {view=0,side=0,angle=0,scale=1,type='signpost',gravity,range=1.65,hz=60,aspect=16/9,extra=[],preset='free',manual=false,skip=false,action,setup,profile={}}=options;
 const frame=new Q().setFromUnitVectors(Y,new V(...axes[gravity||'down'])),inv=frame.clone().invert();
 const at=(x,y,z)=>new V(x,y,z).applyQuaternion(frame);
 const slab=at(0,-.5,0),size=at(54,1,54).toArray().map(Math.abs);slab.y-=size[1]/2;
 const x=range*Math.sin(side*rad),z=range*Math.cos(side*rad),dx=gravity?2:0;
 const parts=[part('start','start',at(dx+x,.08,z).toArray(),[1,1,1],{},view),
  part('ground','block',slab.toArray(),[size[0]/2,size[1],size[2]/2]),
  part('sign',type,at(dx,.01,0).toArray(),Array.isArray(scale)?scale:[scale,scale,scale],
   {text:'CLOCK TOWER|Climb the hill to wind the copper bell.',read:'always',mustRead:true,readChannel:'bell'},angle),
  ...extra];
 if(gravity)parts.push(part('field','gravity_field',[0,-30,0],[7,7,7],{direction:gravity}));
 const w=await makeWorld({version:1,name:label,parts,settings:{killY:-50},ext:{view:{preset},camera:profile}},{aspect,noBatch:!!gravity});
 const p=w.player,r=w.camera.rig,c=r.camera,sign=w.entities.find(e=>e.id==='sign'),hub=w.ctx._npcHub;
 const i=stubInput();setInput(w,i);
 const step=()=>{w.update(1/hz);i.clearEdges();c.updateMatrixWorld(true)};
 const tick=d=>{for(let j=0;j<Math.ceil(hz*d);j++)step()};
 const ok=(ok,msg)=>check(ok,label+' '+msg);
 try{
  tick(1.4);r.yaw=view*rad;setup?.({w,sign,frame});tick(setup?1:.35);
  if(manual)r.manualT=r.manualPitchT=0;
  const S=()=>sample(w,inv,sign),start=S(),from=r.yaw,startPitch=r.pitch;
  assert(hub?.near===sign?._signReader&&hub?.near,label+' prompt');
  i.action.pressed=true;step();
  assert(hub.panel?.owner===sign._signReader,label+' open');
  let prev=S(),peak=Math.abs(delta(prev.yaw,start.yaw)),big=peak*hz/rad,travel=peak,worst=0;
  const read=()=>{
   step();
   const a=S(),stepYaw=Math.abs(delta(a.yaw,prev.yaw));
   big=Math.max(big,stepYaw*hz/rad);travel+=stepYaw;prev=a;
   peak=Math.max(peak,Math.abs(delta(a.yaw,start.yaw)));
   worst=Math.max(worst,Math.abs(a.hero.x),Math.abs(a.hero.y));
   ok(!r.collision.solidPoint(c.position,.055)||gravity,'solid');
  };
  for(let j=0;j<Math.ceil(hz*1.32);j++)read();
  const mid=S(),a=mid.face,A=start.face;
  const moved=!!r.readView?.k;
  if(process.env.DETAIL)console.log('sample',mid.eye.toArray(),mid.fov,mid.hero.toArray(),a.center.toArray(),a.x,a.y,r.readView);
  ok(close(delta(r.yaw,from),0),'control frame rotated '+deg(delta(r.yaw,from)));
  ok(close(delta(r.inputYaw,r.yaw),0),'movement changed');
  ok(close(r.pitch,startPitch),'pitch changed');
  ok(peak<35.1*rad&&travel<36*rad&&big<105,'turn '+[deg(peak),deg(travel),f(big)]);
  ok(worst<.86||preset!=='free','hero out');
  if(preset==='first'){
   ok(w.ctx.firstPerson?.active,'not first person');
   ok(mid.eye.distanceTo(start.eye)<.015,'first-person position');
  }
  if(skip)ok(!moved&&peak<.015,'overrode camera');
  else if(a){
   ok(moved,'missing view');
   ok(!r._silWant,'read through silhouette');
   ok(a.x<=.96&&a.y<=.9,'face corners '+[f(a.x),f(a.y)]);
   // A low board needs a shoulder when a straight view passes through Lad.
   // The lowest line must clear the hat. A rise trades a small amount
   // of front-on area for actual legibility while keeping the heading.
   const straight=['front','rear','36°','narrow','hologram'].includes(label);
   if(straight){
     const gap=hatGap(w,a);
     console.log(label,'real lowest edge to hat at 600 px',f(gap));
     ok(gap>0,'hat over lower edge '+f(gap));
     ok(peak<.001,'arbitrary turn');
   }
   // Text plates close to the ground may call for a higher view. Keep
   // at least 80% of the face-on projection in these cases.
   const floor=straight||A.lad||a.center.y>.12&&mid.eye.y>start.eye.y+.1 ? .8 : .9;
   ok(a.dot>=Math.min(floor,A.dot)-.005&&a.dot>.4,'facing '+f(a.dot));
   ok(Math.abs(a.center.x)<=.24&&a.center.y>=-.1&&a.center.y<=.56,'center '+[f(a.center.x),f(a.center.y)]);
   if(!gravity&&['signpost','volt_neon_sign'].includes(type))ok(!a.lad,'head blocks text');
  }
  if(action)action({w,r,hub,sign,tick,ok,step,i,read,S});
  else{
   hub.closePanel();
   for(let j=0;j<Math.ceil(hz*1.35);j++)read();
   const end=S();
   ok(!r.readView,'leaked');
   if(moved&&r.settings.silhouette!==false&&r.limits?.seeThrough!=='never')ok(r._silWant,'missing silhouette after read');
   ok(close(delta(end.yaw,start.yaw),0,.005)&&end.eye.distanceTo(start.eye)<.075&&Math.abs(end.fov-start.fov)<.08,'release '+[deg(delta(end.yaw,start.yaw)),f(end.eye.distanceTo(start.eye)),f(end.fov-start.fov)]);
   ok(big<108,'return too fast '+f(big));
  }
  ok(!w._pErr&&!w.entities.some(e=>e._errd),'exception');
  console.log(label, 'start→read', deg(start.yaw),deg(mid.yaw),'face',A&&f(A.dot),a&&f(a.dot),'NDC',a&&f(a.center.x),a&&f(a.center.y),'width',a&&f(a.width),'lad',a?.lad,'peak°/s',f(big),'release',deg(delta(r.yaw,from)));
 }catch(e){console.error(label,e.message);fail.push(label+' '+e.message)}
 finally{w.dispose()}
}
const cases=[
 ['front',{view:180}],['rear',{side:180}],['east',{side:90,view:-90}],['west',{side:-90,view:90}],
 ['reverse',{view:0}],['parallel',{side:90,view:0}],['36°',{view:-148,side:40,angle:36}],
 ['bank left',{view:118,side:-41,angle:4}],['bank right',{view:-118,side:41,angle:-4}],
 ['mini',{view:180,scale:.55}],['large',{view:180,scale:2.8}],['stretched',{view:180,scale:[3,1.2,.4]}],
 ['tall',{view:180,scale:6,range:9.5,action:({hub,ok})=>{
   ok(hub.panel?.owner?.isSign,'out of range at permitted scale');hub.closePanel();
 }}],
 ['narrow',{view:180,aspect:.8}],['30Hz',{side:90,view:-90,hz:30}],['144Hz',{side:90,view:-90,hz:144}],
 ['manual',{side:90,view:-90,manual:true,skip:true}],['first',{side:90,view:-90,preset:'first',skip:true}],
 ['first front',{view:180,preset:'first',skip:true}],['first reverse',{view:0,preset:'first',skip:true}],
 ['course',{side:0,view:143,type:'ch_course_sign'}],['course back',{side:180,type:'ch_course_sign',skip:true}],
 ['neon',{side:0,view:167,type:'volt_neon_sign'}],['gate',{view:180,type:'volt_neon_gate'}],['hologram',{view:180,type:'star_holo_sign'}],
 ['projector',{view:0,type:'star_holo_projector',skip:true}],
 ['fixed',{view:0,skip:true,setup:({w})=>w.camera.hint({mode:'fixed',pos:[0,4,-6],target:[0,1,0],fov:49,blend:0})}],
 ['limited',{view:0,skip:true,profile:{manual:'limited'}}],
 ['silhouette off',{view:0,setup:({w})=>{w.camera.rig.settings.silhouette=false},action:({r,hub,tick,ok})=>{
   hub.closePanel();tick(1.35);ok(!r._silWant,'overrode silhouette setting');
 }}],
 ['opaque',{view:0,profile:{seeThrough:'never'},action:({r,hub,tick,ok})=>{
   hub.closePanel();tick(1.35);ok(!r._silWant,'overrode authored see-through');
 }}],
 ['blocked',{side:90,view:-90,extra:[part('wall','block',[5,-1,-2.2],[.45,8,.8])],
   action:({r,ok})=>ok(r.readView?.turn<0,'turned into a wall')}],
 ['shut',{side:90,view:-90,extra:[part('wall','block',[5,-1,0],[.5,8,10])],skip:true}],
 ['handoff',{side:90,view:-90,action:({r,i,tick,ok,hub,S})=>{
   const a=S().yaw; i.lookMouse={dx:40,dy:0};tick(1/60);i.lookMouse.dx=0;
   const b=S().yaw;ok(close(delta(b,a),-.1,.004),'drag');
   tick(3);ok(!r.readView&&close(delta(S().yaw,b),0,.004),'manual latch');
   hub.closePanel();tick(1);ok(close(delta(S().yaw,b),0,.004),'discarded manual bearing');
 }}],
 ['zoom',{side:90,view:-90,action:({i,r,step,tick,ok,hub})=>{
   const yaw=r.yaw;i.zoomStep=1;step();i.zoomStep=0;tick(1.2);
   ok(!r.readView&&close(delta(yaw,r.yaw),0)&&r.zoomDist>12,'zoom changed heading');
   hub.closePanel();
 }}],
 ['field front',{view:-90,side:90,gravity:'front',skip:true}],
 ['cutscene',{side:90,view:-90,action:({w,r,tick,ok,hub})=>{
   w.ctx.cutscene=true;tick(.3);ok(!r.readView,'director interruption');
   w.ctx.cutscene=false;tick(1);ok(!r.readView,'reclaimed director');
   hub.closePanel();
 }}],
 ['eyes',{side:-90,view:90,action:({w,r,tick,ok,hub})=>{
   w.ctx.kits.view.setView('first');tick(.3);ok(w.ctx.firstPerson.active&&!r.readView,'first interruption');
   w.ctx.kits.view.setView('free');tick(1);ok(!r.readView,'reclaimed first');
   hub.closePanel();
 }}],
 ['hidden',{side:90,view:-90,action:({w,r,sign,tick,ok,hub})=>{
   const y=r.yaw;w.setEntityActive(sign,false,{fx:false});tick(.95);
   ok(!hub.panel&&!r.readView&&close(delta(r.yaw,y),0),'inactive');
 }}],
 ['despawn',{side:-90,view:90,action:({w,r,sign,tick,ok,hub})=>{
   const y=r.yaw;w.ctx.despawn(sign);tick(.9);
   ok(!hub.panel&&!r.readView&&close(delta(r.yaw,y),0),'despawn');
 }}],
 ...Object.keys(axes).map(gravity=>['local '+gravity,{view:-90,side:90,gravity,setup:({w,sign,frame})=>{
    // Existing actor-pose path with an authored local mounting basis.
    sign.towerBasis=frame;w._place(sign);sign.object3D.updateMatrix();
 }}]),

];
for(const [name,o] of cases)if(!process.env.ONLY||name.includes(process.env.ONLY))await probe(name,o);
// Other owners retain their existing three-quarter and shop headings.
if(!process.env.ONLY)for(const [type,kind,off] of [['vendor_stall','shop',.2],['npc_meadow_mole','dialogue',.6]]){
 const w=await makeWorld({version:1,name:type,parts:[
  part('ground','block',[0,-1,0],[9,1,9]),part('start','start',[0,.06,1.9]),
  part('owner',type,[0,0,0],[1,1,1],{lines:'Good morning!',wander:0,keeper:''})
 ]});
 try{
  const i=stubInput();setInput(w,i);
  const o=w.entities.find(e=>e.id==='owner'),p=w.player,hub=w.ctx._npcHub;
  if(o.isNPC)o.pauseT=80;
  const tick=()=>{w.update(1/60);i.clearEdges()};
  for(let j=0;j<25;j++)tick();
  i.action.pressed=true;tick();
  for(let j=0;j<100;j++)tick();
  const y=Math.atan2(o.pos.x-p.pos.x,o.pos.z-p.pos.z);
  check(hub.panel?.kind===kind&&hub.panel?.owner===o,type+' owner');
  check(!w.camera.rig.readView&&close(delta(w.camera.yaw,y+off),0),type+' heading');
  console.log(type,hub.panel?.kind,'offset',f(delta(w.camera.yaw,y)));
 }finally{w.dispose()}
}
if(fail.length){console.error('fail',fail.length,[...new Set(fail)].join('\n'));process.exitCode=1}
else console.log(baseline?'Baseline recorded':'PASS sign framing');
