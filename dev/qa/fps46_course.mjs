// Portable workshop fixture. All progress uses parts and editor settings.
// Each relay needs one more tap than the last. The final one forces a
// reload unless you bring a different weapon through from the earlier gates.
export const stations=[
 {name:'Copper',gun:'musket',lookout:'nest',floor:'sand_block',wall:'sandstone_block',plant:'cactus',turn:1,
  tune:{shotCapacity:.2,shotReload:.65},focus:2.6,rest:3,hint:'Right target|{attack} Fire once|to open the gate'},
 {name:'Willow',gun:'pistol',lookout:'rack',floor:'grass_block',wall:'block',plant:'tree',turn:-1,
  tune:{shotCapacity:.15,shotClip:.25},focus:2.4,rest:1.15,hint:'Left target|Two quick hits|silence the gun'},
 {name:'Aurora',gun:'rail',lookout:'nest',floor:'snow_block',wall:'snow_block',plant:'snowy_pine',turn:1,
  tune:{shotCapacity:.35,shotReload:.8},focus:4.4,rest:.4,hint:'Right target|Take two shots|{reload} then one more'}
];
export const title='Three Bell Run';
export function signalTour(){
 const parts=[];
 const put=(type,x,y,z,props={},scale=[1,1,1],yaw=0)=>{
  parts.push({type,id:'bell'+parts.length,pos:[x,y,z],props,scale,yaw,rot:0});
 };
 put('start',0,.08,0);
 for(const [i,s] of stations.entries()){
  const z=i*32,bell=s.name+'Bell',gate=s.name+'Gate',x=-s.turn*4.48;
  for(const k of [2,18])put(s.floor,0,-2,z+k,{},[11,2,8]);
  if(i>0)put('checkpoint',0,0,z-2.2,{flagHeal:1},[.4,.4,.4]);
  put('gear_gallery_'+s.gun,0,.08,z,{tuneShots:true,shotSpread:0,...s.tune});
  put('signpost',x*.52,0,z+3.15,{text:s.hint});
  put('watch_supplies',0,0,z+5.75,{output:s.name+'Stock',reset:2,heal:true,clips:2});
  put('watch_relay',x,0,z+12.4,{output:bell,hits:i+1,window:3.4,reset:5},[1.3,1.3,1.3]);
  put('logic_latch',x,0,z+15.2,{set:bell,reset:s.name+'Reset',out:gate});
  put('watch_'+s.lookout,-x,0,z+14.25,{disable:gate,range:19,focus:s.focus,linger:3,rest:s.rest});
  put('door',0,0,z+22.5,{channel:gate},[1.55,1.45,1]);
  put(s.wall,0,5.08,z+22.5,{},[11,.7,.82]);
  for(let j=0;j<=i;j++)put('coin',x+(j-i*.5)*.95,2.64,z+12.4);
  for(const side of [-1,1]){
   put(s.wall,side*6.66,0,z+22.5,{},[4.34,5.12,.82]);
   put(s.wall,side*4.42,0,z+6,{},[1.22,1.22,.52]);
   put(s.wall,side*7.6,0,z+9,{},[1.64,2.23,.87]);
   put(s.wall,side*8.4,0,z+17,{},[1.55,1.12,1]);
   put(s.wall,side*3.65,0,z+20,{},[1.04,1.4,.78]);
   for(let j=-2;j<14;j++){
    const h=[1.8,2.2,2.1,1.85,1.6][(j+2)%5];
    put(s.wall,side*10.5,0,z+2*j-1,{},[.5,h,1]);
    if(j%2===0){
     const r=.8+.11*((j+3)%4);
     put(s.plant,side*9.5,h-.16,z+2*j-1,{},[r,r,r]);
    }
   }
   for(let j=0;j<4;j++){
    const r=2.6+.61*((j+1+i)%3);
    put(s.wall,side*(16+j),-2,z+7*j,{},[3.25,r*2.1,3.4]);
    put(s.plant,side*(16+j),r*2.1-2,z+7*j,{},[r,r,r]);
   }
  }
  for(const k of [9,11,13,15,17,19,21,23,25])put('coin',0,.42,z+k);
 }
 put('sandstone_block',0,0,-6,{},[11,3.4,.45]);
 put('snow_block',0,-2,96,{},[11,2,6]);
 put('arch_gate',0,0,96,{},[1.55,1.55,1.55]);
 put('goal_star',0,.25,96);
 for(const x of [-8,-5,5,8])put('snowy_pine',x,0,96,{},[1.35,1.35,1.35]);
 return {name:title,version:1,parts,settings:{sky:'sunset',killY:-20},
  ext:{view:{preset:'first',fov:76,injury:true,recovery:5,tint:76}}};
}

export function tourRoute(){
 const steps=[['',18,'entry']];
 for(const [i,s] of stations.entries()){
  const name=s.name;
  steps.push([s.turn===1?'ArrowRight':'ArrowLeft',15],['',5,name+'-align']);
  for(let j=0;j<=i;j++){
   const loading=i===2&&j===1;
   steps.push(['Slash',2],['',loading?49:i===2&&j===0?68:20,name+'-'+(j+1)]);
   if(loading)steps.push(['Backslash',2,name+'-timing'],['',17]);
  }
  steps.push([s.turn===1?'ArrowLeft':'ArrowRight',15,name+'-return'],['',23],
   ['KeyW',225,name+'-walk'],['',15,name+'-end']);
 }
 return steps;
}
