import { LevelBuilder } from '../_shared/build.js';
import { showcaseLevel } from '../_shared/showcase.js';

// One brief per round. Clean laps are solo, attack missions put the required
// tools in the driver's hands even on courses without mystery boxes.
export const briefs = [
  ['Launch day','boost',1,8], ['Unbroken line','clean',0,1], ['Short fuse','fire',2,6], ['Beach slalom','gates',4,1],
  ['Loop licence','tow',0,1], ['Wind chaser','sparks',2,5], ['Seconds please','hit',1,6], ['Home crowd','rank',0,3],
  ['Gulch express','gates',6,1], ['No shortcuts','tow',0,4], ['Dry powder','unused',0,5], ['Rolling boil','sparks',3,4],
  ['Lights out','clean',0,1], ['Paper targets','hit',2,6], ['Sun streak','boost',1,4], ['Castle siege','fire',3,3],
  ['Empty pockets','unused',0,3], ['Orbital run','gates',8,1], ['Cold start','tow',0,2], ['Polar lights','sparks',4,3],
  ['Boulevard brawl','hit',2,3], ['Centre ring','clean',0,1], ['Clear skies','unused',0,1], ['Bell ringer','gates',10,1],
];
export function mission(i) {
  const [title,kind,count,place]=briefs[i];
  const text={boost:'Get a rocket start',clean:'Complete a lap without drifting',fire:'Use '+count+' items',gates:'Drive through '+count+' gold hoops',
    tow:'Finish without a rescue',sparks:'Charge '+count+' separate spark drifts',hit:'Land '+count+' item hit'+(count===1?'':'s'),rank:'Race without items',unused:'Use no items'}[kind];
  const solo=kind==='gates'||kind==='clean'||(kind==='tow'&&place===1);
  const goal=solo||place===8?'':place===1?' and win':' and finish in the top '+place;
  return {title,kind,count,place,solo,text:text+goal};
}

function arena(name,mode,sky) {
  const b = new LevelBuilder(name,{sky,kits:{kart:true}});
  b.start([0,1.1,-17]);
  b.add('ground_slab',[0,0,0],{scale:[10,1,10]});
  b.add('kart_battle_controller',[0,1,0],{props:{mode,trackName:name,racers:8,time:90,intro:false,autoStart:true}});
  const coins=mode==='coins', tag=mode==='tag', paint=coins?'#ffb322':tag?'#7355dc':'#f45178';
  const post=(x,z,w,d,yaw,color=paint)=>b.add('block',[x,1,z],{scale:[w,1.8,d],yaw,props:{color}});
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2, x=Math.sin(a), z=Math.cos(a);
    for(let j=-4;j<=4;j++) post(36*x+8*j*z,36*z-8*j*x,8,1,i*90,j%2?paint:'#ffefd6');
    b.add('kart_grandstand',[38*x,1,38*z],{yaw:180+i*90});
    if(coins) {
      post(20*x,20*z,11,2,i*90+35);
      for (const r of [7,26]) b.add('kart_coin_line',[r*x,1,r*z],{yaw:90+i*90,props:{count:5,spacing:2}});
    } else if(tag) {
      post(x*21,z*21,22,2,i*90+18);
      post(x*7-z*7,z*7+x*7,3,3,45);
    } else {
      for (const r of [7,22]) post(x*r,z*r,5,5,45);
    }
    for (const s of [-1,1]) b.add('kart_item_box',[x*18+z*s*13,1,z*18-x*s*13]);
  }
  if(coins)b.ring('kart_coin',[0,1,0],32,24);
  else b.ring('kart_item_box',[0,1,0],29,8);
  b.note('The grid forms a ring around the controller. Leave the thirteen metre line clear.',[0,2,0]);
  b.note('The outside blocks close the arena. Leave a lane around the inside barriers for passing.',[0,2,36]);
  return b.level();
}
export async function arenas(){
  const bowl=await showcaseLevel('Kart Battle: Bumper Bowl');
  const ctrl=bowl.parts.find(p=>p.type==='kart_battle_controller');
  ctrl.pos=[0,1,0]; Object.assign(ctrl.props,{time:90,intro:false,autoStart:true});
  bowl.parts.find(p=>p.type==='start').pos=[0,1.1,-17];
  bowl.name='Bumper Bowl';
  return [bowl,arena('Honeycomb Mint','coins','sunset'),arena('Rose Plaza','balloon','day'),arena('Midnight Tag','tag','night')];
}
