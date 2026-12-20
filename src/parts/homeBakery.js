// Morning Crumb is a plain editable level. All the furniture here can be
// picked up in the editor before the room adopts it on the first visit.
import { buildHouseParts } from './homePlan.js';

function waltz(){
  const track=(voice,volume,phrases)=>({voice,volume,room:.16,notes:phrases.flatMap((phrase,pattern)=>
    phrase.map(([step,pitch,length=2,velocity=.88])=>({step,pitch,length,velocity,pattern})))});
  return {version:2,name:'First Batch',bpm:99,sig:3,order:[0,1,0,2],tracks:[
    track('epiano',.81,[
      [[0,4,4],[4,7,2],[7,9,1],[8,12,3],[12,11,2],[14,9,2],[16,7,5]],
      [[0,2,3],[4,5,2],[6,9,2],[8,12,3],[12,14,3],[16,11,6],[22,7,1]],
      [[0,5,3],[4,4,2],[6,2,2],[8,7,4],[12,0,10]],
    ]),
    track('harp',.49,[
      [[0,-12,5],[4,-5],[8,0],[12,-15,5],[16,-8],[20,-3]],
      [[0,-10,5],[4,-3],[8,2],[12,-17,5],[16,-10],[20,-5]],
      [[0,-17,5],[4,-10],[8,-5],[12,-12,7],[16,-5],[20,4]],
    ]),
  ]};
}
export function bakeryShowcase(){
  const name='Morning Crumb Bakery',group='Morning Crumb',anchor='baker',parts=[];
  const part=(type,x,y,z,props={},yaw=0,scale=1)=>
    ({type,pos:[x,y,z],rot:0,yaw,scale:Array.isArray(scale)?scale:[scale,scale,scale],props});
  const add=(...args)=>parts.push(part(...args));
  add('ground_slab',0,0,1,{},0,[3,1,3]);
  add('start',0,1.11,8.6,{},180);
  for(const z of [6,8,10,12])add('block',0,.08,z,{color:'#d6b893',pattern:'stone'},0,[1.35,1,1]);
  const foundation=part('home_house_bakery',0,1,0,{name,layout:'empty',doorLeaf:'swing',
    wall:'wall_cream',wall_back:'wall_gingham',floor:'floor_oak',furniture:'free',independent:true});
  parts.push(...buildHouseParts(foundation,anchor,group));
  const shell=(type,x,y,z,side='front',yaw=0,scale=1)=>add('home_build_'+type,x,y,z,{$group:group,$homeAnchor:anchor,$homeSide:side,style:'bakery'},yaw,scale);
  shell('sign',1.76,3.18,3.4);
  shell('porch',0,1,4);
  for(const x of [-1.94,1.94])shell('fence',x,1.2,4.22,'front',90,[.5,.72,1]);
  const f=(id,x,z,y=0,yaw=0,props={},scale=1)=>add('home_f_'+id,x,+(1.2+y).toFixed(4),z,{$group:group,...props},yaw,scale);
  // Left of the service aisle. The clock is on the papered back wall.
  f('base_stove',-3.2,-2.36);
  f('nook_shelf',-2.1,-2.56);
  f('base_lantern',-2.36,-2.56,1.8);
  f('base_candle',-1.84,-2.56,1.8);
  f('village_flour',-.78,-2.26);
  f('village_rack',.64,-2.26);
  f('nook_clock',0,-2.76,1.88);
  f('nook_art',-3.18,-2.77,1.48);
  f('village_pie',-2.83,0,0,0,{recipe:'cake'});
  f('village_loaf',-1.48,0,0,0,{recipe:'toast'});
  // A morning piano set, two places by the window and a bed for visitors.
  f('luxury_piano',2.53,-2.15,0,0,{song:'firstBatch',speaker:'local',speakerRange:10,autoplay:true,keyboard:true});
  f('nook_rug',2.26,.74,.004,0,{},1.4);
  f('clover_rug',2.51,.53,.008,0,{},.81);
  f('base_round_table',2.5,.53);
  f('nook_tlamp',2.5,.53,.75);
  f('nook_chair',1.39,.53,0,90);
  f('nook_chair',2.5,1.62,0,180);
  f('nook_plant',3.38,2.3);
  f('clover_rug',-2.4,1.91,.004,0,{},.85);
  f('everyday_cat_pet',-2.4,1.95);
  f('base_counter',-3.42,1.57,0,90);
  f('base_lantern',-3.42,1.57,.95,90,{lightMode:'after sunset'});
  f('clover_plant',-3.33,2.42);
  // A second outdoor table and flower beds make the shopfront a place
  // to pause, while keeping the centre path clear.
  add('signpost',-2.74,1,5.45,{title:'Morning Crumb',text:'There’s a pie every morning. Try the piano by the window, or move the furniture and make the room your own.'});
  add('home_f_base_picnic',4.62,1,6.32,{},-23);
  add('home_f_base_garden_bench',-5.78,1,4.8,{},31);
  for(const side of [-1,1]){
    add('home_f_base_lamp_post',side*2.12,1,7.15);
    for(const z of [-5.1,-1.8,2.51,8.5])add('tree',side*(z>4?9:7.45),1,z,{},0,z<0?1.38:.87);
    for(const z of [3.37,5.32,7.37])add('flowers',side*(z<4?4.42:6.94),1,z);
    for(let i=0;i<3;i++)add('bush',side*(4.79+i*1.45),1,9.35);
  }
  parts.forEach((p,i)=>{p.id='crumb'+i;});
  return {name,version:1,franchise:'meadow',parts,settings:{killY:-16,sky:'day',musicTrack:'meadow'},
    ext:{home:{v:1},editor:{groups:{[group]:{stick:true,color:'#c46e42'}}},songs:{firstBatch:waltz()}}};
}
