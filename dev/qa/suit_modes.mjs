import {engine, makeWorld, stubInput, setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const E=await engine();
const {SUIT_IDS}=await import('../../src/play/player/suits.js');
assert(SUIT_IDS.length>=56);
const level={version:1,name:'Wardrobe',settings:{killY:-50},parts:['block','start'].map((type,i)=>({type,id:'e'+i,pos:[0,i?.1:-1,0],rot:0,yaw:0,props:{},scale:i?[1,1,1]:[60,1,60]}))};
const errs=[],err=console.error;
console.error=(...args)=>{errs.push(args.join(' '));err(...args)};
const world=async id=>{
 const w=await makeWorld(level);const i=stubInput(),p=w.player;setInput(w,i);
 const tick=(n=1)=>{for(let j=0;j<n;j++){w.update(1/60);i.clearEdges()}};
 tick(15);assert(p.giveSuit(id)!==false,id);tick();
 assert.equal(p.suit?.id,id);return {p,w,i,tick};
};
for(const id of SUIT_IDS){
 const {p,w,i,tick}=await world(id);
 i.move.z=.96;tick(25);i.jump.pressed=i.jump.held=true;tick(18);
 i.action.pressed=i.action.held=true;tick(24);i.action.held=false;i.action.released=true;i.jump.held=false;tick(19);
 p.model.root.updateMatrixWorld(true);
 p.model.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),id+': '+o.name));
 p.takeSuit();tick(3);assert.equal(p.model._modeFx,null,id);w.dispose();
}
assert.deepEqual(errs,[]);
console.log('PASS costume swaps, actions and finite transforms',SUIT_IDS.length);
{
 const {p,i,w,tick}=await world('realm_mage');
 i.jump.pressed=i.jump.held=true;tick(28);assert(p.suit.data.hovering);const y=p.pos.y;tick(20);assert(Math.abs(p.pos.y-y)<.05);
 tick(90);assert(p.grounded);w.dispose();
}
{
 const {p,i,w,tick}=await world('champ_goalkeeper');
 i.action.pressed=i.action.held=true;tick(30);assert.equal(p.state,'champKeep');
 i.move.x=1;tick(15);assert(Math.abs(p.pos.x)>.2);const ball={pos:p.pos.clone(),body:{vel:p.vel.clone()},life:3,_keeperHeld:true};
 p.suit.data.held=ball;i.jump.held=i.jump.pressed=true;tick(2);
 assert(!p.grounded);assert(p.vel.y>10);
 i.action.held=false;tick(3);assert.notEqual(p.state,'champKeep');
 assert(!ball._keeperHeld);assert(ball.body.vel.length()>19);w.dispose();
}
{
 const {p,i,w,tick}=await world('gloom_lamplighter');
 i.crouch.held=true;tick(55);assert(p.suit.data.L.lightRadius>6);i.crouch.held=false;tick(100);assert.equal(p.suit.data.L.lightRadius,3.5);w.dispose();
}
{
 const {p,i,w,tick}=await world('star_comet');
 i.move.z=1;tick(90);assert.equal(p.suit.data.heat,1);
 i.jump.held=i.jump.pressed=true;tick(1);assert(p.suit.data.coast>0);w.dispose();
}
{
 const {p,i,w,tick}=await world('nimbus');
 i.jump.held=i.jump.pressed=true;tick(10);i.jump.held=false;for(let n=0;n<35&&p.vel.y>=0;n++)tick();assert(p.vel.y<0);
 i.jump.pressed=i.jump.held=true;tick(2);assert.equal(p.suitPropsOf('cloud').length,1);w.dispose();
}
assert.deepEqual(errs,[]);
console.log('PASS rune hover, keeper shuffle, light spread, comet flight, cloud catch');
{
 const {p,i,w,tick}=await world('gulch_marshal');tick(45);assert.equal(p.suit.data.focus,1);
 i.action.held=i.action.pressed=true;tick();assert(p.suit.data.recoil>0);i.jump.held=i.jump.pressed=true;tick(2);
 assert(!p.grounded);assert(p.hSpeed>6);w.dispose();
}
{
 const {p,i,w,tick}=await world('gloom_ghost_sheet');tick(60);assert.equal(p.suit.data.haunt,1);
 i.jump.held=i.jump.pressed=true;tick();assert(p.vel.y>p._t.jumpVel);w.dispose();
}
assert.deepEqual(errs,[]);console.log('PASS high return throw, marshal retreat and spirit rise');
