// Real Input drives the authored Blue Crossing. No position or velocity
// writes. Only gated variants inject a signal during the airborne transfer.
import {engine,makeWorld} from '../lib.mjs';
import {orbitTour} from '../../../src/parts/gravityShowcase.js';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const rounded=x=>+x.toFixed(5);
async function run(variant,hz){
 const level=orbitTour(false);
 const [origin,target,,sling,star]=level.parts;
 origin.props.entered='depart';target.props.entered='arrive';sling.props.output='fired';
 if(variant==='late'){target.props.enable='tow';target.props.priority=1}
 if(variant==='cut')origin.props.enable='home';
 if(variant==='moving'){
  target.props.$motion={kind:'line',mode:'pingpong',pts:[[0,0,0],[0,.5,.6]],period:5,rigid:true};
  target.props.$group=star.props.$group='Floe';
 }
 const w=await makeWorld(level);
 try{
  const p=w.player,signals=[],fields=[];
  for(const id of ['depart','arrive','fired'])w.signals.on(id,on=>{if(on)signals.push([id,rounded(w.ctx.time)])});
  if(variant==='cut')w.signals.set('home',true);
  let lost=0,air=0,landing=0,fired=false,toggled=false,turn=0,cam=0,peak=0,height=0,launch,final;
  let oldField,q,camera,last;
  for(let i=0;i<4*hz;i++){
   if(i===Math.round(hz*.3))w.input.simulateKey('KeyW',true);
   if(fired&&!toggled&&p.pos.z>4&&!p.grounded){
    if(variant==='late'){w.signals.set('tow',true);toggled=true}
    if(variant==='cut'){w.signals.set('home',false);toggled=true}
   }
   w.update(1/hz);
   if(!fired&&signals.some(a=>a[0]==='fired')){
    w.input.simulateKey('KeyW',false);fired=true;
    launch=p.vel.toArray().map(rounded);
   }
   const field=p.gravityFrame?.field?.id;
   if(field!==oldField)fields.push([field,rounded(w.ctx.time)]);
   oldField=field;
   if(!field||p.dead)lost++;
   if(fired&&!p.grounded&&!landing)air++;
   if(air&&p.grounded&&!landing)landing=rounded(w.ctx.time);
   if(landing&&w.ctx.time>=landing+.2)w.input.simulateKey('KeyW',true);
   if(q&&p.gravityFrame)turn=Math.max(turn,q.angleTo(p.gravityFrame.q)*180/Math.PI);
   q=p.gravityFrame?.q;
   if(camera)cam=Math.max(cam,camera.angleTo(w.camera.camera.quaternion)*180/Math.PI);
   camera=w.camera.camera.quaternion.clone();
   if(last)peak=Math.max(peak,last.distanceTo(p.pos));
   last=p.pos.clone();height=Math.max(height,p.pos.y);
   if(w.game.finished)break;
  }
  final=p.pos.toArray().map(rounded);
  const ok=w.game.finished&&fired&&!lost&&air>.25*hz&&landing>0&&oldField===target.id&&fields.length===2&&
    signals.map(e=>e[0]).join(',')==='depart,fired,arrive'&&peak<28/hz&&turn<24*60/hz&&cam<18*60/hz&&
    (variant==='late'||variant==='cut'?toggled:true);
  console.log(JSON.stringify({variant,hz,ok,signals,fields,air,landing,launch,lost,toggled,final,
    goal:w.game.finished,peak:rounded(peak),turn:rounded(turn),camera:rounded(cam),height:rounded(height)}));
  return ok;
 }finally{w.dispose()}
}
const bad=[],log=console.error,errors=[];
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const variant of ['normal','moving','late','cut'])for(const hz of [20,60,120])
  if(!await run(variant,hz))bad.push([variant,hz]);
}finally{console.error=log}
assert.deepEqual(errors,[]);
assert.deepEqual(bad,[]);
