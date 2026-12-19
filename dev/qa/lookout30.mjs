import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,props,rot:0,yaw:0});
let failures=0;const err=console.error;console.error=(...a)=>{failures++;err(...a)};
for(const view of ['first','free'])for(const mode of ['nest','rack','beacon','supplies','relay','cover','sidestep','switch','pulse']){
 const parts=[part('block',[0,-2,5],[20,2,20]),part('start',[0,.1,0]),part('watch_'+(['cover','sidestep','switch','pulse'].includes(mode)?'nest':mode),[0,0,mode==='supplies'?0:10],[1,1,1],{focus:1,output:'alarm',disable:'safe',linger:3})];
 if(mode==='cover')parts.push(part('block',[0,0,5],[3,3,.5]));
 const w=await makeWorld({name:'Guards',version:1,settings:{},parts,ext:{view:{preset:view}}});
 try{
 const i=stubInput();setInput(w,i);
 const e=w.entities.find(e=>e.part.type.startsWith('watch_'));assert.ok(e);
 let shots=0,pulse=false,last=false;
 w.signals.on('alarm',on=>{if(on)pulse=true});
 if(mode==='supplies')w.game.damage(1);
 if(mode==='pulse')w.signals.pulse('safe');
 if(mode==='switch')w.signals.set('safe',true);
 if(mode==='relay')w.ctx.combat.fire('borrow_seed',{owner:w.player,from:w.player.pos.clone().setY(1),dir:w.player.pos.clone().set(0,0,1),aimed:true});
 for(let j=0;j<129;j++){
  if(mode==='sidestep'&&j===77)w.player.teleport([3,0,0]);
  w.update(1/60);i.clearEdges();pulse||=w.signals.get('alarm');
  shots=Math.max(shots,w.entities.filter(a=>a.isProjectile).length);
 }
 console.log(view,mode,shots,w.game.hearts,pulse);
 if(['nest','rack','sidestep'].includes(mode))assert.equal(shots,mode==='rack'?3:1);
 if(['switch','pulse','cover'].includes(mode))assert.equal(shots,0);
 if(['beacon','relay'].includes(mode))assert.ok(pulse);
 assert.equal(w.game.hearts,['nest','rack'].includes(mode)?2:3);
 }catch(ex){console.error(mode,ex.stack.slice(0,210))}finally{w.dispose()}
}
console.log('errors',failures);if(failures)process.exitCode=1;
