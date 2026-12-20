// Run from toybox. Worlds step the actual game with a stub input source.
// Browser controls and file import use the separate pets47_browser exercise.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {engine,stubInput,setInput,heavySlot} from './lib.mjs';
import {createSaveApi,readSave,saveKey} from '../../src/game/GameSave.js';
import {inherit,example} from '../../src/game/Threads.js';
import {playSettings} from '../../src/game/PlaySettings.js';
import {room,newRoom} from '../../src/game/Areas.js';
import {windward} from './fixtures/pets47/windward.mjs';
heavySlot('pets47');
await import('./pets47_engine.mjs');
const E=await engine();
await E.registry.ensureAll();
const {LevelStore}=await import('../../src/core/LevelStore.js');
const {makeGame,getLevel,importGameCode,exportGameCode,validateGame}=await import('../../src/game/GameProject.js');
const {GameRunner}=await import('../../src/game/GameRunner.js');
const {HEROES}=await import('../../src/systems/heroes.js');
const B=await import('../../src/kits/battle/engine/index.js');
const storage = new Map();
globalThis.localStorage = {getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)};
const errors = [], originalError = console.error;
console.error = (...args) => { errors.push(args.join(' ')); originalError(...args); };
const pass = name => console.log('PASS', name);
const part = (type,pos,props={},id=type,scale=[1,1,1]) => ({id,type,pos,props,scale,rot:0,yaw:0});
const slab = (ext={}, parts=[], settings={}) => ({version:1,name:'Pier',settings,ext,parts:[
  part('start',[0,.02,0]),part('block',[0,-1,0],{},'land',[25,1,25]),...parts]});
function world(level, save) {
  const w = new E.World(LevelStore.validate(structuredClone(level)).level,{
    scene:new E.THREE.Scene(),camera:new E.THREE.PerspectiveCamera(60,16/9,.1,600),
    dom:null, registry:E.registry,kit:E.kit,sfx:{play(){},setListener(){},unlock(){},setMusicStyle(){}},
    particles:{burst(){},clear(){}},hud:null,env:null,onExit(){},save
  });
  setInput(w, stubInput());
  return w;
}
const tick = (w,n=60) => { for(let i=0;i<n;i++) w.update(1/60); };
const app = { runner:null, world:null, hud:{hideWin(){}},
  travel(l) { this.world?.dispose(); this.world=world(l,this.runner.save); this.runner.attachWorld(this.world); return true; },
  showBackdrop(){this.world?.dispose();this.world=null;}
};
globalThis.window = {app,addEventListener(){},removeEventListener(){}};
const close = () => {app.runner?.dispose(); app.world?.dispose(); app.runner=app.world=null;};
function play(game, slot=0) {
  close();
  const r=app.runner=new GameRunner(app,game);
  r.start(slot);
  assert.ok(app.world,'Game entered its first level');
  tick(app.world, 25);
  return r;
}
const sampleURL = new URL('../../docs/qa/release/build47/pets/windward-club.game.toybox',import.meta.url);
if(process.argv.includes('--export')) {
  mkdirSync(new URL('.',sampleURL),{recursive:true});
  const game=makeGame(windward());
  assert.deepEqual(validateGame(game).errors,[]);
  writeFileSync(sampleURL,await exportGameCode(game));
}
const source=readFileSync(sampleURL,'utf8');
const game=await importGameCode(source);
assert.deepEqual(Object.keys(game.levels),['jetty','cape']);
assert.equal(game.options.petGrowth.trainerRate,3.5);
assert.equal(game.systems.rpg.advancement.stats.grit.cost,2);
const jetty=getLevel(game,'jetty');
const cape=getLevel(game,'cape');
assert.equal(cape.ext.battle.rules.species.deckcrab.benchRate,1);
assert.equal(cape.ext.battle.learnsets.deckcrab.at(-1).id,'undertow');
for(const l of [jetty,cape]){
  for(const p of l.parts)assert.ok(E.registry.getDef(p.type),'known placed part '+p.type);
}
pass('Windward Club imported from exported bytes · '+source.length+' characters · '+jetty.parts.length+' and '+cape.parts.length+' parts');
function scenePet(w) {
  return (w.ctx.scene||w.ctx.root).getObjectByName('battle-companion');
}
const encode=async raw=>importGameCode(await exportGameCode(makeGame(raw)));
const kits=()=>app.world.ctx.kits;
const failures=[];
async function group(name,run){
  try {await run();pass(name)}
  catch(error){failures.push(name);originalError('FAIL',name,error)}
  finally {close()}
}
await group('project preview and campaign agree on inherited rates, limits, routes, local lists and prices', async()=>{
  const preview=world(playSettings(structuredClone(cape),game,'cape',true));
  const runner=play(game);
  assert.equal(runner.isUnlocked('cape'),false);
  assert.ok(runner.travelTo('cape',{force:true}));tick(app.world);
  for(const w of [preview,app.world]){
    const {battle:b,rpg:r}=w.ctx.kits;
    assert.equal(b.training.profile('deckcrab').levelCap,7);
    assert.equal(b.training.profile('heximp').evolution,'manual');
    assert.equal(b.training.profile('cometpup').curve,.6);
    assert.equal(b.training.profile('tumblet').curve,.75);
    assert.equal(b.training.profile('tumblet').levelCap,9);
    assert.equal(b.starterMoves('deckcrab',15).at(-1),'undertow');
    assert.equal(b.starterMoves('heximp',15).at(-1),'ember_bite');
    assert.equal(r.attribute('grit').base,6);assert.equal(r.attribute('grit').cost,2);
    assert.equal(r.xpRate('rule'),.5);assert.equal(r.xpRate('quest'),1.5);
  }
  preview.dispose();close();
});
await group('real area and level travel, mixed caps, disabled local controls, saved form and PP, pinned walker on faint, heal, teleport, respawn and deposit', async()=>{
  const roomCourses=slab({battle:{rules:{training:true,recall:true,evolution:'manual'},evolutions:{tumblet:{budroll:4}}}});
  const loft=newRoom(roomCourses,'Lookout');
  const above=room(roomCourses,loft).level;
  const lesson=[{id:'sprout_jab',lv:1},{id:'burr_bounce',lv:2}];
  above.ext={...above.ext,battle:{rules:{levelCap:4,training:false,recall:false,evolution:'off'},learnsets:{tumblet:lesson}}};
  const campaign=await encode({id:'qa47-routes',start:'a',worlds:[{id:'route',chain:false,select:'order',levels:['a','b']}],levels:{a:roomCourses,b:slab()},systems:{battle:true},options:{memory:{pets:'game'},petGrowth:{training:true,recall:true,curve:.5}}});
  const runner=play(campaign);
  const b=kits().battle;
  const first=b.givePet('tumblet',10,{uid:'leaf',moves:['petal_flick','clover_luck','nectar_sip','sprout_jab']});
  const buddy=b.givePet('heximp',7,{uid:'fire'});
  assert.ok(b.chooseStyle(first,'focus'));assert.ok(!b.chooseStyle(first,'bad'));
  assert.ok(b.walkWith(buddy));tick(app.world);
  assert.equal(scenePet(app.world).userData.walkUid,'fire');
  first.moves[0].pp=0;
  assert.ok(b.recall(first,'burr_bounce',0));first.xp=15;b.save();
  assert.ok(runner.travelTo('area:'+loft));tick(app.world);
  const second=kits().battle,rec=second.store.party[0];
  assert.equal(rec.lvl,10);assert.equal(rec.xp,15);assert.equal(rec.training,'focus');
  assert.equal(second.training.profile('tumblet').levelCap,4);
  assert.deepEqual(second.starterMoves('tumblet',40),lesson.map(x=>x.id));
  assert.equal(second.training.details(rec).next,null);assert.equal(second.training.details(rec).lessons.length,0);
  assert.ok(!second.chooseStyle(rec,'sprint'));assert.ok(!second.chooseForm(rec,'budroll'));assert.ok(!second.recall(rec,'petal_flick',0));
  assert.equal(scenePet(app.world).userData.walkUid,'fire');
  second.showWalker(false);
  assert.ok(runner.travelTo('area:main'));tick(app.world);
  assert.ok(!scenePet(app.world)?.visible);
  const back=kits().battle;back.showWalker(true);
  const traveller=back.store.party[0];
  assert.ok(back.recall(traveller,'petal_flick',0));assert.equal(traveller.moves[0].pp,0);
  assert.ok(!back.chooseForm(traveller,'emberoll'));assert.ok(back.chooseForm(traveller,'budroll'));
  assert.ok(!back.chooseForm(traveller,'budroll'));assert.ok(!back.chooseForm(first,'budroll'));
  assert.equal(traveller.training,'focus');assert.equal(traveller.xp,15);
  assert.ok(runner.travelTo('b'));tick(app.world);assert.ok(runner.save.commit());
  assert.equal(runner.save.data.at?.level,'b');
  const reopened=play(campaign);assert.equal(reopened.cur.levelId,'b');
  assert.equal(kits().battle.store.party[0].species,'budroll');assert.equal(kits().battle.store.party[0].moves[0].pp,0);
  assert.equal(kits().battle.walker().uid,'fire');
  assert.equal(kits().battle.training.profile('tumblet').levelCap,50);
  const party=kits().battle.store.party;
  party[1].hp=0;tick(app.world);assert.equal(scenePet(app.world).userData.walkUid,'leaf');
  kits().battle.healParty();tick(app.world);assert.equal(scenePet(app.world).userData.walkUid,'fire');
  app.world.player.teleport([6,1,0]);tick(app.world,42);
  const walker=scenePet(app.world);assert.ok(walker.visible && walker.position.distanceTo(app.world.player.pos)<2);
  app.world.player.respawn([0,.1,0]);tick(app.world,46);assert.ok(walker.visible && walker.position.distanceTo(app.world.player.pos)<2);
  const pinned=party.splice(1,1)[0];kits().battle.store.boxes[0].push(pinned);kits().battle.save();
  assert.equal(kits().battle.store.walkUid,undefined);
  close();
});
await group('a file without kit defaults or a memory override carries a party to an empty course and keeps an unused file bare',async()=>{
  const camp=await encode({id:'qa47-travel-plain',saveSlots:2,levels:{a:slab({},[part('bt_starter',[0,0,4])]),b:slab()},
    start:'a',worlds:[{id:'route',chain:false,select:'order',levels:['a','b']}]});
  const first=play(camp);
  const starter=await kits().battle.pickStarter(['heximp'],5);
  const rec=kits().battle.givePet('deckcrab',4);
  kits().battle.walkWith(rec);
  assert.ok(first.travelTo('game:b'));tick(app.world);
  assert.ok(app.world.ctx.level.ext.battle.travellingParty);
  assert.equal(kits().battle.store.party[0].uid,starter.uid);
  assert.equal(scenePet(app.world)?.userData.walkUid,rec.uid);
  assert.ok(first.save.commit());
  assert.equal(play(camp).cur.levelId,'b');
  assert.equal(scenePet(app.world)?.userData.walkUid,rec.uid);
  const fresh=play(camp,1);
  assert.ok(fresh.travelTo('game:b'));tick(app.world);
  assert.equal(kits().battle,undefined);
  assert.equal(scenePet(app.world),undefined);
});
await group('isolated area parties survive rebuilding the game runner', async()=>{
  const local=slab();
  const loft=newRoom(local,'Roost');
  const campaign=await encode({id:'qa47-local',levels:{a:local},start:'a',systems:{battle:true,rpg:true},
    options:{memory:{pets:'area',rpg:'area'},petGrowth:{training:true}}});
  const runner=play(campaign);
  const main=kits().battle.givePet('deckcrab',7);kits().battle.chooseStyle(main,'shelter');
  assert.ok(runner.travelTo('area:'+loft));tick(app.world);assert.equal(kits().battle.store.party.length,0);
  const other=kits().battle.givePet('heximp',10);kits().battle.chooseStyle(other,'focus');
  assert.ok(runner.travelTo('area:main'));tick(app.world);assert.equal(kits().battle.store.party[0].training,'shelter');
  assert.ok(runner.save.commit());const back=play(campaign);
  assert.equal(kits().battle.store.party[0].species,'deckcrab');
  assert.ok(back.travelTo('area:'+loft));tick(app.world);assert.equal(kits().battle.store.party[0].training,'focus');
  close();
});
await group('quest and item awards, exact source multipliers, live hero swaps, HP conservation, allocation prices and refunds, travelling practice', async()=>{
  const npc=key=>part('rpg_companion_recruit',[3,0,0],{wandering:0,key,archetype:'herbalist',training:'choose',xpShare:1},key);
  const hero=HEROES.find(h=>h.id!=='pip');
  const campaign=await encode({id:'qa47-advancement',start:'port',worlds:[{id:'lessons',chain:false,levels:['port','school']}],systems:{rpg:{startPoints:9,xpRate:2,advancement:{
    companions:{mode:'drive',share:.1},stats:{might:{base:6,cost:2,limit:3},grit:{base:3}},
    rates:{defeat:0,find:.5,quest:1.25,story:1.5},heroes:{[hero.id]:{stats:{might:{base:2,cost:4},grit:{base:11}},rates:{defeat:.3}}}
  }}},levels:{port:slab({},[npc('ivy')],{heroKit:false,hero:'pip'}),
    school:slab({rpg:{advancement:{stats:{might:{cost:5,limit:1}},companions:{mode:'classic'}}}},[],{heroKit:false,hero:'pip'})},
    options:{balance:{xp:1.5,points:3,skills:0}},
    story:{quests:[{id:'race',name:'Race',autoStart:true,rewards:{xp:20},steps:[{type:'waitFor',cond:'flag',name:'ready'}]}]}});
  const runner=play(campaign), c=app.world.ctx,r=c.kits.rpg;
  assert.equal(r.heroId(),'pip');assert.equal(r.stat('might'),6);assert.equal(r.stat('grit'),3);
  assert.equal(r.giveXp(4,'defeat'),0);assert.equal(r.giveXp(4,'loot'),6);assert.equal(r.giveXp(2,'item'),3);
  assert.equal(r.giveXp(2,'talk'),9);assert.equal(r.giveXp(2,'rule'),9);
  assert.equal(r.giveXp(Infinity),0);assert.equal(r.questXp(20),75);
  r.addItem('pal_treat',2);assert.ok(r.useItem('pal_treat'));assert.equal(r.count('pal_treat'),2);
  assert.equal(r.recruit(c.entities.find(e=>e.part?.id==='ivy')),'');
  const pal=r.companions[0],untuned=r.compDamage(pal);
  assert.equal(r.practice(pal).select,true);assert.equal(r.practice(pal).share,1);
  assert.ok(r.choosePractice(pal,'drive'));assert.ok(r.compDamage(pal)>untuned);assert.ok(r.practice(pal).wait>1);
  assert.ok(r.choosePractice(pal,'tempo'));assert.ok(r.compDamage(pal)<untuned);assert.ok(r.practice(pal).wait<1);
  assert.ok(!r.choosePractice(pal,'gone'));assert.ok(r.choosePractice(pal,'craft'));
  assert.equal(r.practice(pal).skill,1.25);
  const earned=r.xp;assert.equal(r.useItem('pal_treat'),'');assert.equal(r.xp,earned);
  assert.equal(pal.rec.xp,20);assert.equal(pal.xp,20);assert.equal(r.count('pal_treat'),1);
  r.addItem('growth_gummy',1);assert.equal(r.useItem('growth_gummy'),'');
  assert.equal(pal.rec.xp,140);assert.equal(r.practice(pal).rank,2);
  for (const n of [-1,0,1.5,NaN,Infinity,4,1000])assert.equal(r.allocate('might',n),false);
  assert.equal(r.state.pts,9);assert.ok(r.allocate('might',2));assert.equal(r.state.pts,5);
  assert.equal(r.stat('might'),8);assert.equal(r.attribute('might').spent,4);
  r.R.hp=17;
  const health=r.hp/r.maxHp;
  for(let i=0;i<3;i++){
    c.heroes.set(hero.id,{swap:true,quiet:true});assert.equal(r.attribute('might').cost,4);
    assert.equal(r.stat('might'),4);assert.equal(r.stat('grit'),11);assert.ok(Math.abs(r.hp/r.maxHp-health)<1e-9);
    assert.ok(Math.abs(r.xpRate('defeat')-.9)<1e-9);
    c.heroes.set('pip',{swap:true,quiet:true});assert.ok(Math.abs(r.hp-17)<1e-9);
  }
  assert.ok(r.allocate('might',1));assert.ok(!r.allocate('might'));assert.equal(r.state.pts,3);
  c.rules.flags.set('ready',true);tick(app.world,90);
  assert.equal(r.questState('race'),'done');assert.equal(r.state.quests.race.paidXp,75);
  assert.equal(r.level,2);assert.equal(r.xp,37);assert.equal(r.state.pts,6);assert.equal(r.state.skillPts,0);
  assert.equal(pal.rec.xp,215);
  assert.ok(runner.travelTo('school'));tick(app.world);
  const s=kits().rpg, returned=s.companions[0];
  assert.equal(s.attribute('might').cost,5);assert.equal(s.attribute('might').bought,3);
  assert.equal(returned.rec.practice,'craft');assert.equal(s.practice(returned).share,1);
  assert.ok(!s.allocate('might'));assert.equal(s.resetStats(),6);assert.equal(s.state.pts,12);
  assert.ok(!s.allocate('might',2));assert.ok(s.allocate('might'));assert.equal(s.state.pts,7);
  assert.ok(runner.travelTo('port'));tick(app.world);
  assert.equal(kits().rpg.resetStats(),5);assert.equal(kits().rpg.state.pts,12);
  assert.equal(kits().rpg.state.quests.race.paidXp,75);
  assert.ok(runner.save.commit());play(campaign);
  assert.equal(kits().rpg.companions[0].rec.practice,'craft');
  close();
});
await group('original Build 39 writer, hero and stored party, old remaining PP, mixed-price refund, four hero and pet carry combinations', async()=>{
  const sprout={id:'sprout_jab',lv:1};
  const data=JSON.parse(readFileSync(new URL('./fixtures/pets47/team39.json',import.meta.url),'utf8'));
  storage.set(saveKey(data.id,0),JSON.stringify(data.data));
  const legacy=await encode({id:data.id,start:'jetty',levels:{jetty:slab(),plain:slab()},systems:{battle:true,rpg:{advancement:{stats:{might:{cost:3}}}}},
    options:{learnsets:{tumblet:[sprout,{id:'tendril_lash',lv:15}]},petGrowth:{training:true,recall:true,evolution:'manual',levelCap:8}}});
  const runner=play(legacy), {battle:b,rpg:r}=kits();
  const [leaf,kite]=b.store.party;
  assert.deepEqual(leaf,data.data.party[0]);assert.deepEqual(kite,data.data.party[1]);
  assert.equal(b.store.boxes[2][0].uid,'old-mask');assert.equal(b.store.badges[0],'jetty');
  assert.equal(leaf.item,'training_weights');assert.equal(b.training.details(leaf).next,null);
  assert.equal(r.level,4);assert.equal(r.xp,31);assert.equal(r.companions[0].xp,82.6);
  assert.equal(r.practice(r.companions[0]).active,false);assert.equal(r.attribute('might').spent,5);
  assert.ok(r.allocate('might'));assert.equal(r.attribute('might').spent,8);assert.equal(r.state.pts,0);
  assert.ok(b.chooseStyle(leaf,'power'));assert.ok(b.walkWith(kite));assert.ok(runner.save.commit());
  const reloaded=play(legacy), source=reloaded.save;
  assert.equal(kits().battle.store.party[0].training,'power');assert.equal(kits().battle.walker().uid,'old-kite');
  assert.equal(kits().battle.store.party[0].moves[0].pp,1);
  assert.equal(kits().rpg.attribute('might').spent,8);
  source.setFlag('read.light',true);source.data.finished=true;
  for(const hero of [false,true])for(const pets of [false,true]){
    const book={plus:true,scenes:example(),keepHero:hero,keepPets:pets};
    const next=createSaveApi();assert.ok(inherit(book,source,next));
    assert.equal(!!next.data.rpg?.allocPaid,hero);
    if(hero)assert.equal(next.data.rpg.allocPaid.might,8);
    assert.equal(!!next.data.party?.length,pets);
    if(pets){assert.equal(next.data.battle.walkUid,'old-kite');next.data.party[0].hp=0;assert.ok(source.data.party[0].hp>0)}
  }
  assert.equal(kits().rpg.resetStats(),9);assert.equal(kits().rpg.state.pts,9);close();
});
await group('live befriend to storage, frozen battle controls, legacy bench switch and no spending on a full collection', async()=>{
  const campaign=await encode({id:'qa47-wild',start:'a',levels:{a:slab({battle:{tools:{golden:3},rules:{training:true,recall:true,benchXp:false}}})},systems:{battle:true}});
  play(campaign);
  const b=kits().battle;
  const lead=b.givePet('deckcrab',16), reserve=b.givePet('heximp',9);
  for(let i=0;i<4;i++)b.givePet('tumblet',6);
  let changedInBattle;
  b.autoPick=(s,legal)=>{
    changedInBattle=b.chooseStyle(lead,'power');
    return legal.find(a=>a.type==='befriend' && a.tool==='golden');
  };
  const first=await b.start({wild:{species:'cometpup',level:2}});
  assert.equal(first.outcome,'befriend');assert.equal(changedInBattle,false);
  assert.equal(reserve.xp,0);assert.equal(b.store.tools.golden,2);
  assert.equal(b.store.boxes[0][0].species,'cometpup');
  for(const box of b.store.boxes)while(box.length<24)box.push(B.makePet({species:'tumblet',level:1}));
  const choices=[];
  b.autoPick=(s,legal)=>{
    choices.push(s.rules.storageFull&&!legal.some(a=>a.type==='befriend'));
    return legal.find(a=>a.type==='flee');
  };
  const after=await b.start({wild:{species:'cometpup',level:2}});
  assert.ok(choices.length && choices.every(Boolean));assert.equal(after.outcome,'flee');assert.equal(b.store.tools.golden,2);
  assert.equal(b.store.befriended,1);assert.ok(!b.active);
  close();
});
await group('Windward Club coin trail crosses both plank bridges with a visible walker',async()=>{
  const runner=play({...game,id:game.id+'-bridge'});
  const b=kits().battle;
  b.givePet('deckcrab',4,{nickname:'Port'});
  b.store.starter=true;b.save();
  const cross=(x)=>{
    const w=app.world,p=w.player;
    p.teleport([x,1.05,5.7],Math.PI);w.camera.snapBehind?.();tick(w,35);
    let frames=0,walking=0,onBridge=false;
    w.input.move.z=1;
    for(let i=0;i<220 && p.pos.z>-9.7;i++){
      tick(w,1);
      if(p.pos.z< -2.1 && p.pos.z> -7.9){
        onBridge=onBridge||p.grounded;
        if(scenePet(w)?.visible)walking++;
        frames++;
      }
    }
    w.input.move.z=0;tick(w,20);
    console.log('Coin trail',x,p.pos.toArray(),w.game.coins,frames,walking);
    assert.ok(p.pos.z<-9 && !p.dead && onBridge && frames>12 && walking>frames*.8);
    assert.ok(w.game.coins>=3 && scenePet(w)?.visible);
  };
  cross(3);
  runner.save.clear('jetty');assert.ok(runner.travelTo('game:cape'));tick(app.world);
  cross(-3);
  close();
});
await group('Legend Ring carries rare colours into battle, into the saved party and stays cleared after reload',async()=>{
  const fixture={...game,id:game.id+'-legend',start:'cape',unlocks:[],
    worlds:[{id:'islands',select:'order',chain:false,levels:['cape','jetty']}]};
  const find=()=>app.world.ctx.entities.find(e=>e.part?.type==='bt_static');
  const runner=play(fixture);
  const ring=find(), b=kits().battle;
  assert.ok(ring.pet.m.userData.pet.shimmer);assert.equal(ring.pid,'static:windward-crab');
  b.givePet('tumblet',5);b.store.tools.golden=1;
  let shimmer;
  b.autoPick=(state,legal)=>{
    shimmer=B.activePet(state,1).shimmer&&b.stage.pets[1]?.m?.userData.pet.shimmer;
    return legal.find(a=>a.type==='befriend'&&a.tool==='golden');
  };
  const result=await ring.use();
  assert.equal(result.outcome,'befriend');assert.ok(shimmer);assert.ok(b.store.party[1].shimmer);
  assert.equal(b.store.party[1].species,'deckcrab');assert.equal(b.store.tools.golden,0);
  assert.ok(b.store.defeated[ring.pid]);assert.equal(ring.pet,null);
  assert.ok(runner.save.commit());play(fixture);
  assert.equal(find().pet,null);assert.ok(kits().battle.store.party[1].shimmer);
  assert.equal(kits().battle.store.tools.golden,0);
});
await group('Cape detour, local Deckcrab lessons and badge replay from saved party',async()=>{
  const fixture={...game,id:game.id+'-detour',start:'cape',unlocks:[],
    worlds:[{id:'islands',select:'order',chain:false,levels:['cape','jetty']}]};
  const file=play(fixture), b=kits().battle;
  b.givePet('budroll',6,{moves:['petal_flick','tendril_lash','clover_luck','nectar_sip'],training:'power'});
  const ring=app.world.ctx.entities.find(e=>e.part?.type==='bt_static');
  const supply=b.store.tools.feast;
  let gain;
  b.autoPick=(state,legal)=>{
    gain=B.befriendPreview(state,0,'feast').hearts;
    return legal.find(a=>a.type==='befriend'&&a.tool==='feast');
  };
  const result=await ring.use();tick(app.world);
  assert.equal(result.outcome,'befriend');assert.equal(gain,3);assert.equal(b.store.tools.feast,supply-1);
  const crab=b.store.party[1];
  assert.ok(crab.shimmer);assert.equal(crab.species,'deckcrab');
  assert.ok(crab.moves.some(m=>m.id==='drench'));
  const rue=b.trainerByName('Captain Rue');
  delete b.autoPick;
  const race=await b.start({trainer:rue});tick(app.world,15);
  assert.equal(race.outcome,'win');assert.equal(file.save.getFlag('club_badge'),true);
  assert.deepEqual(b.store.badges,['badge:windward_badge']);
  assert.ok(crab.lvl>=6 && crab.lvl<=7,'bench share reaches level six');
  assert.ok(b.training.details(crab).lessons.some(m=>m.id==='undertow')||crab.moves.some(m=>m.id==='undertow'));
  assert.ok(file.save.commit());play(fixture);
  const again=kits().battle;
  assert.equal(again.store.party[1].lvl,crab.lvl);assert.ok(again.store.party[1].shimmer);
  assert.deepEqual(again.store.badges,['badge:windward_badge']);
  assert.deepEqual(again.trainerByName('Captain Rue').buildParty().map(r=>r.species),['flitwing','pearlcrab']);
  console.log('Cape detour', {turns:race.turns,crab:crab.lvl,supply});
});
await group('all three Windward starters through real trainer actions, form selection, rematch data and a second level', async()=>{
  const results=[];
  for(const [slot,id] of ['tumblet','heximp','deckcrab'].entries()){
    const runner=play(game,slot);
    const {battle:b,rpg:r}=kits();
    assert.equal(b.store.party.length,0);
    const offers=b.starterMoves(id,5);
    const starter=await b.pickStarter([id],5);
    assert.equal(starter.species,id);assert.equal(starter.lvl,5);assert.equal(starter.moves.length,4);
    assert.deepEqual(starter.moves.map(x=>x.id),offers);
    const ivy=app.world.ctx.entities.find(e=>e.part?.type==='rpg_companion_recruit');
    if(id==='tumblet')assert.deepEqual(starter.call,[0,4,7,12]);
    const w=app.world;
    w.player.teleport([-4,1.05,13.5],Math.PI);tick(w,28);
    const hub=w.ctx._npcHub;
    assert.equal(hub.near?.rpgKey,'ivy');
    ivy.interact();
    for(let i=0;i<6 && hub.dlg;i++){
      tick(w,120);
      if(hub.dlg)hub.dlg.click=0;
      tick(w,3);
    }
    assert.equal(r.companions[0]?.rec.key,'ivy');
    assert.ok(r.choosePractice(r.companions[0],'tempo'));
    assert.ok(b.chooseStyle(starter,id==='heximp'?'focus':'power'));
    const nix=b.trainerByName('Nix');assert.ok(nix);
    const battle=await b.start({trainer:nix});tick(app.world,15);
    assert.equal(battle.outcome,'win',id);assert.equal(starter.lvl,6);
    assert.ok(b.isDefeated(nix.pid));
    assert.equal(nix.battleField()?.sky,'downpour');
    assert.deepEqual(nix.buildParty().map(p=>p.species),['deckcrab','cometpup']);
    const details=b.training.details(starter);
    assert.equal(details.paths.filter(p=>p.ready).length,2);
    assert.ok(b.recall(starter,game.options.learnsets[id].at(-1).id,1));
    const form=details.paths[slot%2].to;
    assert.ok(b.chooseForm(starter,form));assert.equal(starter.species,form);
    assert.equal(starter.lvl,6);assert.equal(starter.uid,b.store.party[0].uid);
    assert.ok(runner.save.getFlag('club_trial'));assert.equal(runner.phase,'clear');
    // The browser checks the clear card. In Node persist the same level
    // completion directly so there is no timer or overlay in the shim.
    runner.save.clear('jetty');runner.phase='play';
    assert.ok(runner.isUnlocked('cape'));assert.ok(runner.travelTo('game:cape'));tick(app.world);
    const next=kits().battle;
    assert.equal(next.store.party[0].species,form);
    assert.equal(kits().rpg.companions[0].rec.practice,'tempo');
    assert.equal(next.training.profile('deckcrab').levelCap,7);
    next.healParty();
    const rue=next.trainerByName('Captain Rue');assert.ok(rue);
    const second=await next.start({trainer:rue});tick(app.world,15);
    results.push({id,form,first:battle.turns,second:second.outcome,secondTurns:second.turns});
    if(second.outcome==='win'){
      assert.deepEqual(next.store.badges,['badge:windward_badge']);
      assert.equal(runner.save.getFlag('club_badge'),true);assert.equal(runner.phase,'clear');
    }
    close();
  }
  console.log('Windward Club AI trials',JSON.stringify(results));
  assert.ok(results.some(r=>r.second==='win'),'a trained starter can win the second trial alone');
});
await group('all twelve companion archetypes use their real skill, including craft and tempo, against a live foe',async()=>{
  const {ARCHETYPES,ROLES}=await import('../../src/kits/rpg/data/companions.js');
  const seen=new Set();let count=0;
  for(const arch of ARCHETYPES){
    const campaign=await encode({id:'qa47-pals-'+arch.id,start:'a',systems:{rpg:true},levels:{
      a:slab({},[part('rpg_companion_recruit',[3,.05,0],{key:arch.id,archetype:arch.id,training:'choose',wander:0},'recruit'),
        part('enemy_walker',[5,.05,0],{$lvl:50,$rank:'elite'},'foe')])}});
    play(campaign);
    const r=kits().rpg,ctx=app.world.ctx;
    const ally=ctx.entities.find(e=>e.part?.id==='recruit');
    const foe=ctx.entities.find(e=>e.part?.id==='foe');
    assert.equal(r.recruit(ally),'');
    const c=r.companions[0];assert.equal(c.role,arch.role);
    assert.ok(r.enemies.has(foe));
    c.cd=0;c.atk=10;c.healT=10;c.rally=0;r.R.hp=5;
    ally.pos.set(3,.05,0);foe.pos.set(4,.05,0);
    const mark={opened:false,pinned:false};r.registerChest(mark);
    let impact=0;
    const before=foe.hp,hit=foe.onHit.bind(foe);
    foe.onHit=(h,...rest)=>{if(h?.rpgComp)impact+=h.damage;return hit(h,...rest)};
    assert.ok(r.choosePractice(c,'craft'));
    r.companionThink(ally,1/60);
    const wait=ROLES[c.role].skill.cd*r.derived().cooldown;
    assert.ok(Math.abs(c.cd-wait)<1e-6,arch.id+' cooldown '+c.cd+' expected '+wait);
    switch(c.role){
      case 'mender':
        assert.ok(r.hp>=5+.49*r.maxHp && r.hp<=r.maxHp);
        r.heal(r.maxHp);c.cd=0;r.companionThink(ally,1/60);
        assert.ok(c.cd<=0,'A healthy hero does not waste the mender special');break;
      case 'bard':assert.equal(c.rally,15);break;
      case 'scout':assert.equal(mark.pinned,true);break;
      default:{
        const mult={bruiser:2.2,tinker:3.5,ranger:1.4}[c.role];
        assert.ok(Math.abs(impact-r.compDamage(c,true)*mult)<1e-6,arch.id+' special power '+impact);
        assert.ok(foe.hp<before || foe.dead || foe.dying,arch.id+' real hit');
      }
    }
    c.cd=10;assert.ok(r.choosePractice(c,'tempo'));assert.equal(c.cd,10);
    r.addItem('pal_treat');assert.equal(r.useItem('pal_treat'),'');assert.equal(c.cd,7);
    const bond=c.bond;
    r.addItem('treat_basket');assert.equal(r.useItem('treat_basket'),'');assert.equal(c.cd,3.5);assert.equal(c.bond,bond+1);
    r.addItem('bond_biscuit');assert.equal(r.useItem('bond_biscuit'),'');assert.equal(c.bond,bond+4);
    r.addItem('cosy_blanket');r.R.hp=5;assert.equal(r.useItem('cosy_blanket'),'');assert.equal(r.hp,Math.min(45,r.maxHp));
    assert.ok(Math.abs(c.cd-2.1)<1e-6);
    r.addItem('pep_whistle',2);assert.equal(r.useItem('pep_whistle'),'');assert.equal(c.cd,0);
    assert.ok(r.useItem('pep_whistle'));assert.equal(r.count('pep_whistle'),1);
    r.R.hp=5;r.companionThink(ally,1/60);assert.ok(Math.abs(c.cd-wait*.8)<1e-6);
    seen.add(c.role);count++;
  }
  assert.equal(count,12);assert.equal(seen.size,6);
});
await group('twenty live model swaps, a moving platform, real mount and dismount, death, respawn and travel without a pedestal',async()=>{
  const level=slab({},[part('moving_platform',[0,1,0],{offset:[0,3,0],speed:1,pause:.5,easing:'linear'},'lift',[2,1,2]),
    part('kart',[6,.05,0],{},'ride')]);
  level.parts[0].pos=[0,1.55,0];
  const campaign=await encode({id:'qa47-walker',start:'lift',worlds:[{id:'ride',chain:false,levels:['lift','plain']}],levels:{lift:level,plain:slab()},systems:{battle:true}});
  const runner=play(campaign),w=app.world,p=w.player,b=kits().battle;
  const lead=b.givePet('heximp',5,{nickname:'Teak',shimmer:true}), reserve=b.givePet('flitwing',6);
  tick(w,12);const at=p.pos.y;
  for(let i=0;i<20;i++){
    const rec=i%2?lead:reserve;
    const last=scenePet(w);assert.ok(b.walkWith(rec));tick(w,5);
    const m=scenePet(w);assert.ok(m?.visible,'visible swap '+i);
    assert.ok(!last.parent,'previous model detached');
    assert.equal(m.userData.walkUid,rec.uid);
    const scene=w.ctx.scene||w.ctx.root;
    let live=0;scene.traverse(o=>{if(o.name==='battle-companion')live++});
    assert.equal(live,1);
  }
  const walker=scenePet(w);
  assert.equal(walker.userData.walkName,'Teak');
  assert.ok(p.pos.y>at+1,'lift moved upwards '+p.pos.y+' from '+at);
  assert.ok(Math.abs(p.pos.y-walker.position.y)<.08,'pet matched the lift height');
  p.teleport([6,1,0]);tick(w,30);
  assert.ok(p.mount(w.ctx.entities.find(e=>e.part?.id==='ride')));tick(w,5);
  assert.equal(scenePet(w)?.visible,false);
  p.dismount(true);p.teleport([9,.1,0]);tick(w,60);assert.ok(scenePet(w)?.visible);
  p.kill();tick(w,4);assert.ok(p.dead);assert.equal(scenePet(w)?.visible,false);
  p.respawn([8,.1,0]);tick(w,60);assert.equal(scenePet(w)?.userData.walkUid,lead.uid);assert.ok(scenePet(w).visible);
  assert.ok(runner.travelTo('plain'));tick(app.world);
  assert.equal(scenePet(app.world)?.userData.walkUid,lead.uid);
  assert.ok(!walker.parent);
});
async function spinUntil(ready,label){
  for(let i=0;i<300;i++){
    if(ready())return;
    await Promise.resolve();
  }
  throw Error('No '+label);
}
await group('walking, feeding, whole battles, switching species and reloads carry earned upbringing without free treats or warp distance',async()=>{
  const blueprint={id:'qa47-raising',start:'a',saveSlots:3,levels:{a:slab({},[],{seed:'coastal'})},
    systems:{battle:true},options:{petGrowth:{raising:true,evolution:'manual',species:{heximp:{raising:false}}}}};
  const campaign=await encode(blueprint);
  const totals=[];
  for(const hidden of [false,true]){
    const file=play(campaign,hidden?1:0),w=app.world,b=kits().battle;
    const a=b.givePet('deckcrab',11,{uid:'a',moves:['splash_shot','shell_up','jet_dart']});
    const y=b.givePet('heximp',5,{uid:'b'});b.showWalker(!hidden);
    tick(w,20);w.input.move.z=1;tick(w,36);w.input.move.z=0;tick(w,2);
    const distance=a.upbringing.roam;assert.ok(distance>=2 && distance<=9,'walked '+distance);
    w.player.teleport([11,.2,11]);tick(w,25);assert.equal(a.upbringing.roam,distance);
    assert.equal(y.upbringing.roam,0);
    b.store.tools.sweet_treat=1;
    assert.equal(b.snackPreview(a,'sweet_treat').upbringing.sweet,1);
    assert.equal(a.upbringing.sweet,0);assert.equal(b.store.tools.sweet_treat,1);
    assert.equal(b.shareTreat(y,'sweet_treat'),false);assert.equal(b.shareTreat(a,'net'),false);
    assert.equal(b.shareTreat(a,'sweet_treat'),true);
    assert.equal(b.shareTreat(a,'sweet_treat'),false);assert.equal(a.upbringing.treats,1);
    assert.equal(b.store.tools.sweet_treat,0);assert.equal(B.leaning(a),'gentle');
    const task=b.start({name:'Nix',party:[{species:'heximp',level:9},{species:'cometpup',level:4}],ai:2});
    assert.ok(!b.shareTreat(a,'treat'));
    const duel=b.current,result=await task;
    const hits=duel.events.filter(e=>e.t==='damage'&&e.src==='move'&&e.side===0&&e.uid===a.uid&&e.amount>0&&e.hp>0).length;
    assert.equal(result.outcome,'win');assert.equal(a.upbringing.fight,1);
    assert.equal(a.upbringing.guard,hits);assert.ok(hits>0);
    assert.equal(y.upbringing.guard,0);assert.equal(y.upbringing.fight,0);
    const snapshot=structuredClone(a.upbringing);
    totals.push(snapshot);assert.ok(file.save.commit());play(campaign,hidden?1:0);
    const fresh=kits().battle;assert.deepEqual(fresh.store.party[0].upbringing,snapshot);
    assert.equal(fresh.store.tools.sweet_treat,0);
  }
  assert.deepEqual(totals[0],totals[1]);console.log('Walking practice',totals[0]);
});
await group('sweet and spicy treats used in the wild steer the new pet even when a different tool finishes the encounter',async()=>{
  for(const [slot,flavour] of ['sweet','spicy'].entries()){
    const campaign=await encode({id:'qa47-flavour',saveSlots:2,start:'a',levels:{a:slab()},systems:{battle:true}});
    play(campaign,slot);const b=kits().battle;
    const lead=b.givePet('deckcrab',40);
    const tool=flavour+'_treat';
    b.store.tools.golden=6;b.store.tools[tool]=6;
    b.autoPick=(s,legal)=>legal.find(a=>a.type==='befriend' && a.tool===(s.wild.hearts?'golden':tool));
    for(let i=0;i<6 && b.store.party.length===1;i++)await b.start({wild:{species:'tumblet',level:1}});
    const friend=b.store.party[1];assert.ok(friend);assert.equal(friend.upbringing[flavour],1);
    assert.equal(friend.upbringing.treats,0);assert.equal(B.leaning(friend),slot?'fiery':'gentle');
    assert.equal(lead.upbringing.fight,0);assert.equal(lead.upbringing.guard,0);
  }
});
await group('identical AI turns, damage and rewards at normal, fast and skip speed with walker visible, hidden or pinned',async()=>{
  const campaign=await encode({id:'qa47-speed',start:'a',levels:{a:slab({},[],{seed:'coastal'})},systems:{battle:true},saveSlots:3,
    options:{petGrowth:{training:true,raising:true,trainerRate:1.7,levelCap:15,evolution:'manual'}}});
  const results=[];
  for(const [slot,speed] of [1,2,8].entries()){
    play(campaign,slot);
    const b=kits().battle,w=app.world;
    const a=b.givePet('deckcrab',11,{uid:'x',moves:['splash_shot','shell_up','jet_dart']});
    const r=b.givePet('tumblet',6,{uid:'y',moves:['petal_flick','clover_luck']});
    b.chooseStyle(a,'focus');if(speed===2)b.showWalker(false);if(speed===8)b.walkWith(r);
    tick(w,30);b.speed=speed;
    const done=b.start({name:'Nix',party:[{species:'heximp',level:9},{species:'cometpup',level:4}],ai:2});
    const duel=b.current;
    let frames=0;
    while(b.active&&frames++<10800){w.update(1/60);await Promise.resolve()}
    assert.ok(!b.active,'completed at speed '+speed);
    const result=await done;
    const events=duel.events.filter(e=>['damage','move','miss','faint','heal'].includes(e.t)).map(e=>[e.t,e.side,e.move,e.hp,e.amount]);
    assert.ok(events.some(e=>e[0]==='damage'));
    assert.equal(result.outcome,'win');
    console.log('Pace',speed,'frames',frames,'turns',result.turns,'HP',a.hp,'XP',a.xp,r.xp);
    results.push(structuredClone({result,events,party:b.store.party,bag:b.store.bag,tools:b.store.tools,wins:b.store.wins}));
  }
  assert.deepEqual(results[0],results[1]);assert.deepEqual(results[0],results[2]);
});
await group('safe battle cancellation during arena waits, command menus and an evolution confirmation',async()=>{
  const campaign=await encode({id:'qa47-cancel',start:'a',levels:{a:slab()},
    systems:{battle:true},options:{petGrowth:{noItems:true,inverse:true,evolution:'ask',trainerRate:10},
      learnsets:{tumblet:[{id:'petal_flick',lv:1}]},evolutions:{tumblet:{budroll:2}}}});
  for(const target of ['arena','main','confirm']){
    const runner=play(campaign);
    const w=app.world,b=kits().battle;
    if(!b.store.party.length)b.givePet('tumblet',8);
    const before=structuredClone(runner.save.data.party);
    b.speed=target==='arena'?1:8;b.auto=false;
    let callbacks=0;
    const done=b.start({party:[{species:'cometpup',level:1}],onEnd:()=>callbacks++});
    assert.ok(b.active);
    assert.equal(b.current.state.rules.noItems,true);assert.equal(b.current.state.rules.inverse,true);
    if(target!=='arena'){
      await spinUntil(()=>b.hud.pending?.spec.kind==='main','first command');
      assert.equal(b.hud.pending.spec.bag.length,0);
      assert.equal(await b.openStorage(),null);assert.equal(await b.pickStarter(['heximp']),null);
      if(target==='confirm'){
        for(let n=0;n<12 && b.hud.pending?.spec.kind==='main';n++){
          b.hud.answer({type:'move',index:0});
          await spinUntil(()=>b.hud.pending || !b.active,'next choice');
        }
        assert.equal(b.hud.pending?.spec.kind,'pick');
        b.hud.answer('budroll');
        await spinUntil(()=>b.hud.pending?.spec.kind==='confirm','evolution details');
        assert.match(b.hud.pending.spec.text,/Permanent/);
        b.hud.answer(false);
        await spinUntil(()=>b.hud.pending?.spec.kind==='pick','back to branches');
        b.hud.answer('budroll');
        await spinUntil(()=>b.hud.pending?.spec.kind==='confirm','second comparison');
      }
    }
    b.dispose();
    assert.equal(await done,null);assert.equal(callbacks,0);
    assert.equal(b.active,false);assert.equal(b.stage.open,false);assert.equal(!!w.ctx.paused,false);
    assert.deepEqual(runner.save.data.party,before);
    assert.equal(b.givePet('deckcrab'),null);assert.equal(b.walkWith(b.store.party[0]),false);
    assert.equal(await b.start({wild:{species:'deckcrab'}}),null);
  }
});
await group('a remote arena pauses physics, moving supports, health recovery and clocks on both step modes; commands and camera still work',async()=>{
  const level=slab({},[part('moving_platform',[0,1,0],{offset:[0,3,0],speed:1,pause:.5,easing:'linear'},'lift',[2,1,2]),
    part('bt_arena',[0,1,-18],{},'remote')]);
  level.parts[0].pos=[0,1.55,0];
  const campaign=await encode({id:'qa47-remote',start:'a',levels:{a:level},systems:{battle:true}});
  for(const fixed of [false,true]){
    play(campaign);
    const w=app.world,b=kits().battle,p=w.player,ctx=w.ctx;
    if(!b.store.party.length)b.givePet('heximp',25);
    w.fixedStep=fixed;
    const cam=w.camera.camera;
    if(fixed)cam.setViewOffset(1280,720,640,0,640,720);
    const originalView=cam.view?{...cam.view}:null;
    b.hud.panelFraction=.44;
    const lift=ctx.entities.find(e=>e.part?.id==='lift');
    tick(w,25);
    assert.ok(p.grounded && p.pos.y>1);
    let task, updates=0;
    b.auto=false;b.speed=1;
    ctx.registerSystem({name:'trigger47',update(){
      updates++;
      if(!task)task=b.start({wild:{species:'tumblet',level:1}});
    }},{phase:'post',name:'trigger47'});
    const atStart=ctx.tick;
    w.update(.05);
    assert.equal(updates,1);assert.equal(ctx.tick,atStart+1);assert.ok(ctx.paused);
    const before={time:ctx.time,tick:ctx.tick,elapsed:w.game.time,life:w.game.hearts,
      support:lift.pos.clone(),pos:p.pos.clone(),v:p.vel.clone(),on:p.body.groundCollider};
    assert.ok(b.stage.center.distanceTo(p.pos)>12,'remote arena used');
    const view=cam.position.clone();
    assert.ok(cam.view?.enabled);
    if(fixed){assert.equal(cam.view.offsetX,640);assert.ok(Math.abs(cam.view.offsetY-158.4)<1e-7)}
    else cam.aspect=4/3;
    b.hud.panelFraction=.36;
    for(let n=0;n<360 && !b.hud.pending;n++){w.update(1/60);await Promise.resolve()}
    assert.equal(b.hud.pending?.spec?.kind,'main');assert.ok(b.stage.time>1);
    assert.ok(cam.position.distanceTo(view)>.1);
    assert.ok(Math.abs(cam.view.offsetY/(fixed?720:1)-.18)<1e-7);
    if(!fixed)assert.ok(Math.abs(cam.aspect-4/3)<1e-7);
    tick(w,240);
    assert.equal(ctx.tick,before.tick);assert.equal(ctx.time,before.time);assert.equal(w.game.time,before.elapsed);
    assert.equal(w.game.hearts,before.life);assert.equal(p.dead,false);
    assert.ok(p.pos.equals(before.pos));assert.ok(p.vel.equals(before.v));assert.ok(lift.pos.equals(before.support));
    assert.equal(p.body.groundCollider,before.on);
    assert.ok(p.model.root.position.distanceTo(p.pos)>6,'stage moved the drawing only');
    b.hud.answer({type:'flee'});
    for(let n=0;n<420 && b.active;n++){w.update(1/60);await Promise.resolve()}
    assert.ok(!b.active);assert.equal((await task).outcome,'flee');
    assert.ok(!ctx.paused);assert.ok(!ctx.cutscene);assert.deepEqual(cam.view,originalView);
    if(!fixed)assert.ok(Math.abs(cam.aspect-4/3)<1e-7);
    assert.ok(p.pos.distanceTo(before.pos)<.001 && p.grounded && p.body.groundCollider===before.on);
    assert.ok(p.model.root.position.distanceTo(p.pos)<.1);
    tick(w,10);assert.ok(ctx.time>before.time);assert.ok(lift.pos.y>before.support.y);
    // Neither an external pause nor the end of a dialogue is overwritten
    // by an asynchronous battle close.
    ctx.paused=true;b.auto=true;b.speed=8;
    b.autoPick=(s,legal)=>legal.find(a=>a.type==='flee');
    await b.start({wild:{species:'tumblet',level:1}});assert.ok(ctx.paused);
    ctx.paused=false;ctx.events.emit('dialogue',{open:true});
    const pending=b.start({wild:{species:'tumblet',level:1}});
    ctx.events.emit('dialogue',{open:false});assert.ok(ctx.paused);
    await pending;assert.equal(ctx.paused,false);
  }
});
await group('battle camera hands a scripted shot the original framing and drops the offset when interrupted by a restart',async()=>{
  const campaign=await encode({id:'qa47-director',start:'a',levels:{a:slab()},systems:{battle:true}});
  play(campaign);
  const w=app.world,b=kits().battle,d=w.ctx.director,cam=w.camera.camera;
  b.givePet('heximp',20);
  b.hud.panelFraction=.42;b.auto=false;b.speed=8;
  cam.fov=66;cam.updateProjectionMatrix();
  const start=cam.position.clone();
  const startFight=async()=>{
    const result=b.start({wild:{species:'tumblet',level:1}});
    for(let i=0;i<100 && !b.hud.pending;i++){w.update(1/60);await Promise.resolve()}
    tick(w,45);
    assert.ok(cam.view?.enabled);
    assert.equal(b.hud.pending?.spec.kind,'main');
    return {result};
  };
  let {result}=await startFight();
  const at=cam.position.clone();
  assert.ok(d.play([{pos:[-4,7,8],look:[0,1,0],dur:0,hold:2,trans:'cut',fov:38}],{letterbox:false}));
  assert.ok(cam.position.equals(at));
  assert.equal(d._fov0,66);assert.ok(d._start.pos.equals(start));
  tick(w,20);
  assert.equal(d.t,0);
  b.hud.answer({type:'flee'});await result;
  assert.ok(d.active && w.ctx.cutscene);
  assert.equal(cam.view,null);assert.equal(cam.fov,66);
  tick(w,12);assert.ok(d.t>0);assert.ok(cam.position.distanceTo(start)>1);
  d.stop();tick(w,30);
  const again=await startFight();
  w.restart();assert.equal(await again.result,null);
  assert.ok(!b.active && !b.alive && !b.stage.open && !w.ctx.paused);
  assert.equal(cam.view,null);tick(w,15);assert.ok(!w.ctx.cutscene);
});
await group('a configured threshold at the starting cap still permits evolution after a zero-XP win',async()=>{
  const campaign=await encode({id:'qa47-cap',start:'a',levels:{a:slab()},systems:{battle:true},
    options:{petGrowth:{levelCap:10,trainerRate:0},evolutions:{tumblet:{budroll:10,emberoll:false}}}});
  play(campaign);const b=kits().battle;
  const rec=b.givePet('tumblet',10);
  const result=await b.start({party:[{species:'cometpup',level:1}]});
  assert.equal(result.outcome,'win');assert.equal(rec.species,'budroll');
  assert.equal(rec.lvl,10);assert.equal(rec.xp,0);
});
await group('a visible walker points to a real star crack; only digging grants the item and emits one find',async()=>{
  const level=slab({},[part('home_dig_field',[0,.01,0],{w:3,d:3,cracks:1,pool:'find_cracked_crown'})]);
  const campaign=await encode({id:'qa47-dig',start:'a',levels:{a:level},systems:{battle:true,home:true}});
  play(campaign);
  const w=app.world,{battle:b,home:h}=kits(),field=[...h.things.dig][0];
  const crack=field.cracks[0],id=crack.find,n=h.bag.count(id);
  const found=[];w.ctx.events.on('petFoundItem',e=>found.push(e));
  const rec=b.givePet('deckcrab',7);tick(w,60);
  assert.equal(scenePet(w).userData.sniffing,true);
  assert.equal(found.length,0);assert.equal(h.bag.count(id),n);
  w.ctx.events.emit('homeCatch',{kind:'find',id});assert.equal(found.length,0);
  b.showWalker(false);tick(w,10);assert.ok(!scenePet(w));
  b.showWalker(true);tick(w,60);assert.equal(scenePet(w).userData.sniffing,true);
  assert.ok(field.dig(crack.x,crack.z));assert.equal(h.bag.count(id),n+1);
  assert.equal(found.length,1);assert.equal(found[0].rec,rec);assert.equal(found[0].item,id);
  tick(w,60);assert.ok(!scenePet(w).userData.sniffing);
  w.ctx.events.emit('homeCatch',{kind:'find',id});assert.equal(found.length,1);
});
await group('Racing Kart, Drift Karts and classic kart carry a pinned passenger without steering or progression side effects',async()=>{
  const style=[
    ['kart',{}],['kart_racer',{body:'windup',wheels:'monsters'}],['vh_sprocket',{}],
    ['vh_box_kart',{}],['vh_bmx',{}]
  ];
  const level=slab({battle:{rules:{species:{deckcrab:{kartRide:false}}}}},style.map(([type,props],i)=>
    part(type,[-8+i*4,.08,3],props)));
  level.parts[1].scale=[90,1,90];
  const campaign=await encode({id:'qa47-kart',start:'a',levels:{a:level},systems:{battle:true},
    options:{petGrowth:{kartRide:true,raising:true}}});
  play(campaign);
  const w=app.world,b=kits().battle,p=w.player,scene=w.ctx.scene||w.ctx.root;
  const lead=b.givePet('deckcrab',6),pet=b.givePet('heximp',7,{nickname:'Scout'});
  tick(w,10);
  const tray=()=>scene.getObjectByName('battle-pet-carrier');
  const state=structuredClone(pet);
  for(const [type] of style){
    const kart=w.entities.find(e=>e.part?.type===type);
    assert.ok(kart,'mounted fixture '+type);
    b.walkWith(lead);
    assert.ok(p.mount(kart));tick(w,4);
    assert.ok(!tray() && !scenePet(w)?.visible);
    b.walkWith(pet);tick(w,8);
    if(type==='vh_bmx'){
      assert.ok(!tray() && !scenePet(w)?.visible);
    } else {
      const body=scenePet(w),holder=tray();
      assert.ok(holder && holder.parent===kart.vis && body.parent===holder && body.visible,type);
      assert.equal(body.userData.walkUid,pet.uid);assert.equal(body.userData.walkName,'Scout');
      assert.ok(body.userData.passenger);assert.ok(body.scale.x<1);
      const before=kart.pos.clone();
      w.input.move.z=1;tick(w,25);w.input.move.z=0;
      assert.ok(kart.pos.distanceTo(before)>.1,'moved '+type);
      assert.ok(p.mounted===kart && tray()===holder && scenePet(w)===body);
      b.showWalker(false);tick(w,2);assert.ok(!tray() && !scenePet(w));
      b.showWalker(true);tick(w,2);assert.equal(scenePet(w).userData.walkUid,pet.uid);
    }
    p.dismount(true);p.teleport([0,.05,-3]);tick(w,40);
    assert.ok(!tray() && !kart.vis?.getObjectByName('battle-pet-carrier'));
    assert.ok(scenePet(w)?.visible && !scenePet(w).userData.passenger);
    assert.equal(scenePet(w).scale.x,1);assert.deepEqual(pet,state);
  }
});
await group('matching 150-frame steering, position and speed traces with a rear passenger switched off and on',async()=>{
  const trace=async kartRide=>{
    const level=slab({},[part('kart_racer',[0,.04,0],{body:'dune',wheels:'slicks'})],{seed:'jetty'});
    level.parts[1].scale=[140,1,140];level.parts[0].pos=[0,.03,3];
    const campaign=await encode({id:'qa47-trace-'+kartRide,start:'a',levels:{a:level},systems:{battle:true},
      options:{petGrowth:{kartRide}}});
    play(campaign);
    const w=app.world,b=kits().battle,kart=w.entities.find(e=>e.part?.type==='kart_racer');
    b.givePet('heximp',6);tick(w,20);
    assert.ok(w.player.mount(kart));tick(w,5);
    const samples=[];
    for(let i=0;i<150;i++){
      w.input.move.x=i<30?0:i<75?.56:i<132?-.62:0;
      w.input.move.z=i<132?1:0;tick(w,1);
      assert.equal(w.player.mounted===kart,true);assert.equal(!!scenePet(w)?.visible,kartRide);
      samples.push([...kart.pos.toArray(),kart.yaw,kart.speed]);
    }
    assert.ok(samples.at(-1).some((n,i)=>i<3&&Math.abs(n)>3));
    assert.ok(samples.some(row=>Math.abs(row[3])>.1),'steered');
    return samples;
  };
  assert.deepEqual(await trace(true),await trace(false));
});
await group('Cat Nest pose follows the pinned walker, respects visibility, returns on wake and cancels at respawn',async()=>{
  const bed=part('home_f_everyday_cat_pet',[1.7,.01,0]);bed.yaw=43;
  const campaign=await encode({id:'qa47-nap',start:'a',levels:{a:slab({},[bed])},systems:{battle:true,home:true}});
  play(campaign);
  const w=app.world,{battle:b}=kits();
  const ent=w.entities.find(e=>e.part.type===bed.type);
  assert.ok(ent?.object3D);
  const lead=b.givePet('heximp',6),friend=b.givePet('deckcrab',5);
  b.walkWith(friend);tick(w,24);
  const anchor={x:0,y:.347,z:0};
  const body=scenePet(w),before=structuredClone(friend);
  assert.ok(!b.restAtBed(lead,ent,anchor));
  assert.ok(b.restAtBed(friend,ent,anchor));tick(w,50);
  assert.equal(body.userData.resting,friend.uid);assert.ok(body.userData.pet.rig.lids.visible&&!body.userData.pet.rig.eyes.visible);
  tick(w,330);assert.equal(body.userData.resting,undefined);
  assert.equal(body.scale.x,1);assert.equal(body.userData.walkUid,friend.uid);assert.deepEqual(friend,before);
  b.showWalker(false);tick(w,3);
  assert.equal(b.walker(),null);assert.equal(b.walker(true),friend);
  assert.ok(!b.restAtBed(friend,ent,anchor));assert.ok(!scenePet(w));
  b.showWalker(true);tick(w,10);assert.ok(b.restAtBed(friend,ent,anchor));tick(w,45);
  w.player.respawn([0,.02,1]);tick(w,54);assert.equal(scenePet(w).userData.resting,undefined);
  assert.equal(scenePet(w).userData.walkUid,friend.uid);
});
await group('live Hatchery Pal, one visible body per identity, local species caps, atomic party transfer, save and Den return',async()=>{
  const field=part('home_dig_field',[0,.01,0],{w:3,d:3,cracks:1,pool:'find_cracked_crown'});
  const level=slab({battle:{rules:{levelCap:2,species:{tumblet:{levelCap:5},heximp:{levelCap:1}}}}},[field]);
  const campaign=await encode({id:'qa47-tamed',start:'a',saveSlots:2,levels:{a:level},systems:{battle:true,home:true}});
  const runner=play(campaign),w=app.world,{battle:b,home:h}=kits();
  const pals=w.ctx.pals,transfers=[],finds=[];
  w.ctx.events.on('petBefriended',({rec,how})=>transfers.push({
    rec:structuredClone(rec),saved:structuredClone(runner.save.data.party.find(p=>p.uid===rec.uid)),how
  }));
  w.ctx.events.on('petFoundItem',e=>finds.push(e));
  const pal=pals.hatchPal('enemy_walker',[1,.05,1]);
  assert.ok(pal?.rec?.uid);tick(w);
  const pet=b.walker();
  assert.ok(pet.palUid && pet.palUid===pal.rec.uid);
  assert.equal(pet.species,'tumblet');assert.equal(pet.lvl,3);
  assert.equal(pet.nickname,pal.rec.name);
  assert.equal(transfers.length,1);assert.equal(transfers[0].how,'egg');
  assert.deepEqual(transfers[0].rec,pet);assert.deepEqual(transfers[0].saved,pet);
  assert.equal(b.activePalFor(pet),pal);assert.ok(pal.object3D.visible && !scenePet(w)?.visible);
  assert.ok(pal.object3D.userData.sniffing);
  const dig=[...h.things.dig][0],mark=dig.cracks[0];
  assert.ok(dig.dig(mark.x,mark.z));assert.equal(finds.length,1);assert.equal(finds[0].rec,pet);
  b.showWalker(false);tick(w,5);
  assert.ok(pal.object3D.visible && !scenePet(w)?.visible && !pal.object3D.userData.sniffing);
  b.showWalker(true);
  w.ctx.events.emit('palTamed',{pal,rec:pal.rec,how:'hatch'});
  assert.equal(b.store.party.length,1);assert.equal(transfers.length,1);
  const other=b.givePet('tumblet',10);
  assert.equal(other.lvl,5);b.walkWith(other);tick(w,40);
  assert.ok(pal.object3D.visible && scenePet(w)?.visible);assert.equal(scenePet(w).userData.walkUid,other.uid);
  b.walkWith(pet);tick(w,12);
  assert.ok(pal.object3D.visible && !scenePet(w)?.visible);
  pals.release(pal,false,true);tick(w,60);
  assert.ok(!b.activePalFor(pet) && scenePet(w)?.visible);
  assert.equal(scenePet(w).userData.walkUid,pet.uid);
  w.ctx.events.emit('palTamed',{rec:{uid:'guest-1',name:'Tide',src:'realm_hex_imp',lvl:15},how:'treat'});
  const guest=b.store.party.at(-1);
  assert.equal(guest.species,'heximp');assert.equal(guest.lvl,1);assert.equal(guest.nickname,'Tide');
  assert.equal(transfers.at(-1).how,'tamed');assert.deepEqual(transfers.at(-1).saved,guest);
  assert.ok(runner.save.commit());play(campaign);
  const again=kits().battle.walker();
  assert.equal(again.uid,pet.uid);assert.equal(again.palUid,pal.rec.uid);assert.equal(again.nickname,pet.nickname);
  assert.equal(scenePet(app.world)?.userData.walkUid,pet.uid);
});
assert.deepEqual(failures,[]);
assert.deepEqual(errors,[]);
console.error=originalError;
console.log('PASS Build 47 pets, companions and RPG rules');
