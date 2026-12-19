import * as T from 'three';
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const V=T.Vector3;
// Keep one colour buffer, never two live simulations. The old area's last
// view excludes the traveller, who is rendered once above the dissolve.
export class SlingFlight{
 constructor(app,opts,swap){
  this.app=app;this.swap=swap;this.time=0;
  this.duration=Math.max(.8,Math.min(6,+opts.duration||2.6));
  this.height=Math.max(2,Math.min(60,+opts.height||16));
  this.stage=new T.Scene();
  const sun=new T.DirectionalLight(0xfff0df,2.1);sun.position.set(4,8,5);
  this.stage.add(new T.HemisphereLight(0xfffaff,0xb6d2ff,2),sun);
  this.camera=app.camera.clone();
  this.source=this.view();
 }
 view(){
  const {world,camera}=this.app,p=world.player;
  const up=new V(0,1,0).applyQuaternion(p.gravityFrame?.q||new T.Quaternion());
  return {pos:p.pos.clone(),up,cam:camera.position.clone(),rot:camera.quaternion.clone(),model:p.object3D.quaternion.clone()};
 }
 capture(){
  const r=this.app.renderer,c=r.domElement;
  const still=document.createElement('canvas');
  still.width=c.width;still.height=c.height;
  still.getContext('2d').drawImage(c,0,0);
  const tex=this.tex=new T.CanvasTexture(still);
  tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;
  tex.colorSpace=T.SRGBColorSpace;

  this.overlay=new T.Scene();this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
  this.quad.position.z=-1;this.overlay.add(this.quad);
 }
 finish(){
  this.tex?.dispose();this.quad?.material.dispose();this.quad?.geometry.dispose();
  this.app._sling=null;this.app._travelling=false;
 }
 frame(dt){
  const a=this.app,r=a.renderer;
  if(a.mode!=='play'||!a.world){this.finish();return}
  this.time+=dt;
  const t=Math.min(1,this.time/this.duration);
  const p=a.world.player,m=p.object3D,shadow=p.model.shadow;
  const view=this.dest||this.source,c=this.camera;
  const lift=this.dest?1-smooth((t-.58)/.42):smooth(t/.42);
  const arc=Math.sin(t*Math.PI);
  const eye=view.pos.clone().addScaledVector(view.up,.85);
  const offset=view.cam.clone().sub(eye);
  if(offset.length()<1)offset.set(0,3,-7);
  const anchor=eye.clone().addScaledVector(view.up,this.height*lift);
  c.aspect=a.camera.aspect;c.updateProjectionMatrix();
  c.position.copy(anchor).addScaledVector(offset,1+.35*lift);
  c.up.copy(view.up);c.lookAt(anchor);c.quaternion.slerp(view.rot,1-lift);
  const parent=m.parent,base=m.position.clone(),rot=m.quaternion.clone(),vis=m.visible,sv=shadow?.visible;
  const auto=r.autoClear;
  try{
   if(shadow)shadow.visible=false;
   m.visible=false;
   r.render(a.scene,c);
   if(!this.dest&&t>=.42)this.capture();
   r.autoClear=false;
   if(this.dest&&t<.72){
    this.quad.material.opacity=1-smooth((t-.42)/.3);
    r.render(this.overlay,this.ortho);
   }
   const front=new V(0,0,-1).applyQuaternion(c.quaternion);
   const screenUp=new V(0,1,0).applyQuaternion(c.quaternion);
   m.visible=vis;this.stage.add(m);
   m.position.copy(base).addScaledVector(view.up,this.height*lift);
   const centre=c.position.clone().addScaledVector(front,7.4).addScaledVector(screenUp,-.72+arc*.58);
   m.position.lerp(centre,lift);
   const pose=c.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(new V(0,1,0),Math.PI));
   m.quaternion.copy(view.model).slerp(pose,lift);
   m.rotateZ(Math.PI*2*smooth((t-.22)/.53));
   r.clearDepth();r.render(this.stage,c);
  }finally{
   r.autoClear=auto;parent.add(m);m.position.copy(base);m.quaternion.copy(rot);m.visible=vis;
   if(shadow)shadow.visible=sv;
  }
  if(!this.dest&&this.tex){
   this.swap();if(!a.world){this.finish();return}
   a.world.update(0);a.env.setRoom(a.world.level.ext?.atlas?.rooms?.find(b=>b.id===a.world.level.ext.atlas.current));
   this.dest=this.view();
   for(const e of a.world.gravity?.devices||[])if(e.part?.type==='gravity_sling'&&e.part.props?.target)e.inside=true;
  }
  if(t>=1)this.finish();
 }
}
