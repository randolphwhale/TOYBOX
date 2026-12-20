// Encounter Grass editor and play share this resolver. The pure pass covers
// text import, odds, condition changes and cache boundaries. The second pass
// boots real Worlds, the signal bus, controllers, combat and ordinary parts.
import assert from 'node:assert/strict';
import {SPECIES_LIST} from '../../src/kits/battle/data/species.js';
import {Signals} from '../../src/play/Signals.js';
import {createClock,phaseOf} from '../../src/systems/clock.js';
import {calendarInfo,civilDay} from '../../src/systems/calendar.js';
import {WEATHER_KINDS} from '../../src/systems/weather.js';
import {encounterPlan,encounterSky,parseRange,parseTable,previewFor,scheduleRows,speciesLookup} from '../../src/kits/battle/world/encounters.js';

const pass=label=>console.log('PASS',label);
const engine={SPECIES_LIST},B={engine,speciesFor:speciesLookup(engine)};
const start={source:'story',date:'2026-09-04',start:18};
const clock={hours:18,phase:'dusk',calendar:calendarInfo(civilDay(start.date),start)};
const grass={pets:'Tumblet 3, Heximp 1',levels:'4-6',schedule:'dusk > multiply > Heximp 3; rain > add > Deckcrab 2',encounterOrder:'listed'};
const props=structuredClone(grass);
const weights=r=>r.table.map(e=>e.weight);
const species=r=>r.table.map(e=>e.species);
const preview=(data,kind='rain',inputs)=>previewFor(B,data,clock,kind,inputs);
const rainy=preview(grass);
assert.deepEqual(rainy.odds,['Tumblet 37.5%','Heximp 37.5%','Deckcrab 25%']);
assert.deepEqual(rainy.applied,['dusk','rain']);
assert.deepEqual(grass,props);
assert.deepEqual(weights(preview(grass,'clear')),[3,3]);
assert.deepEqual(preview({...grass,schedule:grass.schedule+'; rain > add > Heximp 2 9-11'}).odds,
  ['Tumblet 30%','Heximp 50%','Deckcrab 20%']);
pass('rainy dusk, duplicate ranges combined by species and unchanged source');

const ordered={...grass,schedule:'rain > add > Deckcrab 2; dusk > replace 6 > Heximp 1; dusk > replace 6 > Digby 5; rain > multiply > Digby 2'};
assert.deepEqual(species(preview(ordered)),['digby']);
assert.deepEqual(weights(preview(ordered)),[10]);
const priority=preview({...ordered,encounterOrder:undefined});
assert.deepEqual(species(priority),['heximp','deckcrab']);
assert.match(priority.warnings[0],/Tied replacements/);
assert.equal(priority.skipped.find(e=>e.index===3).reason,'another replacement won');
assert.deepEqual(species(preview({...ordered,encounterOrder:'priority',during:'rain',change:'replace 7',visitors:'Tumblet'})),['tumblet','deckcrab']);
const closed=preview({...grass,schedule:'dusk > close; rain > add > Deckcrab 2'});
assert.ok(closed.closed&&!closed.table.length&&!closed.warnings.length);
assert.equal(closed.skipped[0].reason,'after Close');
const empty=preview({...grass,schedule:'dusk > remove > Heximp, Tumblet'});
assert.ok(!empty.closed&&!empty.table.length&&empty.warnings.some(w=>w.includes('no encounters')));
assert.deepEqual(scheduleRows(' dusk > replace -2 > Digby 4;  rain > close')[0],
  {when:'dusk',mode:'replace',priority:'-2',pets:'Digby 4',extra:[],line:' dusk > replace -2 > Digby 4'});
pass('ordered actions, legacy highest priority and ties, intentional close versus accidental empty list');

const weird=preview({type:'bloom',levels:'4-8',pets:'constructor, __proto__, unknown',schedule:'dusk > bad > Digby; rain > replace > Missing; blustery > close; > close'});
assert.ok(weird.table.length);
assert.deepEqual(species(weird),species(preview({type:'bloom',levels:'4-8'})));
for(const word of ['base list','Unknown pet','Unknown change','Unknown condition','Add a condition'])assert.ok(weird.warnings.some(w=>w.includes(word)),word);
const many=preview({pets:'Deckcrab',schedule:[...Array(60).fill('snow > close'),'rain > close'].join(';')});
assert.ok(!many.closed&&many.warnings.some(w=>w.includes('60')));
assert.deepEqual(parseRange('99-0'),[1,50]);
const rows=parseTable(B,'Tumblet 2.5 11-4, Heximp 2 Lv 77, Digby Lv. 8, Deckcrab 0');
assert.deepEqual(rows.map(r=>[r.weight,r.lvMin,r.lvMax]),[[2.5,4,11],[2,50,50],[10,8,8],[.1,3,6]]);
for(const sp of SPECIES_LIST){
  assert.equal(B.speciesFor(sp.name),sp);
  assert.equal(B.speciesFor(sp.id),sp);
  const [r]=parseTable(B,sp.name+' 3 4-8');
  assert.deepEqual(r,{species:sp.id,weight:3,lvMin:4,lvMax:8});
}
pass('legacy type fallback, bounded input, malformed entries and all '+SPECIES_LIST.length+' species names');

const enabled=new Set();
const inputs={getSignal:k=>enabled.has('s'+k),getFlag:k=>enabled.has('f'+k)};
const plan=encounterPlan(B,{...grass,schedule:'signal:Gate !flag:GotKey > replace > Deckcrab; flag:GotKey > close; 17:00-19:30 > multiply > Deckcrab 2'});
const sim={...clock};
const read=()=>plan.read(sim,'rain',inputs);
const before=read();
for(let t=0;t<3600;t++){sim.hours=18+t/3600;assert.equal(read(),before)}
enabled.add('sgate');assert.equal(read(),before);
enabled.add('sGate');const opened=read();
assert.notEqual(opened,before);assert.deepEqual(weights(opened),[20]);
sim.hours=19.5;assert.deepEqual(weights(read()),[10]);
enabled.add('fGotKey');assert.ok(read().closed);
enabled.delete('sGate');const stillClosed=read();
assert.ok(stillClosed.closed);
enabled.clear();assert.deepEqual(read().table,before.table);
const untouched=encounterPlan(B,{pets:'Tumblet 1, Digby 3'});
const original=untouched.read();
for(const kind of WEATHER_KINDS)assert.equal(untouched.read(clock,kind,inputs),original);
pass('3,600 stable reads, unrelated channels, case-sensitive switches, flags, half-open hour edges and unscheduled weights');

const lines=new Signals();lines.set('nightBoat',true);
const now=createClock({settings:{calendar:{...start,date:'2028-12-31',start:23.5}},signals:lines});
assert.ok(now.calendar.matches('signal:nightBoat !signal:nightboat'));
const across=encounterPlan(B,{pets:'Tumblet',schedule:'12-20..01-06 18:00-06:00 winter > replace > Digby; first mon > add > Heximp'});
assert.deepEqual(species(across.read(now)),['digby']);
now.calendar.advance(2);assert.deepEqual(species(across.read(now)),['digby','heximp']);
now.set(6);assert.deepEqual(species(across.read(now)),['tumblet','heximp']);
now.calendar.setDate('2029-01-07');now.set(19);assert.deepEqual(species(across.read(now)),['tumblet']);
const season=encounterPlan(B,{pets:'Tumblet',schedule:'spring > close'});
assert.ok(!season.read(now).closed);now.calendar.setSeason('spring');assert.ok(season.read(now).closed);
now.calendar.setSeason('auto');assert.ok(!season.read(now).closed);
now.dispose();
pass('story calendar, year rollover, first Monday, overnight and season override/release');

for(const kind of WEATHER_KINDS){
  const p=encounterPlan(B,{pets:'Tumblet',schedule:kind+' > replace > Deckcrab'});
  for(const current of WEATHER_KINDS){
    assert.deepEqual(species(p.read(clock,current)),[current===kind?'deckcrab':'tumblet']);
  }
}
assert.deepEqual(WEATHER_KINDS.map(encounterSky),[null,'downpour','whiteout',null,null,'downpour']);
assert.deepEqual(['sand','sun','heat','constructor'].map(encounterSky),['duststorm','heatwave','heatwave',null]);
const byPhase=encounterPlan(B,{pets:'Tumblet',schedule:'dusk rain | night storm > add > Heximp'});
for(let i=0;i<1440;i++){
  const hours=i/60;
  const expected=i>=17*60&&i<19.5*60;
  assert.equal(byPhase.read({hours,phase:phaseOf(hours)},'rain').table.length,expected?2:1);
}
pass('all six weather filters and starting skies plus a full day at one-minute intervals');
const {readFileSync,writeFileSync}=await import('node:fs');
const {signalOrchard}=await import('./fixtures/pets47/orchard.mjs');
const {levelEnvelope,exportFile,readShare}=await import('../../src/core/share/index.js');
const fixture=new URL('../../docs/qa/release/build47/pets/signal-orchard.level.toybox',import.meta.url);
if(process.argv.includes('--export')){
  const file=await exportFile(levelEnvelope(signalOrchard(),{author:'Toybox'}));
  writeFileSync(fixture,file.text);
}
const shared=await readShare(readFileSync(fixture));
assert.deepEqual(shared.warnings,[]);assert.deepEqual(shared.unknown,{});
assert.equal(shared.kind,'level');assert.equal(shared.level.parts.length,signalOrchard().parts.length);
assert.equal(shared.level.parts.find(p=>p.type==='bt_zone').props.encounterOrder,'listed');
pass('Signal Orchard reopened from its standalone '+shared.level.parts.length+'-piece file');
if(process.argv.includes('--pure'))process.exit(0);

const {engine:init,heavySlot,makeWorld,setInput,stubInput}=await import('./lib.mjs');
heavySlot('pets47-habitat');
const E=await init();await E.registry.ensureAll();
const {ensureKits}=await import('../../src/kits/load.js');
await ensureKits(['battle']);
const {LevelStore}=await import('../../src/core/LevelStore.js');
const part=(id,type,x,z,props={},scale=[1,1,1],y=1)=>({id,type,pos:[x,y,z],props,scale,rot:0,yaw:0});
const slab=(parts,ext={},settings={})=>({version:1,name:'Wildflower bank',ext,settings:{seed:'bank',calendar:start,...settings},
  parts:[part('foot','start',-16,15),part('bank','ground_slab',0,0,{},[5,1,5],0),...parts]});
const errors=[],reportError=console.error;
console.error=(...args)=>{errors.push(args.join(' '));reportError(...args)};
const tick=(w,n=1)=>{for(let i=0;i<n;i++)w.update(1/60)};
const by=(w,id)=>w.entities.find(e=>e.part?.id===id);
const on=(w,e,value)=>w.setEntityActive(e,value,{fx:false});
const teleport=(w,x,z,frames=12,y=1.04)=>{w.ctx.player.teleport([x,y,z]);tick(w,frames)};
async function check(label,level,go){
  if(level.name==='Wildflower bank')level.name+=' · '+label.slice(0,20);
  const validated=LevelStore.validate(level);
  assert.equal(validated.errors.length,0,validated.errors.join('; '));
  const w=await makeWorld(validated.level);
  setInput(w,stubInput());
  try{
    tick(w,60);
    await go(w,w.ctx,w.ctx.battle);
    assert.deepEqual(errors,[]);pass(label);
  }finally{w.dispose()}
}
const catchFirst=(s,legal)=>legal.find(a=>a.type==='befriend'&&a.tool==='golden');
async function finish(b){
  for(let i=0;i<1600&&b.active;i++)await Promise.resolve();
  assert.ok(!b.active,'battle should finish');
}

await check('two real Weather Zones, out-of-order exits, spells, switches, forecast changes, disabling and restoring controllers',
  slab([
    part('mist','weather_zone',-2,0,{kind:'fog'}),
    part('snow','weather_zone',2,0,{kind:'snow'}),
    part('button','weather_machine',10,5,{channel:'A',onKind:'rain',offKind:'level'}),
    part('fan','fog_machine',10,9,{channel:'F',global:true}),
    part('grass','bt_zone',-11,0,{style:'hidden',pets:'Digby',rate:0,schedule:'fog > replace > Tumblet; rain > replace > Deckcrab; snow > replace > Heximp'}),
  ]),async(w,c)=>{
    const sky=c.weather,zone=by(w,'grass');
    const expect=(kind,id)=>{
      tick(w,2);
      assert.equal(sky.kind,kind);assert.deepEqual(species(zone.ctl),[id]);
    };
    expect('clear','digby');
    teleport(w,-4,0);expect('fog','tumblet');
    teleport(w,0,0);expect('snow','heximp');
    teleport(w,4,0,18);expect('snow','heximp');
    assert.equal(sky._stack.length,1);
    c.signals.set('A',true);expect('snow','heximp');
    const spell=sky.push('fog',{intensity:.6});expect('fog','tumblet');
    on(w,by(w,'snow'),false);expect('fog','tumblet');
    sky.pop(spell);expect('rain','deckcrab');
    sky.set('wind');expect('rain','deckcrab');
    on(w,by(w,'button'),false);expect('wind','digby');
    c.signals.set('A',false);c.signals.set('A',true);expect('wind','digby');
    on(w,by(w,'button'),true);expect('rain','deckcrab');
    c.signals.set('A',false);expect('wind','digby');
    on(w,by(w,'snow'),true);tick(w,5);expect('snow','heximp');
    teleport(w,-10,10,16);expect('wind','digby');
    c.signals.set('F',true);expect('fog','tumblet');
    on(w,by(w,'fan'),false);expect('wind','digby');
    on(w,by(w,'fan'),true);expect('fog','tumblet');
    c.signals.set('F',false);expect('wind','digby');
    assert.equal(sky._stack.length,0);
  });

await check('two intersecting Blizzard Zones keep the second wind and restore ambient warmth on vanish',
  slab([part('blizzard1','frost_blizzard_zone',-3,0,{wind:3}),part('blizzard2','frost_blizzard_zone',3,0,{wind:10})],
    {},{weather:{kind:'rain',intensity:.7,windDir:90,windSpeed:2,cold:false}}),async(w,c)=>{
    const wx=c.weather;
    teleport(w,-5,0);assert.ok(wx.cold&&wx.snowing);assert.equal(wx.windSpeed,3);
    teleport(w,0,0);assert.equal(wx.windSpeed,10);
    teleport(w,5,0);assert.ok(wx.cold&&wx.snowing);assert.equal(wx.windSpeed,10);
    on(w,by(w,'blizzard2'),false);
    assert.deepEqual([wx.kind,wx.cold,wx.windSpeed,wx.windDir],['rain',false,2,90]);
    on(w,by(w,'blizzard2'),true);tick(w,3);assert.ok(wx.cold&&wx.snowing);
    teleport(w,13,0);assert.deepEqual([wx.kind,wx.cold,wx.windSpeed,wx.windDir],['rain',false,2,90]);
  });

const modes=[
  part('meadow','bt_zone',0,0,{name:'Bank',style:'roaming',pets:'Tumblet 1 3-3',density:1,
    schedule:'signal:Gate > close; rain > replace > Deckcrab; flag:After > replace 2 > Heximp'}),
  part('rustle','bt_zone',8,1,{style:'rustle',pets:'Digby',density:1,schedule:'signal:Gate > close'}),
  part('none','bt_zone',-12,0,{style:'rustle',pets:'Heximp',density:0}),
  part('ring','bt_static',6,-4,{species:'Deckcrab',level:3,respawn:'always'}),
  part('pick','bt_starter',-5,-4,{pet1:'Tumblet',pet2:'Deckcrab',pet3:'Heximp'}),
  part('arena','bt_arena',13,2),
];
await check('visible identity across dusk, rain and closure, sleeping contact, true zero rustles, vanish and return',
  slab(modes),async(w,c,b)=>{
    const z=by(w,'meadow'),roam=z.ctl.roamers[0],startPos=roam.pos.clone();
    const shake=by(w,'rustle'),r=shake.ctl.rustles[0];
    assert.ok(roam.m.visible&&r.g.visible);
    assert.equal(roam.w.species,'tumblet');
    b.givePet('deckcrab',10);b.store.tools.golden=3;
    c.clock.calendar.setHour(22);c.weather.set('rain');tick(w);
    assert.deepEqual(species(z.ctl),['deckcrab']);
    c.rules.flags.set('After');tick(w);assert.deepEqual(species(z.ctl),['heximp']);
    c.rules.flags.set('After',false);
    assert.equal(z.ctl.roamers[0],roam);
    const ring=by(w,'ring'),starter=by(w,'pick');
    const scene=c.scene||c.root;
    const preview=scene.children.filter(m=>m.userData?.pet&&m!==roam.m&&m!==ring.pet.m&&m.name!=='battle-companion');
    assert.equal(preview.length,3);
    for(const e of [z,shake,starter,ring])on(w,e,false);
    for(const m of [roam.m,r.g,...preview,ring.pet.m])assert.ok(!m.visible);
    for(const e of [z,shake,starter,ring])on(w,e,true);
    for(const m of [roam.m,r.g,...preview,ring.pet.m])assert.ok(m.visible);
    c.signals.set('Gate',true);tick(w);
    assert.ok(z.ctl.closed&&!z.zoneTable.length);
    assert.equal(shake.ctl.rustles.length,0);assert.ok(!r.g.parent);
    z.ctl.cool=0;
    const sleepAt=roam.pos.clone();
    teleport(w,roam.pos.x,roam.pos.z,180);
    assert.ok(!b.active&&roam.pos.equals(sleepAt)&&roam.m.userData.pet.rig.lids.visible);
    assert.equal(by(w,'none').ctl.rustles.length,0);
    c.signals.set('Gate',false);tick(w);
    assert.ok(!z.ctl.closed&&z.ctl.cool>.5&&!b.active);
    assert.deepEqual(species(z.ctl),['deckcrab']);
    assert.equal(z.ctl.roamers[0],roam);
    assert.equal(roam.w.species,'tumblet');
    assert.ok(roam.pos.distanceToSquared(startPos)<20);
    on(w,by(w,'arena'),false);
    b.autoPick=catchFirst;
    z.ctl.cool=0;
    c.player.pos.copy(roam.pos);tick(w);
    assert.ok(b.active);
    assert.equal(b.current.spec.wild.species,'tumblet');
    assert.equal(b.current.spec.foeParty[0].lvl,3);
    assert.deepEqual(b.current.state.field.sky,{id:'downpour',turns:3});
    assert.ok(b.stage.center.distanceTo(roam.pos)<4,'a hidden battle pad must not pull the camera away');
    assert.ok(!roam.m.visible);
    on(w,ring,false);on(w,starter,false);on(w,z,false);
    c.weather.set('snow');c.clock.calendar.setHour(12);
    assert.deepEqual(b.current.state.field.sky,{id:'downpour',turns:3});
    await finish(b);
    assert.equal(b.store.party[1].species,'tumblet');assert.equal(b.store.tools.golden,2);
    assert.ok(!roam.m.parent&&z.ctl.roamers.length===0);
    assert.ok(!ring.pet.m.visible&&preview.every(m=>!m.visible));
    on(w,ring,true);on(w,starter,true);
    assert.ok(ring.pet.m.visible&&preview.every(m=>m.visible));
    on(w,z,true);assert.deepEqual(species(z.ctl),['tumblet']);
    const task=ring.use();
    assert.ok(b.active);on(w,ring,false);
    const result=await task;
    assert.equal(result.outcome,'befriend');
    assert.ok(!ring.pet.m.visible,'inactive legend must stay hidden after its own battle');
    on(w,ring,true);assert.ok(ring.pet.m.visible);
    const saved=by(w,'meadow').ctl;
    w.ctx.despawn(z);tick(w,2);
    assert.ok(!b.reg.zone.has(z)&&saved.disposed);
  });

await check('hidden distance resets on close, step reads live rule flag, switch, snow and species cap, battle keeps the starting field',
  slab([part('path','bt_zone',0,0,{style:'hidden',rate:100,pets:'Heximp 1 3-5',
    schedule:'signal:halt > close; flag:guest signal:gate snow > replace > Deckcrab 1 30-35'})],
    {battle:{rules:{species:{deckcrab:{levelCap:9}}}}}),async(w,c,b)=>{
    b.givePet('tumblet',12);b.store.tools.golden=2;b.autoPick=catchFirst;
    const path=by(w,'path'),ctl=path.ctl;
    teleport(w,0,0);
    ctl.walked=7.99;ctl.cool=0;
    c.signals.set('halt',true);c.player.pos.x+=.25;tick(w);
    assert.ok(ctl.closed&&ctl.walked===0&&ctl.last===null&&!b.active);
    c.signals.set('halt',false);tick(w);
    assert.deepEqual(species(ctl),['heximp']);
    c.rules.flags.set('guest');c.signals.set('gate',true);
    ctl.walked=7.99;
    c.weather.set('snow');c.player.pos.x+=.25;tick(w);
    assert.ok(b.active);assert.deepEqual(species(ctl),['deckcrab']);
    assert.equal(b.current.spec.foeParty[0].lvl,9);
    assert.deepEqual(b.current.state.field.sky,{id:'whiteout',turns:3});
    c.weather.set('rain');c.rules.flags.set('guest',false);c.signals.set('halt',true);
    assert.deepEqual(b.current.state.field.sky,{id:'whiteout',turns:3});
    await finish(b);tick(w);
    assert.ok(ctl.closed);
    assert.equal(b.store.party[1].species,'deckcrab');assert.equal(b.store.party[1].lvl,9);
    assert.equal(b.store.tools.golden,1);
  });

await check('Signal Orchard from disk, pedestal, two physical floor switches, 8 m hidden encounter, Golden Treat and flag clear',
  shared.level,async(w,c,b)=>{
    const find=type=>w.entities.find(e=>e.part?.type===type);
    const z=find('bt_zone');
    assert.equal(c.clock.phase,'dusk');
    await find('bt_starter').use();
    assert.equal(b.store.party[0].species,'tumblet');
    assert.deepEqual(weights(z.ctl),[3,3]);
    teleport(w,5,3,42,1.9);assert.ok(c.signals.get('B')&&z.ctl.closed);
    teleport(w,-5,3,42,1.9);assert.ok(c.signals.get('A')&&c.weather.kind==='rain');
    assert.deepEqual(species(z.ctl),['deckcrab']);
    b.autoPick=catchFirst;
    teleport(w,0,-1.2,3);
    for(let i=0;i<48&&!b.active;i++){c.player.pos.z-=.22;tick(w)}
    assert.ok(b.active);assert.equal(b.current.spec.wild.species,'deckcrab');
    await finish(b);tick(w,5);
    assert.equal(b.store.tools.golden,11);
    assert.equal(b.store.party[1].species,'deckcrab');
    assert.ok(c.rules.flags.get('orchard_crab')&&c.game.finished);
  });
console.error=reportError;assert.deepEqual(errors,[]);
console.log('PASS Encounter Grass, independent weather and external controls');
