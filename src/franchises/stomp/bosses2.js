// stomp Boss Builder fights (bossCoreDef from src/parts/kit_combat.js, an app-chunk file: not a pack). Sub-file of the franchise index.
//   Gridlock            mini-boss, Machine Tender: a traffic jam that stood up. Invulnerable while its signal-box generators blink
//   Professor Minim     mini-boss, Shell Game: the shrink-ray scientist splits into pocket copies; light (or a stomp) finds the real one
//   Mega Mungo          boss, Climb the Giant: a wind-up toy gorilla the size of a tower block; its key is on top
// Meshes are built at body size 1 and scaled by the part's Size prop (BossCore's body is 0.55 x 1.15 x size).
import { bossCoreDef } from '../../parts/kit_combat.js';
import { coneHopper } from './enemies.js';
import { C, S, ball, cylC, coneC, torusC, at, truckMesh, windows } from './models.js';

const sz = (part) => Math.max(1, Math.min(4, +(part?.props?.size ?? 2)));

function gridlockMesh(part,kit,color){
  const s=sz(part),r=S(kit).rigBase(1.15*s),I=kit.group();
  I.scale.setScalar(s);r.inner.add(I);
  const cars=[C.red,C.lemon,C.sky,C.mint],legs=[],arms=[];
  for(const side of [-1,1]){
    const leg=at(kit.group(),.219*side,0);
    for(let i=0;i<2;i++){
      const car=at(kit.group(),0,i*.193,0,0,i*.3*side);
      car.add(at(kit.roundedBox(.344,.148,.5,.048,cars[i+(side>0?2:0)]),0,.041));
      car.add(at(kit.roundedBox(.266,.085,.28,.024,C.glass),0,.142,-.021));
      for(const z of [-.148,.148])car.add(at(cylC(kit,.064,.064,.365,C.ink,9),0,.064,z,0,0,Math.PI/2));
      for(const x of [-.113,.113])car.add(at(kit.box(.064,.036,.024,C.cream),x,.099,.251));
      leg.add(car);
    }
    I.add(leg);legs.push({leg,side});
    const arm=at(kit.group(),.388*side,.757,0);
    arm.name=side<0?'armL':'armR';
    arm.add(ball(kit,.101,C.ink));
    if(side<0){
      const truck=truckMesh(kit,.29,C.orange);
      truck.rotation.x=Math.PI/2;truck.position.set(-.054,-.142,-.159);
      arm.add(truck);
    }else{
      arm.add(at(kit.roundedBox(.212,.39,.226,.045,C.lemon),.04,-.323));
      arm.add(at(kit.box(.222,.059,.23,C.ink),.04,-.203));
      arm.add(at(kit.box(.127,.106,.03,C.glass),.04,-.092,.115));
    }
    I.add(arm);arms.push({arm,side});
  }
  I.add(at(kit.roundedBox(.62,.46,.419,.074,color??C.hazard),0,.399));
  I.add(at(kit.box(.627,.062,.428,C.ink),0,.496));
  // Bus windows and a bumper face forward, clear of the two buildings on its shoulders.
  I.add(at(windows(kit,.699,1.136,.209,2,3,C.glass,.585,.29),0,0,0));
  for(const x of [-.18,.18])I.add(at(kit.box(.12,.06,.042,C.cream),x,.469,.207));
  I.add(at(kit.roundedBox(.25,.391,.202,.041,C.ink),0,.826));
  const lights=[0xff3b3b,0xffc61a,0x45e06a].map((c,i)=>{
    const bulb=at(ball(kit,.052,c,{emissive:c,emissiveIntensity:i?.1:1}),0,1.134-i*.114,.099);
    I.add(bulb);return bulb;
  });
  I.add(at(kit.box(.251,.024,.126,C.ink),0,1.184,.117));
  I.add(at(coneC(kit,.072,.148,C.orange,9),.037,1.266,0,0,0,-.283));
  r.root.userData.poseBoss=({speed,step,wind,strike,charge,open},e)=>{
    for(const {leg,side} of legs){
      leg.position.y=.081*speed*Math.max(0,side*Math.sin(step));
      leg.position.z=.105*speed*side*Math.cos(step);
    }
    for(const {arm,side} of arms){
      arm.rotation.x=charge?-1.31:side*.48*speed*Math.sin(step)-.33*wind-.73*strike;
      arm.rotation.z=side*(.116+.63*wind-.188*open);
    }
    const protectedBody=e.gens?.some(x=>x.alive!==false&&!x.dead&&!x.dying);
    const active=!protectedBody||open>.5?2:wind>0?1:0;
    for(let i=0;i<3;i++){
      const lit=i===active;
      lights[i].scale.setScalar(lit?1.1:.76);
      lights[i].material.emissiveIntensity=lit?1.1:.04;
    }
  };
  return r.root;
}
function hopper(kit,role){
  if(role==='support'){
    const model=kit.group();
    model.add(kit.roundedBox(.651,.121,.554,.052,C.ink));
    model.add(at(kit.roundedBox(.495,.804,.391,.078,C.hazard),0,.11));
    const lamp=at(ball(kit,.143,C.red,{emissive:C.red,emissiveIntensity:.946}),0,.642,.19);
    model.add(lamp);
    model.add(at(kit.box(.382,.127,.032,C.ink),0,.274,.202));
    model.userData.poseBoss=({clock,wind})=>{
      lamp.material.emissiveIntensity=.576+.428*Math.cos(clock*8)+wind;
    };
    return model;
  }
  if(role!=='fodder')return;
  const model=coneHopper.buildMesh({},kit),base=model.userData.rig.inner;
  const height=base.position.y;
  model.userData.poseBoss=({speed,step,wind,strike})=>{
    base.position.y=height+.14*speed*Math.abs(Math.sin(step));
    base.rotation.x=.26*strike-.23*wind;
  };
  return model;
}

function minimMesh(part,kit,color){
  const s=sz(part),r=S(kit).rigBase(1.15*s),I=kit.group();
  I.scale.setScalar(s);r.inner.add(I);
  const beam=color??C.beamP;
  I.add(at(cylC(kit,.5,.4,.105,C.steel,22),0,.15));
  I.add(at(torusC(kit,.5,.039,beam),0,.2,0,Math.PI/2));
  const dish=kit.group();I.add(dish);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    dish.add(at(ball(kit,.042,C.beam,{emissive:C.beam}),Math.cos(a)*.435,.103,Math.sin(a)*.435));
  }
  for(const x of [-.113,.113])I.add(at(kit.blob(.114,C.ink,undefined,.633,.68,1),x,.175,.03));
  I.add(at(kit.blob(.207,C.white,undefined,1,1.158,1),0,.273));
  I.add(at(kit.box(.066,.208,.037,beam),0,.451,.182));
  const head=at(kit.group(),0,.806);
  head.add(ball(kit,.196,C.peach));
  head.add(at(kit.blob(.153,C.white,undefined,1.4,.69,1.2),0,.086,-.053));
  head.add(at(kit.box(.156,.018,.014,C.ink),0,.031,.183));
  for(const side of [-1,1]){
    head.add(at(torusC(kit,.064,.014,C.ink,undefined,12),side*.079,.031,.182));
    const lens=at(ball(kit,.057,C.glass,{emissive:C.glass,emissiveIntensity:.4}),side*.079,.031,.185);
    lens.scale.z=.4;head.add(lens);
    head.add(at(ball(kit,.019,C.ink),side*.067,.032,.208));
    head.add(at(coneC(kit,.065,.155,C.white,7),side*.179,.116,-.026,0,0,-side*.732));
    I.add(at(ball(kit,.095,C.white),side*.187,.532,.036));
  }
  head.add(at(ball(kit,.04,C.peach),0,-.032,.203));
  I.add(head);
  const ray=at(kit.group(),.24,.534,.127);
  ray.name='ray';
  ray.add(at(cylC(kit,.054,.051,.316,C.purple,10),0,0,0,Math.PI/2));
  ray.add(at(coneC(kit,.085,.122,beam,10),0,0,.2,Math.PI/2));
  const light=at(ball(kit,.039,beam,{emissive:beam,emissiveIntensity:1.2}),0,0,.28);
  ray.add(light);I.add(ray);
  r.root.userData.poseBoss=({t,wind,strike,open,copy})=>{
    I.position.y=s*(.045*Math.sin(t*3.9)-.022*open);
    dish.rotation.y=t*(copy?-2.5:2.5);
    ray.rotation.x=.154+.514*open-.243*wind-.521*strike;
    light.scale.setScalar(1+1.31*wind);
    head.rotation.z=.091*Math.sin(t*2)+.34*open;
  };
  return r.root;
}

function mungoMesh(part,kit,color){
  const s=sz(part),r=S(kit).rigBase(1.15*s),I=kit.group();
  I.scale.setScalar(s);r.inner.add(I);
  const fur=color??0x7a5a8a,face=0xf2c9a0,dark=0x4a3358;
  const legs=[],arms=[];
  for(const side of [-1,1]){
    const leg=at(kit.group(),.172*side,0);
    leg.add(at(kit.blob(.14,fur,undefined,1,1.4,1),0,.051));
    leg.add(at(kit.roundedBox(.219,.095,.272,.034,dark),0,0,.055));
    legs.push({leg,side});I.add(leg);
    const arm=at(kit.group(),.362*side,.671);
    arm.name=side<0?'armL':'armR';
    arm.add(ball(kit,.13,fur));
    arm.add(at(cylC(kit,.095,.128,.519,fur,10),0,-.259));
    arm.add(at(ball(kit,.132,dark),0,-.517));
    arm.add(at(cylC(kit,.128,.132,.049,C.red,12),0,-.376));
    arm.rotation.z=side*.198;I.add(arm);arms.push({arm,side});
  }
  I.add(at(kit.blob(.354,fur,undefined,1.1,1.03,.9),0,.197));
  I.add(at(kit.blob(.214,face,undefined,1.17,.94,.51),0,.327,.224));
  const head=at(kit.group(),0,.904,.065);
  I.add(head);
  head.add(ball(kit,.214,fur));
  for(const side of [-1,1]){
    head.add(at(ball(kit,.071,face),side*.211,.034));
    head.add(at(kit.box(.128,.034,.066,dark),side*.084,.105,.169,0,0,side*.235));
    head.add(at(ball(kit,.015,dark),side*.033,-.031,.29));
  }
  head.add(at(kit.blob(.131,face,undefined,1.22,.65,.805),0,-.151,.188));
  head.add(at(kit.eyes(.051,.075),0,.053,.199));
  const key=at(kit.group(),0,.65,-.352);
  key.name='key';
  key.add(at(cylC(kit,.036,.036,.205,C.gold,8),0,0,0,Math.PI/2));
  for(const side of [-1,1])key.add(at(torusC(kit,.071,.028,C.gold,{emissive:C.gold,emissiveIntensity:.3}),side*.093,0,-.104));
  I.add(key);
  const crown=at(kit.group(),0,.191);
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5;
    crown.add(at(coneC(kit,.046,.11,C.gold,6),Math.cos(a)*.113,.052,Math.sin(a)*.113));
  }
  crown.add(cylC(kit,.131,.127,.064,C.gold,12));
  crown.add(at(ball(kit,.036,C.red),0,.014,.132));head.add(crown);
  r.root.userData.poseBoss=({t,step,speed,wind,id,strike,open})=>{
    const slam=id==='slam_ring';
    for(const {leg,side} of legs)leg.position.y=.091*speed*Math.max(0,side*Math.sin(step));
    for(const {arm,side} of arms){
      // Bring both fists to the chest before a slam, then drop them.
      arm.rotation.order='ZXY';
      arm.rotation.z=side*(.2+.183*open+(slam?-1:1.25)*wind);
      arm.rotation.x=-.036-.45*speed*side*Math.sin(step)-(slam?1.29:.63)*wind-.28*strike;
    }
    head.rotation.x=.391*open-.185*wind+.143*strike;
    key.rotation.z=t*1.3+wind*3.14;
    crown.position.y=.191+.084*strike;
  };
  return r.root;
}
const T = (...t) => ['stomp', 'big stomp boulevard', ...t];
export const BOSSES2 = [
  bossCoreDef({ id: 'stomp_boss_gridlock', label: 'Gridlock (mini-boss)', name: 'Gridlock', subtitle: 'Switch off its signal boxes, then stomp the light on its head', franchise: 'stomp',
    pattern: 'machine_tender', modules: 'charge_lane,summon_adds,laser_grid', phases: 1, hp: 16, size: 2.4, color: C.hazard, arena: 16, tags: T('traffic', 'titan', 'mini-boss', 'miniboss', 'giant'), buildMesh: gridlockMesh, buildMinion:hopper,
    description: 'Mini-boss. A rush-hour jam that stood up: cars for legs, a bus for a body, a traffic light for a head. It honks down charge lanes, calls in Cone Hoppers and paints laser crossings. While its signal-box generators blink it cannot be hurt: smash them first.' }),
  bossCoreDef({ id: 'stomp_boss_minim', label: 'Professor Minim (mini-boss)', name: 'Professor Minim', subtitle: 'Which one is real? The real one casts a shadow', franchise: 'stomp',
    pattern: 'shell_game', modules: 'clone_split,homing_orb,burrow_erupt', phases: 1, hp: 12, size: 1.3, color: C.beamP, arena: 12, tags: T('scientist', 'tiny', 'shrink', 'mini-boss', 'miniboss'), buildMesh: minimMesh,
    description: 'Mini-boss. The pocket-sized inventor of the shrink ray hovers on a petri-dish saucer, splits into copies and fires homing shrink orbs (bat them back). Best fought tiny, in a dollhouse arena: light reveals the real one.' }),
  bossCoreDef({ id: 'stomp_boss_mega_mungo', label: 'Mega Mungo (boss)', name: 'Mega Mungo', subtitle: 'Climb the giant: stomp its crown', franchise: 'stomp',
    pattern: 'climb_giant', modules: 'slam_ring,ceiling_drop,floor_wave', phases: 3, hp: 34, size: 3.8, color: 0x7a5a8a, arena: 20, tier: 3, tags: T('ape', 'kaiju', 'giant', 'boss', 'climb', 'wind-up'), buildMesh: mungoMesh,
    description: 'Boss. A wind-up toy gorilla as tall as a tower block. Its chest-thump slams raise climbable pillars, rooftop rubble rains from above and floor waves ripple down the avenue. Climb up and stomp its stolen crown. Three phases.' }),
];
