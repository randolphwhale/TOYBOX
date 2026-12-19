// Spot checks across the open parts of the machines and the surrounding solids.
import { makeWorld, finish } from './lib.mjs';
import { localToWorld } from '../../src/parts/kit_kart_track.js';

const offenders = [];
let checks = 0;
for (const yaw of [0, 37]) {
  for (const [type, points] of [
    ['fold_kt_flat_tunnel', [[0,2,7,false],[4,2,7,true],[0,4,7,true]]],
    ['fold_kt_paper_tube', [[0,2,11,false],[0,6.95,11,true]]],
    ['tide_kt_cannon_launch', [[0,2,8,false],[0,6.4,8,true],[0,-6.4,8,true]]],
    ['crumb_kh_toaster_jump', [[0,1,8,true],[3,1,8,false]]],
    ['crumb_kh_sugar_chicane', [[-4,1,4,true],[0,1,4,false]]],
    ['crumb_kh_cleaver_gate', [[0,2,8,false],[0,6.6,8,true]]],
    ['star_kt_airlock_doors', [[0,2,8,false],[0,6.6,8,true]]]
  ]) {
    const part = {id:'road',type,pos:[4,2,3],yaw,scale:[1,1,1],props:{}};
    const w = await makeWorld({version:1,name:type,settings:{kits:{kart:true}},parts:[
      part, {id:'start',type:'start',pos:[-20,1,1],props:{}}
    ]},{noBatch:true});
    const road = w.byId.get('road');
    const check = (ok,where) => { checks++; if (!ok) offenders.push({type,yaw,where}); };
    for (const [x,y,z,expected] of points) {
      const p = localToWorld(part,[x,y,z]);
      const solid = road.colliders.some(c => c.enabled && c.solid && c.containsPoint(...p));
      check(solid === expected, {x,y,z,expected});
    }
    if (type === 'fold_kt_paper_tube') {
      const rig = road.rigs[0], stripe = rig.refs.stripe;
      const before = stripe.rotation.z;
      rig.update(1/60, rig.ctx);
      check(stripe.rotation.z > before, 'rotating stripe');
      const s = Math.sin(stripe.rotation.z), c = Math.cos(stripe.rotation.z);
      check(stripe.children.every(t => t.visible === (t.position.x*s + t.position.y*c >= 0)), 'visible half of stripe');
    }
    if (type === 'star_kt_airlock_doors') {
      const rig = road.rigs[0];
      for (const [phase,closed] of [[0.2,false],[0.75,true],[0.99,false]]) {
        rig.t = phase * (rig.part.props.period || 3);
        rig.anim();
        const width = rig.part.props.width || 14;
        check((Math.abs(rig.refs.R.position.x - rig.refs.L.position.x - width / 2) < 1e-4) === closed, {phase,width});
        check(!!rig.hit({x:0,y:1,z:0}) === closed, {phase,closed});
      }
    }
    w.dispose();
  }
}
console.log(offenders);
finish({name:'p5_track_hazards',status:offenders.length?'FAIL':'PASS',summary:checks+' contacts and timing checks, '+offenders.length+' failed',offenders});
