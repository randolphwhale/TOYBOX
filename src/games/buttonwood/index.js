// Buttonwood is plain maker data. Town goals live on the Home noticeboard.
import { LevelBuilder } from '../_shared/build.js';
export const meta = { id: 'tb-buttonwood', title: 'Buttonwood' };
const founders = [
  ['Pippa','clover','beehive','The bees do their best work near honey clover.'],
  ['Bramble','cabin','aquawall','See the empty tank? I let the big one go.'],
  ['Tock','brass','railway','Last train to the tea table! Mind the sugar cubes.'],
  ['Juniper','bunk9','hologlobe','Every light on my globe is a place I want to visit.'],
  ['Dash','club','hoop','My best streak is four. Can you shoot five?'],
  ['Marigold','studio','foldbed','It took seven folds to make this bed. One to put it away.'],
  ['Nimbus','cadet','telescope','I name clouds after the bugs I see at dusk.'],
  ['Wren','chalet','hearth','Bring fish and a crop to my stove for supper.'],
  ['Cobble','suite','sunmirror','My mirror remembers the warm sand of the beach.'],
  ['Fennel','canopy','vineswing','The vine grew through the roof. I kept it.'],
  ['Quill','manor','cauldron','A crop and a bug make a tonic. Please use the small spoon.'],
  ['Sprocket','tinytown','playmat','I built the whole town here, one little house at a time.'],
];
const districts = [
  ['beach','Pebble Beach','sea','river','sand','water','Look for star cracks between the pools. Equip the shovel and dig.'],
  ['wood','Fernwood','bog','lake','tree','grass','Tiptoe through the long grass and swing your net when a beetle lands.'],
  ['hill','Lantern Hill','sky','ice','lamp','snow','Try the lamp after dark. The hilltop pools draw unusual fish.'],
  ['market','Market Row','canal','soup','rock','flower','Sell your duplicates. The hot item pays extra and changes at dawn.'],
  ['garden','The Allotments','oasis','ink','crop','flower','Water a row, then sleep in a bed. Pick the ripe plants in the morning.'],
];
const arrivals = ['Thistle','Pearl','Moss','Wick','Bobbin','Pith','Burr','Drift','Finch','Fable','Nib','Clover'];
const at = (b,type,x,z,props={},y=1) => b.add(type,[x,y,z],{props});
function base(name,size,hint,hub=false) {
  const b = new LevelBuilder(name);
  b.setExt('home',{v:1});
  if (name === 'Pebble Beach') b.block('sand_block',0,0,1,20,20);
  else b.add('ground_slab',[0,0,0],{scale:[size,1,size]});
  const z = size*4-5;
  b.add('start',[0,1,z],{yaw:180,props:hub?{}:{exploreDistance:3}});
  at(b,'home_noticeboard',-2,z-2,{town:true,ceremony:hub,festivalDays:7,dayMinutes:20});
  b.sign(hint,[2,1,z-2]);
  b.note('Edit the noticeboard to change task rewards, festival spacing and the town clock.',[-2,3,z-2],{title:'Town calendar'});
  b.note(hint,[2,3,z-2],{title:name});
  if (size>=5) {
    for (const x of [-1,1]) for (const t of [-1,1]) {
      const k=size*4-2;
      at(b,name==='Pebble Beach'?'rock':'tree',x*k,t*k);
      at(b,'flowers',x*(k-2),t*(k-2));
    }
    b.rule({on:'caught'},{do:'toast',text:'Curio Hall takes new specimens. Sell duplicates at Market Row.'},{name:'First field find',once:true});
  }
  return b;
}
function link(parent,id,child,key,label,x,z,backZ,backName) {
  parent.door(key,[x,1,z],{label});
  parent.entrance(key,[x,1,z+2.6],{yaw:0});
  child.door(id,[0,1,backZ],{label:backName,entrance:key,yaw:180});
}
function people(b,i,names) {
  for (const [j,name] of [...names,arrivals[i],arrivals[i+6]].entries()) {
    const x=-6+(j%5)*3, z=-4+Math.floor(j/5)*4;
    at(b,'home_villager',x,z,{name,home:name,arrive:arrivals.indexOf(name)+2});
    at(b,'home_spot',x,z,{name,kind:'home'});
  }
  for (const [k,kind] of ['plaza','bench','field','pond','garden','museum','shop'].entries())
    at(b,'home_spot',-6+2*k,4-(k%2)*5,{name:kind,kind});
}
function interior(name,w,d,own=false) {
  const b=base(name,4,own?'Decorate inside your room. Your furniture stays here between visits.':'Come inside. The return door is behind the board.');
  at(b,'home_room',0,-2,{name,w,d,decorate:own,adopt:own});
  return b;
}
function furnish(b,set,special) {
  for (const [slot,x,z] of [['bed',-3,-4],['lamp',-4,0],['desk',3,-5],['plant',4,0],['rug',0,0],[special,0,-4]])
    at(b,'home_f_'+set+'_'+slot,x,z,{},1.2);
}
export function buildGame({makeGame}) {
  const levels={};
  const green=levels.green=base('Buttonwood Green',8,'Meet your neighbours and donate at Curio Hall. Check the board for daily prizes and celebrate here at rank 3. Explore 3 m into each new place to earn a discovery star.',true);
  at(green,'home_plot',-16,11,{name:'Apple Yard',layout:'cosy',sparks:950,dayMinutes:20});
  at(green,'home_mailbox',-8,12);
  at(green,'home_fishing_spot',14,11,{water:'pond',radius:4});
  at(green,'home_bug_spot',7,13,{host:'flower',count:3});
  at(green,'home_garden_bed',-15,20,{name:'Front patch',crop:'crop_turnip'});
  at(green,'home_dig_field',12,21,{cracks:5});
  at(green,'home_f_base_well',0,10);
  at(green,'home_f_base_garden_bench',-5,8);
  at(green,'home_shop',7,8,{name:'Daybreak Goods',preset:'general',keeper:'Tock'});
  at(green,'home_museum',5,18,{curator:'Quill'});
  for (const x of [-4,4]) for (const z of [14,21,-10,-20]) at(green,'home_f_base_lamp_post',x,z);
  people(green,0,founders.slice(0,8).map(r=>r[0]));
  districts.forEach(([id,name,a,c,u,v,hint],i)=>{
    const b=levels[id]=base(name,5,hint);
    link(green,'green',b,id,name,12*(i-2),-27,18,'Green');
    people(b,i+1,i<4?[founders[i+8][0]]:[]);
    at(b,'home_fishing_spot',-11,-6,{radius:4,water:a});
    at(b,'home_fishing_spot',11,-6,{radius:4,water:c});
    at(b,'home_bug_spot',-10,4,{host:u,count:3}); at(b,'home_bug_spot',10,4,{host:v,count:3});
    at(b,'home_dig_field',-11,11,{w:7,d:5,cracks:4+i});
    at(b,'home_f_base_picnic',10,11);
    if (id==='wood') b.row('tree',[-14,1,-15],[14,1,-15],7);
    if (id==='hill') {
      b.row('home_f_base_lamp_post',[-14,1,-15],[14,1,-15],7);
      for (const x of [-1,1]) for(let j=0;j<3;j++) b.block('snow_block',x*(8+j*3),-11,2+j,1.5,1.5,2+j);
    }
    if (id==='market') ['furniture','finishes','seeds','travelling','general'].forEach((preset,k)=>at(b,'home_shop',(k-2)*6,-14,{preset,name:['The Workshop','Pattern Press','Sprout','Night Cart','Supply Co'][k],keeper:founders[k][0]}));
    if (id==='garden') {
      ['crop_sunflower','crop_pumpkin','crop_tomato','crop_strawberry','crop_apple_tree',''].forEach((crop,k)=>at(b,'home_garden_bed',((k%3)-1)*8,-15+Math.floor(k/3)*4,{name:'Row '+k,cols:6,rows:2,crop,soil:k===5?'sand':'grass'}));
      at(b,'home_f_base_scarecrow',0,-7);
      at(b,'home_shop',-15,-13,{name:'Sprout',preset:'seeds',keeper:'Fennel'});
    }
  });
  founders.forEach(([name,set,special,hint],i)=>{
    const id=name.toLowerCase(), b=levels[id]=interior(name+'’s place',12,10);
    furnish(b,set,special); at(b,'home_villager',-2,1,{name}); b.sign(hint,[3,1,5]);
    const host=i<8?'green':districts[i-8][0];
    link(levels[host],host,b,id,name,i<8?(i%4-1.5)*10:14,i<8?-16+Math.floor(i/4)*10:7,14,levels[host].name);
  });
  ['Cottage','Loft','Longhouse'].forEach((name,i)=>{
    const id=name.toLowerCase(), b=levels[id]=interior(name,10+i*5,8+i*3,true);
    furnish(b,['clover','brass','cabin'][i],'chest'); link(green,'green',b,id,name,-26,3+i*8,14,'Green');
  });
  const hall=levels.hall=interior('Curio Hall',22,16);
  at(hall,'home_museum',0,2,{curator:'Quill'});
  ['tank','vivarium','plinth','tank','vivarium'].forEach((kind,i)=>at(hall,'home_museum_'+kind,(i-2)*4,-7,{w:3}));
  link(green,'green',hall,'hall','Curio Hall',23,5,14,'Green');
  const shop=levels.shop=interior('The Spool',16,12);
  ['furniture','finishes','general'].forEach((preset,i)=>at(shop,'home_shop',4*(i-1),-4,{preset,name:['Thread','Paper','Thimble'][i],keeper:founders[i][0]}));
  link(green,'green',shop,'shop','The Spool',23,16,14,'Green');
  return makeGame({...meta, author:'Toybox',rev:2,saveSlots:3,
    levels:Object.fromEntries(Object.entries(levels).map(([id,b])=>[id,b.level()])),
    worlds:[{id:'town',name:'Buttonwood',hub:'green',levels:Object.keys(levels).slice(1),select:'hub'}],
    credits:{after:'green',sections:[{title:'Founding neighbours',names:founders.map(r=>r[0])},{title:'The next chapter',names:['Return to your town and aim for rank 5.']}]},
    options:{savesWhen:'always'}});
}
