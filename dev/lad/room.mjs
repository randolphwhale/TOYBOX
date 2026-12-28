import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const file='src/play/player/drape.js',src=fs.readFileSync(file,'utf8');
try{
 for(const [edge,width] of [[.32,.1],[.33,.13],[.31,.1],[.30,.095],[.29,.08],[.275,.055],[.265,.055]]){
  fs.writeFileSync(file,src.replace('0.32 - Math.hypot',edge+' - Math.hypot').replace('])) / 0.1,','])) / '+width+','));
  for(const test of ['lad_wear','lass','drape']){
   const r=spawnSync(process.execPath,['dev/qa/successor/'+test+'.test.mjs'],{encoding:'utf8'});
   console.log('FIT',edge,width,test,r.status,r.stdout.split('\n').filter(l=>l.includes('FAIL')).join(' ').slice(0,320));
   if(r.status!==0)break;
  }
 }
}finally{fs.writeFileSync(file,src)}
