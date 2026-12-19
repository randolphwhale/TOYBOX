import {go,defeat,checkpoint} from '../../gamebot/dsl.mjs';
const p=(x,z,y=1)=>go([x,y,z]);
const clear=(...steps)=>({steps:[...steps,go({type:'goal_star'})],expect:{cleared:true}});
const routes = {
  'w5-hub':{steps:[p(-8,-5),p(-13.2,-2),p(-13.2,4),p(-8,7),p(-2.8,4),p(-2.8,-2),p(-8,-5),p(-8,-6.5),p(0,-11),p(24,-10),p(24,10),p(20,8),p(20,-7),p(7,-8)],expect:{}},
  'w5-c1':clear(p(0,35),checkpoint(),go([7,1,42],{until:G=>G.save.isGot('w5-c1','w5-c1-night')})),
  'w5-c2':clear(p(0,12),p(0,20),p(0,34),p(0,39),p(0,46),checkpoint(),p(0,60),p(0,65),p(0,72),p(2,85)),
  'w5-c3':clear(p(0,10),...[2,3.5,5,5,3.5,2].map((y,i)=>p(0,19+i*13,y)),p(0,92),go([6,1,99],{until:G=>G.save.isGot('w5-c3','w5-c3-roof')})),
  'w5-c4':clear(p(-4,5),p(0,21),checkpoint(),p(-8,24),p(-8,39),p(0,52)),
  'w5-c5':clear(...Array.from({length:8},(_,i)=>p(i%2?1:-1,12+5*i,2.5+1.5*i)),p(0,52,14),checkpoint(),defeat({type:'gloom_headless_coachman'})),
  'w5-boss':clear(p(0,1),checkpoint(),defeat({type:'carni_ringmaster_overwind'},{timeout:90})),
  'w5-secret':clear(p(0,13),p(12,13),p(12,25),p(-6,25),p(-12,25,2.7),p(-6,25),p(-6,37),p(6,37)),
};
routes['w5-hub'].expect.stars = ['w5-hub-lap', 'w5-hub-club'];
routes['w5-c1'].expect.stars = ['w5-c1-night'];
routes['w5-c3'].expect.stars = ['w5-c3-roof'];
export default routes;
