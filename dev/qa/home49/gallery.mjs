// A short editable street for judging Home at the normal gameplay distance.
// Export, import, run and photograph the *same* course, including the HUD.
// --no-browser does registration, file round trip and game-world occupancy.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {puppeteer,opt,flag} from '../lib.mjs';
import {pt,sim,registry} from './world.mjs';
const {levelEnvelope,exportFile,readShare}=await import('../../../src/core/share/index.js');
const out=resolve(opt('out','../gallery')),file=resolve(opt('file','../Toybox-Builder.html'));
mkdirSync(out,{recursive:true});
const parts=[],rooms=[];
function place(type,pos,props={},yaw=0,scale=1){
  assert(registry.getDef(type),'No definition for '+type);
  parts.push(pt('lane'+parts.length,type,pos,props,yaw,scale));
}
function room(x,name,style,wall,floor,rows){
  const index=rooms.length;
  rooms.push({x,name,n:rows.length});
  place('home_house_'+style,[x,1,0],{name,style,wall:'wall_cream',wall_back:'wall_'+wall,
    floor:'floor_'+floor,layout:'empty',furniture:'free',glazing:'clear',doorLeaf:'swing',
    independent:true,$homeId:'lane-'+index});
  for(const [id,u,z,y=0,yaw=0,s=1,props={}] of rows){
    place('home_f_'+id,[+(x+u).toFixed(3),+(1.2+y).toFixed(3),z],props,yaw,s);
  }
  place('signpost',[x-2.76,1,4.8],{title:name,text:'Visit the other houses along the path.'});
  for(const side of [-1,1]){
    place('flowers',[x+side*3.58,1,3.86]);
    place('bush',[x+side*4.02,1,4.7]);
  }
  for(const z of [4,6,8])place('block',[x,.06,z],{pattern:'stone',color:'#e7cb9f'});
  place('tree',[x+5,1,1.5],{},0,.98);
}
place('ground_slab',[0,0,3],{},0,[8,1,5]);
place('start',[0,1.09,8],{},180);
room(-20,'Leaf and Letter','glass','clover','pine',[
  ['clover_wardrobe',-3.12,-2.26],['clover_shelf',-1.91,-2.51],['clover_tlamp',-1.91,-2.51,1.8],
  ['clover_desk',-.6,-2.33],['clover_music',-.6,-2.33,.78,0,1,{speaker:'local'}],
  ['clover_chair',-.6,-1.54,0,172],['clover_clock',.34,-2.76,1.79],
  ['clover_art',-.61,-2.76,1.72],['spring_sprout',1.44,-2.38],
  ['clover_plant',2.57,-2.34],['spring_flowers_lamp',3.34,-2.14],
  ['clover_rug',1.96,-.39,.005,0,1.32],['clover_sofa',2.98,-.35,0,-90],
  ['everyday_cat_pet',1.92,-.72],['everyday_book_shelf',-3.17,-.37,0,90],
  ['clover_side',-3.21,.86],['base_toaster',-3.21,.86,.6,90],
  ['spring_bug_lamp',-2.05,.56]
]);
room(-10,'Midnight Tea','cap','manor','walnut',[
  ['gloom_ghost_armoire',-3.04,-2.23],['gloom_jack_lamp',-1.84,-2.3],
  ['ember_stove',-.93,-2.35],['manor_portrait',0,-2.76,1.24],
  ['ember_secretcase',1.24,-2.43],['gloom_raven_perch',2.38,-2.24],
  ['manor_lamp',3.17,-2.28],['manor_clock',-.92,-2.76,1.49],
  ['gloom_coffin_bed',-2.93,-.24],['gloom_bat_rug',-1.11,-.44,.005],
  ['manor_rug',2.11,-.17,.004,0,1.24],['gloom_crystal_ball_table',2.05,-.18],
  ['manor_chair',2.91,-.2,0,-90],['manor_chair',2.07,.7,0,180],
  ['autumn_fox_lamp',-1.77,.9]
]);
room(0,'After School','brick','tinytown','checker',[
  ['stomp_bus_bed',-2.86,-1.43],['stomp_traffic_light_lamp',-1.66,-2.22],
  ['stomp_monorail_shelf',-.32,-2.48],['tinytown_music',-.32,-2.48,1.28],
  ['tinytown_clock',-.36,-2.76,1.99],['tinytown_art',-1.31,-2.76,1.94],
  ['tinytown_wardrobe',1.48,-2.27],['bigtop_carousel',2.97,-1.82],
  ['base_rocking_horse',-1.46,-.53,0,-28],['base_blocks',-2.9,.55],
  ['stomp_manhole_rug',-.06,-.27,.004],['tinytown_rug',2.19,.16,.004,0,1.32],
  ['stomp_city_model_table',2.25,-.25],['stomp_kaiju_plush',1.68,.82,0,-18],
  ['tinytown_chest',-1.82,1.35]
]);
room(10,'Last Train','coast','neon','neon',[
  ['volt_capsule_bed',-2.99,-1.45],['neon_lamp',-1.97,-2.18],
  ['volt_turntable_deck',-.79,-2.3],['volt_skate_rack',-.76,-2.6,1.23],
  ['volt_vending_buddy',.69,-2.21],['neon_clock',1.82,-2.76,1.97,0,1.75],
  ['neon_sofa',2.37,-2.07],['neon_discofloor',.28,-.6,.004],
  ['odd_saucer',-1.84,.49],['neon_plant',3.27,-.92],
  ['base_game_table',2.61,.08,0,0,1,{cabinet:'Beat Tapper'}],['neon_chair',2.65,1.19,0,180],
  ['base_disco_ball',.05,-.56,2.3]
]);
room(20,'Market Day','patio','gingham','oak',[
  ['summer_lemon',-2.6,-1.97],['village_honey_cart',-.46,-1.99],
  ['village_rack',1.46,-2.26],['autumn_pumpkin',2.98,-2.26],
  ['autumn_leaf_sign',2.43,-2.67,1.59],['summer_parasol_bench',-3.02,.05,0,90],
  ['autumn_apple_lamp',-1.68,-.42],['village_pretzel_shelf',2.91,-.74,0,-90],
  ['winter_penguin_toy',2.91,-.74,1.65],['village_pie',1.58,-.18],
  ['village_loaf',2.94,.79],['everyday_dog_pet',-2.9,1.76]
]);
for(let x=-24;x<=24;x+=2){
  if(x%10)place('block',[x,.06,8],{pattern:'stone',color:'#e7cb9f'});
  if(x%10===0)place('home_f_base_lamp_post',[x+1.3,1,6.26]);
}
for(const [i,id] of ['trampoline','slide','swing_set','ball_pit','sandbox'].entries()){
  place('home_f_base_'+id,[(i-2)*2.25,1,11.54],{},180);
}
for(const x of [-9,-6,6,9]){
  place('tree',[x,1,12.4]);place('flowers',[x-.7,1,10.8]);
}
// Across the path are standalone, operable examples. Leave clear space
// behind the gold book and at the foot of the slide.
for(const [x,id,opts] of [
  [-18,'base_rocking_horse',{rideTime:5,rideDone:'R'}],
  [-12,'bigtop_carousel',{rideTime:5,rideDone:'C'}],
  [10,'ember_secretcase',{homeOutput:'D'}],
  [15,'studio_foldbed',{homeOutput:'B'}],
  [20,'tinytown_playmat',{targetSignal:'T'}],
]){
  place('home_f_'+id,[x,1,16.7],opts,180);
  place('flowers',[x+1.9,1,16.54]);place('flowers',[x-1.9,1,16.3]);
  for(const z of [10.1,12.1,14.1])place('block',[x,.034,z],{pattern:'stone',color:'#f6d499'});
  place('home_f_base_lamp_post',[x+1.64,1,13.24]);
}
for(const side of [-1,1]){
  place('block',[10+side*1.61,1,16.7],{pattern:'brick',color:'#a97952'},0,[1,1.1,.31]);
  place('flowers',[10+side*1.6,3.2,16.7]);
  place('tree',[-15+side*5,1,20.1],{},0,.86);
}
place('coin',[10,1.42,18.27]);
const source={name:'Lantern Lane',version:1,franchise:'meadow',parts,settings:{killY:-30,sky:'day'}};
const saved=await exportFile(levelEnvelope(source));
const {level,warnings,unknown}=await readShare(saved.text);
assert.deepEqual(unknown,{});assert.deepEqual(warnings,[]);
assert.equal(level.parts.length,parts.length);
writeFileSync(resolve(out,'Lantern-Lane.level.toybox'),saved.text);
function stats(H){
  return H.decor.zones().map(z=>({name:z.ent.part.props.name,n:z.live.length}));
}
const {H,done}=await sim(level);
console.log('Saved and reopened',parts.length,'parts.',stats(H));
for(const room of rooms)assert.equal(stats(H).find(z=>z.name===room.name)?.n,room.n,room.name);
done();
if(flag('no-browser'))process.exit(0);
const P=await puppeteer(),errors=[];
const b=await P.launch({headless:'shell',protocolTimeout:480000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const pg=await b.newPage();pg.setDefaultTimeout(300000);
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
  await pg.setOfflineMode(true);await pg.setViewport({width:1200,height:800});
  await pg.goto(pathToFileURL(file).href+'?notitle');
  await pg.waitForFunction(()=>window.app?.editor,{polling:100});
  await pg.keyboard.press('Escape');
  const loaded=await pg.evaluate(async level=>{
    app.renderer.setAnimationLoop(null);
    await app.loadPlay();
    await app.editor.registry.ensureFor(level);
    app.enterPlay({level});
    const w=app.world,H=w.ctx.kits.home;
    window.step=(n=1)=>{
      for(let i=0;i<n;i++){
        w.update(1/60);app.hud.update(1/60);app.particles.update(1/60);
      }
      app.env.update(1/60,w.player.pos);
      app.renderer.render(app.scene,app.camera);
      return {room:H.decor.zoneAt(w.player.pos)?.ent?.part.props.name||'Outside',
        feet:w.player.pos.toArray().map(x=>+x.toFixed(2)),camera:app.camera.position.toArray().map(x=>+x.toFixed(2)),
        near:H.near?.f?.id||null,draws:app.renderer.info.render.calls};
    };
    return {start:window.step(42),rooms:H.decor.zones().map(z=>({name:z.ent.part.props.name,n:z.live.length}))};
  },level);
  console.log('Offline',await b.version(),loaded);
  const shot=async name=>pg.screenshot({type:'jpeg',quality:92,path:resolve(out,name+'.jpg')});
  await shot('00-lane');
  const results=[];
  for(const [i,{x,name,n}] of [...rooms,{x:0,name:'Outside'}].entries()){
    const result=await pg.evaluate((x,outdoors)=>{
      app.world.player.teleport(outdoors?[0,1.12,7.6]:[x,1.2,1.36],outdoors?0:Math.PI);
      return window.step(76);
    },x,!n);
    console.log(name,result);results.push(result);
    await shot('0'+(i+1)+'-'+name.replaceAll(' ','-'));
  }
  const openStreet=await pg.evaluate(()=>{
    const H=app.world.ctx.kits.home;
    return H.decor.zones().find(z=>z.key==='After School')?.ent?.object3D?.getObjectByName('house:roof')?.visible===false;
  });
  assert(openStreet);
  const toys=[];
  const key=async (n=2,key='e')=>{
    await pg.keyboard.down(key);await pg.evaluate(n=>window.step(n),n);
    await pg.keyboard.up(key);await pg.evaluate(()=>window.step(2));
  };
  const walk=async(x,z,yaw,id)=>{
    const s=await pg.evaluate((x,z,yaw)=>{
      app.world.player.teleport([x,1.048,z],yaw);
      return window.step(52);
    },x,z,yaw);
    assert.equal(s.near,id,JSON.stringify(s));
  };
  const snap=async(name,id)=>{
    const r=await pg.evaluate(id=>{
      const w=app.world,H=w.ctx.kits.home,c=H.list('furniture').find(c=>c.f.id===id&&!c.zone);
      return {id,ride:H.decor.seat?.ride?.kind||'',fold:c.fold,towers:c.fall,
        label:c.label(),pos:w.player.pos.toArray().map(v=>+v.toFixed(2)),
        camera:app.camera.position.toArray().map(v=>+v.toFixed(2)),draws:app.renderer.info.render.calls};
    },id);
    await shot(name);toys.push(r);console.log(name,r);return r;
  };
  for(const [name,x,id,kind] of [['07-rocking',-18,'base_rocking_horse','rocking'],['08-carousel',-12,'bigtop_carousel','carousel']]){
    await walk(x,15.3,0,id);await key(19);
    assert.equal((await snap(name,id)).ride,kind);await key();
  }
  await walk(-2.25,13.53,Math.PI,'base_slide');
  await key(35);assert.equal((await snap('09-slide','base_slide')).ride,'slide');
  const end=await pg.evaluate(()=>window.step(67));
  assert(end.feet[2]<10&&end.state!=='held');console.log('Slide landing',end.feet);
  const portal='ember_secretcase';
  await walk(10,15.44,0,portal);await snap('10-passage',portal);
  await key();await pg.evaluate(()=>window.step(70));
  assert.equal((await snap('11-open',portal)).fold,1);
  await key(25,'w');const through=await pg.evaluate(()=>window.step(6));assert(through.feet[2]>17.4);
  console.log('Through bookcase',through.feet);
  const bed='studio_foldbed';
  await walk(15,15.11,0,bed);await snap('12-rest',bed);await key();
  const selector='[data-home="panel-choose"] [data-v=away]';
  await pg.waitForSelector(selector,{timeout:5000});await pg.click(selector);
  await pg.evaluate(()=>window.step(52));assert.equal((await snap('13-folded',bed)).fold,1);
  const mat='tinytown_playmat';
  await walk(19.916,17.193,0,mat);await key(16,'Space');await pg.evaluate(()=>window.step(70));
  const t=await snap('14-toppled',mat);assert.equal(t.towers[2],1);
  for(let j=0;j<4;j++)await key(16);
  assert((await snap('15-city',mat)).towers.every(v=>v===1));
  await key(25);assert((await snap('16-rebuilt',mat)).towers.every(v=>v===0));
  await pg.evaluate(()=>app.exitPlay());
  for(const room of rooms)assert.equal(loaded.rooms.find(r=>r.name===room.name)?.n,room.n,room.name);
  assert.deepEqual(results.map(r=>r.room),[...rooms.map(r=>r.name),'Outside']);
  assert.deepEqual(errors,[]);
  writeFileSync(resolve(out,'camera.json'),JSON.stringify({loaded,results,toys},null,2)+'\n');
  console.log('PASS five editable interiors, street, two saddles, slide, secret passage, folding bed and playmat at the follow camera distance.');
}finally{await b.close();}
