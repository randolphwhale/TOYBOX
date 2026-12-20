import {prepareMove,resetMove,poseBorrowed} from './borrowMoves.js';
import {forms,roster} from './borrowForms.js';
import {available as live,releasePoint,startReturn,dismountVelocity} from './borrowRecovery.js';
import {Vector3 as V,Mesh,MeshBasicMaterial,TorusGeometry} from 'three';
import {prepareControl,restoreControl,stepControl,primaryName} from './borrowControl.js';
import {encounterForm,beginEncounterTurn,endEncounterTurn} from './borrowEncounter.js';

export {forms} from './borrowForms.js';
export const lookoutAbilities={watch_nest:'Hold to sight • Release to pierce',watch_rack:'Fan barrage',watch_beacon:'Alarm pulse'};
const exitActions=['attack','aim','cast','swap','drop','jump','crouch','whistle','action','reload'];

// These pieces are spawned as actors for contacts. They do not own a turn:
// a parent controls the whole attack, supports a rider, or owns the boss HP.
export const protectedParts=new Map();
for(const [reason,ids] of [
 ['Ammunition','cw_spit_seed champ_serve_ball champ_rally_shuttle carni_cw_pin fern_cw_dung_ball'],
 ['Linked support','star_comet_chunk star_comet_head fern_cw_grazer_calf stomp_convoy_vehicle stomp_liftbot_cradle carni_cw_charger'],
 ['Boss component','crumb_chef_mitt carni_cavalry_horse cloud_anvil_engine cloud_petrel_envelope']
])for(const id of ids.split(' '))protectedParts.set(id,reason);

export function formFor(e){
 if(!e?.isEnemy||!e.body?.vel||e.isPal||e.isProjectile||e.mountable||e.friendly||e._deckFrame||e.isProp)return;
 const t=e.part?.type||'',o=e.part?.props?.$form;
 if(e.isBoss&&!encounterForm(t))return;
 if(o==='off'||protectedParts.has(t)||/boss|giant_core|_miniboss/.test(t))return;
 if(Object.hasOwn(forms,o))return o;
 return roster.get(t)||(e.flying?'flit':'walker');
}

function nearest(w,p){
 const from=p.pos.clone(),eye=new V(0,p.height*.55,0);
 if(p.gravityFrame)eye.applyQuaternion(p.gravityFrame.q);
 from.add(eye);
 let best=Infinity,target;
 for(const e of w._combatCandidates){
  if(!live(e)||!formFor(e)||e._act===2||e.carriedBy||e.carriedByFist||e._static||e._borrowReturn||e.object3D?.visible===false)continue;
  if(e.part.type==='gloom_countess_vesper'&&e.alpha<.25)continue;
  const up=new V(0,1,0);
  if(e.gravityFrame)up.applyQuaternion(e.gravityFrame.q);
  const height=e.body.height||1;
  const delta=from.clone().sub(e.pos);
  const d=delta.addScaledVector(up,-Math.max(0,Math.min(height,delta.dot(up)))).length()-(e.body.radius||.4);
  if(d>5||d>=best)continue;
  // A burrowing actor may expose only its face. Check for a clear line
  // to the centre or head, with the height along that actor's own up.
  const visible=portion=>{
   const dir=e.pos.clone().addScaledVector(up,height*portion).sub(from),len=dir.length();
   const hit=len>.05&&w.col.raycast(from,dir.normalize(),len,undefined,{ignore:e});
   return !hit||hit.dist>=len-.025;
  };
  if(!visible(.5)&&!visible(.88))continue;
  best=d;target=e;
 }
 return target;
}

export class Possession{
 constructor(w){
  this.w=w;this.lock=0;
  this.remove=['respawn','playerDied','playerTeleported'].map(name=>w.events.on(name,()=>this.leave(false,name)));
  // The turn-based arena saves the overworld pose as it opens. Restore
  // the hero before that happens, including on rule-started battles.
  this.remove.push(w.events.on('battleStart',()=>this.interrupt()));
 }
 dispose(){
  for(const off of this.remove)off();
  this.leave(false,'dispose');
 }
 handingOff(){
  const w=this.w,p=w.player;
  return p.dead||!p.isHeldBy('borrow')||p._holds.size>1||p.mounted||w.pipes?.ride;
 }
 interrupt(){
  if(!this.host)return;
  const handoff=this.handingOff();
  this.leave(!handoff,handoff?'handoff':'interrupted');
 }
 step(dt,stopped=false){
  const w=this.w,p=w.player,i=w.input,c=w.ctx;
  if(!p)return;
  this.lock=Math.max(0,this.lock-dt);
  this.candidate=null;
  if(this.host){
   if(stopped){
    if(i.attack?.pressed)this.tap=.12;
    if(i.aim?.pressed)this.buffer=.14;
    if(i.jump?.pressed)this.queuedJump=true;
   }
   const requested=i.action?.pressed;
   if(requested)i.action.pressed=false;
   if(this.handingOff()||!live(this.host)||c.cutscene||c.battle?.active){
    this.interrupt();return;
   }
   if(requested&&!this.lock)this.leave(true,'exit');
   return;
  }
  if(this.lock||p.dead||p.held||p._holds?.size||p.mounted||p.climb||w.pipes?.ride||c.cutscene||c.battle?.active)return;
  if(!i.crouch?.held&&!(i.action?.pressed&&i.action?.capture))return;
  // While carrying something, Interact still means put it down.
  if(p.loadout?.carry?.item||p.loadout?._fam?.grabbed)return;
  const target=this.candidate=nearest(w,p);
  if(!i.action?.pressed)return;
  if(!target){w.game.toast?.('Move within 5 m of a visible foe');return}
  i.action.pressed=false;
  this.enter(target);
 }
 enter(target){
  const {player:p,ctx:c}=this.w,type=target.part.type;
  this.host=target;this.key=formFor(target);
  beginEncounterTurn(this,target);
  if(target.onBorrow){
   const g=this.w.gravity;
   if(g){g.select(target);g.run(target,()=>target.onBorrow(c))}
   else target.onBorrow(c);
  }
  this.lock=.26;this.blockedUntil=-1;
  this.subject={pos:p.pos,body:target.body,
   get radius(){return target.body.radius},get height(){return target.body.height},
   get grounded(){return target.body.grounded},get groundCollider(){return target.body.groundCollider},
   get vel(){return target.body.vel},
   get gravityFrame(){return target.gravityFrame}
  };
  prepareMove(this,target);
  prepareControl(this,target);
  this.name=c.registry.getDef(type)?.label||'Visitor';
  if(target.ray&&lookoutAbilities[type]){target.ray.visible=false;target.lock=0;target.dir=null}
  target._borrowed=true;target._act=0;target._actDt=0;
  p.hold('borrow',{pos:target.pos});p.iframes=Math.max(.32,p.iframes||0);
  const ring=this.ring=new Mesh(new TorusGeometry(Math.max(.36,target.body.radius*.8),.045,6,32),new MeshBasicMaterial({color:0xffdc50}));
  c.root.add(ring);
  c.audio?.play?.('switch');c.events.emit('possessed',{entity:target,type});
 }
 follow(){
  const e=this.host;if(!e)return;
  const p=this.w.player;
  if(!live(e)||p.dead){this.leave(!p.dead,'interrupted');return}
  p.pos.copy(e.pos);p.yaw=e.yaw;
  // Light and alarm registries store scene positions. Notify them only
  // after the local physics step has restored every actor's world pose.
  e.onBorrowMove?.(this);
  if(this.nativeAction){
   this.nativeAction=false;
   e.onBorrowAttack(this);
   if(!this.host)return;
  }
  const n=new V(0,1,0);if(e.gravityFrame)n.applyQuaternion(e.gravityFrame.q);
  this.ring.position.copy(e.pos).addScaledVector(n,e.body.height+.23+.06*Math.sin(this.w.ctx.time*5));
  this.ring.quaternion.setFromUnitVectors(new V(0,0,1),n);
  this.ring.scale.setScalar(1+.4*Math.max(0,this.cool/this.baseCool-.68)*3);
  this.ring.material.color.setHex(this.cool>0?0xff865b:0xffdc50);
 }
 leave(hop,reason='exit'){
  const e=this.host;if(!e)return false;
  const w=this.w,p=w.player,c=w.ctx;
  const exit=hop&&releasePoint(this,e);
  if(hop&&!exit&&reason==='exit'){
   this.blockedUntil=c.time+1.7;
   c.game.toast?.('Too tight to hop out. Move into open space.');
   return false;
  }
  this.host=this.subject=this.candidate=null;this.lock=.38;e._borrowed=false;
  if(e.ray&&lookoutAbilities[e.part.type]){
   e.ray.visible=false;e.lock=0;e.dir=null;e.cool=.65;
   e.head.rotation.x=0;e.head.scale.z=1;
   if(e.flight)e.home.copy(e.pos);
  }
  resetMove(this,e);restoreControl(this,e);
  this.ring.removeFromParent();this.ring.geometry.dispose();this.ring.material.dispose();
  this.ring=null;
  p.release('borrow');
  if(reason==='dispose')return true;
  endEncounterTurn(this,e,reason);
  if(live(e)&&reason!=='burst'){
   startReturn(this,e);
   e.body.vel.set(0,0,0);
  }
  const input=w.input;
  if(input.releaseActions)input.releaseActions(exitActions);
  else for(const name of exitActions){
   const b=input[name];if(b)b.held=b.pressed=b.released=false;
  }
  if(hop&&!exit&&!p.dead)p.respawn();
  if(hop&&exit){
   p.pos.copy(exit);p.iframes=Math.max(.8,p.iframes||0);
   p.vel.copy(dismountVelocity(this,e));p.grounded=false;p.controlLock=Math.max(p.controlLock||0,.1);
  }
  c.events.emit('releasedHost',{entity:e,type:e.part.type,reason});
  return true;
 }
 pose(e,o){poseBorrowed(this,e,o)}
 // Springs and launch pads address the player. Forward their impulse
 // to the controlled body in the active frame, without moving the held hero.
 launch(velocity,lock,vertical=false){
  const e=this.host,b=e.body,g=this.w.gravity;
  if(!this.speed)return;
  const v=velocity.clone(),frame=g?.inFrame;
  if(vertical){
   v.set(0,v.y,0);
   if(e.gravityFrame)v.applyQuaternion(e.gravityFrame.q);
   const old=b.vel.clone();
   if(g?.localVectors?.has(b.vel))old.applyQuaternion(frame.q);
   if(e.gravityFrame)old.applyQuaternion(e.gravityFrame.inv);
   old.y=0;
   if(e.gravityFrame)old.applyQuaternion(e.gravityFrame.q);
   v.add(old);
  }else if(frame)v.applyQuaternion(frame.q);
  if(g?.localVectors?.has(b.vel))v.applyQuaternion(frame.inv);
  b.vel.copy(v);b.grounded=false;
  this.airLock=lock;this.quake=false;
 }
 get primary(){return primaryName(this)}
 card(){
  if(!this.sequence)return this.name+'\n'+this.controls;
  const cooldown=this.charge>0?'  ·  '+Math.ceil(this.charge)+'s':'';
  return this.name+'   •   Aim → '+this.moveName+cooldown+'\n'+this.description+'\n'+this.controls;
 }
 move(dt){stepControl(this,dt)}
}
