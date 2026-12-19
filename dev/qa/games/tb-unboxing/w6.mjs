import {go,checkpoint,defeat,spin} from '../../gamebot/dsl.mjs';
const p=(x,z,y=1)=>go([x,y,z]);
const clear=(...steps)=>({steps:[...steps,go({type:'goal_star'})],expect:{cleared:true}});
const routes = {
  'w6-hub':{steps:[p(-21,-5),p(-26,-11),p(-26,18)],expect:{stars:['w6-hub-race']}},
  'w6-c1':clear(p(0,22),p(0,25,1.5),p(0,30,2.6),p(0,35,1.5),p(0,40),checkpoint(),...[56,61,66,71].map((z,i)=>p(0,z,2.5+1.5*i))),
  'w6-c2':clear(p(0,31),p(0,37),checkpoint(),p(0,101)),
  'w6-c3':clear(p(5,8),p(0,13),p(0,22),checkpoint(),p(-6,29),p(0,34),p(0,42)),
  'w6-c4':clear(p(0,18),p(17.5,18),p(18.3,18),p(19,15),p(22,18),p(0,18),p(-10,14),p(-21,12),p(-22,18),p(-20,14),p(0,14),p(0,32),p(0,37)),
  'w6-c5':clear(p(0,41),checkpoint(),p(0,78),p(0,88),checkpoint(),p(0,91),...Array.from({length:36},()=>spin()),defeat({type:'realm_ser_cinder'},{timeout:40})),
  'w6-boss':clear(p(0,-1),checkpoint(),p(0,2),...Array.from({length:36},()=>spin()),defeat({type:'fern_grumblejaw'},{timeout:40})),
  'w6-secret':clear(...Array.from({length:12},(_,i)=>p(i<6?-6:-10,i<6?-3+i*4:17-(i-6)*4,3+i*2)),p(-4,-3,25),p(-4,10,25)),
};
routes['w6-c4'].expect.stars = ['w6-c4-roots', 'w6-c4-amber'];
routes['w6-c5'].expect.stars = ['w6-c5-gallop'];
export default routes;
