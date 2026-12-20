import assert from 'node:assert/strict';
import {course,sim,pt,registry,kit,THREE} from './world.mjs';
import {LevelStore,minifyLevel,unminifyLevel} from '../../../src/core/LevelStore.js';
import {History} from '../../../src/editor/History.js';
import {expandHome} from '../../../src/editor/HomeBuilder.js';
import {buildHouseParts,homeOffset,identifyHomes,HOME_STYLES} from '../../../src/parts/homePlan.js';
import {visitBuilding} from '../../../src/parts/home_architecture.js';
import {partYaw} from '../../../src/core/math.js';
import {finishMat} from '../../../src/kits/home/finishes.js';

const stats={styles:0,variants:0,blocks:0};
function geometry(parts){
  const all=[];
  for(const p of parts){
    const wall=p.props?.inside||p.props?.wall||'wall_cream';
    const a=partYaw(p),c=Math.cos(a),s=Math.sin(a);
    visitBuilding(p,(w,h,d,x,y,z,color,side,solid,fin)=>{
      const position=homeOffset(p,x,y,z),dim=[Math.abs(w*c)+Math.abs(d*s),h,Math.abs(w*s)+Math.abs(d*c)];
      const coords=[...position,...dim].map(v=>Math.round(v*10000));
      const f=fin==='floor'?p.props.floor:fin==='wall'?p.props['wall_'+side]||wall:color;
      all.push([coords,f,solid]);
    });
  }
  all.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return all;
}
for(const style of Object.keys(HOME_STYLES)){
  stats.styles++;
  for(const dims of [{},{w:11,d:7.5,h:4.6},{w:24,d:24,h:8},{w:8,d:4,h:2.8}])
  for(const angle of [0,37,90,-77.25])for(const state of ['open','swing','facade']){
    const h=pt('a','home_house_'+style,[9.125,.375,3],{style,...dims,wall_left:'wall_stripe',floor:'floor_checker',doorLeaf:state},angle,1,1);
    const modules=buildHouseParts(h,'a','House');
    const one=geometry([h]),many=geometry(modules);
    assert.equal(one.length,many.length);
    for(let i=0;i<one.length;i++){
      // Camera and collision both consume the same boxes. Allow only world-coordinate rounding.
      const [v,style1,solid1]=one[i],[u,style2,solid2]=many[i];
      assert.equal(style1,style2);assert.equal(solid1,solid2);
      assert(v.every((x,j)=>Math.abs(x-u[j])<=1),JSON.stringify({style,dims,angle,state,i,v,u}));
    }
    stats.variants++;stats.blocks+=one.length;
  }
}
console.log('PASS compact vs ordinary terrain',stats);
const h=pt('a','home_house_bakery',[0,1,0],{layout:'empty',wall_left:'wall_mint',floor:'floor_checker',doorLeaf:'swing',name:'Loaf'},37);
const table=pt('t','home_f_base_round_table',homeOffset(h,1.9,.2,-1));
const store=new LevelStore(course('House history',[h,table]));
const before=store.toJSON();
const ed={store,history:new History(store),isLockedPart:()=>false,groupNames:()=>[],groupColor:()=>'blue',setSelection(){},sound(){},ui:{toast(){}}};
const ids=expandHome(ed,store.get('a'));
assert.equal(ids.length,21);assert.equal(ed.history.undoStack.length,1);
const grouped=store.toJSON();
const parts=grouped.parts.filter(p=>ids.includes(p.id));
assert(parts.every(p=>p.props.$group==='Loaf'));assert(parts.some(p=>p.props.$homeLegacy==='a'));
ed.history.undo();assert.deepEqual(store.toJSON(),before);ed.history.redo();assert.deepEqual(store.toJSON(),grouped);
const copy=identifyHomes(parts.map(p=>({...p,pos:[p.pos[0]+16,p.pos[1],p.pos[2]]})),store.parts);
const c=copy.find(p=>p.type===h.type),base=parts.find(p=>p.type===h.type);
assert(c.props.$homeId!==base.props.$homeId&&!c.props.$homeLegacy);
assert(copy.filter(p=>p.type.startsWith('home_build')).every(p=>p.props.$homeAnchor===c.props.$homeId));
const compact=unminifyLevel(minifyLevel(course('House history',[...parts,...copy])));
assert.equal(compact.parts.filter(p=>p.type.startsWith('home_build')&&p.props.$homeAnchor===c.props.$homeId).length,19);
console.log('PASS group furniture, split, one undo, redo, copy, compact export and reopen');
{
  const {D,H,p,w,tick,spot,done}=await sim(compact);
  const [a,b]=D.zones();
  assert.equal(a.live.length,1);assert.equal(b.live.length,1);
  assert.notEqual(a.storageKey,b.storageKey);
  assert.equal(a.openings.length,1);assert.equal(a.windows.length,4);
  assert(a.structures.length===20);
  const left=a.structures.find(e=>e.part.type==='home_build_window'&&e.part.props.$homeSide==='left');
  const firstPaper=e=>{let material; e.object3D.traverse(m=>{if(m.userData.fin==='wall')material=m.material;});return material;};
  assert.equal(firstPaper(left),finishMat('wall_mint'));
  a.data().wall='wall_sky';D.rebuild(a);
  assert.equal(firstPaper(left),finishMat('wall_sky'));assert(!b.data().wall);
  const door=a.structures.find(e=>e.part.type==='home_build_door');
  const roof=a.structures.find(e=>e.part.type==='home_build_roof');
  const cover=[4,3.5,2.9,2.3,1.8].map(d=>+D.coverAt(a.toWorld(0,.22,d)).toFixed(2));
  assert.deepEqual(cover,[0,.13,.5,.87,1]);assert.equal(D.coverAt(a.toWorld(4.2,.22,1)),0);
  assert.equal(D.roomAt(a.toWorld(0,3.2,0)),null);
  const outside=a.toWorld(0,0,4.25);
  spot(outside.toArray());assert(door.object3D.getObjectByName('door:1').rotation.y<-.7);
  spot(a.toWorld(0,.21,1.2).toArray());
  tick(12);
  assert(!roof.object3D.getObjectByName('house:roof').visible);
  assert(roof.colliders.every(c=>c.enabled&&c.flags.camIgnore));
  assert(!w.ctx.world.canStand(a.toWorld(0,2.9,0),p.radius,p.height));
  assert(D.open(a)&&p.isHeldBy('homeDecor'));D.close();assert(!p.isHeldBy('homeDecor'));
  spot(a.toWorld(0,.01,6).toArray(),a.yaw+Math.PI);tick(25);
  assert(roof.object3D.getObjectByName('house:roof').visible);
  assert(roof.colliders.every(c=>!c.flags.camIgnore));
  H.commit();done();
  console.log('PASS modular split doors, separate saves, wallpaper, camera, roof collision and weather',cover);
}
{
  const third=structuredClone(compact);
  third.parts.reverse();
  const {D,done}=await sim(third);
  const a=D.zones().find(z=>z.ent.part.props.$homeId===base.props.$homeId);
  assert.equal(a.data().wall,'wall_sky');assert.equal(a.live.length,1);done();
}
{
  const {p,H,D,spot,tick,done}=await sim(course('Wall interaction',[
    pt('h','home_house_brick',[0,1,0],{layout:'empty'}),
    pt('chest','home_f_base_chest',[3.45,1.2,1]),
    pt('p1','home_plot',[14,1,0],{layout:'none'}),
    pt('p2','home_plot',[30,1,0],{layout:'none'}),
    pt('stool','home_f_base_stool',[30,1,0]),
  ]));
  const [z,plot,other]=D.zones();
  assert.equal(other.live.length,1);assert.equal(H.sparks,500);
  spot([4.5,1,1],-Math.PI/2);assert(!H.near);
  spot([2.45,1.2,1],Math.PI/2);assert.equal(H.near?.f?.id,'base_chest');
  p.hold('glass');tick();assert(!H.near&&!D.open(z));
  p.release('glass');tick();
  const before=p.pos.clone();assert(D.open(plot));assert(p.pos.distanceTo(before)<.001);
  tick(12);D.close();assert(p.pos.distanceTo(before)<.001);
  done();
  console.log('PASS through-wall guard, competing hold, remote framing and extra plot adoption without grants');
}
{
  const mods=[pt('win','home_build_window',[5,1,0],{},37),pt('stairs','home_build_steps',[0,1,0],{},90,[1,2,1.5])];
  const {w,p,spot,run,tick,stop,done}=await sim(course('Window and steps',mods,[2.3,1,0]));
  const e=w.entities.find(e=>e.id==='win'),stairs=w.entities.find(e=>e.id==='stairs');
  assert(!w.ctx.world.canStand(e.pos,p.radius,p.height));
  assert.equal(stairs.colliders.length,10);
  let max=1;
  for(let i=0;i<30;i++){run(-Math.PI/2,1);max=Math.max(max,p.pos.y);}
  console.log('Step crest',max.toFixed(3),'at',p.pos.toArray().map(v=>+v.toFixed(2)));
  assert(max>2.99);
  done();
}
for(const [i,style] of Object.keys(HOME_STYLES).entries()){
  const face=[0,37,90,180,-61.25,270][i];
  const h=pt('h','home_house_'+style,[0,1,0],{layout:'empty',style,doorLeaf:'swing'},face);
  const list=i%2===0?[h]:buildHouseParts(h,'rot','Rotate').map((p,i)=>({...p,id:'m'+i}));
  const {p,D,spot,run,tick,stop,done}=await sim(course('Enter '+style,list,homeOffset(h,0,0,5.5)));
  const z=D.zones()[0];
  run(partYaw(h)+Math.PI,26);stop();
  const inside=z.toLocal(p.pos);
  console.log(style,face,'entered',p.pos.toArray().map(v=>+v.toFixed(2)));
  assert(Math.abs(inside.x)<.28&&Math.abs(inside.z)<2.3&&p.pos.y>1.19&&p.grounded);
  assert(D.roomAt(p.pos)===z);
  run(partYaw(h),40);stop();
  assert(!D.roomAt(p.pos)&&z.toLocal(p.pos).z>3.5&&p.grounded);
  const roof=z.structures.find(e=>e.object3D.getObjectByName('house:roof')).object3D.getObjectByName('house:roof');
  spot(p.pos.toArray(),partYaw(h)+Math.PI);tick(36);
  assert(roof.visible);
  done();
}
console.log('PASS six styles at six angles walked in and out, including three editable module groups');
