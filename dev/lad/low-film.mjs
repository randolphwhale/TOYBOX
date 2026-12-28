import {SCENES} from './scenes.mjs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const who=process.argv[2],S='ShiftLeft',A='Mouse2',Q='Mouse0';
const moves={
 'Crouch':[[9,''],[34,S],[26,'']],
 'Crawl':[[12,S],[55,S+' KeyW'],[13,S]],
 'Sweep':[[15,S],[2,S+' '+A],[51,S]],
 'Sky kick':[[15,S],[50,S+' '+A],[58,'']],
 'Backflip':SCENES.backflip.keys,
 'Backflip kick':SCENES.c_back.keys,
 'Low spin':SCENES.f_lowspin.keys,
 'Spin punch':[[15,S],[2,S+' '+A],[4,S+' '+A+' '+Q],[60,S]],
 'Tornado':[[15,S],[3,S+' '+A],[65,S+' '+A+' '+Q],[68,S]],
 'Slide':SCENES.crouchslide.keys,
 'Slide kick':SCENES.f_slide.keys,
 'Roll':SCENES.roll.keys,
 'Long jump':SCENES.longjump.keys
};
const full=process.argv.includes('--full'),dir='dist-low/';
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const clips={};
try{
for(const old of full?[true,false]:[false]){
 const plugin={name:'old',setup(b){b.onLoad({filter:/ladanim\.js$/},()=>({contents:execFileSync('git',['show','b6a0baf0:src/play/player/ladanim.js'],{encoding:'utf8'})}))}};
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [i,[name,keys]] of Object.entries(moves).entries()){
  const from=i>=9?keys[0][0]-4:0, len=keys.reduce((sum,[n])=>sum+n,0)-from;
  const opts={who,keys,from,clip:full,w:full?248:185,h:full?264:194,views:['side','q'],eyeY:1.12,dist:i>=3?1.43:1.26,every:full?2:Math.floor(len/8),count:full?Math.ceil(len/2):8};
  const a=await page.evaluate(o=>lab.film(o),opts);
  console.log('MOTION',name,[...new Set(a.log.map(l=>l[1]))].join('/'));
  if(full)(clips[name]??=[]).push(a.clip);
  else fs.writeFileSync(dir+who+i+'.jpg',Buffer.from(a.url.split(',')[1],'base64'));
 }
 await page.close();
}
if(full)fs.writeFileSync(dir+who+'.json',JSON.stringify(clips));
}finally{await browser.close()}
