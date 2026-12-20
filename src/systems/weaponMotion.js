import * as THREE from 'three';
const UP=new THREE.Vector3(0,1,0);
const axis=new THREE.Vector3();
// Champion archery and javelin have their own timed release entity.
// Their grip and meter should show the same amount of available power.
export function weaponCharge(player,rec){
  const ticker=player?._champTicker;
  if(rec&&ticker?.alive&&!ticker._ended&&ticker.weapon===rec.id)return Math.min(1,ticker.t);
  return player?.loadout?.charge||0;
}
// The mechanism follows simulation time and actual remaining rounds.
// A paused game, a quick swap or a denied shot must not play a phantom cycle.
export function cycleGallery(group,lo){
 const r=group.galleryRig,rec=lo.activeRec;
 if(!r||!rec)return;
 const now=lo.ctx.time,age=lo.cycled===rec.id?now-lo.cycledAt:99;
 const recoil=Math.max(0,1-age/.12),ready=Math.max(0,Math.min(1,lo.reloadT/rec.reload));
 const load=Math.sin(ready*Math.PI);
 if(r.cock)r.cock.rotation.x=-.23+.98*recoil-.44*load;
 if(r.drum){
  r.drum.rotation.y=(lo.eq.clip(rec.id)+recoil)*Math.PI/3;
  r.drum.position.x=-.168*load;
 }
 if(r.slide)r.slide.position.z=.13-.09*recoil;
 if(r.mag)r.mag.position.y=-.065-.16*load;
 if(r.pump)r.pump.position.z=.45-.16*Math.sin(Math.PI*Math.min(1,age/.4));
 if(r.rings)for(let j=0;j<r.rings.length;j++){
  const v=r.rings[j],q=.92+.08*Math.sin(now*5-j*.75)+.18*recoil;
  v.scale.set(q,1,q);v.position.z=.32+.063*j+load*(j-1)*.018;
 }
 if(r.fins)for(const [k,fin] of r.fins.entries())fin.rotation.z=(k?1:-1)*(.19+.08*Math.sin(now*4)+.48*recoil);
 if(r.core)r.core.scale.setScalar(.94+.06*Math.cos(now*4)-.74*load);
 if(r.prism)r.prism.rotation.y=now*2.8+recoil;
}
export function stretchBand(mesh,x,y,z,x1,y1,z1){
  axis.set(x1-x,y1-y,z1-z);
  mesh.position.set((x+x1)*.5,(y+y1)*.5,(z+z1)*.5);
  mesh.scale.y=axis.length();
  mesh.quaternion.setFromUnitVectors(UP,axis.normalize());
}
export function drawString(group,q){
  const rig=group.stockDraw;
  if(!rig)return;
  const z=rig.sling?-.035-q*.31:rig.rest-q*rig.pull;
  rig.load.position.z=z;
  rig.load.visible=rig.sling||q>.01;
  for(let i=0;i<2;i++){
    const d=i?1:-1;
    if(rig.sling)stretchBand(rig.lines[i],d*.132,.177,.1,0,.17,z);
    else stretchBand(rig.lines[i],0,d*rig.half,rig.rest,0,rig.load.position.y,z);
  }
}
// A single reusable physical timing cue per player, anchored to the moving
// weapon tip or casting glove. The shrinking outer hoop meets the spark on cue.
export class WeaponMotion {
  constructor(root){
    const g=this.group=new THREE.Group();g.name='Charge and timing';
    const mat=this.mat=new THREE.MeshBasicMaterial({color:0xffda76,transparent:true,opacity:.9,depthWrite:false});
    this.hoop=new THREE.Mesh(new THREE.TorusGeometry(.158,.014,6,24),mat);
    this.star=new THREE.Mesh(new THREE.OctahedronGeometry(.09),mat);
    g.add(this.star,this.hoop);root.add(g);
  }
  update(ctx,tip,k,color,ready){
    const g=this.group;g.visible=true;
    tip.getWorldPosition(g.position);
    // The glove is still in controller coordinates until drawPlayer
    // finishes posing the model. The timing cue is a separate scene node.
    const frame=ctx.worldRef?.gravity?.inFrame;
    if(frame)g.position.applyQuaternion(frame.q);
    if(ctx.player?._laneOffset)g.position.add(ctx.player._laneOffset);
    if(ctx.camera?.isCamera)g.quaternion.copy(ctx.camera.quaternion);
    const t=ctx.time||0;
    this.star.rotation.set(t*3,t*8,0);
    this.hoop.rotation.y=ready?Math.cos(t*25)*.6:Math.cos(t*7)*.23;
    this.hoop.scale.setScalar(1.5-k*.85);
    this.star.scale.setScalar(ready?1.25:.36+k*.62);
    this.mat.color.setHex(color??0xffcf44);
    this.mat.opacity=ready?.98:.42+.45*k;
  }
  dispose(){
    this.group.parent?.remove(this.group);
    this.hoop.geometry.dispose();this.star.geometry.dispose();this.mat.dispose();
  }
}
