// Hold all four output devices at both endpoints, then reverse mid-stroke.
// Run against an older tree via TOYBOX_QA_LIB=/absolute/path/dev/qa/lib.mjs.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {engine,makeWorld}=await import(process.env.TOYBOX_QA_LIB ? pathToFileURL(process.env.TOYBOX_QA_LIB).href : './lib.mjs');
const {registry}=await engine();
const channel='Extend';
function testLevel(reverse){
  const def=(type,x,z,props={},scale=[1,1,1])=>({id:type,type,pos:[x,0,z],scale,props:{channel,...props},yaw:reverse ? 57:0,rot:0});
  return {name:'Actuator bench',version:1,settings:{killY:-100},parts:[
    def('start',0,-9), {...def('block',0,0,{},[24,3,24]),pos:[0,-3,0]},
    def('bridge',-16,1,{plankCount:reverse?32:8,reverseOrder:reverse,extendTime:1.3,retractTime:.75},reverse?[1.8,1.3,.8]:undefined),
    def('realm_portcullis',-6,3),def('piston',3,3,{mode:'signal',stroke:reverse?8:3}),def('realm_drawbridge',13,5),
  ]};
}
let errors=0;
for(const hz of [20,30,60,120])for(const reverse of [false,true]) {
  const level=testLevel(reverse);await registry.ensureFor(level);
  const w=await makeWorld(level);
  const [bridge,gate,ram,draw]=level.parts.slice(2).map(d=>w.entities.find(e=>e.part.type===d.type));
  const drive=(s,inspect)=>{for(let n=0;n<Math.round(hz*s);n++){w.update(1/hz);inspect?.()}};
  const read=()=>[bridge.prog,gate.k,ram.ext,draw.k];
  const expect=v=>assert.deepEqual(read(),Array(4).fill(v));
  let impacts=0,smoke=0,dust=0;
  draw.sfx=x=>{if(x==='land')impacts++};
  draw.burst=x=>{if(x==='smoke')smoke++};
  ram.burst=x=>{if(x==='dust')dust++};
  function on(v){w.signals.set(channel,v)}
  try {
    drive(.25);expect(0);on(true);drive(2);
    const ranges=[1,1,1,1];
    drive(1.2,()=>read().forEach((v,j)=>ranges[j]=Math.min(ranges[j],v)));
    console.log(hz+' Hz', reverse?'32 far/rotated':'8 near', 'held minima',ranges.join(' '),'impacts',impacts,'smoke',smoke,'dust',dust);
    assert.deepEqual(ranges,[1,1,1,1]);assert.deepEqual([impacts,smoke,dust],[1,1,1]);
    assert(bridge.refs.planks.every((p,n)=>p.visible && p.scale.z===1 && bridge.handle(n+1)?.enabled));
    assert.equal(gate.handle(2).enabled,false);assert.equal(draw.handle(0).enabled,true);
    assert(Math.abs(draw.refs.deck.rotation.x)<1e-6);assert.equal(gate.refs.grate.position.y,3);
    assert.ok(Math.abs(ram.ram.pos.distanceTo(ram.pos)-ram.stroke)<.02);
    on(false);drive(.25);
    const atTurn=read();assert(atTurn.every(x=>x>0 && x<1));
    on(true);drive(1.7);expect(1);assert.deepEqual([impacts,smoke,dust],[2,2,2]);
    on(false);drive(2);drive(.8,()=>expect(0));
    assert(bridge.refs.planks.every((p,n)=>!p.visible && !bridge.handle(n+1)?.enabled));
    assert.equal(gate.handle(2).enabled,true);assert.equal(draw.handle(0).enabled,false);
    assert.equal(gate.refs.grate.position.y,0);
    assert(!w.entities.some(e=>e._errd));
  }catch(error){console.error(error.stack);errors++}
  finally{w.dispose()}
}
console.log('Bench cycles',8-errors,'passed,',errors,'failed');
if(errors)process.exitCode=1;
