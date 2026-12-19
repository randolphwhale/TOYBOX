// Real first-person inputs from spawn. Check the support itself and every
// individual power socket during combat, including shield reboots.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {trialLevel} from '../../src/parts/orbitTrials.js';

const {registry,THREE}=await engine();
await registry.ensureAll();
const {Vector3:V,Quaternion:Q}=THREE;
const Y=new V(0,1,0),boss='volt_overlord_mainframe';
const live=e=>e.alive!==false&&!e.dying&&!e.dead;
const approach=(input,p,cam,at)=>{
  const d=at.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv);
  const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),len=Math.hypot(d.x,d.z);
  const speed=Math.min(1,Math.max(0,(len-.14)*1.5))/(len||1);
  input.move.x=(-c*d.x+s*d.z)*speed;
  input.move.z=(s*d.x+c*d.z)*speed;
  return len;
};

async function run(shape,timing,inset,combat) {
  const level=trialLevel(boss,shape);
  const w=await makeWorld(level);
  try {
    const p=w.player,i=stubInput(),e=w.entities.find(x=>x.part.type===boss),cam=w.ctx.firstPerson;
    setInput(w,i);
    let frames=0,peak=0,error=0,climbed=0;
    const nodes=new Map(),sets=[new Set(),new Set(),new Set()],locks=new Set();
    const step=()=>{
      w.update(1/60);
      i.clearEdges();
      frames++;
      assert(!p.dead&&!w._pErr&&!w.entities.some(a=>a._errd),'life or entity fault at '+frames+' '+p.deathReason);
      if(frames>1)assert(p.gravityFrame&&cam.active,'left the atmosphere or camera');
      peak=Math.max(peak,(shape==='moon'?p.pos.length():Math.hypot(p.pos.x,p.pos.z))-16);
      for(const n of e.nodes)if(live(n)){
        if(!nodes.has(n)){
          const indices=[[1,3,5],[2,4,6,0],[3,5,7,1]][e.phase];
          const deck=ledges()[indices[Array.from(e.nodes).indexOf(n)]];
          assert(deck);
          nodes.set(n,deck);sets[e.phase].add(deck);
        }
        const deck=nodes.get(n),basis=deck.towerBasis||new Q();
        const d=n.pos.clone().sub(deck.pos).applyQuaternion(basis.clone().invert()).applyAxisAngle(Y,-deck.yaw);
        // The full 90 cm square foot must stand on a 4 m long, 15 cm high deck.
        assert(Math.abs(d.x)+.45<=2.001&&Math.abs(d.z)+.45<=.75*deck.scale.z+.001,'off deck '+d.toArray());
        assert(Math.abs(d.y-.15)<.001,'node height '+d.y);
        error=Math.max(error,Math.abs(d.y-.15));
        if(n.gravityFrame){
          assert(n.gravityFrame.q.angleTo(basis)<1e-5,'tilted socket');
          locks.add(n);
        }
      }
    };
    const ledges=()=>w.entities.filter(a=>a.part.type==='volt_catwalk');
    for(let k=0;k<15;k++)step();
    const decks=ledges();
    assert.equal(decks.length,8);
    assert.equal(e.nodes.size,3);
    const top=Y.clone().applyQuaternion(e.gravityFrame.q);
    const land=[];
    let jumpEnd=0;
    if(timing){
      for(let k=0;k<840;k++){
        const index=decks.indexOf(p.groundCollider?.owner);
        if(p.grounded&&index>=climbed){
          assert.equal(index,climbed,'skipped a platform');
          climbed++;
          land.push(k);
          if(climbed===8)break;
        }
        const at=decks[climbed].pos.clone().addScaledVector(top,.15);
        const toward=e.pos.clone().sub(at).projectOnPlane(top).normalize();
        const len=approach(i,p,cam,at.addScaledVector(toward,inset));
        i.jump.pressed=(p.grounded&&len<(climbed?timing:5.1)||p.state==='ledge')&&k>jumpEnd+6;
        if(i.jump.pressed)jumpEnd=k+26;
        i.jump.held=k<jumpEnd;
        step();
      }
      console.log('climb',shape,timing,inset,land.join(','),'peak',peak.toFixed(2),'hearts',w.game.hearts);
      assert.equal(climbed,8);
      assert(peak>12);
    }
    if(!combat)return;
    for(let k=0;k<5100&&live(e);k++){
      const weak=[...e.nodes].filter(live).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0]||e;
      const ray=w.gravity.aimPoint(weak,weak.body.height*.52,new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
      const turn=Math.atan2(ray.x,ray.z)-cam.yaw;
      i.lookMouse={dx:-Math.atan2(Math.sin(turn),Math.cos(turn))/.0025,dy:(-Math.asin(ray.y)-cam.pitch)/.0025};
      i.attack.pressed=!i.attack.held;i.attack.held=true;
      i.move.x=.68;
      const gap=p.pos.distanceTo(weak.pos);
      i.move.z=gap<4?-.75:gap>8?.75:0;
      i.jump.pressed=k%88===45;i.jump.held=k%88>=45&&k%88<58;
      step();
    }
    assert(e.hp<=0&&!live(e),'missing defeat '+e.hp);
    assert.deepEqual(sets.map(s=>s.size),[3,4,4]);
    assert.equal(nodes.size,locks.size,'unobserved deck frame');
    i.attack.pressed=i.attack.held=false;
    i.lookMouse={dx:0,dy:0};
    let goal;
    for(let k=0;k<660&&!w.game.finished;k++){
      goal??=w.entities.find(a=>a.part.type==='goal_star');
      i.move.x=i.move.z=0;
      i.jump.held=i.jump.pressed=!!goal&&approach(i,p,cam,goal.pos)<4&&k%80===42;
      step();
    }
    console.log('combat',shape,'decks',sets.map(s=>s.size).join('/'),'nodes',nodes.size,'max vertical gap (m)',error.toExponential(3),'hp',e.hp,'goal',w.game.finished,'frames',frames);
    assert(goal&&w.game.finished);
  } finally {w.dispose()}
}

for(const shape of ['moon','column']){
  for(const [timing,inset] of [[5.1,0],[5.4,0],[4.9,.4]])await run(shape,timing,inset,false);
  await run(shape,0,0,true);
}
console.log('PASS Power Spiral supports, three shield cycles and both rewards');

