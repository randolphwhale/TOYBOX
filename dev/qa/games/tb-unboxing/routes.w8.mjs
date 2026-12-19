import {go,checkpoint,defeat,wait,press,steer} from '../../gamebot/dsl.mjs';
const p=(x,z,y=1)=>go([x,y,z]);
const clear=(...s)=>({steps:[...s,go({type:'goal_star'})],expect:{cleared:true}});
const boss=G=>G.world().entities.find(e=>e.part?.type==='stomp_boss_mega_mungo'&&e.alive!==false&&!e.dead&&!e.dying);
const chase=(G,t,buttons,stop=0)=>{
 const h=G.hero(),a=G.world().ctx.camera.inputYaw??G.world().ctx.camera.yaw??0;
 const dx=t.x-h.pos.x,dz=t.z-h.pos.z,d=Math.hypot(dx,dz);
 if(d<stop||!d)return {x:0,z:0,buttons};
 return {x:(-dx*Math.cos(a)+dz*Math.sin(a))/d,z:(dx*Math.sin(a)+dz*Math.cos(a))/d,buttons};
};
const punch=steer((G,f)=>{
 const target=boss(G);
 const buttons=f%8<3?['attack']:[];
 if(f%80<10&&!target.isOpen())buttons.push('jump');
 return chase(G,target.pos,buttons,3.1);
},G=>!boss(G),{timeout:75});
const patrol=steer((G,f)=>{
 const w=G.world(),guard=w.entities.find(e=>e.isGuardTarget);
 const sw=w.entities.find(e=>e.part.props?.$group==='backup');
 if(sw&&!sw.inactive&&!guard?.spent&&w.ctx.time<31.8){
    if(G.hero().mounted)return {x:0,z:0,buttons:f%8<2?['action']:[]};
    return chase(G,sw.pos,f%28<4?['jump']:[],.2);
 }
 if(w.ctx.time>=31.8&&w.ctx.time<36&&!G.save.isGot('w8-c4','w8-c4-watch')&&guard?.spent)
    return chase(G,{x:0,z:6},[],.2);
 const foes=G.world().entities.filter(e=>e.isEnemy&&e.alive!==false&&!e.dying&&!e.dead&&e.pos);
 const dist=e=>Math.hypot(e.pos.x,e.pos.z-2);
 const target=foes.sort((a,b)=>dist(a)-dist(b))[0]?.pos||{x:0,z:0};
 const buttons=f%10<2?['attack']:[];
 if(f%55<12)buttons.push('jump');
 return chase(G,target,buttons,1.8);
},G=>G.phase()==='clear',{timeout:52});
export default {
 'w8-boss':clear(p(0,-17),press('action'),punch,press('action')),
 'w8-hub':{steps:[p(16,-16),p(17,-9.5),wait(G=>G.hero().pos.y>9),p(17,3,9)],expect:{stars:['w8-hub-dock']}},
 'w8-c4':{steps:[p(-5,-6),press('action'),patrol],expect:{cleared:true,stars:['w8-c4-watch']}},
 'w8-c1':clear(p(0,6),p(0,45),p(2,51),p(2,58)),
 'w8-c2':clear(p(0,26),p(0,51),checkpoint(),p(0,74)),
 'w8-c3':clear(p(0,7),p(0,33),p(0,41.5),wait(G=>G.hero().pos.y>10),p(0,48,10),checkpoint(),p(0,53,10),press('jump',{hold:140}),p(0,61,21)),
 'w8-c5':clear(p(0,5),p(0,12,2),go([3,3,20],{tol:1.5,ytol:3}),p(0,29,3),checkpoint(),p(4,33,3),p(4,39,3),p(6,46,3.5),p(4,53,4),p(6,60,4.5),p(4,66,5),checkpoint(),defeat({type:'star_vanguard_walker'})),
 'w8-secret':clear(p(0,4),...[[0,11,1],[-3,17,2],[-2,24,3],[3,29,3],[8,33,2],[9,40,3],[5,45,4],[-1,48,4],[-6,53,3],[-5,60,4],[0,65,5],[5,70,6]].map(t=>p(...t))),
};
