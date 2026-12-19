import { LevelBuilder } from '../_shared/build.js';

export const drivers=[
  ['Pip','','middle'],['Baker','npc_meadow_baker','middle'],['Cadet','npc_star_cadet','feather'],
  ['Smith','npc_realm_smith','hefty'],['Captain','npc_tide_captain','hefty'],['Sheriff','npc_gulch_sheriff','middle'],
  ['Witch','npc_gloom_witch','feather'],['Moa','npc_fern_moa','middle'],['Hacker','npc_volt_hacker','feather'],
  ['Coach','npc_champ_coach','hefty'],['Morsel','crumb_little_morsel','feather'],['Pippa','npc_frost_pippa','middle'],
  ['Vellum','fold_lady_vellum','middle'],['Trader','dune_npc_caravan_trader','hefty'],['Benny','stomp_npc_benny','hefty'],
  ['Gus','carni_npc_gus','middle'],['Wrenna','cloud_npc_wrenna','feather'],
];

export function paddock(worlds) {
  const b=new LevelBuilder('Pit Lane',{sky:'sunset',kits:{kart:true}});
  b.start([0,1.1,-3]);
  b.add('ground_slab',[0,0,0],{scale:[16,1,13]});
  b.add('terrain_ribbon',[0,1,0],{props:{name:'Shakedown',profile:'track',preset:'custom',closed:true,width:11,thick:.4,autoBank:6,smooth:true,
    pts:[[-45,0,0],[-40,1,25],[-18,0,34],[18,0,34],[40,1,25],[45,0,0],[40,1,-25],[18,0,-34],[-18,0,-34],[-40,1,-25]]}});
  b.add('kart_racer',[-9,1.1,-6],{yaw:270});
  b.add('garage_bay',[-19,1,-6],{yaw:90});
  b.add('garage_paint_ocean',[-16,1,-12]);b.add('garage_wheels_flame',[-22,1,-12]);
  b.add('kart_coin_line',[0,1.5,34],{yaw:90,props:{count:7,spacing:3}});
  b.add('kart_item_row',[0,1.5,-34],{props:{count:3,spacing:3}});
  b.sign('Test your kart on the outside loop. Cup doors start a Grand Prix. Leave through the pause menu to switch drivers.',[4,1,-3],{yaw:180});
  b.sign('Build a track in Make. Start with a grid, snap turns to the sockets and close the loop. Try the kart lesson at Maker School.',[18,1,-7],{yaw:270});
  worlds.forEach((w,i)=>{
    const x=(i-2.5)*8;
    b.door(w.levels[0],[x,1,12],{label:w.name,yaw:180});
    b.add('kart_podium',[x,1,20],{yaw:180,props:{$cup:w.name}});
  });
  b.note('Keep the gates inside the practice circuit so racers never run through a door.',[0,2,12]);
  b.note('A free drive works without a controller. The kart still gets item boxes, coins and boosts.',[-10,2,-6]);
  return b.level();
}
