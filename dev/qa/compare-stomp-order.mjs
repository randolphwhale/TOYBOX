import { engine, installDomStub, makeWorld, stubInput, setInput, seedRandom } from './lib.mjs';
import assert from 'node:assert/strict';
const { registry } = await engine();
await registry.ensureAll();
installDomStub();
const piece = (type, id, pos, props={}, scale=[1,1,1]) => ({type,id,pos,props,scale,rot:0,yaw:0});
async function landing(mode, offsets, armour) {
  seedRandom(7);
  const parts = [piece('start','start',[-8,0,0]),piece('block','floor',[0,-1,0],{},[40,1,40])];
  offsets.forEach((x,i)=>parts.push(piece('enemy_walker','foe'+i,[x,0,0],i===armour?{contactRule:'armoured',armourDamage:1}:{})));
  const world = await makeWorld({version:1,name:'contact test',settings:{killY:-40},parts});
  setInput(world,stubInput());
  for (let i=0;i<5;i++) world.update(1/60);
  const actors=offsets.map((x,i)=>world.entities.find(e=>e.isActor && e.part?.id==='foe'+i));
  actors.forEach((e,i)=>e.pos.set(offsets[i],0,0));
  const hero = world.player;
  hero.pos.set(0,actors[0].body.height-0.08,0);
  hero.grounded=hero.body.grounded=false;
  hero.body.groundCollider=null;
  hero.setState(mode);
  hero.poundPhase=1;
  hero.vel.set(0,mode==='pound'?-34:-10,0);
  let hurt=0;
  const stomps=[];
  world.ctx.events.on('playerHurt',()=>hurt++);
  actors.forEach((e,i)=>{
    const hit=e.onStomp;
    e.onStomp=(...args)=>{stomps.push(i);return hit.apply(e,args);};
    e.onStomp.plain=hit.plain; // Preserve the distinction between ordinary and special landings.
  });
  world._actorContacts(hero);
  console.log('LANDING', JSON.stringify({mode,offsets,armour,applied:actors[armour]?.makerLanding,stomps,hurt,vy:hero.vel.y}));
  if (armour>=0) {
    assert.equal(actors[armour].makerLanding,'armoured');
    assert.ok(hurt>0);
  } else {
    assert.equal(hurt,0);
    assert.deepEqual(stomps,mode==='fall'?[0]:[0,1]);
  }
  world.dispose();
}
for (const mode of ['fall','pound']) {
  await landing(mode,[0,0.35],-1);
  await landing(mode,[0.01,0.35],-1);
  await landing(mode,[0.35],0);
  await landing(mode,[0.01,0.35],1);
  await landing(mode,[0.35,0.01],0);
}
process.exit(0);
