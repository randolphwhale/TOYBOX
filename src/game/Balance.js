// Numeric overrides are sparse and belong to the project, never to shared definitions.
export const groups=[
 ['Movement',[['run','Running speed ×',1,.4,2,.05],['jump','Jump velocity ×',1,.5,1.8,.05]]],
 ['RPG progression',[['xp','XP earned ×',1,.1,5,.1],['curve','XP required ×',1,.1,5,.1],['points','Stat points per level',2,0,12,1],['skills','Skill points per level',1,0,6,1],['loot','Drop chance ×',1,0,5,.1]]],
 ['RPG difficulty',[['health','Enemy HP ×',1,.25,5,.05],['boss','Boss HP ×',1,.25,5,.05],['damage','Incoming damage ×',1,.25,4,.05]]],
 ['Ranged equipment',[['reserve','Pickup ammunition ×',1,.25,4,.05],['rate','Fire rate ×',1,.25,3,.05],['mag','Magazine size ×',1,.25,4,.05],['time','Reload duration ×',1,.2,3,.05],['spread','Shot spread ×',1,0,3,.05],['shot','Projectile damage ×',1,.25,4,.05]]],
 ['Shops and currency',[['price','Vendor prices ×',1,0,5,.05],['stock','Finite stock ×',1,.25,5,.25],['sparks','Sparks per coin',1,0,20,1]]],
 ['Magic',[['window','School pair window (seconds, 0 turns off)',3,0,15,.25],['mana','Mana cost ×',1,0,4,.05],['cool','Cooldown duration ×',1,.1,4,.05]]]
];
export function balance(src){
 const out={};
 for(const [,fields]of groups)for(const [id,,def,min,max,step]of fields){
  if(!Number.isFinite(src?.[id]))continue;
  const v=Math.max(min,Math.min(max,+(Math.round(src[id]/step)*step).toFixed(3)));
  if(v!==def)out[id]=v;
 }
 return out;
}
