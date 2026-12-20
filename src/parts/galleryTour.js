export function galleryTour(o={}){
 const parts=[],add=(type,pos,scale=[1,1,1],props={})=>parts.push({id:'range'+parts.length,type,pos,rot:0,yaw:0,scale,props});
 add('grass_block',[0,-2,14],[11,2,21]);
 add('start',[0,.05,-4]);add('gear_gallery_carbine',[0,.05,-4]);
 for(const [x,z,k] of [[-4,0,'musket'],[4,0,'pump'],[-6,13,'comet'],[6,13,'prism'],[0,22,'rail']])add('gear_gallery_'+k,[x,.1,z]);
 for(const side of [-1,1]){
  add('block',[side*10.5,0,14],[.5,3.5,21]);
  for(const z of [4,15,26]){
   add('block',[side*6,0,z],[2,1.6,1]);
   add('tree',[side*9,0,z+2]);
  }
  add('heart',[side*8,.4,10]);add('enemy_turret',[side*4,0,17]);
  add('enemy_walker',[side*2,0,8]);
 }
 add('block',[0,0,12],[2.4,1.2,1]);add('enemy_charger',[0,0,25]);
 add('block',[0,0,34],[10,4,1]);add('goal_star',[0,.25,31]);
 return {name:o.name||'Popgun Park',version:1,parts,settings:{sky:o.sky||'day'},ext:{view:{preset:'first',fov:76,injury:true,recovery:5}}};
}

export function borrowTour(){
 const parts=[],add=(type,pos,scale=[1,1,1],props={})=>parts.push({id:'visitor'+parts.length,type,pos,rot:0,yaw:0,scale,props});
 add('grass_block',[0,-2,0],[7,2,7]);add('start',[0,.08,-4]);
 add('enemy_flyer',[0,1,0],[1,1,1],{radius:1,swoop:false});
 add('signpost',[-2,0,-2],[1,1,1],{text:'Borrow Flit! Hold Crouch and tap Interact nearby. Let go of Crouch. Hold Jump to rise, then release to hover. Tap Interact over the garden to hop out.'});
 for(const x of [-5,5])add('tree',[x,0,2]);
 // The far bank starts at z=12 and its grass is 5 m high. Lift the
 // last coins clear of that lip and trace a rise with room to hover.
 for(let j=0;j<8;j++)add('coin',[0,1+j*.7,4+j*1.35]);
 add('grass_block',[0,2,18],[6,3,6]);add('enemy_turret',[0,5,17]);
 add('block',[0,5,21],[6,1,1]);
 for(const x of [-4,4])add('tree',[x,5,19]);
 add('heart',[-3,5.1,15]);add('enemy_bouncer',[2,5,20]);
 add('block',[0,5,25],[5,3,3]);add('goal_star',[0,8.2,25]);
 return {name:'Borrowed Wings',version:1,settings:{sky:'day',killY:-14},ext:{view:{possession:true}},parts};
}

export function lookoutTour(){
 const l=galleryTour({name:'Crossfire Courtyard'});
 l.ext.view.possession=true;
 l.parts=l.parts.filter(p=>p.type!=='enemy_turret');
 function add(type,pos,props={}){
  l.parts.push({id:'look'+l.parts.length,type,pos,props,scale:[1,1,1],rot:0,yaw:0});
 }
 add('watch_nest',[3.6,0,16],{disable:'blackout',linger:8,focus:2.2});
 add('watch_rack',[-4,0,20],{disable:'blackout',linger:8,range:16});
 add('watch_relay',[-3,0,6],{output:'blackout',reset:10});
 add('watch_supplies',[6,0,2]);
 add('watch_supplies',[-6,0,13.5]);
 add('signpost',[-2.5,0,1],{text:'Hit the bullseye to put both guards to sleep for eight seconds. A gold sight follows you. Dodge when it turns red!'});
 return l;
}
