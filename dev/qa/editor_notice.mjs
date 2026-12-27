// The small-screen hint belongs to the editor, including when a narrow
// viewport is reached for the first time during a battle or pause.
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {puppeteer,opt} from './lib.mjs';

export async function exerciseNotice(browser,file='../Toybox-Builder.html') {
  const context=await browser.createBrowserContext(),p=await context.newPage(),errors=[];
  const bar='.tb-smallscreen',size=width=>p.setViewport({width,height:600});
  const visible=()=>p.$eval(bar,node=>!!node.offsetWidth);
  try{
    p.on('pageerror',err=>errors.push(err.message));p.setDefaultTimeout(120000);
    await p.setOfflineMode(true);await size(900);
    await p.goto(pathToFileURL(file).href+'?notitle');
    await p.waitForFunction(()=>!!window.app?.editor?.active);
    await p.keyboard.press('Escape');
    await p.evaluate(async()=>{
      [...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Got it, just build')?.click();
      app.renderer.setAnimationLoop(null);await app.loadPlay();
    });
    assert.equal(await visible(),false);
    const play=async()=>{
      await p.evaluate(()=>{
        const part=(type,pos,scale=[1,1,1])=>({id:type,type,pos,scale,props:{},yaw:0,rot:0});
        app.enterPlay({level:{version:1,name:'Notice',settings:{},parts:[
          part('start',[0,.05,0]),part('block',[0,-1,0],[12,1,12])]}});
      });
      await p.waitForFunction(()=>app.mode==='play' && !!app.world&&!app._playWait);
    };
    const leave=async()=>{
      await p.evaluate(()=>app.leavePlay());
      await p.waitForFunction(()=>app.editor.active);
    };
    await play();await size(800);assert.equal(await visible(),false);
    await p.evaluate(()=>app.pauseGame());
    await p.waitForFunction(()=>app.pause.visible);
    assert.equal(await visible(),false);
    await leave();assert.equal(await visible(),true);
    await size(900);assert.equal(await visible(),false);
    await size(899);assert.equal(await visible(),true);
    await play();assert.equal(await visible(),false);
    await leave();assert.equal(await visible(),true);
    await p.click(bar+' button');await p.waitForSelector(bar,{hidden:true});
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('toybox.smallscreen.ok')),'1');
    await p.evaluate(()=>app.editor.ui.buildSmallScreenNotice());
    assert.equal(await p.$(bar),null);
    assert.deepEqual(errors,[]);
    console.log('PASS 899 / 900 px editor hint, narrow play, paused game, editor return and session dismissal');
  }finally{await context.close()}
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const pp=await puppeteer();
  const browser=await pp.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
  try{await exerciseNotice(browser,opt('file','../Toybox-Builder.html'))}
  finally{await browser.close()}
}
