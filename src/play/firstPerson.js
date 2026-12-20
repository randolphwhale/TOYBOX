import * as T from 'three';
import {MASK} from '../core/constants.js';
import {HostView} from './hostView.js';
import {bodyPoint,fromBody} from './actorFrame.js';
import {drawString,weaponCharge,cycleGallery} from '../systems/weaponMotion.js';
const y=new T.Vector3(0,1,0),x=new T.Vector3(1,0,0),identity=new T.Quaternion();
const up=p=>p.gravityFrame?.q||identity;
const releaseModel=g=>{
 g?.removeFromParent();
 g?.traverse(m=>{if(m.isMesh&&m.geometry&&!m.geometry.userData?.shared)m.geometry.dispose()});
};
// Match PlayerModel, including live outfit and power-up colours. Never
// reparent the real hand or its equipment and never dispose its materials.
function mitten(m,side=1){
 const hand=new T.Group();
 const palm=new T.Mesh(new T.SphereGeometry(.103,12,9),m.mitten);
 palm.scale.set(1,.94,1.03);
 const thumb=new T.Mesh(new T.SphereGeometry(.048,10,7),m.mitten);
 thumb.position.set(.067*side,.049,-.059);thumb.scale.z=1.36;
 const cuff=hand.userData.cuff=new T.Mesh(new T.CylinderGeometry(.101,.072,.22,10),m.shirt);
 hand.userData.side=side;
 cuff.position.set(-.055*side,-.123,-.083);cuff.rotation.set(.58,0,-side*.36);
 hand.add(palm,thumb,cuff);
 return hand;
}
// A few rigs contain a pair of handles. These are their mirrored grasp
// points in model coordinates (right-hand x is negative in the view).
const pairs={
 realm_twin_daggers:[.13,.055,0],tide_twin_cutlasses:[.14,.06,0],
 tide_twin_poppers:[.128,.15,.071],volt_stun_tonfas:[.18,-.109,-.2],
 frost_ice_picks:[.111,.065,0],frost_ski_poles:[.091,.08,0],
 champ_jump_rope:[.25,.111,0]
};
// Place the palm on an asymmetric tool’s handle before resolving contact.
const grips={
 base_boomerang:[-.152,.024,.178],fern_boomerang:[-.106,.084,-.012],
 home_can:[0,.018,-.082]
};
const twoHanded=new Set(['realm_greatsword','realm_claymore']);
function seatPalm(hand,model){
 // Older models include translated stocks, open rings and curved grips.
 // A bounding box can put the hand in empty space between them. At cache
 // creation only, pull a distant palm just into the nearest solid face.
 // setFromObject has already updated the model in the unposed grip.
 const reach=.052,at=hand.position;
 const t=new T.Triangle(),v=new T.Vector3(),best=new T.Vector3();
 let d2=Infinity;
 model.traverseVisible(m=>{
  const g=m.geometry,p=g?.attributes?.position;
  if(!m.isMesh||!p||d2<=reach*reach)return;
  const ix=g.index,n=ix?ix.count:p.count;
  const point=(out,j)=>out.fromBufferAttribute(p,ix?ix.getX(j):j).applyMatrix4(m.matrixWorld);
  for(let j=0;j+2<n;j+=3){
   point(t.a,j);point(t.b,j+1);point(t.c,j+2);
   t.closestPointToPoint(at,v);
   const dist=v.distanceToSquared(at);
   if(dist<d2){d2=dist;best.copy(v);if(d2<=reach*reach)return}
  }
 });
 if(Number.isFinite(d2)&&d2>reach*reach)at.lerp(best,1-reach/Math.sqrt(d2));
}
function holdItem(grip,model,rec,materials,bounds){
 if(!materials?.mitten||!materials.shirt)return;
 const bow=model.stockDraw,pair=pairs[rec.id],heavy=twoHanded.has(rec.id);
 const hand=mitten(materials,bow?-1:1);
 const wrists=grip.userData.wrists=[hand];
 const upright=bounds.max.y-bounds.min.y>.64;
 const barrel=rec.kind==='ranged'&&!upright&&!bow;
 const lift=barrel||bow?.sling?-.069:Math.max(-.035,Math.min(.065,bounds.min.y+.06));
 if(pair)hand.position.set(-pair[0],pair[1],pair[2]);
 else if(heavy)hand.position.set(-.032,.244,.012);
 else if(grips[rec.id])hand.position.fromArray(grips[rec.id]);
 else hand.position.set(-.027,lift,bow?.sling?.048:barrel?-.031:0);
 seatPalm(hand,model);
 grip.add(hand);
 if(bow){
  // The draw hand follows the moving nock or pebble pocket.
  const draw=grip.userData.draw=mitten(materials);
  wrists.push(draw);
  draw.position.set(.046,-.058,-.032);draw.scale.setScalar(.83);
  bow.load.add(draw);
 }else if(pair||heavy||model.galleryRig&&bounds.max.z>.65){
  const support=grip.userData.support=mitten(materials,-1);
  wrists.push(support);
  if(pair){support.position.fromArray(pair);seatPalm(support,model)}
  else if(heavy)support.position.set(.041,.031,.02);
  else{support.position.set(.041,-.022,.38);support.rotation.z=-.28}
  grip.add(support);
 }
}
export function eye(p){
 const height=p.body?.height||p.height||1.6;
 return Math.max(.08,height*.84);
}
export function sightLine(p,from,dir,fp,across=0,lift=0){
 const ctx=fp.w.ctx;
 bodyPoint(ctx,p,eye(p),from);
 // Spread belongs to the lens. Offsetting world yaw would collapse a
 // whole pellet fan into a single column while aiming up or down.
 dir.set(Math.sin(across)*Math.cos(lift),Math.sin(lift),Math.cos(across)*Math.cos(lift));
 dir.applyAxisAngle(x,fp.pitch).applyAxisAngle(y,fp.yaw);
 fromBody(ctx,p,dir);
}
export class FirstPerson{
 constructor(w){
  this.w=w;this.pitch=.03;this.yaw=0;this.active=false;this.models=new Map();
  // snapBehind updates the follow rig. While first person is active, the
  // eye keeps its own angles and otherwise overwrites that reset next frame.
  const reset=(e)=>{if(this.active&&!e?.keepCamera){this.facePlayer();this.snapLens=true}};
  this.off=['playerTeleported','respawn'].map(name=>w.ctx?.events?.on?.(name,reset));
 }
 facePlayer(){
  this.yaw=this.w.player.yaw;this.pitch=.03;
  const rig=this.w.camera.rig;
  rig.yaw=rig.inputYaw=this.yaw;rig.pitch=this.pitch;
 }
 // For weapons that author their own recoil, ammunition, volley timing or
 // projectile selection. Preserve those behaviours and share the eye ray.
 shot(p,across=0,lift=0){
  if(!this.active||p!==this.w.player||!this.canLook()||this.w.borrow?.host)return null;
  const from=new T.Vector3(),dir=new T.Vector3(),rec=p.loadout?.activeRec;
  const width=(p.loadout?.aiming ? .44 : 1)*(rec?.spreadScale??1);
  sightLine(p,from,dir,this,across*width,lift*width);
  this.shotAt=this.w.ctx.time;
  return {from,dir,owner:p,aimed:true,damageMul:rec?.shotScale??1};
 }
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
 prepare(dt,input){
  const w=this.w,p=w.player,rig=w.camera.rig,c=w.camera.camera,ctx=w.ctx;
  if(!this.canLook()){if(this.active)this.leave();return false}
  if(!this.active){
   this.facePlayer();this.near=c.near;this.oldFov=c.fov;this.active=true;
  }
  const host=w.borrow?.host,subject=host||p,aim=!host&&!!p.loadout?.aiming;
  this.mask(host);
  if(host)w.borrow.ring.visible=false;
  if(!this.sampled)this.readLook(dt,input);
  this.sampled=false;
  const view=ctx.kits.view;
  const fov=view.zone?.fov??view.cfg?.fov??76;
  const zoom=host?1-.48*w.borrow.focus:aim?p.loadout?.activeRec?.zoom||.72:1;
  // snapBehind also briefly installs the follow camera's field of view.
  // Never interpolate a retry or directed arrival from that unrelated lens.
  c.fov=this.snapLens?fov*zoom:T.MathUtils.lerp(c.fov,fov*zoom,1-Math.exp(-dt*16));
  if(this.snapLens){rig.yaw=rig.inputYaw=this.yaw;rig.pitch=this.pitch;this.snapLens=false}
  c.near=.035;c.updateProjectionMatrix();
  c.position.copy(subject.pos).addScaledVector(y.clone().applyQuaternion(up(subject)),eye(subject));
  c.quaternion.copy(up(subject)).multiply(new T.Quaternion().setFromAxisAngle(y,this.yaw+Math.PI)).multiply(new T.Quaternion().setFromAxisAngle(x,-this.pitch));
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
  this.cover=null;
  this.scoped=aim&&rec?.kind==='ranged'&&rec.zoom<=.5;
  const ray=(this.ray||=new T.Vector3()).set(0,0,-1).applyQuaternion(c.quaternion);
  const hit=rec?.buildMesh&&w.ctx.world.raycast(c.position,ray,1.6,undefined,{ignore:p});
  if(hit&&!hit.collider?.flags?.oneWay)this.cover=hit.dist;
  if(this.scoped)return;
  if(!rec?.buildMesh)return;
  if(!this.models.has(rec.id)){
   // Dozens of different stands can occupy a single room. Retain the
   // player's quick swaps without keeping every discarded model alive.
   if(this.models.size>=8){
    const id=this.models.keys().next().value;
    releaseModel(this.models.get(id));this.models.delete(id);
   }
   let model;
   this.models.set(rec.id,null);
   try{model=rec.buildMesh(w.ctx.kit)}catch(err){console.warn('First person model',rec.id,err);return}
   if(!model?.isObject3D)return;
   // Keep the model's own transform and include the fully drawn arrow
   // and elastic in the bounds used for posing and cover.
   const grip=new T.Group();grip.add(model);
   const bounds=new T.Box3().setFromObject(model);
   if(bounds.isEmpty())return;
   holdItem(grip,model,rec,p.model?.M,bounds);
   if(model.galleryRig){
    // Ordinary muzzle particles spawn at the shot origin. In this view
    // that is the eye, so use a small flash on the actual moving barrel.
    const rig=model.galleryRig;
    const flash=grip.userData.flash=new T.Mesh(new T.OctahedronGeometry(.088),w.ctx.kit.glow(rig.flashColor));
    flash.position.set(0,.127,rig.tip+.047);flash.scale.z=1.5;
    grip.add(flash);
   }
   grip.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false;m.frustumCulled=false}});
   bounds.setFromObject(grip);
   if(model.stockDraw){
    drawString(model,1);bounds.union(new T.Box3().setFromObject(grip));drawString(model,0);
   }
   const size=bounds.getSize(new T.Vector3());
   const extent=Math.max(.15,Math.hypot(...['x','y','z'].map(k=>Math.max(Math.abs(bounds.min[k]),Math.abs(bounds.max[k])))));
   const back=Math.max(.001,-bounds.min.z);
   const upright=grip.userData.upright=size.y>.64&&size.y>size.z*1.55;
   grip.userData.scale=rec.kind==='ranged'
    ? Math.min(.54,.73/extent,(upright?(bounds.min.y>-.1?.45:.54):.36)/size.y,.34/size.x,.205/back)
    : Math.min(.48/extent,.43/size.x,.58/size.y,.21/back);
   const probes=grip.userData.coverProbes=[];
   for(const a of [bounds.min.x,bounds.max.x])for(const b of [bounds.min.y,bounds.max.y])for(const d of [bounds.min.z,bounds.max.z])probes.push(new T.Vector3(a,b,d));
   w.ctx.root.add(grip);this.models.set(rec.id,grip);
  }
  const g=this.gun=this.models.get(rec.id);if(!g)return;g.visible=true;
  const reload=rec.reload?Math.sin(Math.PI*Math.min(1,(p.loadout.reloadT||0)/rec.reload)):0;
  const rig=g.children[0].galleryRig;
  const age=rig
   ?(p.loadout.cycled===rec.id?w.ctx.time-p.loadout.cycledAt:99)
   :w.ctx.time-(this.shotAt??-1);
  const kick=Math.max(0,1-age/(rig?.settle??.14))*(rig?.kick??1);
  if(g.userData.flash){
   const flash=g.userData.flash;
   flash.visible=age<.063;
   if(flash.visible){
    const size=.4+.6*(1-age/.063);
    flash.scale.set(size,size,size*1.5);
   }
  }
  const bob=.008*Math.sin(w.ctx.time*11)*Math.min(1,p.vel.length()/5);
  const k=Math.tan(c.fov*Math.PI/360);
  const rotation=this.rotation||=new T.Euler();
  g.scale.setScalar(g.userData.scale*Math.min(1,k/.68));
  if(rec.kind!=='ranged'){
   const l=p.loadout,sw=l.swing||l._itemSwing,block=l.blocking;
   const t=sw?T.MathUtils.clamp(sw.t/Math.max(.05,sw.st.time*sw.k),0,1):0;
   const attack=Math.sin(Math.PI*t),chop=sw?.st.anim==='chop',thrust=sw?.st.anim==='thrust';
   const arc=chop||thrust?0:attack*(sw?.st.anim==='slashL'?-1:1);
   const lift=l._useHold?Math.min(.12,l._useHoldT*.3):l.holding?Math.min(.12,l.holdT*.3):0;
   if(block)g.scale.multiplyScalar(.81);
   g.position.set(k*(block ? .08:.31-.2*arc),k*(-.32+(block ? .17:0)+lift+.1*attack)+bob,thrust?-.46-.26*attack:-.48);
   g.quaternion.setFromEuler(rotation.set((block?0:.38)+(chop?1.12:thrust ? .85:.3)*attack-lift,Math.PI+.17-.36*arc,.22-arc*1.38,'YXZ'));
   if(!sw&&!block)this.clearSight(g,k,true);
  }else{
   const charge=weaponCharge(p,rec),upright=g.userData.upright;
   drawString(g.children[0],charge);
   cycleGallery(g.children[0],p.loadout);
   if(g.userData.draw)g.userData.draw.visible=charge>.01;
   const pump=g.children[0].galleryRig?.pump;
   if(pump&&g.userData.support)g.userData.support.position.z=pump.position.z-.05;
   const tilt=rec.id==='champ_javelin_thrower'?.84:upright?.36:-.11;
   g.position.set((aim?.156:.32)*k,k*(-.29+.044*charge)+bob-.14*reload,-.46+kick*.045+charge*.03);
   g.quaternion.setFromEuler(rotation.set(tilt-kick*.13+.5*reload+charge*.09,Math.PI+(aim?.04:.16),-.46*reload+.09*charge,'YXZ'));
   this.clearSight(g,k,upright||!!g.children[0].stockDraw);
  }
  g.position.applyQuaternion(c.quaternion).add(c.position);
  g.quaternion.premultiply(c.quaternion);
  this.fitCover(g,c,p,this.sleeves(g,c,k));
 }
 sleeves(g,c,k){
  // A fixed length cuff ends in mid-air on long barrels and drawn bows.
  // Span the moving grip to an elbow just outside the lens. Solve in hand
  // coordinates so recoil, string travel and pump movement pull the arm.
  const hands=g.userData.wrists;if(!hands)return 0;
  const v=this.elbow||=new T.Vector3();
  const inv=this.eyeRotation||=new T.Quaternion();
  const local=this.handMatrix||=new T.Matrix4();
  inv.copy(c.quaternion).invert();
  let radius=0;
  for(const hand of hands){
   if(!hand.visible)continue;
   const {cuff,side}=hand.userData;
   hand.updateWorldMatrix(true,false);
   v.setFromMatrixPosition(hand.matrixWorld).sub(c.position).applyQuaternion(inv);
   const reach=Math.max(.24,Math.min(.37,-v.z*.68));
   const edge=v.x/(k*Math.max(.13,-v.z));
   const elbow=side>0?Math.max(.54,Math.min(1.25,edge+.4)):Math.min(.04,edge-.49);
   v.set(k*reach*elbow,-1.41*k*reach,-reach);
   radius=Math.max(radius,v.length()+.105*g.scale.x);
   v.applyQuaternion(c.quaternion).add(c.position).applyMatrix4(local.copy(hand.matrixWorld).invert());
   cuff.position.copy(v).multiplyScalar(.5);
   cuff.scale.y=v.length()/.22;
   cuff.quaternion.setFromUnitVectors(y,v.normalize());
  }
  return radius;
 }
 clearSight(g,k,right){
  // Reserve a small angular gap at the reticle. Tall blades and bows sit
  // to the side, barrels below. Solve in lens coordinates so rolling
  // around a planet, changing FOV or stepping into cover preserves it.
  const v=this.probeDir||=new T.Vector3();
  let dx=0,dy=0;
  for(const local of g.userData.coverProbes){
   v.copy(local).multiply(g.scale).applyQuaternion(g.quaternion).add(g.position);
   dx=Math.max(dx,-v.z*.067*k-v.x);dy=Math.max(dy,v.y-v.z*.067*k);
  }
  if(dx&&dy){
   if(right)g.position.x+=dx;
   else g.position.y-=dy;
  }
 }
 fitCover(g,c,p,armRadius){
  // A post can thread between all eight corner rays. Fit the entire
  // animated model in the free sphere around the eye instead. Moving it
  // closer and shrinking in proportion preserves its size in the lens.
  const dir=this.probeDir||=new T.Vector3();
  let radiusSq=armRadius*armRadius;
  for(const local of g.userData.coverProbes){
   dir.copy(local).multiply(g.scale).applyQuaternion(g.quaternion).add(g.position).sub(c.position);
   radiusSq=Math.max(radiusSq,dir.lengthSq());
  }
  const opts=this.coverOpts||={out:[]};opts.ignore=p;
  const radius=Math.sqrt(radiusSq)*1.05;
  const obstacles=this.w.ctx.world.overlapSphere(c.position,radius+.016,MASK.SOLID,opts);
  let scale=1;
  for(const h of obstacles){
   if(h.flags.oneWay)continue;
   const d=h.sdf(c.position.x,c.position.y,c.position.z);
   scale=Math.min(scale,Math.max(.035,(d-.016)/radius));
  }
  if(scale<1){
   g.position.lerp(c.position,1-scale);
   g.scale.multiplyScalar(scale);
   // Tiny heroes and a wall right against the eye need less front clip.
   const near=Math.max(.004,scale*.098);
   if(near<c.near){c.near=near;c.updateProjectionMatrix()}
  }
 }
 leave(rejoin=true){
  const w=this.w,c=w.camera.camera;
  if(this.active){
   this.active=false;this.scoped=false;this.snapLens=false;
   this.mask(null);
   if(w.borrow?.host)w.borrow.ring.visible=true;
   if(this.gun)this.gun.visible=false;
   if(w.player&&!w.player.hiddenExt)w.player.object3D.visible=true;
   c.near=this.near;c.fov=this.oldFov;c.updateProjectionMatrix();
   // The departing area's aim mode can still be live during disposal.
   // Let the arriving area compose its camera with its own loadout.
   if(rejoin)w.camera.snapBehind?.();
  }
 }
 dispose(){
  for(const off of this.off)if(typeof off==='function')off();
  this.off.length=0;
  this.leave(false);
  for(const g of this.models.values())releaseModel(g);
  this.models.clear();
 }
}
