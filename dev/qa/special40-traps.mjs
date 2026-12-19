// Contacts which only happen at a beat, an edge, or during an advancing
// part of a cycle. Set up a position, then leave all response to World.
import {assert,check,mark,point,axis,up,riding,part,finish,fmt,frames,pos,V} from './special40-world.mjs';
const lamp='gloom_cw_falling_chandelier',slab='dune_glyph_crusher',twist='dune_dust_devil';
const web='gloom_cw_cobweb_shuttle',hands='gloom_cw_grave_grabbers',clam='cw_snapclam';
const k='kart_racer';
for(const test of ['hang','shake','drop','outside','chassis','rest','rise']){
 const at={hang:.1,shake:.8,drop:1.41,outside:1.41,chassis:1.41,rest:1.75,rise:2.48}[test];
 await check(lamp,test,({w,e,tick,place,damage,hits})=>{
  const crushed=[];
  w.ctx.events.on('playerCrushed',a=>crushed.push(a.by));
  tick(frames(at));place(point(e,test==='outside'?2.96:test==='chassis'?2.56:0,.05,0));tick(22);
  const hit=test==='drop'||test==='chassis';
  damage(hit?1:0);assert.equal(crushed.length,hit?1:0,'crush count');
  if(hit){assert.equal(crushed[0],e);assert.ok(hits[0].time>1.4&&hits[0].time<1.72)}
  return 'height='+fmt(e.y)+' hit='+String(hits[0]?.time??'none');
 },{props:{hang:.6,height:3,rest:.55},kart:test==='chassis'?k:null});
}
for(const test of ['station','warn','advance','hold','return','roof','side','chassis','fast','above']){
 const at={station:.2,warn:.61,advance:.74,hold:.94,return:1.28,roof:.31,side:.74,chassis:.74,fast:.26,above:.74}[test];
 await check(slab,test,({p,e,tick,place,hits,damage})=>{
  tick(frames(at));
  if(test==='station'){
   const h=e.extras.find(o=>o.name==='housing');assert.ok(h,'missing housing');
   const home=point(e,-.3,0,0);
   assert.ok(mark(h).distanceTo(home)<.03,'housing offset '+pos(mark(h)));
   tick(58);assert.ok(mark(h).distanceTo(home)<.04,'housing followed slab');
   e.setActive(false);tick();assert.ok(!h.visible,'disabled housing visible');return;
  }
  if(test==='roof'){
   place(point(e,.45,e.H+.3,0));tick(22);assert.ok(riding(p,e),'missed ledge');
   const start=p.pos.clone();tick(24);damage(0);
   assert.ok(riding(p,e)&&p.pos.distanceTo(start)>3,'lost roof '+pos(p.pos));return;
  }
  const x=test==='return'?-2:test==='fast'?3.52:2.6;
  const z=test==='chassis'?2.1:test==='side'?2.64:0;
  place(point(e,x,test==='above'?3.8:.08,z));tick(test==='warn'?6:test==='return'?18:test==='fast'?8:11);
  if(test==='warn')assert.ok(e.lampMat.emissiveIntensity>.5,'warning absent');
  const hit=['chassis','advance','fast'].includes(test);
  damage(hit?1:0);
  if(hit){assert.ok(p.vel.dot(axis(e,1,0,0))>5,'wrong expulsion');return 'hit='+hits[0].time}
 },{props:{pattern:'.X.',slot:test==='fast'?.3:.8,reach:test==='fast'?12:4},kart:test==='chassis'?k:null});
}
for(const test of ['outward','reverse','side','high','cooldown']){
 await check(twist,test,({w,e,p,tick,place,damage})=>{
  let triggers=0;w.ctx.events.on('enemyBounced',a=>{if(a.entity===e)triggers++});
  const reverse=test==='reverse',miss=test==='side'||test==='high';
  tick(reverse?168:20);
  place(point(e,test==='side'?1.55:0,test==='high'?3.15:.1,0));tick(3);damage(0);
  assert.equal(triggers,miss?0:1);if(miss)return;
  const vy=p.vel.dot(up(e)),vz=p.vel.dot(axis(e,0,0,1));
  assert.ok(vy>9&&vz*(reverse?-1:1)>4,'launch '+pos(p.vel));
  if(test==='cooldown'){place(point(e,0,.1,0));tick(8);assert.equal(triggers,1)}
  return 'up='+fmt(vy)+' along='+fmt(vz);
 },{props:{shape:'line',length:6,speed:3}});
}
for(const test of ['startup','gap','ride-decay','side','stomp','burn','respawn']){
 await check(web,test,({e,p,tick,place,damage})=>{
  tick(3);
  if(test==='startup'){
   assert.ok(e.colliders.every((c,i)=>c.enabled===e.on[i]),'invisible initial support');
   tick(67);assert.ok(e.colliders.every((c,i)=>c.enabled===e.on[i]&&(!c.enabled||e.segs[i].visible)),'physical and visible segments disagree');return;
  }
  if(test==='gap'){
   place(point(e,0,.12,3.5));tick(20);damage(0);assert.ok(!riding(p,e),'walked on absent web');return;
  }
  tick(41);
  if(test==='ride-decay'){
   place(point(e,0,.12,.5));tick(11);assert.ok(riding(p,e),'failed to land');
   tick(54);damage(0);assert.ok(!riding(p,e)&&!e.colliders[0].enabled,'decayed web held player');return;
  }
  if(test==='burn'||test==='respawn'){
   assert.ok(e.onHit({kind:'fire'}));
   if(test==='burn'){
    assert.ok(p.vel.length()<1,'remote bounce');assert.ok(e.colliders.every(c=>!c.enabled));return;
   }
   tick(94);assert.ok(!e.dead&&!e.dying&&!e.dead_&&e.spider.visible&&e.colliders.some(c=>c.enabled),'failed to rebuild');return;
  }
  const stomp=test==='stomp';
  place(mark(e.spider).addScaledVector(up(e),stomp?.32:-.23),stomp?up(e).multiplyScalar(-4):null);
  tick(3);damage(stomp?0:1);
  if(stomp)assert.ok(e.dead_&&p.vel.dot(up(e))>6&&e.colliders.every(c=>!c.enabled),'web survived stomp');
 },{origin:[18,0,0],props:{length:6,speed:2.5,decay:1.1,respawn:'seconds',respawnTime:.5}});
}
for(const test of ['down','catch','disable','destroy','stomp','outside','mounted','overlap']){
 const extra=test==='overlap'?[part(hands,[16,0,0],{hold:.55},1,0,'second')]:[];
 await check(hands,test,({w,e,p,tick,place,damage})=>{
  const stomp=test==='stomp';
  tick(test==='down'?76:12);
  place(point(e,test==='outside'?1.8:0,stomp?.83:.05,0),stomp?up(e).multiplyScalar(-4):null);tick(4);
  const held=()=>p._holds?.size||0;
  if(stomp)assert.ok(e.gone[0]&&p.vel.dot(up(e))>5,'failed stomp');
  if(['down','stomp','outside','mounted'].includes(test)){
   assert.ok(!held()&&!e.grab,'grabbed outside window');damage(0);return;
  }
  assert.ok(held()&&e.grab,'no hold');
  if(test==='disable')e.setActive(false);
  if(test==='destroy')e.destroy();
  if(test==='overlap')assert.ok(!w.byId.get('second').grab,'grab owned by two rows');
  tick(['disable','destroy'].includes(test)?3:64);
  assert.ok(!held(),'orphan hold');damage(0);
  if(test==='catch')assert.ok(p.pos.clone().sub(e.pos).dot(axis(e,0,0,1))<-.85,'not sent back');
 },{props:{hold:.4},kart:test==='mounted'?k:null,extras:extra});
}
for(const test of ['open','coin','gem','pearl','rattle','snap','escape','closed','high']){
 const holds=['coin','gem','pearl'].includes(test)?test:'none';
 await check(clam,test,({w,e,p,tick,place,damage,hits})=>{
  const time=test==='closed'?3.3:test==='rattle'?2.52:['snap','high','escape'].includes(test)?2.81:.53;
  tick(frames(time));
  const lid=e.colliders[1],pickups=w.entities.filter(a=>['coin','ch_gem'].includes(a.part.type));
  if(test==='closed'){
   assert.ok(lid.enabled&&e._ph==='shut');place(point(e,0,1.6,0));tick(26);damage(0);
   assert.ok(riding(p,e)&&p.pos.clone().sub(e.pos).dot(up(e))>1,'missed lid');return;
  }
  assert.ok(!lid.enabled);
  if(test==='pearl')assert.ok(e.rig.pearl.visible&&!pickups.length);
  const score=w.game.score.get('player'), coins=w.game.coins;
  if(test==='coin'||test==='gem'){
   assert.equal(pickups.length,1);assert.ok(pickups[0].pos.distanceTo(point(e,0,test==='coin'?.5:.9,0))<.1,'pickup misaligned');
  }
  place(point(e,test==='escape'?2.05:0,test==='high'?2.92:.56,0));
  tick(test==='open'?30:9);
  if(test==='coin'||test==='gem')assert.ok(pickups[0].collected||!pickups[0].alive||!w.entities.includes(pickups[0]),'pickup missed');
  if(test==='coin')assert.equal(w.game.coins-coins,1,'coin reward');
  if(test==='gem')assert.equal(w.game.score.get('player')-score,100,'gem reward');
  if(test==='open'||test==='rattle')assert.equal(e._ph,test);
  damage(test==='snap'?1:0);
  if(test==='snap')assert.ok(hits[0].time>=2.9&&p.vel.dot(axis(e,0,0,1))>5,'wrong snap/throw');
 },{props:{holds}});
}
for(const test of ['late-snap','kart-edge','kart-miss','gem-shut','gem-active','gem-course','gem-destroy','gem-revive']){
 const gem=test.startsWith('gem-'),kart=test.startsWith('kart-')?k:null;
 const extras=test==='gem-course'?[part('ch_gem',[0,0,16])]:[];
 await check(clam,test,({w,p,e,tick,place,damage})=>{
  tick(gem?31:test==='late-snap'?176:171);
  if(!gem){
   place(point(e,test==='kart-edge'?1.64:test==='kart-miss'?2.35:0,.55,0));tick(5);
   damage(test==='kart-miss'?0:1);return;
  }
  const prize=e.prize;
  assert.ok(prize?.alive&&!prize.inactive&&!prize.collected,'no gem');
  const score=w.game.score.get('player'),course=w.ctx.kits?.challenge;
  if(test==='gem-course')assert.ok(course,'course missing');
  if(test==='gem-shut'){
   tick(172);assert.ok(prize.inactive&&!prize.object3D.visible,'prize outside shell');
   place(point(e,0,1.43,0));tick(18);assert.equal(w.game.score.get('player'),score);
   place(new V(0,0,-16));tick(113);
  }
  if(test==='gem-active'){
   e.setActive(false);tick(2);assert.ok(prize.inactive&&!prize.object3D.visible,'prize outlived hiding');
   e.setActive(true);tick(2);
  }
  if(test==='gem-destroy'){
   e.destroy();tick(2);assert.ok(!prize.alive||!w.entities.includes(prize),'orphan prize');return;
  }
  if(test==='gem-revive'){
   e.onHit({kind:'star'});tick(5);assert.ok(prize.inactive,'prize active during death');tick(137);
   assert.ok(!e.dead,'clam stayed dead');
   // Revival rejoins a rattle. Wait for the following open window.
   tick(159);assert.equal(e._ph,'open');
  }
  assert.ok(prize.alive&&!prize.inactive&&!prize.collected,'prize did not return');
  const old=course?.score;
  place(point(e,0,.56,0));tick(18);
  assert.equal(w.game.score.get('player')-score,100,'wrong score');
  if(course)assert.equal(course.score-old,100,'wrong course score');
  place(new V(0,0,-16));tick(42);
  assert.ok(!w.entities.includes(prize),'prize not removed');damage(0);
 },{props:{holds:gem?'gem':'none',respawn:'seconds',respawnTime:.5},kart,extras});
}
finish();
