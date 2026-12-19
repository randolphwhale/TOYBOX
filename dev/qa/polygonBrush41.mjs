// Exercise the editor's real placement, raycasts, transforms and history in
// Node 22.15+ without constructing browser controls. The browser suite checks
// the same route through the actual UI. Treat the editor CSS import as inert.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {engine,seedRandom} from './lib.mjs';
import {EditorScene,partBase} from '../../src/editor/EditorScene.js';
import {History} from '../../src/editor/History.js';
import {LevelStore} from '../../src/core/LevelStore.js';
import {partYaw} from '../../src/core/math.js';
import {cleanArt,layer} from '../../src/parts/polygonDecor.js';
import {drawingBrush} from '../../src/editor/PolygonLibrary.js';

const css=registerHooks({load(url,ctx,next){
 if(url.endsWith('.css'))return {format:'module',shortCircuit:true,source:''};
 return next(url,ctx);
}});
const {Editor}=await import('../../src/editor/Editor.js');
css.deregister();
const {registry,kit,THREE:T}=await engine();
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const art=cleanArt({id:'offset',name:'High perch',pivot:[-1.4,1.5,-.7],
 layers:[layer([[0,0],[2,0],[1.75,1.25],[.2,1.5]],'#f9da42',.1,.4)]});
const scale=[1.25,.8,1.5],props={$art:art,$look:{colors:{f9da42:'#8038a4'}}};
const source={id:'model',type:'polygon_decor',pos:[80,1.2,90],rot:1,yaw:17,scale,props};
const floor=(id,x,z,y,size=80)=>({type:'block',id,pos:[x,y-1,z],scale:[size,1,size],rot:0,yaw:0,props:{}});
const def=registry.getDef(source.type);
const noop=()=>{};
const close=(a,b,t=.001)=>assert.ok(Math.abs(a-b)<t,a+' should be '+b);
const checks=(a,b,t)=>a.forEach((v,i)=>close(v,b[i],t));
function actual(p){
 const g=new T.Group();g.add(def.buildMesh(p,kit));g.position.set(...p.pos);
 g.rotation.y=partYaw(p);g.scale.set(...p.scale);g.updateMatrixWorld(true);
 const b=new T.Box3().setFromObject(g),c=b.getCenter(vec());c.y=b.min.y;
 return c.toArray();
}
function editor(ground=[floor('slab',0,0,0)]){
 const scene3d=new EditorScene(new T.Scene(),registry,kit);
 const store=new LevelStore({name:'Brush stand',version:1,settings:{},parts:[source,...ground]});
 for(const p of store.parts)scene3d.add(p);
 const e=Object.assign(Object.create(Editor.prototype),{
  scene3d,store,registry,kit,history:new History(store),camera:new T.PerspectiveCamera(),downRay:new T.Raycaster(),
  selection:new Set(),tool:'select',prefs:{sounds:false},pathFollow:true,pathSpacing:4,
  pathPts:[],scatterSet:[],scatterOpt:{count:1,radius:.5,yaw:false,jitter:0},
  snap:false,mouse:{},layerY:0,
  ui:{toast:noop,refreshTools:noop,refreshPalette:noop,schedulePanel:noop},
  setSelection(ids){this.selection=new Set(ids)},clearSelection(){this.selection.clear()},
  clearBrushGfx:noop,refreshHover:noop,updateGizmo:noop,refreshGhostType:noop,refreshPreviewPill:noop,
  cancelGesture:noop,addRecent:noop
 });
 e.pickType(source.type,drawingBrush(source));
 return e;
}
const check=(p,y,scaled=scale)=>{
 assert.deepEqual(p.props,props);assert.deepEqual(p.scale,scaled);
 const c=actual(p);close(c[1],y);checks(partBase(def,p),c);
};
const e=editor();
const original=e.store.toJSON();
e.hitPart=()=>({id:'slab',hit:{point:vec(0,0,0)}});
const placed=e.computePlacement(true);
check({...e.placePart(),...placed},0);
console.log('Surface pivot',placed.pos,'base offset',placed.baseOffset);
const path=[[0,1.2,0],[12,1.2,0],[15,1.2,12],[25,1.2,10]];
e.pathPts=path;
const cells=e.pathSamplesFor(path);
console.log('Path pivot heights',cells.map(c=>c.pos[1]));
for(const cell of cells)check({...e.placePart(),...cell},0);
assert.ok(new Set(cells.map(c=>Math.round(partYaw(c)*180/Math.PI))).size>=5);
e.finishPath();
const row=e.store.parts.slice(original.parts.length);
assert.equal(row.length,cells.length);
row.forEach((p,i)=>{check(p,0);checks(p.pos,cells[i].pos);close(partYaw(p),partYaw(cells[i]))});
assert.notEqual(row[0].props.$art,row[1].props.$art);
e.history.undo();assert.deepEqual(e.store.toJSON(),original);
e.pathFollow=false;
for(const c of e.pathSamplesFor([[0,4,0],[9,4,0]]))close(c.pos[1],4);
console.log('PASS curved path, rotating offset, independent ownership, Undo and path without ground follow');
// Separate narrow pads under the displaced feet. Sampling under the pivot
// itself would return no contact, even with the correct vertical offset.
const line=[[0,1.2,-5],[12,1.2,-5]];
const pads=e.pathSamplesFor(line).map((c,i)=>{
 const [x,,z]=actual({...e.placePart(),...c});
 return floor('post'+i,x,z,.4+i*.15,.6);
});
const p=editor(pads);const step=p.pathSamplesFor(line);
step.forEach((c,i)=>check({...p.placePart(),...c},.4+i*.15));
p.pathSpacing=0;
const yaw=partYaw(source),width=Math.abs(2*scale[0]*Math.cos(yaw))+Math.abs(.4*scale[2]*Math.sin(yaw));
close(p.pathDefaultSpacing(),width,.0011);
console.log('PASS narrow remote supports, yaw-aware automatic spacing',p.pathDefaultSpacing());
const low=editor(),below={...art,pivot:[.29,-2,.38]};
low.pickType('polygon_decor',{props:{$art:below},scale,rot:2,yaw:32});
const lowCells=low.pathSamplesFor([[1,-1.6,2],[8,-1.6,6]]);
for(const c of lowCells)close(actual({...low.placePart(),...c})[1],0);
low.pickType('block',{props:{},scale:[3,1,2],rot:1,yaw:0});
const block=low.placePart(),blockMesh=low.def('block').buildMesh(block,kit);
const depth=new T.Box3().setFromObject(blockMesh).getSize(vec()).z;
close(low.pathDefaultSpacing(),depth*block.scale[2]);
for(const c of low.pathSamplesFor([[0,.9,-1],[8,.9,-1]])){close(c.pos[1],0);close(partYaw(c),Math.PI/2)}
console.log('PASS pivot below feet and ordinary block path spacing, ground and facing');
const unseed=seedRandom(3701);
try{
 e.tool='scatter';e.scatterSet=['polygon_decor'];e.scatterHover=()=>vec(0,0,0);
 const stroke=()=>{
  e.scatterBegin();e.scatterEnd();e.ptr=null;
  const q=e.store.parts.at(-1);e.history.undo();assert.deepEqual(e.store.toJSON(),original);return q;
 };
 const match=stroke();check(match,0);close(partYaw(match),partYaw(source));
 const [cx,,cz]=actual({...e.placePart(),pos:[0,0,0]});
 const raised=editor([floor('pedestal',cx,cz,1.7,1.3)]);
 raised.tool='scatter';raised.scatterHover=e.scatterHover;
 raised.scatterBegin();raised.scatterEnd();
 check(raised.store.parts.at(-1),1.7);
 console.log('PASS scatter over a raised pad under the rotated feet, with no floor below pivot');
 e.scatterOpt.yaw=true;e.scatterOpt.jitter=.35;
 let min=Infinity,max=0;
 const turns=new Set();
 for(let i=0;i<30;i++){
  const q=stroke();check(q,0,q.scale);
  const k=q.scale[0]/scale[0];min=Math.min(min,k);max=Math.max(max,k);
  q.scale.forEach((n,i)=>close(n,scale[i]*k,.002));turns.add(q.rot);
 }
 assert.equal(turns.size,4);assert.ok(min>=.649&&min<.85&&max>1.2&&max<1.351);
 console.log('PASS scatter at source facing, 30 sampled turns and jitter range',min,max);
 e.scatterOpt.yaw=false;e.scatterOpt.jitter=0;
 e.pickType('flowers');assert.ok(e.scatterTypes().includes('polygon_decor'));
 const mix=e.scatterTypes();let drawings=0,flowers=0;
 for(let i=0;i<20;i++){
  const q=stroke();
  if(q.type==='polygon_decor'){check(q,0);close(partYaw(q),partYaw(source));drawings++}
  else if(q.type==='flowers'){assert.deepEqual(q.scale,[1,1,1]);flowers++}
 }
 assert.ok(drawings&&flowers);
 console.log('PASS mixed brush with retained design, distinct ordinary parts and Undo',mix,drawings,flowers);
 e.store.patchParts([{id:'model',patch:{props:{$art:{...art,name:'Updated'}}}}]);
 assert.equal(e.scatterDrawing().props.$art.name,'Updated');
 e.toggleScatter(source.type);assert.deepEqual(e.scatterTypes(),['flowers']);
 e.pickType(source.type,{...drawingBrush(source,true),fromEyedropper:true});
 assert.ok(e.scatterTypes().includes(source.type));assert.equal(e.scatterDrawing().props.$art.id,'');
 console.log('PASS linked brush tracks source changes, explicit removal and unlinked eyedropper');
 const s=editor();
 s.setSelection([source.id]);
 const stamp=s.saveStamp('High perch');
 assert.ok(stamp);const proto=stamp.buildMesh(null,kit);
 const bounds=new T.Box3().setFromObject(proto),base=bounds.getCenter(vec());base.y=bounds.min.y;
 checks(stamp.baseFor(),base.toArray());checks(stamp.size,bounds.getSize(vec()).toArray());
 assert.equal(proto.children[0].children[0].children[0].material.color.getHexString(),'8038a4');
 const before=s.scaleFrame().pos;
 s.scaleSelectionBy(1.25);
 checks(s.scaleFrame().pos,before,.002);
 s.history.undo();assert.deepEqual(s.store.toJSON(),original);
 console.log('PASS saved stamp matches the measured base, size and colour. Resize retains footing and Undo restores it');
}finally{unseed()}
