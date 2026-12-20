// Run from toybox. All saves are in an isolated Map. The GameRunner shim
// validates levels exactly as App.travel does. Browser input has its own test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {engine, stubInput, setInput, heavySlot} from './lib.mjs';
import {createSaveApi, createNewFile, canCreateFile, readSave, saveKey} from '../../src/game/GameSave.js';
import {threads, inherit, example} from '../../src/game/Threads.js';
import {playSettings} from '../../src/game/PlaySettings.js';
import {newRoom, room} from '../../src/game/Areas.js';
heavySlot('story43');
const E = await engine();
await E.registry.ensureAll();
const {LevelStore} = await import('../../src/core/LevelStore.js');
const {makeGame, getLevel, exportGameCode, importGameCode, setProjectKit} = await import('../../src/game/GameProject.js');
const {GameRunner} = await import('../../src/game/GameRunner.js');
const {storyFor} = await import('../../src/ui/StoryBook.js');
const {storyAudit, storyCatalog, storyDraft, traceStory} = await import('../../src/editor/game/StoryAudit.js');
const {kitsFor} = await import('../../src/kits/load.js');
const {QUEST_TEMPLATES, normalizeQuest, anchorQuest, lintQuest} = await import('../../src/kits/rpg/data/quests.js');
const {npcHub} = await import('../../src/systems/npc.js');
const {dialogueQuests} = await import('../../src/editor/game/DialogueEditor.js');
const B = await import('../../src/kits/battle/engine/index.js');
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
const choose = (story, id, n=0) => {
  const s=story.available().find(x=>x.id===id);
  assert.ok(s,'Scene is available · '+id);
  assert.ok(story.choose(s,story.choices(s)[n]),'Reply accepted · '+id);
};
function selectDialogue(w, index) {
  const h = w.ctx._npcHub, d = h.dlg;
  assert.ok(d?.line?.choices?.[index], 'Reply available · ' + index);
  if (d.typing) h.panel.step(0, {adv:true, digit:-1});
  if (h.dlg === d) h.panel.step(0, {digit:index});
}
function finishTalk(w) {
  const hub = w.ctx._npcHub;
  for (let i=0;hub?.dlg && i<12;i++) hub.panel.step(0,{adv:true,digit:-1});
  assert.ok(!hub?.dlg);
}
const encode = async g => await importGameCode(await exportGameCode(g));
const quest = (id, steps, extras={}) => ({id,name:id,steps,...extras});
const wait = (id, flag) => ({id,type:'waitFor',cond:'flag',name:flag});
const levels = {port:slab(),end:slab()};
const rule = (id, on, group, action, props={}) => ({id,once:false,when:{on,group,...props},then:[action]});
const hit = name => ({do:'addVar',var:name,value:1});

// Explicit kit switches are local to the level/project. A project preserves its
// disabled settings across export. Preview and play must apply the same overrides.
for (const kits of [['rpg','battle','quest'],{rpg:true,battle:true,quest:true,mode:false}]) {
  const l=slab({},[],{kits}), g=await encode(makeGame({levels:{p:l}}));
  assert.deepEqual(kitsFor(getLevel(g,'p'),true),['battle','rpg','quest']);
  const w=world(l);
  assert.deepEqual(Object.keys(w.ctx.kits),['battle','rpg','quest']);
  w.dispose();
  assert.deepEqual(kitsFor(slab(),true),[]);
}
{
  const level=slab({balance:{run:1,price:0},rpg:{lootRate:0,spread:0},battle:{learnsets:{tumblet:[{id:'sprout_jab',lv:1}]}}});
  const game=makeGame({id:'qa43-settings',levels:{port:level,end:slab()},start:'port',
    systems:{rpg:{startLevel:8,xpRate:4},battle:true},story:{quests:[quest('ticket',[wait('pier','arrive')])]},
    options:{obstruction:'opaque',balance:{run:1.5,jump:1.2},learnsets:{tumblet:[{id:'petal_flick',lv:1}]},evolutions:{tumblet:{next:false}}}});
  setProjectKit(game,'rpg',false);
  assert.ok(!game.systems.rpg);
  const imported=await encode(game);
  setProjectKit(imported,'rpg',true);
  assert.equal(imported.systems.rpg.startLevel,8);
  const editor=getLevel(imported,'port'), before=structuredClone(editor);
  const preview=world(playSettings({...editor},imported,'port',true));
  const runner=play(imported);
  for(const w of [preview,app.world]) {
    const r=w.ctx.kits.rpg,b=w.ctx.kits.battle;
    assert.equal(r.level,8);assert.equal(r.cfg.xpRate,4);
    assert.equal(r.cfg.spread,0);assert.equal(r.cfg.lootRate,0);
    assert.equal(r.questState('ticket'),'none');
    assert.equal(w.level.ext.gameObstruction,'opaque');
    assert.deepEqual(w.level.ext.balance,{jump:1.2,price:0});
    assert.equal(w.level.ext.battle.evolutions.tumblet.next,false);
    for(const lv of [1,5,50]) {
      const expected=b.starterMoves('tumblet',lv);
      assert.deepEqual(expected,['sprout_jab']);
      assert.deepEqual((await b.pickStarter(['tumblet'],lv)).moves.map(m=>m.id),expected);
    }
    const normal=B.SPECIES_LIST.find(sp=>sp.id!=='tumblet'&&B.learnset(sp.id).length>4);
    const expected=b.starterMoves(normal.id,50);
    assert.deepEqual((await b.pickStarter([normal.id],50)).moves.map(m=>m.id),expected);
  }
  assert.deepEqual(editor,before);
  const one=app.world.ctx.kits.rpg;
  assert.equal(one.levelKey,'port');
  one.useShrine('stone');
  assert.ok(runner.travelTo('end',{force:true}));tick(app.world);
  const r=app.world.ctx.kits.rpg;
  assert.equal(r.levelKey,'end');assert.equal(r.shrineUsed('stone'),false);
  assert.deepEqual(app.world.ctx.kits.battle.starterMoves('tumblet',5),['petal_flick']);
  app.world.restart();runner.attachWorld(app.world);tick(app.world);
  assert.equal(app.world.ctx.kits.rpg.level,8);
  preview.dispose();close();
}
pass('standalone array and map switches, initial project install, preview isolation, starter moves, zero settings, identical level names, restart and game code');
{
  const {xpToNext}=await import('../../src/kits/rpg/data/stats.js');
  const g=makeGame({id:'qa43-local-defaults',start:'port',
    levels:{port:slab({rpg:{cap:6}}),outside:slab(),return:slab({rpg:{cap:5,startPoints:0}})},
    systems:{rpg:{startLevel:8,startPoints:7,startSkillPoints:4,beams:false}},options:{balance:{curve:1.5}}});
  setProjectKit(g,'rpg',false);
  const game=await encode(g);
  const v=world(playSettings(getLevel(game,'port'),game,'port',true));
  const runner=play(game);
  for(const w of [v,app.world]){
    const r=w.ctx.kits.rpg;
    assert.equal(r.level,6);
    assert.equal(r.state.pts,7);assert.equal(r.state.skillPts,4);
    assert.equal(r.cfg.beams,false);
    const drop=w.ctx.spawn('rpg_drop',{pos:[6,1,5],props:{drop:{kind:'gear',gear:{rarity:'rare'}}}});
    assert.equal(drop.beam.visible,false);
    assert.equal(r.xpNext,Math.round(xpToNext(6)*1.5));
  }
  v.dispose();
  assert.ok(runner.travelTo('outside',{force:true}));tick(app.world);
  assert.ok(!app.world.ctx.kits.rpg);
  assert.ok(runner.travelTo('return',{force:true}));tick(app.world);
  const r=app.world.ctx.kits.rpg;
  assert.equal(r.cfg.startPoints,0);assert.equal(r.state.pts,7);
  assert.equal(r.cfg.cap,5);assert.equal(r.level,6);
  close();
}
pass('dormant campaign defaults, local RPG, empty room, start cap and skills, inherited curve, existing heroes retain earned stats');
{
  const course=slab({},[part('kart_gp_gate',[6,1,7])]);
  const arena={...slab({balance:{jump:1.2}}),name:'Harbor battle'};
  const game=makeGame({id:'qa43-arena',start:'pier',levels:{pier:course},saveSlots:2,options:{balance:{run:1.5}},
    systems:{rpg:{startLevel:7},kart:{selectRace:true,arenas:[arena]}}});
  const save=createSaveApi({gameId:game.id,slot:0});
  save.data.raceOptions={mode:'battle',arena:0};save.data.at={level:'pier'};save.commit();
  play(game);
  assert.equal(app.world.level.name,'Harbor battle');
  assert.equal(app.world.ctx.kits.rpg.level,7);
  assert.equal(app.world.ctx.kits.rpg.levelKey,'pier');
  assert.deepEqual(app.world.level.ext.balance,{run:1.5,jump:1.2});
  close();
}
pass('a race replacement room receives the project defaults and keeps its own balance');
{
  const {groups}=await import('../../src/game/Balance.js');
  const {resolveStock}=await import('../../src/systems/shop.js');
  const {enemyHealthScale,enemyDamageScale}=await import('../../src/kits/rpg/data/stats.js');
  const settings={run:1.5,jump:1.2,xp:2,curve:2,points:0,skills:3,loot:0,health:2,boss:.5,damage:1.5,
    reserve:1.5,rate:2,mag:.5,time:.5,spread:0,shot:2,price:0,stock:2,sparks:0,window:0,mana:1.5,cool:2};
  assert.deepEqual(groups.flatMap(([,fields])=>fields.map(x=>x[0])).sort(),Object.keys(settings).sort());
  const measure=async (custom,index)=>{
    const data=await encode(makeGame({id:'qa43-settings-'+index,start:'pier',levels:{pier:slab()},systems:{rpg:true},
      options:{balance:custom?settings:{}}}));
    play(data);
    const w=app.world,c=w.ctx,p=w.player,r=c.kits.rpg,eq=c.equipment;
    const drop=c.spawn('rpg_drop',{pos:[6,1,5],props:{drop:{kind:'gear',gear:{rarity:'rare'}}}});
    assert.equal(drop.beam.visible,true);
    const t=p._computeTuning();
    const result={run:t.runSpeed,jump:t.jumpVel};
    const [offer]=resolveStock(c,'heart:8x3');result.price=offer.price;result.qty=offer.qty;
    const before=w.game.sparks;w.game.addCoins(2);result.sparks=w.game.sparks-before;
    assert.equal(r.cfg.lootRate,custom?0:1);
    const tune=custom?settings:{};
    for(const rank of ['normal','elite','boss']){
      const foe={isEnemy:true,isBoss:true,hp:100,maxHp:100,pos:p.pos.clone(),part:{props:{$lvl:4,$rank:rank}}};
      assert.deepEqual(r.enemyLevel(foe),{rank,lvl:4});
      assert.equal(foe.hp,Math.round(100*enemyHealthScale(4,rank,tune)));
      assert.equal(foe.maxHp,foe.hp);
      result[rank]=foe.hp;
      r.enemies.delete(foe);
    }
    result.hit=r.incoming(10,4);result.damageScale=enemyDamageScale(4,tune);
    eq.give('gallery_carbine');tick(w,5);
    const rec=eq.activeRec;
    assert.equal(rec.id,'gallery_carbine');
    Object.assign(result,{ammo:rec.ammo,clip:rec.clip,spread:rec.spread,rate:rec.fireRate,reload:rec.reload});
    const fire=c.combat.fire;
    c.combat.fire=function(id,shot){result.shot=shot.damageMul;return fire.call(this,id,shot)};
    const input=stubInput();setInput(w,input);input.attack.pressed=input.attack.released=true;
    tick(w,1);c.combat.fire=fire;
    assert.equal(eq.clip(rec.id),rec.clip-1);
    const spells=c.spells;
    spells.reset();spells.add('ice_bolt');spells.add('gust');
    result.pairs=0;c.events.on('spellPair',()=>result.pairs++);
    const mana=spells.mana;assert.ok(spells.cast(0));
    result.mana=mana-spells.mana;result.cool=spells.deck[0].cd;
    assert.ok(spells.cast(1));
    result.xpNext=r.xpNext;result.earned=r.giveXp(65);
    assert.equal(r.level,2);
    result.points=r.state.pts;result.skills=r.state.skillPts;
    close();
    return result;
  };
  const base=await measure(false,0),boost=await measure(true,1);
  assert.deepEqual(await measure(false,2),base,'Other projects retain defaults');
  const near=(a,b,key)=>assert.ok(Math.abs(a-b)<1e-7,key+' actual '+a+' expected '+b);
  for(const key of ['run','jump','rate','shot','cool'])near(boost[key],base[key]*settings[key],key);
  near(boost.reload,base.reload*.5,'reload');near(boost.damageScale,base.damageScale*1.5,'damage');
  assert.ok(boost.hit>base.hit);assert.ok(boost.normal>base.normal&&boost.elite>base.elite&&boost.boss<base.boss);
  assert.equal(boost.ammo,Math.round(base.ammo*1.5));assert.equal(boost.clip,Math.round(base.clip*.5));assert.equal(boost.spread,0);
  assert.equal(boost.price,0);assert.equal(boost.qty,base.qty*2);assert.equal(boost.sparks,0);
  assert.equal(boost.mana,Math.round(base.mana*1.5));
  assert.equal(base.pairs,1);assert.equal(boost.pairs,0);
  assert.equal(boost.xpNext,base.xpNext*2);assert.equal(boost.earned,base.earned*2);
  assert.equal(boost.points,0);assert.equal(boost.skills,3);
}
pass('all 22 game balance fields across three real worlds, enemy scaling, carbine shot and clip, spell pairing, wallet, shop and RPG progression');

// A pending question should never be answered silently, including a vendor-free
// world. Esc can defer it until the journal asks to resume it.
const fork=quest('ferry',[
  {type:'choice',id:'ask',prompt:'Which boat?',options:[
    {label:'Send the medicine',goto:'clinic',set:[{flag:'medicine'}]},
    {label:'Let Bram sail',goto:'jetty',set:[{flag:'medicine',on:false},{flag:'bram_home'}]}]},
  {...wait('clinic','keeper'),goto:'$end'}, wait('jetty','sail')
],{autoStart:true,rewards:{sparks:7,flag:'ticket',channel:'pass'}});
for (const stall of [false,true]) for(const pick of [0,1]) {
  const ext={rpg:{quests:[fork]},rules:[
    rule('first','questStep','ferry',hit('steps')),rule('last','questDone','ferry',hit('done'))]};
  const l=slab(ext,stall?[part('vendor_stall',[3,0,0])]:[]);
  const save=createSaveApi();
  let w=world(l,save);tick(w);
  const r=w.ctx.kits.rpg;
  assert.equal(w.ctx._npcHub?.dlg?.text,'Which boat?');
  assert.equal(r.curStep('ferry').id,'ask');
  assert.equal(r.choose('ferry',20),false);
  assert.equal(w.ctx.rules.vars.get('steps'),1);
  w.ctx._npcHub.panel.step(0,{close:true,digit:-1});
  tick(w,120);assert.equal(w.ctx._npcHub.dlg,null);
  assert.ok(r.resumeChoice('ferry'));tick(w);
  assert.equal(w.ctx._npcHub.dlg?.text,'Which boat?');
  w.restart();tick(w);
  assert.equal(w.ctx._npcHub.dlg?.text,'Which boat?');
  const replay=createSaveApi({data:structuredClone(save.data)});w.dispose();
  w=world(l,replay);tick(w);
  assert.equal(w.ctx._npcHub.dlg?.text,'Which boat?');
  w.ctx.rules.flags.set('medicine',true);
  selectDialogue(w,pick);
  const again=w.ctx.kits.rpg, target=pick?'jetty':'clinic';
  assert.equal(again.curStep('ferry').id,target);
  assert.equal(replay.getFlag('medicine'),!pick);
  assert.equal(replay.getFlag('bram_home'),!!pick);
  assert.equal(again.state.quests.ferry.answers.ask,fork.steps[0].options[pick].label);
  w.ctx.rules.flags.set(pick?'keeper':'sail');tick(w);assert.equal(again.questState('ferry'),'active');
  const before=w.game.sparks;
  w.ctx.rules.flags.set(pick?'sail':'keeper');tick(w);
  assert.equal(again.questState('ferry'),'done');
  assert.deepEqual(again.state.quests.ferry.completed,['ask',target]);
  assert.equal(w.ctx.rules.vars.get('steps'),2);assert.equal(w.ctx.rules.vars.get('done'),1);
  assert.equal(again.advance('ferry'),false);assert.equal(again.startQuest('ferry'),false);
  assert.equal(w.game.sparks,before+7);assert.equal(w.ctx.signals.get('pass'),true);
  w.dispose();
}
pass('both quest branches with and without a vendor, defer, resume, restart, rehydrate, branch histories, rule events and single rewards');

// A tiny maker example exercises the real NPC and win event. Two talks to one
// person never substitute for the second talk. A side quest never blocks it.
for (const order of [['east','west'],['west','east']]) {
  const tags=['east','west'];
  const visitors=tags.map((tag,n)=>part('npc_meadow_baker',[n?1:-1,0,1],{tag,lines:'Welcome.',wander:0},tag));
  const goals=tags.map(tag=>({type:'talk',tag,group:'Pier rounds'}));
  const w=world(slab({},visitors,{objectives:[...goals,{type:'photo',optional:'yes'}],objectiveMode:'all'}));
  const c=w.ctx,o=c.objectives;
  let wins=0;
  c.events.on('win',()=>{wins++});
  const talk=tag=>{
    const npc=c.entities.find(e=>e.part.id===tag);
    assert.ok(npc?.interact);
    npc.interact();finishTalk(w);tick(w,8);
  };
  tick(w);
  assert.equal(c.kits.rpg,undefined);
  assert.equal(o.questState('Pier rounds'),'active');
  talk(order[0]);talk(order[0]);tick(w,65);
  assert.equal(o.allDone,false);assert.equal(wins,0);
  talk(order[1]);
  assert.equal(o.questState('Pier rounds'),'done');
  assert.equal(o.allDone,true);assert.equal(o.done(2),false);
  tick(w,75);assert.equal(wins,1);
  w.dispose();
}
pass('two town conversations in both orders, repeat and optional photograph, level auto-win with no RPG');

// Identical quest names remain separately addressable in dialogue.
{
  const l=slab({rpg:{quests:[quest('pair',[wait('question','ferry')])]}},[],{
    objectives:[{type:'flag',tag:'a',group:'pair',activate:'story'}]});
  const w=world(l),c=w.ctx,o=c.objectives,r=c.kits.rpg,h=npcHub(c);
  const open=(actions,choices)=>h.openTree(null,{nodes:[{id:'hi',say:'Welcome.',do:actions,choices}]});
  const game=makeGame({levels:{p:l},story:{quests:[quest('game',[wait('condition','a')])]},options:{threads:{scenes:example()}}});
  const ed={store:{getLevel:()=>l,getExt:()=>l.ext}};
  window.__tbGameBoard={editingLevel:()=>true,currentGame:()=>game};
  assert.deepEqual(dialogueQuests(ed).map(q=>[q.scope,q.id]),[['level','pair'],['rpg','game'],['rpg','pair']]);
  const {storyRuleTargets,flagNames}=await import('../../src/editor/panels/rulesPanel.js');
  const {knownFlags}=await import('../../src/editor/game/UnlockRules.js');
  game.story.quests[0].rewards={flag:'welcome'};
  for(const flags of [flagNames({store:ed.store,rules:[]}),knownFlags(game)]){
    assert.ok(flags.includes('welcome')&&flags.includes('keeper_saved')&&flags.includes('beacon_lit'));
  }
  const {brokenRefs}=await import('../../src/editor/rulesView.js');
  assert.deepEqual(storyRuleTargets(ed,'quest').map(q=>q.v),['game','pair']);
  assert.deepEqual(storyRuleTargets(ed,'reply','The last ferry').map(a=>a.v),['Send the medicine','Let Bram sail']);
  assert.deepEqual(storyRuleTargets(ed,'ending').map(q=>q.v),['light','mist']);
  assert.equal(brokenRefs(rule('t','storyReply','bell',hit('X')),[],E.registry).length,0);
  assert.equal(brokenRefs(rule('t','questDone','game',hit('X')),[],E.registry).length,0);
  assert.equal(brokenRefs(rule('t','talkedTo','missing',hit('X')),[],E.registry).length,1);
  delete window.__tbGameBoard;
  const choices=['level','rpg'].map(questScope=>({label:questScope,if:{quest:'pair',questScope,state:'active'}}));
  for(const questScope of ['level','rpg'])choices.push({label:'Missing',if:{quest:'missing',questScope,state:'none'}});
  open([{do:'quest',questScope:'level',value:'pair'}],choices);
  assert.deepEqual(h.dlg.line.choices.map(a=>a.label),['level']);
  selectDialogue(w,0);
  assert.equal(o.questState('pair'),'active');assert.equal(r.questState('pair'),'none');
  open([{do:'quest',value:'pair'}],choices);
  assert.deepEqual(h.dlg.line.choices.map(a=>a.label),['level','rpg']);
  selectDialogue(w,1);
  assert.equal(r.questState('pair'),'active');
  w.dispose();
}
pass('typed Level goals and RPG dialogue targets, legacy lookup, scene/reply and RPG rule selectors');

// An active NPC takes priority over an unsolicited RPG question.
{
  const w=world(slab({rpg:{quests:[fork]}})),c=w.ctx,h=npcHub(c);
  h.openTree(null,{nodes:[{id:'hello',say:'You can finish this sentence.'}]});
  tick(w);
  assert.equal(h.dlg.text,'You can finish this sentence.');
  finishTalk(w);tick(w);
  assert.equal(h.dlg.text,'Which boat?');
  w.dispose();
}
pass('quest waits behind an unrelated conversation');


// Named story flags obey the rule API and clear immediately. An Ability Gate
// intentionally latches for the attempt. Only Stays open persists the latch.
{
  const game=makeGame({id:'qa43-flags',start:'p',systems:{rpg:true,quest:true},
    levels:{p:slab({vars:{Mercy:{value:0,saved:true}},rules:[
      rule('score','varChanged',undefined,hit('scoreChanges'),{var:'Mercy'}),
      rule('flag','gameFlag',undefined,hit('openings'),{flag:'open_gate'}),
      rule('answer','storyReply','Quay',hit('accepted'),{branch:'Lower the flag'}),
      rule('miss','storyReply','quay',hit('missed'),{branch:'Raise it'}),
      rule('end','storyEnding','dawn',hit('ends'))]},
      [part('mv_gate',[4,0,3],{need:'flag:open_gate',remember:true},'stay'),
       part('mv_gate',[-4,0,3],{need:'flag:open_gate',remember:false},'retry')])},
    story:{quests:[quest('cross',[wait('arrive','arrived')])]},options:{threads:{scenes:[
      {id:'quay',title:'Quay',start:true,repeat:true,answers:[{label:'Lower the flag',flag:'open_gate',clear:true,join:'cross',pulse:'torch',signal:'toggle',change:'Mercy',delta:7,next:'dawn'}]},
      {id:'dawn',ending:true,answers:[{label:'Remember'}]}
    ]}}});
  const r=play(game),w=app.world,c=w.ctx,t=storyFor(app).t,gate=id=>w.ctx.entities.find(e=>e.part?.id===id);
  assert.equal(c.rules.flags.get('open_gate'),false);
  c.rules.flags.set('open_gate',true);tick(w);
  assert.equal(c.rules.vars.get('openings'),1);assert.ok(gate('stay').isOpen&&gate('retry').isOpen);
  choose(t,'quay');tick(w);
  assert.equal(c.rules.flags.get('open_gate'),false);assert.equal(r.save.getFlag('open_gate'),false);
  assert.equal(c.kits.quest.meets('flag:open_gate').ok,false);
  assert.ok(c.signals.get('torch'));assert.ok(gate('stay').isOpen&&gate('retry').isOpen);
  c.rules.flags.set('open_gate',true);tick(w);
  assert.equal(c.rules.vars.get('openings'),2);
  choose(t,'quay');tick(w);
  assert.equal(c.rules.flags.get('open_gate'),true);assert.equal(c.signals.get('torch'),false);
  assert.equal(t.value('Mercy'),7);assert.equal(c.rules.vars.get('accepted'),2);assert.equal(c.rules.vars.get('missed'),0);
  assert.equal(c.rules.vars.get('Mercy'),7);assert.equal(c.rules.vars.get('scoreChanges'),1);
  assert.equal(c.kits.rpg.questState('cross'),'active');
  c.rules.flags.set('open_gate',false);
  choose(t,'dawn');tick(w);
  assert.equal(c.rules.vars.get('ends'),1);assert.equal(r.save.data.finished,true);
  w.restart();r.attachWorld(w);tick(w);
  assert.equal(gate('stay').isOpen,true);assert.equal(gate('retry').isOpen,false);
  close();
}
pass('rule OFF and ON, staying and resetting exploration gates, repeat conversation, matching reply and ending events');
{
  const save=createSaveApi();save.setVar('steps',7);
  const check=quest('counter',[{id:'watch',type:'waitFor',cond:'var',name:'steps',value:4}],{autoStart:true});
  const w=world(slab({rpg:{quests:[check]},vars:{steps:0}}),save);tick(w);
  assert.equal(w.ctx.kits.rpg.questState('counter'),'active');
  w.ctx.rules.vars.set('steps',4);tick(w);
  assert.equal(w.ctx.kits.rpg.questState('counter'),'done');
  assert.equal(save.getVar('steps'),7);w.dispose();
}
pass('a zero local rule counter takes priority over older saved values in wait conditions');

// Actual companions on the ground, through a party change, into another level
// and into the re-opened save. Missing or ambiguous names are never members.
{
  const recruit=(key,name,x)=>part('rpg_companion_recruit',[x,0,1],{key,name,archetype:'herbalist',wander:0},key);
  const pair={left:'bram',right:'nell'};
  const game=makeGame({id:'qa43-party',start:'p',systems:{rpg:true},
    levels:{p:slab({},[recruit('nell','Nell',-2),recruit('bram','Bram',2)]),q:slab()},
    story:{quests:[quest('ask',[wait('ask','answered')]),quest('next',[wait('next','returned')],{requires:'ask'})]},
    options:{threads:{scenes:[
      {id:'letter',start:true,answers:[{label:'Read it',...pair,adjust:12,friend:'nell',gain:5,join:'ask'}]},
      {id:'trust',start:true,left:'Nell',right:'Bram',threshold:10,person:'nell',bond:5,answers:[{label:'Bring them closer',advance:'ask'}]},
      {id:'return',start:true,answers:[{label:'Call them home',join:'next'}]},
      {id:'away',start:true,person:'missing',bond:-10,answers:[{label:'Wait'}]},
      {id:'which',start:true,person:'herbalist',answers:[{label:'Ambiguous'}]}
    ]}}});
  const runner=play(game),c=app.world.ctx,r=c.kits.rpg,t=storyFor(app).t;
  const available=()=>storyFor(app).t.available().map(s=>s.id);
  assert.deepEqual(available(),[]);
  const join=key=>assert.equal(r.recruit(c.entities.find(x=>x.part?.id===key)),'');
  join('nell');assert.deepEqual(available(),['which']);join('bram');
  assert.deepEqual(available(),['letter']);
  choose(t,'letter');assert.equal(t.affinity(pair),12);assert.deepEqual(available(),['trust']);
  assert.equal(r.companions[0].bond,5);assert.equal(r.companions[0].rec.bond,5);
  r.dismiss(0);assert.deepEqual(available(),['which']);join('nell');
  assert.equal(r.companions.find(c=>c.rec.key==='nell').bond,5);assert.deepEqual(available(),['trust']);
  assert.ok(runner.travelTo('q',{force:true}));tick(app.world);
  assert.deepEqual(available(),['trust']);assert.equal(storyFor(app).t.affinity(pair),12);
  choose(storyFor(app).t,'trust');tick(app.world);
  assert.deepEqual(available(),['return']);runner.save.commit();
  const reread=play(game);
  assert.deepEqual(available(),['return']);assert.equal(storyFor(app).t.affinity(pair),12);
  assert.equal(reread.save.data.storyChoices.letter.label,'Read it');
  choose(storyFor(app).t,'return');
  assert.equal(app.world.ctx.kits.rpg.questState('next'),'active');
  close();
}
pass('live companion keys and ambiguity, absent negative bond, party dismissal and return, pair reversal, quest prerequisites, travel and reload');

// Two opposite journeys through a multi-level campaign. Use real travelling
// companions, saved progress and the NPC panel. Level entries and objective
// flags are driven by the harness, rather than physical traversal of each room.
{
  const ids=Array.from({length:24},(_,i)=>'stop'+(i+1)), levels={}, steps=[];
  const pair={left:'nell',right:'bram'};
  for(const [i,id] of ids.entries()){
    const cast=i?[]:['nell','bram'].map((key,k)=>part('rpg_companion_recruit',[k?2:-2,0,1],
      {key,name:k?'Bram':'Nell',archetype:k?'herbalist':'retired_knight',wander:0},key));
    levels[id]={...slab({},cast),name:'Crossing '+(i+1)};
    if(i%4===0){
      const conditions={...pair,threshold:-100,adjust:1,friend:'nell',gain:1,change:'Courage',delta:1,place:id};
      steps.push({type:'choice',id:'ask'+i,prompt:'Crossing '+(i+1),options:['Lantern','Bell'].map((label,k)=>({
        label:label+' '+i,story:conditions,set:[{flag:'taken'+i+'_'+k}],goto:'route'+i+'_'+k}))});
      for(const k of [0,1])steps.push({...wait('route'+i+'_'+k,'pass'+i),goto:'merge'+i});
    }
    steps.push(wait('merge'+i,'settled'+i));
  }
  const ending={id:'finish',title:'At home',start:true,ending:true,left:'bram',right:'nell',threshold:6,
    person:'nell',bond:6,place:ids.at(-1),meter:'Courage',limit:6,quest:'voyage',answers:[{label:'Rest'}]};
  const game=await encode(makeGame({id:'qa43-long',saveSlots:2,start:ids[0],levels,systems:{rpg:true},
    worlds:[{id:'coast',name:'Coast',levels:ids,chain:false,select:'order'}],
    options:{threads:{plus:true,scenes:[ending]}},story:{quests:[quest('voyage',steps,{autoStart:true})]}}));
  for(const slot of [0,1]){
    let runner=play(game,slot);
    const c=app.world.ctx;
    for(const key of ['nell','bram'])assert.equal(c.kits.rpg.recruit(c.entities.find(e=>e.part?.id===key)),'');
    let choices=0;
    for(const [i,id] of ids.entries()){
      if(i)assert.ok(runner.travelTo(id),'entered '+id);
      tick(app.world,28);
      if(i===7||i===16||i===22){
        runner.save.commit();
        runner=play(game,slot);
        assert.equal(runner.cur.levelId,id);
      }
      const ctx=app.world.ctx,r=ctx.kits.rpg;
      assert.equal(r.companions.length,2);
      assert.equal(storyFor(app).t.available().length,0);
      if(i%4===0){
        assert.equal(r.curStep('voyage').id,'ask'+i);
        selectDialogue(app.world,slot);tick(app.world,18);
        assert.equal(r.curStep('voyage').id,'route'+i+'_'+slot);
        assert.equal(runner.save.getFlag('taken'+i+'_'+(1-slot)),false);
        ctx.rules.flags.set('pass'+i,true);
        tick(app.world,18);
        choices++;
      }
      assert.equal(storyFor(app).t.affinity(pair),choices);
      assert.equal(runner.save.getVar('Courage'),choices);
      assert.equal(r.curStep('voyage').id,'merge'+i);
      ctx.rules.flags.set('settled'+i,true);
      tick(app.world,18);
    }
    const t=storyFor(app).t;
    const q=runner.save.data.rpg.quests.voyage;
    assert.equal(q.st,'done');assert.equal(q.completed.length,36);
    assert.equal(Object.keys(q.answers).length,6);
    assert.equal(q.answers.ask0,slot?'Bell 0':'Lantern 0');
    choose(t,'finish');runner.save.commit();close();
  }
  for(const slot of [0,1]) {
    const s=readSave(game.id,slot);
    assert.equal(s.finished,true);
    assert.equal(s.rpg.quests.voyage.answers.ask20,slot?'Bell 20':'Lantern 20');
  }
}
pass('two independent 24-level journeys, real travelling pair, six branch merges per run, three mid-run file reloads each, score and party-gated ending');

// An area-local flag belongs only in its room. A read entry, a campaign score,
// a linked scene and a game-scoped RPG quest follow the player.
{
  const p=slab(),loft=newRoom(p,'Loft');
  room(p,loft).level.parts.push(part('entry_point',[3,1,0],{name:'stairs'}));
  const game=makeGame({id:'qa43-area',start:'p',levels:{p},systems:{rpg:true},
    story:{quests:[quest('clue',[wait('first','answer')])]},
    options:{memory:{flags:'area',rpg:'game'},threads:{scenes:[
      {id:'a',start:true,answers:[{label:'Open',join:'clue',flag:'gate',change:'Hope',delta:3,next:'b'}]},
      {id:'b',need:'gate',absent:true,quest:'clue',status:'active',meter:'Hope',limit:3,answers:[{label:'Read',flag:'answer'}]}
    ]}}});
  const r=play(game);
  choose(storyFor(app).t,'a');tick(app.world);
  assert.ok(app.world.ctx.save.getFlag('gate'));assert.equal(r.save.getFlag('gate'),false);
  assert.equal(storyFor(app).t.available().length,0);
  assert.ok(r.travelTo('area:'+loft+'#stairs'));tick(app.world);
  assert.equal(app.world.ctx.save.getFlag('gate'),false);assert.equal(storyFor(app).t.value('Hope'),3);
  assert.equal(storyFor(app).t.history({id:'a'}).label,'Open');
  choose(storyFor(app).t,'b');tick(app.world);
  assert.equal(app.world.ctx.kits.rpg.questState('clue'),'done');
  assert.ok(r.travelTo('area:main'));tick(app.world);
  assert.ok(app.world.ctx.save.getFlag('gate'));assert.equal(app.world.ctx.save.getFlag('answer'),false);
  assert.equal(app.world.ctx.kits.rpg.questState('clue'),'done');
  close();
}
pass('per-area story flags and game-wide notes, score and RPG progress across actual area travel');


// The first slot was created with Build 39's own GameSave and Threads. The
// unmodified Mystery template came from the same build. See fixtures/story43.
const legacy=JSON.parse(readFileSync(new URL('./fixtures/story43/completed39.json',import.meta.url),'utf8'));
{
  const {id,book,completed}=legacy;
  storage.set(saveKey(id,0),JSON.stringify(completed));
  const game=makeGame({id,start:'port',levels:{port:slab()},saveSlots:2,options:{threads:book}});
  const runner=play(game),t=storyFor(app).t;
  assert.equal(t.ended().id,'light');
  assert.equal(t.value('Mercy'),15);assert.equal(t.value('Bram and Nell'),10);
  assert.deepEqual(runner.save.data.cleared,{port:true});
  const dest=createSaveApi();
  assert.ok(inherit(book,runner.save,dest));
  assert.ok(createNewFile(id,1,dest.data));
  const next=readSave(id,1);
  assert.equal(next.vars.cycle,1);assert.equal(next.vars.Mercy,15);
  assert.ok(next.flags['memory.light']&&!next.flags['read.light']&&!next.finished);
  close();
  const saved=readSave(id,0);
  for(const field of ['flags','vars','cleared','finished'])assert.deepEqual(saved[field],completed[field]);
}
pass('completed file made by the original Build 39 save writer and story runtime, new journey created separately');

// Eight maker templates and the exact serialized Build 39 Mystery accident.
{
  assert.equal(QUEST_TEMPLATES.length,8);
  const definitions=QUEST_TEMPLATES.map(t=>({id:t.id,...JSON.parse(JSON.stringify(t.make()))}));
  for(const q of definitions.map(normalizeQuest)){
    assert.equal(new Set(q.steps.map(x=>x.id)).size,q.steps.length);
    assert.equal(lintQuest(q,slab()).some(x=>/missing step|No route|repeats the ID/.test(x)),false);
  }
  const old={id:'mystery',...structuredClone(legacy.mystery)};
  const fixed=normalizeQuest(old);
  assert.equal(fixed.steps.length,5);assert.ok(fixed.legacyMystery);
  const distinct=structuredClone(old);distinct.steps[3].where='port';
  assert.equal(normalizeQuest(distinct).steps.length,8);
  for(const answer of [0,1]){
    const l=slab({rpg:{quests:[old]}}),w=world(l),r=w.ctx.kits.rpg;
    assert.ok(r.startQuest(old.id));assert.ok(r.advance(old.id));assert.ok(r.advance(old.id));
    assert.ok(r.choose(old.id,answer));
    assert.equal(r.curStep(old.id).id,answer?'s5':'s4');
    const save=createSaveApi({data:structuredClone(w.ctx.save.data)}),record=save.data.rpg.quests[old.id];
    delete record.step;delete record.completed;record.i=answer?4:3;record.choice=answer;
    w.dispose();
    const loaded=world(l,save),api=loaded.ctx.kits.rpg;
    assert.equal(api.curStep(old.id).id,answer?'s5':'s4');
    assert.ok(api.advance(old.id,'$end'));assert.equal(api.questState(old.id),'done');
    loaded.dispose();
  }
  const numbered=anchorQuest(quest('numbered',[
    {type:'choice',options:[{label:'Finish',goto:'3'}]},wait('second','a'),wait('last','b')]));
  assert.equal(numbered.steps[0].options[0].goto,'last');
  const l=slab({rpg:{quests:[numbered]}}),w=world(l),r=w.ctx.kits.rpg;
  assert.ok(r.startQuest(numbered.id));assert.ok(r.choose(numbered.id,0));
  const save=createSaveApi({data:structuredClone(w.ctx.save.data)});
  w.dispose();
  [numbered.steps[1],numbered.steps[2]]=[numbered.steps[2],numbered.steps[1]];
  const restored=world(l,save);
  assert.equal(restored.ctx.kits.rpg.curStep(numbered.id).id,'last');
  restored.dispose();
  const cycle=quest('loop',[{...wait('a','yes'),goto:'a'}]);
  assert.ok(lintQuest(cycle,slab()).some(x=>/No route/.test(x)));
  const invalid=quest('invalid',[{type:'choice',id:'q',options:[{label:'No',goto:'absent',set:[{flag:'never'}]}]}]);
  assert.ok(lintQuest(invalid,slab()).some(x=>/missing step/.test(x)));
  const bad=world(slab({rpg:{quests:[invalid]}}));
  const api=bad.ctx.kits.rpg;
  assert.ok(api.startQuest('invalid'));assert.equal(api.choose('invalid',0),false);
  assert.equal(bad.ctx.save.getFlag('never'),false);bad.dispose();
}
pass('eight quest templates, legacy Mystery migration and both answers, step IDs across reorder, cycle and missing-target reports');

{
  const g=makeGame({id:'qa43-audit',levels:{port:slab()},
    story:{quests:[quest('clue',[wait('clue','yes')])]}});
  const catalog=storyCatalog(g);
  const clean=storyAudit({plus:true,scenes:example()},catalog);
  assert.deepEqual(clean.issues,[]);assert.equal(clean.reachable.size,7);
  const bad=storyAudit({scenes:[
    {id:'a',title:'First',start:true,exclusive:'ferry',need:'lamp',absent:true,quest:'clue',status:'done',meter:'Mercy',limit:2,
      answers:[{label:'Link',next:'b'},{label:'Flags',anyFlags:'lamp'},{label:'Score',meter:'Mercy',below:true,limit:0},
        {label:'Quest',advance:'clue'},{label:'Friend',friend:'Missing'},{label:'Event',join:'missing'},{label:'Ending',memory:'later'}]},
    {id:'b',title:'Middle',answers:[{label:'Visit',next:'c'}]},
    {id:'c',title:'Last',exclusive:'ferry',ending:true,answers:[{label:'Done'}]}
  ]},catalog);
  const text=bad.issues.map(x=>x.message).join('\n');
  for(const term of ['alternative flag','conflicting minimum','cannot be both','No placed recruit','No RPG quest','ending memory','No usable path'])assert.ok(text.includes(term),term);
  assert.equal(bad.reachable.size,2);
}
pass('seven-scene example, cross-scene exclusivity and compound flag, score, quest, companion and ending diagnostics');
{
  const source={scenes:[null,{id:'dock',answers:null},{id:'dock',answers:[{label:'A'}]},
    {id:'recovered.1',answers:[null,'Go',{label:93,unknown:'keep'}]},{id:'dock',answers:[]}]};
  const before=structuredClone(source);
  const {book,repairs}=storyDraft(source);
  assert.deepEqual(source,before);
  assert.ok(repairs.length>0);
  assert.equal(new Set(book.scenes.map(s=>s.id)).size,5);
  assert.equal(book.scenes[2].id,'dock');
  assert.equal(book.scenes[3].answers[1].label,'Go');
  assert.equal(book.scenes[3].answers[2].unknown,'keep');
  assert.ok(storyAudit(book).issues.length);
  const known={scenes:example()};
  assert.deepEqual(storyDraft(known),{book:known,repairs:[]});
  const list=[
    {id:'start',start:true,answers:[{next:'red'},{next:'blue'}]},
    {id:'red',exclusive:'bridge',answers:[{next:'fork'}]},
    {id:'blue',answers:[{next:'fork'}]},
    {id:'fork',answers:[{next:'light'},{next:'start'}]},
    {id:'light',exclusive:'bridge',ending:true,answers:[{next:'after'}]},
    {id:'after',answers:[{next:'dark'}]},
    {id:'dark',ending:true,answers:[{}]}
  ];
  const trace=traceStory(list,new Set(),[list[0]]);
  assert.deepEqual(trace.routeTo(list[4]).map(s=>s.id),['start','blue','fork','light']);
  assert.equal(trace.reachable.size,6);assert.equal(trace.partial,false);
  assert.deepEqual(trace.routeTo(list[6]),[]);
  list[4].memory='dark';
  assert.ok(storyAudit({plus:true,scenes:list}).issues.some(x=>x.message.includes('without a previous journey')));
  const repeat={id:'again',start:true,repeat:true,quest:'old',status:'active',answers:[{join:'old'},{}]};
  const revisits=storyAudit({scenes:[repeat]});
  assert.ok(revisits.issues.some(x=>!x.error&&x.message.includes('revisit')));
  repeat.answers.pop();
  assert.ok(storyAudit({scenes:[repeat]}).issues.some(x=>x.error&&x.message.includes('first visit')));
  const wide=Array.from({length:4200},(_,i)=>({id:String(i),answers:[{}],start:true}));
  const partial=traceStory(wide,new Set(),wide);
  assert.ok(partial.partial);assert.equal(partial.reachable.size,4096);
}
pass('non-destructive imported story repair, alternate route around an exclusive lock, single ending, first-journey and repeat checks, bounded path preview');

// A new file cannot replace another, even when it predates timestamps, and a
// failed storage operation must leave no phantom file in the session mirror.
{
  const owner='qa43-files',data=createSaveApi().data, old=JSON.stringify({flags:{old:true}});
  storage.set(saveKey(owner,0),old);storage.set(saveKey(owner,1),'?');
  assert.deepEqual([0,1,2,3].map(i=>canCreateFile(owner,i)),[false,false,true,false]);
  const readable=localStorage.getItem;
  localStorage.getItem=()=>{throw Error('Storage blocked')};
  assert.equal(canCreateFile(owner,2),false);
  localStorage.getItem=readable;
  assert.equal(createNewFile(owner,0,data),false);assert.equal(createNewFile(owner,1,data),false);
  assert.equal(storage.get(saveKey(owner,0)),old);assert.equal(storage.get(saveKey(owner,1)),'?');
  const writable=localStorage.setItem;
  localStorage.setItem=()=>{throw Error('Quota exceeded')};
  assert.equal(createNewFile(owner,2,data),false);assert.equal(readSave(owner,2),null);
  localStorage.setItem=writable;
  assert.ok(createNewFile(owner,2,data));assert.equal(createNewFile(owner,2,data),false);
  assert.ok(readSave(owner,2).created>0);
  const prev=createSaveApi(),next=createSaveApi();
  prev.data.rpg={v:1,lvl:7,bag:{tonic:1}};prev.setFlag('read.light');
  assert.ok(inherit({scenes:example(),plus:true,keepHero:true},prev,next));
  assert.equal(next.data.rpg.bag.tonic,1);
}
pass('New Game Plus refuses occupied files, malformed storage and quota denial, and keeps legacy hero supplies');

// Every combination of the seven independent New Game Plus carry switches.
{
  const knobs=['keepMeters','keepBag','keepPets','keepHome','keepPairs','keepHero','keepSupplies'];
  for(let n=0;n<128;n++){
    const b={...Object.fromEntries(knobs.map((k,i)=>[k,!!(n&(1<<i))])),scenes:example(),plus:true};
    const x=createSaveApi();x.setFlag('read.light',true);x.setFlag('memory.mist',true);x.setVar('Mercy',22);x.setVar('cycle',3);x.give('rope',2);x.data.finished=true;
    const hero={v:1,lvl:12,bag:{tonic:1},quests:{cure:{st:'done'}},party:[{key:'nell'}]};
    Object.assign(x.data,{rpg:hero,home:{carpet:1},party:[{species:'digby'}],battle:{badges:['a']},friendships:{pair:3},
      journeys:{'["pets","port"]':{party:[{species:'hex'}]},'["home","port","west"]':{home:{rug:5}},'["rpg","port"]':{rpg:structuredClone(hero)}}});
    const prev=structuredClone(x.data),y=createSaveApi();assert.ok(inherit(b,x,y));
    assert.equal(y.getVar('Mercy'),b.keepMeters?22:0);assert.equal(y.getVar('cycle'),4);assert.equal(y.count('rope'),b.keepBag?2:0);
    assert.equal(!!y.data.party.length,b.keepPets);assert.equal(!!y.data.battle,b.keepPets);assert.equal(!!y.data.home.carpet,b.keepHome);
    assert.equal(!!y.data.friendships,b.keepPairs);assert.equal(!!y.data.journeys?.['["home","port","west"]']?.home,b.keepHome);
    assert.equal(!!y.data.journeys?.['["pets","port"]']?.party,b.keepPets);
    for(const r of [y.data.rpg,y.data.journeys?.['["rpg","port"]']?.rpg]){
      assert.equal(r?.lvl,b.keepHero?12:undefined);assert.equal(r?.party?.[0].key,b.keepHero?'nell':undefined);
      assert.equal(r?.bag?.tonic,b.keepSupplies?1:undefined);assert.equal(r?.quests,undefined);
      if(r?.bag)r.bag.tonic=9;
    }
    assert.equal(y.getFlag('read.light'),false);assert.ok(y.getFlag('memory.light')&&y.getFlag('memory.mist'));
    assert.equal(y.data.finished,false);if(y.data.party.length)y.data.party[0].species='changed';
    assert.deepEqual(x.data,prev);
  }
}
pass('all 128 New Game Plus switch combinations in root and journey records, ending memories and source isolation');

// Campaign replies and RPG decisions use the same eligibility checks and
// effects. The visible choice number is different from the stored index.
{
  const actors=['nell','bram'].map((key,i)=>part('rpg_companion_recruit',[i?2:-2,0,0],
    {key,name:i?'Bram':'Nell',archetype:i?'herbalist':'retired_knight',wander:0},key));
  const conditions={person:'Nell',left:'nell',right:'Bram',threshold:-100,friend:'nell',gain:6,adjust:9,
    place:'port',quest:'route',status:'active',need:'lit',anyFlags:'lit, candle',change:'Trust',delta:8,pulse:'gate',signal:'on'};
  const options=[
    {label:'Do not show',story:{memory:'mist'},set:[{flag:'hidden'}]},
    {label:'Do not use',story:{plus:true}},
    {label:'Come home',story:conditions,set:[{flag:'safe'}]}
  ];
  const route=quest('route',[{id:'pick',type:'choice',prompt:'Who goes?',options}],{autoStart:true});
  const rules=[rule('answer','questReply','route',hit('replies'),{branch:'Come home'}),
    rule('wrong','questReply','route',hit('ignored'),{branch:'Do not show'})];
  const scene={id:'pier',title:'Welcome',start:true,left:'bram',right:'nell',threshold:9,meter:'Trust',limit:8,
    quest:'route',status:'done',person:'nell',bond:6,ending:true,answers:[{label:'Read'}]};
  const game=await encode(makeGame({id:'qa43-conditions',levels:{port:slab({rules},actors)},systems:{rpg:true},
    start:'port',options:{threads:{plus:true,keepMeters:true,scenes:[scene]}},story:{quests:[route]}}));
  const runner=play(game),c=app.world.ctx,r=c.kits.rpg;
  assert.equal(r.availableReplies('route').length,0);assert.ok(!c._npcHub?.dlg);
  for(const key of ['nell','bram']) assert.equal(r.recruit(c.entities.find(e=>e.part?.id===key)),'');
  tick(app.world,35);assert.ok(!c._npcHub?.dlg);
  c.rules.flags.set('lit',true);tick(app.world);
  assert.equal(r.choose('route',0),false);assert.equal(r.questState('route'),'active');
  assert.deepEqual(c._npcHub.dlg.choices.map(a=>a.label),['Come home']);
  selectDialogue(app.world,0);tick(app.world);
  assert.equal(r.questState('route'),'done');assert.equal(r.state.quests.route.choice,2);
  assert.equal(runner.save.getFlag('hidden'),false);assert.ok(runner.save.getFlag('safe'));
  assert.ok(c.signals.get('gate'));
  assert.equal(c.rules.vars.get('replies'),1);assert.equal(c.rules.vars.get('ignored'),0);
  assert.ok(r.state.quests.route.effects.pick.includes('Trust +8'));
  const story=storyFor(app).t;choose(story,'pier');
  const next=createSaveApi();
  assert.ok(inherit(game.options.threads,runner.save,next));
  assert.equal(next.getVar('Trust'),8);
  close();
}
pass('conditional quest reply, real pair, hidden indices, questReply rule, signal and campaign ending unlocked by a quest');

// A level can reference a campaign-only quest from dialogue. A new area may
// contain a continuation whose prerequisite is only defined in the first one.
{
  const chat={dialogues:{start:{nodes:[{id:'a',say:'Hello',do:[{do:'quest',questScope:'rpg',value:'ticket'}]}]}}};
  assert.ok(kitsFor(slab(chat),true).includes('rpg'));
  delete chat.dialogues.start.nodes[0].do[0].questScope;
  assert.ok(!kitsFor(slab(chat),true).includes('rpg'));
  const start=quest('ticket',[wait('first','clear')],{autoStart:true});
  const after=quest('next',[wait('second','finished')],{autoStart:true,requires:'ticket'});
  const g=makeGame({id:'qa43-parts',start:'port',levels:{port:slab({rpg:{quests:[start]}}),end:slab({rpg:{quests:[after]}})}});
  const r=play(g);
  app.world.ctx.rules.flags.set('clear',true);tick(app.world);
  assert.equal(app.world.ctx.kits.rpg.questState('ticket'),'done');
  assert.ok(r.travelTo('end',{force:true}));tick(app.world);
  assert.equal(app.world.ctx.kits.rpg.questState('next'),'active');close();
}
pass('explicit dialogue kit discovery and cross-level quest activation from a completed prerequisite');

// Older saves used the display name on the first world and the ID on Retry.
// An ID-specific record wins, and both source keys remain readable.
{
  const game=makeGame({id:'qa43-old',start:'other',levels:{other:{...slab(),name:'Square'},p:slab()},systems:{rpg:true,quest:true}});
  const prior=createSaveApi().data;
  prior.rpg={v:1,lvl:13,shrines:{'Pier:altar':true,'Pier:used':true,'p:used':false},signposts:{'Pier:ferry':true}};
  prior.quest={v:1,got:['Pier:amulet'],opened:{Pier:['door']},mapped:{Pier:['docks']},warps:{Pier:['ring']}};
  prior.home={plots:{'@house/Pier/yard':{style:'bay'}}};prior.cards={found:{'Pier@pack':true}};
  prior.puzzle={best:{'Pier:key':25}};
  prior.at={level:'Pier'};prior.cleared.other=true;prior.created=25;
  storage.set(saveKey(game.id,0),JSON.stringify(prior));
  const r=play(game),c=app.world.ctx,d=r.save.data;
  assert.equal(r.cur.levelId,'p');assert.equal(c.kits.rpg.level,13);
  assert.equal(c.kits.rpg.shrineUsed('altar'),true);assert.equal(c.kits.rpg.shrineUsed('used'),false);
  assert.equal(d.rpg.signposts['p:ferry'],true);
  assert.ok(c.kits.quest.isGot('amulet'));assert.ok(c.kits.quest.isOpened('door'));
  assert.ok(c.kits.quest.isMapped('docks'));assert.deepEqual(d.quest.warps.p,['ring']);
  assert.equal(d.home.plots['@house/p/yard'].style,'bay');assert.equal(d.cards.found['p@pack'],true);
  assert.equal(d.puzzle.best['p:key'],25);assert.equal(d.puzzle.best['Pier:key'],25);
  r.save.commit();const reloaded=play(game);
  assert.equal(reloaded.save.data.quest.got.filter(x=>x==='p:amulet').length,1);
  close();
}
pass('legacy name-key save, old location, Exploration items gates and map, shrine precedence and ID-specific kit progress');

// A preview or arcade run must never write to the standalone card collection
// or share its named-level party and home with a different game.
{
  const {getStore}=await import('../../src/kits/cards/collection.js');
  const {saveStore,loadStore}=await import('../../src/kits/battle/world/store.js');
  const create=id=>makeGame({id,start:'port',levels:{port:slab(),q:slab()},saveSlots:0,
    systems:{quest:true,home:true,cards:true,battle:true}});
  const baseline=getStore().data.lint, game=create('qa43-nosave');
  const r=play(game),c=app.world.ctx;
  assert.equal(c.save.active,false);
  const draw=getStore(c);draw.data.lint=123;draw.flush();
  assert.equal(getStore().data.lint,baseline);
  const b=loadStore(c);b.bag.potion=24;saveStore(c,b);
  c.kits.home.home.bag.tulip=17;
  c.kits.quest.markGot('token');
  assert.ok(r.travelTo('q',{force:true}));tick(app.world);
  assert.equal(loadStore(app.world.ctx).bag.potion,24);
  assert.equal(app.world.ctx.kits.home.home.bag.tulip,17);
  assert.equal(getStore(app.world.ctx).data.lint,123);
  assert.equal(app.world.ctx.kits.quest.isGot('token'),false);
  assert.ok(r.travelTo('port',{force:true}));tick(app.world);
  assert.equal(app.world.ctx.kits.quest.isGot('token'),true);
  play(create('qa43-nosave2'));
  assert.notEqual(loadStore(app.world.ctx).bag.potion,24);
  assert.notEqual(getStore(app.world.ctx).data.lint,123);
  assert.equal(app.world.ctx.kits.home.home.bag.tulip,undefined);
  assert.equal(app.world.ctx.kits.quest.isGot('token'),false);
  assert.equal(storage.has(saveKey(game.id,0)),false);
  close();
}
pass('zero-slot project travel and isolation from a second game, standalone cards, homes, pets and Exploration');

// Standard-layout gamepad input is sampled by the same menu repeat clock as
// keyboard input. One held action can never choose two successive answers.
{
  const { createMenuNav,createKeyState }=await import('../../src/input/MenuNav.js');
  let pad={index:0,id:'Synthetic standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  const press=(i,v)=>{pad.buttons[i].pressed=v;};
  const keys=createKeyState(null);
  const nav=createMenuNav({keys,pad:true,readPad:()=>pad,modal:false,sound:()=>{}});
  press(0,true);nav.open();assert.equal(nav.update(.18).confirm,false);
  press(0,false);nav.update(.02);press(0,true);assert.equal(nav.update(.02).confirm,true);
  assert.equal(nav.update(.18).confirm,false);press(0,false);nav.update(.02);
  press(13,true);assert.equal(nav.update(.02).dy,1);assert.equal(nav.update(.23).dy,0);assert.equal(nav.update(.13).dy,1);
  nav.reset();assert.equal(nav.update(.2).dy,0);press(13,false);nav.update(.02);
  pad.axes[0]=.17;assert.equal(nav.update(.02).dx,0);
  pad.axes[0]=.85;assert.equal(nav.update(.02).dx,1);pad.axes[0]=.5;assert.equal(nav.update(.02).dx,0);
  pad.axes[0]=0;press(5,true);assert.equal(nav.update(.02).tabNext,true);
  const last=pad;pad=null;nav.update(.02);pad=last;press(1,true);assert.equal(nav.update(.2).back,false);
  press(1,false);nav.update(.02);press(1,true);assert.equal(nav.update(.02).back,true);
  keys.feed('ArrowDown',true);assert.equal(nav.update(.02).dy,1);assert.equal(nav.usingPad,false);
  nav.dispose();keys.dispose();
}
pass('controller open guard, held confirm, repeat timing, stick drift, tab, hotplug and keyboard recovery');

// Exercise the maker download itself, including the file-byte decoder.
{
  const {readShare} = await import('../../src/core/share/index.js');
  const input=readFileSync(new URL('../../docs/qa/release/build43/story/lantern-pier.game.toybox',import.meta.url));
  const {kind,source,game,warnings,unknown}=await readShare(input);
  assert.equal(kind,'game');assert.equal(source,'file');
  assert.deepEqual(warnings,[]);assert.deepEqual(unknown,{});
  assert.equal(game.options.threads.scenes.length,7);
  const {knownFlags}=await import('../../src/editor/game/UnlockRules.js');
  assert.ok(knownFlags(game).includes('bell')&&knownFlags(game).includes('beacon'));
  for(const slot of [0,1]){
    // Game Board conversions first present the world's list. Select its one
    // level through the normal, locked-door-aware travel path.
    const runner=app.runner=new GameRunner(app,game);
    runner.start(slot);
    const id=game.worlds[0].levels[0];
    assert.ok(runner.isUnlocked(id));
    assert.ok(runner.travelTo('game:'+id));
    tick(app.world);
    const rpg=app.world.ctx.kits.rpg, story=storyFor(app).t;
    assert.equal(rpg.level,6);
    selectDialogue(app.world,slot);tick(app.world);
    assert.equal(rpg.questState(game.story.quests[0].id),'done');
    assert.ok(runner.save.getFlag(slot?'bell':'beacon'));
    assert.equal(runner.save.getFlag(slot?'beacon':'bell'),false);
    choose(story,'bell',slot);
    choose(story,slot?'promise':'anchor',slot);
    choose(story,slot?'mist':'light');
    runner.save.commit();close();
  }
  assert.ok(readSave(game.id,0).flags['read.light']&&readSave(game.id,1).flags['read.mist']);
}
pass('downloadable Lantern Pier file, clean import from bytes, both quest answers and both ferry endings');

assert.deepEqual(errors,[]);
console.error=originalError;
console.log('PASS Build 43 campaign and rules regression');
