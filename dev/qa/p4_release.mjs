import assert from 'node:assert/strict';
import {openGame,resolveGame} from './lib_game.mjs';
import {makeEditCopy} from '../../src/game/copy.js';
import * as GP from '../../src/game/GameProject.js';
import * as GS from '../../src/game/GameSave.js';
import {listBuiltinGames} from '../../src/games/index.js';
const profile=()=>{
 const mem=new Map();
 globalThis.localStorage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),key:i=>[...mem.keys()][i],get length(){return mem.size}};
};
profile();
const game=await resolveGame('tb-unboxing');
const world=makeEditCopy(game,{scope:'world',id:'w1'});
const code=await GP.exportGameCode(world);
profile();
const imported=await GP.importGameCode(code);
assert(GP.saveGame(imported));
const loaded=GP.loadGame(imported.id);
assert.equal(Object.keys(loaded.levels).length,8);
for(const id of Object.keys(loaded.levels)){
 assert.deepEqual(loaded.levels[id].min,world.levels[id].min);
 for(const p of GP.getLevel(loaded,id).parts)if(p.type==='progress_door'){
   const target=p.props.target.replace(/^game:/,'').split('#')[0];
   assert(loaded.levels[target],id+' broken door to '+target);
 }
 const single=makeEditCopy(game,{scope:'level',id});
 assert(GP.isUnlocked(single,GS.emptySave(),id),id+' copy locked');
}
assert(GP.getLevel(game,'w1-hub').parts.some(p=>p.props?.target?.includes('attic')));
console.log('PASS World 1 in an empty profile, original intact and playable level copies');
Object.defineProperty(globalThis,'localStorage',{get(){throw Error('storage denied')},configurable:true});
for(const {id} of listBuiltinGames()){
 const G=await openGame(id,{fresh:true});
 try{
   if(!G.world())G.travel(G.game.worlds[0].hub||G.game.worlds[0].levels[0]);
   G.frames(60);
   assert(G.hero(),id);
   G.save.setFlag('testWrite',true);
   G.save.commit();
   assert(GS.readSave(id,0)?.flags.testWrite,id+' lost session save');
   process.stdout.write(id+' storage denied OK\n');
 }finally{assert.deepEqual(G.close(),[])}
}
const first = GP.levelIds(game)[0];
const cap = GP.levelStats(game,first).starsMax;
const score = stars => GP.completion(game,{stars:{[first]:stars}, got:{[first]:['__visited','not-a-reward']}});
assert.equal(score(0),0);
assert.equal(score(cap+200),score(cap));
assert(score(cap)>0 && score(cap)<1);
console.log('PASS incidental markers and excess stars ignored');
