import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import * as B from '../../src/kits/battle/engine/index.js';
import {designs,cleanArt,validOutline,decorMesh,polygonDecor} from '../../src/parts/polygonDecor.js';
const {registry}=await engine();await registry.ensureAll();
const {makeGame,importGameCode,exportGameCode,getLevel}=await import('../../src/game/GameProject.js');
assert.ok(registry.getDef('polygon_decor'));
for(const art of designs){
 const data=cleanArt(art);assert.equal(data.layers.length,art.layers.length);
 const mesh=decorMesh(data);
 mesh.traverse(m=>{if(m.geometry)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))});
}
assert.ok(!validOutline([[0,0],[1,1],[0,1],[1,0]]));
const a=cleanArt(designs[2]),part=(type,pos,props={})=>({id:type,type,pos,props,scale:[1,1,1],rot:0,yaw:0});
const level={name:'Creations',version:1,settings:{},parts:[part('start',[0,4,0]),part('polygon_decor',[0,0,0],{$art:a})]};
for(const k of ['none','box','cylinder']){
 a.hit.kind=k;
 const w=await makeWorld(level);
 try{
 const obj=w.entities.find(e=>e.part.type==='polygon_decor');
 assert.equal(obj.colliders.length,k==='none'?0:1);
 if(k!=='none'){for(let j=0;j<80;j++)w.update(1/60);assert.ok(w.player.grounded&&Math.abs(w.player.pos.y-3)<.05)}
 console.log(k,'ok');
 }finally{w.dispose()}
}
const tables={};
for(const sp of B.SPECIES_LIST){
 const base=B.learnset(sp.id),ids=B.MOVE_LIST.filter(m=>!base.some(e=>e.id===m.id)).slice(0,6).map(m=>m.id);
 tables[sp.id]=ids.map((id,i)=>({id,lv:i+1}));
 const rec=B.makePet({species:sp.id,level:1,learnsets:tables});
 assert.deepEqual(rec.moves.map(m=>m.id),ids.slice(0,1));
 const xp=B.gainXp(rec,B.xpNeed(1),{learnsets:tables});assert.equal(xp.learned[0].id,ids[1]);
 assert.deepEqual(B.suggestMoves(sp.id,6,0,tables),ids.slice(-4));
 assert.equal(B.learnset(sp.id),base);
}
const g=makeGame({levels:{one:level},options:{learnsets:tables}});
const out=await importGameCode(await exportGameCode(g));
assert.deepEqual(out.options.learnsets,tables);
assert.deepEqual(getLevel(out,'one').parts.find(p=>p.type==='polygon_decor').props.$art,a);
console.log('PASS',B.SPECIES_LIST.length,'species',B.MOVE_LIST.length,'moves, game code round trip');
