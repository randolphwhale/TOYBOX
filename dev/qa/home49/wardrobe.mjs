import assert from 'node:assert/strict';
import {course,pt,sim} from './world.mjs';
const {loadHeroData,STORE_KEY}=await import('../../../src/systems/heroes.js');
const {FURNITURE}=await import('../../../src/parts/kit_home.js');
const closets=FURNITURE.filter(f=>f.verb==='wardrobe');
const use=s=>{s.inp.action.pressed=true;s.tick(2);};
const previous={v:1,hero:'clover',outfit:{hat:'crown',colors:{hat:0x832477,shirt:0xf38847},on:true,scarf:false}};
const store=new Map([[STORE_KEY,JSON.stringify(previous)]]);
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
for(const f of closets){
  const s=await sim(course('Wear and keep',[pt(f.id,f.part,[0,1,0])],undefined,{hero:'tamsin'}));
  const {w,H,p}=s,S=w.ctx.heroes;
  const c=H.first('furniture'),notes=[];H.toast=t=>notes.push(t);
  assert.equal(S.hero.id,'tamsin');assert.deepEqual(loadHeroData(),previous);
  assert.equal(p.model.look.outfit.hat,'crown');assert.equal(p.model.L.shirt,0xf38847);
  s.spot([0,1,1.2],Math.PI);
  assert.equal(H.near,c,f.id);
  use(s);assert(!w.ctx.paused&&!H.panelOpen&&!S.workshop);
  assert.match(notes.at(-1),/unavailable/);
  let starts=0,closed=0,stops=0;
  const actual=S.openWorkshop;
  S.openWorkshop=({onClose})=>{
    starts++;assert.equal(H.panelOpen,'workshop');
    return {cancel(){stops++;onClose();},finish(){closed++;onClose();}};
  };
  use(s);assert.equal(starts,1);
  const stop=c.endWardrobe;
  c.interact.act();assert.equal(starts,1);
  stop();assert.equal(stops,1);assert(!H.panelOpen);
  use(s);assert.equal(starts,2);
  c.dispose();assert(!H.panelOpen);assert.equal(stops,2);
  S.openWorkshop=actual;
  w.ctx.paused=true;
  assert.equal(S.openWorkshop({onClose:()=>closed++}),null);
  assert.equal(closed,1);assert(w.ctx.paused);
  w.ctx.paused=false;
  s.done();assert.deepEqual(loadHeroData(),previous);
}
console.log('PASS',closets.length,'wardrobes and displays, old local outfit, forced hero, no DOM, pause ownership, duplicate suppression and component disposal');
