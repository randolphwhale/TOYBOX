import { chromium } from 'playwright';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const clips={},names='out wait run aim up down roll spin ring swim'.split(' ');
const input=p=>fs.readFileSync('dist-disc/'+p,'utf8');
for(const who of ['lad','lass'])for(const name of names){
 const key=who+'-'+name;
 for(const suffix of ['','-before']){
 const a=clips[key+suffix]=JSON.parse(input(key+suffix+'.json'));
 assert(a.length>=40 && a.every(x=>x.startsWith('data:image/jpeg;base64,')));
 }
 assert.equal(clips[key].length,clips[key+'-before'].length);
}
const html=fs.readFileSync('dev/heroes/viewer.html','utf8').replace('__CLIPS__',()=>JSON.stringify(clips));
const browser=await chromium.launch();
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const file='dist-disc/Disc throws.html';
 fs.writeFileSync(file,html);
 await page.goto(pathToFileURL(file).href,{timeout:120000});
 await page.click('#play');
 for(const who of ['lad','lass']){
  await page.click('#'+who);
  for(const name of names){
   await page.selectOption('#move',name);
   await page.evaluate(async()=>{await Promise.all(data.flat().map(im=>im.decode()));if(!data.flat().every(im=>im.naturalWidth===320&&im.naturalHeight===628))throw Error('frame dimensions');});
  }
  const sheet=await page.evaluate(async who=>{
   const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1120;const g=canvas.getContext('2d');
   let r=0;
   for(const name of ['out','wait','run','aim','up','down','roll','spin','ring','swim']){
    const a=clips[who+'-'+name],at=['run','roll','swim'].includes(name)?9:name==='down'?7:5;
    for(const [j,i] of [1,at+2,at+5,at+9,at+13,at+19,a.length-13,a.length-10,a.length-7,a.length-1].entries()){
     const img=new Image();img.src=a[i];await img.decode();
     g.drawImage(img,0,j===3||j===5?328:14,320,300,120*j,112*r,120,112);
    }
    r++;
   }
   return canvas.toDataURL('image/jpeg',.9);
  },who);
  fs.writeFileSync('dist-disc/'+who+'-audit.jpg',Buffer.from(sheet.split(',')[1],'base64'));
 }
 await page.selectOption('#view','1');await page.selectOption('#speed','1');
 await page.click('#play');await page.waitForFunction(()=>document.querySelector('#seek').value!=='0');
 assert.deepEqual(errors,[]);console.log('All 40 clips decoded, both heroes and playback passed');
}finally{await browser.close()}

