import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,props,yaw:0,rot:0});
const w=await makeWorld({name:'Gate test',version:1,settings:{},parts:[part('start',[0,.02,0]),part('block',[0,-1,0],[12,1,12]),part('mv_gate',[0,0,4],[1,1,1],{need:'flag:garden_open'})],ext:{rpg:{quests:[{id:'garden',name:'Garden',steps:[{type:'waitFor',cond:'level',value:1}],rewards:{flag:'garden_open'}}]}}});
const g=w.byId.get('mv_gate'),r=w.ctx.kits.rpg;
const tick=()=>{for(let j=0;j<120;j++)w.update(1/60)};
tick();console.log('before',g.open,r.questState('garden'));assert(!g.open);
r.startQuest('garden');tick();
console.log('after',g.open,r.questState('garden'),w.ctx.kits.quest.flag('garden_open'));
assert.equal(r.questState('garden'),'done');assert(g.open);w.dispose()
