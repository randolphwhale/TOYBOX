// Public camera transitions, per-zone lenses, editor persistence, decoded
// settings and area returns. Movement remains free during first person.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import {openGame,resolveGame} from './lib_game.mjs';
import {newRoom,room} from '../../src/game/Areas.js';
import {LevelStore} from '../../src/core/LevelStore.js';
seedRandom(4616);
const E=await engine();await E.registry.ensureAll();
const {THREE:T}=E;
const piece=(id,type,x,z,props={},scale=[1,1,1],y=0)=>({id,type,pos:[x,y,z],props,scale,yaw:0,rot:0});
const stage=(view,parts=[])=>({name:'The observatory',version:1,
 settings:{sky:'day'},ext:view?{view}:{},
 parts:[piece('start','start',0,0,{},[1,1,1],.12),piece('floor','block',0,8,{},[25,2,45],-2),
  piece('gun','gear_gallery_scope',0,0),...parts]});
const zone=(id,z,view='first',lens,priority=1,size=4,x=0)=>piece(id,'vw_view_zone',x,z,
 {name:id,view,priority,...(lens===undefined?{}:{customLens:true,fov:lens})},[.9,.75,size/8]);
const near=(a,b)=>assert(Math.abs(a-b)<.05,'got '+a+', wanted '+b);
let checks=0,fails=0;
async function test(label,fn){
 checks++;
 try{await fn();console.log('PASS',label)}
 catch(e){fails++;console.error('FAIL',label,e.stack?.slice(0,500))}
}
async function play(level,fn,cam){
 const w=cam?new E.World(structuredClone(level),{scene:new T.Scene(),camera:cam,dom:null,registry:E.registry,
  kit:E.kit,sfx:{play(){},setListener(){}},particles:{burst(){},clear(){}},hud:null,env:null,onExit(){}})
  :await makeWorld(level);
 const p=w.player,i=stubInput(),c=w.camera.camera,C=w.ctx;
 const changes=[];
 const trace=()=>{
  const rules=C.rules;if(!rules?.fire)return;
  const old=rules.fire.bind(rules);
  rules.fire=(name,data)=>{if(name==='viewChanged')changes.push(data.group);return old(name,data)};
 };
 trace();setInput(w,i);
 const tick=(n=62)=>{for(let j=0;j<n;j++){w.update(1/60);i.clearEdges()}};
 const at=(z,n)=>{p.teleport([0,.1,z]);tick(n)};
 try{
  tick();assert(p.grounded);
  await fn({w,C,c,i,p,changes,tick,at,trace});
  assert(!w._pErr&&!w.entities.some(e=>e._errd),'controller error');
  assert([...c.projectionMatrix.elements,...c.matrixWorld.elements].every(Number.isFinite));
 }finally{w.dispose()}
}
await test('editor zone fields and save/load',async()=>{
 const part=zone('Spyglass',8,'first',59);
 const def=E.registry.getDef(part.type),s=def.props;
 assert(s.view.options.includes('first')&&s.customLens.showIf(part)&&s.fov.showIf(part));
 assert(s.blend.hideIf(part)&&!s.dist.showIf(part)&&!s.direction.showIf(part));
 part.props.customLens=false;assert(!s.fov.showIf(part));
 part.props.view='top';assert(s.dist.showIf(part)&&!s.customLens.showIf(part));
 part.props.view='first';part.props.customLens=true;
 const mesh=def.buildMesh(part,E.kit,'editor');assert(mesh.getObjectByName('First-person sight'));
 const editor=new LevelStore(stage({preset:'free',fov:94},[part]));
 const saved=JSON.parse(JSON.stringify(editor.toJSON()));
 editor.load(saved);assert.deepEqual(editor.get(part.id).props,part.props);
 await play(editor.toJSON(),({C,c,at})=>{
  assert(!C.firstPerson.active);at(8);assert(C.firstPerson.active);near(c.fov,59);
  at(19);assert(!C.firstPerson.active);
 });
});
const presets=['free','top','side','first'];
for(const preset of presets)await test(preset+' through a first-person zone',()=>play(stage({preset,fov:92},
 [preset==='side'?zone('Focus',0,'first',63,1,4,12):zone('Focus',8,'first',63)]),({C,c,p,at,tick,i,changes})=>{
 const v=C.kits.view,f=C.firstPerson;
 assert.equal(f.active,preset==='first');
 if(preset==='side'){
  p.teleport([12,.1,0]);tick();
 }else at(8);
 assert(f.active&&f.gun.visible&&!p.object3D.visible&&v.kind==='free');
 near(c.fov,63);i.aim.held=true;tick();assert(f.scoped&&!f.gun.visible);near(c.fov,63*.32);
 i.aim.held=false;tick();near(c.fov,63);
 if(preset==='side'){p.teleport([24,.1,0]);tick()}else at(18);
 assert.equal(f.active,preset==='first');
 if(f.active)near(c.fov,92);else assert(!f.gun.visible&&p.object3D.visible);
 assert.deepEqual(changes,preset==='first'?[]:['first',preset]);
}));
await test('overlapping lenses, free island and rule channels',async()=>{
 const level=stage({preset:'free',fov:97},[zone('Wide',16,'first',undefined,1,14),
  zone('Telescope',14,'first',56,2,7),zone('Balcony',14,'free',undefined,3,2)]);
 level.ext.rules=['first','free'].map(view=>({id:'entered-'+view,when:{on:'viewChanged',group:view},
  then:[{do:'addVar',var:'count'+view,value:1}]}));
 await play(level,({C,c,at,changes})=>{
  at(4);near(c.fov,97);at(10);near(c.fov,56);at(14);assert(!C.firstPerson.active);
  at(18);near(c.fov,56);at(26);near(c.fov,97);at(35);
  assert.deepEqual(changes,['first','free','first','free']);
  for(const v of ['first','free'])assert.equal(C.rules.vars.get('count'+v),2);
 });
});
await test('setView alone loads the kit, level restores it, restart clears a forced scope',async()=>{
 const level=stage();
 level.ext.rules=['first','level'].map(view=>({id:'go-'+view,when:{on:'channelOn',channel:view},then:[{do:'setView',value:view}]}));
 await play(level,({w,C,c,i,tick,changes})=>{
  assert(C.kits.view&&!C.firstPerson.active);C.signals.pulse('first');tick();
  assert(C.firstPerson.active);near(c.fov,76);
  C.signals.pulse('level');tick();assert(!C.firstPerson.active);
  assert.deepEqual(changes,['first','free']);
  C.signals.pulse('first');tick();i.aim.held=true;tick();assert(C.firstPerson.scoped);
  const old=C.firstPerson;i.aim.held=false;w.restart();tick(100);
  assert(!old.active&&!old.models.size&&!C.firstPerson.active&&!C.firstPerson.scoped);
  assert(c.near>.04&&c.fov>48&&w.player.object3D.visible);
 });
});
for(const [raw,want] of [[-3,55],[721,100],['not a lens',76],['',76],['83',83]]){
 await test('level and zone lens '+JSON.stringify(raw),()=>play(stage({preset:'first',fov:raw},
  [zone('Local',10,'first',raw)]),({c,at})=>{near(c.fov,want);at(10);near(c.fov,want)}));
}
await test('shared camera across a scoped area, an area without the kit and a return',async()=>{
 const camera=new T.PerspectiveCamera(61,1.72,.105,600);
 const first=stage({preset:'first',fov:91,injury:true,recovery:4});
 let old;
 await play(first,({C,c,p,i,tick})=>{
  old=C.firstPerson;near(c.fov,91);
  i.aim.held=true;tick();assert(old.scoped);near(c.fov,91*.32);
  assert(p.hurt(1));tick(4);assert(C.game.wound>0);
 },camera);
 assert(!old.active&&!old.models.size);near(camera.fov,old.oldFov);assert.equal(camera.near,.105);
 await play(stage(),({C,c,p})=>{
  assert(!C.kits.view&&!C.firstPerson);assert(p.object3D.visible);
  assert(!C.game.wound&&!C.game.recovery);assert(c.fov>48&&c.near>.04);
 },camera);
 await play(first,({C,c,p})=>{
  assert(C.firstPerson.active&&!C.firstPerson.scoped&&!p.object3D.visible);
  near(c.fov,91);assert.equal(C.game.wound,0);
 },camera);
});
await test('hold, release, injury, respawn and restart inside a first-person level',()=>play(
 stage({preset:'first',fov:88,injury:true,tint:0,recovery:5}),({w,C,c,p,i,tick,changes})=>{
  const first=C.firstPerson;
  i.aim.held=true;tick();assert(first.scoped);
  p.hold('transfer',{hide:true});i.aim.held=false;tick();
  assert(!first.active&&!first.scoped&&!p.object3D.visible);
  p.release('transfer');tick();assert(first.active&&!p.object3D.visible);near(c.fov,88);
  assert(p.hurt(1));tick(3);assert(C.game.wound>0);
  first.yaw=1.41;first.pitch=.68;
  i.respawn.pressed=true;tick(2);
  assert(C.game.wound>0&&!p.dead&&C.game.hearts===1);
  near(first.yaw,p.spawnYaw);near(first.pitch,.03);near(c.fov,88);
  tick(73);assert(p.hurt(1));tick(3);assert(p.dead&&!C.game.wound);
  tick(130);assert(!p.dead&&first.active&&C.game.hearts===C.game.maxHearts);
  near(c.fov,88);near(first.yaw,p.spawnYaw);near(first.pitch,.03);
  assert.deepEqual(changes,[]);
  w.restart();tick();assert(!first.active&&!first.models.size&&C.firstPerson?.active);
  assert(!C.game.wound&&C.game.recovery===5);near(c.fov,88);
 }));
await test('camera-preserving and directed teleports',()=>play(stage({preset:'first'}),({w,C,p,i,tick})=>{
 const f=C.firstPerson,r=w.camera.rig;
 f.yaw=1.24;f.pitch=-.47;tick(2);
 p.teleport([2,.1,3],-.91,true);tick(2);
 near(f.yaw,1.24);near(f.pitch,-.47);near(r.inputYaw,f.yaw);
 p.teleport([-2,.1,4],.58,false);tick(2);
 near(f.yaw,.58);near(f.pitch,.03);near(r.inputYaw,f.yaw);
 i.look.dx=90;tick(1);i.look.dx=0;assert(Math.abs(f.yaw-.58)>.1);
 i.recentre={pressed:true};tick(1);near(f.yaw,p.yaw);near(f.pitch,0);
}));
for(const [health,duration] of [['game',5],['level',2],['area',5],['game',0]]){
await test('injury memory '+health+' into a '+duration+'s recovery area',async()=>{
 const game=await resolveGame('tb-school');
 const {putLevel}=await import('../../src/game/GameProject.js');
 game.id='qa-46-wounds-'+health+'-'+duration;const [a]=Object.keys(game.levels);
 game.options.memory={...game.options.memory,health};
 const level=stage({preset:'first',injury:true,recovery:5}),other=newRoom(level,'Annex');
 if(duration)room(level,other).level.ext.view={preset:'first',injury:true,recovery:duration};
 putLevel(game,a,level);
 const G=await openGame(game,{from:a,unlockAll:true,quiet:false});
 const g=()=>G.world().game;
 try{
  G.frames(90);assert(G.hero().hurt(1));G.frames(45);
  const remaining=g().wound;assert(remaining>3&&remaining<5&&g().hearts===1);
  assert(G.runner.travelTo('area:'+other));G.frames(3);
  if(health==='area'){
   assert(!g().wound&&g().hearts===g().maxHearts);
   assert(G.runner.travelTo('area:main'));G.frames(3);
  }
  if(!duration){
   assert(!g().recovery&&!g().wound&&g().hearts===1);
   G.frames(310);assert.equal(g().hearts,1);
   return;
  }
  assert.equal(g().hearts,1);near(g().wound,Math.min(remaining,duration)-3/60);
  G.frames(310);assert(!g().wound&&g().hearts===g().maxHearts);
 }finally{G.close()}
})}
await test('actual GameRunner travel to a second area and a plain level',async()=>{
 const game=await resolveGame('tb-school');
 const {putLevel}=await import('../../src/game/GameProject.js');
 game.id='qa-46-lenses';const [a,b]=Object.keys(game.levels);
 const level=stage({preset:'first',fov:91}),other=newRoom(level,'Annex');
 putLevel(game,a,level);putLevel(game,b,stage());
 const G=await openGame(game,{from:a,unlockAll:true,quiet:false});
 const ctx=()=>G.world().ctx;
 try{
  G.frames(90);const old=ctx().firstPerson;assert(old.active);near(G.world().camera.camera.fov,91);
  G.input.aim.held=true;G.frames(35);assert(old.scoped);G.input.aim.held=false;
  assert(G.runner.travelTo('area:'+other));G.frames(90);
  assert(!old.active&&!old.models.size&&!ctx().firstPerson?.active&&G.hero().object3D.visible);
  assert(G.runner.travelTo('area:main'));G.frames(90);assert(ctx().firstPerson?.active);
  near(G.world().camera.camera.fov,91);
  assert(G.travel(b));G.frames(90);assert(!ctx().firstPerson?.active&&G.hero().object3D.visible);
  assert(G.travel(a));G.frames(90);assert(ctx().firstPerson?.active&&!ctx().firstPerson.scoped);
 }finally{G.close()}
});
console.log('view changes',checks-fails,'of',checks);if(fails)process.exitCode=1;
