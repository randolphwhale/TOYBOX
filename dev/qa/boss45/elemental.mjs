// Isolate record composition before replaying actual shots in run.mjs.
// Calling _famHitExtra does not fire, equip or count as an encounter.
import {engine,makeWorld} from '../lib.mjs';
import {allWeapons,getProjectile} from '../../../src/systems/api.js';
import {weaponInfo} from '../../../src/systems/weapons.js';
import {mission} from './levels.mjs';
const {registry}=await engine();await registry.ensureAll();
const w=await makeWorld(mission('boss_core').level);
try{
 let shots=0,elemental=0,failed=0;
 for(const rec of allWeapons().sort((a,b)=>a.id.localeCompare(b.id))){
  if(!rec.projectile)continue;
  const proj=getProjectile(rec.projectile),info=weaponInfo(rec);
  if(!proj?.hit||!info?.combat)continue;
  shots++;
  const raw=proj.hit.element;
  if(!raw)continue;
  elemental++;
  const extra=w.player.loadout._famHitExtra(rec);
  const actual={...proj.hit,...extra}.element??null;
  // Storm and Frost are Realm synonyms. The net's snare is applied
  // independently by its own impact callback, alongside Soaking.
  const expected=raw==='storm'?'shock':raw==='frost'?'ice':rec.id==='tide_net_thrower'?'water':raw;
  const eq=w.ctx.equipment;
  eq.setTraits(rec.id,['jolting']);
  const override=w.player.loadout._famHitExtra(rec).element;
  eq.imbue('light',4);
  const imbued=w.player.loadout._famHitExtra(rec).element;
  eq.imbue(null,0);eq.setTraits(rec.id,[]);
  const mismatch=actual!==expected||override!=='shock'||imbued!=='light';
  if(mismatch)failed++;
  console.log(JSON.stringify({id:rec.id,projectile:rec.projectile,traits:info.traits,nominal:info.element,raw,expected,actual,override,imbued,mismatch}));
 }
 console.log(JSON.stringify({shots,elemental,failed}));
 if(failed)process.exitCode=1;
}finally{w.dispose()}
