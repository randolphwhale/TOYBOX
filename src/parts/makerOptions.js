import scalable22 from './scalable22.json' with {type:'json'};
const scalableMechanisms=new Set(scalable22);
import {terrainRuns} from './terrainRuns.js';
import {installSizes} from './sizes.js';
import {planetOptions,plainGravity} from './planetOptions.js';
import {kartOnlySetting} from './kartOnlySetting.js';
import directClockActors from './clockActors.json' with {type:'json'};
const clockActors=new Set(directClockActors);
import buildings from './scaleArchitecture.json' with {type:'json'};
import actors from './contactActors.json' with {type:'json'};
const bodyContacts=new Set(actors);
const nonSolidLand=new Set(["bush", "land_bush", "meadow_clover_patch", "meadow_reed_clump", "star_glow_lichen", "star_comet_tail", "star_nebula_card", "star_gas_giant", "realm_chandelier", "realm_bone_pile", "tide_kelp", "tide_sunken_hull", "tide_mast_bridge", "gloom_glow_shrooms", "gloom_portrait", "gloom_rug", "gloom_mist_pool", "gloom_cobweb_corner", "fern_giant_fern", "fern_glow_mushrooms", "fern_horsetail_reeds", "fern_amber_crystals", "champ_court_lines", "fold_w4_quilled_flower", "fold_w4_backdrop", "cloud_propeller_nacelle", "cloud_rudder_fin", "cloud_figurehead", "cloud_telescope", "cloud_sky_lantern", "cloud_windsock", "cloud_cloud_sheep", "cloud_signal_flag_line"]);
import items from './collectibleIds.json' with {type:'json'};
const pickups=new Set(items),architecture=new Set(buildings);
import {pickupFields} from '../systems/tuning.js';
// Apply in the registry so lazy and eager packs share the same authoring and play behaviour.
import {number} from '../systems/tuning.js';
const prepared=new WeakSet(),finishes=new WeakMap();
const tones={lagoon:0x3fbfce,orchard:0xb0d557,sherbet:0xff8667,glacier:0xbbeaff,lilac:0xad85ff,midnight:0x31477f,honey:0xffc238,rose:0xff88be};
const select=(label,options,tip)=>({type:'select',label,default:options[0],options,tip});
function finish(m,tone){
 if(!m?.color||m.transparent||m.isShaderMaterial)return m;
 let store=finishes.get(m);if(!store)finishes.set(m,store=new Map());
 if(store.has(tone))return store.get(tone);
 const copy=m.clone(),c=m.color;
 // Keep shadows, eyes and drawn outlines dark. Keep the original procedural maps.
 const light=.21*c.r+.72*c.g+.07*c.b;
 if(m.userData.mapColor)copy.color.setHex(tones[tone]).lerp(c.clone().set(0xffffff),.35).multiply(c); // this colour stands in for a texture: tint it as the texture beside it is tinted
 else copy.color.setHex(tones[tone]).multiplyScalar(Math.sqrt(light)).lerp(c,.35);
 store.set(tone,copy);return copy;
}
const openTerrain=new Set(["oneway_platform", "vw_ledge", "meadow_vine_curtain", "star_truss_beam", "gulch_mine_scaffold", "volt_catwalk", "volt_scaffold_bay", "crumb_shelf", "frost_ice_ledge", "frost_rope_bridge", "fold_paper_cloud", "stomp_construction_scaffold", "cloud_cloud_shelf", "cloud_rope_ladder"]);
export function makerOptions(d){
 if(Object.getOwnPropertyDescriptor(d,'stub')?.value||d.hidden||prepared.has(d))return;
 prepared.add(d);
 const ground=d.category==='land'&&!d.create&&d.colliders&&!nonSolidLand.has(d.id);
 const enemy=d.category==='enemies'&&d.create;
 const mechanics=d.category==='contraptions'&&d.create;
 const decorated=ground||d.homeFurniture||d.vehicleId||d.spellId||d.weaponId||d.category==='mounts'||d.category==='land';
 const more={};
 if(scalableMechanisms.has(d.id)){d.scaleMode='uniform';d.scaleLimits=[['star_blast_doors','frost_sauna_hut'].includes(d.id)?.8:.5,4]}
 if(architecture.has(d.id)){d.scaleMode='uniform';d.scaleLimits=[.5,3]}
 if(/^stable_(saddle|tint)_/.test(d.id)){
    Object.assign(more,pickupFields());d.scaleMode='uniform';d.scaleLimits=[.35,5];
 }
 if(pickups.has(d.id)){
   Object.assign(more,pickupFields());d.scaleMode='uniform';d.scaleLimits=[.25,12];
   if(d.id==='coin'||d.id==='big_coin')more.worth=number('Coin value',d.id==='coin'?1:10,1,999,1);
   if(d.id==='heart')more.healing=number('Restore hearts',1,1,99,1);
 }
 if(decorated&&d.buildMesh){
  more.paletteWash=select('Colour wash',['original',...Object.keys(tones)],'Tint this model while retaining its texture and shading.');
  if(d.hideWash)more.paletteWash.hidden=true; // its colours are in Appearance; a tint from an older level stays
  const build=d.buildMesh;
  d.buildMesh=function(part,...args){
    const root=build.call(this,part,...args),tone=part?.props?.paletteWash;
    if(Object.hasOwn(tones,tone))root?.traverse?.(o=>{
      if(o.isMesh&&o.material)o.material=Array.isArray(o.material)?o.material.map(m=>finish(m,tone)):finish(o.material,tone);
    });
    return root;
  };
 }
 if(ground){
  more.footing=select('Surface',['original','ice','spring','moving belt'],'Change how Lad and free-driving karts move on the surface.');
  more.launchSpeed={...number('Bounce speed',18,4,32,.5,'Upward launch speed when landing on a spring surface.'),showIf:p=>p.props?.footing==='spring'};
  more.beltSpeed={...number('Belt speed',6,-24,24,.5,'Moves along the local forward axis. Use a negative speed for reverse.'),showIf:p=>p.props?.footing==='moving belt'};
  more.passage=select('Passage',['original','one way',{value:'scenery',label:'False (walk through)'}],'One way supports landings from above. False looks solid but lets the player walk through, and never reveals itself. For false terrain that reveals the path, use Terrain collision under Appearance.');
  // What a kart drives on follows from what the piece is, so this is no choice any more (w, 25 December 2026). Levels that chose one keep it
  more.kartGrip={...select('Kart surface',['automatic','tarmac','grass','sand','mud','ice','tar','rubber'],'Free driving only. Authored racetracks use their own surfaces.'),hidden:true};
 }
 if((enemy||mechanics)&&!d.id.startsWith('gravity_')&&!d.noTempo){
  more.playRate=number(enemy?'Enemy tempo ×':'Mechanism tempo ×',1,.25,2,.05,'Changes the local update clock. Music, signals and level timers keep their normal time.');
  more.startDelay=number('Start delay (s)',0,0,120,.25,'Hold the starting pose before the first update. Solids remain in place.');
  more.wakeRange=number('Start within (m)',0,0,150,1,'Zero starts immediately. Otherwise the delay begins when Lad first approaches.');
 }
 if(enemy&&clockActors.has(d.id)){
   if(!bodyContacts.has(d.id))more.hitPolicy=select('Defeat rule',['original','ground pound only','explosions only','star only'],'Restricts attacks against this pattern. Structural enemies keep their built-in protection.');
   more.damageMultiplier=number('Attack damage ×',1,0,3,.5,'Direct enemy attacks only. Zero is useful for practice. Separate hazards and projectiles keep their own damage.');
   more.defeatSignal={type:'channel',default:'',label:'On defeat',tip:'Turn on this channel when the enemy is defeated.'};
 }
 if(enemy && bodyContacts.has(d.id)){
  more.touchDamage=number('Contact damage',-1,-1,8,1,'−1 keeps the original contact damage. Special attacks are separate.');
  more.contactSignal={type:'channel',label:'On contact',default:'',tip:'Send a signal when Lad or a kart first touches the body.'};
  more.hitRule=select('Accepted hits',['original','from above','ground pound','spin','explosion'],'Filters incoming attacks before normal enemy defences. Star power bypasses the filter and shield.');
  more.shieldHits=number('Shield rings',0,0,8,1,'Each accepted hit removes a ring. After the last ring the next attack reaches the enemy. Rings return on level load.');
  more.breakSignal={type:'text',label:'Shield breaks → ON',tip:'Turn on this channel when the shield absorbs its final hit.',default:'',showIf:p=>p.props?.shieldHits>0};
  more.contactRule=select('Body contact',['original','harmless','stompable','springboard','armoured'],'For ordinary enemies. Landing on stompable enemies delivers a spin hit. Springboards launch Lad without taking a hit. Attacks keep their own rules.');
  more.stompLift={...number('Stomp rebound',12,4,30,.5,'Upward speed after bouncing off this enemy.'),showIf:p=>['stompable','springboard'].includes(p.props?.contactRule)};
  more.armourDamage={...number('Armour damage',1,1,5,1,'Damage dealt when Lad touches the armoured body.'),showIf:p=>p.props?.contactRule==='armoured'};
 }
 if(ground)terrainRuns(d,more);
 if(ground)planetOptions(d,more);
 if(ground&&!openTerrain.has(d.id)&&!plainGravity.has(d.id)){
  const enabled=p=>!!p.props?.wrapGravity;
  more.wrapGravity={type:'bool',label:'Gravity follows terrain',default:false,tip:'Use the solid collision surface as a planet. Best on thick, stationary pieces. Thin sheets and one-way platforms need solid backing.',showIf:p=>!p.props?.surfaceMoon&&!p.props?.radial&&(!d.planetKind||!!p.props?.wrapGravity)};
  const fields={
   wrapGroup:{type:'text',label:'Gravity island',default:'',tip:'Use the same name to join touching or overlapping pieces. Match pull and activation settings.'},
   wrapEase:number('Edge smoothing (m)',1.05,.15,1.5,.05,'Distance over which gravity turns near a corner. Use less on narrow ledges.'),
   wrapReach:number('Field reach (m)',8,1,100,.5,'How far from the solid surface the field can catch a jump or a passing actor.'),
   wrapPull:number('Surface pull ×',1,.25,3,.05,'More pull brings jumps back to the surface sooner. One keeps normal gravity strength.'),
   wrapEnemies:{type:'bool',label:'Turn enemies too',default:false,tip:'Let enemies walk around this surface. Match this setting across a gravity island.'},
   wrapKartOnly:{...kartOnlySetting,tip:kartOnlySetting.tip+' Match this setting across a gravity island.'},
   wrapShots:number('Shot curvature',1,0,3,.1,'Bend shots toward the surface. Zero sends shots straight across the field.'),
   wrapPriority:number('Field priority',0,-20,20,1,'Where fields overlap, the higher priority wins.'),
   wrapEnable:{type:'channel',label:'Activate while ON',default:'',tip:'Leave blank for constant pull, or power this field with a channel.'},
   wrapEntered:{type:'channel',label:'On capture',default:'',tip:'Pulse when the player enters this field. Crossing a seam on the same island does not pulse again.'}
  };
  for(const [key,spec] of Object.entries(fields))more[key]={...spec,showIf:enabled};
 }

 if(Object.keys(more).length)d.props={...more,...d.props};
 installSizes(d);
}
export function terrainOptions(part,descs){
 const p=part.props;
 if(!p||!descs?.length)return descs;
 const floor=p.footing,grip=p.kartGrip,pass=p.passage;
 if((!floor||floor==='original')&&(!grip||grip==='automatic')&&(!pass||pass==='original'))return descs;
 const bound=(v,d,lo,hi)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d;
 const out=[];
 for(const c of descs){
  if(!c?.flags?.solid){out.push(c);continue}
  if(pass==='scenery')continue;
  const flags={...c.flags};
  if(pass==='one way')flags.oneWay=true;
  if(floor&&floor!=='original'){
    delete flags.bouncy;delete flags.ice;delete flags.conveyor;
    if(floor==='spring')flags.bouncy=bound(p.launchSpeed,18,4,32);
    if(floor==='ice')flags.ice=true;
    if(floor==='moving belt')flags.conveyor=[0,bound(p.beltSpeed,6,-24,24)];
    flags.makerFloor=floor;
  }
  if(grip&&grip!=='automatic')flags.kartGrip=grip;
  out.push({...c,flags});
 }
 return out;
}
export function setMakerClock(e,def,p){
 if(!def.props?.playRate||!p)return;
 const rate=Number.isFinite(p.playRate)?Math.min(2,Math.max(.25,p.playRate)):1;
 const delay=Number.isFinite(p.startDelay)?Math.min(120,Math.max(0,p.startDelay)):0;
 const range=Number.isFinite(p.wakeRange)?Math.min(150,Math.max(0,p.wakeRange)):0;
 if(rate!==1||delay||range)e.makerClock={rate,delay,range2:range*range};
 if(def.props.damageMultiplier&&clockActors.has(def.id)&&e.isEnemy){
   const allow={'ground pound only':'pound','explosions only':'explosion','star only':'star'}[p.hitPolicy];
   if(allow&&typeof e.onHit==='function'){
     const original=e.onHit;
     e.onHit=function(hit,...args){
       if(hit?.kind==='star'||hit?.kind===allow)return original.call(this,hit,...args);
       this.sfx?.('clang');return false;
     }
   }
   if(Number.isFinite(p.damageMultiplier)&&p.damageMultiplier!==1){
     const multiplier=Math.min(3,Math.max(0,p.damageMultiplier)),hurt=e.hurtPlayer;
     e.hurtPlayer=function(n=1,...args){
       return multiplier>0&&hurt.call(this,Math.max(1,Math.round(n*multiplier)),...args);
     }
   }
   if(p.defeatSignal){
     const onDeath=e.onDeath;
     e.onDeath=function(...args){onDeath?.apply(this,args);this.ctx.signals.set(p.defeatSignal,true)};
   }
 }
 if(def.props.contactRule&&e.isActor){
   guardActor(e,p);
   if(Number.isFinite(p.touchDamage)&&p.touchDamage>=0)e.contactDamage=Math.min(8,Math.round(p.touchDamage));
   if(p.contactSignal)e.contactSignal=p.contactSignal;
   if(p.contactRule==='harmless'){e.contactDamage=0;e.noContact=true}
   if(['stompable','springboard','armoured'].includes(p.contactRule)){
     e.makerLanding=p.contactRule;
     e.stompLift=Math.max(4,Math.min(30,Number(p.stompLift)||12));
     e.armourDamage=Math.round(Math.max(1,Math.min(5,Number(p.armourDamage)||1)));
   }
 }
}

// An optional outer guard. Once it is gone the actor handles incoming hits
// itself. Preserve native deflection, damage and scripted boss behaviour.
function guardActor(e,p){
 const rule=p.hitRule||'original';
 let left=Math.max(0,Math.min(8,Math.round(+p.shieldHits||0)));
 if((!left&&rule==='original')||typeof e.onHit!=='function')return;
 const ctx=e.ctx,original=e.onHit;
 const rings=[],height=(e.body?.height||1.4)/(e.scale?.y||1),radius=(e.body?.radius||.5)/(e.scale?.x||1)+.18;
 for(let i=0;i<left;i++){
   const r=ctx.kit.torus(radius,.035,i%2?0xd4f5ff:0x3bdde8);
   r.geometry.translate(0,-radius-.035,0);r.userData.noBatch=true;r.rotation.x=Math.PI/2;r.position.y=height*.4+i*.095;
   e.object3D.add(r);rings.push(r);
 }
 let last=-Infinity;
 e.onHit=function(hit,...args){
   if(this.dead||this.dying||this.inactive||this.alive===false)return false;
   const kind=hit?.kind;
   const accepted=rule==='original'||rule==='from above'&&(hit?.landing||kind==='stomp'||kind==='pound')||
     rule==='ground pound'&&kind==='pound'||rule==='spin'&&kind==='spin'&&!hit?.landing||
     rule==='explosion'&&kind==='explosion';
   if(!kind||kind==='star')return original.call(this,hit,...args);
   const t=ctx.time||0;
   if(t-last<.25)return false;
   if(accepted&&!left)return original.call(this,hit,...args);
   last=t;
   if(accepted){
     left--;rings.pop().visible=false;
     if(!left&&p.breakSignal)ctx.signals.set(p.breakSignal,true);
   }
   ctx.audio?.play?.(accepted?'kick':'clang',{pos:this.pos});
   ctx.particles?.burst?.('sparkle',this.pos,{count:accepted?9:4,color:accepted?0x3bdde8:0xffcf62});
   return false;
 };
}
