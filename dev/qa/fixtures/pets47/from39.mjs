// Regenerate only with the untouched Build 39 src directory and installed dependencies.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {heavySlot} from '../../lib.mjs';
heavySlot('pets47-original');
if(!process.argv[2]) throw Error('Pass the original Build 39 src directory.');
const old=p=>import(pathToFileURL(resolve(process.argv[2],p)));
await old('registry.js');
await old('play/World.js');
await old('franchises/index.js');
const E=await old('kits/battle/engine/index.js');
assert.equal(E.exchangeMove,undefined,'Expected the old battle engine');
const {blankStore,saveStore}=await old('kits/battle/world/store.js');
const {createSaveApi,saveKey}=await old('game/GameSave.js');
const {freshState}=await old('kits/rpg/engine.js');
const memory=new Map();
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
const clock=Date.now;
Date.now=()=>Date.UTC(2026,2,9,3);
try {
  const id='qa47-original', save=createSaveApi({gameId:id,slot:0});
  save.setAt('jetty');
  const s=blankStore();
  const pet=E.makePet({species:'tumblet',uid:'old-leaf',nickname:'Drift',level:12,item:'training_weights'},17);
  pet.xp=51; pet.moves[0].pp=1; pet.hp-=7;
  s.party.push(pet,E.makePet({species:'cometpup',uid:'old-kite',level:6},2));
  s.boxes[2].push(E.makePet({species:'heximp',uid:'old-mask',level:13},12));
  s.starter=true;s.wins=4;s.badges.push('jetty');s.almanac.seen.deckcrab=3;
  save.data.rpg=freshState({startLevel:4,startPoints:3});
  const hero=save.data.rpg;
  hero.xp=31;hero.alloc.might=5;hero.alloc.grit=1;
  hero.party.push({key:'ivy',arch:'herbalist',name:'Ivy',fr:'meadow',xp:82.6,bond:18});
  saveStore({save},s);assert.ok(save.commit());
  const data=JSON.parse(memory.get(saveKey(id,0)));
  assert.equal(data.party[0].uid,'old-leaf');assert.equal(data.rpg.allocPaid,undefined);
  writeFileSync(new URL('./team39.json',import.meta.url),JSON.stringify({id,data},null,2)+'\n');
} finally { Date.now=clock; }
