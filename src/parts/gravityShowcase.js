// Keep these templates pure so editor, runtime and replay tests load the same routes.
export function gravityTour(planet=false){
 const parts=[],add=(type,pos,props={},scale=[1,1,1])=>parts.push({id:'orbit'+parts.length,type,pos,props,scale,yaw:0,rot:0});
 if(planet){
  add('gravity_planet',[0,-8,0],{style:'candy'});
  add('start',[0,8.1,0]);
  for(let i=1;i<=11;i++){
   const a=i*Math.PI/12;
   for(const sign of [-1,1])add('coin',[0,8.5*Math.cos(a)-.18,sign*8.5*Math.sin(a)]);
  }
  add('goal_star',[0,-9.2,0]);
 }else{
  add('block',[0,-1,0],{},[10,1,10]);add('block',[0,12,0],{},[10,1,10]);
  for(const x of [-9.5,9.5]){
   add('block',[x,0,0],{},[.5,12,10]);add('block',[0,0,x],{},[9,12,.5]);
  }
  add('start',[0,.1,-4]);add('gravity_field',[0,-1,0],{direction:'down'},[1.75,1.4,1.75]);
  add('signpost',[2,0,-1],{text:'Step on the gold dial. Let go as you lift off to hit the red core! Find the star on the ceiling.'});
  add('gravity_switch',[0,0,1],{sequence:'down, up'});
  add('gravity_compass',[-3,0,1],{when:'up',output:'ceiling'});
  add('gravity_bot',[0,7,.45],{output:'core'});
  add('coin',[0,0,-2]);add('coin',[0,0,-1]);
  for(let z=2;z<=5;z++)add('coin',[0,11.25,z]);
  add('goal_star',[0,10.9,6]);
 }
 return {version:1,name:planet?'Pocket Planet • Sugar Orbit':'Gravity Lab • Belly First',settings:{sky:planet?'space':'day',gravity:1,killY:-35,timeLimit:0},parts};
}

export function orbitTour(boss=false){
 const parts=[],add=(type,pos,props={},scale=[1,1,1])=>parts.push({id:'sky'+parts.length,type,pos,props,scale,yaw:0,rot:0});
 if(boss){
  add('gravity_planet',[0,-13,0],{style:'moon',enemies:true,reach:22},[1.625,1.625,1.625]);
  add('start',[0,13.1,0]);add('enemy_boss',[0,10.4,7.8],{hp:3});
  for(let i=1;i<=7;i++)for(const s of [-1,1]){
   const t=i*Math.PI/8;add(i===4?'heart':'coin',[s*13.45*Math.sin(t),13.45*Math.cos(t)-.25,0]);
  }
 }else{
  add('gravity_planet',[0,-3,0],{style:'orchard',reach:14},[.375,.375,.375]);
  add('star_planetoid_rock',[0,-3,11],{radial:true,reach:14,skin:'ice'},[1.5,1.5,1.5]);
  add('start',[0,3.1,0]);add('gravity_sling',[0,3.8,1.06],{speed:19,lift:10,reach:.94,lock:.65});
  add('goal_star',[0,3.1,11]);
 }
 return {name:boss?'Moon Match • Big Grumble':'Orbit Sling • The Blue Crossing',version:1,parts,settings:{sky:'space',gravity:1,killY:-50,timeLimit:0}};
}

export function surfaceTour(eight=false){
 const parts=[],add=(type,pos,props={},scale=[1,1,1])=>parts.push({id:'curve'+parts.length,type,pos,props,scale,yaw:0,rot:0});
 if(eight){
  add('gravity_ribbon',[0,-2,0],{path:'eight',style:'lagoon',enemies:true});
  add('start',[0,2.08,0]);
  for(let i=1;i<48;i++){
   const a=i*Math.PI/24;
   add(i===24?'goal_star':'coin',[14*Math.sin(a),6.26-4*Math.cos(a),9*Math.sin(2*a)]);
  }
 }else{
  for(const z of [-3,3])add('block',[0,-4,z],{surfaceMoon:true,moonLink:'Mint',rounding:1.6,color:'#77d7bc'},[5,8,3]);
  add('start',[0,4.1,-2]);
  for(const z of [0,1,2,3,4])add('coin',[0,4.28,z]);
  for(const y of [2,1,0,-1,-2])add('coin',[0,y,6.45]);
  add('goal_star',[0,-5.1,0]);
 }
 return {name:eight?'Ribbon Moon • Over and Under':'Mint Parcel • Around the Corner',version:1,parts,settings:{sky:'space',gravity:1,killY:-50,timeLimit:0}};
}

export function skyFerry(){
 const parts=(sky)=>{
  const out=[],add=(type,pos,props={},scale=[1,1,1])=>out.push({id:'ferry'+out.length,type,pos,props,scale,yaw:0,rot:0});
  if(sky)add('gravity_planet',[0,-12,0],{style:'candy'},[.75,.75,.75]);
  else add('grass_block',[0,-3,0],{},[7,3,7]);
  add('start',[0,.08,-3]);add('entry_point',[0,.08,-3],{name:'Dock'});
  add('gravity_sling',[sky?-3:0,sky?0:.8,0],{target:sky?'area:main#Dock':'area:moon#Dock',flightTime:2.8,flightHeight:8});
  if(sky)add('goal_star',[0,-.7,3.5]);
  for(let i=0;i<3;i++)add('coin',[0,.3,-2.4+i*.74]);
  return out;
 };
 return {version:1,name:'Sky Ferry • Sugar Landing',parts:parts(false),settings:{sky:'day',killY:-40},ext:{atlas:{current:'main',entry:'main',rooms:[
  {id:'main',label:'Meadow Dock'},{id:'moon',label:'Sugar Landing',level:{parts:parts(true),settings:{sky:'space',killY:-40},ext:{}}}
 ]}}};
}

export function islandTour(){
 const parts=[],add=(type,pos,props={},scale=[1,1,1])=>parts.push({id:'island'+parts.length,type,pos,props,scale,yaw:0,rot:0});
 const settings={wrapGravity:true,wrapGroup:'Harbour',wrapEnemies:true,wrapReach:12};
 add('grass_block',[0,-4,-4],{...settings},[5,8,5]);
 add('cylinder',[0,-4.02,3],{...settings},[5,4,5]);
 add('start',[0,4.08,-4]);
 for(let z=-3;z<8;z+=1.4)add('coin',[0,4.32,z]);
 for(let y=3;y>=-3;y-=1.5)add('coin',[0,y,8.4]);
 add('goal_star',[0,-5.1,2]);
 return {name:'Harbour Moon • Two Shores',version:1,parts,settings:{sky:'space',killY:-40}};
}

// The gold trail goes behind a wall and comes back to the front lane.
export function flipTour(){
 const parts=[],add=(type,pos,props={},scale=[1,1,1])=>parts.push({id:'flip'+parts.length,type,pos,props,scale,yaw:0,rot:0});
 add('grass_block',[0,-2,-2],{},[12,2,5]);
 add('start',[-9,.05,0]);
 add('block',[0,0,0],{},[2,8,1.5]);
 for(const x of [-10,10])add('tree',[x,0,-5]);
 for(const x of [-6,-4,4,6])add('coin',[x,.35,0]);
 for(const x of [-4,4])for(const z of [-1.5,-3])add('coin',[x,.35,z]);
 for(let x=-3;x<=3;x+=1.5)add('coin',[x,.35,-4]);
 add('goal_star',[9,.25,0]);
 return {name:'The Hidden Bend',version:1,parts,settings:{sky:'day'},ext:{view:{preset:'side',side:{flip:true,steadyFlip:true,flipPitch:65,axis:90,dist:14}}}};
}
