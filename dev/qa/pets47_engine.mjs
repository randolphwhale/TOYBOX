// Pure deterministic checks. The world and old-file exercise live in pets47.mjs.
import assert from 'node:assert/strict';
import * as E from '../../src/kits/battle/engine/index.js';
import {trainingFor} from '../../src/kits/battle/world/training.js';
import {heroRules} from '../../src/kits/rpg/data/advancement.js';
import {addRec,blankStore,movePet,nextSpace,sanitizeStore,allRecs,walkingPet} from '../../src/kits/battle/world/store.js';
import {makeTrail} from '../../src/kits/battle/world/walker.js';
import {bedRest} from '../../src/kits/battle/world/rest.js';
import {Vector3,Quaternion,Group,Box3,PerspectiveCamera} from 'three';
import {createStage} from '../../src/kits/battle/world/stage.js';
import {buildPet,animatePet,disposePet} from '../../src/kits/battle/world/petModel.js';
const pass=m=>console.log('PASS',m);
const pet=(species,level=5,opts={})=>E.makePet({species,level,...opts},145);
const active=(s,i=0)=>E.activePet(s,i);
const world=(game,area)=>trainingFor({level:{ext:{battle:area}},gameInfo:{game:{options:game}}});
const defaults=world();
{
  const one=[-36,4,7,48], two=[0,3,7,12], disabled={species:{tumblet:{call:false}}};
  const profile=call=>({species:{tumblet:{call}}});
  for(const bad of [[1,2,3],[1,2,3,4,5],[1,2,3,4.5],['1',2,3,4],[-37,2,3,4],[1,2,3,49],new Array(4),null,{},true]){
    assert.equal(E.validCall(bad),false);
    assert.equal(pet('tumblet',5,{call:bad}).call,undefined);
    assert.deepEqual(E.petCall(profile(one),profile(bad),'tumblet'),one);
  }
  assert.equal(defaults.call('tumblet'),null);
  assert.equal(E.petCall(profile(one),disabled,'tumblet'),null);
  assert.deepEqual(world({petGrowth:profile(one)},{rules:profile(two)}).call('tumblet'),two);
  const learned=E.petCall(profile(one),null,'tumblet');
  const rec=pet('tumblet',6,{call:learned});
  one[0]=13;learned[2]=12;
  E.evolve(rec,'budroll');
  assert.deepEqual(rec.call,[-36,4,7,48]);
  pass('Four-note call validation, inheritance, opt-out and persistence through evolution');
}
assert.equal(E.SPECIES_LIST.length,180);
assert.equal(E.MOVE_LIST.length,320);
{
  // Use real geometry and bone matrices. No renderer or material cache is
  // needed to check foot contact and the articulated silhouettes.
  const kit={mat:color=>({color}),glow:color=>({color})};
  const scene=new Group();
  let lowest=0,neck=0,claws=0,foliage=0;
  const cameras=[[640,480,274],[800,600,276],[1024,576,282],[1280,720,275],[1536,864,298],[1920,1080,298]];
  let checks=0;
  for(const sp of E.SPECIES_LIST){
    const m=buildPet(kit,sp), view=m.userData.pet, rig=view.rig;
    scene.add(m);
    const index=new Map();
    m.traverse(o=>{if(o.geometry){assert.equal(o.geometry.userData.shared,true);index.set(o,o.geometry)}});
    assert.ok(index.size>5,sp.id);
    if(rig.pincers)claws++;if(rig.mantle)neck++;if(rig.leaves)foliage++;
    for(let i=0;i<9;i++){
      const t=i*.18;
      animatePet(m,t,1/30,i===0?'idle':'walk');
      const box=new Box3().setFromObject(m,true);
      assert.ok(!box.isEmpty() && Number.isFinite(box.max.y),sp.id);
      if(!i)assert.ok(view.height>box.max.y-.04,sp.id+' overhead label');
      lowest=Math.min(lowest,box.min.y);
      assert.ok(box.min.y>-.04,sp.id+' below the floor by '+(-box.min.y));
    }
    assert.ok(rig.pace>.9);
    for(let i=0;i<40;i++)animatePet(m,i/30,1/30,'idle');
    assert.ok(rig.pace<.001);
    const companion={uid:sp.id},player={pos:new Vector3(0,0,1)};
    const bed=new Group(),pillow=new Group();pillow.name='animPillow';
    bed.rotation.y=Math.PI*.36;bed.scale.set(1.3,.95,.85);bed.add(pillow);scene.add(bed);
    const art=bedRest({player},{walker:()=>companion,activePalFor:()=>null});
    const anchor={x:0,y:.325,z:.018},entity={object3D:bed};
    assert.ok(art.begin(companion,entity,anchor));
    for(let i=0;i<36;i++){
      pillow.position.y=.09*Math.sin(i/21);bed.position.x=i*.02;
      assert.ok(art.step(player,m,companion,1/60));
    }
    assert.ok(m.position.distanceTo(bed.localToWorld(new Vector3(0,.325+pillow.position.y,.018)))<1e-6);
    assert.equal(m.userData.resting,sp.id);
    assert.ok(m.scale.x<=1 && m.scale.x>0 && m.scale.x===m.scale.y && m.scale.y===m.scale.z);
    assert.ok(rig.lids.visible&&!rig.eyes.visible);assert.ok(rig.head.rotation.x>0);
    const napGap=new Box3().setFromObject(m,true).min.y-m.position.y;
    assert.ok(Math.abs(napGap)<.012,sp.id+' above mattress '+napGap);
    player.pos.x=2;assert.ok(!art.step(player,m,companion,1/60));
    assert.equal(m.userData.resting,undefined);
    assert.equal(m.scale.x,1);assert.equal(rig.head.rotation.x,0);
    assert.ok(!rig.lids.visible&&rig.eyes.visible&&rig.head.position.equals(rig.neck));
    scene.remove(bed);
    for(const [o,g] of index)assert.equal(o.geometry,g);
    disposePet(m);assert.equal(scene.children.length,0);
    // Project the actual crest height on both marks. A viewport check
    // cannot guarantee visibility through every maker's wall or HUD chip.
    for(const [width,height,panel] of cameras) {
      const camera=new PerspectiveCamera(60,width/height,.1,600);
      const b=createStage({camera:{camera},kit,scene});
      b.open=true;b.cameraBase={camera,pos:camera.position.clone(),q:camera.quaternion.clone(),up:camera.up.clone(),fov:camera.fov,view:null};
      await b.setPet(0,sp,{},{entry:false});await b.setPet(1,sp,{},{entry:false});
      b.frame(1/60,panel/height);camera.updateMatrixWorld();
      for(const side of [0,1])for(const y of [0,view.height]){
        const n=b.slot(side).setY(y).project(camera);
        const sy=(1-n.y)*height/2;
        assert.ok(sy>=0 && sy<height-panel && Math.abs(n.x)<1,sp.id+' side '+side+' at '+width+' y='+sy);
        checks++;
      }
      b.close();assert.equal(scene.children.length,0);
    }
  }
  assert.deepEqual([foliage,neck,claws],[5,5,5]);
  pass(checks+' projected foot and crest points on six unobstructed decision screens');
  pass('180 naps on a scaled, rotated, moving mattress, anchor tracking and wake on player departure');
  pass('180 walking models · 15 starter family forms · stationary and moving feet · unchanged shared geometry · minimum Y '+lowest.toFixed(4));
}
{
  const rec=pet('tumblet',20);
  assert.equal(E.growthFor(null,null,'heximp').kartRide,false);
  assert.equal(E.growthFor({kartRide:true},{species:{heximp:{kartRide:false}}},'heximp').kartRide,false);
  assert.equal(E.growthFor({kartRide:true},{species:{heximp:{kartRide:false}}},'tumblet').kartRide,true);
  assert.equal(E.growthFor({raising:true},{species:{tumblet:{raising:false}}},'tumblet').raising,false);
  assert.equal(E.growthFor({raising:true},{species:{tumblet:{raising:false}}},'deckcrab').raising,true);
  assert.deepEqual(E.practiceFromTreat('treat',false),{});
  assert.deepEqual(E.practiceFromTreat('net',true),{});
  assert.deepEqual(E.practiceFromTreat('treat_meadow',true),{treats:1});
  assert.deepEqual(E.practiceFromTreat('spicy_treat',false),{spicy:1});
  assert.deepEqual(E.practiceFromTreat('sweet_treat',true),{sweet:1,treats:1});
  E.addPractice(rec,E.practiceFromTreat('spicy_treat',false));
  assert.equal(E.leaning(rec),'fiery');assert.equal(E.evolveTarget(rec),'emberoll');
  E.addPractice(rec,{roam:101});
  assert.equal(E.leaning(rec),'gentle');assert.equal(E.evolveTarget(rec),'budroll');
  E.addPractice(rec,{guard:1,fight:1});
  const malformed={...rec,upbringing:'bad'};
  assert.equal(E.addPractice(malformed,{guard:3}),true);assert.deepEqual(malformed.upbringing,{guard:3});
  assert.equal(E.addPractice({species:'missing'},{guard:1}),false);
  assert.equal(E.leaning(rec),'fiery');
  const hp=rec.hp;
  assert.ok(E.addPractice(rec,{treats:9999}));assert.equal(rec.hp,hp);
  assert.equal(E.upbringingBonus(rec.upbringing).hp,12);
  assert.equal(E.addPractice(rec,{treats:999,guard:0,fight:-1,spicy:NaN,roam:'3',boost:9}),false);
  rec.hp=E.maxHp(rec);
  for(const key of Object.keys(rec.upbringing))E.addPractice(rec,{[key]:1e6});
  const values=Object.values(E.upbringingBonus(rec.upbringing));
  assert.ok(values.every(n=>n>=0&&n<=12));
  assert.equal(values.reduce((sum,n)=>sum+n,0),24);
  assert.ok(rec.hp<=E.maxHp(rec));
  const old=pet('heximp',20,{upbringing:{roam:6000}});
  assert.equal(E.addPractice(old,{roam:2}),false);assert.equal(old.upbringing.roam,6000);
  pass('Natural branches, treat affinity, saturation, bounded upbringing bonuses and no healing from food');
}
let steps=0,forms=0;
for (const sp of E.SPECIES_LIST) {
  const rec=pet(sp.id,1);
  const original=E.learnset(sp.id);
  assert.ok(original.some(m=>m.lv===1));
  const profile=defaults.profile(sp.id);
  assert.deepEqual(profile,{noItems:false,inverse:false,levelCap:50,curve:1,wildRate:1,trainerRate:1.5,benchRate:.5,evolution:'auto',recall:false,kartRide:false,raising:false,training:false});
  for(let level=1;level<50;level++){
    const xp=Math.round(.9*level*level+8*level+12);
    assert.equal(defaults.details(rec).next,xp);
    const before=E.gainXp(rec,xp-1);
    assert.deepEqual(before.levels,[]);
    const result=E.gainXp(rec,1);
    assert.deepEqual(result.levels,[level+1]);assert.equal(rec.xp,0);
    assert.deepEqual(result.learned,original.filter(m=>m.lv===level+1));
    assert.equal(E.maxHp(rec),rec.hp);
    steps++;
  }
  assert.equal(defaults.details(rec).next,null);
  assert.equal(E.gainXp(rec,1e6).levels.length,0);
  for (const path of sp.evolves) {
    const start=pet(sp.id,Math.max(1,path.lv-1));
    assert.equal(E.evolutionPaths(start).find(e=>e.to===path.to).ready,false);
    assert.ok(E.evolutionPaths(start,{[sp.id]:{[path.to]:1}}).find(e=>e.to===path.to).ready);
    assert.ok(!E.evolutionPaths(start,{[sp.id]:{[path.to]:false}}).find(e=>e.to===path.to));
    E.gainXp(start,E.xpNeed(start.lvl));
    assert.ok(E.evolutionPaths(start).find(e=>e.to===path.to).ready);
    if(path.branch)start.branch=path.branch;
    assert.equal(E.evolveTarget(start),path.to);
    const before=structuredClone(start.moves);
    E.evolve(start,path.to);assert.equal(start.species,path.to);assert.equal(start.hp,E.maxHp(start));assert.deepEqual(start.moves,before);
    forms++;
  }
  for(const [id,style] of Object.entries(E.STYLES)){
    const base=E.calcStats(rec), current=E.calcStats({...rec,training:id});
    for(const k of Object.keys(base))assert.equal(Math.sign(current[k]-base[k]),Math.sign(style.steps[k]||0));
  }
}
pass('180 species · '+steps+' exact level thresholds · '+forms+' form routes · all five training choices');
{
  const old=structuredClone(E.learnset('tumblet'));
  for(const move of E.MOVE_LIST){
    const id=move.id;
    const w=world({learnsets:{tumblet:[{id,lv:1}]}});
    assert.deepEqual(E.learnset('tumblet',w.learnsets),[{id,lv:1}]);
    assert.ok(E.canLearn('tumblet',id,w.learnsets));
    assert.deepEqual(E.suggestMoves('tumblet',10,8,w.learnsets),[id]);
    assert.deepEqual(pet('tumblet',7,{learnsets:w.learnsets}).moves,[{id,pp:move.pp}]);
  }
  const invalid=[null,{id:'gone',lv:1},{id:'sprout_jab',lv:1.4},{id:'petal_flick',lv:6}];
  assert.deepEqual(E.learnset('tumblet',{tumblet:invalid}),old);
  assert.deepEqual(E.learnset('tumblet'),old);
  const custom=[{id:'clover_luck',lv:1},{id:'clover_luck',lv:1},{id:'tendril_lash',lv:1},{id:'pulled_punch',lv:1},{id:'petal_flick',lv:1},{id:'sprout_jab',lv:1}];
  assert.deepEqual(E.suggestMoves('tumblet',5,1,{tumblet:custom}),custom.slice(-4).map(x=>x.id));
  const rec=pet('tumblet',10,{moves:['sprout_jab','tendril_lash','clover_luck','pulled_punch']});
  rec.moves[0].pp=0;rec.moves[1].pp=2;
  assert.equal(E.exchangeMove(rec,'gone',1),false);
  assert.equal(E.exchangeMove(rec,'petal_flick',.5),false);
  assert.equal(E.exchangeMove(rec,'sprout_jab',2),false);
  assert.equal(E.exchangeMove(rec,'petal_flick',0),true);
  assert.equal(E.exchangeMove(rec,'sprout_jab',1),true);assert.equal(rec.moves[1].pp,0);
  const moved=structuredClone(rec);
  assert.equal(E.exchangeMove(moved,'tendril_lash',2),true);assert.equal(moved.moves[2].pp,2);
  E.healRec(rec);
  assert.equal(E.exchangeMove(rec,'tendril_lash',2),true);assert.equal(rec.moves[2].pp,E.MOVES.tendril_lash.pp);
  rec.hp=0;E.gainXp(rec,10000);assert.equal(rec.hp,0);E.evolve(rec,'budroll');assert.equal(rec.hp,0);
}
pass('all 320 custom starter moves, invalid and reordered lessons, saved PP across review, healer reset and fainted evolution');
{
  const project={petGrowth:{levelCap:20,trainerRate:2,curve:.75,species:{tumblet:{trainerRate:3,benchRate:0},deckcrab:{levelCap:15}}},
    learnsets:{tumblet:[{id:'sprout_jab',lv:1}],heximp:[{id:'hotfoot',lv:1}]},
    evolutions:{tumblet:{emberoll:4,budroll:12}}};
  const local={rules:{trainerRate:4,species:{deckcrab:{levelCap:6,trainerRate:1},heximp:{benchRate:1}},evolve:false},
    learnsets:{heximp:[{id:'shade_poke',lv:1}]},evolutions:{tumblet:{budroll:false}}};
  const record=structuredClone([project,local]);
  const plan=world(project,local);
  const team=[pet('tumblet'),pet('deckcrab'),pet('heximp'),pet('deckcrab',5,{item:'training_weights'})];
  const foes=[pet('cometpup',5)];
  const participants=new Set(team.slice(0,2).map(r=>r.uid));
  assert.equal(plan.level('deckcrab',15),6);
  assert.deepEqual(plan.rewards(team,participants,foes,true).map(x=>x.amount),[60,15,60,11]);
  assert.deepEqual(plan.rewards(team,participants,foes,true,true).map(x=>x.amount),[60,15,60,8]);
  assert.equal(team[3].item,'training_weights');
  team[1].hp=0;
  assert.deepEqual(plan.rewards(team,participants,foes,true).map(x=>x.amount),[120,120,23]);
  assert.equal(plan.profile('tumblet').evolution,'off');
  assert.equal(plan.details(team[0]).paths.length,0);
  assert.deepEqual(plan.progress(team[0]).evolutions.tumblet,{emberoll:4,budroll:false});
  assert.equal(plan.learnsets.heximp[0].id,'shade_poke');assert.deepEqual(plan.learnsets.tumblet,project.learnsets.tumblet);
  const idle=world({}, {rules:{benchXp:false,levelCap:99,wildRate:0,evolution:'invalid',curve:'bad',recall:'yes',training:9}});
  assert.deepEqual(idle.rewards(team,participants,foes,false),[]);
  assert.equal(idle.profile('heximp').benchRate,0);assert.equal(idle.profile('heximp').evolution,'auto');
  assert.equal(idle.profile('heximp').curve,1);assert.equal(idle.profile('heximp').recall,false);
  assert.deepEqual([project,local],record);
}
pass('recipient-specific XP, bench, weights, zero gain, caps, legacy switches, local branches and isolated project lessons');
{
  const banked=pet('heximp',4);
  const xp=E.xpNeed(4);banked.xp=xp-2;
  E.gainXp(banked,10,{cap:5});assert.equal(banked.lvl,5);assert.equal(banked.xp,8);
  E.gainXp(banked,99,{cap:4});assert.equal(banked.xp,8);
  E.gainXp(banked,E.xpNeed(5)-8,{cap:6});assert.equal(banked.xp,0);assert.equal(banked.lvl,6);
  const project={noItems:true,species:{heximp:{inverse:true,noItems:false}}};
  const area={inverse:true,noItems:false,species:{heximp:{inverse:false,noItems:true}}};
  assert.equal(E.growthFor(project,null,'heximp').noItems,true);
  assert.equal(E.growthFor(project,null,'heximp').inverse,false);
  assert.equal(E.growthFor(project,area,'heximp').noItems,false);
  assert.equal(E.growthFor(project,area,'heximp').inverse,true);
  const costume=pet('heximp',6,{training:'power'});
  assert.equal(costume.training,'power');
  assert.equal(pet('heximp',6,{training:'gone'}).training,undefined);
  const limited={stats:{might:{limit:2,cost:3}},heroes:{pip:{stats:{might:{limit:0}}}}};
  const open={heroes:{pip:{stats:{might:{limit:null}}}}};
  assert.equal(heroRules(limited,{},'pip').stats.might.limit,0);
  assert.equal(heroRules(limited,open,'pip').stats.might.limit,null);
  assert.equal(heroRules(limited,open,'pip').stats.might.cost,3);
  assert.equal(heroRules(limited,open,'else').stats.might.limit,2);
}
pass('whole-battle challenge inheritance, explicit hero unlimited and zero, inherited costs and training option');
{
  const raw=blankStore(), p=pet('tumblet',7,{uid:'dup'});
  raw.party.push(p,{...pet('heximp'),uid:'dup'});raw.boxes[1].push({...pet('deckcrab'),uid:'dup-2'});
  raw.walkUid='dup';raw.boxes[2].push({...pet('heximp'),uid:null});
  const store=sanitizeStore(structuredClone(raw));addRec(store,pet('digby',8,{uid:'dup'}));
  assert.deepEqual(allRecs(store).map(r=>r.uid),['dup','dup-3','dup-4','dup-2','pet-heximp']);
  assert.equal(walkingPet(store).uid,'dup');store.party[0].hp=0;assert.equal(walkingPet(store).uid,'dup-3');
  store.party[0].hp=1;assert.equal(walkingPet(store).uid,'dup');
  store.hideWalker=true;assert.equal(walkingPet(store),null);
  while(store.party.length<6)addRec(store,pet('deckcrab'));
  assert.deepEqual(nextSpace(store),{where:'box',box:0});
  while(nextSpace(store))assert.ok(addRec(store,pet('heximp')));
  assert.equal(allRecs(store).length,198);assert.equal(addRec(store,p),null);
}
pass('duplicate and missing transfer IDs, fall back from a fainted pin, recover on heal, all 198 storage slots');
{
  const s=blankStore(), petA=pet('heximp'), petB=pet('deckcrab'),petC=pet('tumblet');
  const party=i=>({from:'party',i}), box=(box,i)=>({from:'box',box,i});
  addRec(s,petA);s.walkUid=petA.uid;
  assert.ok(movePet(s,party(0),box(0,23)).error);
  for(const invalid of [null,party(-1),party(1),party(6),box(-1,1),box('7',1),box(7,24),box(8,0)]){
    assert.ok(movePet(s,invalid,party(0)).error);
  }
  addRec(s,petB);addRec(s,petC);
  assert.deepEqual(movePet(s,party(0),box(0,23)),{index:0,unpinned:true});
  assert.equal(walkingPet(s),petB);
  assert.equal(movePet(s,box(0,0),box(7,18)).index,0);
  assert.equal(s.boxes[7][0],petA);
  assert.equal(movePet(s,party(1),box(7,0)).index,0);
  assert.equal(s.party[1],petA);assert.equal(s.boxes[7][0],petC);
  while(nextSpace(s))addRec(s,pet('heximp'));
  const last=s.boxes[0][23];
  movePet(s,box(7,0),box(0,23));
  assert.equal(s.boxes[7][0],last);assert.equal(s.boxes[0][23],petC);
  assert.equal(new Set(allRecs(s)).size,198);
}
pass('last party guard · sparse drop · pinned deposit · cross-box transfer and full-box swap · 198 distinct records');
{
  const store={potion:2,pp_tea:1,revive_bell:1,net:1,treat:2,treat_meadow:2};
  const create=rules=>E.createBattle({seed:11,format:'wild',rules,sides:[
    {party:[pet('heximp'),{...pet('deckcrab'),hp:1},{...pet('digby'),hp:0}],bag:store},
    {party:[pet('tumblet')]}]});
  const s=create({befriend:'easy',seenLine:10});
  assert.ok(E.befriendPreview(s,0,'treat_meadow').favourite);
  assert.ok(E.befriendPreview(s,0,'treat_meadow').gain>E.befriendPreview(s,0,'treat').gain);
  const foe=active(s,1);
  const calm=E.befriendPreview(s,0,'net');foe.status={id:'dozing',turns:2};foe.hp=Math.floor(foe.hp*.75);
  const prediction=E.befriendPreview(s,0,'net');
  assert.ok(prediction.gain>calm.gain*1.5);
  const turn=E.step(s,[{type:'befriend',tool:'net'},E.legalActions(s,1)[0]]);
  const event=turn.events.find(e=>e.t==='befriend');
  assert.equal(event.gain,prediction.gain);assert.equal(event.hearts,prediction.hearts);assert.equal(turn.state.sides[0].bag.net,1);
  for(const rules of [{storageFull:true},{noItems:true},{befriend:'off'}]){
    const st=create(rules);
    assert.equal(E.befriendPreview(st,0,'treat').gain,0);
    assert.ok(!E.legalActions(st,0).some(a=>a.type==='befriend'));
    assert.equal(E.legalActions(st,0).some(a=>a.type==='bag'),!rules.noItems);
  }
  const hero={...pet('tumblet'),item:'racing_stripe',ability:'scout'};
  const rival={...pet('heximp'),item:'prickly_pad'};
  const reserved=E.createBattle({rules:{noItems:true},sides:[{party:[hero,rival]},{party:[rival]}]});
  for(const team of reserved.sides)for(const rec of team.party)assert.equal(rec.item,null);
  assert.equal(hero.item,'racing_stripe');
  assert.deepEqual(E.exportParty(reserved,0).map(r=>r.item),['racing_stripe','prickly_pad']);
  assert.equal(E.exportParty(reserved,1)[0].item,'prickly_pad');
  const exhausted=create({});
  for(const m of active(exhausted).moves)m.pp=0;
  const legal=E.legalActions(exhausted,0);
  assert.deepEqual(legal.filter(a=>a.type==='move'),[{type:'move',index:-1}]);
  assert.deepEqual(legal.filter(a=>a.type==='bag').map(a=>[a.id,a.target]),[['potion',1],['pp_tea',0],['revive_bell',2]]);
}
pass('exact befriending preview with net, sleep and HP, a favourite, full storage, no items, no PP and legal targets');
{
  const fast=E.MOVE_LIST.find(m=>m.damaging && m.pri>0).id;
  const state=(item,first='pulled_punch',counter='clover_luck',ability='scout')=>{
    const opt={ability:'scout',anyAbility:true};
    const one=pet('heximp',35,{...opt,item,moves:[first,'clover_luck',fast]});
    const two=pet('deckcrab',35,{...opt,ability,moves:[counter,'petal_flick']});
    return E.createBattle({seed:428,format:'trainer',sides:[{party:[one]},{party:[two]}]});
  };
  const turn=(s,index=0)=>E.step(s,[{type:'move',index},{type:'move',index:0}]).state;
  function reasons(s,expected){
    const a=active(s),why=a.moves.map((m,i)=>E.moveRestriction(s,a,i));
    assert.deepEqual(why,expected);
    const ids=expected.flatMap((r,i)=>r?[]:[i]);
    assert.deepEqual(E.legalActions(s,0).filter(x=>x.type==='move').map(x=>x.index),ids.length?ids:[-1]);
  }
  for(const item of ['racing_stripe','bold_bandana','thinking_cap']){
    const s=turn(state(item)),name=E.ITEMS[item].name;
    reasons(s,[null,name,name]);
    active(s).moves[0].pp=0;
    reasons(s,['Out of uses',null,null]);
    reasons(turn(s,1),['Out of uses',null,name]);
    const fling=turn(state(item,'spanner_throw'));
    assert.equal(active(fling).item,null);
    assert.equal(active(fling).stay.choiceLock,null);
    reasons(fling,[null,null,null]);
    for(const counter of ['light_fingers','hole_punch','sleight_of_hand','tomb_seal']){
      const s=turn(state(item,'pulled_punch',counter));
      const a=active(s);
      reasons(s,[null,null,null]);
      if(counter==='tomb_seal'){
        assert.ok(a.stay.itemLock>0 && a.item===item);
        a.stay.itemLock=0;
        reasons(s,[null,name,name]);
      }else assert.equal(a.stay.choiceLock,null);
    }
    const mist=turn(state(item));
    active(mist,1).stay.abilityOverride='butterfingers_field';
    reasons(mist,[null,null,null]);
    active(mist,1).stay.abilityOverride=null;
    reasons(mist,[null,name,name]);
  }
  const s=state('chunky_vest'),a=active(s);
  reasons(s,[null,'Chunky Vest',null]);
  a.stay.itemLock=2;a.status={id:'chilled'};
  reasons(s,[null,null,'Chilled']);
  a.stay.seals.pulled_punch=1;a.vol.rattled={turns:2};
  reasons(s,['Sealed','Rattled','Chilled']);
  const recoil=E.step(s,[{type:'move',index:-1},{type:'move',index:0}]);
  const hit=recoil.events.find(e=>e.t==='damage'&&e.side===0&&e.src==='recoil');
  assert.equal(hit?.amount,E.desperateRecoil(a));
  assert.equal(hit.amount,Math.floor(a.maxHp/4));
  a.status=null;a.stay.seals={};a.stay.encore={move:'pulled_punch'};
  reasons(s,[null,'Encore','Encore']);
  a.stay.charging={move:'pulled_punch',mi:0};a.moves[0].pp=0;
  reasons(s,[null,'Charging','Charging']);
}
pass('legal move explanations, three lock items, reselect after zero PP, fling, knock, theft, swap, item seal, field, Encore, charge, all-blocked fallback and actual recoil');
{
  const left={pos:new Vector3(),yaw:0}, right={pos:new Vector3(3,0,0),yaw:0};
  const support=x=>x<1.5?left:right;
  const floor=x=>({collider:{owner:support(x)},y:support(x).pos.y});
  const trail=makeTrail({world:{groundAt:floor},worldRef:{gravity:{groundAt:(frame,p)=>({y:p.clone().applyQuaternion(frame.q.clone().invert()).y-.7}),standBlocker:()=>false}}});
  const p={pos:new Vector3(),grounded:true,groundCollider:{owner:left}},m=new Group();
  const tick=n=>{for(let i=0;i<n;i++)trail.follow(p,m,1/60)};
  const step=()=>trail.walked('p',p,{x:1,z:0},1/60);
  let steps=step();
  for(let i=0;i<120;i++){p.pos.x+=.08;left.pos.x+=.08;steps+=step()}
  assert.equal(steps,0);p.pos.z+=25;assert.equal(step(),0);
  for(let i=0;i<32;i++){p.pos.z-=.1;steps+=step()}
  assert.equal(steps,3);
  p.grounded=false;
  for(let i=0;i<30;i++){p.pos.y+=.1;steps+=step()}
  assert.equal(steps,3);
  p.pos.set(0,0,0);left.pos.set(0,0,0);p.grounded=true;
  tick(3);assert.ok(m.visible);
  const resting=m.position.clone();
  for(let i=0;i<90;i++){p.pos.y+=.02;left.pos.y+=.02;tick(1)}
  assert.ok(Math.abs(m.position.y-p.pos.y)<1e-6);
  assert.ok(Math.abs(m.position.x-resting.x)<1e-6);
  for(let i=0;i<65;i++){p.pos.x+=.05;p.groundCollider.owner=support(p.pos.x);p.pos.y=p.groundCollider.owner.pos.y;tick(1)}
  tick(80);assert.ok(m.position.x>1.5 && m.position.y<.01);
  right.pos.y+=.5;p.pos.y+=.5;tick(1);assert.ok(Math.abs(m.position.y-.5)<.01);
  p.pos.set(80,.5,0);tick(2);assert.ok(m.visible && m.position.distanceTo(p.pos)<1.7);
  trail.reset();p.gravityFrame={q:new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2)};
  tick(4);
  const axis=new Vector3(0,1,0).applyQuaternion(m.quaternion);
  assert.ok(axis.x<-.99 && Math.abs(m.position.x-p.pos.x)<.01);
  trail.reset();p.grounded=false;tick(3);assert.ok(!m.visible);p.grounded=true;tick(20);assert.ok(m.visible);
  trail.reset();delete p.gravityFrame;p.groundCollider={owner:right};tick(3);
  p.grounded=false;
  for(let i=0;i<30;i++){p.pos.x+=.09;p.pos.y=.5+1.4*Math.sin(i*Math.PI/30);tick(1)}
  p.pos.y=.5;p.grounded=true;tick(15);
  assert.ok(m.visible);assert.ok(Math.abs(m.position.y-p.pos.y)<.01,'landing has no old airborne waypoint');
  m.userData.pet={rig:{bob:new Group(),wings:[{}]}};
  for(let i=0;i<35;i++){p.pos.x+=.07;tick(1)}
  let maxTilt=0;
  for(let i=0;i<40;i++){p.pos.z+=.07;tick(1);maxTilt=Math.max(maxTilt,Math.abs(m.userData.pet.rig.bob.rotation.z))}
  assert.ok(maxTilt>.02 && maxTilt<=.34);tick(90);
  assert.ok(Math.abs(m.userData.pet.rig.bob.rotation.z)<.005);
}
pass('scripted adjacent lifts, teleport, tilted local up and delayed safe arrival after an interrupted trail');
