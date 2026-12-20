import assert from 'node:assert/strict';
import {sim,course,pt,registry,kit} from './world.mjs';
import {createSaveApi} from '../../../src/game/GameSave.js';
const {MILESTONES,milestoneKey}=await import('../../../src/kits/home/data/museum.js');
const {BASE_MUSEUM_TOTAL,FISH,BUGS,EXHIBIT_FINDS,SPARK_POUCH,SKELETON_SETS}=await import('../../../src/kits/home/data/nature.js');
const part=pt('stand','home_f_club_trophycase',[0,1,0],{},34.1,[1.4,1.1,1.22]);
const level=course('Trophy cabinet',[part]);
const cups=g=>{
  const visible=[];
  g.traverseVisible(o=>{if(o.name.startsWith('animAward:'))visible.push(+o.name.split(':')[1]);});
  return visible;
};
const row=s=>s.H.first('furniture');
const tiers=MILESTONES.map(([at])=>at);
const open=gameId=>sim(level,{save:createSaveApi({gameId})});
function verify(s,n){
  s.tick(3);
  const list=cups(row(s).ent.object3D);
  assert.deepEqual(list,tiers.slice(0,n));
  assert.equal(s.H.village.awards().earned,n);
  assert.equal(s.H.village.awards().next?.at,tiers[n]);
  assert.equal(row(s).label(),'Collection log • '+n+'/6 trophies');
}
assert.equal(BASE_MUSEUM_TOTAL,157);
assert.deepEqual(cups(registry.getDef(part.type).buildMesh(part,kit)),tiers);
const base=[...FISH.slice(0,64),...BUGS.slice(0,64),...EXHIBIT_FINDS].map(x=>x.id);
const all=[...FISH,...BUGS,...EXHIBIT_FINDS].map(x=>x.id);
assert.equal(base.length,157);assert.equal(new Set(all).size,all.length);
assert.equal(tiers.at(-1),157);assert(!all.includes(SPARK_POUCH));
{
  const id='b49-trophies',s=await open(id),{H}=s,V=H.village;
  assert.equal(V.total(),all.length);
  assert(!V.donatable(SPARK_POUCH));assert(!V.donatable('fish_unknown'));
  const stand=row(s);
  s.spot([.616,1,.899],Math.PI);assert.equal(H.near,stand);
  s.inp.action.pressed=true;s.tick(3);
  assert.equal(H.panels.last,'log');
  verify(s,0);
  H.bag.add(SPARK_POUCH);
  H.bag.add('fish_unknown');
  H.bag.add('w:pine');
  assert(!V.donateAll().length);
  const before=H.sparks;
  let donated=0;
  for(const [i,[at,fid]] of MILESTONES.entries()){
    for(;donated<at-1;donated++)H.bag.add(base[donated]);
    V.donateAll();
    assert.equal(V.donatedCount(),at-1);
    verify(s,i);
    H.bag.add(base[donated++],2);
    assert.equal(V.donateAll().length,1);
    assert.equal(H.bag.count(base[at-1]),1);
    assert.deepEqual(V.donateAll(),[]);
    assert.equal(H.bag.count('f:'+fid),1);verify(s,i+1);
    assert(!V.milestones());assert.equal(V.donatedCount(),at);
    assert.equal(H.bag.count('f:'+fid),1);
    assert.equal(H.sparks-before,MILESTONES.slice(0,i+1).reduce((sum,m)=>sum+m[2],0));
  }
  assert.equal(V.donatedCount('fish'),64);assert.equal(V.donatedCount('find'),29);
  for(const sk of SKELETON_SETS)assert(H.home.museum['skel_'+sk.id]);
  assert(H.home.given.ms158);
  const total=H.sparks;s.done();
  const fresh=await open(id);
  verify(fresh,6);
  assert.equal(fresh.H.village.donatedCount(),157);
  assert.equal(fresh.H.bag.count('f:base_globe'),1);
  assert.equal(fresh.H.sparks,total);
  fresh.done();
  console.log('PASS 157 base donations against six real thresholds, distinct cups and prizes, duplicates retained, skeletons excluded, full save and reload');
}
{
  const id='b49-catchup',s=await open(id);
  for(const key of base)s.H.home.museum[key]=1;
  for(const at of tiers.slice(0,-1))s.H.home.given[milestoneKey(at)]=true;
  const amount=s.H.sparks;
  s.H.commit();s.done();
  for(let i=0;i<2;i++){
    const next=await open(id);
    assert.equal(next.H.sparks,amount+10000);
    assert.equal(next.H.bag.count('f:base_globe'),1);verify(next,6);
    for(const sk of SKELETON_SETS)assert(next.H.home.museum['skel_'+sk.id]);
    next.done();
  }
  console.log('PASS base-only completion from an old save awards the missed globe once and repairs missing skeleton flags');
}
{
  const id='b49-exhibits',s=await open(id),extra=all.filter(k=>!base.includes(k));
  for(const at of tiers)s.H.home.given[milestoneKey(at)]=true;
  for(const key of base.slice(0,156))s.H.home.museum[key]=1;
  s.H.home.museum.fish_from_missing_pack=1;s.H.home.museum[SPARK_POUCH]=1;
  s.H.commit();s.done();
  const old=await open(id);
  assert.equal(old.H.village.donatedCount(),156);
  const other=extra.length?extra:[base.at(-1)];
  for(const key of other)old.H.bag.add(key);
  assert.equal(old.H.village.donateAll().length,other.length);
  assert(old.H.home.museum.fish_from_missing_pack);
  assert.equal(old.H.bag.count('f:base_globe'),0);
  verify(old,6);old.done();
  console.log('PASS legacy ms158 receipt prevents duplicate grant, unknown records survive, loaded pack donations',extra.length);
}
