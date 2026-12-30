import {targetOptions} from '../systems/hub.js';
import {MoonPath} from '../play/surfaceMoon.js';
import shotIds from './orbitShots.json' with {type:'json'};
import {orbitSettings,uncoupledSetting} from './orbitSettings.js';
import {kartOnlySetting} from '../play/kartOnly.js';
import * as T from 'three';
import {terrainBall} from '../gfx/terrainBall.js';
import {GRASS_DESIGN} from '../gfx/terrainBlock.js';
import {Entity} from '../play/Entity.js';
import {box,sphere} from '../collision/shapes.js';

export const vectors={down:[0,-1,0],up:[0,1,0],left:[-1,0,0],right:[1,0,0],front:[0,0,1],back:[0,0,-1]};
const dirs=Object.keys(vectors),navy=0x233254,mint=0x5ff6da,gold=0xffc04a,pink=0xff5477;
const num=(label,value,min,max,step=1)=>({type:'number',label,default:value,min,max,step});
const sel=(label,value,options=dirs)=>({type:'select',label,default:value,options,tip:'Directions use world axes. Front is +Z and back is −Z.'});
const text=(label,value,tip)=>({type:'text',label,default:value,tip});
const channel=label=>({type:'channel',label,default:''});
const group=text('Gravity group','A','Link fields, switches and indicators by giving them the same name.');
const control={group,signal:channel('Override while ON'),override:sel('Override direction','up'),enemies:{type:'bool',label:'Turn enemies and villagers',default:false,tip:'Enemies, villagers and other characters stand on it as Lad does. In a level from the old game, its own planets still leave villagers alone.'},kartOnly:kartOnlySetting,strength:num('Pull ×',1,.25,3,.05),priority:num('Priority',0,-20,20)};
const place=(g,m,x,y,z)=>{m.position.set(x,y,z);g.add(m);return m};
function arrow(k,dir,color=mint){
 const g=k.group(),m=k.mat(color,{emissive:color,emissiveIntensity:.28});
 place(g,k.cyl(.088,.088,.65,m,8),0,-.51,0);
 place(g,k.cone(.29,.43,m,8),0,.13,0);
 g.name='needle';g.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...(vectors[dir]||vectors.down)));
 return g;
}
function ring(k,r,t,c){
 const m=k.torus(r,t,c);m.geometry.translate(0,-r-t,0);return m;
}
function guide(p,k){
 const g=k.group(),b=new T.BoxGeometry(12,10,12);
 const lines=new T.LineSegments(new T.EdgesGeometry(b),new T.LineBasicMaterial({color:mint}));
 b.dispose();place(g,lines,0,5,0);
 place(g,arrow(k,p.props?.direction),0,5,0);
 g.userData.editorOnly=true;return g;
}
function disc(k,dir,pad){
 const g=k.group();
 place(g,k.cyl(1.07,1.12,.16,navy,24),0,0,0);
 place(g,k.cyl(.92,.98,.1,pad?gold:mint,24),0,.16,0);
 place(g,k.cyl(.78,.78,.04,navy,24),0,.26,0);
 for(let i=0;i<8;i++){
   const a=i*Math.PI/4;place(g,k.box(.11,.04,.15,0xffffff),Math.sin(a)*.85,.25,Math.cos(a)*.85).rotation.y=a;
 }
 const halo=place(g,ring(k,.79,.044,pad?gold:mint),0,1.22,0);halo.name='halo';
 place(g,arrow(k,dir),0,1.22,0);
 return g;
}
function robot(k){
 const g=k.group();
 place(g,k.roundedBox(1.65,1.2,1.36,.28,navy),0,.17,0);
 place(g,k.roundedBox(1.78,.53,1.44,.2,gold),0,.92,0);
 place(g,k.roundedBox(1.27,.42,.2,.08,0x131933),0,.75,.67);
 for(const x of [-1,1]){
   place(g,k.box(.24,.11,.06,mint),x*.28,.92,.78);
   place(g,k.cyl(.25,.32,.64,gold,10),x*.99,.44,0);
   place(g,k.cyl(.25,.18,.17,mint,10),x*.99,.28,0);
 }
 place(g,k.cyl(.63,.57,.19,0xf8f1d8,24),0,.035,0);
 place(g,k.cyl(.49,.44,.08,pink,24),0,-.02,0).name='core';
 place(g,k.cyl(.22,.21,.09,0xffefd7,18),0,-.04,0);
 place(g,k.cone(.29,.42,0xe4ecff,8),0,1.43,0);
 return g;
}
export class GravityPart extends Entity{
 constructor(part,ctx){
  super(part,ctx);
  this.noBatch=true;this.alwaysActive=true;
  this.needle=this.object3D.getObjectByName('needle');
  this.halo=this.object3D.getObjectByName('halo');
  this.hp=part.props?.hits||1;
  this.movesAir=part.type==='gravity_shape'||!!part.props?.coreOnly; // a pull with nothing solid, see World._syncColliders
 }
}
const def=(id,label,description,size,scaleMode,props,buildMesh,colliders,category='contraptions')=>({
 id,label,description,size,scaleMode,props,buildMesh,colliders,category,tags:['gravity','orbit','chamber','magnet','gravity lab'],tier:0,
 create:(p,c)=>new GravityPart(p,c)
});
const gravityDefs=[
 def('gravity_ribbon','Ribbon Moon','Walk the outside or the inside of a ring. The figure eight crosses over itself on a high bridge.',[22,4,22],'uniform',
 {...orbitSettings,lengthFactor:num('Loop length ×',1,.9,1.5,.05),path:{type:'select',label:'Route',options:['ring','eight'],default:'ring'},style:sel('Palette','lagoon',['lagoon','sherbet','midnight']),reach:num('Atmosphere (m)',8,1,100),strength:control.strength,enemies:control.enemies,kartOnly:control.kartOnly,priority:control.priority,enable:channel('Only active while ON')},(p,k)=>{
  const curve=new MoonPath(p.props?.path==='eight',p.props?.lengthFactor),g=k.group();
  const colors={lagoon:[0x35b9bf,0x94f3ce],sherbet:[0xff7377,0xffdc96],midnight:[0x484891,0x999af4]}[p.props?.style]||[0x35b9bf,0x94f3ce];
  const geo=new T.TubeGeometry(curve,160,2,32,true);
  const attr=[];
  for(let i=0;i<=160;i++)for(let j=0;j<=32;j++){
   const a=new T.Color(colors[0]).lerp(new T.Color(colors[1]),(i%16===0||i%16===1)?1:((i>>2)+(j>>2))%2*.24);
   attr.push(a.r,a.g,a.b);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(attr,3));
  g.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.78})));return g;
 },p=>new MoonPath(p.props?.path==='eight',p.props?.lengthFactor).getSpacedPoints(96).slice(0,-1).map(v=>sphere(2,[v.x,v.y-2,v.z]))),
 def('gravity_sling','Orbit Sling','Choose a flight destination to soar to another area. Leave it on Local launch to follow the arrow. Release movement to coast. Orbit assist steers a circular path until its timer ends or you press jump.',[2.4,2.4,2.4],'uniform',
 {target:{type:'select',label:'Flight destination',default:'',tip:'Add another area in Areas, then choose its Start or a named Entrance.',get options(){return [{value:'',label:'Local launch'},...targetOptions({saved:false}).filter(o=>o.value.startsWith('area:'))]}},
 flightTime:{...num('Flight time (s)',2.6,.8,6,.1),showIf:p=>!!p.props?.target},flightHeight:{...num('Flight height (m)',16,2,60,.5),showIf:p=>!!p.props?.target},
 orbitTime:num('Orbit assist (s)',0,0,20,.25),altitude:num('Orbit altitude',2,.6,15,.25),speed:num('Tangent speed',19,0,65,.5),lift:num('Lift speed',10,0,50,.5),reach:num('Trigger radius',1.15,.25,5,.05),lock:num('Steering delay (s)',.45,0,3,.05),enable:channel('Only active while ON'),output:channel('Pulse on launch')},(p,k)=>{
  const g=k.group(),m=place(g,ring(k,1.03,.12,0x3984ec),0,0,0);m.name='halo';
  place(g,ring(k,.84,.04,mint),0,0,0);
  place(g,arrow(k,'front',gold),0,0,0);
  for(const x of [-1,1])place(g,k.roundedBox(.24,.6,.5,.1,navy),x,-.3,0);
  return g;
 },()=>[]),
 def('gravity_battery','Comet Battery','Fire a spread along the local horizon. Rotate for bearing. Tune each projectile independently of its original weapon.',[2,2,2],'uniform',
 {ammo:{type:'select',options:shotIds,searchable:true,default:'cb_foe_bolt',label:'Projectile'},speed:num('Shot speed',13,1,100,.5),
 shotSize:num('Shot size ×',1,.25,4,.05),lift:num('Lift speed',2,-40,40,.5),gravity:num('Drop acceleration',12,0,90,.5),damage:num('Damage',1,0,10),
 life:num('Lifetime (s)',3,.1,20,.1),count:num('Spread count',1,1,9),arc:num('Spread angle',30,0,360),period:num('Repeat (s)',2,.25,30,.05),
 enable:channel('Only active while ON'),output:channel('Pulse on volley')},(p,k)=>{
  const g=k.group();place(g,k.roundedBox(1.52,1.28,1.34,.26,navy),0,-.64,0);
  const m=place(g,ring(k,.62,.11,pink),0,0,.68);m.name='halo';
  place(g,k.cyl(.38,.38,.21,gold,12),0,0,.67).rotation.x=Math.PI/2;
  for(const x of [-1,1])place(g,k.roundedBox(.23,.77,.71,.09,gold),x*.76,-.38,0);
  return g;
 },()=>[]),
 def('gravity_field','Gravity Field','Stand on walls or the ceiling. Stretch the field slightly past every surface of the room. Highest priority wins.',[12,10,12],'xyz',
 {direction:sel('Pull toward','down'),...control,enable:channel('Only active while ON'),entered:channel('Pulse on entry')},guide,()=>[]),
 def('gravity_switch','Gravity Dial','Step on the dial to advance its group. An external pulse works from any distance. The floating arrow previews the next pull.',[2.3,2.1,2.3],'uniform',
 {group,sequence:text('Cycle','down, up','Comma-separated choices in order: down, up, left, right, front, back. Start with the field’s initial direction.'),advance:channel('Advance on rising edge'),reset:channel('Reset on rising edge'),output:channel('Pulse on change'),brake:{type:'bool',label:'Brake on contact',default:true},remote:{type:'bool',label:'Remote only',default:false},reach:num('Trigger radius',1.12,.5,5,.1)},(p,k)=>disc(k,'up',true),p=>[box(1.75,.3,1.75)]),
 def('gravity_relay','Orbit Relay','A floating dial for walls, ceilings and midair routes. Fly through the gold ring to change direction.',[2,2,2],'uniform',
 {group,sequence:text('Cycle','down, up','Use down, up, left, right, front and back in any order.'),reach:num('Trigger radius',1.4,.5,5,.1),output:channel('Pulse on change')},(p,k)=>{
  const g=k.group(),halo=place(g,ring(k,.89,.079,gold),0,0,0);halo.name='halo';
  place(g,ring(k,.84,.038,mint),0,0,0).rotation.y=Math.PI/2;
  place(g,arrow(k,'up'),0,0,0);return g;
 },()=>[]),
 def('gravity_compass','Gravity Compass','The arrow follows a gravity group. Use its output to open a gate or start a trap in a chosen orientation.',[2.3,2.1,2.3],'uniform',
 {group,when:sel('Detect','up'),output:channel('While pointing this way')},(p,k)=>disc(k,'down',false),()=>[]),
 def('gravity_bot','Rivet Warden','An armoured hover robot. Turn gravity toward the ceiling and land feet-first on the red belly. The crown and sides hurt.',[2.6,1.9,1.5],'uniform',
 {hits:num('Core hits',1,1,8),damage:num('Armour damage',1,0,5),range:num('Patrol distance',0,0,20,.5),period:num('Patrol seconds',5,1,30,.5),output:channel('On defeat')},(p,k)=>robot(k),()=>[],'enemies'),
 // legacy: the Build 42 planet. The remade one is gravity_planetoid (systems/pieceEra.js)
 def('gravity_planet','Pocket Planet','Walk all the way around a little round world. Place Lad just above the north pole. The pull extends beyond the surface.',[16,16,16],'uniform',
 {...orbitSettings,spots:num('Surface spots',44,0,80),spotSize:num('Spot size ×',1,.35,1.2,.05),coreOnly:{type:'bool',default:false,label:'Gravity only',tip:'Remove the solid globe. Build your own terrain around the centre.'},reach:num('Atmosphere (m)',10,1,100),strength:control.strength,enemies:control.enemies,kartOnly:control.kartOnly,priority:control.priority,enable:channel('Only active while ON'),gravityUncoupled:uncoupledSetting,style:sel('Landscape','orchard',['orchard','moon','candy'])},(p,k)=>{
  if(p.props?.coreOnly){
   const g=k.group(),wire=new T.Mesh(new T.SphereGeometry(8,16,12),new T.MeshBasicMaterial({color:mint,wireframe:true,transparent:true,opacity:.28}));
   place(g,wire,0,8,0);place(g,k.cyl(.45,.45,.8,gold,12),0,7.6,0);
   g.userData.editorOnly=true;return g;
  }
  const g=k.group(),[base,patch,accent]=({moon:[0x8996bd,0x7081a3,0xbccae0],candy:[0xffabc0,0xf5769d,0xffea9e],orchard:[0x7bcf72,0x53b996,0xffea82]})[p.props?.style]||[0x7bcf72,0x53b996,0xffea82];
  const core=new T.Mesh(new T.SphereGeometry(8,64,40),k.mat(base));place(g,core,0,8,0);core.receiveShadow=true;
  // Two curved decal batches replace 44 intersecting ellipsoids. Follow
  // the sphere in concentric strips so even a large patch clears the skin.
  const count=Math.min(80,p.props?.spots??44),size=Math.min(1.2,p.props?.spotSize??1);
  const batches=[[],[]],Y=new T.Vector3(0,1,0);
  for(let i=0;i<count;i++){
   const y=1-2*(i+.5)/count,a=2.399963*i,r=Math.sqrt(1-y*y);
   const n=new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
   const q=new T.Quaternion().setFromUnitVectors(Y,n);
   const points=batches[i%5?0:1];
   const at=(t,s)=>new T.Vector3(Math.cos(t)*s*size*(.44+i%3*.25),8,Math.sin(t)*s*size*(.39+i%4*.12)).setLength(8.04).applyQuaternion(q);
   for(let j=0;j<16;j++){
    const t=j*Math.PI/8,u=(j+1)*Math.PI/8;
    const a=at(t,.5),b=at(u,.5),c=at(t,1),d=at(u,1);
    for(const v of [at(0,0),b,a,a,b,c,b,d,c])points.push(v.x,v.y,v.z);
   }
  }
  batches.forEach((v,i)=>{
   if(!v.length)return;
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
   const normal=v.map(x=>x/8.04);geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
   place(g,new T.Mesh(geo,k.mat(i?accent:patch)),0,8,0).receiveShadow=true;
  });
  return g;
 },p=>p.props?.coreOnly?[]:[sphere(8)],'land'),
 def('gravity_planetoid','Planetoid','Walk all the way around a little round world of grassy ground. Place Lad just above the north pole. The pull extends beyond the surface.',[16,16,16],'uniform',
 {...orbitSettings,coreOnly:{type:'bool',default:false,label:'Gravity only',tip:'Remove the solid globe. Build your own terrain around the centre.'},reach:num('Atmosphere (m)',10,1,100),strength:control.strength,enemies:control.enemies,kartOnly:control.kartOnly,priority:control.priority,enable:channel('Only active while ON'),gravityUncoupled:uncoupledSetting},(p,k)=>{
  if(p.props?.coreOnly){
   const g=k.group(),wire=new T.Mesh(new T.SphereGeometry(8,16,12),new T.MeshBasicMaterial({color:mint,wireframe:true,transparent:true,opacity:.28}));
   place(g,wire,0,8,0);place(g,k.cyl(.45,.45,.8,gold,12),0,7.6,0);
   g.userData.editorOnly=true;return g;
  }
  // the same ground as the terrain blocks, all the way round (gfx/terrainBall.js): built in metres, so the grass keeps its size
  const s=(p.scale||[1,1,1]).map(v=>+v||1);
  return terrainBall(8*s[0],8*s[1],{scale:s,palette:p.props?.$look?.palette,seed:p.id});
 },p=>p.props?.coreOnly?[]:[sphere(8)],'land')
];

for(const id of ['gravity_planet','gravity_planetoid']){ // An uncoupled Planetoid has no pull left to set
 const q=gravityDefs.find(d=>d.id===id).props;
 for(const k of [...Object.keys(orbitSettings),'reach','strength','enemies','kartOnly','priority','enable','coreOnly'])q[k]={...q[k],showIf:p=>!p.props?.gravityUncoupled};
}
// A newly placed Planetoid holds everyone (the editor writes this into it). One placed before that says nothing, or Off, and stays as it was
{const q=gravityDefs.find(d=>d.id==='gravity_planetoid').props;q.enemies={...q.enemies,default:true,defaultFor:p=>Object.hasOwn(p?.props||{},'enemies')}}
Object.assign(gravityDefs.find(d=>d.id==='gravity_planetoid'),{palette:[{key:'grass',label:'Grass',design:()=>GRASS_DESIGN}],tags:['gravity','orbit','magnet','gravity lab','planet','moon','world','pocket planet','terrain','grass']});
gravityDefs.find(d=>d.id==='gravity_ribbon').measures={x:'lengthFactor'};
gravityDefs.find(d=>d.id==='gravity_ribbon').sizeFor=p=>p.props?.path==='eight'?[28*(p.props.lengthFactor||1)+4,12,22]:[18*(p.props?.lengthFactor||1)+4,4,22];
for(const k of ['orbitTime','altitude','speed','lift','lock'])gravityDefs.find(d=>d.id==='gravity_sling').props[k].showIf=p=>!p.props?.target;
export default gravityDefs;
