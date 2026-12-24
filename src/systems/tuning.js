import {migratedFor} from './vehicles/registry.js';
import {rideBodyFields} from '../play/bouncy.js';
// Per-placement controls. Never write a maker's changes into the shared roster.
export const number=(label,value,min,max,step=.05,tip)=>({type:'number',label,min,max,step,default:value,tip});
const toggle=(label,value)=>({type:'bool',label,default:value});
const pick=(label,options,value,tip)=>({type:'select',label,options,default:value,tip});
export function pickupFields(){return {
 takeWhen:pick('Collect by',['touch','spin','in air','on ground','ground pound','on foot','in kart','display only'],'touch','Set the action or movement state required to collect it. Display only keeps it as decoration.'),
 spinMul:number('Rotation ×',1,-3,3,.1,'Zero holds the model still. Negative values reverse it.'),
 bobMul:number('Float ×',1,0,2,.1,'Vertical travel of the floating item. Zero keeps it level.'),
 floatSpeed:number('Float speed ×',1,0,4,.1,'Change bobbing independently of the rotation. Zero holds the original height.'),
 collectRadius:number('Pickup reach ×',1,.25,4,.05,'Scales the collection radius while keeping the model size.'),
 collectSignal:{type:'channel',label:'Unlock signal',default:'',tip:'Require this signal before the item can be taken.'},
 lockedLook:pick('While locked',['show','hide'],'show','Choose whether players can see the item before its unlock signal.'),
 rewardMode:pick('Reward signal action',['turn on','turn off','toggle','pulse'],'turn on','Choose how collection changes the reward channel.'),
 rewardSignal:{type:'channel',label:'On collection',default:'',tip:'Switch on this signal when taken. Leave blank for no signal.'}
}}
const bounded=(v,def)=>Number.isFinite(v)?Math.min(def.max,Math.max(def.min,v)):def.default;
export function propFields(r){return {
 hitDamage:number('Impact damage',r.hit?.damage??1,0,20,1,'Base damage against actors. Hard throws deal double.'),
 impactCount:number('Impacts to trigger',0,0,20,1,'Count hard landings and collisions. Overrides normal impact effects. Zero restores them.'),
 impactSpeed:{...number('Minimum speed',5,1,40,.5,'Minimum collision speed to count.'),showIf:p=>p.props?.impactCount>0},
 impactAction:{...pick('After last impact',['signal only','return home','break'],'signal only','Return to the original position or remove the prop.'),showIf:p=>p.props?.impactCount>0},
 impactSignal:{type:'channel',label:'Impact pulse',default:'',tip:'Pulse this channel when the counter finishes.',showIf:p=>p.props?.impactCount>0},
 mass:number('Mass',r.mass,.2,8,.1),bounce:number('Rebound',r.bounce,0,.95),
 localGravity:{...toggle('Follow gravity fields',false),tip:'Let this object rest, roll and fly on walls, ceilings and small planets. Leave off for ordinary downward gravity. A piece made into a planet always holds it.'},
 gravityScale:number('Gravity ×',r.gravityScale,0,3),throwSpeed:number('Throw speed',r.throwSpeed,0,60,1),
 kickable:toggle('Can kick',!!r.kickable),carry:{...pick('Carry',['none','hand','front'],r.carry),tip:'Hand: held out in the mittens. Front: hugged against the chest with both arms.'}
}}
export function propRecord(p,r){
 const props=p.props||{},s=p.scale?.[0]||1,out={...r,radius:r.radius*s,height:r.height*s};
 for(const [k,d] of Object.entries(propFields(r))){
  const v=k==='carry'&&props[k]==='overhead'?'front':props[k];
  if(d.type==='number')out[k]=bounded(v,d);
  else if(d.type==='channel'){if(typeof v==='string')out[k]=v}
  else if(d.type==='bool'?typeof v==='boolean':d.options.includes(v))out[k]=v;
 }
 out.hit={...r.hit,damage:out.hitDamage};
 return out;
}
export function ridingFields(r,flying=false){const fields={...rideBodyFields(),
 topMul:number('Speed ×',1,.5,2),turnMul:number('Handling ×',1,.5,2),accMul:number('Acceleration ×',1,.5,2),
 ...(flying?{hullPoints:number('Hull',r.hull,1,999,1)}:{
 wild:toggle('Needs taming',!!r.wild),
 tameTime:number('Hold on (s)',r.tameTime??2,.5,12,.25),
 staminaDrain:number('Sprint cost / s',r.staminaDrain??28,0,100,1),
 glide:toggle('Glide',r.jump.glide),
 flapCount:number('Wing flaps',r.jump.flap,0,10,1),
 abilityDelay:number('Attack recovery (s)',0,0,15,.1,'Zero uses the normal recovery time.'),
 jumpMul:number('Jump lift ×',1,.25,2),extraJumps:number('Air jumps',r.jump.airJumps,0,5,1),
 staminaPool:number('Stamina',r.stamina??100,10,500,5),
 recoveryRate:number('Recovery / s',r.staminaRegen??22,0,100,1)
 })};
 if(!flying)for(const k of ['jumpMul','extraJumps','staminaPool','recoveryRate','wild','tameTime','staminaDrain','glide','flapCount','abilityDelay'])fields[k].showIf=()=>!migratedFor(r.id);
 return fields;
}
export function rideRecord(p,r,fly=false){
 const s=p.scale?.[0]||1,o={...r,radius:s*r.radius,height:s*r.height,seat:r.seat?.map(n=>n*s)};
 const def=ridingFields(r,fly),v=k=>bounded(p.props?.[k],def[k]);
 if(fly){
   o.hull=Math.round(v('hullPoints'));o.speed={...r.speed};
   for(const k of ['min','cruise','boost'])o.speed[k]*=v('topMul');
   o.turn={yaw:r.turn.yaw*v('turnMul'),pitch:r.turn.pitch*v('turnMul')};
 }else{
   const g=r.gait;o.gait={walk:g.walk*v('topMul'),run:g.run*v('topMul'),turn:g.turn*v('turnMul'),accel:g.accel*v('accMul')};
   o.jump={...r.jump,vel:r.jump.vel*v('jumpMul'),airJumps:Math.round(v('extraJumps'))};
   if(p.props?.glide!=null)o.jump.glide=!!p.props.glide;
   o.jump.flap=Math.round(v('flapCount'));
   if(p.props?.abilityDelay>0)o.abilityCd=v('abilityDelay');
   o.staminaDrain=v('staminaDrain');o.tameTime=v('tameTime');
   o.stamina=v('staminaPool');if(p.props?.recoveryRate!=null)o.staminaRegen=v('recoveryRate');
 }
 return o;
}
