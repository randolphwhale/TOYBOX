import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={}){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
for(const d of ['up','left','right','front','back','down']){
 const {w,p,i,tick}=await play([part('start',[0,3,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:d})]);
 tick(110);console.log(d,p.pos.toArray(),p.grounded,p.state,p.gravityFrame?.q.toArray());
 assert.ok(p.grounded,d);
 const coords={up:['y',10],down:['y',0],front:['z',6],back:['z',-6],left:['x',-6],right:['x',6]};
 const [axis,value]=coords[d];assert.ok(Math.abs(p.pos[axis]-value)<.01,d);
 const origin=p.pos.clone();i.jump.pressed=i.jump.held=true;tick(11);assert.ok(Math.abs(p.pos.distanceTo(origin)-1.957)<.01);console.log('jump',p.pos.distanceTo(origin));
 w.dispose();
}
{
 const {w,p,i,tick}=await play([part('start',[0,8.1,0]),part('gravity_planet',[0,-8,0])]);
 tick(40);i.move.z=1;
 for(let j=0;j<12;j++){tick(30);assert.ok(p.grounded&&Math.abs(p.pos.length()-8)<.01);if(j===5)assert.ok(p.pos.y<-7.9);console.log('orbit',p.pos.toArray().map(x=>+x.toFixed(2)),p.pos.length(),p.grounded)}
 w.dispose();
}
for(const enemies of [false,true]){
 const {w,p,tick}=await play([part('start',[0,.1,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:'down',signal:'X',override:'up',enemies}),part('gravity_switch',[4,0,-3],[1,1,1],{sequence:'down,left,right,up',advance:'A'}),part('enemy_walker',[4,1,4],[1,1,1],{$ai:{mode:'sentry',aggro:'never'}})],{view:{preset:'top'}});
 const foe=w.entities.find(e=>e.part?.type==='enemy_walker');
 tick(30);w.signals.set('X',true);tick(120);
 const cam=w.camera.camera;
 assert.ok(cam.position.y>0&&cam.position.y<10&&cam.getWorldDirection(new V()).y>.8);
 assert.ok(Math.abs(foe.pos.y-(enemies?10:1))<.01);
 console.log('top',w.ctx.kits.view?.kind,cam.position.toArray(),cam.getWorldDirection(new V()).toArray(),p.pos.toArray(),foe.pos.toArray(),foe.isEnemy);
 w.signals.set('X',false);tick(90);w.signals.pulse('A');tick(100);assert.ok(Math.abs(p.pos.x+6)<.01);console.log('left pulse',p.pos.toArray(),foe.pos.toArray());
 w.dispose()
}
{
 const {w,p,i,tick}=await play([part('start',[0,.1,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:'up'}),part('gravity_bot',[0,6,0],[1,1,1],{output:'R'})]);
 tick(130);assert.ok(w.signals.get('R'));console.log('robot',p.pos.toArray(),w.signals.get('R'));w.dispose()
}
for(const type of ['kart_racer','kart','travel_trotter','travel_bounder','travel_gustwing']){
 const {w,p,i,tick}=await play([part('start',[0,.1,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{signal:'A',override:'up'}),part(type,[0,.3,0])]);
 const k=w.entities.find(e=>e.part?.type===type);assert.ok(k);if(k){p.mount(k);tick(6);w.signals.set('A',true);tick(120);assert.ok(p.mounted===k&&Math.abs(k.pos.y-10)<.01&&p.pos.y<10,type);console.log(type,k.pos.toArray(),p.pos.toArray(),p.mounted===k)}
 w.dispose();
}
import {gravityTour} from '../../src/parts/gravityShowcase.js';
for(const planet of [false,true]){
 const {w,p,i,tick}=await play(gravityTour(planet).parts);
 tick(15);i.move.z=1;
 for(let n=0;n<260;n++){
  if(!planet){const a=w.camera.rig.yaw;i.move.z=Math.cos(a)*(p.pos.z<-.1||p.pos.y>11?1:0);i.move.x=Math.sin(a)*(p.pos.z<-.1||p.pos.y>11?1:0);}
  tick(1);if(n%30===0)console.log(planet,n,p.pos.toArray(),p.state,w.game?.finished,w.signals.get('core'),w.game?.coins);
 }
 assert.ok(w.game.finished);if(!planet)assert.ok(w.signals.get('core'));
 w.dispose();
}
for(const type of ['enemy_walker','enemy_boss','enemy_charger','enemy_bouncer','enemy_shell','enemy_flyer','enemy_spiky','enemy_chaser','enemy_turret','enemy_bomb','enemy_mole']){
 const {w,p,tick}=await play([part('start',[-3,.1,-3]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:'up',enemies:true}),part(type,[2,0,2])]);
 const e=w.entities.find(e=>e.part?.type===type);
 tick(120);assert.ok(e.gravityFrame&&e.alive&&Number.isFinite(e.pos.length()));if(!['enemy_flyer','enemy_bouncer'].includes(type))assert.ok(e.pos.y>9,type);console.log('foe',type,e.pos.toArray(),e.alive,!!e.gravityFrame);w.dispose()
}
{
 const {w,p,i,tick}=await play([part('start',[2,1,2]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:'up'})]);
 tick(110);const s=w.ctx.spells;s.add('spring_leap');console.log('magic',s.deck,s.cast(0),p.vel.toArray());tick(10);assert.ok(p.pos.y<8);console.log('leap',p.pos.toArray());i.respawn.pressed=true;tick(1);assert.ok(Math.abs(p.pos.x-2)<.01&&p.pos.y<3);console.log('respawn',p.pos.toArray());w.dispose()
}
for(const mode of ['pace','path','loop','circle','hop','timed']){
 const {w,p,tick}=await play([part('start',[-3,.1,-3]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{signal:'X',override:'up',enemies:true}),part('enemy_walker',[1,0,0],[2,2,2],{$ai:{mode,aggro:'never',range:2}})]);
 const e=w.entities.find(e=>e.part?.type==='enemy_walker');
 tick(30);w.signals.set('X',true);tick(90);console.log('pattern',mode,e.pos.toArray());assert.ok(e.pos.y>7,mode);w.signals.set('X',false);tick(90);assert.ok(e.pos.y<3,mode);w.dispose()
}
{
 const {w,p,tick}=await play([part('start',[0,3,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{group:'Z'}),part('gravity_relay',[0,3.8,0],[1,1,1],{group:'Z',sequence:'down, right, up'}),part('gravity_compass',[2,1,1],[1,1,1],{group:'Z',when:'right',output:'yes'})]);
 tick(110);assert.ok(p.pos.x>5.9&&p.grounded&&w.signals.get('yes'));console.log('relay and compass OK');w.dispose();
}
{
 const {w,p,tick}=await play([part('start',[0,8.1,0]),part('gravity_planet',[0,-8,0],[1,1,1],{coreOnly:true}),part('block',[0,4,0],[2,1,2])]);
 tick(90);assert.ok(Math.abs(p.pos.y-5)<.01);console.log('custom planet surface OK');w.dispose()
}
import {vectors} from '../../src/parts/gravity.js';
for(const d of Object.keys(vectors)){
 const {w,p,tick}=await play([part('start',[0,3,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:d})],{view:{preset:'top'}});
 tick(150);const cam=w.camera.camera,alignment=cam.getWorldDirection(new V()).dot(new V(...vectors[d]));
 console.log('top camera',d,alignment,cam.position.toArray());assert.ok(alignment>.78);assert.ok(cam.position.y>0&&cam.position.y<10&&Math.abs(cam.position.z)<6&&Math.abs(cam.position.x)<6);
 w.dispose()
}
{
 const {w,p,tick}=await play([part('start',[0,3,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:'up'}),part('gravity_field',[0,-.5,0],[1.2,1.2,1.2],{priority:4,direction:'left',enable:'Q'})]);
 tick(100);assert.ok(p.pos.y>9.9);w.signals.set('Q',true);tick(120);assert.ok(p.pos.x<-5.9);w.signals.set('Q',false);tick(120);assert.ok(p.pos.y>9.9);console.log('priority and enable OK');w.dispose();
}
for(const type of ['ramp','ramp_steep','hill','cylinder','shape_cone','block']){
 const surf=part(type,[0,7,0],[2,1.5,2]);surf.yaw=33;
 const {w,p,tick}=await play([part('start',[0,.1,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{direction:'up'}),surf]);
 tick(115);assert.ok(p.grounded&&Math.abs(p.pos.y-7)<.01,type);console.log('underside',type,p.pos.toArray(),p.grounded);w.dispose();
}
for(const type of ['kart_racer','travel_trotter']){
 const {w,p,i,tick}=await play([part('start',[0,.1,0]),...shell,part('gravity_field',[0,-1,0],[1.2,1.2,1.2],{signal:'A',override:'right'}),part(type,[0,.3,0])]);
 const k=w.entities.find(e=>e.part?.type===type);p.mount(k);tick(6);w.signals.set('A',true);tick(120);const start=k.pos.clone();i.move.z=1;tick(28);
 assert.ok(Math.abs(k.pos.x-6)<.01&&k.pos.distanceTo(start)>1&&p.mounted===k);console.log('wall drive',type,start.toArray(),k.pos.toArray(),p.mounted===k);w.dispose()
}
