// Independent camera path at the maximum 120 m radius. Move the vehicle
// along the true baked surface in 1 m increments at 30 m/s, bypassing
// engine power and gravity so this only measures camera behaviour.
// node dev/qa/p3_kart_max.mjs
import {installDomStub, engine, makeWorld, stubInput, setInput, heavySlot, finish } from './lib.mjs';
heavySlot(); installDomStub();
await engine();
const K = await import('../../src/parts/kit_kart_track.js');
const metrics = {}, offenders = [];
for(const type of ['kt_loop','kt_loop_tilted']){
  const { parts } = K.layChain([['kt_straight',{ length: 24 }],[type,{ radius:120 }],['kt_straight',{ length: 40 }]], { pos:[0,12,0], yaw:0 }, 'p');
  const pos = K.localToWorld(parts[0], [0,K.DECK_Y,3]);
  const lvl = { version:1, name: type, settings:{killY:-120,kits:{kart:true}}, parts:[...parts,
    { id:'kart', type:'kart_racer', pos, rot:0, yaw:0, scale:[1,1,1], props:{} },
    { id:'st', type:'start', pos:[6,pos[1]+1,3], rot:0, yaw:0, scale:[1,1,1], props:{} }] };
  const w = await makeWorld(lvl, { noBatch:true }), inp = stubInput(); setInput(w, inp);
  const k = w.entities.find(e=>e.isKart), cam = w.camera.camera;
  w.player.mount(k); const T = k.kb.track; T.ensure();
  const seg=T.segs[1];
  for (let i=0; i<40; i++) w.update(1/30);
  let minClear=Infinity, minBack=Infinity, maxTurn=0, prev=null;
  for (let i=0; i<=seg.len; i++) {
    const pt=T.surfacePoint(seg,i,0); k.pos.fromArray(pt.pos); k.kb.up.fromArray(pt.n);k.kb.fwd.fromArray(pt.T);
    Object.assign(k.kb,{mode:'track',seg:1,s:i,u:0,speed:30});k.kb._orient();k.vel.set(0,0,30);k.seatRider();w.camera.update(1/30,inp);
    if(i<10) continue;
    const under=T.locate(cam.position.toArray(), {minH:-2,maxH:7,slack:0.1});
    if (under) minClear=Math.min(minClear,under.h);
    minBack=Math.min(minBack,-cam.position.clone().sub(k.pos).dot(k.camFwd));
    if(prev)maxTurn=Math.max(maxTurn,prev.angleTo(cam.quaternion)*30);
    prev=cam.quaternion.clone();
  }
  metrics[type] = {minBack,minClear,maxTurn};
  if (!(minBack > 3 && minClear > 1 && minClear < Infinity && maxTurn < 2)) offenders.push(type + ' ' + JSON.stringify(metrics[type]));
  w.dispose();
}
finish({name:'p3_kart_max', status:offenders.length?'FAIL':'PASS',summary:'2 scripted 120 m camera paths', metrics, offenders});
