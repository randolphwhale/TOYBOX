import {go,checkpoint,defeat,wait,steer} from '../../gamebot/dsl.mjs';
const p=(x,z,y=1)=>go([x,y,z]);
const clear=(...s)=>({steps:[...s,go({type:'goal_star'})],expect:{cleared:true}});
const bonus=(stars,...steps)=>({...clear(...steps),expect:{cleared:true,stars}});
export default {
 'w7-boss':clear(p(-16,-15),p(-16,-1,5),p(-1,16,9),p(16,1,13),wait(1.6)),
 'w7-hub':{steps:[p(-10,-11),p(-10,-6),p(-10,0),p(-10,6),p(-10,10),p(-14,15),steer(()=>({x:0,z:1}),G=>G.hero().pos.z>18.5),p(16,19,5)],expect:{stars:['w7-hub-cable','w7-hub-wind']}},
 'w7-c1':bonus(['w7-c1-rotor'],p(-6,3),p(-6,31,4),p(-3,31,4),p(-5,61,6)),
 'w7-c2':bonus(['w7-c2-stop'],p(4,6),p(4,33,-1),p(10,34,-1),p(4,35,-1),p(4,45,-1),p(4,78,-1),p(4,82,1)),
 'w7-c3':bonus(['w7-c3-dark'],...[0,1,2].flatMap(i=>[p(-7,i*23+5,1+3*i),p(-7,i*23+10,2+3*i),p(-7,i*23+15,3+3*i),p(-7,i*23+22,4+3*i)])),
 'w7-c4':bonus(['w7-c4-tempo'],p(0,10),p(5,15),p(0,15),p(0,19),p(3,23),p(3,35),p(0,39),p(0,46),p(-5,47),p(0,47),p(0,51),p(-3,55),p(-3,67),p(0,71)),
 'w7-secret':clear(p(0,5),...Array.from({length:14},(_,i)=>p(Math.sin(i*Math.PI/6)*7,18-Math.cos(i*Math.PI/6)*7,2+i*1.25)),p(8,13,19.5),...Array.from({length:6},(_,i)=>p(8,18+i*5,19.5))),
 'w7-c5':bonus(['w7-c5-hold'],p(-4,4),p(-6,23,4),p(0,22,4),p(-6,26,4),...[0,1,2,3,4,5].map(j=>p(-6+j*1.2,30+j*4,5+j)),p(0,54,10),checkpoint(),defeat({type:'cloud_quartermaster_squall'})),
};
