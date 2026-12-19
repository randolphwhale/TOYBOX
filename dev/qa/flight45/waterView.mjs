// World.update must make the underwater decision with the same camera
// eventually drawn. Translate the course away from the gravity origin so
// a local / world mix-up cannot still land the lens in the same pool.
import {V,part,ups,tick,run,round,suite} from './common.mjs';
const cases=[],directions=['down','right','up','left'];
function pool(direction,h){
 const up=new V(...ups[direction]),center=new V(40,-15,0);
 const at=n=>center.clone().addScaledVector(up,n).toArray();
 const phase=directions.indexOf(direction)*.25;
 return [
  part('start','start',at(-.8)),part('field','gravity_field',[40,-23,0],{direction},[3,1.6,3]),
  part('lake','water',at(-5),{surface:'calm',$motion:{kind:'spin',axis:'z',phase,period:6,channel:'hold'}},[2.5,h,6])
 ];
}
for(const direction of directions){
 for(const [mode,h] of [['deep',10],['line',8.8],['dry',7]])cases.push([direction+' '+mode,()=>run(pool(direction,h),(w,p,ctx)=>{
  const start=p.pos.clone();
  tick(w);
  const speed=p._wq?.vel?.length()??99,jump=p.pos.distanceTo(start);
  // A ceiling roll can pass through the water during startup. Allow the
  // deliberate fog fade to end before checking a dry settled camera.
  tick(w,mode==='dry'?239:179);
  const {scene,camera}=w.deps,e=w.byId.get('lake'),m=e._motionTilt||e.object3D;
  m.updateWorldMatrix(true,false);
  const loc=m.worldToLocal(camera.position.clone()),depth=(1-loc.y)*h;
  const pass=scene.getObjectByName('underwaterPass'),u=pass.material.uniforms;
  pass.onBeforeRender({},scene,camera);
  const shown=pass.visible,full=u.uFull.value,tint=ctx.water.tint;
  const offset=mode==='line'?Math.abs(depth+u.uCamPos.value.y-u.uSurf.value):0;
  const wet=shown&&tint>.99;
  const visible=mode==='line'?wet&&Math.abs(depth)<.6&&!full&&offset<1e-5:
   mode==='deep'?wet&&depth>.6&&full:!shown&&depth<-.6;
  const sub=p.swimSub;
  return {jump:round(jump),speed:round(speed),depth:round(depth),offset:round(offset),shown,full,tint:round(tint),sub,
   ok:!!visible&&speed<.001&&jump<.001&&p.state==='swim'&&sub===(mode==='dry'?'surface':'under')};
 })]);
 for(const [mode,h] of [['surface',5.8],['under',10]])cases.push([direction+' '+mode+' controls',()=>run(pool(direction,h),(w,p)=>{
  tick(w,48,60);
  const rig=w.camera.rig,start=rig.yaw;
  w.input.simulateKey('ArrowLeft',true);tick(w,22,60);w.input.simulateKey('ArrowLeft',false);
  const turned=Math.abs(rig.yaw-start),input=Math.abs(rig.inputYaw-rig.yaw);
  w.input.simulateKey('KeyC',true);tick(w,2,60);w.input.simulateKey('KeyC',false);
  const moving=!!rig.recentreTw;
  tick(w,22,60);
  const error=Math.abs(rig.yaw-p.yaw),sub=p.swimSub;
  return {turned:round(turned),input:round(input),moving,error:round(error),sub,
   ok:turned>.3&&input<.001&&moving&&error<.01&&sub===mode};
 })]);
}
for(const direction of ['down','right'])for(const delay of [2,22])cases.push([direction+' override '+delay,()=>run(pool(direction,10),(w,p)=>{
 tick(w,24,60);
 const rig=w.camera.rig;
 w.input.simulateKey('ArrowLeft',true);tick(w,delay,60);w.input.simulateKey('ArrowLeft',false);
 w.input.simulateKey('KeyC',true);tick(w,2,60);w.input.simulateKey('KeyC',false);
 const active=!!rig.recentreTw,old=rig.yaw;
 w.input.simulateKey('ArrowRight',true);tick(w,10,60);w.input.simulateKey('ArrowRight',false);
 const shift=old-rig.yaw;
 return {active,shift:round(shift),ok:active&&!rig.recentreTw&&shift>.08};
})]);
await suite(cases);
