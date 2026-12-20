// Architectural integration. Add --follower with the Build 47 battle kit.
import assert from 'node:assert/strict';
import {flag} from '../lib.mjs';
import {course,sim,pt,registry,kit,THREE} from './world.mjs';
import {LevelStore,minifyLevel,unminifyLevel} from '../../../src/core/LevelStore.js';
import {History,AddParts} from '../../../src/editor/History.js';
import {expandHome,addLevelDoor,paintHouseFace} from '../../../src/editor/HomeBuilder.js';
import {buildHouseParts,homeOffset,roomDims,HOME_STYLES} from '../../../src/parts/homePlan.js';
import {partYaw} from '../../../src/core/math.js';
const {partMesh}=await import('../../../src/kits/home/meshes.js');

const follower=flag('follower');
const close=(a,b,e=.02)=>assert(Math.abs(a-b)<=e,a+' ≠ '+b);
function editor(level){
  const store=new LevelStore(level),history=new History(store);
  return {store,history,def:type=>registry.getDef(type),addParts:(parts,label)=>history.push(new AddParts(parts,label)),
    isLockedPart:()=>false,groupNames:()=>[],groupColor:()=>'sea',setSelection(){},sound(){},ui:{toast(){}}};
}

const dimensions=[{}, {w:11,d:7.5,h:4.6}, {w:24,d:24,h:8}, {w:8,d:4,h:2.8}];
for(const style of Object.keys(HOME_STYLES))for(const props of dimensions){
  const p=pt('a','home_house_'+style,[0,0,0],{...props,style,layout:'empty',doorLeaf:'swing'});
  const mesh=partMesh(p.type,p,kit),def=registry.getDef(p.type),size=def.sizeFor(p);
  const box=new THREE.Box3().setFromObject(mesh,true);
  const extent=box.max.clone().max(box.min.clone().negate()).toArray();
  assert(extent.every((n,i)=>n<=(i===1?size[i]:size[i]/2)+.025),style+' '+size+' '+extent);
  const props2=buildHouseParts(p,'a','house').slice(1);
  const roof=props2.find(m=>m.type==='home_build_roof');
  const dim=roomDims(p);
  assert.deepEqual(registry.getDef(roof.type).sizeFor(roof),[dim.W+.6,1.62,dim.D+.6]);
  const roofMesh=partMesh(roof.type,roof,kit),eaves=new THREE.Box3().setFromObject(roofMesh,true);
  close(eaves.min.x,-dim.W/2-.3,.035);close(eaves.max.x,dim.W/2+.3,.035);
  assert(eaves.min.z>=-dim.D/2-.37&&eaves.max.z<=dim.D/2+.37);
  const hinges=mesh.getObjectByName('door:1');close(hinges.position.z,dim.D/2-.1);
}
for(const mode of ['automatic','clear','frosted','solid']){
  for(const kind of ['home_build_window','home_build_skylight','home_build_roof']){
    for(const style of ['bakery','glass']){
      const p=pt('m',kind,[0,0,0],{style,glazing:mode});
      const mesh=partMesh(p.type,p,kit),c=registry.getDef(kind).colliders(p);
      let translucent=0;
      mesh.traverse(o=>{
        if(!o.material?.transparent)return;
        assert(!o.castShadow&&!o.material.depthWrite);
        close(o.material.opacity,mode==='frosted'?.68:.27);translucent++;
      });
      const hasGlass=kind!=='home_build_roof'||style==='glass';
      const visible=mode==='automatic'?style==='glass'||kind==='home_build_skylight':mode!=='solid';
      assert.equal(translucent>0,hasGlass&&visible,kind+' '+style+' '+mode);
      assert(c.length);
    }
  }
}
console.log('PASS 24 house envelopes, fixed doorway pivots and 24 pane choices');
for(const [i,face] of [0,37,90,-77.25].entries()){
  const prop={style:'coast',layout:'empty',doorLeaf:'swing',...dimensions[i]};
  const h=pt('h','home_house_coast',[0,1,0],prop,face);
  const {W,D,H}=roomDims(h),front=D/2;
  const stool=pt('s1','home_f_base_stool',homeOffset(h,2,.2,-1));
  const parts=[h,stool];
  if(follower)parts.push(pt('pet','bt_starter',[35,1,18]));
  const ed=editor(course('Hut '+face,parts,homeOffset(h,0,0,front+6.5)));
  const before=ed.store.toJSON(),ids=expandHome(ed,ed.store.get('h'),true,true);
  assert.equal(ids.length,31);
  const level=ed.store.toJSON();
  close(ed.store.get('h').pos[1],2.4);close(ed.store.get('s1').pos[1],2.6);
  assert.equal(ed.history.undoStack.length,1);
  ed.history.undo();assert.deepEqual(ed.store.toJSON(),before);ed.history.redo();assert.deepEqual(ed.store.toJSON(),level);
  const walls=level.parts.filter(p=>p.props.$homeSide==='front'&&p.props.inside);
  assert.equal(walls.length,3);
  const blocked=walls[0].id;
  ed.isLockedPart=p=>p.id===blocked;ed.onSelectionChanged=()=>{};
  paintHouseFace(ed,ed.store.get('h'),'front','wall_gingham');
  assert.equal(ed.store.parts.filter(p=>p.props.inside==='wall_gingham').length,2);
  assert.equal(ed.store.get(blocked).props.inside,'wall_cream');
  ed.history.undo();assert.deepEqual(level,ed.store.toJSON());
  paintHouseFace(ed,ed.store.get('h'),'left','none');
  const restored=unminifyLevel(minifyLevel(ed.store.toJSON()));
  const {w,p,D:rooms,tick,run,stop,spot,done}=await sim(restored);
  const z=rooms.zones()[0];
  close(z.W,W-.4);close(z.D,D-.4);close(z.H,H);
  assert.equal(z.live.length,1);
  const left=z.structures.find(e=>e.part.props.$homeSide==='left'&&e.part.type==='home_build_window');
  let faceMesh;
  left.object3D.traverse(o=>{if(o.userData?.plaster)faceMesh=o;});
  const bare=faceMesh.material;
  z.data().wall='wall_mint';rooms.rebuild(z);assert.notEqual(faceMesh.material,bare);
  z.data().wall=null;rooms.rebuild(z);assert.equal(faceMesh.material,bare);
  const steps=w.entities.find(e=>e.part?.type==='home_build_steps');
  assert.equal(steps.colliders.length,8);
  const marker=()=>((w.ctx.scene||w.ctx.root).getObjectByName('battle-companion'));
  let pet;
  if(follower){
    const b=w.ctx.kits.battle;
    pet=b.givePet('heximp',6,{nickname:'Lamp'});tick(25);
    assert.equal(marker()?.userData.walkUid,pet.uid);
  }
  const height=new Set();
  let frames=0,off=0,miss=0,maxSeparation=0;
  function sample(){
    const q=z.toLocal(p.pos);height.add(Math.round(p.pos.y*10)/10);
    if(!follower)return;
    const m=marker();frames++;
    if(!m?.visible){off++;return;}
    const v=z.toLocal(m.position);
    if(Math.abs(v.z-front)<.22&&Math.abs(v.x)>1)miss++;
    maxSeparation=Math.max(maxSeparation,p.pos.distanceTo(m.position));
  }
  for(let n=0;n<90&&z.toLocal(p.pos).z>Math.max(0,front-2.4);n++){
    run(partYaw(h)+Math.PI,1);sample();
  }
  stop();sample();
  console.log('Walked',face,'inside',Object.values(z.toLocal(p.pos)).map(x=>+x.toFixed(2)),p.pos.y,height.size);
  close(p.pos.y,2.6);assert(rooms.roomAt(p.pos)===z&&p.grounded);assert(height.size>=6);
  const roof=z.structures.find(e=>e.part.type==='home_build_roof');
  assert(roof.colliders.every(c=>c.enabled&&c.flags.camIgnore));
  assert(!w.ctx.world.canStand(z.toWorld(0,H-.5,0),p.radius,p.height));
  if(follower){
    tick(30);sample();assert(marker().visible);
    assert.equal(marker().userData.walkName,'Lamp');
  }
  for(let n=0;n<90&&z.toLocal(p.pos).z<front+6;n++){
    run(partYaw(h),1);sample();
  }
  stop();tick(20);sample();
  assert(!rooms.roomAt(p.pos));assert(roof.object3D.getObjectByName('house:roof').visible);
  assert(roof.colliders.every(c=>!c.flags.camIgnore));
  close(p.pos.y,1);assert(p.grounded);
  if(follower){
    console.log('Following',face,{frames,off,miss,maxSeparation:+maxSeparation.toFixed(2)});
    assert.equal(miss,0);assert.equal(off,0);assert(maxSeparation<3);
  }
  done();
}
console.log('PASS four editable stilt cottages traversed in both directions'+(follower?' with battle follower':''));
for(const [i,source] of ['compact','module','free'].entries()){
  const h=pt('h','home_house_bakery',[0,1,0],{layout:'empty',doorLeaf:'facade',d:8},[0,37,-77][i]);
  const list=source==='compact'?[h]:source==='free'?[pt('free','home_build_door',[0,1,0],{doorLeaf:'facade'},90)]:
    buildHouseParts(h,'house','Test').map((p,j)=>({...p,id:'m'+j}));
  const ed=editor(course('Facade '+source,list));
  const wall=ed.store.get(list.find(p=>p.props.doorLeaf==='facade'&&!p.props.$modular).id);
  const old=ed.store.toJSON(),door=addLevelDoor(ed,wall);
  assert.equal(door.type,'progress_door');assert.equal(door.props.carry,true);
  assert(door.props.$group);assert.equal(ed.store.get(wall.id).props.$group,door.props.$group);
  assert.equal(addLevelDoor(ed,wall),door);
  assert.equal(ed.history.undoStack.length,1);
  close(door.pos[1],1);
  const level=ed.store.toJSON();
  ed.history.undo();assert.deepEqual(ed.store.toJSON(),old);
  ed.history.redo();assert.deepEqual(ed.store.toJSON(),level);
  level.parts.find(p=>p.type==='start').pos=homeOffset(door,0,0,3.8);
  const {w,p,run,stop,tick,done}=await sim(level);
  const gate=w.entities.find(e=>e.part?.type==='progress_door');
  assert(!gate.info.ok);tick(35);run(partYaw(door)+Math.PI,31);stop();
  assert(!p.dead&&p.grounded&&gate.warnT>0&&!gate.used,'blank door should warn');
  assert(p.pos.distanceTo(gate.pos)<1.02);close(p.pos.y,1.18);
  done();
}
console.log('PASS 3 facade placements, independent undo, no duplicate arch and blank-door feedback');
