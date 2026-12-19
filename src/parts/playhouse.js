import {fracture} from '../gfx/fracture.js';
// Kinetic sculptures. Each moving solid has one local pose shared by mesh and
// collider. Separate platform offsets allow a pair of lifts to carry two riders.
import {box,cyl} from '../collision/shapes.js';
import {Mech,dirWorld,hurtPlayer,num,bool} from './mech_util.js';
import {bakeRigidParts} from '../gfx/actorBatch.js';
const {sin,cos,max,min,abs,PI,hypot}=Math,T=2*PI;
const ink=0x272748,cream=0xffefd1,gold=0xffb92d,rose=0xf6425d,sky=0x50d7ff,jade=0x31d9a5,lilac=0xac79ff;
const limit=(v,a=0,b=1)=>max(a,min(v,b)), ease=t=>.5-.5*cos(PI*limit(t));
// [x,y,z,width,depth,height,round]. Coordinates are in the maker's local frame.
const row=(n,f)=>Array.from({length:n},(_,i)=>f(i,i-(n-1)/2));
const drum=(x,y,z,r,h=.44)=>[x,y,z,2*r,2*r,h,true];
const toys=[
 ['scales','Two Tons of Tea','Stand on one saucer to raise the other. Jump across before the balance settles.',jade,2.2,[drum(-1.95,1,0,1.7),drum(1.95,1,0,1.7)]],
 ['zipper','Unzip the Sky','Touch a tooth to start unzipping the whole bridge. Race down the middle before the two halves pull apart.',gold,3,row(8,(i,k)=>[0,0,k*1.25,3.6,1.2,.38])],
 ['wheel','Moon Ferris','Ride a crescent over a pit. All four seats stay upright. Step off before yours drops below the rim.',lilac,10,row(4,i=>[3.4*sin(i*PI/2),3.4+3.4*cos(i*PI/2),0,2.45,2,.36])],
 ['stair','Concertina Keys','Landing on a key folds the next keys up into stairs. Pausing too long leaves a sheer wall ahead.',sky,1.8,row(6,(i,k)=>[0,0,k*1.66,3,1.6,.46])],
 ['toast','Toaster Panic','Compress the spring for a high launch. Avoid landing on the toast while the light is red.',gold,1.35,[[0,1,0,2.8,1.85,.5]]],
 ['rail','Runaway Bobbin','Ride the reel across a gap. Spin on the spool to reverse it before the end stop kicks you off.',rose,3,[drum(0,0,-4,1.5,.7)]],
 ['shy','Shy Lilies','Lilies hide underwater when you face them nearby. Back towards them or jump from further away.',jade,1.2,row(3,(i,k)=>drum(k%2*.72,0,k*3,1.27))],
 ['egg','Three Cracks','Choose how many landings the shell takes, whether a pound shatters it and whether the pieces reassemble.',cream,3,[drum(0,0,0,1.75,.7)]],
 ['page','Storybook Steps','Turn pages by jumping or leaving a step. Choose the path, number of pages and how many stay open.',lilac,1,row(6,(i,k)=>[(i%2?1:-1)*1.06,0,k*1.68,2,1.52,.3])],
 ['dragon','Dragon Parade','Follow the bending spine from tail to head. The head sneezes fire at the end of each sway.',jade,4,row(7,(i,k)=>[0,0,k*1.55,2.12,1.5,.58])],
 ['candle','Birthday Escape','A wax pillar melts underfoot. Spin to blow out the flame and stop the melt until the wick relights.',rose,3,[drum(0,0,0,1.65,3.2)]],
 ['chime','Bellows Bridge','Pound the bellows to inflate a distant landing. Leap onto it before the air escapes.',sky,4,[[0,0,-2.4,3,2.4,.58],drum(0,0,2.4,1.45,.42)]],
 ['cradle','Newton’s Cradle','The end weights swing in alternation. Slip under the high weight, then wait in a pocket between arcs.',lilac,3.2,[]],
 ['lens','Magnifying Glass','A sunlight spot follows you, then focuses into a burning patch. Lure it away from the exit.',gold,2.8,[]],
 ['kite','Kite String','A kite climbs on the wind. Land on it to make it dive across the gap. Jump off to let it climb back.',rose,3,[[0,2.3,-3.5,3,2.4,.32]]],
 ['chute','Parcel Sorter','Watch the destination flag. Step on a parcel to be tossed up the matching chute. The wrong chute leads off course.',jade,2.8,[[0,0,0,3.6,3,.52]]],
 ['jaw','Crocodile Smile','Use the lower jaw as a bridge. Touching a tooth starts a snap. Escape through the open sides.',jade,1.6,[[0,0,0,3.7,5.4,.42],[0,4,0,3.7,5.4,.48]]],
 ['compass','Compass Rose','A frozen compass points the wrong way. Spin to turn the wind a quarter turn. Jump into the gust to carry it over a gap.',sky,1.4,[drum(0,0,0,2.1)]],
];
const put=(g,m,x=0,y=0,z=0)=>{m.position.set(x,y,z);g.add(m);return m};
function make(K,[id,,,color,,pieces]){
 const g=K.group(),nodes=[],lamps=[],special=[],pivots=new Set(),loose=new Set();
 const panel=(a,x,y,z,w,h,d,c)=>put(a,K.roundedBox(w,h,d,min(.08,h*.35),c),x,y,z);
 const ball=(a,x,y,z,r,c)=>put(a,K.sphere(r,c),x,y-r,z);
 const disc=(a,x,y,z,r,h,c)=>put(a,K.cyl(r,r,h,c,20),x,y,z);
 const pivot=(a,...p)=>{const n=put(a,K.group(),...p);pivots.add(n);return n};
 const eye=(a,x,y,z)=>{ball(a,x,y,z,.21,cream);ball(a,x,y,z+.15,.115,ink)};
 const ring=(a,x,y,z,r,c)=>{const m=put(a,K.torus(r,.055,c),x,y,z+r+.055);m.rotation.x=-PI/2;return m};
 const line=(a,x,y,z,h,c)=>disc(a,x,y,z,.042,h,c);
 const light=(a,x,y,z)=>{const m=ball(a,x,y,z,.105,gold);loose.add(m);lamps.push(m)};
 for(const [i,[x,y,z,w,d,h,round]] of pieces.entries()){
  const n=pivot(g,x,y,z);nodes.push(n);
  const tint=id==='stair'?(i%2?ink:cream):id==='page'?(i%2?gold:lilac):id==='zipper'?(i%2?sky:gold):color;
  if(round){
    // Two stacked sections, never two roofs sharing one plane.
    disc(n,0,0,0,w/2,.095,ink);disc(n,0,.095,0,w/2-.024,h-.095,tint);
    ring(n,0,h,0,w/2-.17,cream);
  }else{
    panel(n,0,0,0,w,.105,d,ink);panel(n,0,.092,0,w-.036,h-.092,d-.036,tint);
    for(const s of [-1,1])panel(n,s*(w/2-.15),h,0,.09,.026,d-.28,cream);
  }
  light(n,0,h,-d*.38);
  if(id==='scales'){for(const s of [-1,1])line(n,s*1.53,h,0,2.85,gold);panel(n,0,h+2.8,0,3.12,.09,.11,ink)}
  if(id==='wheel'){for(const s of [-1,1])line(n,s,.08,-.76,1.02,gold);panel(n,0,.95,-.76,2.15,.28,.14,rose);ball(n,0,.66,-.76,.18,gold)}
  if(id==='zipper')panel(n,i%2?.67:-.67,h,0,.8,.04,.66,ink);
  if(id==='page')for(let j=0;j<3;j++)panel(n,0,h,.31*j-.26,1.2-j*.19,.025,.09,cream);
  if(id==='egg')for(let j=0;j<3;j++){
    const m=fracture(K,1.36,.037,0x764433);
    m.rotation.order='YXZ';m.rotation.y=j*T/3+.32;m.rotation.x=-PI/2;
    put(n,m,0,h+.008,0);special.push(m);loose.add(m);
  }
  if(id==='page'){
    panel(n,-.69,h+.005,0,.07,.022,1.21,rose);
    panel(n,.52,h+.005,.54,.17,.026,.3,rose);
  }
  if(id==='rail')for(let j=0;j<4;j++)disc(n,0,.11+j*.11,0,1.52,.058,cream);
  if(id==='shy'){for(let j=0;j<6;j++)ball(n,cos(j*T/6),h,sin(j*T/6),.18,0xff9fcb);disc(n,0,h,0,.33,.06,gold)}
  if(id==='dragon'){if(i===6){for(const s of [-1,1]){eye(n,s*.55,.82,.46);put(n,K.cone(.2,.7,gold),s*.7,.55,-.43)}special.push(pivot(n,0,h,.65));ball(special[0],0,.45,0,.62,rose);ball(special[0],0,.35,0,.42,gold)}
   else panel(n,0,h,0,.52,.055,1.08,i%2?cream:gold)}
  if(id==='candle'){
   for(let j=0;j<5;j++)disc(n,0,.38+j*.58,0,1.68,.12,cream);
   const flame=pivot(n,0,h,0);special.push(flame);ball(flame,0,.41,0,.38,gold);put(flame,K.cone(.36,.79,0xff6130),0,.48,0);
  }
  if(id==='toast'){panel(n,0,h,0,2.32,.035,1.44,cream);panel(n,0,h+.035,0,.75,.045,.57,gold)}
  if(id==='chime'&&!i){for(let j=0;j<3;j++)panel(n,0,.12+j*.12,0,3.05,.05,2.45,cream);disc(n,0,h,0,.53,.08,rose)}
  if(id==='kite'){for(let j=0;j<5;j++){const m=panel(n,sin(j)*.2,-.35*j-.035,-1.25,.4,.09,.28,j%2?cream:gold);m.rotation.y=j}}
  if(id==='jaw'){for(const s of [-1,1]){if(i)eye(n,s*.9,h+.15,2);for(let j=0;j<6;j++){const q=put(n,K.cone(.2,.49,cream),s*1.65,i?0:h,j*.89-2.21);if(i)q.rotation.x=PI}}}
  if(id==='compass'||id==='chute'){
    const a=pivot(n,0,h+.04,0);special.push(a);
    panel(a,0,0,0,.2,.05,2.05,ink);
    for(const s of [-1,1])panel(a,s*.29,.01,.75,.15,.06,.92,rose).rotation.y=-s*.74;
    disc(a,0,.05,0,.23,.05,gold);
  }
 }
 if(id==='wheel'){put(g,K.torus(3.4,.12,ink),0,-.12,-1.23);special.push(pivot(g,0,3.4,-1.23));panel(special[0],0,-3.4,0,.1,6.8,.12,gold);panel(special[0],0,-.05,0,6.8,.1,.15,gold)}
 if(id==='cradle'){
   panel(g,0,4.8,0,8,.24,.26,gold);
   for(let i=0;i<4;i++){
    const x=(i-1.5)*1.3,n=pivot(g,x,4.8,0);special.push(n);line(n,0,-3.58,0,3.58,ink);
    ball(n,0,-3.61,0,.64,i===0||i===3?rose:sky);eye(n,0,-3.56,.52);light(n,0,-3.25,-.5);
   }
 }
 if(id==='lens'){
  const n=pivot(g,0,0,0);special.push(n);ring(n,0,.04,0,1.24,rose);ring(n,0,.05,0,.82,gold);
  const m=pivot(n,0,5,0);ring(m,0,0,0,1.24,ink);disc(m,0,0,0,1.2,.08,K.mat(sky,{transparent:true,opacity:.35}));panel(m,1.6,0,0,1,.15,.2,gold);
  const beam=disc(n,0,0,0,1.18,5,K.mat(gold,{transparent:true,opacity:.28,depthWrite:false}));special.push(beam);loose.add(beam);
 }
 if(id==='rail'||id==='kite'){for(const s of [-1,1]){panel(g,0,-.21,s*4,3.2,.2,.39,ink);light(g,0,.1,s*4)}}
 if(id==='toast')panel(g,0,0,0,3,.25,2.1,rose);
 g.userData.refs={nodes,lamps,special,pivots,loose};
 return g;
}
class Toy extends Mech{
 constructor(part,ctx,spec){
  super(part,ctx);this.spec=spec;
  this.hits=limit(Math.round(num(part,'landings',3)),1,12);
  this.smash=bool(part,'poundBreak',true);
  this.repair=bool(part,'repair',true);
  this.pages=limit(Math.round(num(part,'openPages',2)),1,spec[5].length);
  this.turn=part.props?.turn||'jump';
  this.force=limit(num(part,'force',1),.25,3);
  this.period=limit(num(part,'period',spec[4]),.8,24);this.sign=bool(part,'reverse',false)?-1:1;
  this.baked=bakeRigidParts(this.object3D,this.refs.pivots,this.refs.loose);
  this.mats=[jade,gold,rose].map(c=>ctx.kit.mat(c,{emissive:c&0x443322}));
  this.reset=()=>{this.age=-1;this.value=0;this.count=0;this.last=-1;this.angle=0;this.direction=1;this.cool=0;this.spin=false;this.tx=this.tz=0};
  this.reset();ctx.events?.on?.('respawn',this.reset);
 }
 dispose(){this.ctx.events?.off?.('respawn',this.reset);for(const mesh of this.baked)mesh.geometry.dispose();super.dispose?.()}
 move(i,x,y,z,on=true){
  const o=this.colliderDescs[i].offset,n=this.refs.nodes[i];
  o[0]=x;o[1]=y;o[2]=z;n.position.set(x,y,z);
  if(n.visible!==on){n.visible=on;this.setColEnabled(i,on)}
 }
 step(dt){
  const [id,,,,,pieces]=this.spec,{special:m,lamps}=this.refs,p=this.player,l=this.playerLocal();
  const x=l?.x??100,y=l?.y??100,z=l?.z??100;
  const gc=p?.groundCollider??p?.body?.groundCollider;
  const k=p?.grounded&&gc?.owner===this?this.colliders.indexOf(gc):-1;
  const land=k>=0&&this.last!==k,pound=land&&p.state==='poundLand',spin=k>=0&&p.isSpinning;
  const u=dt/this.period,t=this.t/this.period,a=T*t*this.sign;
  const fire=(vx,vy,vz)=>{if(this.cool<=0&&p){this.cool=.5;p.launch?.(dirWorld(this.yaw,vx*this.force,vy*this.force,vz*this.force),{lockMs:155});this.sfx('jump2');this.burst('star',p.pos.clone(),{count:6})}};
  if(this.age>=0)this.age+=u;
  this.cool-=dt;
  let alert=0;
  switch(id){
   case 'scales':
    this.value=limit(this.value+(k>=0?k?1:-1:-this.value)*u*1.8,-1,1);
    this.move(0,-1.95,1+this.value,0);this.move(1,1.95,1-this.value,0);alert=abs(this.value)>.7?1:0;break;
   case 'zipper':
    if(land&&this.age<0){this.age=0;this.count=k;this.sfx('door')}
    if(this.age>2)this.age=-1;
    for(let i=0;i<pieces.length;i++){
     const b=this.age<0?0:this.age-abs(i-this.count)*min(.104,.84/pieces.length);
     const v=ease((b-.15)*3)*(1-ease((this.age-1.45)*2));
     this.move(i,pieces[i][0]+(i%2?-1:1)*v*3.6,-v*.6,pieces[i][2]);
     lamps[i].material=this.mats[b<=0?0:v>.25?2:1];
    }break;
   case 'wheel':
    for(let i=0;i<4;i++){const v=a+i*PI/2;this.move(i,3.4*sin(v),3.4+3.4*cos(v),0)}m[0].rotation.z=-a;break;
   case 'stair':
    if(land){this.count=k;this.age=0;this.sfx('ui',{pitch:.72+k*.18})}
    for(let i=0;i<pieces.length;i++){
     const goal=this.age<0?0:limit((i-this.count)*this.sign,-1,2)*ease(this.age*1.4)*1.54;
     const v=this.refs.nodes[i].position.y;
     this.move(i,pieces[i][0],v+limit(goal-v,-dt*4,dt*4),pieces[i][2]);
    }
    if(this.age>2&&k<0)this.age=-1;break;
   case 'toast':
    if(land&&this.age<0)this.age=0;
    this.move(0,0,1-.79*ease(this.age*1.3)*(1-ease((this.age-.81)*5)),0);
    if(this.age>.82&&this.age<1.1&&k===0)fire(0,23,0);
    if(this.age>1.1&&this.age<1.6&&k===0)hurtPlayer(this.ctx,this.pos);
    alert=this.age>1.05?2:this.age>.25?1:0;if(this.age>1.65)this.age=-1;break;
   case 'rail':
    if(spin&&!this.spin){this.direction*=-1;this.sfx('door')}
    this.value=limit(this.value+(k===0?this.direction:-.42)*u);
    this.move(0,0,0,-4+8*this.value);alert=this.value>.82?1:0;
    if(this.value>=1&&k===0){fire(0,11,8);this.direction=1}
    if(this.value===0&&k<0)this.direction=1;break;
   case 'shy':
    for(let i=0;i<pieces.length;i++){
     const [xx,,zz]=pieces[i],dx=xx-x,dz=zz-z,dist=hypot(dx,dz),f=(p?.yaw||0)-this.yaw;
     const hide=k!==i&&dist>1.12&&dist<4&&dx*sin(f)+dz*cos(f)>dist*.57;
     const v=this.refs.nodes[i].position.y;
     this.move(i,xx,limit(v+(hide?-1:1)*u*6,-2,0),zz);lamps[i].material=this.mats[hide?2:0];
    }break;
   case 'egg':
    if(land&&this.age<0){this.count+=pound&&this.smash?this.hits:1;this.sfx('kick');if(this.count>=this.hits)this.age=0}
    if(this.repair&&this.age>1){this.age=-1;this.count=0}
    this.move(0,0,0,0,this.age<.1);alert=min(2,Math.ceil(2*this.count/this.hits));m.forEach((q,i)=>q.visible=i<Math.ceil(3*this.count/this.hits));break;
   case 'page':{
    const end=pieces.length-1,dir=this.sign;
    if(land){this.count=k;this.age=0}
    if(this.last>=0&&k<0&&(this.turn==='departure'||p?.vel.y>1)){
      this.age=0;this.count=limit(this.last+dir,0,end);this.sfx('ui')
    }
    if(this.age>3&&k<0)this.age=-1;
    const cur=this.age<0?(dir>0?0:end):this.count;
    for(let i=0;i<pieces.length;i++){
     const delta=(i-cur)*dir;
     const show=(delta>=0&&delta<this.pages)||(this.age>=0&&this.age<.16&&delta===-1);
     const [px,base,pz]=pieces[i],v=this.refs.nodes[i].position.y-base;
     const next=limit(v+(show?1:-1)*dt*10,-1.7,0);
     this.move(i,px,base+next,pz,show||next> -1.68);
    }break}
   case 'dragon':{
    for(let i=0;i<7;i++)this.move(i,1.62*sin(a-i*.64),.24*sin(a*2-i*.64),pieces[i][2]);
    const f=t%1,head=this.refs.nodes[6].position;m[0].visible=f>.78;alert=f>.78?2:f>.56?1:0;
    m[0].scale.setScalar(.5+.65*sin((f-.78)*PI/.22));
    if(f>.78&&y>head.y-.9&&y<head.y+1.7&&hypot(x-head.x,z-head.z-.65)<1)hurtPlayer(this.ctx,this.world(head.x,head.y,head.z));break}
   case 'candle':
    if(spin)this.age=0;
    m[0].visible=this.age<0||this.age>1;m[0].scale.y=1+.14*sin(a*16);
    if(m[0].visible&&hypot(x,z)<.67&&y>2.85-this.value&&y<4.1-this.value&&!p.isSpinning)hurtPlayer(this.ctx,this.pos);
    this.value=limit(this.value+(k===0?(m[0].visible?1:0):-.46)*u*3,0,3);
    this.move(0,0,-this.value,0);alert=m[0].visible?1:0;break;
   case 'chime':
    if(pound&&k===0){this.age=0;this.sfx('jump2')}
    this.move(0,0,this.age<0?0:-.3*(1-ease(this.age*5)),-2.4);
    this.move(1,0,3.7*ease(this.age*4)*(1-ease((this.age-.59)*2.5)),2.4);alert=this.age>.55&&this.age<1?1:0;break;
   case 'cradle':
    for(let i=0;i<4;i++){
     const v=i===0?min(0,sin(a))*1.06:i===3?max(0,sin(a))*1.06:0;
     m[i].rotation.z=v;
     const xx=m[i].position.x+3.61*sin(v),yy=4.8-3.61*cos(v);
     if(hypot(x-xx,z,max(0,y-yy,yy-y-1.44))<.93)hurtPlayer(this.ctx,this.world(xx,yy,0));
    }break;
   case 'lens':{
    const f=t%1,near=abs(x)<5&&abs(z)<5&&y<6&&y> -1;
    if(f<.6&&near){this.tx+=(x-this.tx)*(1-Math.exp(-5*dt));this.tz+=(z-this.tz)*(1-Math.exp(-5*dt))}
    m[0].position.set(this.tx,0,this.tz);m[1].visible=f>.62;
    m[1].scale.y=f>.82?1:.05;
    if(f>.82&&near&&hypot(x-this.tx,z-this.tz)<1.35)hurtPlayer(this.ctx,this.world(this.tx,0,this.tz));break}
   case 'kite':
    this.value=limit(this.value+(k===0?1:-.52)*u);
    this.move(0,0,2.3-2.18*this.value+.24*sin(a),7*this.value-3.5);alert=this.value>.74?1:0;break;
   case 'compass':{
    if(spin&&!this.spin){this.angle+=PI/2;this.sfx('ui',{pitch:1.4})}
    const n=m[0];n.rotation.y+=(this.angle-n.rotation.y)*(1-Math.exp(-10*dt));
    if(hypot(x,z)<2.1&&y>.25&&y<3){
      const f=limit((y-.25)*1.5,.2,1)*dt*32/this.period;
      p.vel.add(dirWorld(this.yaw+n.rotation.y,0,0,f));alert=1;
    }break}
   case 'chute':{
    if(land)this.age=0;
    if(k<0){this.age=-1;this.angle=this.sign*(Math.floor(t*3)%3-1)*PI*.31}
    m[0].rotation.y=this.angle;
    if(k===0&&this.age>.16){fire(13*sin(this.angle),14,13*cos(this.angle));this.age=-1}
    alert=this.age>=0?1:0;break}
   case 'jaw':
    if(this.age<0&&abs(x)<2&&abs(z)<2.95&&y>-.1&&y<3.8)this.age=0;
    if(this.age>1.65)this.age=-1;
    this.move(1,0,4-3.55*ease((this.age-.6)*3)*(1-ease((this.age-1.12)*2)),0);
    alert=this.age>.61?2:this.age>=0?1:0;
    if(abs(x)>1.38&&abs(x)<2&&abs(z)<2.7&&y>-.1&&y<.88)hurtPlayer(this.ctx,this.pos);break;
  }
  if(id!=='zipper'&&id!=='shy')for(const lamp of lamps)lamp.material=this.mats[alert];
  this.last=k;this.spin=spin;
 }
}
const number=(label,value,min,max,step=1)=>({label,type:'number',default:value,min,max,step});
const toggle=(label,value)=>({label,type:'bool',default:value});
const pick=(label,options)=>({label,type:'select',options,default:options[0]});
function configured(spec,p){
 const id=spec[0];
 if(!['page','zipper','stair','shy'].includes(id))return spec;
 const n=limit(Math.round(num(p,'platforms',spec[5].length)),2,32);
 const layout=p.props?.layout,step=limit(num(p,'stride',1),1,3);
 const pieces=row(n,(i,k)=>{
   const [,y,,w,d,h,round]=spec[5][0];
   const dz=({page:1.68,zipper:1.25,stair:1.66,shy:3})[id];
   let x=id==='page'?(i%2?1:-1)*1.06:id==='shy'?k%2*.72:0;
   if(layout==='straight')x=0;
   if(layout==='wave')x=2.3*sin(k*.86);
   if(layout==='diagonal')x=k*1.04;
   if(layout==='zigzag')x=(i%2?1:-1)*1.06;
   return [x,y+(id==='page'?i*limit(num(p,'rise',0),0,2):0),k*dz*step,w,d,h,round];
 });
 return [...spec.slice(0,5),pieces];
}
export const playhouse=toys.map(spec=>{
 const [id,label,description,,period,pieces]=spec;
 const bounds=(i,j)=>max(1,...pieces.map(v=>abs(v[i])*2+v[j]));
 return {id:'ph_'+id,label,description,category:'obstacles',tags:['hazard','playhouse','kinetic',id],noBatch:true,scaleMode:id==='wheel'||id==='cradle'?'uniform':pieces.some(v=>v[6])?'radial':'xz',
 size:id==='lens'?[10,5,10]:id==='cradle'?[8,5,1.4]:[bounds(0,3),max(1,...pieces.map(v=>v[1]+v[5])),bounds(2,4)],
 ...(['page','zipper','stair','shy'].includes(id)?{sizeFor:p=>{
   const list=configured(spec,p)[5];
   return [max(...list.map(v=>abs(v[0])*2+v[3])),max(...list.map(v=>v[1]+v[5])),max(...list.map(v=>abs(v[2])*2+v[4]))];
 }}:{}),
 props:{
 ...(['page','zipper','stair','shy'].includes(id)?{
 platforms:number('Platforms',pieces.length,2,32),stride:number('Spacing ×',1,1,3,.05),
 layout:pick('Arrangement',['original','straight','zigzag','wave','diagonal'])}:{}),
 ...(id==='page'?{openPages:number('Open pages',2,1,32),rise:number('Rise per step',0,0,2,.1),turn:pick('Turn page on',['jump','departure'])}:{}),
 ...(id==='egg'?{landings:number('Hits to break',3,1,12),poundBreak:toggle('Pound breaks instantly',true),repair:toggle('Rebuild',true)}:{}),
 ...(['rail','toast','chute'].includes(id)?{force:number('Launch ×',1,.25,3,.05)}:{}),
 period:{type:'number',label:'Timing (s)',min:.8,max:24,step:.1,default:period},...(['wheel','stair','page','dragon','chute','cradle'].includes(id)?{reverse:{type:'bool',label:'Reverse',default:false}}:{})},
 buildMesh:(p,K)=>make(K,configured(spec,p)),
 colliders:p=>configured(spec,p)[5].map(([x,y,z,w,d,h,round])=>round?cyl(w/2,h,[x,y,z]):box(w,h,d,[x,y,z])),
 create:(p,ctx)=>new Toy(p,ctx,configured(spec,p))};
});
