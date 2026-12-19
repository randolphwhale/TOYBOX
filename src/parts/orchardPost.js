// Orchard Post is also a construction example. Every sign, decoration,
// signal and moving piece is ordinary, editable level data.
const berry = '#d74752', ink = '#47304c', gold = '#ffbe43', sky = '#63cfdd', cream = '#fff2cb';
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const disc=(x,y,r,n=16)=>Array.from({length:n},(_,i)=>{
  const a=i*2*Math.PI/n;
  return [x+r*Math.sin(a),y+r*Math.cos(a)].map(v=>+v.toFixed(3));
});
const face=(pts,color,z=0,depth=.08)=>({pts,color,z,depth});
const board=(x,y,w,h,color,z,depth)=>face(rect(x,y,w,h),color,z,depth);
const art=(id,name,layers,hit={kind:'none'})=>({$art:{id:'post-'+id,name,layers,hit}});

function postOffice() {
  const layers=[
    board(1.55,4,.7,2.65,ink,-.85,.75),
    board(1.4,6.45,1,.27,berry,-.85,1),
    face([[-3,0],[3,0],[3,4],[0,6.35],[-3,4]],cream,0,3.8),
    board(-3,0,6,.48,'#f79b5b',1.92),
    face([[-3.5,3.8],[0,6.75],[3.5,3.8],[2.72,3.8],[0,6.08],[-2.72,3.8]],berry,0,4.5),
    face([[-3.58,3.95],[0,6.97],[3.58,3.95],[3.45,3.76],[0,6.56],[-3.45,3.76]],ink,0,4.55),
    board(-.95,0,1.9,2.68,ink,1.96,.16),
    board(-.79,0,1.58,2.52,'#138a93',2.06),
    board(-.59,1.48,1.18,.69,sky,2.14),
    board(-.53,.87,1.06,.18,ink,2.14),
    board(-.58,1.03,1.16,.15,gold,2.17),
    face(disc(0,4.62,.91),ink,1.94,.18),
    face(disc(0,4.62,.76),gold,2.06),
    board(-.51,4.29,1.02,.62,cream,2.13),
    face([[-.51,4.91],[0,4.57],[.51,4.91],[.51,4.78],[0,4.43],[-.51,4.78]],berry,2.2)
  ];
  for(const x of [-2,2]){
    layers.push(board(x-.55,.9,1.1,1.56,ink,1.96,.14),
      board(x-.44,1,.88,1.35,sky,2.06),
      board(x-.44,1.78,.88,.12,cream,2.14),
      board(x-.65,.78,1.3,.22,berry,2.08,.42));
  }
  // A shallow shop leaves a useful sightline over the ridge even while
  // carrying a box. Scale the solid proxy along with its drawn walls.
  const depth=.68;
  for (const layer of layers) {
    layer.z=+(layer.z*depth).toFixed(3);
    layer.depth=+Math.max(.04,layer.depth*depth).toFixed(3);
  }
  return art('office','Orchard post office',layers,{kind:'box',w:6,h:4.05,d:3.8*depth,x:0,y:0,z:0});
}
function pinwheel(){
  const blades=[];
  for(let i=0;i<4;i++){
    const c=Math.cos(i*Math.PI/2),s=Math.sin(i*Math.PI/2);
    const rotate=pts=>pts.map(([x,y])=>[x*c-y*s,x*s+y*c].map(v=>+v.toFixed(3)));
    blades.push(face(rotate([[-.11,.1],[.08,.1],[.9,2.23],[.18,2.68],[-.13,2.55]]),i%2 ? gold : cream,0,.16));
    blades.push(face(rotate([[.08,.1],[1.35,1.39],[.9,2.23]]),i%2 ? berry : '#179897',.06));
  }
  blades.push(face(disc(0,0,.44),ink,.16,.3),face(disc(0,0,.3),gold,.36,.21));
  return art('sails','Parcel pinwheel',blades);
}
function parcelBadge(){
  return art('parcel','Parcel drop',[
    board(-.1,0,.2,2.4,ink,0,.2),face(disc(0,2.1,1),ink,.1,.24),face(disc(0,2.1,.87),gold,.27),
    board(-.49,1.95,.98,.75,'#a84d31',.35),board(-.43,2.01,.86,.63,'#ed8746',.42),
    board(-.1,2,.2,.67,cream,.49),face([[-.44,1.84],[0,1.46],[.44,1.84]],ink,.43)
  ]);
}
function parcelLift(){
  const parcel=art('lift','Express parcel',[
    board(-.12,1.25,.24,1.2,ink,0,.21),
    face(disc(0,2.47,.25),ink,.12,.35),
    face(disc(0,2.47,.13),gold,.32,.08),
    face([[-.76,1.29],[0,1.91],[.76,1.29],[.55,1.29],[0,1.74],[-.55,1.29]],ink,0,.12),
    board(-.85,0,1.7,1.33,'#8a4736',0,1.32),
    board(-.77,.08,1.54,1.16,'#ec8645',.64,.13),
    board(-.15,0,.3,1.36,cream,0,1.45),
    board(-.86,.78,1.72,.13,ink,.74),
    board(.24,.16,.4,.29,cream,.74),
    face(disc(.54,.39,.11,8),berry,.8),
  ],{kind:'box',w:1.7,h:1.36,d:1.44,x:0,y:0,z:0});
  parcel.$motion={kind:'line',pts:[[0,0,0],[2.35,0,0]],mode:'pingpong',speed:1.5};
  return parcel;
}
function rail(){
  return art('rail','Cable support',[
    board(2.04,0,.27,4.5,ink,-1.55,.25),
    board(2.07,.2,.21,3.85,'#228884',-1.38),
    board(1.81,4.18,.72,.27,ink,-.75,1.93),
    board(-2.72,4.33,5,.17,ink,0,.2),
    board(-2.72,4.4,5,.06,cream,.13),
    face(disc(2.17,4.43,.29),ink,.15,.2),
    face(disc(2.17,4.43,.18),gold,.29,.09),
    board(1.92,0,.51,.47,ink,-1.5,.5),
    board(1.92,.32,.51,.13,gold,-1.22),
  ]);
}
export function orchardPost(o={}) {
  const parts=[];
  const add=(type,pos,props={},scale=[1,1,1],yaw=0)=>{
    const p={id:'orchard'+parts.length,type,pos,scale,props,yaw,rot:0};
    parts.push(p);return p;
  };
  const coin=(x,z=0,y=.42)=>add('coin',[x,y,z]);
  const sign=(x,z,text,size=1.3)=>add('signpost',[x,0,z],{text,read:'off'},[size,size,size]);
  const fence=(x,z,length)=>add('fence',[x,0,z],{},[length/2,1,1]);
  const garden=(start,end,z)=>{
    for(let x=start,n=0;x<=end;x+=3.35,n++){
      const size=[.87,1.13,.65][n%3];
      add(n%3===2?'bush':'tree',[x,0,z-.2*(n%2)],{},[size,size,size]);
      add('flowers',[x+.8,0,z+1.05],{color:[berry,'#ffe477',cream][n%3]});
    }
  };
  // The roof is too high to jump over. Coins trace an alternative behind
  // the office. The near lip is fenced, with space at the rear to turn.
  add('grass_block',[-6,-3.5,-2.75],{},[14,3.5,5.25]);
  add('start',[-17,.02,0]);
  add('base_crate',[-15.55,.01,0]);
  add('polygon_decor',[-5.5,0,.9],postOffice());
  add('hub_banner',[-5.5,2.35,2.58],{text:'ORCHARD POST',color:0x187986,read:'off'});
  sign(-16.6,-2.25,'{action} Pick up',1.45);
  sign(-11.8,-2.3,'{flipView} Go behind',1.5);
  fence(-5.5,2.32,6.7);fence(-6,-7.8,27.5);
  garden(-18.6,6,-7);
  for(const x of [-19.4,-13,-10,0,6])add('flowers',[x,0,1.8],{color:'#ff8a95'});
  for(const x of [-13.5,-11.5])coin(x);
  for(const x of [-10.5,-.5])for(const z of [-1,-2.8,-4.6])coin(x,z);
  for(const x of [-9,-7.25,-5.5,-3.75,-2])coin(x,-4.84);
  // Resting is optional on the detector itself. A carried cone or a flyby
  // must not unfold this particular bridge. The crate can always be moved.
  add('logic_item_plate',[4,0,0],{out:'Parcel',tag:'base_crate',settled:true});
  add('polygon_decor',[4,0,-2.1],parcelBadge());
  sign(1,-2.05,'{action} Put down',1.4);
  add('bridge',[15,-.35,0],{channel:'Parcel',plankCount:14,extendTime:1.12,retractTime:.9},[1.35,1,1],90);
  for(let x=9;x<22;x+=2)coin(x);
  // Second island. Trotter is optional. The windmill leaves a wide rear
  // route, and a moving crate over the lane changes the return marker.
  add('grass_block',[33,-3,-2.75],{},[11,3,5.25]);
  add('checkpoint',[23.1,0,0]);
  add('travel_trotter',[26,0,0],{wild:false},[1,1,1],90);
  sign(26,-2.25,'{action} Ride',1.55);
  fence(33,-7.8,21.5);
  garden(23.3,41,-7);
  add('tower',[33,0,.25]);
  add('tower_roof',[33,6,.25],{color:'#168798'});
  const sails=pinwheel();
  sails.$motion={kind:'spin',axis:'z',period:9};
  add('polygon_decor',[33,4.6,2.5],sails);
  fence(33,2.3,4.25);
  for(const x of [29,37.3])for(const z of [-1.2,-2.8,-4.3])coin(x,z);
  for(let x=30.5;x<=36;x+=1.75)coin(x,-4.4);
  add('polygon_decor',[37.25,0,0],rail());
  add('polygon_decor',[35.95,1.94,0],parcelLift());
  for(const x of [23,25,28,39,43])add('flowers',[x,0,1.82],{color:'#ffe477'});
  add('goal_star',[42,.75,0],{collectSignal:'Parcel'});
  return {name:o.name||'Orchard Post',version:1,parts,settings:{sky:o.sky||'day',killY:-15},
    ext:{view:{preset:'side',side:{axis:90,dist:13.5,height:1.8,flip:true,rideFlip:true,steadyFlip:true,flipPitch:65}}}};
}
