// Sparse settings travel with a particular weapon. Rebuild from its stock
// record at each destination so local balance multipliers never compound.
const controls={
  shotCapacity:['Pickup rounds ×',.1,4,'Total rounds on the stand, including the first magazine.'],
  shotClip:['Magazine size ×',.25,4,'Rounds that fit at once. Spare ammunition goes into reserve.'],
  shotReload:['Reload time ×',.2,3,'A smaller value makes reloading quicker.'],
  shotRate:['Fire rate ×',.25,3,'Scales trigger speed. Drawing, cooking and winding up still take time.'],
  shotSpread:['Shot spread ×',0,3,'Width of a volley or scatter. Zero keeps every shot on the same line.'],
  shotDamage:['Damage ×',.25,4,'Changes impact damage before armour and defences. A pure push stays nonlethal.'],
  shotZoom:['Aim field of view ×',.5,1.4,'Smaller values zoom in further. A final field of view at half the normal angle or less gives a scope.']
};
const customFans=new Set(['realm_frost_staff','tide_blunderbuss','stomp_megaphone']);
const enabled=p=>p.props?.tuneShots===true;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const value=(v,lo,hi)=>Number.isFinite(v)?clamp(v,lo,hi):1;

export function rangedFields(rec){
  if(rec?.kind!=='ranged')return {};
  const out={tuneShots:{type:'bool',label:'Tune weapon',default:false,
    tip:'Replace this weapon’s adjustments when collected. A plain stand adds rounds and keeps any earlier tuning. Multipliers combine with the game balance.'}};
  for(const [k,[label,min,max,tip]] of Object.entries(controls)){
    if(k==='shotCapacity'&&!Number.isFinite(rec.ammo))continue;
    if((k==='shotClip'||k==='shotReload')&&!rec.clip)continue;
    if(k==='shotSpread'&&!rec.spread&&!customFans.has(rec.id))continue;
    out[k]={type:'number',label,default:1,min,max,step:.05,hard:[min,max],showIf:enabled,tip};
  }
  return out;
}

export function shotSettings(props){
  if(props?.tuneShots!==true)return;
  const out={tuneShots:true};
  for(const [k,[,lo,hi]] of Object.entries(controls)){
    const v=value(props[k],lo,hi);
    if(v!==1)out[k]=v;
  }
  return out;
}

export function rangedRecord(base,balance,tune){
  if(!base||base.kind!=='ranged'||(!balance&&!tune))return base;
  const t=shotSettings(tune);
  const product=(name,key,lo,hi)=>value(balance?.[name],lo,hi)*(t?.[key]??1);
  const rec={...base};
  if(Number.isFinite(base.ammo)&&base.ammo>0)
    rec.ammo=Math.max(1,Math.round(base.ammo*product('reserve','shotCapacity',.25,4)));
  if(base.clip>0)rec.clip=Math.max(1,Math.round(base.clip*product('mag','shotClip',.25,4)));
  rec.reload=base.reload*product('time','shotReload',.2,3);
  rec.fireRate=base.fireRate*product('rate','shotRate',.25,3);
  rec.spreadScale=product('spread','shotSpread',0,3);
  rec.shotScale=product('shot','shotDamage',.25,4);
  rec.spread=Math.min(150,base.spread*rec.spreadScale);
  if(t?.shotZoom)rec.zoom=clamp((base.zoom||.72)*t.shotZoom,.2,1);
  return rec;
}

// A nonstandard weapon chooses its own projectile, sound, resource and
// action timing. Its ray and multipliers still follow the equipped weapon.
// Outside first person, retain shoulder convergence and native muzzle offsets.
export function weaponShot(ctx,p,from,dir,across=0,lift=0){
  const shot=ctx.firstPerson?.shot?.(p,across,lift);
  if(shot)return shot;
  const rec=ctx.equipment?.activeRec;
  if(across||lift){
    const width=rec?.spreadScale??1,yaw=Math.atan2(dir.x,dir.z)+across*width;
    dir=dir.clone().set(Math.sin(yaw),dir.y+lift*width,Math.cos(yaw));
  }
  return {from,dir,owner:p,damageMul:rec?.shotScale??1};
}
