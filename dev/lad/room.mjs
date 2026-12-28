import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const file='src/play/player/lass.js',src=fs.readFileSync(file,'utf8');
try{
 for(const [edge,width] of [[.15,.06],[.2,.075],[.25,.08],[.3,.085],[.35,.085],[.35,.105]]){
  fs.writeFileSync(file,src.replace('0.35 * lift',edge+' * lift').replace('0.085 * lift',width+' * lift'));
  for(const test of ['lad_wear']){
   const r=spawnSync(process.execPath,['dev/qa/successor/'+test+'.test.mjs'],{encoding:'utf8'});
   console.log('FIT',edge,width,test,r.status,r.stdout.split('\n').filter(l=>l.includes('FAIL')).join(' ').slice(0,320));
   if(r.status!==0)break;
  }
 }
}finally{fs.writeFileSync(file,src)}
