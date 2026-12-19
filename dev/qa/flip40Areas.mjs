// The same entry names in different areas must not carry transient
// excursion, hint, camera, door or control state between game worlds.
import assert from 'node:assert/strict';
import {openGame,resolveGame} from './lib_game.mjs';
import {newRoom,room} from '../../src/game/Areas.js';
import {putLevel} from '../../src/game/GameProject.js';
let seq=0;
const part=(type,x=0,z=0,props={},y=0,scale=[1,1,1])=>({id:'travel'+ ++seq,type,pos:[x,y,z],scale,yaw:0,rot:0,props});
const course=(name,preset='side')=>({version:1,name,settings:{sky:'day'},parts:[
  part('start'),part('block',0,0,{},-1,[20,1,20]),part('entry_point',-4,0,{name:'front'}),
  part('entry_point',4,-6,{name:'rear'}),part('vw_layer_door'),part('vw_layer_door',0,-6),
],ext:{view:{preset,side:{flip:true,layers:2,spacing:6,flipTime:2.5}}}});
const l=course('Depot'),destination=course('Lookout','first');
const other=newRoom(l,'Lift');room(l,other).level=course('Lift');
const game=await resolveGame('tb-school'),[a,b]=Object.keys(game.levels);
game.id='qa-view40-transitions';game.saveSlots=2;putLevel(game,a,l);putLevel(game,b,destination);
const G=await openGame(game,{from:a,unlockAll:true,quiet:false});
const C=()=>G.world().ctx,V=()=>C().kits.view,marker=()=>(C().root||C().scene).getObjectByName('Return to lane');
const position=(z,layer)=>{const p=G.hero();assert(!p.dead&&!p._holds?.size);assert.equal(V().layer,layer);assert(Math.abs(p.pos.z-z)<.04,p.pos.toArray().join('/'))};
const flip=()=>{G.input.flipView={pressed:true};G.step();G.input.flipView.pressed=false};
try{
 G.frames(25);position(0,0);
 flip();G.input.move.z=1;G.frames(22);G.input.move.z=0;G.frames(16);
 const mark1=marker(),view1=V(),ctx1=C();assert(mark1?.visible&&view1.key==='excursion');
 assert.equal(G.runner.travelTo('area:'+other+'#missing'),false);G.frames(6);
 assert.equal(C()===ctx1&&V()===view1,true);assert.equal(marker()===mark1&&mark1.visible,true);
 assert(G.runner.travelTo('area:'+other+'#rear'));G.frames(60);
 assert.notEqual(V()===view1,true);assert.equal(mark1.parent,null);assert.equal(ctx1.viewProfile,null);
 assert.equal(marker(),undefined);position(-6,1);
 console.log('PASS bad destination preserves play, valid area arrival releases old marker and loads back layer');
 flip();G.frames(10);assert.equal(V().key,'excursion');flip();G.frames(33);position(-6,1);
 assert(V().setLayer('1'));G.frames(10);const hero=G.hero();assert(hero.isHeldBy('view-layer'));
 assert(G.runner.travelTo('area:main#front'));G.frames(30);position(0,0);assert(!hero.isHeldBy('view-layer'));
 console.log('PASS area transition during a Layer Door releases the old hold');
 flip();G.frames(7);const mark2=marker();assert(mark2?.visible);assert(G.travel(b));G.frames(185);
 assert.equal(mark2.parent,null);assert.equal(V().key,'first');assert(C().firstPerson.active);assert(!marker());
 assert(G.travel(a,'rear'));G.frames(180);position(-6,1);assert(!C().firstPerson.active);
 console.log('PASS level travel during a timed flip, first-person handoff, explicit back entrance and timer expiry');
}finally{G.close()}
