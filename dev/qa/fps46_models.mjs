// Project actual mesh vertices in a game-world camera. This checks the
// central ray, lens intersection and cover, not artistic merit or FPS.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {engine,makeWorld,stubInput,setInput,opt} from './lib.mjs';
import {allWeapons} from '../../src/systems/api.js';

const {registry,THREE:T}=await engine();await registry.ensureAll();
const csv=opt('csv','');
const defs=allWeapons().filter(d=>d.slot!=='back');
const poses=[[false,76,1.56],[true,76,1.56],[false,55,1.33],[true,55,1.33],[false,96,1.78]];
const tests=['open','front','angle','jamb'];
const rows=[],bad=[];
const v=new T.Vector3(),ray=new T.Raycaster(),screen=new T.Vector2(),world=new T.Vector3();
const part=(type,pos,scale=[1,1,1],yaw=0)=>({id:type+pos[0],type,pos,scale,props:{},yaw,rot:0});
const obstacles={
 open:[],
 front:[part('block',[0,0,.9],[3,3,.48])],
 angle:[part('block',[0,0,.9],[3,3,.32],-.53)],
 jamb:[part('block',[-.41,0,.48],[.17,3,.13])]
};
for(const fixture of tests){
 const w=await makeWorld({name:'Front rank',version:1,settings:{sky:'day'},ext:{view:{preset:'first'}},
  parts:[part('start',[0,.1,0]),part('block',[0,-2,0],[30,2,30]),...obstacles[fixture]]});
 let scoped=0;const begin=rows.length;
 try{
  const f=w.ctx.firstPerson,c=w.camera.camera,p=w.player,eq=w.ctx.equipment,lo=p.loadout,i=stubInput();
  setInput(w,i);for(let j=0;j<8;j++)w.update(1/60);
  assert(f.active&&c.isCamera);
  const open=fixture==='open',front=fixture==='front';
  if(!open&&fixture!=='jamb')assert(w.ctx.world.raycast(c.position,c.getWorldDirection(new T.Vector3()),1.6));
  for(const rec of defs){
   if(!open&&rec.kind!=='ranged'&&rec.id!=='base_steel_sword'&&rec.id!=='base_pickaxe')continue;
   for(const id of [...eq.list])eq.remove(id);
   eq.give(rec.id);assert.equal(eq.active,rec.id);
   for(const [aim,fov,aspect] of open?poses:poses.slice(0,2)){
    c.aspect=aspect;c.fov=aim?fov*(rec.zoom||.72):fov;c.updateProjectionMatrix();c.updateMatrixWorld();
    lo.aiming=aim;
    const states=['ready'];
    if(!open||rec.id.startsWith('gallery_')){
     if(rec.clip)states.push('cycle');
     if(rec.charge||rec.id.startsWith('champ_archery')||rec.id==='champ_javelin_thrower')states.push('draw');
     states.push('kick');
    }
    for(const pose of states){
     lo.reloadT=pose==='cycle'?rec.reload*.5:0;
     lo.charge=pose==='draw'?1:0;
     f.shotAt=pose==='kick'?w.ctx.time:-1;
     lo.cycled=pose==='kick'?rec.id:null;lo.cycledAt=f.shotAt;
     f.draw(c,p,aim);
     assert(f.models.size<=8);
     const g=f.gun;
     if(f.scoped){assert(!g?.visible);scoped++;continue}
     assert(g.visible);g.updateMatrixWorld();
     for(const hand of g.userData.wrists??[]){
      if(!hand.visible)continue;
      const cuff=hand.userData.cuff;
      v.set(0,.11,0).applyMatrix4(cuff.matrixWorld).project(c);
      assert(v.y< -1.2,rec.id+' sleeve ends in view');
     }
     if(rec.id.startsWith('gallery_'))assert.equal(g.userData.flash?.visible,pose==='kick');
     let count=0,near=0,visible=0,blocked=0,x1=1,y1=1,x2=-1,y2=-1;
     g.traverseVisible(m=>{
      const list=m.geometry?.attributes?.position;if(!list)return;
      const mat=new T.Matrix4().multiplyMatrices(c.matrixWorldInverse,m.matrixWorld);
      for(let j=0;j<list.count;j++){
       count++;v.fromBufferAttribute(list,j).applyMatrix4(mat);
       if(-v.z<c.near){near++;continue}
       if(!open){
        world.copy(v).applyQuaternion(c.quaternion);
        const len=world.length();
        const h=w.ctx.world.raycast(c.position,world.multiplyScalar(1/len),len-.001,undefined,{ignore:p});
        if(h)blocked++;
       }
       v.applyMatrix4(c.projectionMatrix);
       if(Math.abs(v.x)<1&&Math.abs(v.y)<1)visible++;
       x1=Math.min(x1,v.x);y1=Math.min(y1,v.y);x2=Math.max(x2,v.x);y2=Math.max(y2,v.y);
      }
     });
     ray.setFromCamera(screen,c);
     const hit=ray.intersectObject(g,true).filter(h=>h.object.visible&&h.distance>c.near).length;
     const row=[fixture,rec.id,pose,+aim,fov,aspect,count,near,...[visible/count,x1,y1,x2,y2].map(x=>x.toFixed(3)),hit,blocked];
     rows.push(row);
     if(!count||near||hit||blocked||pose==='ready'&&visible/count<.25||front&&!(f.cover<.5))bad.push(row);
    }
   }
  }
  console.log(fixture,rows.length-begin,'visible,',scoped,'scope poses');
 }finally{w.dispose()}
}
for(const r of bad.slice(0,15))console.log('FAIL',r.join(','));
console.log(defs.length,'handheld records,',rows.length,'poses,',bad.length,'failed');
if(csv)writeFileSync(csv,'scene,id,pose,aim,fov,aspect,vertices,near,visible,x1,y1,x2,y2,reticle,cover\n'+rows.map(r=>r.join(',')).join('\n')+'\n');
if(bad.length)process.exitCode=1;
