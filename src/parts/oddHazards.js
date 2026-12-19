// Reactive tabletop toys. Each instance owns its state, including the short
// history for the echo. The hazard clock is local to a visit, not wall time.
import {box,cyl} from '../collision/shapes.js';
import { Mech, V3, dirWorld, hurtPlayer, chan, num, str } from './mech_util.js';
import { bakeRigidParts } from '../gfx/actorBatch.js';
const {sin,cos,hypot,min,max,abs,PI,atan2,floor}=Math;
const turn=2*PI, cap=(x,l=0,h=1)=>min(h,max(l,x));
const ink=0x25234b, gold=0xffb62b, pearl=0xfff5ce, red=0xff2949, mint=0x59ffd0, blue=0x43b6fc, plum=0xa374ff;
const specs=[
 ['echo','Afterimage Alley','A shadow replays your exact path, including jumps. Double back at a different height.',6,10,plum,.82,'Echo delay (s)'],
 ['mirror','Looking Glass','Your double moves across the silver seam at your height. Cross during a spin to shatter it.',8,6,blue,2,'Glass repair (s)'],
 ['ink','Octopus Ink','Each footstep leaves a puddle that turns hot. Leap to leave gaps for the return trip.',7,9,plum,3,'Ink lifetime (s)'],
 ['shark','Billiard Shark','A wind-up shark aims, locks, then charges in a straight line. Sidestep after the dots turn gold.',7,8,blue,.65,'Aim time (s)'],
 ['snow','Snowball Derby','A snowball swells as it chases you. Trick it into rolling into a corner to break it.',9,9,0xb1e3ff,4.6,'Roll speed'],
 ['serve','Volley Crab','Spin into the pearl to return it and stun the crab. A missed shot comes back on the next serve.',6,9,0xff7364,6,'Serve speed'],
 ['owl','Library Owl','Soft steps keep the owl asleep. Running or landing hard wakes it. Stand still to calm it.',6,8,0xcd8844,3,'Quiet speed'],
 ['freeze','Stoplight Cinema','Watch the projector. Move during green and freeze during red. Amber gives you time to brake.',5,10,mint,0.6,'Green light (s)'],
 ['polarity','Jump Loom','Jumping switches the live half of the board. Weave between the two colours as you land.',5,9,0xec6eba,0.35,'Switch grace (s)'],
 ['memory','Lighthouse Steps','Memorise the four lit steps at the entrance. The path goes dark when you step onto it. Follow it in either direction.',6,10,blue,.65,'Show path (s)'],
 ['drum','Bass Drum','Landing sends a shock wave out from your feet. Jump it or outrun it. Ground pound to silence the drum.',8,8,red,5,'Wave speed',true],
 ['ceiling','Porcupine Sky','Keep a low profile under the sleeping spikes. A jump wakes the quills and lowers them for the next jump.',6,5,plum,2.4,'Spike height'],
 ['vortex','Teacup Maelstrom','The whirlpool pulls inward. Steer wide or jump across the hot centre. Airborne travellers escape the current.',8,8,blue,5.6,'Current speed',true],
 ['sling','Rubber Slingshot','A taut string flings you back the way you came. Jump the red cord or approach backwards for a boost.',6,3,0xff718f,12,'Throw speed'],
 ['fuse','Fuse Relay','Step on the bomb pad and race to either mint socket before the fuse burns out. Leaving the board early sets it off.',6,10,gold,2,'Fuse (s)'],
 ['reed','Whistle Reeds','A gust shakes the reeds before the wind hits. Crouch to anchor yourself or use a gust to cross the gap.',5,8,mint,7.8,'Wind speed'],
 ['pin','Pepper Pinball','A ball rebounds from three bumpers. Spin to bat it in a new direction. The bumpers launch you too.',8,8,0xff627c,5,'Ball speed'],
 ['eclipse','Eclipse Garden','Shelter in the shadow of the travelling mushroom when the sun flashes. Follow the dark disc.',8,8,0xffb145,1.75,'Flash interval (s)',true],
 ['honey','Honey Pot','Sticky syrup slows each step and draws a swarm. Jump off to shake the bees before they surround you.',6,6,0xffcb4c,.92,'Swarm time (s)',true],
 ['bell','Diving Bell','A bell traps you in a rising bubble. Spin to burst free before the bubble pops against its rim.',5,5,0x7ceaff,.74,'Escape time (s)',true],
];
const at=(g,m,x=0,y=0,z=0)=>{m.position.set(x,y,z);g.add(m);return m};
const bumpers=[[-2,-1.6],[2,-1.6],[0,1.7]];
const valve=[[-2,4],[2,-4]];
const route=[0,2,1,0];
function build(part,K,[id,, ,w,d,tint,speed,,round]){
 const g=K.group(), joints=new Set(), pulse=new Set(), lamps=[], marks=[];
 const node=(x,y,z)=>{const n=at(g,K.group(),x,y,z);joints.add(n);return n};
 const rect=(n,x,y,z,a,b,c,col)=>at(n,K.box(a,b,c,col),x,y,z);
 const ball=(n,x,y,z,r,col)=>at(n,K.sphere(r,col),x,y-r,z);
 const disc=(n,x,y,z,r,h,col)=>at(n,K.cyl(r,r,h,col,24),x,y,z);
 const hoop=(n,x,y,z,r,s,col)=>{const m=at(n,K.torus(r,s,col),x,y,z);m.geometry.translate(0,-r-s,0);m.rotation.x=-PI/2;return m};
 const spike=(n,x,y,z,r,h,col)=>at(n,K.cone(r,h,col,9),x,y,z);
 const eyes=(n,r=.5)=>{for(const k of [-1,1]){
   ball(n,k*r*.36,r*1.2,r*.82,r*.27,pearl);
   ball(n,k*r*.36,r*1.21,r*1.04,r*.128,ink);
 }};
 const light=m=>{pulse.add(m);lamps.push(m);return m};
 const piece=(x,y,z)=>{const b=node(x,y,z);marks.push(b);return b};
 const main=node(0,.22,0),sub=node(0,.22,0);
 const face=(m,r,col)=>{ball(m,0,r,0,r,col);eyes(m,r)};
 const mats=[mint,gold,red,ink,pearl].map(c=>K.mat(c));
 if(round){
   disc(g,0,0,0,w/2,.15,ink);disc(g,0,.15,0,w/2-.055,.07,tint);
   hoop(g,0,.23,0,w/2-.18,.045,pearl);
 }else{
   at(g,K.roundedBox(w,.16,d,.07,ink));rect(g,0,.16,0,w-.08,.06,d-.08,tint);
   for(const k of [-1,1])for(let j=0;j<d;j++){
     rect(g,k*(w/2-.14),.22,j+.5-d/2,.16,.018,.52,j%2?ink:pearl);
   }
 }
 // Timer beads run up the outside edge so the warning stays visible from above.
 for(let j=0;j<5;j++)light(ball(g,(j-2)*.35,.264,-d/2+.42,.113,mint));
 switch(id){
 case 'echo':case 'mirror':
   face(main,.52,id==='echo'?ink:blue);
   for(const k of [-1,1]){ball(main,.4*k,.14,0,.16,gold);spike(main,k*.3,.84,0,.18,.37,red)}
   if(id==='echo')for(let j=0;j<6;j++)ball(piece(.56*sin(j),.3,-(j+1)*.55),0,0,0,.13,pearl);
   else {rect(g,0,.223,0,.22,.02,d,pearl);for(const k of [-1,1]){const a=rect(g,.6*k,.235,0,.67,.02,.12,ink);a.rotation.y=.52*k}}
   break;
 case 'ink':
   main.position.z=-d/2+.95;face(main,.55,ink);
   for(let i=0;i<8;i++)ball(main,.64*sin(i*PI/4),.15,.64*cos(i*PI/4),.21,ink);
   for(let j=0;j<18;j++){const n=piece(.55*sin(j*1.5),.23,3-j*.75);disc(n,0,0,0,.48,.034,ink);hoop(n,0,.042,0,.4,.044,red);n.visible=j<6;if(!n.visible)n.position.z=0}
   break;
 case 'shark':
   face(main,.61,0x375589);spike(main,0,1,-.13,.28,.56,ink);
   for(const k of [-1,1])spike(main,.57*k,.21,-.05,.29,.5,blue).rotation.z=-k;
   for(let j=-2;j<=2;j++)spike(main,j*.13,.35,.56,.08,.17,pearl);
   main.position.z=-2;
   for(let i=0;i<9;i++)disc(piece(0,.235,-1+i*.45),0,0,0,.095,.035,gold);
   break;
 case 'snow':
   face(main,.6,pearl);spike(main,0,.59,.5,.13,.46,0xff6810).rotation.x=PI/2;
   for(const k of [-1,1])for(const l of [-1,1]){
     const p=piece(k*3.6,.225,l*3.6);hoop(p,0,.024,0,.54,.04,red);
     rect(p,0,.04,0,.9,.036,.12,ink).rotation.y=.8;rect(p,0,.04,0,.9,.046,.12,ink).rotation.y=-.8;
   }
   break;
 case 'serve':
   main.position.z=-3.5;face(main,.6,red);
   for(const k of [-1,1]){ball(main,.78*k,.64,0,.33,red);spike(main,k*.87,.78,.04,.2,.38,pearl)}
   ball(sub,0,.7,0,.38,pearl);hoop(sub,0,.7,0,.382,.04,red);
   break;
 case 'owl':
   main.position.z=-2.95;face(main,.8,0x71344b);
   for(const k of [-1,1]){spike(main,k*.49,1.27,0,.26,.55,ink);ball(main,k*.29,.96,.68,.31,pearl);ball(piece(k*.29,1.19,-2.02),0,0,0,.125,ink)}
   spike(main,0,.8,.83,.18,.27,gold).rotation.x=PI;
   for(let i=0;i<4;i++)rect(g,0,.225,i*1.2-1,4,.016,.075,pearl);
   break;
 case 'freeze':
   main.position.z=-4;
   for(const k of [-1,1]){disc(main,k*1.46,0,0,.14,2.5,ink);ball(main,k*1.46,2.55,0,.23,pearl)}
   rect(main,0,1.83,0,3,.8,.46,ink);
   for(let j=-1;j<=1;j++)light(ball(main,j*.85,2.23,.228,.29,mint));
   for(let i=-3;i<4;i++)rect(g,0,.225,i,4.22,.02,.11,pearl);
   break;
 case 'polarity':
   for(const k of [-1,1]){
     const n=piece(k*1.1,.235,0);rect(n,0,0,0,2.08,.022,8.3,ink);
     for(let i=-3;i<4;i++)for(const l of [-1,1])rect(n,l*.35,.025,i,.88,.03,.23,red).rotation.y=l*k*.46;
     n.visible=k===1;
   }break;
 case 'memory':
   for(let row=0;row<4;row++)for(let col=0;col<3;col++){
     const n=piece((col-1)*1.78,.235,(row-1.5)*1.76);rect(n,0,0,0,1.69,.03,1.66,ink);
     const a=hoop(n,0,.061,0,.48,.047,route[row]===col?mint:red);pulse.add(a);n.beacon=a;
   }break;
 case 'drum':
   disc(g,0,.22,0,3.6,.026,pearl);hoop(g,0,.24,0,3.55,.045,ink);
   for(let i=0;i<12;i++)ball(g,3.8*sin(turn*i/12),.24,3.8*cos(turn*i/12),.108,gold);
   hoop(main,0,.07,0,1,.065,red);hoop(main,0,.045,0,.94,.03,ink);break;
 case 'ceiling':
   main.position.y=num(part,'tune',speed)+.22;
   for(let j=-2;j<=2;j++)for(let k=-1;k<=1;k++)spike(main,j*.98,.68,k*1.45,.43,.68,red).rotation.x=PI;
   rect(main,0,.67,0,5.2,.31,4.2,ink);
   for(const k of [-1,1])ball(main,k,1,1.86,.45,pearl);
   break;
 case 'vortex':
   disc(g,0,.223,0,.93,.04,red);hoop(g,0,.285,0,.87,.056,gold);
   for(let i=0;i<18;i++){const r=1+i*.14;rect(main,r*sin(i),.015,r*cos(i),.8,.03,.14,pearl).rotation.y=i+.25}
   break;
 case 'sling':
   for(const k of [-1,1]){disc(g,k*2.76,.22,0,.18,1.42,ink);ball(g,2.76*k,1.64,0,.28,gold)}
   for(const k of [-1,1])rect(piece(k*1.36,.88,0),0,0,0,2.76,.15,.14,red);
   ball(main,0,.66,0,.24,ink);break;
 case 'fuse':
   disc(g,0,.225,0,1,.04,ink);hoop(g,0,.27,0,.93,.052,red);
   for(const [x,z] of valve){disc(g,x,.23,z,.8,.02,ink);hoop(g,x,.26,z,.67,.055,mint)}
   face(main,.4,ink);disc(main,0,.76,0,.06,.38,pearl);ball(main,0,1.15,0,.15,red);break;
 case 'reed':
   for(let i=0;i<7;i++){
     const n=piece(-2.12,.22,i-3);disc(n,0,0,0,.08,1.75,ink);disc(n,0,1.3,0,.17,.52,gold);
     for(const k of [-1,1])rect(n,0,.72,k*.38,.08,.1,.97,mint).rotation.x=-.55*k;
     rect(main,0,.66,i-3,1.06,.045,.055,pearl);
   }break;
 case 'pin':
   face(main,.44,ink);hoop(main,0,.44,0,.44,.045,gold);
   for(const [x,z] of bumpers){disc(g,x,.223,z,.58,.33,ink);disc(g,x,.55,z,.61,.09,pearl);disc(g,x,.64,z,.49,.03,gold)}
   break;
 case 'eclipse':
   disc(main,0,.02,0,1.37,.016,ink);hoop(main,0,.045,0,1.34,.045,mint);
   disc(main,0,.05,0,.12,3.14,pearl);ball(main,0,3.71,0,1.22,red).scale.y=.5;
   disc(main,0,3.05,0,1.24,.12,red);
   for(let i=0;i<6;i++)ball(main,.77*sin(i*turn/6),3.42,.77*cos(i*turn/6),.19,pearl);
   ball(sub,0,4.15,0,.46,gold);break;
 case 'honey':
   for(let j=0;j<7;j++){
     const n=piece(1.3*sin(j),1.1,1.3*cos(j));ball(n,0,0,0,.178,ink);hoop(n,0,0,0,.163,.049,gold);
     for(const k of [-1,1])ball(n,.141*k,.145,0,.117,pearl)
   }
   for(let i=0;i<6;i++)at(g,K.cyl(.7,.7,.03,0xed8722,6),1.82*sin(i*turn/6),.224,1.82*cos(i*turn/6));
   break;
 case 'bell':
   hoop(main,0,0,0,1.23,.12,gold);hoop(main,0,2.44,0,1.24,.065,ink);
   for(let i=0;i<6;i++)spike(main,1.12*sin(i*turn/6),2.43,1.12*cos(i*turn/6),.19,.45,red).rotation.x=PI;
   hoop(sub,0,.87,0,.91,.048,pearl).rotation.x=0;
   hoop(sub,0,.87,0,.91,.048,blue).rotation.y=PI/2;break;
 }
 g.userData.refs={main,sub,lamps,marks,mats,joints,pulse};return g;
}
class Odd extends Mech{
 constructor(part,ctx,spec){
   super(part,ctx);
   this.grace=cap(num(part,'grace',.19),0,5);this.recovery=cap(num(part,'recovery',1.1),.1,10);this.spec=spec;this.kind=spec[0];
   this.tune=cap(num(part,'tune',spec[6]),spec[6]*.5,spec[6]*2);
   this.harm=str(part,'penalty','hurt',['hurt','bump','practice']);
   this.channel=chan(part);this.gate=str(part,'activation','always');
   this.on=!!ctx.signals?.get?.(this.channel);
   this.merged=bakeRigidParts(this.object3D,this.refs.joints,this.refs.pulse);
   this.vector=V3();
   if(this.kind==='echo')this.samples=new Float32Array(256*3);
   this.restart();this.ready=false;
 }
 dispose(){for(const m of this.merged)m.geometry.dispose()}
 onSignal(ch,on){if(this.channel===ch)this.on=on}
 restart(){
   this.clock=0;this.heat=0;this.timer=0;this.safe=0;this.live=false;
   this.cool=0;this.cursor=0;this.n=0;this.ground=false;
   this.dx=.76;this.dz=.65;
   const {marks,main,sub}=this.refs;
   main.visible=true;main.scale.setScalar(1);
   switch(this.kind){
     case 'echo':main.visible=false;for(const m of marks)m.visible=false;break;
     case 'ink':for(const m of marks){m.visible=false;m.age=0}break;
     case 'shark':for(const q of marks)q.visible=false;main.position.set(0,.22,-2.6);break;
     case 'snow':main.position.set(0,.22,-2.6);break;
     case 'memory':for(let i=0;i<marks.length;i++)marks[i].beacon.material=this.refs.mats[route[floor(i/3)]===i%3?0:2];break;
     case 'freeze':for(let j=0;j<3;j++)this.refs.lamps[j+5].material=this.refs.mats[j===0?0:3];break;
     case 'ceiling':main.position.y=.22+this.tune;break;
     case 'mirror':main.position.set(0,.22,0);break;
     case 'owl':for(const q of marks)q.scale.y=.1;break;
     case 'serve':sub.visible=false;break;
     case 'polarity':marks[0].visible=false;marks[1].visible=true;break;
     case 'drum':main.visible=false;break;
     case 'fuse':case 'pin':main.position.set(0,.22,0);break;
     case 'bell':sub.visible=false;break;
   }
   this.meter(0);
 }
 meter(f){
   const {lamps,mats}=this.refs;
   for(let i=0;i<5;i++)lamps[i].material=mats[f>=1?2:f*5>i?1:0];
 }
 strike(x,z){
   if(this.cool>0||this.clock<this.grace)return;
   const p=this.player;if(!p)return;
   this.cool=this.recovery;this.hits=(this.hits||0)+1;
   const loc=this.world(x,.42,z);
   if(this.harm==='hurt')hurtPlayer(this.ctx,loc);
   else if(this.harm==='bump'){
      const l=this.playerLocal(),a=atan2(l.x-x,l.z-z);
      p.launch(dirWorld(this.yaw,8*sin(a),9,8*cos(a),this.vector),{lockMs:140});
   }
   this.burst('spark',p.pos,{count:6,color:red});this.sfx('bump',{volume:.42});
 }
 ring(){this.sfx('ui',{pitch:1.35,volume:.36})}
 step(dt){
   const p=this.player;
   if(!p||p.mounted||p.held||this.inactive||this.gate==='while ON'&&!this.on||this.gate==='while OFF'&&this.on){
     if(this.ready){this.restart();this.ready=false}return;
   }
   const [id,,,w,d,,,,round]=this.spec;
   const {main:a,sub:b,marks:m,lamps,mats}=this.refs;
   const l=this.playerLocal(),{x,z}=l,y=l.y-.22;
   const dist=hypot(x,z),inArea=round?dist<w*.5:abs(x)<w*.5&&abs(z)<d*.5;
   const entering=(id==='memory'||id==='freeze'||id==='eclipse'||id==='shark'||id==='serve') && abs(x)<w/2 && abs(z)<d/2+1.8;
   if(!(inArea||entering)||y<-.38||y>7){
     if(this.ready){if(id==='fuse'&&this.live&&dist<7&&y>=-.38)this.strike(x,z);this.restart();this.ready=false}
     return;
   }
   const r=this.tune,nearGround=y<.38,foot=p.grounded&&nearGround,spin=p.isSpinning||p.state==='twirl';
   const height=p.body?.height||1.6;
   const speed=hypot(p.vel.x,p.vel.z),A=a.position,B=b.position;
   const dx=x-A.x,dz=z-A.z,L=hypot(dx,dz);
   const landed=foot&&!this.ground,jump=this.ground&&!foot&&p.vel.y>1;
   if(!this.ready){
     this.ready=true;this.approach=z>=0?1:-1;
   }
   this.ground=foot;this.clock+=dt;this.cool-=dt;this.safe-=dt;this.timer-=dt;
   const t=this.clock;
   let meter=0;
   switch(id){
    case 'echo': {
      // Fixed 60 Hz samples bound the trail to < 3 KiB per active piece.
      const hist=this.samples,delay=Math.round(r*60);
      while(this.n<=t*60){
        const off=(this.n++%256)*3;
        hist[off]=x;hist[off+1]=l.y;hist[off+2]=z;
      }
      for(let j=0;j<=m.length;j++){
        const i=this.n-1-Math.round(delay*(1-j/7)),obj=j?m[j-1]:a;
        obj.visible=i>=0;if(i<0)continue;
        const o=i%256*3;obj.position.set(hist[o],hist[o+1]+(j?.15:0),hist[o+2]);
      }
      meter=t/r;
      if(a.visible&&hypot(x-A.x,z-A.z)<.79&&l.y<A.y+1&&l.y+height>A.y+.12)this.strike(A.x,A.z);
      break;
    }
    case 'mirror':
      A.set(-x,l.y,z);a.rotation.y=this.yaw-(p.yaw||0);
      if(abs(x)<.75&&spin&&this.safe<=0){this.safe=r;this.ring();this.burst('spark',p.pos)}
      a.visible=this.safe<=0;
      if(a.visible&&abs(x)<.43)this.strike(-x,z);
      meter=a.visible?cap(1-abs(x)*.5):0;break;
    case 'ink':{
      const last=m[(this.cursor+m.length-1)%m.length];
      if(foot&&(!last.visible||hypot(last.position.x-x,last.position.z-z)>.82)){
        const q=m[this.cursor];q.position.set(x,.235,z);q.age=0;q.visible=true;this.cursor=(this.cursor+1)%m.length;
      }
      a.rotation.y=atan2(x,z-A.z);
      for(const q of m)if(q.visible){
        q.age+=dt;q.visible=q.age<r;
        const size=cap(min(q.age/.39,(r-q.age)*4),.09,1);q.scale.set(size,1,size);
        if(!nearGround||hypot(x-q.position.x,z-q.position.z)>.63*size)continue;
        meter=max(meter,q.age/.39);
        if(q.age>=.39)this.strike(q.position.x,q.position.z);
      }
      break;
    }
    case 'shark':{
      if(!this.live){
        this.heat+=dt/r;
        if(this.heat<.67&&L>.01){this.dx=dx/L;this.dz=dz/L}
        a.rotation.y=atan2(this.dx,this.dz);
        for(let j=0;j<m.length;j++){
          const q=m[j],s=.72+.76*j;q.position.set(A.x+this.dx*s,.24,A.z+this.dz*s);
          q.visible=abs(q.position.x)<3.44&&abs(q.position.z)<3.95;
          q.scale.setScalar(this.heat>.67?1.64:1);
        }
        if(this.heat>=1){this.ring();this.live=true;for(const q of m)q.visible=false}
      }else{
        A.x+=this.dx*dt*12;A.z+=this.dz*dt*12;
        if(hypot(A.x-x,A.z-z)<.94&&y<1.25)this.strike(A.x,A.z);
        if(abs(A.x)>=2.93||abs(A.z)>=3.38){A.x=cap(A.x,-2.9,2.9);A.z=cap(A.z,-3.36,3.36);this.live=false;this.heat=0}
      }
      meter=this.heat;break;
    }
    case 'snow':{
      a.visible=this.safe<=0;if(!a.visible)break;
      this.heat+=dt;meter=this.heat/2;
      const size=.56+1.48*cap(meter);a.scale.setScalar(size);
      if(L>.05){const step=min(dt*r*(.42+.58*cap(meter)),L);A.x+=step*dx/L;A.z+=step*dz/L;a.rotation.y=atan2(dx,dz)}
      if(abs(A.x)>2.91&&abs(A.z)>2.91){
        this.burst('spark',this.world(A.x,.65,A.z));A.set(0,.22,0);this.safe=1.4;this.heat=0;a.visible=false;this.ring();
      }else if(L<.6*size+.31&&y<1.16*size)this.strike(A.x,A.z);
      break;
    }
    case 'serve':{
      if(this.safe>0){a.scale.y=.37;b.visible=false;break}
      a.scale.y=1;a.rotation.y=atan2(dx,dz);
      if(!b.visible){
        this.heat+=dt;meter=this.heat/.42;
        if(meter>=1){this.live=false;b.visible=true;B.copy(A);this.heat=0;this.dx=sin(a.rotation.y);this.dz=cos(a.rotation.y)}
      }else{
        B.x+=dt*r*this.dx;B.z+=dt*r*this.dz;
        if(this.live){
          if(hypot(B.x-A.x,B.z-A.z)<.61){this.safe=2;this.ring();b.visible=false}
        }else if(hypot(B.x-x,B.z-z)<(spin?1.38:.69)&&y<1.07){
          if(spin){this.dx*=-1;this.dz*=-1;this.live=true;this.ring()}
          else{this.strike(B.x,B.z);b.visible=false}
        }
        if(abs(B.x)>w/2||abs(B.z)>d/2)b.visible=false;
      }break;
    }
    case 'owl':
      if(landed&&t>.1)this.heat+=.26;
      this.heat=cap(this.heat+dt*(foot&&speed>r?1.85:-1.07));
      for(const q of m)q.scale.y=.1+.91*this.heat;
      a.scale.y=1+.085*this.heat;
      meter=this.heat;if(meter===1){this.strike(A.x,A.z);this.heat=.2}
      break;
    case 'freeze':{
      const cycle=t%(r+1.44),stop=cycle>=r+.52;
      meter=cap((cycle-r)/.52);
      for(let j=0;j<3;j++)lamps[j+5].material=mats[(stop?2:cycle>=r?1:0)===j?j:3];
      if(stop&&inArea&&(speed>1||abs(p.vel.y)>1))this.strike(A.x,A.z);
      break;
    }
    case 'polarity':
      if(jump){this.live=!this.live;this.safe=r;this.ring()}
      m[0].visible=this.live;m[1].visible=!this.live;
      meter=1-cap(this.safe/r);
      if(this.safe<=0&&nearGround&&(this.live?x<.03:x>-.03))this.strike(this.live?-1:1,z);
      break;
    case 'memory':{
      const row=floor(z/1.76+2),col=Math.round(x/1.78)+1;
      const show=t<r||abs(z)>=3.52;meter=show?cap(t/r):0;
      for(let j=0;j<12;j++){
        const line=floor(j/3),active=line===row&&col===j%3&&nearGround;
        m[j].beacon.material=mats[active||show?(route[line]===j%3?0:2):4];
      }
      if(!show&&nearGround&&route[row]!==col)this.strike((col-1)*1.78,(row-1.5)*1.76);
      break;
    }
    case 'drum':
      if(p.isPounding||p.state==='poundLand'){this.safe=1.3;a.visible=false;break}
      if(a.visible){
        this.heat+=dt*r;a.scale.set(this.heat,1,this.heat);a.visible=this.heat<w/2;meter=this.heat*2/w;
        if(y<.34&&this.heat>.52&&abs(dist-this.heat)<.28)this.strike(0,0);
      }
      if(landed&&this.safe<=0&&!a.visible){a.visible=true;this.heat=.26;a.scale.set(.26,1,.26);this.sfx('bump')}
      break;
    case 'ceiling':
      if(jump)this.timer=1.15;
      this.heat=cap(this.heat+dt*(this.timer>0?3:-2));
      A.y=.22+max(1.26,r-.58*this.heat);meter=this.heat;
      if(l.y+height>A.y&&l.y<A.y+.94&&abs(x)<2.62&&abs(z)<1.94)this.strike(x,0);
      break;
    case 'vortex':
      a.rotation.y=t*1.95;meter=1-dist/4;
      if(foot){
        const u=r/max(.35,dist);
        p.addExternalVelocity(dirWorld(this.yaw,(-x+.6*z)*u,0,(-z-.6*x)*u,this.vector));
        if(dist<1)this.strike(0,0)
      }break;
    case 'sling':
      if(this.safe<=0&&abs(z)<.27&&y<.79&&l.y+height>.78){
        p.launch(dirWorld(this.yaw,0,cap(num(this.part,"lift",11),0,22),this.approach*r,this.vector),{lockMs:230});this.safe=.71;this.ring();
      }
      A.z=sin(max(0,this.safe)*28)*this.safe*.66*this.approach;
      for(let j=0;j<2;j++){const n=m[j];n.position.z=A.z*.5;n.rotation.y=atan2((j?1:-1)*A.z,2.72);n.scale.x=hypot(2.72,A.z)/2.72}
      break;
    case 'fuse':
      if(!this.live&&nearGround&&dist<1.11&&this.safe<=0){this.live=true;this.timer=r;this.ring()}
      if(this.live){
        A.set(x,l.y+height+.17,z);meter=1-this.timer/r;
        if(nearGround&&valve.some(([u,v])=>hypot(u-x,v-z)<.94)){this.live=false;this.safe=1.33;this.ring()}
        else if(this.timer<=0){this.strike(x,z);this.live=false;this.safe=1.35}
      }else A.set(0,.22,0);
      a.visible=this.safe<=0;break;
    case 'reed':{
      const u=(t*2.6/cap(num(this.part,"cycle",2.6),1,12))%2.6,force=cap(min(u-.62,2.35-u)*4);
      meter=cap(u/.7);a.visible=force>0;A.x=((t*7%4)-2)*(this.part.props?.reverse?-1:1);
      for(let j=0;j<m.length;j++)m[j].rotation.z=(this.part.props?.reverse?.67:-.67)*force+sin(19*t+j)*.14*meter;
      if(height>1.18)p.addExternalVelocity(dirWorld(this.yaw,(this.part.props?.reverse?-1:1)*r*force,0,0,this.vector));
      break;
    }
    case 'pin':{
      A.x+=this.dx*r*dt;A.z+=this.dz*r*dt;
      if(abs(A.x)>3.56){this.dx*=-1;A.x=cap(A.x,-3.56,3.56)}
      if(abs(A.z)>3.56){this.dz*=-1;A.z=cap(A.z,-3.56,3.56)}
      for(const [u,v] of bumpers){
        const len=max(.01,hypot(A.x-u,A.z-v)),nx=(A.x-u)/len,nz=(A.z-v)/len,dot=this.dx*nx+this.dz*nz;
        if(len<1&&dot<0){this.dx-=2*dot*nx;this.dz-=2*dot*nz;this.sfx('bump',{volume:.22})}
        if(y<.5&&this.safe<=0&&hypot(x-u,z-v)<.79){
          const angle=atan2(x-u,z-v);p.launch(dirWorld(this.yaw,9*sin(angle),10,9*cos(angle),this.vector),{lockMs:155});this.safe=.35;
        }
      }
      if(y<.9&&L<(spin?1.2:.74)){
        if(spin&&L>.01){this.dx=-dx/L;this.dz=-dz/L;this.cool=.45}
        else this.strike(A.x,A.z);
      }
      break;
    }
    case 'eclipse':{
      const u=t/r+.5;A.x=2*sin(u*2.1);A.z=-1.18*cos(u*3.15);meter=u%1;
      B.y=3.6+.5*meter;b.scale.setScalar(1+.55*meter);
      if(inArea&&floor((t-dt)/r+.5)<floor(u)){
        if(hypot(x-A.x,z-A.z)>1.32||y>2.8)this.strike(0,0);
        else this.ring();
      }
      break;
    }
    case 'honey':
      this.heat=cap(this.heat+(foot?dt/r:-2.6*dt));
      if(foot)p.addExternalVelocity(this.vector.set(-p.vel.x*.66,0,-p.vel.z*.66));
      for(let j=0;j<m.length;j++){
        const u=t*3+j*turn/7,rad=2.5-this.heat*2;
        m[j].position.set(x*this.heat+rad*sin(u),.94+.34*sin(u*3),z*this.heat+rad*cos(u));
      }
      meter=this.heat;if(meter===1){this.strike(x,z);this.heat=0}break;
    case 'bell':
      if(!this.live&&this.safe<=0&&dist<1.1&&y<2){this.live=true;this.timer=r;this.ring()}
      if(this.live){
        meter=1-this.timer/r;B.set(x,l.y,z);
        if(spin){this.live=false;this.safe=1.4;this.ring();this.burst('spark',p.pos)}
        else if(this.timer<=0){this.strike(0,0);this.safe=1.25;this.live=false}
        else{
          p.addExternalVelocity(this.vector.set(-p.vel.x*.87,min(4,1.45/r+1),-p.vel.z*.87));
        }
      }
      b.visible=this.live;break;
   }
   if(this.cool>0)meter=1;
   this.meter(meter);
 }
}
export const oddHazards=specs.map(s=>{
 const [key,label,description,w,d,,value,title,round]=s;
 return {
   id:'odd_'+key,category:'obstacles',hazard:'odd_'+key,label,description,noBatch:true,
   tags:['hazard','reactive','obstacle',key,'platforming','signal'],linkGroup:'receiver',
   size:[w,key==='eclipse'?5:key==='ceiling'?4:key==='freeze'?3:2.7,d],scaleMode:round?'radial':'xz',
   props:{
     ...(key==='sling'?{lift:{label:'Upward speed',type:'number',min:0,max:22,step:.5,default:11}}:key==='reed'?{
       cycle:{label:'Gust cycle (s)',type:'number',min:1,max:12,step:.1,default:2.6},reverse:{type:'bool',label:'Reverse wind',default:false}}:{
     grace:{label:'Entry grace (s)',type:'number',min:0,max:5,step:.01,default:.19},
     recovery:{label:'Hit interval (s)',type:'number',min:.1,max:10,step:.1,default:1.1}}),
     tune:{label:title,type:'number',default:value,min:key==='ceiling'?1.85:value*.5,max:value*2,step:.05},
     ...(!['sling','reed'].includes(key)?{penalty:{type:'select',label:'Mistake',options:['hurt','bump','practice'],default:'hurt'}}:{}),
     activation:{type:'select',label:'Run',options:['always','while ON','while OFF'],default:'always'},
     channel:{type:'channel',label:'Control signal',default:'A'},
   },
   colliders:()=>[round?cyl(w/2,.22):box(w,.22,d)],
   buildMesh:(p,K)=>build(p,K,s),create:(p,ctx)=>new Odd(p,ctx,s),
   passable:'The illustrated danger and moving cues react to Pip. The board itself supports his feet.',
 }
});
