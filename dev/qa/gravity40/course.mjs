// Editable Tumbling Ferry. Run with --write to regenerate the level file.
// The reported plays always use the imported file and a code round trip.
import {engine,makeWorld} from '../lib.mjs';
import {bridge} from './bridge.mjs';
import {exportLevel,exportFile,readShare} from '../../../src/core/share/index.js';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const authored=bridge('notch','tilt');
authored.name='Tumbling Ferry';
const group=authored.parts[0].props.$group;
const add=(type,pos,props={})=>authored.parts.push({id:type+authored.parts.length,type,pos,
 scale:[1,1,1],yaw:0,rot:0,props:{...props,$group:group}});
authored.parts[0].type='grass_block';
authored.parts[1].props.style='sand';
for(let z=-4;z<=6;z+=2)add('coin',[0,4.32,z]);
for(let y=3;y>=-3;y-=2)add('coin',[0,y,7.42]);
for(let z=6;z>=-2;z-=2)add('coin',[0,-4.45,z]);
add('goal_star',[0,-4.65,-5]);
const count=authored.parts.filter(p=>p.type==='coin').length;
const note='Hold forward to follow the coins. Run down the cutout and cross the underside to the star. The whole ferry turns underfoot.';
const {env}=await exportLevel(authored,{note});
const file=await exportFile(env,{compact:false});
const path=new URL('../../../docs/qa/release/build40/gravity/'+file.name,import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,file.text+'\n');
const saved=await readShare(await readFile(path));
const portable=await readShare((await exportLevel(saved.level)).code);
assert.equal(saved.kind,'level');
assert.equal(saved.hash,portable.hash);
assert.deepEqual(saved.warnings,[]);
assert.deepEqual(portable.warnings,[]);
assert.equal(saved.level.parts.length,authored.parts.length);
console.log(JSON.stringify({name:file.name,hash:saved.hash,parts:saved.level.parts.length,count}));
const errors=[],log=console.error;
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const [source,item,hz,delay] of [['file',saved,60,.5],['code',portable,30,2.4],['code',portable,120,4.5]]){
  const w=await makeWorld(item.level);
  try{
   const p=w.player;
   let air=0,under=0,far=0,returning=0;
   const base=w.byId.get('base'),marker=base._motionTilt||base.object3D;
   for(let i=0;i<delay*hz;i++)w.update(1/hz);
   w.input.simulateKey('KeyW',true);
   for(let i=0;i<8*hz&&!w.game.finished;i++){
    w.update(1/hz);
    if(!p.grounded||p.dead)air++;
    marker.updateWorldMatrix(true,false);
    const local=marker.worldToLocal(p.pos.clone()).multiply(base.scale);
    if(local.y<.1)under++;
    if(p.gravityFrame?.field?.id==='far')far++;
    if(far&&under&&p.gravityFrame?.field?.id==='base')returning++;
   }
   const ok=w.game.finished&&w.game.coins===count&&air===0&&under&&far&&returning;
   console.log(JSON.stringify({source,hz,delay,air,under,far,returning,goal:w.game.finished,coins:w.game.coins,
    time:+w.ctx.time.toFixed(3),ok:!!ok}));
   if(!ok)process.exitCode=1;
  }finally{w.dispose()}
 }
}finally{console.error=log}
assert.deepEqual(errors,[]);
