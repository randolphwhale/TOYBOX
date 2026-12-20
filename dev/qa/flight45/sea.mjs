// A level-wide sheet has dense rings only around its local centre.
// The camera can be a long way from the buoy but still inside the sea.
import {V,part,run,tick,round,suite} from './common.mjs';
const cases=[];
for(const [yaw,phase] of [[0,0],[90,0],[180,0],[37,.25],[0,.5],[28,.135]]){
 const motion=phase?{$motion:{kind:'spin',phase,axis:'z',period:6,channel:'hold'}}:{};
 const parts=[part('s','start',[0,15,0]),
  part('sea','water_sea',[8,4,-3],{...motion,tideAmp:1.5,tidePeriod:8},[1,1,1],yaw)];
 cases.push(['sea yaw '+yaw+' phase '+phase,()=>run(parts,(w,p,ctx)=>{
  tick(w,5);
  const e=w.byId.get('sea'),s=e.cfg.surfaces[0],m=s.parent,camera=w.deps.camera;
  m.updateWorldMatrix(true,false);
  const up=new V(0,1,0).transformDirection(m.matrixWorld);
  let gap=0,wet=0,dry=0,line=0;
  for(const [x,z] of [[0,0],[1420,-650],[-415.2,1192.5],[2377.4,1907.8]]){
   const site=new V(x,e.level+e.wave,z).applyMatrix4(m.matrixWorld);
   camera.position.copy(site).addScaledVector(up,.25);ctx.water.frameUpdate(.5);
   gap=Math.max(gap,s.getWorldPosition(new V()).distanceTo(site));
   if(ctx.water.sample(site.clone().addScaledVector(up,-.15)))wet++;
   if(!ctx.water.sample(site.clone().addScaledVector(up,.15)))dry++;
   const pass=w.deps.scene.getObjectByName('underwaterPass');
   pass.onBeforeRender({},w.deps.scene,camera);
   const u=pass.material.uniforms;
   if(pass.visible&&u.uFull.value<.5&&Math.abs(u.uCamPos.value.y-u.uSurf.value-.25)<1e-5)line++;
  }
  // With a two-metre snap in the sheet plane, each component can
  // differ by at most one metre, regardless of the observer's height.
  return {gap:round(gap),wet,dry,line,ok:gap<=Math.SQRT2+.0001&&wet===4&&dry===4&&line===4};
 })]);
}
for(const [axis,phase] of [['z',0],['z',.25],['x',.5]]){
 const parts=[part('s','start',[0,15,0]),
  part('sea','water_sea',[8,4,-3],{tideAmp:1.5,tidePeriod:8,marks:'raised=0.7',
   $motion:{kind:'spin',phase,axis,period:6,channel:'hold'}})];
 cases.push(['crest '+axis+' '+phase,()=>run(parts,(w,p,ctx)=>{
  const sea=w.byId.get('sea'),s=sea.cfg.surfaces[0];
  let bad=0,gap=0,changes=0,signals=0;
  sea.onLevel=value=>{signals++;if(value!==sea.level)bad++};
  for(let frame=1;frame<=270;frame++){
   const prior=sea.level;
   if(frame===239&&!sea.setLevelMark('raised',0))throw Error('Missing level mark');
   if(frame===240)sea.fill(.15);
   tick(w);
   if(prior!==sea.level)changes++;
   if(frame<220)continue;
   s.parent.updateWorldMatrix(true,false);
   const plane=s.parent.matrixWorld;
   const up=new V(0,1,0).transformDirection(plane);
   const expected=frame<239?0:Math.max(0,.7*(1-(frame-239)/18));
   const y=expected+1.5*Math.sin(frame*Math.PI/(120*4));
   gap=Math.max(gap,Math.abs(sea.level-expected));
   const pt=new V(0,y,0).applyMatrix4(plane);
   gap=Math.max(gap,Math.abs(s.position.y-y));
   if(!ctx.water.sample(pt.clone().addScaledVector(up,-.02))||
       ctx.water.sample(pt.clone().addScaledVector(up,.02)))bad++;
  }
  return {gap:round(gap),bad,changes,signals,ok:gap<=.00011&&!bad&&changes>=19&&signals===changes};
 })]);
}
await suite(cases);
