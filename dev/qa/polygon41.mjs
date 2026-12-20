// Geometry, file safety, level ownership and in-engine contact regressions.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,pct,r2} from './lib.mjs';
import {cleanArt,readArtwork,fitOutline,decorProxy,drawingBounds,flower,layer,validOutline,polygonDecor} from '../../src/parts/polygonDecor.js';
import {examples} from '../../src/editor/PolygonExamples.js';
import {drawingView,translate} from '../../src/editor/PolygonCanvas.js';
import {proxyOutline} from '../../src/editor/PolygonPreview.js';
import {designEdit,drawingBrush,exportDrawing,importDrawing,levelDrawings,saveChoices,readShelf,saveShelf} from '../../src/editor/PolygonLibrary.js';
import {defSize,footprint,partBase} from '../../src/editor/EditorScene.js';
import {History} from '../../src/editor/History.js';
import {sameSpot,duplicateGroups} from '../../src/editor/tools/duplicateHint.js';
import {partYaw} from '../../src/core/math.js';
import {dress,palette} from '../../src/gfx/appearance.js';
import {Collider} from '../../src/collision/Collider.js';
import {exportLevel,exportGame,exportFile,readShare} from '../../src/core/share/index.js';
import {makeGame,getLevel} from '../../src/game/GameProject.js';
import {LevelStore,encodeShareCode} from '../../src/core/LevelStore.js';
import {newRoom,switchRoom,areaParts} from '../../src/game/Areas.js';

const {registry,THREE:T}=await engine();
const {Vector3:V}=T;
const note=(label,...data)=>console.log(label,...data);
const near=(x,y,epsilon=1e-5)=>assert.ok(Math.abs(x-y)<epsilon,x+' ≠ '+y);
const equal=(a,b)=>{assert.equal(a.length,b.length);a.forEach((n,i)=>near(n,b[i]))};
const part=(type,id,pos=[0,0,0],props={},scale=[1,1,1],rot=0,yaw=0)=>({type,id,pos,props,scale,rot,yaw});
const rect=(a,b,c,d,z=0,h=1)=>layer([[a,b],[c,b],[c,d],[a,d]],'#e4ae21',z,h);
const design=(q,kind='box')=>cleanArt({name:'Test stand',layers:[q],hit:{kind},id:'stand'});
const course=(p,start=[0,5,0])=>({name:'Studio landing',version:1,settings:{sky:'day',killY:-32},parts:[part('start','s',start),part('block','floor',[0,-1,0],{},[32,1,32]),p]});
const shape=(a,scale=[1,1,1],yaw=0,look)=>part('polygon_decor','stand',[0,0,0],{$art:structuredClone(a),...(look?{$look:look}:{})},scale,0,yaw);
const decorated=level=>areaParts(level).filter(p=>p.type==='polygon_decor');

for(const [pts,expected] of [
 [[[0,0],[1,1],[0,1],[1,0]],false],
 [[[0,0],[1,0],[.5,0],[.5,1],[0,1]],false],
 [[[7.9,0],[7.91,0],[7.91,2],[7.9,2]],true],[[[.1,0],[.10999,0],[.10999,2],[.1,2]],false],
 [[[0,0],[.002,0],[1,1]],false],[[[0,0],[.035,0],[.035,.035],[0,.035]],true],
 [[[0,0],[0,Infinity],[1,1]],false],[flower(0,0,2,32),true],[flower(0,0,2,33).slice(0,65),false],
 [[[0,0],[1,0],[1,8.001]],false],[[[0,0],[1,0],[2,1],[1,2],[.5,1],[0,2]],true]
])assert.equal(validOutline(pts),expected);

let fits=0;
const sizes=[
 ...examples,
 design(rect(-1,-8,1,8)),design(rect(-8,0,8,4)),design(rect(6,6,8,8,3,1)),
 {layers:[rect(-8,-8,8,8,-4,6),rect(-8,-8,8,8,4,6)]},
 design(rect(-6,0,6,3,0,5)),design(rect(0,0,.03,.1,0,.04))
];
const scales=[[4,.25,.125],[.25,.25,.25],[64,.25,.25],[.25,64,64],[64,64,64]];
for(const raw of sizes)for(const kind of ['box','cylinder','oval'])for(const scale of scales){
 const {art,issue}=readArtwork(raw);assert.equal(issue,'');
 art.hit.kind=kind==='box'?'box':'cylinder';
 if(kind==='oval')art.hit.stretch=true;
 fitOutline(art);assert.deepEqual(cleanArt(art),art);
 const p=shape(art,scale,31);p.rot=1;p.pos=[2,7,-3];
 const mesh=polygonDecor.buildMesh(p),bounds=new T.Box3().setFromObject(mesh);
 equal(defSize(polygonDecor,p),bounds.getSize(new V()).toArray());
 const sc=new V(...p.scale),yaw=partYaw(p),pos=new V(...p.pos);
 const toWorld=a=>new V(...a).multiply(sc).applyAxisAngle(new V(0,1,0),yaw).add(pos);
 const base=bounds.getCenter(new V());base.y=bounds.min.y;
 const target=toWorld(base.toArray()).toArray();
 partBase(polygonDecor,p).forEach((n,i)=>near(n,target[i],.00005));
 const matrix=new T.Matrix4().compose(pos,new T.Quaternion().setFromAxisAngle(new V(0,1,0),yaw),sc);
 const extent=bounds.clone().applyMatrix4(matrix).getSize(new V());
 const [sx,,sz]=defSize(polygonDecor,p),[fx,fz]=footprint(polygonDecor,p,sx*sc.x,sz*sc.z);
 near(fx,extent.x,.0001);near(fz,extent.z,.0001);
 const world=new Collider(decorProxy(art),{pos,scale:sc,yaw});
 const wire=proxyOutline(art,p.scale);
 for(const q of art.layers)for(const [x,y] of q.pts)for(const z of [q.z-q.depth/2,q.z+q.depth/2]){
  const point=toWorld([x,y,z].map((n,i)=>n-art.pivot[i]));
  assert.ok(world.sdf(point.x,point.y,point.z)<1e-5,'fitted proxy misses corner');
 }
 for(const ring of [wire.top,wire.bottom])for(const p of ring){
  const v=new V(...p).applyAxisAngle(new V(0,1,0),yaw).add(pos);
  near(world.sdf(v.x,v.y,v.z),0);
 }
 const view=drawingView();view.resize(248,293);view.frame(art);
 for(const q of art.layers)for(const point of q.pts){
  const pixel=view.pixel(point);equal(view.local(pixel),point);
  assert.ok(pixel[0]>7&&pixel[0]<241&&pixel[1]>7&&pixel[1]<286);
 }
 view.frame(art,false,false,true);
 const {x,y,w,h}=art.hit;
 for(const corner of [[x-w/2,y],[x+w/2,y+h]]){
  const pixel=view.pixel(corner);
  assert.ok(pixel[0]>7&&pixel[0]<241&&pixel[1]>7&&pixel[1]<286);
 }
 view.pan(43,86);view.zoom(.85,[35,19]);view.resize(417,420);
 equal(view.local(view.pixel([-8,8])),[-8,8]);
 fits++;
}
assert.deepEqual(translate([[6,-8],[8,-7]],5,-5),[[6,-8],[8,-7]]);
note('PASS outline validation, inverse grid, actual geometry and preview against runtime proxy',fits,'combinations');

const flat=design(rect(-1,0,1,1,0,2));fitOutline(flat);
const broken={...flat,layers:[{pts:[]}]};
const invalid=[
 broken,{...flat,layers:Array(25).fill(flat.layers[0])},
 ...[{name:{toString:'s'}},{id:['not-an-id']},{pivot:[1,2,9]},{name:''},{hit:{kind:'box',x:-99}},{hit:{kind:'triangle'}}].map(fields=>({...flat,...fields})),
 ...[{color:'red'},{color:['#ff0011']},{depth:-2},{z:4.1},{finish:'unknown'},{pts:[[0,0],[1,1],[0,1],[1,0]]}].map(fields=>({...flat,layers:[{...flat.layers[0],...fields}]}))
];
const file=art=>new Blob([JSON.stringify({format:'toybox-decor-1',art})]);
for(const raw of invalid){
 assert.ok(readArtwork(raw).issue);assert.throws(()=>exportDrawing(raw));await assert.rejects(importDrawing(file(raw)));
}
for(const f of [new Blob(['{']),new Blob([' '.repeat(524289)]),new Blob(['{}']),file(null)])await assert.rejects(importDrawing(f));
assert.equal(cleanArt().name,'Sunwheel');assert.equal(cleanArt().layers.length,5);
assert.equal(cleanArt(broken).hit.kind,'none');assert.equal(cleanArt(null).hit.kind,'none');
assert.equal(polygonDecor.colliders(shape(broken)).length,0);
assert.equal((await importDrawing(file(examples[0]))).name,'Sunwheel');
note('PASS legacy file, damaged level recovery and',invalid.length+4,'rejected file cases');

const full=cleanArt({id:'allpoints',name:'Every point',pivot:[.5,-.25,.75],layers:Array.from({length:24},(_,i)=>({
 ...layer(flower(0,2,1.89,32,.6+i/80),'#e64b2c',-.96+.08*i,.04),name:'Shape '+(i+1),finish:['matte','enamel','glow','alloy'][i%4]
})),hit:{kind:'cylinder',stretch:true}});
fitOutline(full);
assert.deepEqual(await importDrawing(new Blob([exportDrawing(full)])),{...full,id:''});
const anchor=shape(full),exact={...structuredClone(anchor),id:'exact'};
const variants=[
 {...shape({...full,id:'second'}),id:'second'},
 {...shape({...full,pivot:[0,1,0]}),id:'pivot'},
 {...shape({...full,hit:{...full.hit,kind:'none'}}),id:'passage'},
 {...shape(full,[1,1,1],0,{colors:{e64b2c:'#293fc4'}}),id:'colour'},
 {...shape(full,[.25,64,1]),id:'scaled'},
 {...shape(full,[1,1,1],90),id:'turn'}
];
assert.ok(sameSpot(anchor,exact));
for(const p of variants)assert.equal(sameSpot(anchor,p),false,p.id);
assert.deepEqual(duplicateGroups([anchor,exact,...variants]).map(g=>g.map(p=>p.id)),[['stand','exact']]);
note('PASS exact duplicate grouping ignores intentional design, pivot, hitbox, paint, scale and facing differences');
const test=course(shape(full,[1.5,2.25,.25],30,{colors:{e64b2c:'#293fc4'}}));
const first=test.parts.at(-1);
first.props.$group='Foyer';first.props.$pid='memory';first.props.$hidden=true;
const brush=drawingBrush(first),independent=drawingBrush(first,true);
assert.deepEqual(brush.props,{$art:full,$look:{colors:{e64b2c:'#293fc4'}}});assert.deepEqual(brush.scale,first.scale);assert.equal(brush.yaw,30);
assert.equal(independent.props.$art.id,'');assert.equal(first.props.$art.id,full.id);
const one=polygonDecor.buildMesh(first),two=polygonDecor.buildMesh(first);
dress(one,first.props.$look);
assert.deepEqual(palette(one),['e64b2c']);assert.equal(one.children[2].material.emissive.getHexString(),'293fc4');assert.equal(two.children[2].material.emissive.getHexString(),'e64b2c');
assert.ok(one.children[3].material.metalness>.5);
delete first.props.$hidden;delete first.props.$pid;
test.parts.push({...structuredClone(first),id:'twin',pos:[4,0,0]});
const adjacent=structuredClone(first);adjacent.props.$group='Balcony'; // same placement ID in another area
const other=newRoom(test,'Gallery');test.ext.atlas.rooms[1].level.parts.push(adjacent);
const store=new LevelStore(test),history=new History(store),before=store.toJSON();
assert.equal(decorated(before).length,3);
const groups=levelDrawings(store.level);assert.equal(groups.get(full.id).count,3);assert.equal(groups.get(full.id).areas.size,2);
const draft={...full,name:'Updated together'};
assert.equal(saveChoices(full,store.get('stand'),groups)[0][0],'copy');
history.push(designEdit(store.level,store.get('stand'),draft,'linked').command);
assert.equal(history.undoStack.length,1);
const applied=store.toJSON();
assert.deepEqual(decorated(applied).map(p=>p.props.$art),[draft,draft,draft]);
assert.deepEqual(decorated(applied).map(p=>p.props.$group),['Foyer','Foyer','Balcony']);
history.undo();assert.deepEqual(store.toJSON(),before);history.redo();assert.deepEqual(store.toJSON(),applied);
const gallery=store.toJSON();assert.ok(switchRoom(gallery,other,true));
assert.equal(gallery.parts.at(-1).props.$art.name,draft.name);
history.push(designEdit(store.level,store.get('twin'),draft,'copy').command);
const ids=decorated(store.level).map(p=>p.props.$art.id);assert.equal(ids[0],ids[2]);assert.notEqual(ids[0],ids[1]);
history.undo();assert.deepEqual(store.toJSON(),applied);

let shelf=JSON.stringify([broken,flat]);
globalThis.localStorage={getItem:()=>shelf,setItem:(_,v)=>shelf=v};
assert.equal(readShelf().items.length,1);saveShelf(draft,new Set([flat.id]));
assert.equal(readShelf().items.length,1);assert.deepEqual(JSON.parse(shelf),[draft,broken]);
shelf='broken';assert.throws(()=>saveShelf(draft,new Set()));assert.equal(shelf,'broken');
delete globalThis.localStorage;
note('PASS brush isolation, recolour, named materials, hidden metadata, group preservation, room-wide edit, undo, redo, detachment, shelf recovery');

const level=await exportLevel(test),game=await exportGame(makeGame({levels:{one:test}}));
for(const [name,payload] of [
 ['level code',level.code],['legacy code',await encodeShareCode(test)],
 ['readable file',(await exportFile(level.env,{compact:false})).text],['compact file',(await exportFile(level.env,{compact:true})).text],
 ['game code',game.code],['game file',(await exportFile(game.env,{compact:false})).text]
]){
 const decoded=await readShare(payload,{registry});
 const matches=decorated(decoded.kind==='game'?getLevel(decoded.game,'one'):decoded.level);
 assert.equal(matches.length,3);
 for(const p of matches){assert.deepEqual(p.props.$art,full);assert.deepEqual(p.props.$look.colors,{e64b2c:'#293fc4'});assert.deepEqual(p.scale,[1.5,2.25,.25]);assert.equal(p.yaw,30)}
 assert.notEqual(matches[0].props.$art,matches[1].props.$art);
 note('PASS',name,payload.length,'characters, 3 embedded maximum-layer designs');
}

const cyl={...flat,hit:{...flat.hit,kind:'cylinder'}};
const oval={...cyl,hit:{...cyl.hit,stretch:true}};
const shifted={...flat,pivot:[1,-1,1]};
for(const [name,p,start,y] of [
 ['permeable',shape({...flat,hit:{kind:'none'}}),[0,4,0],0],
 ['box',shape(flat),[0,4,0],1],
 ['yaw-box',shape(flat,[3,1,.25],36),[1.618,4,-1.176],1],
 ['yaw-box-side',shape(flat,[3,1,.25],36),[0,4,2],0],
 ['round',shape(cyl),[0,4,0],1],
 ['legacy-round-side',shape(cyl,[4,1,.25]),[0,4,3],1],
 ['oval-side-clear',shape(oval,[4,1,.25]),[0,4,3],0],
 ['thin-box',shape(flat,[64,.25,.25]),[4,2,0],.25],
 ['tall-box',shape(flat,[.25,64,64]),[0,66,12],64],
 ['tiny-oval',shape(oval,[.25,.25,.25]),[0,2,0],.25],
 ['broad-oval',shape(oval,[64,.25,.25]),[12,2,0],.25],
 ['broad-oval-side',shape(oval,[64,.25,.25]),[12,2,2],0],
 ['oval-top',shape(oval,[4,1,.25],90),[0,4,3],1],
 ['shifted-top',shape(shifted,[2,1.5,1],90),[-1,6,2],3],
 ['shifted-outside',shape(shifted,[2,1.5,1],90),[1,6,2],0],
 ['false',shape(flat,[1,1,1],0,{passage:'whole'}),[0,4,0],0],
 ['false-radius',shape(flat,[1,1,1],0,{passage:'radius'}),[0,4,0],0],
 ['invisible',shape(flat,[1,1,1],0,{invisible:true}),[0,4,0],1],
 ['starts-hidden',{...shape(flat),props:{$art:flat,$hidden:true}},[0,4,0],0],
 ['damaged',shape(broken),[0,4,0],0]
]){
 const l=course(p,start);await registry.ensureFor(l);const w=await makeWorld(l);
 try{
  for(let i=0;i<120;i++)w.update(1/60);
  note(name,'Pip feet',r2(w.player.pos.y),'grounded',w.player.grounded);
  assert.ok(w.player.grounded);near(w.player.pos.y,y,.03);
 }finally{w.dispose()}
}
note('PASS controlled actor landings');

// Movement is scripted through the game's inputs with its regular camera.
// No post-spawn position or velocity edits. Include a stationary AI body.
for(const mode of ['solid wall','false wall','jump','platform','pivot spin','walker']){
 const moving=mode==='platform'||mode==='pivot spin',jump=mode==='jump';
 const stand=design(rect(-1,0,1,mode.endsWith('wall')?3:1,0,3));fitOutline(stand);
 const p=shape(stand);
 if(mode==='false wall')p.props.$look={passage:'whole'};
 if(mode==='platform')p.props.$motion={kind:'line',pts:[[0,0,0],[4,0,0]],speed:2,ease:'linear',pause:.25};
 if(mode==='pivot spin'){p.props.$motion={kind:'spin',period:6};p.props.$art.pivot=[-1,0,0]}
 const l=course(p,moving?[mode==='platform'?0:1,1.05,0]:[-5,0,0]);
 if(mode==='walker')l.parts.push(part('enemy_walker','walker',[0,4,0],{$ai:{mode:'guard',aggro:'never',speed:0}}));
 await registry.ensureFor(l);const w=await makeWorld(l);
 try{
  const player=w.player,i=stubInput(),e=w.byId.get('stand');setInput(w,i);
  let air=0,slip=0,travel=0,landed=0;
  for(let j=0;j<(moving?360:110);j++){
   if(!moving&&mode!=='walker'&&j>=12&&j<(jump?37:65)){
    const a=w.camera.rig?.yaw||0;i.move.x=-Math.cos(a);i.move.z=Math.sin(a);
   }else i.move.x=i.move.z=0;
   if(jump&&j===27)i.jump.pressed=i.jump.held=true;
   if(jump&&j===45){i.jump.released=true;i.jump.held=false}
   w.update(1/60);i.clearEdges();
   if(j>12&&moving){
    const c=e.colliders[0];if(!player.grounded)air++;
    slip=Math.max(slip,Math.hypot(player.pos.x-c.cx,player.pos.z-c.cz));
    travel=Math.max(travel,Math.abs(player.pos.x-(mode==='platform'?0:1)));
   }
   if(player.grounded&&Math.abs(player.pos.y-1)<.02)landed++;
  }
  note(mode,'end',player.pos.toArray().map(v=>r2(v)),'top ticks',landed,'slip',r2(slip),'travel',r2(travel));
  assert.ok(!player.dead);
  if(mode==='solid wall')assert.ok(player.pos.x< -1&&player.pos.x> -1.6);
  if(mode==='false wall')assert.ok(player.pos.x>1);
  if(jump)assert.ok(landed>20);
  if(moving){assert.equal(air,0);assert.ok(slip<.2);assert.ok(travel>(mode==='platform'?3.7:1.9))}
  if(mode==='walker')near(w.byId.get('walker').pos.y,1,.03);
 }finally{w.dispose()}
}

// Use custom artwork for both halves of the gravity room. Mount directly
// so this tests riding and crossing the surfaces, independent of pickup UI.
for(const type of ['kart','kart_racer','travel_trotter','travel_bounder','travel_gustwing']){
 const deck=design(rect(-6,0,6,1,0,6));fitOutline(deck);
 const surface=(id,y)=>part('polygon_decor',id,[0,y,0],{$art:structuredClone(deck)},[1,1,2]);
 const l={name:'Gravity decks',version:1,settings:{killY:-35},parts:[
  part('start','s',[0,.2,0]),surface('floor',-1),surface('roof',10),part(type,'ride',[0,.3,0]),
  part('enemy_walker','walker',[4,1,-4],{$ai:{mode:'guard',aggro:'never',speed:0}}),
  part('gravity_field','pull',[0,-1,0],{signal:'A',override:'up',enemies:true},[1.2,1.2,1.2])
 ]};
 await registry.ensureFor(l);const w=await makeWorld(l);
 try{
  const ride=w.byId.get('ride'),hero=w.player,enemy=w.byId.get('walker'),i=stubInput();setInput(w,i);
  hero.mount(ride);
  for(let j=0;j<300;j++){
   if(j===30||j===150)w.signals.set('A',j===30);
   i.move.z=j>=267&&j<=286?1:0;
   w.update(1/60);i.clearEdges();
   assert.ok(hero.mounted===ride&&!hero.dead);
   if([29,149,266,299].includes(j)){
    const y=j===149?10:0;
    near(ride.pos.y,y,.02);near(enemy.pos.y,y,.02);
    assert.ok(y?hero.pos.y<10:hero.pos.y>0);
   }
  }
  note('Floor, ceiling, floor with guard',type,'forward travel',r2(ride.pos.z,3));
  assert.ok(ride.pos.z>1&&ride.pos.z<5);
 }finally{w.dispose()}
}

// Compare drift from first contact, not the offset accumulated while Pip
// falls onto the moving surface. Rotate the path for front and back gravity
// so the ferry always travels across the hero's current support plane.
for(const axis of ['down','up','left','right','front','back','planet']){
 const planet=axis==='planet',wall=['left','right'].includes(axis),side=axis==='left'?1:-1;
 const end=['front','back'].includes(axis),along=end?'x':'z';
 // Build 40 uses authored feet on first placement. Aim halfway up the
 // half-metre slab in wall gravity, with no pre-compensation for a pivot.
 const spawn=planet?[0,10.5,0]:wall?[side*4,.25,0]:end?[0,.25,axis==='back'?4:-4]:[0,axis==='up'?-2:.5,0];
 const art=design(rect(-2,0,2,.5,0,4));fitOutline(art);
 const stand=part('polygon_decor','stand',planet?[0,10,0]:[0,0,0],{$art:art,$motion:{kind:'line',pts:[[0,0,0],end?[4,0,0]:[0,0,4]],speed:2,ease:'linear',pause:.35}});
 const field=planet?part('gravity_planet','planet',[0,-8,0],{enemies:true}):part('gravity_field','gravity',[0,-10,0],{direction:axis,enemies:true},[3,3,3]);
 const l={name:'Custom ferry',version:1,parts:[part('start','s',spawn),stand,field],settings:{killY:-80}};
 await registry.ensureFor(l);const w=await makeWorld(l);
 try{
  const p=w.player,e=w.byId.get('stand');setInput(w,stubInput());
  let first=null,slip=0,air=0,travel=0;
  for(let j=0;j<360;j++){
   w.update(1/60);
   if(!p.grounded){if(first!==null)air++;continue}
   const offset=p.pos[along]-e.pos[along];
   first??=offset;slip=Math.max(slip,Math.abs(offset-first));travel=Math.max(travel,e.pos[along]);
  }
  note('moving support',axis,'initial offset / drift / airborne ticks / travel',r2(first,3),r2(slip,3),air,r2(travel));
  assert.ok(first!==null&&travel>3.7&&slip<.2&&air===0);
 }finally{w.dispose()}
}

// This is a fixed-step CPU timing, separate from browser render timing.
const crowd=course(shape(full));
for(let n=1;n<24;n++)crowd.parts.push({...shape(full),id:'gallery'+n,pos:[(n%6)*4,0,Math.floor(n/6)*4]});
const start=performance.now(),scene=await makeWorld(crowd);
try{
 const build=performance.now()-start;
 const a=scene.byId.get('stand'),b=scene.byId.get('gallery1');
 assert.equal(a.object3D.children[0].geometry,b.object3D.children[0].geometry);
 assert.notEqual(a.colliders[0],b.colliders[0]);
 const times=[];
 for(let i=0;i<210;i++){
  const t=performance.now();scene.update(1/60);if(i>=30)times.push(performance.now()-t);
 }
 note('24 copies × 24 layers × 64 points, reused geometry, separate collisions. CPU ms build / p50 / p95 / worst',
  ...[build,pct(times,50),pct(times,95),Math.max(...times)].map(n=>r2(n,3)));
}finally{scene.dispose()}
note('PASS Polygon Studio geometry, lifecycle, transfers and gameplay');
