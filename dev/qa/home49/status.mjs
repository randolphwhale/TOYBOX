// Capture a real Field Notes unlock. Clone its rendered content to model a
// three-card queue without unlocking any other stickers in this profile.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {opt,puppeteer} from '../lib.mjs';
import {readShare} from '../../../src/core/share/index.js';
const file=resolve(opt('file','../Toybox-Builder.html')),out=resolve(opt('out','../home-status'));
const input=resolve(opt('scene','docs/qa/release/build49/home/Lantern-Lane.level.toybox'));
const {level}=await readShare(readFileSync(input,'utf8'));
mkdirSync(out,{recursive:true});
const P=await puppeteer(),errors=[];
const b=await P.launch({headless:'shell',protocolTimeout:480000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const pg=await b.newPage();pg.setDefaultTimeout(300000);
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
  await pg.setOfflineMode(true);await pg.setViewport({width:1200,height:800});
  await pg.goto(pathToFileURL(file).href+'?notitle');
  await pg.waitForFunction(()=>window.app?.editor,{polling:100});
  await pg.keyboard.press('Escape');
  const step=(n=1)=>pg.evaluate(n=>window.renderTest(n),n);
  const shot=name=>pg.screenshot({type:'jpeg',quality:92,path:resolve(out,name+'.jpg')});
  await pg.evaluate(async level=>{
    const o=new MutationObserver(()=>{
      const el=document.querySelector('#ui .stkt .t');
      if(el){window.unlock=el.cloneNode(true);o.disconnect();}
    });
    o.observe(document.getElementById('ui'),{childList:true,subtree:true});
    app.renderer.setAnimationLoop(null);
    await app.loadPlay();await app.editor.registry.ensureFor(level);
    app.enterPlay({level});
    window.renderTest=(n=1)=>{
      const w=app.world,H=w.ctx.kits.home;
      for(let i=0;i<n;i++){
        w.update(1/60);app.hud.update(1/60);app.particles.update(1/60);
      }
      app.env.update(.02,w.player.pos);
      app.hud.layout.relayout();
      app.renderer.render(app.scene,app.camera);
      return H.decor.zoneAt(w.player.pos)?.key;
    };
  },level);
  console.log('Offline',await b.version());await step(42);
  const visit=async(x,name)=>{
    await pg.evaluate(x=>app.world.player.teleport([x,1.23,1.37],Math.PI),x);
    const zone=await step(67);console.log('Visit',zone);await shot(name);
  };
  await visit(-10,'00-Coffin');
  await visit(0,'01-Bus');
  await pg.waitForFunction(()=>window.unlock,{timeout:30000});
  const queue=await pg.evaluate(()=>{
    const owner=document.querySelector('#ui .stkt');
    const template=window.unlock;
    const copy=()=>{const card=template.cloneNode(true);card.classList.remove('off');return card;};
    owner.replaceChildren(copy(),copy(),copy());
    const style=document.createElement('style');
    style.textContent='.stkt .t,.stkt .t *,.hud-toast,.hm-toast{animation:none!important;transition:none!important;opacity:1!important}';
    document.head.appendChild(style);
    return template.textContent.replace(/\s+/g,' ').slice(0,80);
  });
  console.log('Measured with copies of',queue);
  const rows=[];
  for(const [width,height] of [[1200,800],[1024,640],[800,600],[640,480]]){
    await pg.setViewport({width,height});
    const row=await pg.evaluate(()=>{
      window.dispatchEvent(new Event('resize'));
      const h=app.world.ctx.kits.home;
      window.renderTest(2);
      h.toast('Try the park rides!');
      app.hud.toast('The market is open',1800);
      app.hud.layout.relayout();
      const box=el=>{
        const r=el.getBoundingClientRect();
        return [r.left,r.top,r.right,r.bottom].map(Math.round);
      };
      const stat=box(document.querySelector('.hm-stat'));
      const cards=[...document.querySelectorAll('.stkt .t')].map(box);
      const notes=[...document.querySelectorAll('.hud-toast,.hm-toast')].map(box);
      const overlap=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
      const issues=[];
      cards.forEach((b,i)=>{
        if(overlap(stat,b)||i>0&&overlap(cards[i-1],b))issues.push('card '+i);
      });
      notes.forEach((b,i)=>{if(overlap(stat,b))issues.push('toast '+i);});
      if(stat[0]<0||stat[2]>innerWidth||stat[1]<0||stat[3]<=stat[1])issues.push('status off edge');
      return {width:innerWidth,height:innerHeight,stat,cards,notes,issues};
    });
    rows.push(row);console.log('Queue',row.width,'status',row.stat,'first card',row.cards[0],'overlap',row.issues);
    await shot('02-'+width);
  }
  const released=await pg.evaluate(()=>{app.exitPlay();return !document.querySelector('.hm-stat')&&!document.documentElement.style.getPropertyValue('--hz-homeStatus');});
  writeFileSync(resolve(out,'regions.json'),JSON.stringify({queue,rows,errors,released},null,2)+'\n');
  assert(released);assert.deepEqual(errors,[]);
  for(const row of rows){assert.equal(row.cards.length,3);assert.deepEqual(row.issues,[]);}
  console.log('PASS four viewport widths, sticker queue, core and Home toasts, release and two furnished rooms.');
}finally{await b.close();}
