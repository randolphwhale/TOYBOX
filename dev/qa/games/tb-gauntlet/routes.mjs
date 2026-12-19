import { go, wait } from '../../gamebot/dsl.mjs';
import { routes } from '../../../../src/games/gauntlet/index.js';

const runs = {};
for (let s = 0; s < 6; s++) for (const [n, route] of routes.entries()) {
  for (const extra of (n === 3 || n === 6 ? ['', 'b'] : [''])) {
    const key = 's' + (s + 1) + 'c' + (n + 1) + extra;
    const direction = n === 6 && extra ? -1 : 1;
    const course=key.replace(/b$/,'');
    const line=({s2c7:2.5,s3c8:1.9,s4c5:2.97,s6c5:3.45})[course]??2.45;
    const steps = course==='s6c4'?[wait(.47)]:[];
    for (let i = 1; i < route.length; i++) {
      const last = i === route.length - 1;
      const side = ((i + n) % 2 ? 1 : -1);
      const split = i === Math.floor(route.length / 3) || i === Math.floor(2 * route.length / 3);
      const x = direction * (+route[i] * (2.5 + s * 0.35) - (split || last ? 0 : side * line));
      const y = 1 + (s === 2 ? Math.min(i, route.length - 1 - i) * 0.85 : s === 5 ? +route[i] * 0.65 : 0);
      const z = (i - Math.floor(route.length / 2)) * 22;
      const previousX=direction*(+route[i-1]*(2.5+s*.35)),nextX=direction*(+route[i]*(2.5+s*.35));
      const openGap = [2,5].includes(s) || (i%4<=Math.floor(n/3)&&!split);
      const arc=openGap?{takeoff:course==="s2c7"?3.15:3.6,span:course==="s2c7"?8:11,x:(previousX+nextX)/2,z:z-11,dx:nextX-previousX}:null;
      steps.push(go([x, y, z + (last ? 3 : 0)], { arc,tol: 1.7, timeout: 8 }));
    }
    // One-hit remixes permit a clean run and a separate coin hunt.
    if(extra && n===3){
      runs[key+':coins']={steps,expect:{pids:steps.flatMap((step,j)=>step.arc?[0,1,2].map(i=>'arch-'+(j+1-(course==='s6c4'?1:0))+'-'+i):[])}};
      runs[key]={steps:steps.filter(step=>step.v==='go').map(step=>({...step,arc:null})),expect:{cleared:true}};
      continue;
    }
    runs[key] = { steps, expect: { cleared: true, ...(!extra && (n === 3 || n === 6) ? { flags: ['Gold_on_' + (s + 1) + '-' + (n + 1)] } : {}) } };
  }
}
export default runs;
