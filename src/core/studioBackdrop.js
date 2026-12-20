// The editor keeps simulating behind a blocking workshop. Reuse the
// presented view until its contents change. A fixed timeout can keep a
// software renderer permanently busy, starving the separate preview canvas.
export function watchStudio(editor,element){
  const view={
    version:0,
    get open(){return !element.hidden&&element.open!==false},
    get isConnected(){return element.isConnected}
  };
  editor.studioBackdrop=view;
  const refresh=()=>{view.version++};
  const canvas=editor.canvas,doc=canvas?.ownerDocument;
  const release=['added','removed','changed','reset','settings','ext']
    .map(event=>editor.store?.on?.(event,refresh));
  canvas?.addEventListener?.('webglcontextrestored',refresh);
  doc?.addEventListener?.('visibilitychange',refresh);
  return ()=>{
    if(editor.studioBackdrop===view)editor.studioBackdrop=null;
    for(const off of release)if(typeof off==='function')off();
    canvas?.removeEventListener?.('webglcontextrestored',refresh);
    doc?.removeEventListener?.('visibilitychange',refresh);
  };
}

function liveParticles(pools){
  for(const key in pools)if(pools[key].list?.length)return true;
  return false;
}

// Called after the normal editor, effects and environment updates. Camera
// motion, previews, scene animations and play use their normal frame rate.
// Decorative idle effects (e.g. the selected outline's pulse) only need to
// reappear at their current phase on the first frame after the panel closes.
export function holdStudioBackdrop(app){
  const ed=app.editor,studio=app.mode==='edit'&&ed?.active&&ed.studioBackdrop;
  const {camera,renderer,env}=app;
  if(!studio?.open||!studio.isConnected||app._sling||ed.preview?.playing||ed._scrubbing||
    ed.scene3d.anims?.length||ed.scene3d.flashes?.length||ed.scene3d.spawnMarker?.visible||
    ed.cam.dragging||ed.tc?.dragging||ed.ptr||ed.cam.flyT>0||liveParticles(app.particles.pools)||
    renderer.getContext().isContextLost()){
    app._studioFrame=null;return false;
  }
  const last=app._studioFrame,canvas=renderer.domElement;
  camera.updateMatrixWorld();
  if(last?.studio===studio&&last.version===studio.version&&last.info===renderer.info&&
    last.width===canvas.width&&last.height===canvas.height&&last.view.equals(camera.matrixWorld)&&
    last.projection.equals(camera.projectionMatrix)&&last.scene===ed.scene3d&&
    last.models===ed.scene3d.pickGen&&last.depth===ed.scene3d._depthAt&&
    last.pose===ed.preview?.t&&last.preview===ed.preview?.on&&
    last.sun===env.sun?.intensity&&last.hemi===env.hemi?.intensity&&
    last.sky===env.sky&&last.interior===env.interior){
    last.held++;return true;
  }
  app._studioFrame={studio,version:studio.version,info:renderer.info,held:0,
    width:canvas.width,height:canvas.height,view:camera.matrixWorld.clone(),
    projection:camera.projectionMatrix.clone(),scene:ed.scene3d,
    models:ed.scene3d.pickGen,depth:ed.scene3d._depthAt,
    pose:ed.preview?.t,preview:ed.preview?.on,sun:env.sun?.intensity,hemi:env.hemi?.intensity,
    sky:env.sky,interior:env.interior};
  return false;
}
