// Some rigs expose named joints, others keep them on object3D.userData or
// directly in rig. Bind those pivots once per turn. Do not call animate():
// some native animation functions also advance weapons, timers or hitboxes.
const joints=[
 [/^((feet|foot|legs?|knees?)[lr]?\d*)$/i,'feet'],
 [/^(wings?[lr]?|wl|wr|fins?)$/i,'wings'],
 [/^(arms?|hands?|gloves?|fists?)[lr]?\d*$/i,'arms'],
 [/^(claws?|pincers?|mandibles?)$/i,'claws'],
 [/^(wheels?|tires?|drum)$/i,'wheels'],
 [/^(rotor|prop|propeller|spinner|loops|spinBody)$/i,'rotor'],
 [/^(tail|tails|trunk|cape|sprout|plume|antenna|sail)$/i,'tail'],
 [/^(key|windkey|crank)$/i,'key'],
 [/^(sword|blade|hammer|racket|bat|club|spear|bow)$/i,'weapon'],
 [/^(head|eyes|helmet|ant|frill|face|brow)$/i,'head'],
 [/^(segs?|tentacles?|tents?|seg\d+)$/i,'segments'],
 [/^(lid|lids|jaw|jawBot|mouth|lips|beak)$/i,'jaw'],
 [/^(spikes|spines|needle|barrel|turret|fuse|held|boulder|orb)$/i,'payload'],
 [/^(shield|shell|spring|cube|mover|mound|creature|jet|chain|rope|prop|glow|lamp|spout|ball|alert|dizzy|ring)$/i,null]
];
const joint=k=>{for(const [rule,name] of joints)if(rule.test(k))return name||k.toLowerCase()};
function home(a){
 const o=a.o;
 o.quaternion.copy(a.base);o.position.copy(a.position);o.scale.copy(a.scale);
 if(a.visible!=null)o.visible=a.visible;
}
export function bindPose(h,e){
 h.limbs=[];h.poseParts=[];h.lastYaw=e.yaw;h.turn=h.rise=h.landed=h.airtime=h.bob=0;h.grounded=e.body.grounded;
 const seen=new Set(),read=new Set(),sideIndex={};
 function add(o,kind,name){
  if(!kind||!o?.isObject3D||seen.has(o)||o===e.object3D||o===e.head&&e.ray||o===e.light&&e.ray)return;
  seen.add(o);
  const j=sideIndex[kind]=(sideIndex[kind]||0)+1;
  const side=/R\d*$/.test(name)?1:/L\d*$/.test(name)?-1:Math.sign(o.position.x)||(j%2?1:-1);
  const a={o,type:kind,side,index:j,base:o.quaternion.clone(),position:o.position.clone(),scale:o.scale.clone()};
  if(['alert','dizzy','mover','creature','jet'].includes(kind))a.visible=o.visible;
  h.poseParts.push(a);
  if(!['alert','dizzy'].includes(kind))h.limbs.push(a);
 }
 function visit(o,name,depth){
  if(!o||typeof o!=='object'||depth>3)return;
  if(o.isObject3D){add(o,joint(name),name);return}
  if(read.has(o))return;
  read.add(o);
  if(Array.isArray(o))for(const item of o)visit(item,name,depth+1);
  else if(Object.getPrototypeOf(o)===Object.prototype){
   for(const [k,v] of Object.entries(o))visit(v,k,depth+1);
  }
 }
 visit(e.rig,'',0);visit(e.object3D.userData,'',0);
 e.object3D.traverse(o=>{if(o.name)add(o,joint(o.name),o.name)});
 // Single-piece creatures use their authored centre as a weight pivot.
 // They receive a gait and recoil, without inventing detachable limbs.
 if(!h.limbs.length&&e.rig?.inner)add(e.rig.inner,'torso','inner');
 if(e.part.type==='carni_cannon_clown')add(e.rig?.base,'launcher','base');
}
export function restorePose(h){
 for(const a of h.poseParts)home(a);
 h.poseParts=[];h.limbs=[];
}
export function samplePose(h,dt){
 const e=h.host,b=e.body,m=h.mode,t=h.w.ctx.time;
 const d=e.yaw-h.lastYaw;h.lastYaw=e.yaw;
 h.turn+=(Math.max(-1,Math.min(1,Math.atan2(Math.sin(d),Math.cos(d))*5))-h.turn)*(1-Math.exp(-dt*13));
 const mag=Math.hypot(b.vel.x,b.vel.z);
 h.stride+=(Math.min(1,mag/(h.speed||5))-h.stride)*(1-Math.exp(-dt*17));
 h.rise=Math.max(-1,Math.min(1,b.vel.y/11));
 if(!h.grounded&&b.grounded&&h.airtime>.16)h.landed=t;
 h.grounded=b.grounded;h.airtime=b.grounded?0:h.airtime+dt;
 h.bob=m==='hover'||m==='fly'||m==='jet'?Math.sin(t*4.5):0;
}
export function gait(h,e,time,stride,kick,wind,pose){
 const m=h.mode,a=h.attack,t=h.travel;
 const thump=h.landed?Math.max(0,1-(time-h.landed)/.19):0;
 const strideAmp=h.stride;
 pose.stretch+=.012*Math.sin(time*3);
 pose.stretch-=.16*thump+.19*wind;
 pose.pitch-=.17*wind;
 if(h.stun){pose.bank+=.17*Math.sin(time*24);pose.pitch-=.2}
 if(h.low&&!h.mole)pose.stretch*=.34;
 if(h.bracing){pose.stretch*=.7;pose.pitch+=.18}
 if(h.op||h.rush)return;
 switch(m){
  case 'fly':case 'hover':case 'jet':
   pose.bank-=h.turn*.49;pose.pitch+=.21*strideAmp-.25*h.rise;
   pose.lift+=.047*h.bob+.045*strideAmp;break;
  case 'swim':
   pose.yaw+=.13*Math.sin(time*7+t)*(.45+strideAmp);pose.pitch-=.44*h.rise;break;
  case 'rope':pose.bank+=.09*Math.sin(time*3.7);pose.stretch+=.08*h.rise;break;
  case 'heavy':case 'guard':case 'tread':
   pose.bank+=.09*stride;pose.stretch-=.09*Math.abs(stride);pose.pitch+=.11*strideAmp;break;
  case 'waddle':case 'sidle':
   pose.bank+=stride*.21;pose.yaw+=stride*.11;pose.lift+=Math.abs(stride)*.065;break;
  case 'spring':case 'hop':
   pose.stretch+=.19*Math.abs(h.rise)-.12*thump;pose.pitch-=.32*h.rise;
   pose.lift+=Math.abs(stride)*.085;break;
  case 'climb':case 'creep':pose.yaw+=.1*stride;pose.pitch-=h.climbing?.65:0;break;
  case 'roll':case 'roller':case 'skate':
   pose.bank-=h.turn*.39;pose.pitch+=strideAmp*.25;break;
  case 'root':case 'fixed':pose.stretch-=.05*kick;pose.bank=0;break;
  default:pose.bank+=.08*stride;pose.lift+=Math.abs(stride)*.052;
 }
 if(a.type==='wave'){
  pose.yaw+=(a.cone!=null?.52:.17)*Math.sin(kick*Math.PI);
  pose.pitch+=.25*kick;
 }
}
export function jointsAt(h,e,time,stride,kick,wind,beat){
 const swing=h.op?beat:kick,block=h.bracing||h.op==='G'||h.op==='P'||h.guard;
 for(const a of h.poseParts){
  home(a);
  const limb=a.o,s=a.side;
  switch(a.type){
   case 'alert':case 'dizzy':limb.visible=false;break;
   case 'feet':
    limb.rotateX(s*(h.climbing?.77*Math.sin(time*15):stride*.54)+h.rise*.35);
    limb.position.y+=.065*Math.max(0,-s*stride);break;
   case 'wings':
    limb.rotateZ(s*(h.mode==='swim'?.52*Math.sin(time*7):.61*Math.sin(time*22+h.rise)));
    limb.rotateY(-s*.27*swing);break;
   case 'arms':
    limb.rotateX(-s*stride*.38+(block?-1:-1.4*swing+.46*wind));limb.rotateZ(s*.21*swing);break;
   case 'claws':
    limb.rotateY(-s*.91*swing+s*.23*wind);limb.rotateX(-.28*swing);
    limb.position.z+=.2*swing;break;
   case 'weapon':limb.rotateX(-.66*wind+.65*swing);limb.rotateY(-s*.92*swing);break;
   case 'shield':limb.rotateY(-s*(block?.94:.12));limb.position.z+=block?.26:0;break;
   case 'rotor':limb.rotateY(time*(h.rush?36:21));break;
   case 'wheels':limb.rotateX(h.travel*3.5);break;
   case 'key':limb.rotateZ(time*2+h.travel*2.2);break;
   case 'tail':limb.rotateY(.25*Math.sin(time*6+h.travel*2)+.36*swing);limb.rotateX(.17*stride);break;
   case 'head':limb.rotateX(.085*stride-.12*wind+.12*swing);limb.rotateY(h.turn*.15);break;
   case 'jaw':limb.rotateX(.61*Math.sin(swing*Math.PI)+.11*wind);break;
   case 'segments':limb.rotateZ(.25*Math.sin(time*6+h.travel*1.7-a.index*.9));break;
   case 'payload':limb.position.z-=.12*kick;limb.scale.multiplyScalar(1+.16*wind);break;
   case 'shell':limb.rotateZ(-.09*stride);break;
   case 'creature':if(h.mode==='shell')limb.visible=!h.bracing&&!h.rush;break;
   case 'spring':limb.scale.y*=1+.22*Math.abs(h.rise)-.17*wind;break;
   case 'cube':limb.position.y+=.13*Math.abs(h.rise)-.11*wind;break;
   case 'mover':if(h.mole){limb.visible=!h.low;limb.position.y=0}break;
   case 'mound':if(h.mole){limb.scale.y=h.low?1+.14*Math.sin(time*41):.4}break;
   case 'jet':if(e.part.type==='cw_huffkin'){limb.visible=h.jet>0;if(h.jet)limb.scale.z=h.attack.range*h.reach}break;
   case 'chain':case 'rope':
    if(h.mode==='rope')limb.scale.y*=Math.max(.15,1+.15*h.tether);break;
   case 'glow':case 'lamp':case 'spout':limb.scale.multiplyScalar(1+.3*(swing+wind+h.focus));break;
   case 'ball':limb.rotateX(h.travel*2);break;
   case 'ring':limb.rotateY(time*2+h.travel);break;
   case 'launcher':if(h.rush||h.travel>.2)limb.position.y=0;break;
   case 'torso':limb.rotateY(.08*stride+.11*swing);limb.position.y+=.026*Math.sin(time*4);break;
  }
 }
}
