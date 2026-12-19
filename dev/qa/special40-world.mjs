// Shared world fixtures. These scripts use actual game logic including local gravity,
// colliders, hearts and dismounts. No rendering or browser input is simulated.
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();
await registry.ensureAll();
export {registry,THREE,assert};
export const V=THREE.Vector3,Y=new V(0,1,0),DT=1/60;
const identity=new THREE.Quaternion();
export const part=(type,pos,props={},s=1,yaw=0,id=type)=>({id,type,pos,props,scale:Array.isArray(s)?s:[s,s,s],yaw,rot:yaw});
export const up=e=>Y.clone().applyQuaternion(e.gravityFrame?.q||identity);
export const axis=(e,x,y,z)=>new V(x,y,z).applyAxisAngle(Y,e.yaw).applyQuaternion(e.gravityFrame?.q||identity);
export const point=(e,x,y,z)=>axis(e,x,y,z).add(e.pos);
export const riding=(p,e)=>{const a=p.groundCollider?.owner||p.body.groundCollider?.owner;return p.grounded&&(a===e||a?.ctrl===e)};
export const mark=o=>o.getWorldPosition(new V());
export const fmt=x=>Number(x.toFixed(3));
export const pos=a=>a.toArray().map(fmt).join('/');
export const frames=s=>Math.round(s/DT);
const filter=process.argv.slice(2);
let cases=0,failed=0;
export async function check(type,label,exercise,{props={},extras=[],surfacePad=[0,0,-16],origin=[16,0,0],yaw=0,scale=1,kart=null,settings={},orient=true}={}){
 if(filter.length&&!filter.some(f=>type.includes(f)||label.includes(f)))return;
 for(const surface of ['sphere','cylinder']){
  const restore=seedRandom(40);
  const shell=surface==='sphere'?part('gravity_planet',[0,-16,0],{enemies:orient},2):part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:orient},16);
  const parts=[shell,part(type,origin,props,scale,yaw),...extras,part('start',surfacePad)];
  if(kart)parts.push(part(kart,surfacePad));
  const tag=[type,surface,label,kart||'foot'].join(' ');
  let w;
  const errors=[],report=console.error;
  console.error=(...args)=>{errors.push(args.map(a=>String(a)).join(' '));report(...args)};
  try{
   cases++;
   w=await makeWorld({name:'Conditional contacts',version:1,settings:{killY:-90,...settings},parts});
   const p=w.player,e=w.byId.get(type),input=stubInput(),hits=[],k=kart&&w.byId.get(kart);
   setInput(w,input);assert.ok(e,'missing entity');if(kart)assert.ok(k?.body,'missing kart');
   w.ctx.events.on('playerHurt',a=>hits.push({amount:a.amount,time:fmt(w.ctx.time)}));
   const hearts=w.game.hearts;
   function tick(n=1){
    for(let j=0;j<n;j++){
     w.update(DT);input.clearEdges();
     assert.ok(Number.isFinite(p.pos.lengthSq()+p.vel.lengthSq()+e.pos.lengthSq()),'nonfinite motion');
    }
   }
   function place(at,v){
    p.teleport(at);
    // Treat each fixture placement as a fresh start. The transition from
    // the remote warm-up pad must not bias the orientation of a jump.
    p.gravityFrame=null;w.gravity.select(p);
    if(v)p.vel.copy(v);
    if(k){
     k.pos.copy(at);k.body.vel.set(0,0,0);
     k.gravityFrame=null;w.gravity.select(k);
     assert.ok(p.mount(k),'failed to mount');
    }
   }
   function damage(expected=1){
    const delta=hearts-w.game.hearts;
    assert.equal(delta,expected,'hearts lost');
    assert.equal(hits.reduce((a,b)=>a+b.amount,0),expected,'playerHurt events');
    if(k)assert.equal(p.mounted===k,!expected,'mount state');
   }
   const detail=await exercise({w,p,e,k,tick,input,place,hits,damage,surface});
   assert.equal(errors.length,0,errors.join(' | '));
   console.log('PASS',tag,...(detail?[detail]:[]));
  }catch(err){
   failed++;console.log('FAIL',tag,err.message.replace(/\n/g,' ').trim(),err.stack.split('\n').find(l=>l.includes('at file:'))?.trim()||'');
  }finally{console.error=report;w?.dispose();restore()}
 }
}
export function finish(){
 console.log(cases+' cases, '+failed+' failures');
 assert.ok(cases,'no matching cases');
 if(failed)process.exitCode=1;
}
