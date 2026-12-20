// Sky duels share the same three spaces. Actor decisions use local Y-up,
// attack marks follow the material, and projectiles travel independently.
import {Quaternion,Vector3} from 'three';
import {getProjectile} from '../../systems/api.js';
import {materialMark,materialRotation} from '../../play/materialMark.js';
import {arcDirection,arenaPoint,floorMark,impactRing} from '../../parts/bossPath.js';
import {markedLob,trackLobs} from '../../parts/bossLobs.js';
import {spawnPart} from '../../parts/mech_util.js';

const Y=new Vector3(0,1,0);
const live=e=>e&&e.alive!==false&&!e.dead&&!e.dying;
const deck=e=>e?.isGalleon||e?.isAnvilhead||e?.part?.type==='cloud_convoy_sloop';
const scene=(self,point)=>self.gravityFrame?point.clone().applyQuaternion(self.gravityFrame.q):point.clone();
const local=(self,point)=>self.gravityFrame?point.clone().applyQuaternion(self.gravityFrame.inv):point.clone();

export function frontal(self,hit,threshold){
  if(!hit||['stomp','pound','dive'].includes(hit.kind)||!hit.dir&&!hit.projectile)return false;
  const d=self.ctx.worldRef?.gravity?.hitDirection(self,hit)||hit.dir;
  if(!d)return false;
  const len=Math.hypot(d.x,d.y||0,d.z);
  // A plunging attack clears the top edge of a sabre or sail.
  if(d.y<-.78*len)return false;
  return Math.sin(self.yaw)*d.x+Math.cos(self.yaw)*d.z < -threshold*len;
}

// A follow() ship can already be inside the captain's temporary frame.
// Material binding must still read its scene pose while the update runs.
function support(self,ship){
  const gravity=self.ctx.worldRef?.gravity;
  return {
    get pos(){
      const f=gravity?.inFrame;
      return f&&gravity.localVectors.has(ship.pos)?ship.pos.clone().applyQuaternion(f.q):ship.pos;
    },
    get yaw(){return ship.yaw},
    get _colTilt(){return ship._colTilt},
    get _motionTilt(){return ship._motionTilt}
  };
}
function shipMark(self,ship,point){
  const base=support(self,ship);
  const m=materialMark(point,materialRotation(base),base);
  m.deck=true;m.ship=ship;
  return m;
}
export function skyMark(self,point){
  const floor=self.ctx.world?.groundAt?.(point.x,point.z,point.y+.8,12);
  const surface=floor?.collider?.owner;
  if(deck(surface))return shipMark(self,surface,scene(self,point.clone().setY(floor.y)));
  return floorMark(self,point.clone());
}

export function strikeCloud(self,point,r,delay){
  const mark=skyMark(self,point);
  const fx=spawnPart(self.ctx,'cloud_fx',arenaPoint(self,mark),0,{kind:'strike',r,delay,dmg:1});
  if(fx){fx.strikeMark=mark;fx.towerBasis=mark.rotation}
  return fx;
}

export function crosswind(self,p,x,z,dt){
  if(!p?.vel)return;
  const v=new Vector3(x,0,z);
  if(p.gravityFrame){
    const normal=local(self,Y.clone().applyQuaternion(p.gravityFrame.q));
    v.addScaledVector(normal,-v.dot(normal));
  }
  p.vel.addScaledVector(v,dt);
}

export function flight(self,id,from,fan=[0],mul=1){
  const rec=getProjectile(id),p=self.plr();
  if(!p||!rec?.speed)return;
  const target=self.ctx.worldRef?.gravity?.aimPoint(p,.84,new Vector3())||p.pos.clone().addScaledVector(Y,.84);
  const dir=arcDirection(self,rec,from,target,mul);
  if(dir)for(const a of fan)self.shoot(id,from.clone(),dir.clone().applyAxisAngle(Y,a),mul);
}

// The choice of a Galleon is evaluated in the duellist's own frame.
// Ignore the current deck and any deck whose top faces away from him.
export function leapMark(self){
  const range=Number(self.props.leapRange??40);
  let chosen;
  for(const ship of self.ctx.entities||[]){
    if(!ship.isGalleon||!live(ship)||ship.inactive)continue;
    const mat=support(self,ship),q=materialRotation(mat);
    if(local(self,Y.clone().applyQuaternion(q)).y<.72)continue;
    const world=new Vector3(0,2.2,1.5).multiply(ship.scale).applyQuaternion(q).add(mat.pos);
    const pt=local(self,world),distance=pt.distanceTo(self.pos);
    if(distance>range||distance<7&&Math.abs(self.pos.y-pt.y)<.8)continue;
    chosen=shipMark(self,ship,world);
    if(Math.random()<.5)break;
  }
  if(chosen)return chosen;
  const a=Math.random()*Math.PI*2,r=Number(self.props.arena??7)*.6;
  const to=self.home.clone().add(new Vector3(Math.cos(a)*r,0,Math.sin(a)*r));
  // On a small world a straight line beyond this distance can run
  // through the surface. Prefer a shorter leap with a proper landing.
  if(self.gravityFrame?.orbit){
    const delta=to.clone().sub(self.pos);
    delta.y=0;delta.clampLength(0,Math.min(12,Math.max(2,self.gravityFrame.orbit.r*.68)));
    to.copy(self.pos).add(delta);
  }
  return skyMark(self,to);
}
function travelTime(self,site){
  const distance=Math.hypot(site.x-self.pos.x,site.z-self.pos.z);
  const f=self.gravityFrame;
  if(!f?.orbit)return .8+distance*.035;
  const field=f.orbit.field,props=field.part.props||{};
  const reach=field._surface?props.wrapReach??8:props.reach??10;
  const lift=Math.max(.32,Math.min(3.4,(reach-f.orbit.d)*.48));
  const g=self.gravity*(self.ctx.gravityScale??1);
  return Math.min(.74+distance*.012,Math.sqrt(8*lift/Math.max(1,g)));
}
export function jumpTo(self,mark){
  const f=self.gravityFrame,g=self.ctx.worldRef?.gravity;
  const to=arenaPoint(self,mark),time=travelTime(self,to);
  if(mark.ship){
    const ship=mark.ship;
    const lead=new Vector3(Math.sin(ship.yaw)*(ship.v||0),ship.vy||0,Math.cos(ship.yaw)*(ship.v||0));
    if(ship.drift)lead.add(ship.drift);
    to.addScaledVector(local(self,lead),time);
  }
  const v=to.clone().sub(self.pos).divideScalar(time);
  v.y+=self.gravity*(self.ctx.gravityScale??1)*(time+1/120)*.5;
  if(f?.orbit&&g){
    // Actors use character gravity, independent of the maker's shot
    // setting. Correct for its direction and falloff at flight samples.
    const scale=(self.ctx.gravityScale??1)/Math.max(.0001,f.strength);
    const end=scene(self,to),h=time/12;
    for(let k=0;k<4;k++){
      const probe={pos:scene(self,self.pos),gravityFrame:f,body:self.body};
      const speed=scene(self,v);
      for(let j=0;j<12;j++){
        probe.pos.addScaledVector(speed,h*.5);
        const sample=probe.gravityFrame=g.sample(probe,true);
        if(!sample.orbit)return null;
        speed.addScaledVector(Y.clone().applyQuaternion(sample.q),-h*self.gravity*scale*sample.orbit.strength);
        probe.pos.addScaledVector(speed,h*.5);
      }
      const miss=probe.pos.sub(end);
      if(miss.lengthSq()<.001)break;
      v.addScaledVector(miss.applyQuaternion(f.inv),-1/time);
    }
  }
  return v;
}

export class SkyFight{
  constructor(owner){
    this.owner=owner;this.crew=new Set();this.called=new WeakSet();
    this.warnings=[];this.strikes=new Set();
    this.id='sky-'+owner.id;
    owner.bossPhases=[.5];
  }
  report(name,n,max,color,subtitle){
    const e=this.owner,board=e.ctx.bossBar,state=board?.state;
    if(!board||e.inactive||!live(e))return;
    if(state?.visible&&!state.auto&&state.id!==this.id)return;
    board.show(name,n,max,{id:this.id,color,subtitle});
  }
  release(){
    const b=this.owner.ctx.bossBar;
    if(b?.state?.id===this.id)b.hide();
  }
  recruit(a){
    if(a){this.crew.add(a);this.called.add(a);a.skyCrew=this}
    return a;
  }
  summon(id,point,yaw,props){
    return this.recruit(spawnPart(this.owner.ctx,id,point,yaw,props));
  }
  thunder(point,r,delay){
    const fx=strikeCloud(this.owner,point,r,delay);
    if(fx)this.strikes.add(fx);
    return fx;
  }
  warn(at,delay=.9){
    const e=this.owner;
    let cue=this.warnings.find(a=>!a.mark);
    if(!cue){
      cue={ring:impactRing(e,0xe54037)};
      this.warnings.push(cue);
    }
    cue.mark=skyMark(e,at);cue.time=delay;
    this.draw(cue);
    e.sfx('whistle',{pitch:1.4});
    return cue;
  }
  draw(cue){
    const e=this.owner,mark=cue.mark;
    cue.ring.draw(arenaPoint(e,mark),1.6,.72+.23*Math.cos(cue.time*16),mark.deck?mark.rotation:null);
  }
  step(dt){
    const e=this.owner;
    for(const x of this.crew)if(!live(x))this.crew.delete(x);
    for(const x of this.strikes)if(!live(x))this.strikes.delete(x);
    trackLobs(e);
    for(const cue of this.warnings){
      if(!cue.mark)continue;
      if((cue.time-=dt)>0){this.draw(cue);continue}
      const from=e.pos.clone().addScaledVector(Y,2.2);
      markedLob(e,'cloud_cannonball',from,null,{mark:cue.mark});
      e.sfx('cannon',{pitch:1.3});
      cue.mark=null;cue.ring.hide();
    }
  }
  stop(){
    this.release();
    for(const cue of this.warnings){cue.mark=null;cue.ring.hide()}
    for(const x of this.strikes)this.owner.ctx.despawn?.(x);
    this.strikes.clear();
    trackLobs(this.owner,true,this.called);
  }
  active(on,others=[]){
    if(!on){
      this.stop();
      this.paused=[...this.crew,...others].filter(x=>live(x)&&!x.inactive);
    }
    for(const a of this.paused||[])if(live(a))a.setActive(on,{fx:false});
    if(on)this.paused=null;
  }
  retire(){
    if(this.owner.ctx.worldRef?._disposed)return;
    this.stop();
    for(const x of this.crew)if(live(x)){
      x.skyCrew=null;
      if(!x.friendly&&!x.isPal&&this.owner.ctx.worldRef?.borrow?.host!==x)this.owner.ctx.despawn?.(x);
    }
    this.crew.clear();this.paused=null;
  }
}
