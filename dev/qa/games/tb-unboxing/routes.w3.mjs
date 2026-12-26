import { go, swimTo, jumpTo, checkpoint, defeat, wait, press } from '../../gamebot/dsl.mjs';
const p = (x, z, y = 1) => go([x, y, z]);
const clear = (...steps) => ({ steps: [...steps, go({ type: 'goal_star' })], expect: { cleared: true } });
const routes = {
  'w3-hub': { steps: [p(20,-11),p(20,0)], expect: {} },
  'w3-c1': clear(p(-6,1),p(-6,12),go([-13,2,12],{until:G=>G.save.isGot('w3-c1','w3-c1-sink')}),swimTo([-6,2.8,12],{until:G=>G.hero().pos.x>-7.5}),p(-6,1),...Array.from({length:5},(_,i)=>p(0,6+5*i,2.3+1.3*i)),p(7,26,7.5),jumpTo([14,9,20],{from:7}),jumpTo([7,7.5,26],{from:7}),p(0,31,8.8)),
  'w3-c2': clear(...[4,24,44].flatMap(z=>[p(4,z),press('attack'),p(0,z+1)]),p(0,61),p(-3,65),p(4,65)),
  'w3-c3': clear(p(0,23),checkpoint(),go([-6,1,25],{until:G=>G.save.isGot('w3-c3','w3-c3-jelly')}),p(0,24),...[0,2,0,-2,0].map((x,i)=>p(x,32+i*4.5)),p(0,55)),
  'w3-c4': clear(...Array.from({length:10},(_,i)=>p(i*10,0,Math.max(1,7-i)))),
  'w3-c5': clear(p(0,51),checkpoint(),p(-4,49),defeat('fridge'),p(10,68)),
  'w3-boss': clear(p(0,-5),wait(G => G.world().entities.some(m => m.part?.type === 'crumb_chef_mitt' && m.state === 'drop')),p(-4,-5),jumpTo([0,1,-5],{from:5,tol:1,until:G => G.world().entities.some(m => m.part?.type === 'crumb_head_chef' && m.state === 'tired')}),defeat({type:'crumb_head_chef'},{timeout:12})),
  'w3-secret': clear(...Array.from({length:21},(_,i)=>p(1.7*Math.sin(i*Math.PI/3),5+i*4.5))),
};
routes['w3-hub'].expect.stars = ['w3-hub-sled'];
routes['w3-c2'].expect.stars = ['w3-c2-clean'];
routes['w3-c4'].expect.stars = ['w3-c4-ladle', 'w3-c4-garnish'];
routes['w3-c5'].expect.stars = ['w3-c5-slalom', 'w3-c5-cold'];
routes['w3-c1'].expect.stars = ['w3-c1-fridge', 'w3-c1-sink'];
routes['w3-c3'].expect.stars = ['w3-c3-jelly'];
export default routes;
