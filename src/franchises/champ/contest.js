// Attach contest equipment to the athlete rig. Kit cylinders and boxes
// start at the foot of their local Y axis. The wrist sits at the end of
// the sleeved arm and controls the prop even in an editor preview.
import {TorusGeometry} from 'three';
import {C,ballMesh,trophyCup} from './models.js';

function place(parent,item,x,y,z){
  item.position.set(x,y,z);parent.add(item);return item;
}
function grip(kit,arm,height){
  const root=place(arm,kit.group(),0,-height*.4*.85,0);
  root.name='wrist';
  return root;
}
function armPose(arm,wrist,x,z){
  arm.rotation.set(x,0,z);
  wrist.quaternion.copy(arm.quaternion).invert();
}
function front(kit,root,r,d,c,x,y,z){
  const disc=place(root,kit.cyl(r,r,d,c,16),x,y,z);
  disc.rotation.x=Math.PI/2;
  return disc;
}
function torsoBadge(kit,g){
  const mark=front(kit,g,.174,.054,C.woodDark,0,1.43,.339);
  front(kit,g,.141,.039,C.gold,0,1.43,.385);
  place(g,kit.star(.094,.038,C.chalk),0,1.34,.422);
  for(const s of [-1,1]){
    const tape=place(g,kit.box(.067,.493,.053,C.navy),s*.046,1.531,.33);
    tape.rotation.z=-s*.462;
  }
  return mark;
}

export function dressCoach(a,kit){
  const {g,refs:r}=a;
  place(g,kit.blob(.401,C.navy,undefined,1,.753,.763),0,.888,.09);
  for(const s of [-1,1]){
    const whisker=place(r.head,kit.roundedBox(.185,.065,.07,.029,C.brown),s*.089,.217,.339);
    whisker.rotation.z=-s*.255;
  }
  const whistle=place(g,kit.cyl(.045,.043,.108,C.silver,8),-.089,1.186,.382);
  whistle.rotation.z=.627;
  for(const s of [-1,1]){
    const cord=place(g,kit.box(.023,.39,.036,C.chalk),-.067,1.213,.36);
    cord.rotation.z=-s*.561;
  }
  const left=r.left=grip(kit,r.arms[0],2.1),right=r.right=grip(kit,r.arms[1],2.1);
  const board=place(left,kit.group(),0,0,.085);board.name='clipboard';
  board.rotation.z=.113;
  place(board,kit.roundedBox(.373,.48,.055,.027,C.woodDark),0,-.294,0);
  place(board,kit.box(.316,.423,.016,C.chalk),0,-.269,.031);
  place(board,kit.roundedBox(.175,.08,.036,.016,C.silver),0,.098,.04);
  for(let i=0;i<3;i++){
    place(board,kit.box(.163,.017,.012,i?C.navy:C.track),.036,.035-.098*i,.043);
    place(board,kit.box(.031,.031,.015,C.turf),-.096,.026-.098*i,.043);
  }
  const meg=r.horn=place(right,kit.group(),0,.185,-.188);meg.name='megaphone';
  place(meg,kit.cyl(.048,.053,.343,C.rubber,8),0,-.299,.185);
  front(kit,meg,.082,.143,C.track,0,0,-.077);
  const shell=place(meg,kit.cyl(.262,.084,.432,C.chalk,16),0,0,.063);
  shell.rotation.x=Math.PI/2;
  front(kit,meg,.279,.066,C.track,0,0,.484);
  front(kit,meg,.222,.01,C.black,0,0,.551);
  r.lamp=place(meg,kit.cyl(.109,.109,.027,C.gold,16,{emissive:0xffc33c,emissiveIntensity:.118}),0,0,.56);
  r.lamp.rotation.x=Math.PI/2;
  const ridge=kit.mesh(new TorusGeometry(.158,.016,6,16),C.chalk);
  place(meg,ridge,0,0,.564);
  const ball=r.ball=place(right,ballMesh(kit,'shot',.257),0,-.004,.091);
  ball.visible=false;
  poseCoach(r,'wait',0,0);
  return a;
}

export function poseCoach(r,state,t,time,winded=false){
  if(!r?.horn)return;
  const blowing=state==='blast',throwing=state==='medicine';
  const lift=blowing?Math.min(1,t*3.2):0;
  const heave=throwing?Math.sin(Math.PI*(t%.5)/.5):0;
  const pant=winded?Math.sin(time*10)*.133:0;
  armPose(r.arms[0],r.left,state==='drill'?-1.722:winded?-.25:-.631,-.175);
  armPose(r.arms[1],r.right,throwing?-.844-1.913*heave:winded?-.334+pant:-.963-.831*lift, .076+.084*(1-lift));
  r.horn.visible=!throwing;r.ball.visible=throwing;
  r.horn.rotation.set(winded?.595:-.074,.41*(1-lift),0);
  if(state!=='wait')r.lamp.material.emissiveIntensity=blowing&&t<.72?1.13:.118;
  r.head.rotation.x=winded?.39+pant:blowing?-.09:0;
}

export function dressChampion(a,kit){
  const {g,refs:r}=a;
  const cape=r.cape=place(g,kit.group(),0,1.965,-.324);
  place(cape,kit.roundedBox(1.088,1.189,.075,.034,C.track),0,-1.189,0);
  place(cape,kit.box(1.09,.066,.081,C.gold),0,-1.177,0);
  const band=kit.mesh(new TorusGeometry(.408,.049,6,18),C.turf);
  band.rotation.x=Math.PI/2;place(r.head,band,0,.602,0);
  for(let i=-3;i<=3;i++){
    const angle=i*.386;
    const leaf=place(r.head,kit.blob(.081,i?C.lime:C.gold,undefined,.76,1.3,.387),
      Math.sin(angle)*.431,.576,Math.cos(angle)*.431);
    leaf.rotation.set(.158,angle,-Math.sign(i)*.67);
  }
  torsoBadge(kit,g);
  const left=r.left=grip(kit,r.arms[0],2.6),right=r.right=grip(kit,r.arms[1],2.6);
  r.cup=place(left,trophyCup(kit,.651),0,-.159,.108);
  r.cup.name='winnerCup';
  const spear=r.spear=place(right,kit.group(),0,0,0);spear.name='javelin';
  front(kit,spear,.043,2.15,C.navy,0,0,-1.066);
  for(const z of [-.94,-.86,.88,.96])front(kit,spear,.049,.048,C.gold,0,0,z);
  const tip=place(spear,kit.cone(.089,.297,C.silver,8),0,0,1.063);
  tip.rotation.x=Math.PI/2;
  const disc=r.disc=place(right,kit.group(),0,0,.121);disc.name='discus';
  place(disc,kit.cyl(.315,.315,.092,C.silver,18),0,-.046,0);
  place(disc,kit.cyl(.248,.248,.055,C.purple,18),0,.042,0);
  place(disc,kit.cyl(.077,.077,.061,C.gold,16),0,.088,0);
  r.ball=place(right,ballMesh(kit,'shot',.254),0,.021,.119);
  poseChampion(r,'intro',0,0);
  return a;
}
export function poseChampion(r,state,t,time){
  if(!r?.cup)return;
  const run=state==='sprint',show=state==='pose',javelin=state==='javelin',put=state==='shotput',spin=state==='discus';
  const pace=run?Math.sin(time*16):0;
  const heave=put?Math.sin(Math.PI*(t%.55)/.55):0;
  const pitch=javelin?Math.min(1,t/.63)*1.291:0;
  r.cape.rotation.x=.297+(run?.648:0)+Math.sin(time*8)*.127;
  r.cup.visible=show||state==='intro';
  r.disc.visible=spin&&t<1;
  r.ball.visible=put;
  r.spear.visible=javelin&&t<.9;
  r.spear.rotation.x=-.714+.485*pitch;
  r.disc.rotation.z=-.43+.142*Math.sin(time*7);
  armPose(r.arms[0],r.left,show?-2.821:spin?-1.651:-.849+pace*.754,show?-.457:spin?-.861:-.194);
  const x=show?-2.821:spin?-1.421:put?-.93-1.893*heave:javelin?t<.9?-1.034-pitch:-1.208:-.54-pace*.823;
  armPose(r.arms[1],r.right,x,show?.457:spin?1.082:.248);
  r.head.rotation.x=show?-.184:run?.282:0;
}
