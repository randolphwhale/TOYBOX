// Real campaign links and Save & Return. The app shim performs only the
// outgoing world disposal and the runner-supplied spawn, without transitions.
import assert from 'node:assert/strict';
import {course,pt,registry,kit,THREE,World} from './world.mjs';
import {setInput,stubInput} from '../lib.mjs';
import {LevelStore} from '../../../src/core/LevelStore.js';
import {History,AddParts} from '../../../src/editor/History.js';
import {addLevelDoor} from '../../../src/editor/HomeBuilder.js';
import {homeOffset} from '../../../src/parts/homePlan.js';
import {partYaw} from '../../../src/core/math.js';
const {makeGame,importGameCode,exportGameCode,validateGame}=await import('../../../src/game/GameProject.js');
const {GameRunner}=await import('../../../src/game/GameRunner.js');
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const app={runner:null,world:null,hud:{hideWin(){}},pending:null,
  travel(level,opts){this.pending={level,opts};return true;},
  arrive(){
    const {level,opts:{spawnAt,spawnYaw}}=this.pending;
    this.pending=null;this.world?.dispose();
    const w=this.world=new World(LevelStore.validate(structuredClone(level)).level,{
      scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(50,16/9,.1,600),dom:null,
      registry,kit,save:this.runner.save,sfx:{play(){},setListener(){},unlock(){},setMusicStyle(){}},
      particles:{burst(){},clear(){}},hud:null,env:null,onExit(){}
    });
    setInput(w,stubInput());this.runner.attachWorld(w);
    if(spawnAt)w.player.teleport(spawnAt,spawnYaw);
    for(let i=0;i<40;i++)w.update(1/60);
    return w;
  },
};
globalThis.window={app,addEventListener(){},removeEventListener(){}};
const facade=pt('face','home_house_bakery',[0,1,0],{doorLeaf:'facade',layout:'empty',$homeId:'kitchen'},37);
const store=new LevelStore(course('Kitchen',[facade]));
const ed={store,history:new History(store),isLockedPart:()=>false,def:type=>registry.getDef(type),
  addParts:(p,label)=>ed.history.push(new AddParts(p,label)),setSelection(){},sound(){},ui:{toast(){}}};
const door=addLevelDoor(ed,store.get('face'));
store.patchParts([
  {id:door.id,patch:{props:{target:'interior',entrance:'counter'}}},
  {id:'s',patch:{pos:homeOffset(door,0,0,4.7),yaw:facade.yaw+180}},
]);
const outside=store.toJSON(),inside=course('Kitchen',[
  pt('i','home_room',[0,1,0],{name:'Kitchen',independent:true,$homeId:'kitchen'}),
  pt('arrival','entry_point',[0,1.2,1],{name:'counter'},180),
  pt('pie','home_f_village_pie',[0,1.2,0],{recipe:'toast'}),
]);
const project=makeGame({id:'qa-home49-linked',title:'Walk to the counter',saveSlots:1,start:'lane',
  systems:{home:true},worlds:[{id:'district',hub:'lane',select:'hub',levels:['interior']}],
  levels:{lane:outside,interior:inside}});
assert.deepEqual(validateGame(project).errors,[]);
const game=await importGameCode(await exportGameCode(project));
const start=()=>{
  app.runner?.dispose();app.world?.dispose();app.world=null;
  const runner=app.runner=new GameRunner(app,game);runner.start(0);app.arrive();return runner;
};
function go(){
  const w=app.world;
  for(let i=0;!app.pending&&i<58;i++){
    const angle=partYaw(door)+Math.PI-(w.camera.inputYaw??w.camera.yaw);
    w.input.move.x=-Math.sin(angle);w.input.move.z=Math.cos(angle);
    w.update(1/60);
  }
  assert.equal(app.runner.cur.levelId,'interior');
  const kitchen=app.arrive(),H=kitchen.ctx.kits.home,z=H.decor.zones()[0];
  assert(kitchen.player.pos.distanceTo(new THREE.Vector3(0,1.2,1))<.04);
  assert(H.decor.roomAt(kitchen.player.pos)===z&&kitchen.player.grounded);
  assert.equal(z.live.length,1);assert.equal(H.near?.f?.id,'village_pie');
  return {kitchen,H,z};
}
const play=start(),lane=app.world.ctx.kits.home.decor.zones()[0],inside1=go();
assert.notEqual(lane.storageKey,inside1.z.storageKey);
inside1.kitchen.input.action.pressed=true;inside1.kitchen.update(1/60);
assert.equal(inside1.H.bag.count('good_toast'),1);
inside1.z.data().wall='wall_mint';inside1.H.commit();
play.leaveLevel();
const back=app.arrive(),q=homeOffset(door,0,0,3.05);
assert.equal(play.cur.levelId,'lane');
assert(back.player.pos.distanceTo(new THREE.Vector3(...q))<.075&&back.player.grounded);
assert(Math.abs(back.player.yaw-partYaw(door))<.01);
const out=back.ctx.kits.home.decor.zones()[0];
assert.equal(out.storageKey,lane.storageKey);assert(!out.data().wall&&!out.live.length);
console.log('PASS imported campaign, walked into named interior, used a counter, returned in front of rotated facade');
start();
const {kitchen,H,z}=go();
assert.equal(z.data().wall,'wall_mint');assert.equal(H.bag.count('good_toast'),1);
kitchen.input.action.pressed=true;kitchen.update(1/60);
assert.equal(H.bag.count('good_toast'),1);
app.runner.dispose();app.world.dispose();
console.log('PASS reloaded save slot kept distinct same-name levels, interior finish and claimed daily good');
