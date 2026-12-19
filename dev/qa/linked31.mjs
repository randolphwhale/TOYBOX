import {engine,makeWorld,setInput,stubInput} from './lib.mjs';
import {glassTour} from '../../src/parts/glassPipes.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
for(const path of ['line','bob'])for(const branch of ['right','left']){
 const l=glassTour();
 l.parts=l.parts.filter(p=>p.type!=='coin');
 for(const p of l.parts.filter(p=>p.type.startsWith('glass_'))){
  p.props.$motion=path==='line'?{kind:'line',pts:[[0,0,0],[4,0,0]],orient:'fixed',mode:'pingpong',speed:1,ease:'linear'}:{kind:'bob',amp:.48,period:3};
  if(p.type==='glass_fork')p.props.prefer=branch;
  if(p.type==='glass_snap')p.props.active=0;
 }
 const w=await makeWorld(l);try{
 const i=stubInput();setInput(w,i);
 const p=w.player,net=w.pipes,origin=net.nodes[0].center.clone();
 p.pos.set(0,.02,-10);let held=false,travel=0;
 for(let n=0;n<600;n++){
  w.update(1/60);
  travel=Math.max(travel,origin.distanceTo(net.nodes[0].center));
  if(net.ride)held=true;else if(held)break;
 }
 const dock=net.nodes.find(n=>n.k==='mouth'&&Math.sign(n.e.pos.x)===(branch==='left'?-1:1)&&Math.abs(n.e.pos.x)>5);
 console.log(path,branch,travel,p.pos.toArray(),dock.lip.at.toArray());
 assert.ok(travel>.35&&held&&!net.ride&&p.pos.distanceTo(dock.lip.at)<1.25);
 assert.equal(w.game.coins,branch==='left'?11:3);
 }finally{w.dispose()}
}
