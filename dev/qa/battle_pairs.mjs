// Compare a candidate against a random same-role legal replacement in the
// identical starting lineup. The seed controls the teams as well as both
// battles. Counters are by battle, never by moves or surviving pets.
import assert from 'node:assert/strict';
import * as B from '../../src/kits/battle/engine/index.js';
import {createRng,hashSeed} from '../../src/kits/battle/engine/rng.js';
import {opt} from './lib.mjs';

// Original low-use set, frozen before tuning. Keep it for before/after comparisons.
const rare = [
  'Wild Growth', 'Compost', 'Heat Haze', 'Ashfall', 'Cinder Wall',
  'Phoenix Vow', 'Downpour Call', 'Lay Live Wire', 'Overclock', 'Hotwire',
  'Snow In', 'Northern Lights', 'Ice Sculpt', 'Blow Away', 'Clear Skies',
  'Eye of the Storm', 'Sands of Time', 'Magnetise', 'Fog Bank', 'Grudge Whisper',
  'Last Laugh', 'Bellow', 'Molt', 'Expose', 'Primeval Howl',
  'Dig Deep', 'Second Wind', 'Tag Out', 'Soothing Song', 'Spoonful',
  'Second Helping', 'Pass the Plate', 'Crease', 'Talisman Line', 'Recolour',
  'Origami Shift', 'Tracing Paper', 'Rewrite', 'Flip the Page', 'Blueprint',
  'Fine Print', 'Thousand Cranes', 'Unstoppable', 'Grand Finale', 'Trapdoor',
  'Hat Trick', 'Misdirect', 'Zero-G', 'Gravity Flip', 'Eclipse',
  'Tractor Beam',
];
const names = opt('moves','').split(',').filter(Boolean);
const N = Number(opt('n',400));
const key = opt('seed','pair-01');
const pool = B.SPECIES_LIST.filter(s=>!s.evolves.length && !s.static && (s.stage>0 || s.lineKind==='S')).map(s=>s.id);
const known = new Map(pool.map(id=>[id,B.movesAt(id,50)]));
let count = 0;
console.log('move,pairs,win_with,win_without,gained,lost,uses_in_battles,delta_pp,paired_z');
for (const name of names.length ? names : rare) {
  const move = B.MOVE_LIST.find(m=>m.name===name || m.id===name);
  assert(move,name);
  const users = pool.filter(id=>known.get(id).includes(move.id));
  assert(users.length,move.id);
  let gained=0,lost=0,withWins=0,withoutWins=0,used=0;
  for(let i=0;i<N;i++) {
    const seed=key+':'+move.id+':'+i;
    const rng=createRng(hashSeed(seed));
    const pick = a=>a[rng.int(a.length)];
    const holder=pick(users);
    const lead=B.randomTeam(seed+'lead',{size:1,level:50,pool:[holder]})[0];
    const others=B.randomTeam(seed+'team',{size:2,level:50,pool:pool.filter(id=>id!==holder)});
    const opponents=B.randomTeam(seed+'oppo',{size:3,level:50,pool});
    const all=known.get(holder).filter(id=>id!==move.id);
    const control=pick(all.filter(id=>B.MOVES[id].damaging===move.damaging));
    assert(control);
    const slots=[];
    for(let j=0;j<3;j++) slots.push(pick(all.filter(id=>id!==control && !slots.includes(id) && (j>=2 || B.MOVES[id].damaging))));
    const side=i%2;
    const vs = id => {
      const party=[{...lead,moves:[...slots,id].map(k=>({id:k,pp:B.MOVES[k].pp}))},...others];
      const sides=[{ai:2,party},{ai:2,party:opponents}];
      if(side) sides.reverse();
      let chose=false;
      const r=B.runBattle({seed,sides},{onStep(s,events){
        for(const e of events){
          assert(e.t!=='illegal');
          if(e.t==='move' && !e.called && e.uid===lead.uid && e.move===move.id) chose=true;
        }
      }});
      assert(!r.stuck && r.winner!=null,seed);
      if(id===move.id && chose) used++;
      return +(r.winner===side);
    };
    const w=vs(move.id), c=vs(control);
    withWins+=w; withoutWins+=c;
    if(w>c) gained++; if(c>w) lost++;
  }
  const z=(gained-lost)/Math.sqrt(Math.max(1,gained+lost));
  console.log([name,N,withWins,withoutWins,gained,lost,used,(100*(gained-lost)/N).toFixed(2),z.toFixed(2)].join(','));
  count++;
}
assert(count>0);
