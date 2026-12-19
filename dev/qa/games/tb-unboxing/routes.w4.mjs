import {go,wait,press,api,defeat} from '../../gamebot/dsl.mjs';
const p=(x,z,y=1)=>go([x,y,z]);
const clear=(...steps)=>({steps:[...steps,go({type:'goal_star'})],expect:{cleared:true}});
const push=(z,s)=>[p(-2*s,z),api('kits.puzzle.tryMove','push',s===1?0:2),wait(0.55),p(0,z)];
const rooms=Array.from({length:8},(_,i)=>{
  const z=8+i*14;
  return [p(0,z-4),...i<5?push(z,i%2?-1:1):[...push(z-2,1),p(0,z),...push(z+2,-1)],...(i===3?[p(4,48)]:[]),p(0,z+5)];
}).flat();
const routes = {
  'w4-hub':{steps:[p(-3,-3),p(-1,5),p(-3,5)],expect:{}},
  'w4-c1':clear(...[0,24,48].flatMap(z=>[p(0,z+6),wait(0.4),p(0,z+22)])),
  'w4-c2':clear(...Array.from({length:9},(_,i)=>p(i%2?-2.6:2.6,10+i*8)),p(0,81)),
  'w4-c3':clear(...[0,28,56].flatMap(z=>[...(z===28?[p(-8,z+6),p(-8,z+2)]:[]),p(4,z+6),...Array.from({length:z/28+1},()=>[press('action'),wait(0.6)]).flat(),p(0,z+12),p(0,z+26)])),
  'w4-c4':clear(...rooms),
  'w4-c5':clear(...Array.from({length:8},(_,i)=>p(i===2?5:[-2,0,2,0][i%4],7+i*5,2.5+1.5*i)),p(0,47,13),defeat('guard')),
  'w4-boss':clear(defeat('king')),
  'w4-secret':clear(...Array.from({length:6},(_,i)=>[p(0,i*16+3),press('action'),wait(0.4),p(0,i*16+15)]).flat())
};
routes['w4-hub'].expect.stars = ['w4-hub-atlas'];
routes['w4-c1'].expect.stars = ['w4-c1-page'];
routes['w4-c2'].expect.stars = ['w4-c2-run'];
routes['w4-c3'].expect.stars = ['w4-c3-light', 'w4-c3-index'];
routes['w4-c4'].expect.stars = ['w4-c4-par', 'w4-c4-alcove'];
routes['w4-c5'].expect.stars = ['w4-c5-race', 'w4-c5-spur'];
export default routes;
