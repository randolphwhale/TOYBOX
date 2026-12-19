import * as T from 'three';
const y=new T.Vector3(0,1,0),x=new T.Vector3(1,0,0),identity=new T.Quaternion();
const up=p=>p.gravityFrame?.q||identity;
const eye=p=>Math.max(.32,(p.height||1.6)*.84);
export function sightLine(p,from,dir,fp){
 from.copy(p.pos);from.y+=eye(p);
 dir.set(Math.sin(fp.yaw)*Math.cos(fp.pitch),-Math.sin(fp.pitch),Math.cos(fp.yaw)*Math.cos(fp.pitch));
}
export class FirstPerson{
 constructor(w){this.w=w;this.pitch=.03;this.yaw=0;this.active=false;this.models=new Map()}
 prepare(dt,input){
  const w=this.w,p=w.player,rig=w.camera.rig,c=w.camera.camera,ctx=w.ctx;
  const on=!!(p&&c&&rig&&!p.dead&&!p.held&&!p.mounted&&!w.pipes?.ride&&!ctx.cutscene&&!ctx.battle?.active&&ctx.kits?.view?.key==='first');
  if(!on){if(this.active)this.leave();return false}
  if(!this.active){
   this.yaw=p.yaw;this.pitch=.03;this.near=c.near;this.oldFov=c.fov;this.active=true;
  }
  const look=rig._readLook(input,dt),aim=!!p.loadout?.aiming;
  this.yaw+=look.dyaw*(aim ? .52 : 1);
  this.pitch=T.MathUtils.clamp(this.pitch+look.dpitch*(aim ? .52 : 1),-1.46,1.46);
  if(input.recentre?.pressed){this.pitch=0;this.yaw=p.yaw}
  rig.yaw=rig.inputYaw=this.yaw;rig.pitch=this.pitch;
  const fov=ctx.level.ext?.view?.fov||76;
  c.fov=T.MathUtils.lerp(c.fov,aim?fov*(p.loadout?.activeRec?.zoom||.72):fov,1-Math.exp(-dt*16));
  c.near=.035;c.updateProjectionMatrix();
  c.position.copy(p.pos).addScaledVector(y.clone().applyQuaternion(up(p)),eye(p));
  c.quaternion.copy(up(p)).multiply(new T.Quaternion().setFromAxisAngle(y,this.yaw+Math.PI)).multiply(new T.Quaternion().setFromAxisAngle(x,-this.pitch));
  c.updateMatrixWorld();
  p.object3D.visible=false;
  this.draw(c,p,aim);
  return true;
 }
 draw(c,p,aim){
  const w=this.w,rec=p.loadout?.activeRec;
  if(this.gun)this.gun.visible=false;
  this.scoped=aim&&rec?.kind==='ranged'&&rec.zoom<=.5;
  if(this.scoped)return;
  if(!rec?.buildMesh)return;
  if(!this.models.has(rec.id)){
   let model;
   this.models.set(rec.id,null);
   try{model=rec.buildMesh(w.ctx.kit)}catch(err){console.warn('First person model',rec.id,err);return}
   if(!model?.isObject3D)return;
   model.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false;m.frustumCulled=false}});
   const bounds=new T.Box3().setFromObject(model);
   model.userData.gripExtent=Math.max(.15,bounds.min.length(),bounds.max.length());
   w.ctx.root.add(model);this.models.set(rec.id,model);
  }
  const g=this.gun=this.models.get(rec.id);if(!g)return;g.visible=true;
  const reload=Math.sin(Math.PI*Math.min(1,(p.loadout.reloadT||0)/Math.max(.1,rec.reload)));
  const kick=Math.max(0,1-(w.ctx.time-(this.shotAt??-1))/.14);
  const bob=.008*Math.sin(w.ctx.time*11)*Math.min(1,p.vel.length()/5);
  const k=Math.tan(c.fov*Math.PI/360);
  // Shrink the entire camera-relative pose against cover. Scaling position
  // and model together preserves their apparent size through the lens.
  const ray=new T.Vector3(0,0,-1).applyQuaternion(c.quaternion);
  const hit=w.ctx.world.raycast(c.position,ray,1.6,undefined,{ignore:p});
  const factor=hit?T.MathUtils.clamp(hit.dist/1.55,.26,1):1;
  if(rec.kind!=='ranged'){
   const l=p.loadout,sw=l.swing,block=l.blocking;
   const t=sw?T.MathUtils.clamp(sw.t/Math.max(.05,sw.st.time*sw.k),0,1):0;
   const attack=Math.sin(Math.PI*t),chop=sw?.st.anim==='chop',thrust=sw?.st.anim==='thrust';
   const arc=chop||thrust?0:attack*(sw?.st.anim==='slashL'?-1:1);
   const lift=l.holding?Math.min(.12,l.holdT*.3):0;
   const draw=Math.min(1,k/.68);
   g.scale.setScalar(factor*draw*(block ? .39:.48)/g.userData.gripExtent);
   g.position.set(k*(block ? .08:.31-.2*arc),k*(-.32+(block ? .17:0)+lift+.1*attack)+bob,thrust?-.46-.26*attack:-.48)
    .multiplyScalar(factor).applyQuaternion(c.quaternion).add(c.position);
   g.quaternion.copy(c.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(
    (block?0:.38)+(chop?1.12:thrust ? .85:.3)*attack-lift,Math.PI+.17-.36*arc,.22-arc*1.38,'YXZ')));
   return;
  }
  g.scale.setScalar(factor*Math.min(.52,.97/g.userData.gripExtent)*Math.min(1,k/.68));
  g.position.set((aim ? .115 : .32)*k,-.29*k+bob-.14*reload,-.46+kick*.045).multiplyScalar(factor).applyQuaternion(c.quaternion).add(c.position);
  g.quaternion.copy(c.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.11-kick*.13+.5*reload,Math.PI+(aim ? .04 : .16),-.46*reload,'YXZ')));
 }
 leave(){
  const w=this.w,c=w.camera.camera;
  if(this.active){
   this.active=false;this.scoped=false;
   if(this.gun)this.gun.visible=false;
   if(w.player&&!w.player.hiddenExt)w.player.object3D.visible=true;
   c.near=this.near;c.fov=this.oldFov;c.updateProjectionMatrix();w.camera.snapBehind?.();
  }
 }
 dispose(){this.leave();for(const g of this.models.values())g?.removeFromParent();this.models.clear()}
}
