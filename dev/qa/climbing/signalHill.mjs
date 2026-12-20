// A self-contained, maker-editable skills course. Only regular level parts.
// The upper landing can also be reached from a side leap or a wall kick.
const marine='#233e60',teal='#158697',foam='#fff2d1',coral='#eb594c',sun='#ffb432';
const round=v=>+v.toFixed(3);
const face=(pts,color,z=.08,depth=.06)=>({pts,color,z,depth});
const panel=(x,y,w,h,...args)=>face([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],...args);
const disk=(x,y,r,color,z)=>face(Array.from({length:24},(_,k)=>{
 const a=k*Math.PI/12;return [round(x+Math.cos(a)*r),round(y+Math.sin(a)*r)];
}),color,z);
const art=(key,name,layers)=>({$art:{id:'hill-'+key,name,hit:{kind:'none'},layers}});
function gull(){
 return art('gull','Diving gull',[
  face([[-1.45,.86],[-.8,.84],[-.28,.53],[.01,.18],[.36,.62],[.92,.93],[1.4,.94],[.68,.54],[.13,-.02],[-.12,-.06],[-.62,.52]],marine,0,.1),
  face([[-1.39,.92],[-.74,.92],[-.27,.64],[.03,.28],[.48,.79],[1.05,1],[1.38,.99],[.56,.59],[.08,.03],[-.06,.01],[-.65,.65]],foam,.09,.13),
  face([[-.13,.12],[.1,.12],[0,-.1]],sun,.19)
 ]);
}
function marker(){
 return art('anchor','Harbour badge',[
  disk(0,1.1,1.06,marine,.02),disk(0,1.1,.91,foam,.08),disk(0,1.1,.8,teal,.14),
  disk(0,1.48,.225,sun,.18),disk(0,1.48,.1,teal,.23),
  panel(-.065,.5,.13,.84,sun,.18),panel(-.36,1.12,.72,.1,sun,.19),
  face([[-.62,1],[-.32,.91],[-.42,.83],[-.26,.69],[0,.65],[.27,.69],[.42,.83],[.32,.91],[.62,1],[.53,.72],[.26,.54],[0,.45],[-.26,.54],[-.53,.72]],sun,.19)
 ]);
}
function buoy(){
 const layers=[panel(-.085,0,.17,3.85,marine,.04,.17)];
 for(let i=0;i<5;i++)layers.push(face([[.04,3.65-i*.5],[1.1,3.52-i*.5],[.04,3.23-i*.5]], [coral,foam,sun,teal,coral][i],.15));
 return art('pennants','Signal pennants',layers);
}
export function signalHill(){
 const parts=[],add=(type,pos,props={},scale=[1,1,1],yaw=0)=>{
  const item={id:'hill-'+parts.length,type,pos:pos.map(round),scale:scale.map(round),yaw,rot:0,props};
  parts.push(item);return item;
 };
 const pier=(bottom,y,z1,z2,width,color,x=0)=>{
  add('block',[x,bottom,(z1+z2)/2],{color},[width/2,y-bottom,(z2-z1)/2]);
 };
 const coin=(y,z,x=0)=>add('coin',[x,y,z]);
 const sign=(y,z,x,text)=>add('signpost',[x,y,z],{text},[1.4,1.4,1.4],180);
 const flag=(y,z,x)=>add('polygon_decor',[x,y,z],buoy(),undefined,x<0?180:0);
 const emblem=(y,z,x)=>add('polygon_decor',[x,y,z],marker(),undefined,180);
 const post=(y,z,x)=>add('checkpoint',[x,y,z],{flagHeal:1});
 add('water_sea',[10,-.45,0],{surface:'ripple'});
 // Two low steps on either flank lead back from a missed leap.
 for(const side of [-1,1]){
  pier(-1,-.22,-20,-7,2.5,teal,side*6);
  pier(-1,.17,-20,-7,1.6,foam,side*4.8);
  flag(1,-10.6,side*3.6);
 }
 pier(-1,1,-21,-9.25,8,foam);
 add('start',[0,1.03,-18.7]);
 add('climb_pole',[0,1,-12],{height:4.5});
 sign(1,-14.6,2.35,'Climb the mast|{climb:up} + {climb:jump} at the top');
 for(const z of [-17,-15.1,-13.2])coin(1.35,z);
 for(const y of [2.6,4.3,6.2])coin(y,-12.22);
 coin(8.26,-10.6);
 // Keep setbacks deep enough that a pole-top jump has room to complete.
 pier(-1,6.6,-9.25,-2,7.5,teal);
 for(const x of [-2.45,2.45])emblem(3.1,-9.31,x);
 sign(6.6,-6.1,-2.2,'Hold {climb:up}|over the lip');
 for(const z of [-7.6,-5.8,-4])coin(6.9,z);
 pier(-1,10.6,-2,6.4,7.5,coral);
 add('ladder',[0,6.6,-2.09],{length:4});
 for(const y of [8.1,9.8])coin(y,-2.5);
 post(10.6,-.8,.35);
 sign(10.6,1.2,2.2,'At the gold line|{climb:attack} spin through|{climb:jump} to the pier');
 add('climb_net',[0,10.6,4.4],{width:5.5,height:5});
 for(const x of [-3.04,3.04]){
  pier(10.6,16.05,4.13,4.64,.36,marine,x);
  pier(14.27,14.52,4.04,4.73,.48,sun,x);
 }
 coin(11.1,2);coin(12.75,3.98);coin(14.36,3.98);
 coin(15.5,6.1);
 // A clean wall higher than a standing jump. The three coins show when
 // to leave the ground. Holding forward permits a quick vault.
 pier(-1,13.45,7.05,17.5,8,foam);
 post(13.45,10,-.4);
 sign(13.45,11.6,-2.4,'Jump at the stripe|Hold forward to vault');
 for(const z of [9,11.2,13.4])coin(13.82,z);
 for(const x of [-1.3,1.3])pier(13.45,13.49,13.22,13.56,1.55,coral,x);
 pier(-1,16.75,17.5,24,8,teal);
 for(const x of [-2.56,2.56]){emblem(13.94,17.44,x);flag(16.75,21.85,x)}
 coin(16.4,16.7);coin(17.05,19);coin(17.05,20.8);
 add('goal_star',[0,17.25,22.5]);
 // Outlying stacks with navigational colour bands.
 for (const [x,z,y] of [[-18,28,8],[15,6,1],[-12,-10,2],[18,-15,3],[11,32,6],[-19,9,5]]){
  pier(-1,y,z-3,z+3,5,marine,x);pier(y,y+.5,z-3.1,z+3.1,5.3,foam,x);
  add('tree',[x,y+.5,z],{variant:'palm'},[1.5,1.5,1.5]);
  add('bush',[x-1.65,y+.5,z-1.65]);
 }
 for(const [x,y,z,s] of [[6.9,9,-8,.8],[-6.6,11,-2,1.1],[7,18,9,1.25],[-6,19.1,15,.72],[-3,23,27,1.5],[1,21.7,30,.8]]){
  add('polygon_decor',[x,y,z],{...gull(),$motion:{kind:'line',pts:[[0,0,0],[3,1,.85]],period:6+s,mode:'pingpong',ease:'smooth'}},[s,s,s],180);
 }
 return {version:1,name:'Signal Hill',settings:{sky:'day',killY:-12},parts};
}
