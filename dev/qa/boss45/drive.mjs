// Controller code is shared between the headless runs and browser replays.
// Only the standard Input object is written. The observer reads the live
// world so attacks can be held until the intended opening has played out.
export const live = a => !!a && a.alive!==false && !a.dying && !a.dead && !(a.hp<=0);
export const num = v => Number(v.toFixed(3));
export const local = (e,delta) => e.gravityFrame ? delta.applyQuaternion(e.gravityFrame.inv) : delta;
export const world = (e,delta) => e.gravityFrame ? delta.applyQuaternion(e.gravityFrame.q) : delta;
export const up = e => world(e,e.pos.clone().set(0,1,0));
export const unique = a => [...new Set(a)];
export const position = p => p.toArray().map(num).join('/');
export class Pilot {
 constructor(w,spec){
  this.w=w; this.spec=spec; this.p=w.player; this.i=w.input; this.cam=w.ctx.firstPerson;
  this.e=w.entities.find(e=>e.part.type===spec.id);
  if(!this.e) throw Error('Missing '+spec.id);
  this.frames=0; this.firstPos=this.p.pos.clone(); this.peakTravel=0;
  this.history=new Map(); this.lifetime=new Map(); this.children={}; this.hits=[]; this.drops=[];
  this.damage=[]; this.events=[]; this.faults=[]; this.prevHp=this.e.hp;
  this.stats={}; this.worlds=new Set(); this.seen=new Set();this.framesIn={};
  this.mark=(name,n=this.frames) => { if(!this.history.has(name))this.history.set(name,n) };
  this.saw=name=>this.history.has(name);
  this.ever=name=>this.seen.has(name);
  this.trace=(...a)=>{if(spec.trace)console.log(this.frames,...a)};
  this.note=(name,detail)=>{this.trace(name,detail);this.events.push([this.frames,name,detail])};
  this.fail=(cond,desc)=>{if(!cond&&!this.faults.includes(desc))this.faults.push(desc)};
  w.ctx.events.on('entitySpawned',a=>{
   const type=a?.part?.type;
   if(type){
    this.children[type]=(this.children[type]||0)+1;
    this.mark('spawn.'+type);
    this.spawned?.(a);
   }
  });
  w.ctx.events.on('playerHurt',a=>{this.hits.push([this.frames,a.amount]);this.trace('hurt',a.amount)});
  w.ctx.events.on('respawn',()=>this.fail(false,'player respawned'));
  w.ctx.events.on('bossPhase',a=>{if(a.entity===this.e)this.note('bossPhase',a.phase)});
  w.ctx.events.on('enemyDied',a=>this.killed?.(a.entity));
  this.spec.attach?.(this);
  if(this.e.state)this.remember(this.e.state);
  if(this.e.phase!=null)this.remember('phase'+this.e.phase);
 }
 aim(target,h=.52,offset){
  const at=this.w.gravity.aimPoint(target,(target.body?.height||1.6)*h,target.pos.clone());
  if(offset)at.add(offset);
  this.look(at);
 }
 look(at){
  const {p,w,cam,i}=this;
  const vec=local(p,at.clone().sub(w.camera.camera.position).normalize());
  const d=Math.atan2(vec.x,vec.z)-cam.yaw;
  i.lookMouse={dx:-Math.atan2(Math.sin(d),Math.cos(d))/.0025,dy:(-Math.asin(Math.max(-1,Math.min(1,vec.y)))-cam.pitch)/.0025};
 }
 walk(at,speed=1,stop=.18){
  const {p,cam,i}=this;
  const rel=local(p,at.clone().sub(p.pos)),l=Math.hypot(rel.x,rel.z);
  const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),f=Math.min(speed,Math.max(0,(l-stop)*1.3))/(l||1);
  i.move.x=(-c*rel.x+s*rel.z)*f;i.move.z=(s*rel.x+c*rel.z)*f;
  return l;
 }
 strafe(target=this.e,period=250,side=.68,near=4,far=8){
  const {i,p,frames}=this,d=p.pos.distanceTo(target.pos);
  i.move.x=frames%period<period/2?side:-side;i.move.z=d<near?-.75:d>far?.75:0;
 }
 jump(now=true,hold=16){
  if(now&&this.p.grounded&&this.frames>(this.jumpEnd??-20)+4){
   this.i.jump.pressed=true;this.jumpEnd=this.frames+hold;
  }
  this.i.jump.held=this.frames<this.jumpEnd;
 }
 hop(period=88,at=45,hold=13){
  const f=this.frames%period;
  if(f===at)this.i.jump.pressed=true;
  this.i.jump.held=f>=at&&f<at+hold;
 }
 fire(firing=true,period=0){
  const b=this.i.attack,held=firing&&(!period||this.frames%period===1);
  b.pressed=held&&!b.held;b.released=!held&&b.held;b.held=held;
 }
 get alive(){return live(this.e)||!!this.spec.continues?.(this)}
 get time(){return this.frames/60}
 get collected(){return this.reward==='pair'?!!this.spec.pair?.(this):this.reward==='goal_star'?!!this.goal&&this.w.game.finished:!!this.goal?.collected}
 get reward(){return this.spec.reward||'goal_star'}
 before(){
  const {p,w,e,i,cam}=this;
  i.move.x=i.move.z=0;i.lookMouse={dx:0,dy:0};
  i.action.held=i.jump.held=i.crouch.held=false;
  if(!this.alive){
   if(this.end==null)this.end=this.frames;
   this.goal??=w.entities.find(a=>a.part.type===this.reward);
   this.fire(false);
   if(this.goal&&p.gravityFrame){
    const d=this.walk(this.goal.pos);
    if(this.frames-this.end>120&&(this.frames-this.end)%80===42&&d<4)this.jump(true,4);
   }
  }else if(p.gravityFrame&&cam.active)this.spec.drive(this);
 }
 observe(){
  const {p,w,e,frames}=this;
  this.fail(Number.isFinite(e.pos.lengthSq()+p.pos.lengthSq()+p.vel.lengthSq()),'nonfinite motion');
  if(w.ctx.bossBar?.state?.visible && !this.damage.length && e.hp===this.prevHp)this.mark('hud');
  this.peakTravel=Math.max(this.peakTravel,p.pos.distanceTo(this.firstPos));
  if(p.gravityFrame?.field)this.worlds.add(p.gravityFrame.field.part.type);
  if(e.hp!==this.prevHp){
   this.damage.push([frames,e.hp]);this.trace('HP',this.prevHp,'>',e.hp);
   this.prevHp=e.hp;
  }
  if(!this.alive){
   if(this.end==null)this.end=frames;
   this.goal??=w.entities.find(a=>a.part.type===this.reward);
  }
  if(e.state)this.remember(e.state);
  if(e.phase!=null)this.remember('phase'+e.phase);
  this.spec.observe?.(this);
  this.frames++;
 }
 remember(name){
  if(!this.seen.has(name)){this.seen.add(name);this.trace('seen',name)}
  this.framesIn[name]=(this.framesIn[name]||0)+1;
 }
 step(){
  this.before();
  this.w.update(1/60);this.i.clearEdges();this.observe();
 }
 get complete(){return this.p.dead||(!this.alive&&(this.collected||this.frames-this.end>=900))||this.frames>=(this.spec.limit||6000)}
 finish(){
  const {e,p,spec}=this;
  this.fail(!p.dead,'player died');
  this.fail(!this.alive&&e.hp<=0,'boss survived');
  this.fail(this.collected,'missing '+this.reward);
  this.fail(this.worlds.size>0,'outside gravity');
  for(const s of spec.required||[])this.fail(this.ever(s),'missing '+s);
  for(const s of spec.spawns||[])this.fail(this.children[s]>0,'missing spawn '+s);
  this.spec.verify?.(this);
  return {boss:spec.id,surface:spec.shape,variant:spec.variant||'pattern',weapon:this.w.ctx.equipment?.active,
   barBeforeDamage:this.history.get('hud')??null,frames:this.end??this.frames,pickupAt:this.collected?this.frames:null,reward:this.reward,
   travel:num(this.peakTravel),hitFrames:this.hits.map(a=>a[0]),hpLosses:this.damage,states:[...this.seen],spawns:this.children,
   observations:this.stats,events:this.events,issues:this.faults};
 }
}
