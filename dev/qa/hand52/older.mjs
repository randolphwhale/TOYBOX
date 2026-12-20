// Stream C projectiles use an enemy body, with separate thinker and
// player-contact paths. Exercise both the outbound hit and an unsafe brush.
import assert from 'node:assert/strict';
import {test,finish,bat,racket,V} from './core.mjs';

for(const type of ['proj_seed','proj_cannonball','proj_iceball','proj_spikeseed','proj_boomerang']){
 await test('legacy return '+type,bat,({c,p,tick,tap,dummy})=>{
  const src=dummy(0,4.8),hp=c.game.hearts;
  const s=c.spawn(type,{pos:[0,.83,2.75],vel:[0,0,-10]});
  s.owner=src;
  if(s.launch)s.launch(src,new V(0,0,-1),5.3);
  tap();tick(9);
  assert(s.owner===p&&s.fromPlayerShot,'still hostile');
  tick(59);assert.equal(c.game.hearts,hp,'hit wielder');
  assert.equal(src.tape.length,1,'return hit count');
  const hit=src.tape[0];
  assert(hit.from===p&&hit.projectile===s,'missing attribution');
 });
 await test('legacy close '+type,racket,({c,p,tick,tap,dummy})=>{
  const src=dummy(0,4.8),hp=c.game.hearts;
  // Actors advance before the player. A boulder at .74 m already overlaps
  // the player, even with the racket's immediate volley.
  const z=type==='proj_cannonball'||type==='proj_iceball'?1.14:.74;
  const s=c.spawn(type,{pos:[0,.64,z],vel:[0,0,-9]});s.owner=src;
  if(s.launch)s.launch(src,new V(0,0,-1),5.3);
  tap();assert(s.owner===p);tick(14);
  assert.equal(c.game.hearts,hp,'player hit by new ally');
 });
}
for(const type of ['proj_cannonball','proj_iceball']){
 await test('already touching '+type,racket,({c,tap,dummy})=>{
  const hp=c.game.hearts;
  const s=c.spawn(type,{pos:[0,.64,.74],vel:[0,0,-9]});s.owner=dummy();
  tap();assert.equal(c.game.hearts,hp-1,'swing erased an earlier hit');
 });
}
for(const type of ['proj_spikeseed','proj_fireball']){
 await test('exception '+type,racket,({c,p,tap,dummy})=>{
  const src=dummy(),s=c.spawn(type,{pos:[0,.8,1.4],vel:[0,0,-4]});
  if(type==='proj_spikeseed'){s.mode='sprout';s.owner=src}
  else s.fromPlayer=true;
  tap();assert(s.owner!==p&&!s.fromPlayerShot,'returned anchored or friendly shot');
 });
}
finish();
