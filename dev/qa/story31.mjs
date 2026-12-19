import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {threads,inherit} from '../../src/game/Threads.js';
import {createSaveApi} from '../../src/game/GameSave.js';
import {balance} from '../../src/game/Balance.js';
import {galleryTour} from '../../src/parts/galleryTour.js';
import * as B from '../../src/kits/battle/engine/index.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const {makeGame,importGameCode,exportGameCode}=await import('../../src/game/GameProject.js');
const pair={left:'Rose',right:'Ari'},chat={id:'meeting',start:true,repeat:true,channel:'door',exclusive:'route',answers:[{...pair,adjust:6,pulse:'lights',advance:'garden',goto:'rose',next:'finish'}]};
const end={id:'finish',ending:true,left:'Ari',right:'Rose',threshold:5,answers:[{}]};
const book={plus:true,keepHero:true,keepPairs:true,keepPets:true,keepHome:true,scenes:[chat,end,{id:'other',start:true,exclusive:'route',answers:[{}]}]};
const save=createSaveApi(),rpg={companions:['Rose','Ari'].map(name=>({rec:{key:name,name}})),quests:new Map([['garden',{steps:[{id:'rose'}]}]]),curStep:()=>true,questState:()=>'active',advance:(k,id)=>assert.equal(id,'rose')};
const s=new Set(),sig={get:k=>s.has(k),pulse:k=>s.add(k)};
const t=threads(book,save,'port',rpg,sig);
assert.ok(!t.ready(chat));s.add('door');assert.ok(t.choose(chat,chat.answers[0]));assert.ok(s.has('lights'));
assert.equal(t.affinity(end),6);assert.ok(t.choose(chat,chat.answers[0]));assert.equal(t.affinity(end),6);
assert.ok(!t.ready(book.scenes[2]));assert.ok(t.choose(end,end.answers[0]));
Object.assign(save.data,{rpg:{v:1,lvl:9,quests:{garden:true}},party:[{name:'Polly'}],home:{rug:2},journeys:{'["home","port"]':{home:{rug:5}}}});
const dest=createSaveApi();assert.ok(inherit(book,save,dest));assert.equal(dest.data.rpg.lvl,9);assert.ok(!dest.data.rpg.quests);assert.equal(dest.data.home.rug,2);
assert.equal(dest.data.journeys['["home","port"]'].home.rug,5);dest.data.party[0].name='Lou';assert.equal(save.data.party[0].name,'Polly');
assert.equal(threads(book,dest,'port',rpg,sig).affinity(end),6);
const sp=B.SPECIES_LIST.find(x=>x.evolves.length===1);
const evolutions={[sp.id]:{[sp.evolves[0].to]:2}};
const rec=B.makePet({species:sp.id,level:1});
assert.equal(B.gainXp(rec,B.xpNeed(1),{evolutions}).evolveTo,sp.evolves[0].to);
evolutions[sp.id][sp.evolves[0].to]=false;
assert.equal(B.gainXp(rec,10000,{evolutions}).evolveTo,null);
const level=galleryTour(),options={threads:book,evolutions,balance:{jump:1.5,mag:.5,spread:0,curve:2,points:5,skills:2}};
const g=await importGameCode(await exportGameCode(makeGame({levels:{port:level},options})));
for(const k of Object.keys(options))assert.deepEqual(g.options[k],options[k]);
assert.deepEqual(balance({run:-8,foo:1,mag:1}),{run:.4});
for(const custom of [false,true,false]){
 const l=galleryTour();if(custom)l.ext.balance=g.options.balance;
 const w=await makeWorld(l);try{
 setInput(w,stubInput());for(let j=0;j<10;j++)w.update(1/60);
 assert.equal(w.ctx.equipment.activeRec.clip,custom?10:20);
 if(custom)assert.equal(w.ctx.equipment.activeRec.spread,0);
 const {createRpg}=await import('../../src/kits/rpg/engine.js');
 const r=createRpg(w.ctx,w);assert.equal(r.xpNext,custom?130:65);r.giveXp(r.xpNext);assert.equal(r.level,2);assert.equal(r.state.pts,custom?5:2);r.dispose?.();
 }finally{w.dispose()}
}
console.log('Passed story gates, exclusivity, paired bond, quest, repeats, channels, NG+, evolution, export, RPG and weapon isolation');
const {resolveStock}=await import('../../src/systems/shop.js');
const l=galleryTour();l.ext.balance={price:.5,stock:2,sparks:3};
const w=await makeWorld(l);
try{
 const [offer]=resolveStock(w.ctx,'heart:8x3');
 assert.equal(offer.price,4);assert.equal(offer.qty,6);
 w.game.addCoins(4);assert.equal(w.game.coins,4);assert.equal(w.game.sparks,12);
 const i=stubInput();setInput(w,i);
 for(let k=0;k<10;k++)w.update(1/60);
 i.attack.pressed=i.attack.released=true;
 w.update(1/60);
 assert.equal(w.ctx.equipment.clip('gallery_carbine'),19);
 console.log('Passed vendor quantity, price, wallet and short click');
}finally{w.dispose()}
const echo={id:'echo',start:true,memory:'finish',allFlags:'pilot, lantern',anyFlags:'rain, snow',answers:[{pulse:'open',signal:'on'}]};
const sequel=threads({scenes:[echo]},dest,'port',rpg,{set:(k,v)=>{assert.equal(k,'open');assert.equal(v,true);s.add('gate')}});
assert.ok(!sequel.ready(echo));dest.setFlag('pilot');dest.setFlag('lantern');assert.ok(!sequel.ready(echo));dest.setFlag('snow');assert.ok(sequel.choose(echo,echo.answers[0]));assert.ok(s.has('gate'));
console.log('Passed ending-gated sequel, combined requirements and latched signal');
