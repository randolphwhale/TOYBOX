// First-person silhouettes use the host's own paint and the same toy
// materials as its exterior. They are camera-relative, never colliders.
import {Group,Mesh,Box3,Vector3 as V,SphereGeometry,CylinderGeometry,TorusGeometry} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const ink=0x203655,steel=0x52688b,cream=0xfff3d7,brass=0xffbd39,mint=0x64efe1;
function paint(e){
 if(e.part.type.startsWith('watch_')){
  const shell=e.head?.children?.[0]?.material?.color;
  if(shell)return shell.getHex();
 }
 // Prefer the largest painted surface. Alert icons, dark pupils and the
 // detachable cannon's targeting ray should not determine the glove colour.
 let best=-1,colour=0x437bd9;
 e.object3D.traverseVisible(o=>{
  const m=o.material,c=m?.color;
  if(!c||!o.isMesh||o.name==='ray'||m.transparent)return;
  const hi=Math.max(c.r,c.g,c.b),lo=Math.min(c.r,c.g,c.b);
  if(hi<.08||hi-lo<.09)return;
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  const d=o.geometry.boundingBox.getSize(new V()).multiply(o.scale);
  const weight=(d.x*d.y+d.y*d.z+d.x*d.z)*(hi-lo);
  if(weight>best){best=weight;colour=c.getHex()}
 });
 return colour;
}
function silhouette(h){
 if(h.attack.scope||h.skill==='rack')return 'sight';
 if(h.attack.beam)return 'barrel';
 if(h.attack.type==='shot'&&['root','fixed','jet','tread','rope'].includes(h.mode))return 'barrel';
 if(h.mode==='guard'||h.key==='knight')return 'knight';
 if(h.key==='crab'||h.attack.dig||['snip','claw','hook','snatch'].includes(h.skill))return 'claws';
 if(h.key==='spike'||h.key==='bomb'||h.attack.puff)return 'spines';
 if(h.attack.id==='borrow_disc')return 'discs';
 if(h.attack.type==='shot'||h.key==='jelly'||h.key==='magnet')return 'orb';
 if(h.jump==='swim'||h.jump==='fly')return 'fins';
 if(h.mode==='tread'||h.attack.roll||h.mode==='skate')return 'wheels';
 return 'paws';
}
function make(h,kind,side,coat,geometry){
 const kit=h.w.ctx.kit,root=new Group();
 const attach=(geo,color,x,y,z,p=root)=>{
  geometry.add(geo);
  const mesh=new Mesh(geo,kit.mat(color));
  mesh.position.set(x,y,z);mesh.frustumCulled=false;p.add(mesh);return mesh;
 };
 const block=(w,d,l,c,x,y,z,p)=>attach(new RoundedBoxGeometry(w,d,l,2,Math.min(w,d,l)*.23),c,x,y,z,p);
 const sphere=(r,c,x,y,z,p)=>attach(new SphereGeometry(r,16,10),c,x,y,z,p);
 const ring=(r,t,c,x,y,z,p)=>attach(new TorusGeometry(r,t,7,20),c,x,y,z,p);
 const cap=(r,b,l,c,x,y,z,p)=>{
  const m=attach(new CylinderGeometry(r,b,l,16),c,x,y,z,p);
  m.rotation.x=-Math.PI*.5;return m;
 };
 const state={root,side};
 if(kind==='barrel'||kind==='sight'){
  cap(.071,.094,.36,ink,0,0,-.06);
  cap(.077,.078,.124,coat,0,0,-.126);
  cap(.081,.078,.035,brass,0,0,-.222);
  cap(.076,.075,.038,steel,0,0,-.257);
  cap(.09,.1,.12,coat,0,0,.022);
  ring(.094,.012,brass,0,0,.076);
  cap(.093,.085,.084,steel,0,0,.126);
  block(.076,.029,.105,ink,0,.093,-.005);
  if(kind==='sight'){
   cap(.037,.043,.14,ink,0,.129,-.032);
   cap(.048,.047,.032,brass,0,.129,.039);
   cap(.04,.039,.012,steel,0,.129,.059);
   state.light=cap(.027,.024,.016,mint,0,.129,.066);
   ring(.022,.002,cream,0,.129,.075);
  }else{
   for(let j=-1;j<=1;j++)block(.05,.009,.014,mint,0,.11,j*.027);
  }
  for(const x of [-1,1])for(let j=0;j<3;j++)block(.01,.037,.012,ink,x*.09,.02,.012-j*.028);
 }else{
  // Continue the sleeve below the camera even at full extension.
  cap(.064,.088,.366,coat,0,-.081,.18).rotation.x+=.43;
  cap(.074,.076,.034,ink,0,-.018,.064);
  ring(.073,.009,brass,0,-.016,.048);
  sphere(.076,coat,0,0,-.008).scale.z=1.12;
  if(kind==='knight'&&side<0){
   cap(.133,.129,.028,coat,0,.035,-.063);ring(.124,.014,brass,0,.035,-.046);
   cap(.04,.04,.026,steel,0,.035,-.032);
   for(let j=0;j<6;j++)sphere(.009,cream,.093*Math.sin(j*Math.PI/3),.035+.093*Math.cos(j*Math.PI/3),-.039);
  }else if(kind==='knight'){
   const blade=new Group();blade.position.set(-.021,.043,-.04);root.add(blade);state.blade=blade;
   block(.036,.117,.032,ink,0,-.026,0,blade);
   block(.154,.022,.063,brass,0,.032,0,blade);
   block(.061,.23,.023,cream,0,.154,0,blade);
   block(.017,.2,.025,0x98e1ec,0,.155,0,blade);
   attach(new CylinderGeometry(0,.036,.067,4),cream,0,.297,0,blade);
  }else if(kind==='claws'){
   state.tips=[-1,1].map(sign=>{
    const pin=new Group();root.add(pin);pin.position.set(.043*sign,.015,-.05);
    block(.053,.077,.112,coat,0,.016,-.036,pin);
    cap(.003,.023,.102,cream,-.02*sign,.021,-.131,pin).rotation.set(-Math.PI/2,.43*sign,0,'YXZ');
    return pin;
   });
  }else if(kind==='wheels'){
   cap(.115,.115,.055,ink,0,0,-.04);
   ring(.088,.015,coat,0,0,-.004);
   const spoke=state.rotor=new Group();root.add(spoke);
   for(let j=0;j<6;j++){
    const a=j*Math.PI/3;
    block(.03,.021,.015,brass,Math.sin(a)*.092,Math.cos(a)*.092,.011,spoke).rotation.z=-a;
   }
  }else if(kind==='fins'){
   for(let j=0;j<4;j++){
    const t=sphere(.046,j===3?cream:coat,side*(.011+j*.038),.056+j*.014,-.075+j*.019);
    t.scale.set(.83,2.6-j*.15,.6);t.rotation.set(-.59,.24*side,-side*(.4+j*.19));
    if(j!==3){
     const vane=sphere(.008,j===0?cream:mint,0,.011,.04,t);
     vane.scale.set(.8,3,.9);
    }
   }
  }else{
   for(let j=-1;j<=1;j++){
    const finger=sphere(.032,coat,.043*j,.034,-.047);
    finger.scale.y=1.1;
    if(kind==='spines')cap(0,.023,.083,cream,.041*j,.051,-.111).rotation.x=-.94;
   }
   sphere(.037,cream,-side*.05,.013,-.032);
   if(kind==='discs'){
    const disc=state.disc=new Group();root.add(disc);
    disc.position.set(0,.093,-.045);
    ring(.092,.016,brass,0,0,0,disc);
    ring(.071,.008,mint,0,0,0,disc);
    cap(.066,.064,.017,ink,0,0,0,disc);
    ring(.024,.008,cream,0,0,.008,disc);
    for(let j=0;j<3;j++){
     const a=j*Math.PI*2/3;
     block(.016,.028,.023,coat,.049*Math.sin(a),.049*Math.cos(a),.01,disc).rotation.z=-a;
    }
   }else if(kind==='orb'){
    const focus=state.orb=new Group();root.add(focus);
    sphere(.043,h.tint,0,0,0,focus);ring(.061,.006,cream,0,0,0,focus);
   }
  }
 }
 // A bounded set of rays to the grip's eight corners keeps it in front
 // of the wall. No full scene traversal while looking or moving.
 const bounds=new Box3().setFromObject(root),probes=root.userData.coverProbes=[];
 for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])probes.push(new V(x,y,z));
 probes.push(new V());return state;
}

export class HostView{
 constructor(h){
  this.host=h.host;this.kind=silhouette(h);this.geometry=new Set();
  const colour=paint(h.host);
  const barrel=this.barrel=['barrel','sight'].includes(this.kind);
  this.parts=(barrel?[1]:[-1,1]).map(s=>make(h,this.kind,s,colour,this.geometry));
  for(const part of this.parts)h.w.ctx.root.add(part.root);
 }
 dispose(){
  for(const {root} of this.parts)root.removeFromParent();
  for(const geo of this.geometry)geo.dispose();
  this.geometry.clear();this.parts=[];
 }
 draw(h,fp,camera){
  const time=h.w.ctx.time;
  const wave=h.stage>=0?Math.sin(h.elapsed/h.duration*Math.PI):0;
  const wind=h.wind?h.wind/h.attack.wind:0;
  const kick=Math.min(1,h.anim/.23);
  const rush=h.rush?Math.sin(Math.PI*h.rush/h.attack.time):0;
  const swing=wave||Math.sin(kick*Math.PI)||rush;
  const stride=Math.sin(h.travel*2.8)*h.stride;
  const brace=h.guard||h.bracing||h.op==='G'||h.op==='P'?1:0;
  const lens=Math.tan(camera.fov*Math.PI/360),aspect=Math.min(1,camera.aspect/1.22);
  for(const arm of this.parts){
   const {root,side}=arm;
   root.visible=!fp.scoped;
   if(!root.visible)continue;
   const wrist=h.op==='C'||h.op==='X'?Math.sin(h.elapsed/h.duration*Math.PI*2):0;
   const reach=.015*stride*side;
   const push=.028*wind-.084*swing;
   const low=.011*Math.sin(time*3.1)+.012*Math.abs(stride);
   const x=side*(this.barrel?.34-h.focus*.14:.425-.104*swing-.08*brace)+.048*wrist;
   const lift=brace*(side<0&&this.kind==='knight'?.116:.074);
   const y=this.barrel?-.411+.05*wind+.12*h.focus:-.372+.089*swing+lift+reach;
   const z=this.barrel?-.54+.045*kick:-.454+push;
   root.position.set(x*lens*aspect,(y+low)*lens,z).applyQuaternion(camera.quaternion).add(camera.position);
   root.scale.setScalar(Math.min(lens/.78,1.32)*Math.max(.55,aspect));
   root.rotation.set(this.barrel?-.17-kick*.14:-.22+.28*swing,.24*side,side*.08-.12*h.turn);
   root.quaternion.premultiply(camera.quaternion);
   if(arm.light)arm.light.scale.setScalar(1+.39*h.focus);
   if(arm.disc){
    arm.disc.rotation.set(-.68+.3*wind,.32*side,side*time*(h.cool?19:3));
    arm.disc.scale.setScalar(.58+.42*(1-(h.cool/h.baseCool)));
   }
   if(arm.orb){arm.orb.position.set(0,.123+.013*Math.sin(time*6+side),-.05);arm.orb.rotation.set(.58,time*3,0);arm.orb.scale.setScalar(.86+wind*.36)}
   if(arm.tips)arm.tips.forEach((piece,j)=>{piece.rotation.y=(j*2-1)*(-.38+.55*swing)});
   if(arm.blade)arm.blade.rotation.set(-.64-1.1*swing+.31*wind,0,.32+.75*swing);
   if(arm.rotor)arm.rotor.rotation.z=h.travel*2.4*side;
   if(this.kind==='fins')root.rotateZ(side*.24*Math.sin(time*10));
   fp.fitCover(root,camera,h.host);
  }
 }
}
