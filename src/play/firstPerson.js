import * as T from 'three';
import {HostView} from './hostView.js';
import {BodyTurn,turnOf} from './gravityView.js';
const y=new T.Vector3(0,1,0),x=new T.Vector3(1,0,0),identity=new T.Quaternion();
const up=p=>p.gravityFrame?.q||identity;
export function eye(p){
 const height=p.body?.height||p.height||1.6;
 return Math.max(.08,height*.84);
}
export function sightLine(p,from,dir,fp){
 from.copy(p.pos);from.y+=eye(p);
 dir.set(Math.sin(fp.yaw)*Math.cos(fp.pitch),-Math.sin(fp.pitch),Math.cos(fp.yaw)*Math.cos(fp.pitch));
}
export class FirstPerson{
 constructor(w){this.w=w;this.pitch=.03;this.yaw=0;this.active=false;this.models=new Map();this.turn=new BodyTurn();this.was=null}
 canLook(){
  const {player:p,ctx,borrow,pipes,camera}=this.w;
  if(!p||p.dead||p.mounted||!camera.camera||!camera.rig||pipes?.ride||ctx.cutscene||ctx.battle?.active||ctx.kits?.view?.key!=='first')return false;
  return borrow?.host?p.isHeldBy('borrow')&&p._holds.size===1:!p.held&&!p._holds?.size;
 }
 sample(dt,input){
  this.sampled=false;
  if(!this.active||!this.canLook())return;
  this.readLook(dt,input);
  this.sampled=true;
 }
 readLook(dt,input){
  const {camera:{rig},player:p,borrow}=this.w;
  const aim=borrow?.host?borrow.focus>0:!!p.loadout?.aiming;
  const look=rig._readLook(input,dt);
  this.yaw+=look.dyaw*(aim ? .52 : 1);
  this.pitch=T.MathUtils.clamp(this.pitch+look.dpitch*(aim ? .52 : 1),-1.46,1.46);
  if(input.recentre?.pressed){this.pitch=0;this.yaw=p.yaw}
  rig.yaw=rig.inputYaw=this.yaw;rig.pitch=this.pitch;
 }
 mask(host){
  if(host===this.host)return;
  this.hands?.dispose();this.hands=null;
  if(this.masked)for(const [layers,mask] of this.masked)layers.mask=mask;
  this.host=host;this.masked=null;
  if(!host)return;
  // Hide the borrowed model from its own eye without overriding a rule,
  // an AI's phase visibility, or the active flag used by capture queries.
  const saved=this.masked=[];
  host.object3D.traverse(o=>{
   if(o.layers){saved.push([o.layers,o.layers.mask]);o.layers.mask=0}
  });
 }
 // Which way is up for the eye. Walking round a planet is followed exactly, so the crosshair stays true. A sudden change of
 // gravity eases in at the player's own Gravity turns speed. A respawn, a teleport or another body starts level.
 upright(subject,dt){
  const now=up(subject),was=this.was,turn=turnOf(this.w.camera.rig.settings?.gravityTurn);
  if(!turn||!was||was.subject!==subject||was.pos.distanceToSquared(subject.pos)>36)this.turn.clear();
  else{
   const jump=was.q.angleTo(now);
   if(jump>.2){this.turn.flip(was.q,now);this.turn.time=turn.blend*(.35+.65*Math.min(1,this.turn.from.angleTo(identity)/Math.PI))}
   this.turn.step(dt);
  }
  this.was={subject,pos:subject.pos.clone(),q:now.clone()};
  return this.turn.off.clone().multiply(now);
 }
 get level(){return this.was?this.turn.off.clone().multiply(this.was.q):identity}
 // gravity.js turned the ground's own directions under him: what the eye sees stays as it was
 turnFrame(by,back){this.yaw+=by;this.was?.q.multiply(back)}
 prepare(dt,input){
  const w=this.w,p=w.player,rig=w.camera.rig,c=w.camera.camera,ctx=w.ctx;
  if(!this.canLook()){if(this.active)this.leave();return false}
  if(!this.active){
   this.yaw=p.yaw;this.pitch=.03;this.near=c.near;this.oldFov=c.fov;this.active=true;this.was=null;
  }
  const host=w.borrow?.host,subject=host||p,aim=!host&&!!p.loadout?.aiming;
  this.mask(host);
  if(host)w.borrow.ring.visible=false;
  if(!this.sampled)this.readLook(dt,input);
  this.sampled=false;
  const fov=ctx.level.ext?.view?.fov||76;
  const zoom=host?1-.48*w.borrow.focus:aim?p.loadout?.activeRec?.zoom||.72:1;
  c.fov=T.MathUtils.lerp(c.fov,fov*zoom,1-Math.exp(-dt*16));
  c.near=.035;c.updateProjectionMatrix();
  c.position.copy(subject.pos).addScaledVector(y.clone().applyQuaternion(up(subject)),eye(subject));
  c.quaternion.copy(this.upright(subject,dt)).multiply(new T.Quaternion().setFromAxisAngle(y,this.yaw+Math.PI)).multiply(new T.Quaternion().setFromAxisAngle(x,-this.pitch));
  c.updateMatrixWorld();
  p.object3D.visible=false;
  if(host){
   if(this.gun)this.gun.visible=false;
   this.scoped=w.borrow.focus>=.62;
   this.hands??=new HostView(w.borrow);
   this.hands.draw(w.borrow,this,c);
  }else this.draw(c,p,aim);
  return true;
 }
 draw(c,p,aim){
  const w=this.w,rec=p.loadout?.activeRec;
  if(this.gun)this.gun.visible=false;
  this.scoped=aim&&rec?.kind==='ranged'&&rec.zoom<=.5;
  if(this.scoped)return;
  if(!rec?.buildMesh)return;
  const look=p.loadout.eq?.looks?.get(rec.id);
  if(this.models.get(rec.id)&&this.models.get(rec.id).look!==look){this.models.get(rec.id).removeFromParent();this.models.delete(rec.id)} // the same weapon in other colours
  if(!this.models.has(rec.id)){
   let model;
   this.models.set(rec.id,null);
   try{model=rec.buildMesh(w.ctx.kit,look?{props:{$look:look}}:undefined)}catch(err){console.warn('First person model',rec.id,err);return}
   if(!model?.isObject3D)return;
   model.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false;m.frustumCulled=false}});
   const bounds=new T.Box3().setFromObject(model);
   model.userData.gripExtent=Math.max(.15,Math.hypot(...['x','y','z'].map(k=>Math.max(Math.abs(bounds.min[k]),Math.abs(bounds.max[k])))));
   const probes=model.userData.coverProbes=[];
   for(const a of [bounds.min.x,bounds.max.x])for(const b of [bounds.min.y,bounds.max.y])for(const d of [bounds.min.z,bounds.max.z])probes.push(new T.Vector3(a,b,d));
   w.ctx.root.add(model);this.models.set(rec.id,model);model.look=look;
  }
  const g=this.gun=this.models.get(rec.id);if(!g)return;g.visible=true;
  const reload=Math.sin(Math.PI*Math.min(1,(p.loadout.reloadT||0)/Math.max(.1,rec.reload)));
  const kick=Math.max(0,1-((w.ctx.heroTime??w.ctx.time)-(this.shotAt??-1))/.14);
  const bob=.008*Math.sin((w.ctx.heroTime??w.ctx.time)*11)*Math.min(1,p.vel.length()/5);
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
   this.fitCover(g,c,p);p.loadout.liveOn(g);return;
  }
  g.scale.setScalar(factor*Math.min(.52,.97/g.userData.gripExtent)*Math.min(1,k/.68));
  g.position.set((aim ? .115 : .32)*k,-.29*k+bob-.14*reload,-.46+kick*.045).multiplyScalar(factor).applyQuaternion(c.quaternion).add(c.position);
  g.quaternion.copy(c.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.11-kick*.13+.5*reload,Math.PI+(aim ? .04 : .16),-.46*reload,'YXZ')));
  this.fitCover(g,c,p);p.loadout.liveOn(g);
 }
 fitCover(g,c,p){
  // A centred ray misses door jambs, sloping cover and the leading edge
  // of a swung blade. Probe the transformed grip bounds as well. Scaling
  // and translating toward the eye together preserves retinal size.
  const dir=this.probeDir||=new T.Vector3();
  let scale=1;
  for(const local of g.userData.coverProbes){
   dir.copy(local).multiply(g.scale).applyQuaternion(g.quaternion).add(g.position).sub(c.position);
   const d=dir.length();
   if(d<.04)continue;
   const hit=this.w.ctx.world.raycast(c.position,dir.multiplyScalar(1/d),d+.03,undefined,{ignore:p});
   if(hit)scale=Math.min(scale,Math.max(.12,(hit.dist-.025)/d));
  }
  if(scale<1){
   g.position.lerp(c.position,1-scale);
   g.scale.multiplyScalar(scale);
  }
 }
 leave(){
  const w=this.w,c=w.camera.camera;
  if(this.active){
   this.active=false;this.scoped=false;
   this.mask(null);
   if(w.borrow?.host)w.borrow.ring.visible=true;
   if(this.gun)this.gun.visible=false;
   if(w.player&&!w.player.hiddenExt)w.player.object3D.visible=true;
   c.near=this.near;c.fov=this.oldFov;c.updateProjectionMatrix();w.camera.snapBehind?.();
  }
 }
 dispose(){this.leave();for(const g of this.models.values())g?.removeFromParent();this.models.clear()}
}
