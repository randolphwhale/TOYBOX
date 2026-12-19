import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const {makeGame,importGameCode,exportGameCode}=await import('../../src/game/GameProject.js');
const {LevelStore,minifyLevel,unminifyLevel}=await import('../../src/core/LevelStore.js');
const {modeOf}=await import('../../src/gfx/passage.js');
const {MOVE_NAMES,REQUIREMENTS}=await import('../../src/play/player/states.js');
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const level={name:'Zone',version:1,settings:{killY:-40},ext:{player:{moves:{jump:false},obstruction:'outline'}},parts:[part('start',[0,.02,0]),part('block',[0,-1,0],[30,1,30]),part('vw_move_zone',[0,0,0],[.4,1,.4],{$moves:{jump:true,spin:false}}),part('block',[9,0,0],[3,4,3],{$look:{passage:'radius',radius:3.4,obstruction:'opaque'}})]};
const back=unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(LevelStore.validate(JSON.stringify(level)).level))));
assert.deepEqual(back.ext.player,level.ext.player);
for(const i of [2,3])assert.deepEqual(back.parts[i].props,level.parts[i].props);
const g=await importGameCode(await exportGameCode(makeGame({levels:{port:level},options:{obstruction:'opaque'}})));
assert.equal(g.options.obstruction,'opaque');
assert.equal(modeOf({ext:{gameObstruction:g.options.obstruction}}),'opaque');
assert.equal(modeOf(back),'outline');assert.equal(modeOf({}),'auto');
const w=await makeWorld(back),p=w.player;
const i=stubInput();setInput(w,i);w.update(1/60);
assert.ok(p.moveEnabled('jump')&&!p.moveEnabled('spin'));
p.setMove('roll',false);p.pos.x=5;w.update(1/60);
assert.ok(!p.moveEnabled('jump')&&!p.moveEnabled('roll')&&p.moveEnabled('spin'));
for(const m of MOVE_NAMES){
 const a=REQUIREMENTS[m]||[];
 if(a.includes('jump')||a.includes('roll'))assert.equal(p.moveEnabled(m),false,m);
}
w.dispose();console.log('Passed export, level and field precedence, event unlocks, dependencies');
for(const hz of [30,60,120])for(const initial of ['top','side'])for(const sign of [-1,1]){
 const other=initial==='top'?'side':'top';
 const lvl={name:'Travel',version:1,settings:{},ext:{view:{preset:initial}},parts:[part('start',[-sign*2,.02,0]),part('block',[0,-1,0],[32,1,32]),part('vw_view_zone',[sign*8,-1,0],[1,1,1],{view:other,direction:90})]};
 const w=await makeWorld(lvl),p=w.player,i=stubInput();setInput(w,i);
 i.move.x=(initial==='top'?-1:1)*sign;
 for(let j=0;j<hz;j++){w.update(1/hz);i.clearEdges()}
 const v=w.ctx.kits.view;
 console.log(hz,initial,sign,p.pos.x,v.kind,v.stats.switches);assert.equal(v.kind,other);assert.equal(v.stats.switches,1);assert.ok(p.pos.x*sign>2);
 i.move.x=0;w.update(1/hz);i.move.x=(initial==='top'?-1:1)*sign;w.update(1/hz);
 assert.ok(p._wish(i).x*sign<0);w.dispose()
}
