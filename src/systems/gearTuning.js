// A pickup, a stored item and a recovery loan use the same sparse settings.
// A plain stand leaves prior tuning alone. An enabled stand with default
// values explicitly resets the adjustments for this item.
import {weaponInfo} from './weapons.js';
import {rangedFields,shotSettings,rangedRecord} from './rangedTuning.js';

export const isBat=rec=>rec?.kind==='melee'&&weaponInfo(rec)?.family==='bats';
const enabled=part=>part.props?.tuneReturns===true;
const directions=['normal','thrower','crosshair'];
const controls={
  batWindow:{label:'Timing allowance (s)',min:0,max:.18,step:.01,default:0,
    tip:'Widen the contact interval on each side of the swing. Use 0.08 for batting practice.'},
  batSpeed:{label:'Return speed ×',min:.5,max:2,step:.05,default:1,
    tip:'Change the speed of the returned shot. Slow, heavy projectiles may drop short.'}
};
export function weaponFields(rec){
  if(rec?.kind==='ranged')return rangedFields(rec);
  if(!isBat(rec))return {};
  const out={tuneReturns:{type:'bool',label:'Tune returns',default:false,
    tip:'Replace this bat’s shot-return settings when collected. Ordinary melee damage stays the same.'}};
  for(const [key,d] of Object.entries(controls)){
    out[key]={type:'number',...d,hard:[d.min,d.max],showIf:enabled};
  }
  out.batDirection={type:'select',label:'Return aim',default:'normal',options:directions,showIf:enabled,
    tip:'Normal sends a tap back to the thrower. Hold Aim to steer with the crosshair. A downward spike always goes down.'};
  out.batGuide={type:'bool',label:'Timing guide',default:true,showIf:enabled,
    tip:'Show an approaching shot and a swing prompt. Turn this off for an expert room.'};
  out.batSignal={type:'channel',label:'On return',default:'',showIf:enabled,
    tip:'Pulse a channel on a successful return. Several pellets in one volley can share a pulse.'};
  return out;
}

export function gearSettings(rec,props){
  if(rec?.kind==='ranged')return shotSettings(props);
  if(props?.tuneReturns!==true||!isBat(rec))return;
  const out={tuneReturns:true};
  for(const [key,d] of Object.entries(controls)){
    const n=props[key];
    const v=Number.isFinite(n)?Math.min(d.max,Math.max(d.min,n)):d.default;
    if(v!==d.default)out[key]=v;
  }
  if(directions.includes(props.batDirection)&&props.batDirection!=='normal')out.batDirection=props.batDirection;
  if(props.batGuide===false)out.batGuide=false;
  if(typeof props.batSignal==='string'&&props.batSignal.trim())out.batSignal=props.batSignal.trim();
  return out;
}

export function gearRecord(base,balance,tune){
  if(base?.kind==='ranged')return rangedRecord(base,balance,tune);
  const settings=gearSettings(base,tune);
  return settings?{...base,...settings}:base;
}
