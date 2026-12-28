import assert from 'node:assert/strict';
import { puppeteer } from './lib.mjs';
import { resolveGame } from './lib_game.mjs';
import { pathToFileURL } from 'node:url';
import { sampleLevel } from '../../src/sampleLevel.js';

const game = await resolveGame('tb-palbound');
const P = await puppeteer();
const browser = await P.launch({headless:'shell', args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try {
  for (const [index, scenario] of ['empty', 'sample', 'lab','vendor'].entries()) {
    const p = await browser.newPage();
    p.on('pageerror', e => console.error(e.message));
    await p.setViewport({width:1280,height:720});
    await p.setOfflineMode(true);
    await p.goto(pathToFileURL(process.argv[2] || '../Toybox-Builder.html').href+'?notitle');
    await p.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
    await p.keyboard.press('Escape');
    const level = structuredClone(sampleLevel);
    if (scenario === 'empty' || scenario === 'vendor') {
      level.parts = level.parts.slice(0,2);
      level.settings = {};
    }
    if (scenario==='vendor') {
      level.parts.push({id:'shop',type:'vendor_stall',pos:[0,1,5],rot:0,yaw:0,scale:[1,1,1],
        props:{stock:'rpg:fish_pie:8, gear_star_pip_blaster:52'}});
      await p.evaluate(async level=>{await app.loadPlay(); app.enterPlay({level});},level);
      await p.waitForFunction(()=>app.world?.entities.some(e=>e.part?.id==='shop'));
      const stock=await p.evaluate(()=>{
        const w=app.world;
        const weapon=w.ctx.registry.getDef('gear_star_pip_blaster');
        return [w.entities.find(e=>e.part?.id==='shop').stock.map(x=>x.give),!!weapon&&!weapon.stub];
      });
      assert.deepEqual(stock,[['rpg:fish_pie','gear_star_pip_blaster'],true]);
      console.log('PASS cold vendor',stock);
      await p.close();
      continue;
    }
    level.parts.push({id:'starter',type:'bt_starter',pos:[0,1,7],rot:0,yaw:0,scale:[1,1,1],props:{}});
    await p.evaluate(async ({game,level})=>{
      await app.loadPlay();
      if (game) app.playGame(game,{skipTitle:true});
      else app.enterPlay({level});
    }, {game:scenario==='lab'?JSON.parse(JSON.stringify(game)):null,level});
    await p.waitForFunction(()=>app.world?.entities.some(e=>e.part?.type==='bt_starter'));
    await p.evaluate(()=>app.renderer.setAnimationLoop(null));
    const tick = n => p.evaluate(n=>{
      const w=app.world;
      for(let i=0;i<n;i++) w.update(1/60);
      return {pos:w.player.pos.toArray(), near:w.ctx._npcHub?.near?.part?.type,
        last:w.ctx._npcHub?.lastT, registered:w.ctx._npcHub?.inter.size,
        picker:document.querySelectorAll('.bts-starters').length, party:w.ctx.kits.battle?.store.party.length,
        locked:w.entities.find(e=>e.part?.type==='goal_star')?.inactive};
    },n);
    await tick(45);
    await p.keyboard.down('w');
    const near = await tick(60);
    await p.keyboard.up('w');
    console.log(scenario,near);
    assert.equal(near.picker,0);
    const open = async () => {
      await p.keyboard.press('e');
      assert.equal((await tick(5)).picker,1);
    };
    await open();
    assert.equal(near.near,'bt_starter');
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!document.querySelector('.bts-starters'),{timeout:5000});
    assert.equal((await tick(10)).party,0);
    await open();
    const choose = () => p.keyboard.press(String(index+1));
    await choose();
    assert.equal((await tick(5)).party,0);
    await choose();
    const done = await tick(40);
    assert.equal(done.party,1);
    assert.equal(done.picker,0);
    if (scenario==='lab') assert.ok(near.locked && !done.locked);
    const walk = await p.evaluate(()=>{
      const w=app.world, m=w.ctx.scene.getObjectByName('battle-companion');
      if(!m?.visible) return false;
      const pos=m.position.clone();
      w.player.pos.z-=4;
      for(let i=0;i<45;i++)w.update(1/60);
      return m.position.distanceTo(pos)>0.5;
    });
    assert.ok(walk,'party leader follows Lad');
    if (scenario==='empty') {
      await p.evaluate(()=>{
        const B=app.world.ctx.kits.battle;
        B.store.party[0]=B.makePet('Tumblet',45);
        B.speed=8;
        B.start({species:'Heximp',level:4});
        app.world.update(1/60);
      });
      await p.waitForSelector('.btl-b.fight',{visible:true,timeout:15000});
      async function layout(name) {
        for(const [width,height] of [[1280,720],[800,600],[1024,768]]){
          await p.setViewport({width,height});
          const result=await p.evaluate(()=>{
            const g=document.querySelector('.btl-grid');
            const buttons=[...g.querySelectorAll('button')];
            return [buttons.length,g.scrollHeight-g.clientHeight,
              buttons.filter(b=>b.scrollWidth>b.clientWidth+1 || b.scrollHeight>b.clientHeight+1 ||
                b.getBoundingClientRect().bottom>innerHeight).map(b=>b.innerText)];
          });
          console.log(name,width,result);
          assert.ok(result[0]>0 && result[1] <= 1 && !result[2].length);
        }
      }
      await layout('wild');
      await p.keyboard.press('1');
      await p.waitForSelector('.btl-mv',{visible:true});
      await layout('moves');
    }
    await p.close();
    console.log('PASS',scenario);
  }
} finally { await browser.close(); }
