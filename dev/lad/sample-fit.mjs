import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const path='src/play/player/drape.js',src=fs.readFileSync(path,'utf8');
try{
for(const [rate,pad,peak,spread] of [[9,.032,.155,1.35],[6,.032,.155,1.35],[9,.045,.17,1.15],[6,.05,.17,.95],[7,.04,.16,.7],[9,.045,.16,1.6]]){
 fs.writeFileSync(path,src.replace('dt * 9)', 'dt * '+rate+')').replace('0.035 : 0.032','0.035 : '+pad).replace('0.155)',peak+')').replace('-1.35 * edge','-'+spread+' * edge'));
 const result=spawnSync(process.execPath,['dev/lad/skirt.mjs','crouch$','crawl$','crouchslide$','carrycrouch_ball','jump$','roll$','f_ckick','f_slide','f_kicks'],{encoding:'utf8'});
 console.log('RESULT',rate,pad,peak,spread,result.status,result.stdout.replaceAll(/of 320 points/g,'').replaceAll(/ +/g,' ').replaceAll('\n',' | '));
}
}finally{fs.writeFileSync(path,src)}
