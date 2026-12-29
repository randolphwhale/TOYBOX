import {openApp,DIST,sleep} from '../lib.mjs';
import assert from 'node:assert/strict';
const {pg,errors,close}=await openApp(DIST,{width:1280,height:720});
try {
  await pg.evaluate(()=>{
    const part=(type,pos,id,props={},scale=[1,1,1])=>({type,id,pos,scale,rot:0,yaw:0,props});
    const books=['One','Two'].map((title,i)=>({id:'b'+i,title,author:'',text:'A line of words for the page to hold. '.repeat(150),spine:'medium',color:'#7a4a2a',page:'plain'}));
    app.store.load({version:1,name:'Shelf',settings:{sky:'day'},parts:[
      part('start',[0,1.1,0],'s0'),part('terrain_block',[0,0,0],'s1',{},[8,1,8]),
      part('home_f_base_bookcase',[0,1,1.5],'s2',{readable:true,$books:books})
    ]});
    app.enterPlay();
  });
  const hold=async(k,ms)=>{await pg.keyboard.down(k);await sleep(ms);await pg.keyboard.up(k);await sleep(250)};
  await pg.waitForFunction(()=>app.mode==='play' && app.world.ctx.entities.some(e=>e.part?.type==='home_f_base_bookcase'));
  await sleep(1200);
  await hold('KeyQ',700);
  await pg.waitForSelector('.bk-key');
  await sleep(500);
  await hold('KeyE',90); await sleep(700);
  const page=()=>pg.evaluate(()=>document.querySelector('.bk-page')?.dataset.page??'');
  assert.equal(await page(),'');
  await hold('KeyQ',90); await sleep(1500);
  assert.equal(await page(),'0');
  for(const [key,wanted] of [['KeyR','2'],['KeyE','0'],['KeyR','2'],['KeyE','0']]){
    await pg.evaluate(()=>{
      window.pageTiming={first:null,frames:0};
      const t=performance.now(), prev=document.querySelector('.bk-page')?.dataset.page;
      const tick=()=>{
        window.pageTiming.frames++;
        const current=document.querySelector('.bk-page')?.dataset.page;
        if(current!==prev) window.pageTiming.first=Math.round(performance.now()-t);
        else if(performance.now()-t<20000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await hold(key,90);await sleep(900);
    const sampled=await page();
    let actual=sampled;
    const now=Date.now();
    while(actual!==wanted && Date.now()-now<18000){await sleep(60);actual=await page();}
    console.log('PAGE',JSON.stringify({key,wanted,sampled,actual,...await pg.evaluate(()=>window.pageTiming)}));
    assert.equal(actual,wanted);
  }
  assert.deepEqual(errors,[]);
} finally { await close(); }
