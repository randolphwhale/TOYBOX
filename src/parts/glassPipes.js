import * as T from 'three';
import {PipeGlass,PipeBand} from './glassFinish.js';
import {kind,names,offset,span,vector,minSpan,maxSpan} from './glassRoute.js';
export {pipeSockets} from './glassRoute.js';
export {pipeNetwork} from '../play/pipes/network.js';
import {Entity} from '../play/Entity.js';
const V=T.Vector3,Y=new V(0,1,0),Z=new V(0,0,1);
const tones={lagoon:0x22b9b0,berry:0xf25472,honey:0xf9ac30,iris:0x8472ec,sky:0x419bea};
const radius=.99;
const ring=(r,t)=>new T.TorusGeometry(r,t,7,32);
const mat=(color,opacity=1)=>new T.MeshStandardMaterial({color,roughness:.32,transparent:opacity<1,opacity,depthWrite:opacity===1,side:opacity===1?T.FrontSide:T.DoubleSide});
function mesh(p){
 const root=new T.Group(),k=kind(p),t=p.props||{},accent=tones[t.trim]||tones.lagoon;
 const body=new T.Group();body.position.copy(offset);root.add(body);
 const glass=new PipeGlass(),rim=new PipeBand(accent),collar=new PipeBand(0xfffbe8);
 const white=mat(0xfffbe8),dark=mat(0x244769);
 const glow=new T.MeshBasicMaterial({color:0xfffbdc});
 const silver=mat(0xe5fbff,.78);
 silver.forceSinglePass=true;
 const add=(g,m,pos,axis=Z,parent=body)=>{
  const b=new T.Mesh(g,m);b.position.copy(pos);b.quaternion.setFromUnitVectors(Z,axis);parent.add(b);return b;
 };
 const sockets=k==='mouth'?['back','forward']:names(k),r=span(p)/2;
 const ends=sockets.map(n=>vector(n).multiplyScalar(r));
 const turn=['bend','rise','drop'].includes(k);
 const curve=turn?new T.QuadraticBezierCurve3(ends[0],new V(),ends[1]):null;
 function skin(path){
  add(new T.TubeGeometry(path,turn?24:3,radius,32,false),glass,new V());
  const line=new T.TubeGeometry(path,turn?22:3,.026,5,false);
  const side=turn?ends[0].clone().cross(ends[1]).normalize():k==='shaft'?new V(.79,0,.61).normalize():path.getTangent(0).cross(Y).normalize();
  for(const sign of [-1,1])add(line,silver,side.clone().multiplyScalar(sign*radius));
 }
 if(turn)skin(curve);
 else if(ends.length===2)skin(new T.LineCurve3(...ends));
 else{
  add(new T.SphereGeometry(1.36,24,16),glass,new V());
  for(const end of ends)skin(new T.LineCurve3(end.clone().setLength(.91),end));
  add(ring(1.24,.052),rim,new V(0,-.54,0),Y);
  // The inset compass marks the maker's preferred exit even when the
  // inspector is closed. Active choices are shown relative to the live lens.
  const aim=vector(names(k).includes(t.prefer)?t.prefer:k==='fork'?'right':'forward');
  const compass=new T.Group();
  compass.position.y=-1.19;compass.quaternion.setFromUnitVectors(Z,aim);body.add(compass);
  add(ring(.55,.052),rim,new V(),Y,compass);
  for(const sign of [-1,1]){
   const b=add(new T.BoxGeometry(.13,.085,.54),glow,new V(sign*.145,.025,.035),Z,compass);
   b.rotation.y=-sign*.72;
  }
  if(t.pocket){
   // A second, raised chamber physically clears the traffic centreline.
   add(new T.SphereGeometry(1.12,24,16),glass,new V(0,1.9,0));
   add(ring(.91,.065),rim,new V(0,.99,0),Y);
   add(ring(.84,.042),glow,new V(0,1.18,0),Y);
   add(new T.CylinderGeometry(.2,.39,.14,16),rim,new V(0,3,0));
   add(new T.SphereGeometry(.16,12,8),glow,new V(0,3.14,0));
  }
 }
 for(const [i,end] of ends.entries()){
  const a=end.clone().normalize();
  add(ring(radius,.073),rim,end.clone().addScaledVector(a,-.09),a);
  add(ring(radius,.032),collar,end.clone().addScaledVector(a,-.2),a);
  if(k==='mouth'&&!i){
   add(ring(1.065,.13),rim,end.clone().addScaledVector(a,.08),a);
   const lamp=new T.SphereGeometry(.067,8,6);
   for(let j=0;j<8;j++)add(lamp,glow,new V(1.05*Math.sin(j*Math.PI/4),1.05*Math.cos(j*Math.PI/4),-2.2));
   add(ring(1.05,.026),glow,new V(0,0,-2.18));
  }
 }
 if(k==='mouth'||k==='boost'){
  for(const z of [-.54,.22,.98])for(const sign of [-1,1]){
   const b=add(new T.BoxGeometry(.14,.07,.56),k==='boost'?glow:rim,new V(sign*.17,-.86,z));
   b.rotation.y=(t.mode==='exit'?1:-1)*sign*.68;
  }
 }
 if(k==='boost'){
  for(const z of [-.77,.77]){
   add(ring(.997,.057),rim,new V(0,0,z));
   add(ring(.997,.026),glow,new V(0,0,z+.09));
  }
 }
 if(k==='gate'||k==='snap'){
  const light=new T.MeshBasicMaterial({color:0xff525f});
  add(ring(1.01,.041),light,new V()).name='timing';
 }
 if(k==='coin'){
  for(const z of [-1,0,1]){
   const b=add(new T.CylinderGeometry(.28,.28,.1,20),mat(0xffbc25),new V(0,0,z));b.rotation.x=Math.PI/2;b.name='fare';
   add(ring(.21,.026),white,new V(0,-.06,0),Y,b);
  }
 }
 if(k==='patrol'){
  const crab=new T.Group();crab.name='courier';body.add(crab);
  add(new T.IcosahedronGeometry(.48,1),mat(0x914ed3),new V(),Z,crab);
  for(const sign of [-1,1]){
   for(const x of [-.18,.18]){
    add(new T.SphereGeometry(.145,10,8),white,new V(x,.08,sign*.39),Z,crab);
    add(new T.SphereGeometry(.075,9,7),dark,new V(x,.075,sign*.495),Z,crab);
   }
   add(new T.ConeGeometry(.2,.55,6),mat(0xffaf30),new V(sign*.6,.03,0),new V(sign,0,0),crab).rotation.z=-sign*Math.PI/2;
  }
  add(ring(.54,.04),mat(0xffc748),new V(),Z,crab);
 }
 if(k==='snap'){
  const jaw=new T.Group();jaw.name='snap';body.add(jaw);
  add(new T.SphereGeometry(.64,20,14),mat(0xee4055),new V(),Z,jaw);
  for(const sign of [-1,1]){
   for(const x of [-.235,.235]){
    add(new T.SphereGeometry(.17,12,8),white,new V(x,.13,sign*.55),Z,jaw);
    add(new T.SphereGeometry(.08,10,6),dark,new V(x,.11,sign*.69),Z,jaw);
   }
   for(const x of [-.2,0,.2])add(new T.ConeGeometry(.105,.25,6),white,new V(x,-.31,sign*.55),new V(0,0,-1),jaw).rotation.x=Math.PI;
  }
  for(let i=0;i<8;i++){const a=i*Math.PI/4;add(new T.ConeGeometry(.135,.31,6),dark,new V(.72*Math.sin(a),.72*Math.cos(a),0),Z,jaw).rotation.z=-a}
 }
 if(k==='gate'){
  add(ring(.88,.095),mat(0xff8a49),new V());
  for(const sign of [-1,1]){
   const g=add(new T.BoxGeometry(1.46,.58,.14),mat(0xef5265),new V(0,.34*sign,0));g.name=sign>0?'upper':'lower';
   add(new T.BoxGeometry(1.35,.09,.16),white,new V(),Z,g);
  }
 }
 return root;
}
const number=(label,value,min,max,step=1)=>({type:'number',label,default:value,min,max,step});
const select=(label,value,options)=>({type:'select',label,default:value,options});
const entries=[
 ['mouth','Dock','Walk into the large ring to ride. The paired route can deliver you here too.'],
 ['tube','Straight','Carry the rider straight through. Length can be adjusted.'],
 ['bend','Elbow','Bend from the back socket toward the right. Rotate in quarter turns.'],
 ['rise','Upturn','Curve from the back socket into a shaft above.'],
 ['shaft','Shaft','Travel vertically. Length can be adjusted.'],
 ['drop','Crest','Curve from below out through the forward socket.'],
 ['fork','Fork','Choose a branch with movement. Without input, follow the preferred open path.'],
 ['cross','Crossroads','A four-way junction. Tap the marked direction just before the turn.'],
 ['boost','Jet','Accelerate through the next stretch.'],
 ['coin','Treasure','Collect the gold trail once per run.'],
 ['gate','Shutter','A timed gate. A shut gate sends riders back or holds them until it opens.'],
 ['patrol','Courier','A prickly courier patrols connected pipes. It turns back at a dock or shutter. Switch it off to pass safely.'],
 ['snap','Puffer','A prickly passenger inflates on a rhythm. Ride through when it shrinks or bypass its tube.']
];
// Receive the same locally scaled time as the other contraptions. The
// network consumes it after all movers have produced their new positions.
class GlassPiece extends Entity {
 update(dt,ctx) {
  this.pipeTick=ctx.tick;
  this.pipeDelta=dt;
 }
}
export const pipeDefs=entries.map(([key,title,text])=>{
 const branch=['fork','cross'].includes(key),timed=['snap','gate'].includes(key);
 return {id:'glass_'+key,category:'contraptions',label:'Glass Pipe • '+title,description:text+' Match rings on a 4 m grid. Open ends release the rider.',tags:['tube','pipe','clear','glass','route','transport'],scaleMode:'none',size:[4,2.36,4],
 sizeFor:p=>key==='shaft'?[2.3,span(p),2.3]:[branch||key==='bend'?4:2.3,branch&&p.props?.pocket?4.48:2.36,span(p)],
 props:{
 trim:select('Band colour','lagoon',Object.keys(tones)),
 ...(key==='mouth'?{mode:select('Dock mode','both',['both','entrance','exit']),speed:number('Speed (m/s)',8,2,24,.5),launch:number('Exit lift',2,0,20,.5)}:{}),
 ...(['tube','shaft'].includes(key)?{length:{
   ...number('Length (m)',minSpan,minSpan,maxSpan,2),hard:[minSpan,maxSpan],
   hardWhy:'one section spans 4–24 m. Use Connect a pipe to bridge a longer gap',
   tip:'Centre to centre of the two end rings. Type a fractional length or use Connect a pipe to bridge a gap with several sections.'
 }}:{}),
 ...(branch?{prefer:select('Preferred socket',key==='fork'?'right':'forward',names(key)),wait:number('Decision time (s)',.55,0,4,.05),switch:{type:'channel',label:'Switch branch while ON',default:''},
 courier:{...select('Courier route','follow',['follow',...names(key)]),tip:'Follow uses the rider preference and switch. Select a socket to send couriers down their own route.'},
 pocket:{type:'bool',label:'Passing bell',default:false,tip:'Adds a safe chamber above the junction. Hold Jump to let a courier pass, then release to travel.'}}:{}),
 ...(timed?{period:number('Cycle (s)',3,.6,15,.1),phase:number('Start phase',0,0,1,.05),active:number('Danger fraction',.45,.1,.9,.05),disable:{type:'channel',label:'Safe while ON',default:''}}:{}),
 ...(key==='gate'?{response:select('Closed shutter','bounce',['bounce','wait'])}:{}),
 ...(key==='coin'?{value:number('Coin reward',3,1,100)}:{}),
 ...(key==='patrol'?{speed:number('Patrol speed',3,1,12,.5),disable:{type:'channel',label:'Sleep while ON',default:''},limit:number('Turn after (pieces)',5,1,50)}:{}),
 ...(key==='boost'?{speed:number('New speed',16,2,30,.5)}:{}),
 output:{type:'channel',label:'Pulse on passage',default:''}},
 // Immutable sections can share geometry within this world. Mechanisms keep
 // their own materials and children for independent signals and collection.
 repeatMesh:['tube','shaft','rise','drop','bend'].includes(key),
 buildMesh:mesh,colliders:()=>[],create:(p,c)=>new GlassPiece(p,c)};
});
export function glassTour(){
 const parts=[],add=(type,pos,rot=0,props={},scale=[1,1,1])=>parts.push({id:'flow'+parts.length,type,pos,rot,yaw:0,scale,props});
 const pipe=(k,x,y,z,r=0,trim='lagoon',o={})=>add('glass_'+k,[x,y,z],r,{...o,trim});
 add('grass_block',[0,-2,-7],0,{},[4,2,8]);
 add('grass_block',[-16,-2,0],0,{},[5,2,4]);
 add('grass_block',[16,5,0],0,{},[5,3,4]);
 add('start',[0,.1,-13]);
 pipe('mouth',0,0,-8);pipe('coin',0,0,-4,0,'honey');pipe('fork',0,0,0,0,'iris',{wait:1.2,prefer:'right'});
 pipe('snap',-4,0,0,1,'berry',{period:4});
 pipe('coin',-8,0,0,1,'honey',{value:8});pipe('mouth',-12,0,0,1,'berry');
 pipe('rise',4,0,0,1);pipe('shaft',4,4,0);pipe('drop',4,8,0,1);
 pipe('boost',8,8,0,1,'sky');pipe('mouth',12,8,0,3,'sky');
 for(let j=0;j<3;j++)add('coin',[15+j,8.4,0]);
 add('goal_star',[18,8.2,0]);add('tree',[-18,0,2]);add('tree',[19,8,-2.5]);
 return {name:'Glassworks • The High Road',version:1,parts,settings:{sky:'day',killY:-35}};
}
