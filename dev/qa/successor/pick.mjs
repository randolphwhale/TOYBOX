import {openApp, opt, sleep} from '../lib.mjs';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
mkdirSync('shots');
const {pg,errors,close}=await openApp(opt('dist'),{width:1152,height:720});
const ev=f=>pg.evaluate(f), shot=name=>pg.screenshot({path:'shots/'+name+'.png'});
try {
 await ev(()=>app.store.load({version:1,name:'Hero',settings:{sky:'day'},parts:[['start',[0,0,0]],['block',[0,-1,0]]].map(([type,pos],i)=>({type,pos,id:'p'+i,props:{},scale:i?[20,1,20]:[1,1,1],rot:0,yaw:0}))}));
 await sleep(900);await shot('editor');
 await ev(()=>app.enterPlay()); await pg.waitForFunction(()=>app.world?.ctx?.heroes && !app._playWait);await sleep(700);
 await ev(()=>{const s=app.world.ctx.heroes;s.swap('clover');s.data.outfit={hat:'space',on:true,colors:{}};s.openWorkshop()});
 await sleep(900);await shot('workshop');await pg.keyboard.press('Escape');await sleep(750);await shot('play');
 assert.equal(await ev(()=>app.world.ctx.heroes.data.outfit.hat),'space');assert.deepEqual(errors,[]);
}finally{await close()}
