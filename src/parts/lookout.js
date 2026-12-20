import * as T from 'three';
import {Actor} from '../play/Actor.js';
import {Entity} from '../play/Entity.js';
import {defineProjectile} from '../systems/api.js';

const V=T.Vector3;
const ink=0x25375b, steel=0x536988, gold=0xffbe49, paper=0xfff3cd, red=0xee5256, mint=0x4ee7c5;
function workshop(){
 const root=new T.Group();
 function piece(geometry,c,x,y,z,parent=root,name=''){
  const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color:c,roughness:.64}));
  m.position.set(x,y,z);m.name=name;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
 }
 const block=(w,h,d,...a)=>piece(new T.BoxGeometry(w,h,d),...a);
 const cap=(r,h,...a)=>piece(new T.CylinderGeometry(r,r,h,16),...a);
 const ball=(r,...a)=>piece(new T.SphereGeometry(r,14,10),...a);
 return {root,block,cap,ball,piece};
}
function guardModel(p){
 const {root,block,cap,ball,piece}=workshop(),sniper=p.type==='watch_nest',fly=p.type==='watch_beacon';
 const color=sniper?0x49b5a5:fly?gold:0xd66745;
 const head=new T.Group();head.name='head';root.add(head);head.position.y=1.17;
 if(!fly){
  cap(.68,.16,ink,0,.08,0);cap(.6,.56,steel,0,.43,0);cap(.64,.085,gold,0,.68,0);
  for(let j=0;j<8;j++){const a=j*Math.PI/4;block(.25,.42,.1,j%2?ink:color,.56*Math.sin(a),.39,.56*Math.cos(a)).rotation.y=a}
 }else{
  ball(.36,ink,0,.62,0);cap(.29,.11,mint,0,.34,0);
  for(const s of [-1,1]){
   block(.65,.12,.22,steel,.65*s,.93,0);
   cap(.23,.26,ink,.93*s,.95,0);
   block(.84,.055,.12,color,.93*s,1.12,0,root,'rotor');
  }
 }
 ball(.54,color,0,0,0,head);cap(.56,.12,ink,0,.26,0,head);
 block(.85,.29,.29,ink,0,.055,.34,head);
 for(const s of [-1,1])block(.105,.16,.07,paper,.235*s,.06,.5,head);
 const barrel=sniper ? .92:.48;
 cap(fly ? .19:.14,barrel,ink,0,-.17,.48+barrel/2,head).rotation.x=Math.PI/2;
 cap(sniper ? .175:.23,.17,gold,0,-.17,.48+barrel,head).rotation.x=Math.PI/2;
 const light=cap(.118,.04,mint,0,-.17,.58+barrel,head,'lamp');light.rotation.x=Math.PI/2;
 if(sniper){
  cap(.14,.6,steel,0,.48,.23,head).rotation.x=Math.PI/2;
  cap(.11,.06,red,0,.48,.55,head).rotation.x=Math.PI/2;
  for(const s of [-1,1])block(.39,.54,.16,color,s*.54,.91,.44).rotation.y=s*.32;
 }else if(!fly)for(const s of [-1,1])for(let i=0;i<3;i++)ball(.155,gold,.51*s,.88,.23*(i-1));
 const ray=piece(new T.CylinderGeometry(.018,.012,1,7),red,0,-.17,1,head,'ray');
 ray.rotation.x=Math.PI/2;ray.material=new T.MeshBasicMaterial({color:red,transparent:true,opacity:.72,depthWrite:false});ray.visible=false;ray.castShadow=false;
 return root;
}
class Lookout extends Actor{
 constructor(p,c){
  const s=p.scale?.[0]||1;
  super(p,c,{height:s*1.77,radius:s*.64,hp:p.props?.hp??3});
  this.isEnemy=true;this.noSeparate=true;this.sc=s;this.home=this.pos.clone();this.flight=p.type==='watch_beacon';
  this.rack=p.type==='watch_rack';this.cool=.4;this.lock=0;this.timer=0;
  this.head=this.object3D.getObjectByName('head');this.light=this.object3D.getObjectByName('lamp');
  this.ray=this.object3D.getObjectByName('ray');this.rotors=this.object3D.children.filter(a=>a.name==='rotor');
 }
 onSignal(ch,on){
  const t=this.part.props||{};
  if(on&&t.disable&&ch===t.disable){
   this.lock=0;this.dir=null;this.ray.visible=false;this.sleep=t.linger??0;
  }
 }
 update(dt,c){
  if(this.dying){super.update(dt,c);return}
  this.invuln=Math.max(0,this.invuln-dt);this._flashStep(dt);
  const t=this.part.props||{},p=c.player,range=t.range??28,wind=t.focus??1.35;
  this.timer+=dt;this.cool=Math.max(0,this.cool-dt);
  if(this.flight){this.pos.y=this.home.y+Math.sin(this.timer*2)*.23;for(const r of this.rotors)r.rotation.y+=dt*22}
  this.ray.visible=false;this.light.material.emissive.setHex(0);
  this.head.scale.z=1-.2*Math.max(0,1-(this.timer-(this.last??-1))/.2);
  const from=this.pos.clone();from.y+=this.sc;
  const target=c.worldRef.gravity?c.worldRef.gravity.aimPoint(p,.83,new V()):p.pos.clone().add(new V(0,.83,0));
  const d=target.sub(from),len=d.length();d.normalize();
  const screen=c.world.raycast(from,d,len,undefined,{ignore:this});
  const asleep=t.disable&&c.signals.get(t.disable);
  this.sleep=asleep?(t.linger??0):Math.max(0,(this.sleep||0)-dt);
  if(p.dead||len>range||screen||asleep||this.sleep){
   this.lock=0;this.dir=null;this.light.material.color.setHex(steel);return
  }
  if(this.cool){this.light.material.color.setHex(mint);return}
  if(!this.dir||this.lock<wind*.74)this.dir=d;
  const z=this.dir;
  this.yaw=Math.atan2(z.x,z.z);this.head.rotation.x=-Math.asin(T.MathUtils.clamp(z.y,-1,1));
  this.lock+=dt;
  const pinned=this.lock>=wind*.74;
  this.light.material.color.setHex(pinned?red:gold);this.light.material.emissive.setHex(pinned?0xff3010:0x8c5200);
  const stop=c.world.raycast(from,z,range,undefined,{ignore:this});
  const length=(stop?.dist??Math.min(range,len+2))/this.sc;
  this.ray.visible=true;this.ray.material.color.setHex(pinned?red:gold);
  this.ray.scale.y=length;this.ray.position.z=length*.5;
  if(this.lock<wind)return;
  if(t.output)c.signals.pulse(t.output);
  if(!this.flight){
   const count=this.rack?3:1;
   for(let j=0;j<count;j++){
    const dir=z.clone().applyAxisAngle(new V(0,1,0),(j-1)*(this.rack ? .24:0));
    const shot=c.combat.fire(this.rack?'watch_pea':'watch_tracer',{from,dir,owner:this,speedMul:t.velocity??1});
    // Player hits and reflected rounds both read this projectile's hit record.
    // Keep the registered template untouched for neighbouring batteries.
    if(shot?.rec&&Number.isFinite(t.damage)&&t.damage!==1){
     const hit={...shot.rec.hit,damage:Math.max(1,Math.min(5,Math.round(t.damage)))};
     shot.rec={...shot.rec,hit};
    }
   }
  }
  this.last=this.timer;this.lock=0;this.dir=null;this.cool=t.rest??1.8;
 }
}
function cacheModel(){
 const {root,block,cap}=workshop();
 block(1.4,.72,.91,ink,0,.38,0);block(1.48,.18,1,mint,0,.77,0);
 for(const s of [-1,1])block(.15,.8,.97,steel,.52*s,.41,0);
 for(let i=-1;i<=1;i++){cap(.105,.37,gold,i*.27,1.03,0);cap(.11,.09,paper,i*.27,1.2,0)}
 for(const s of [-1,1])block(.62,.2,.04,mint,0,.39,.47*s,root,'lit');
 return root;
}
class Cache extends Entity{
 constructor(p,c){super(p,c);this.wait=0;this.ready=true}
 update(dt,c){
  this.wait=Math.max(0,this.wait-dt);const p=c.player,t=this.part.props||{};
  if(!this.ready&&!this.wait){this.ready=true;this.object3D.traverse(m=>{if(m.name==='lit')m.visible=true})}
  if(!this.ready||p.dead||p.pos.distanceTo(this.pos)>1.5*this.scale.x||p.held)return;
  const eq=c.equipment,id=eq?.active,rec=eq?.activeRec;
  // A stand's advertised capacity already includes the first magazine.
  // A freshly stocked gun must not spend this cache or pulse its channel.
  const missing=rec?.kind==='ranged'&&Number.isFinite(rec.ammo)
    ?rec.ammo-eq.ammo(id)-eq.clip(id):0;
  if(missing>0){
   const unit=rec.clip||Math.max(1,Math.ceil(rec.ammo/5));
   const count=Number.isFinite(t.clips)?Math.max(1,Math.min(8,Math.round(t.clips))):2;
   const amount=Math.min(missing,unit*count);
   eq.addAmmo(id,amount);c.game.toast?.('+'+amount+' • '+rec.label);
  }else if(t.heal!==false&&(c.game.wound>0||c.game.hearts<c.game.maxHearts))c.game.heal(1);
  else return;
  this.ready=false;this.wait=t.reset??12;this.object3D.traverse(m=>{if(m.name==='lit')m.visible=false});
  if(t.output)c.signals.pulse(t.output);c.audio?.play?.('coin');
 }
}
function relayModel(){
 const {root,cap,block}=workshop();block(.13,1,.13,steel,0,.5,0);cap(.4,.12,ink,0,.06,0);
 cap(.63,.25,ink,0,1,0).rotation.x=Math.PI/2;
 for(const side of [-1,1])for(let i=1;i<=3;i++)
  cap(.63-i*.145,.055,[ink,paper,red,gold][i],0,1,side*(.1+.05*i),root,i===3?(side>0?'bull':'back'):'').rotation.x=Math.PI/2;
 return root;
}
class Relay extends Actor{
 constructor(p,c){
  const s=p.scale?.[0]||1;super(p,c,{radius:.61*s,height:1.62*s,gravity:0});
  this.noContact=this.noSeparate=true;this.cool=0;this.combo=0;
 }
 onHit(hit){
  if(this.cool>0||hit?.from?.isEnemy)return false;
  const t=this.part.props||{};this.combo++;this.cool=.19;
  if(this.combo>=(t.hits??1)){
   if(t.output)this.ctx.signals.pulse(t.output);this.combo=0;this.cool=t.reset??2;
   this.ctx.audio?.play?.('switch');
  }
  this.until=this.ctx.time+(t.window??3);return true;
 }
 update(dt,c){
  this.cool=Math.max(0,this.cool-dt);if(c.time>this.until)this.combo=0;
  const o=this.object3D.getObjectByName('bull');o.material.color.setHex(this.cool?mint:this.combo?red:gold);
  o.position.z=.25+.1*Math.min(1,this.cool*5);
  const back=this.object3D.getObjectByName('back');back.position.z=-o.position.z;back.material.color.copy(o.material.color);
 }
}
const num=(label,value,min,max,step=1)=>({label,type:'number',default:value,min,max,step});
const channel=(label)=>({type:'channel',label,default:''});
const part=(id,label,description,category,buildMesh,C,props,size)=>({id,label,description,category,buildMesh,create:(p,c)=>new C(p,c),props,size,scaleMode:'uniform',colliders:()=>[],tags:['shooting','range','fps','lookout']});
export const lookout=[
 defineProjectile({id:'borrow_lance',label:'Sun lance',speed:34,radius:.13,life:1.6,pierce:3,color:gold,trail:'sparkle',hit:{kind:'shot',damage:2}}),
 defineProjectile({id:'borrow_ember',label:'Cinder',speed:15,radius:.24,life:1.1,color:red,trail:'fire',hit:{kind:'fire',element:'fire',damage:2}}),
 defineProjectile({id:'borrow_star',label:'Comet mote',speed:12,radius:.18,life:2.2,color:0xc471ff,homing:5,trail:'sparkle',hit:{kind:'shot',damage:1}}),
 defineProjectile({id:'watch_tracer',label:'Signal flare',speed:33,radius:.15,life:3,trail:'sparkle',color:0xff5141,hit:{kind:'shot',damage:1}}),
 defineProjectile({id:'watch_pea',label:'Scatter pellet',speed:14,radius:.19,life:2,trail:'sparkle',color:gold,hit:{kind:'shot',damage:1}}),
 ...[['nest','Sniper Nest','Watch for the gold sight. When it turns red the aim is fixed. Sidestep or duck behind cover.'],
 ['rack','Fan Battery','Three slow shots fan out at once. Slip between shots or stomp the launcher.'],
 ['beacon','Spotter Drone','A hovering lookout. Stay out of sight or it will pulse its alarm channel. Connect to a gate or trap.']].map(([k,name,desc])=>part('watch_'+k,name,desc,'enemies',guardModel,Lookout,{
 hp:num('Health',3,1,30),range:num('Sight range',28,3,80),focus:num('Lock time',1.35,.4,6,.05),rest:num('Recovery',1.8,.3,10,.1),
 ...(k==='beacon'?{}:{velocity:num('Shot speed ×',1,.3,2,.1),damage:num('Damage',1,1,5)}),disable:channel('Sleep while ON'),linger:num('Extra sleep (s)',0,0,60,.5),output:channel('On lock')},[1.4,1.8,1.7])),
 part('watch_supplies','Field Supplies','Refill the active weapon up to its pickup total. For loose rounds each magazine gives one fifth of the supply. Can heal when ammunition is full.','contraptions',cacheModel,Cache,{clips:num('Magazines',2,1,8),reset:num('Refill delay',12,1,90),heal:{type:'bool',label:'Offer healing',default:true},output:channel('On use')},[1.5,1.3,1]),
 part('watch_relay','Bullseye Relay','Hit the target with a projectile or attack to pulse a channel. Chain hits before the window closes.','contraptions',relayModel,Relay,{hits:num('Hits required',1,1,12),window:num('Time between hits',3,.3,12,.1),reset:num('Cooldown',2,.3,20,.1),output:channel('On success')},[1.3,1.65,.4])
];
