// Compare the actual palms with visible triangles of the live view model.
// Test the hand-held item only. Its wrist, sleeve, thumb and opposite hand
// cannot satisfy the contact check in place of a weapon surface.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import {allWeapons} from '../../src/systems/api.js';
seedRandom(4611);
const {registry,THREE:T}=await engine();await registry.ensureAll();
const defs=allWeapons().filter(d=>d.slot!=='back');
const part=(type,pos,scale=[1,1,1])=>({id:type,type,pos,scale,props:{},yaw:0,rot:0});
const stage=(id,first=true)=>makeWorld({name:'At hand',version:1,settings:{sky:'day'},ext:{view:{preset:first?'first':'free'}},
 parts:[part('start',[0,.1,0]),part('block',[0,-2,0],[30,2,30]),...(id?[part('gear_'+id,[0,.1,0])]:[])]});
const dual=['realm_twin_daggers','tide_twin_cutlasses','tide_twin_poppers','volt_stun_tonfas',
 'frost_ice_picks','frost_ski_poles','champ_jump_rope'];
const tri=new T.Triangle(),palm=new T.Sphere(),closest=new T.Vector3(),mat=new T.Matrix4(),inv=new T.Matrix4();
let contacts=0;
function touch(grip,label){
 grip.updateMatrixWorld();
 const wrists=grip.userData.wrists;
 const ignore=new Set();
 for(const hand of wrists)hand.traverse(m=>ignore.add(m));
 for(const [index,h] of wrists.entries()){
  if(!h.visible)continue;
  const skin=h.children[0];
  inv.copy(skin.matrixWorld).invert();
  // Work inside the ellipsoid, allowing for its low poly outline.
  palm.radius=skin.geometry.parameters.radius*.90;
  let hit=false;
  grip.children[0].traverseVisible(m=>{
   if(!m.isMesh||hit||ignore.has(m))return;
   const g=m.geometry,buf=g.attributes.position,idx=g.index,count=idx?.count||buf.count;
   mat.multiplyMatrices(inv,m.matrixWorld);
   const set=(v,i)=>v.fromBufferAttribute(buf,idx?idx.getX(i):i).applyMatrix4(mat);
   for(let i=0;i+2<count;i+=3){
    set(tri.a,i);set(tri.b,i+1);set(tri.c,i+2);
    if(palm.containsPoint(tri.closestPointToPoint(palm.center,closest))){hit=true;break}
   }
  });
  assert(hit,label+' hand '+index+' loses the grip');
  contacts++;
 }
}
{
 const w=await stage();
 try{
  const f=w.ctx.firstPerson,c=w.camera.camera,p=w.player,eq=w.ctx.equipment;
  setInput(w,stubInput());for(let j=0;j<8;j++)w.update(1/60);
  for(const rec of defs){
   for(const id of [...eq.list])eq.remove(id);
   eq.give(rec.id);assert.equal(eq.active,rec.id);
   f.draw(c,p,false);const g=f.gun;
   assert(g?.visible&&g.userData.wrists.length,rec.id);
   if(dual.includes(rec.id)){
    const [right,left]=g.userData.wrists;
    assert(right.position.x<0&&left.position.x>0,rec.id);
   }
   if(['realm_greatsword','realm_claymore'].includes(rec.id)){
    const [right,left]=g.userData.wrists;
    assert(right.position.y-left.position.y>.2,rec.id+' guard and pommel');
   }
   touch(g,rec.id);
  }
  console.log('PASS',defs.length,'handheld records,',dual.length,'paired,',contacts,'idle palms');
 }finally{w.dispose()}
}
for(const first of [false,true])for(const id of ['realm_longbow','realm_flame_bow']){
 const w=await stage(id,first);
 try{
  const f=w.ctx.firstPerson,i=stubInput(),p=w.player,eq=w.ctx.equipment;
  const tick=n=>{for(let j=0;j<n;j++){w.update(1/60);i.clearEdges()}};
  setInput(w,i);tick(24);assert.equal(eq.active,id);
  const arrows=()=>w.entities.filter(e=>e.isProjectile&&e.owner===p).map(e=>e.part.type);
  const rig=(first?f.gun.children[0]:p.model.held).stockDraw;
  assert(rig&&rig.lines.length===2);
  const check=(drawn,label)=>{
   assert.equal(rig.load.visible,drawn,id+' '+label);
   if(first){
    touch(f.gun,id+' '+label);
    assert.equal(f.gun.userData.draw.visible,drawn);
   }
   for(const [k,line] of rig.lines.entries()){
    line.updateMatrix();
    const a=new T.Vector3(0,-.5,0).applyMatrix4(line.matrix);
    const b=new T.Vector3(0,.5,0).applyMatrix4(line.matrix);
    assert(a.distanceTo(new T.Vector3(0,(k?1:-1)*rig.half,rig.rest))<.0001,'loose tip');
    assert(b.distanceTo(rig.load.position)<.0001,'loose nock');
   }
  };
  const quick=id==='realm_flame_bow',n=eq.ammo(id);
  check(false,'ready');
  i.attack.held=i.attack.pressed=true;tick(15);check(true,'draw');
  assert(!arrows().length);
  const z=rig.load.position.z;tick(41);assert(rig.load.position.z<z-.1);
  check(true,'full draw');
  i.attack.held=false;i.attack.released=true;tick(1);
  check(false,'release');assert.deepEqual(arrows(),[quick?'realm_arrow_fire':'realm_arrow_charged']);
  assert.equal(eq.ammo(id),n-1);assert(!w._pErr&&!w.entities.some(e=>e._errd));
  console.log('PASS',first?'first':'free',id,'nock, release and one round');
 }finally{w.dispose()}
}
console.log('PASS',contacts,'hand contacts including moving bows');
