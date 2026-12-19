// Drive the real world’s water frame, then inspect the shader inputs
// just before drawing. Browser checks cover shader compilation and pixels.
import {V,run,part,tick,round,suite} from './common.mjs';
import {underwaterTint} from '../../../src/water/index.js';
const cases=[];
for(const [axis,phase] of [['z',0],['z',.25],['z',.5],['x',.75],[[1,.4,.15],.16]]){
 const motion={kind:'spin',axis,phase,period:6,channel:'hold'};
 cases.push(['lens '+axis+' '+phase,()=>run([
  part('p','start',[20,6,0]),
  part('lake','water',[5,3,-9],{$motion:motion},[1.8,3,2.6],28)
 ],(w,p,ctx)=>{
  tick(w,4);
  const {scene,camera}=w.deps,e=w.byId.get('lake'),m=e._motionTilt||e.object3D;
  m.updateWorldMatrix(true,false);
  const up=new V(0,1,0).transformDirection(m.matrixWorld);
  const line=new V(.4,1,-.2).applyMatrix4(m.matrixWorld);
  const pass=scene.getObjectByName('underwaterPass'),u=pass.material.uniforms;
  let gap=0,off=0,fade=0;
  for(const d of [.18,0,-.21,-1,.98]){
   camera.position.copy(line).addScaledVector(up,d);
   camera.quaternion.identity();
   ctx.water.frameUpdate(.5);
   pass.onBeforeRender({},scene,camera);
   if(d>.6){if(pass.visible)off++;continue}
   if(!pass.visible)off++;
   if(d<-.6){if(u.uFull.value<.5)off++;continue}
   if(u.uFull.value>.5)off++;
   const observed=u.uCamPos.value.y-u.uSurf.value;
   const axisError=up.clone().transformDirection(u.uCamWorld.value).distanceTo(new V(0,1,0));
   gap=Math.max(gap,Math.abs(observed-d),axisError);
   fade=Math.max(fade,Math.abs(underwaterTint(ctx,camera.position)-Math.min(1,Math.max(0,.5-d/.15))));
  }
  return {gap:round(gap),off,fade:round(fade),ok:gap<1e-5&&!off&&fade<1e-5};
 })]);
}
await suite(cases);
