import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {glassTour} from '../../src/parts/glassPipes.js';
const {registry}=await engine();await registry.ensureAll();
for(const mode of ['high','low','bounce','gate','break','death','reverse','input']){
 const level=glassTour();
 const snap=level.parts.find(p=>p.type==='glass_snap');
 snap.props.active=mode==='bounce'?1:0;
 if(mode==='gate'){snap.type='glass_gate';snap.props.active=.8;snap.props.response='wait'}
 if(mode==='break')level.parts=level.parts.filter(p=>p.type!=='glass_shaft');
 if(mode==='low'||mode==='bounce'||mode==='gate')level.parts.find(p=>p.type==='glass_fork').props.prefer='left';
 const w=await makeWorld(level);try{
 const i=stubInput();setInput(w,i);
 const p=w.player,net=w.pipes;
 assert.ok(net);
 const seen=new Set();let end;
 for(let j=0;j<620;j++){
  if(!j)p.pos.set(...(mode==='reverse'?[14,8,0]:[0,.02,-10]));
  if(mode==='death'&&j===12)p.kill('test');
  if(mode==='input'){i.move.x=-1;i.jump.held=true;i.jump.pressed=true;w.camera.camera.quaternion.identity()}
  w.update(1/60);i.clearEdges();
  if(net.ride){seen.add(net.ride.n.k);assert.ok(p.isHeldBy('glass'))}
  else if(seen.size){end=p.pos.toArray();break}
 }
 console.log(mode,[...seen].join(','),end,w.game.coins,w.game.hearts);
 assert.ok(end&&!p.isHeldBy('glass'));
 if(mode==='high')assert.ok(end[0]>14&&end[1]>8&&w.game.coins===4);
 if(['low','gate','input'].includes(mode))assert.ok(end[0]<-14&&w.game.coins===11);
 if(mode==='break')assert.ok(end[1]>1);
 if(mode==='bounce')assert.ok(w.game.hearts<3);
 }finally{w.dispose()}
}
