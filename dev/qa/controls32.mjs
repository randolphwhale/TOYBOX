import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const {buildDungeonLevel}=await import('../../src/packs/heads/view.js');
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const parts=[part('start',[0,.02,0]),part('block',[0,-2,0],[32,2,32]),part('vw_move_zone',[0,0,0],[.4,1,.4],{$moves:{jump:false,spin:false}}),part('vw_move_zone',[1,0,0],[.06,1,.06],{priority:3,$moves:{jump:true}})];
const w=await makeWorld({name:'local',version:1,parts,settings:{killY:-40}});
const i=stubInput();setInput(w,i);
function run(w,i,n){while(n--){w.update(1/60);i.clearEdges()}}
run(w,i,24);
const p=w.player;
console.log(w.ctx.kits.view?.zones.length,p._zoneMoves,w.ctx.kits.view?.kind);
assert.equal(p.moveEnabled('jump'),false);
assert.equal(p.moveEnabled('twirl'),false);
i.jump.pressed=i.jump.held=true;run(w,i,12);assert.ok(p.pos.y<.1);
p.pos.x=1;run(w,i,2);assert.ok(p.moveEnabled('jump'));assert.ok(!p.moveEnabled('spin'));
i.jump.pressed=true;run(w,i,10);assert.ok(p.pos.y>.4);
p.pos.x=5;run(w,i,2);assert.ok(p.moveEnabled('spin'));w.dispose();
for(const dir of [-1,1]){
 const level=buildDungeonLevel({showcase:true});
 level.parts=level.parts.filter(p=>p.type!=='enemy_walker'); // cleared guard room
 const w=await makeWorld(level),i=stubInput();setInput(w,i);
 const p=w.player,v=w.ctx.kits.view;
 p.pos.set(-12-dir*2.5,.02,16);p.vel.set(0,0,0);run(w,i,30);
 console.log('start',v.kind,p.pos.toArray());i.move.x=1;
 for(let j=0;j<100;j++){run(w,i,1);if(j%15===0)console.log(j,v.kind,p.pos.toArray().map(x=>x.toFixed(2)),v.stats.switches)}
 assert.ok((p.pos.x+12)*dir>1.2);assert.ok(v.stats.switches===1);
 i.move.x=0;run(w,i,12);i.move.x=1;run(w,i,1);
 assert.ok(p._wish(i).x*dir<0);w.dispose()
}
