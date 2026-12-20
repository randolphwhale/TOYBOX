// Each room owns its cutaway, even when the roof and individual walls are
// editable terrain. Fading never changes the player's collision mask.
import * as THREE from 'three';
import { mergeStatic } from '../../gfx/actorBatch.js';
import { isHouse, HOME_FACES, ROOM_DOOR, buildingPlan, homeStyle, roomDims } from '../../parts/homePlan.js';

const position=new THREE.Vector3();
const props=e=>e.part.props||{};
const enabled=e=>e && e.alive!==false && !e.inactive;
const saturate=x=>Math.max(0,Math.min(1,x));
const smooth=x=>x*x*(3-2*x);

function doorTick(e,ctx){
  const a=e.object3D?.getObjectByName('door:-1'), b=e.object3D?.getObjectByName('door:1');
  if(!a||!b)return null;
  let open=0;
  return dt=>{
    const p=ctx.player;
    const z=isHouse(e.part.type)?roomDims(e.part).D/2-.1:0;
    const dx=(p?.pos.x||0)-e.pos.x, dz=(p?.pos.z||0)-e.pos.z, dy=(p?.pos.y||0)-e.pos.y;
    const c=Math.cos(e.yaw),s=Math.sin(e.yaw);
    const x=(dx*c-dz*s)/e.scale.x,d=(dx*s+dz*c)/e.scale.z-z;
    const near=p&&!p.dead&&enabled(e)&&dy>-.65&&dy<2.55*e.scale.y&&Math.abs(x)<1.38&&Math.abs(d)<2.05;
    open=saturate(open+dt*(near?6:-3.4));
    a.rotation.y=smooth(open)*1.55;b.rotation.y=-a.rotation.y;
  };
}

// Per-world immutable geometry. A name, group, room save id or adoption
// setting does not change a single triangle. Each clone keeps distinct
// Object3Ds so a panel, finish material or door can change independently.
export function structureMesh(part,ctx){
  const H=ctx.kits?.home;
  if(!H||ctx.settings?.noBatch||part.props?.$look)return;
  const cache=H._shells||=new Map();
  const p=part.props||{};
  const key=JSON.stringify([part.type,p.style,p.exterior,p.trim,p.doorLeaf,p.span,p.shutters,p.w,p.h,p.d,p.glazing,
    p.wall,p.floor,...HOME_FACES.map(s=>p['wall_'+s]),p.inside,p.$modular,p.$homeSide,p.treadCount,p.reverseSteps,p.railCount,part.scale]);
  const template=cache.get(key);
  if(template)return template.clone();
  if(cache.size>=128)return;
  const root=ctx.registry?.getDef?.(part.type)?.buildMesh?.(part,ctx.kit);
  if(!root)return;
  // Only a shape created for this world's prototypes belongs to us.
  // A model can include externally cached meshes or reuse a geometry.
  const shapes=H._shellShapes||=new Set();
  root.traverse(o=>{
    if(!o.geometry||o.geometry.userData.shared||o.userData?.sharedGeo)return;
    shapes.add(o.geometry);
    o.geometry.userData.shared=true;
  });
  cache.set(key,root.clone());
  return root;
}

// Merge a closed shell in the building's own coordinates once, then
// instance that result across repeated buildings. A camera fade, edit,
// moving part or signal restores the individual face meshes for that one
// building. The door leaves and every piece of furniture stay separate.
function streetBatches(H,views){
  const ctx=H.ctx;
  const batches=[],buckets=new Map(),generated=[];
  const blank=new THREE.Matrix4().makeScale(0,0,0);
  const stats={meshes:0,draws:0,active:0};
  if(!ctx.settings?.noBatch&&views.size>=2&&ctx.root){
    for(const v of views.values())for(const e of v.members){
      if(!enabled(e)||e._batched||e._motion||props(e).$hidden||props(e).$motion||props(e).$look||
          !e.object3D?.visible||!e.object3D.parent||!e.isHome)continue;
      const cx=Math.floor(e.pos.x/40),cz=Math.floor(e.pos.z/40);
      e.object3D.updateWorldMatrix(true,true);
      const mat=new THREE.Matrix4().copy(ctx.root.matrixWorld).invert().multiply(e.object3D.matrixWorld);
      const sources=[],key=[cx,cz];
      const walk=obj=>{
        if(!obj.visible||obj.name.startsWith('door:')||obj.userData.noBatch)return;
        if(obj.isMesh&&obj.geometry?.userData?.shared&&!Array.isArray(obj.material)
          &&!obj.material?.transparent&&!obj.material?.userData?.noBatch&&obj.layers.mask===1){
          key.push(obj.geometry.id,obj.material.id,+obj.castShadow,+obj.receiveShadow);
          sources.push({obj,material:obj.material});
        }
        for(const c of obj.children)walk(c);
      };
      walk(e.object3D);
      if(!sources.length)continue;
      const tag=key.join('/');
      if(!buckets.has(tag))buckets.set(tag,[]);
      buckets.get(tag).push({sources,v,e,mat});
    }
  }
  const compressed=new Map();
  for(const [key,rows] of buckets){
    if(rows.length<2)continue;
    // Reuse the exact palette merger already used by the actor renderer.
    const shape=key.split('/').slice(2).join('/');
    let parts=compressed.get(shape);
    if(!parts){
      const {e,sources}=rows[0],group=new THREE.Group();
      const local=new THREE.Matrix4().copy(e.object3D.matrixWorld).invert();
      for(const {obj} of sources){
        const mesh=new THREE.Mesh(obj.geometry,obj.material);
        mesh.castShadow=obj.castShadow;mesh.receiveShadow=obj.receiveShadow;
        mesh.matrixAutoUpdate=false;
        mesh.matrix.multiplyMatrices(local,obj.matrixWorld);
        group.add(mesh);
      }
      generated.push(...mergeStatic(group));
      parts=group.children.filter(m=>m.layers.mask===1);
      compressed.set(shape,parts);
    }
    const list=parts.map(obj=>{
      const mesh=new THREE.InstancedMesh(obj.geometry,obj.material,rows.length);
      mesh.name='home:street';
      mesh.castShadow=obj.castShadow;mesh.receiveShadow=obj.receiveShadow;
      mesh.userData.noBatch=true;
      return mesh;
    });
    rows.forEach(({sources,mat,e,v},i)=>{
      const transforms=list.map((mesh,j)=>{
        const matrix=mat.clone().multiply(parts[j].matrix);
        mesh.setMatrixAt(i,matrix);return {mesh,i,matrix};
      });
      for(const {obj} of sources)obj.visible=false;
      v.instances.set(e,{sources,transforms,live:true,pose:[e.pos.clone(),e.yaw,e.scale.clone()]});
      stats.meshes+=sources.length;stats.active+=sources.length;
    });
    for(const mesh of list){
      mesh.computeBoundingSphere();ctx.root.add(mesh);batches.push(mesh);stats.draws++;
    }
  }
  function sync(v,cut){
    for(const [e,a] of v.instances){
      const on=!cut&&enabled(e)&&e.object3D?.visible&&e.pos.equals(a.pose[0])&&e.yaw===a.pose[1]&&e.scale.equals(a.pose[2])
        &&a.sources.every(s=>s.obj.material===s.material);
      if(a.live===!!on)continue;
      a.live=!!on;stats.active+=a.sources.length*(on?1:-1);
      for(const {mesh,i,matrix} of a.transforms){
        mesh.setMatrixAt(i,on?matrix:blank);mesh.instanceMatrix.needsUpdate=true;
      }
      for(const {obj} of a.sources)obj.visible=!on;
    }
  }
  return {sync,stats,dispose(){
    for(const v of views.values()){sync(v,true);v.instances.clear();}
    for(const mesh of batches){ctx.root.remove(mesh);mesh.dispose();}
    for(const m of generated)m.geometry.dispose();
  }};
}

function fadeFace(face,value){
  // Retain the actual surface material through a transition, including
  // a wallpaper change made halfway through opening the roof.
  if(value===face.value)return;
  face.value=value;
  for(const group of face.groups)group.visible=value<1;
  if(value<=0||value>=1){
    for(const [m,{base,copy}] of face.mats){if(m.material===copy)m.material=base;copy.dispose();}
    face.mats.clear();
    return;
  }
  for(const group of face.groups)group.traverse(o=>{
    if(!o.isMesh||!o.material||Array.isArray(o.material))return;
    let r=face.mats.get(o);
    if(!r||o.material!==r.copy){
      r?.copy.dispose();
      r={base:o.material,copy:o.material.clone()};face.mats.set(o,r);
      r.copy.transparent=true;r.copy.depthWrite=false;o.material=r.copy;
    }
    r.copy.opacity=(1-smooth(value))*r.base.opacity;
  });
}

function openings(z,members){
  const entries=[],windows=[];
  function add(type,side,x,y,d,w=1,h=1,swing=false){
    const at=side==='left'||side==='right'?d:x;
    if(type==='door')entries.push({side,at,half:.9*w,swing,y});
    else if(type==='window')windows.push({side,at,half:.7*w,bottom:y+.87*h,top:y+2.23*h});
  }
  const p=props(z.ent);
  if(!isHouse(z.ent.part.type)){
    if(z.door!=='none')entries.push({side:z.door,at:0,half:ROOM_DOOR/2,y:.2});
  }else if(!p.$modular){
    for(const m of buildingPlan(homeStyle(z.ent.part),roomDims(z.ent.part))){
      if(m.id==='door'&&p.doorLeaf==='facade')continue;
      add(m.id,m.side,m.x,m.y,m.z,1,1,p.doorLeaf==='swing');
    }
  }else for(const e of members){
    if(!enabled(e)||props(e).doorLeaf==='facade')continue;
    const type=e.part.type.slice('home_build_'.length);
    if(type!=='door'&&type!=='window')continue;
    const {x,z:d}=z.toLocal(e.pos);
    const dx=Math.abs(x)-z.W/2,dz=Math.abs(d)-z.D/2;
    const side=dx>dz?x<0?'left':'right':d<0?'back':'front';
    if(Math.abs(Math.max(dx,dz))>.5)continue;
    add(type,side,x,e.pos.y-z.ent.pos.y,d,e.scale.x,e.scale.y,props(e).doorLeaf==='swing');
  }
  z.openings=entries;z.windows=windows;
}

// A camera on the far side of the street can sit just above a house with
// its whole sight line crossing the roof. The normal character silhouette
// then leaves very little of the street visible. Clip the eye-to-lens ray
// against this room in its own frame and lift only the intersected faces.
const faceMask={left:1,right:2,back:4,front:8,roof:16};
const eye={},lens={};
function exterior(z,v,p,cam,ctx){
  if(!cam||!v.faces.size||ctx.camera?.rig?.limits?.seeThrough==='never'||
     ctx.level?.ext?.camera?.seeThrough==='never')return 0;
  const base=z.ent.pos,dist=.5*Math.hypot(z.W,z.D)+.95;
  if(Math.min(cam.x,p.pos.x)>base.x+dist||Math.max(cam.x,p.pos.x)<base.x-dist||
     Math.min(cam.z,p.pos.z)>base.z+dist||Math.max(cam.z,p.pos.z)<base.z-dist)return 0;
  const y=p.pos.y+p.height*.59-base.y,cy=cam.y-base.y;
  const a=z.toLocal(p.pos,eye),b=z.toLocal(cam,lens),dx=b.x-a.x,dz=b.z-a.z;
  if(Math.abs(dx)+Math.abs(dz)<.06)return 0;
  const pad=v.peek ? .54 : .39,rx=z.W*.5+pad,rz=z.D*.5+pad;
  let lo=0,hi=1;
  if(Math.abs(dx)<1e-6){if(Math.abs(a.x)>rx)return 0;}
  else{
    const start=(-rx-a.x)/dx,end=(rx-a.x)/dx;
    lo=Math.max(lo,Math.min(start,end));hi=Math.min(hi,Math.max(start,end));
  }
  if(Math.abs(dz)<1e-6){if(Math.abs(a.z)>rz)return 0;}
  else{
    const start=(-rz-a.z)/dz,end=(rz-a.z)/dz;
    lo=Math.max(lo,Math.min(start,end));hi=Math.min(hi,Math.max(start,end));
  }
  if(lo>=hi)return 0;
  const near=y+(cy-y)*lo,far=y+(cy-y)*hi;
  if(Math.max(near,far)<z.floorY||Math.min(near,far)>z.floorY+z.H+1.66)return 0;
  if(v.members.some(e=>e.isCamBlocker||e.camSolid||e.def?.camSolid||props(e).$camSolid))return 0;
  // A corner can cover the player on both sides. Keep the switch stable
  // for glancing angles and reveal both ends if looking through the room.
  const x1=a.x+dx*lo,x2=a.x+dx*hi,d1=a.z+dz*lo,d2=a.z+dz*hi;
  let mask=faceMask.roof;
  if(Math.min(x1,x2)<-rx+.56)mask|=faceMask.left;
  if(Math.max(x1,x2)> rx-.56)mask|=faceMask.right;
  if(Math.min(d1,d2)<-rz+.56)mask|=faceMask.back;
  if(Math.max(d1,d2)> rz-.56)mask|=faceMask.front;
  return mask;
}

export function attachStructures(H,D){
  const ctx=H.ctx,views=new Map();
  let batches,dirty=false;
  H.structureMesh=structureMesh;
  H.factories.structure=e=>{
    dirty=true;
    return {tick:doorTick(e,ctx),dispose(){dirty=true;}};
  };
  D.roomAt=pos=>{
    if(!pos)return null;
    let best=null;
    for(const z of views.keys()){
      if(!enabled(z.ent)||!z.contains(pos,.19)||pos.y<z.ent.pos.y-.3||pos.y>=z.ent.pos.y+z.H+z.floorY)continue;
      if(!best||z.area()<best.area())best=z;
    }
    return best;
  };
  D.coverAt=pos=>{
    if(!pos)return 0;
    let value=0;
    for(const [z,v] of views){
      if(!enabled(z.ent)||!z.contains(pos,1.15)||pos.y<z.ent.pos.y-.3||pos.y>=z.ent.pos.y+z.H+z.floorY)continue;
      if(props(z.ent).$modular&&!v.members.some(e=>e.part.type==='home_build_roof'&&enabled(e)))continue;
      const {x,z:d}=z.toLocal(pos);
      let cover=Math.abs(x)<=z.W/2+.2&&Math.abs(d)<=z.D/2+.2?1:0;
      for(const op of z.openings||[]){
        const along=op.side==='left'||op.side==='right';
        if(Math.abs((along?d:x)-op.at)>op.half+.18)continue;
        const inside=(along?z.W:z.D)/2+.1-(op.side==='left'||op.side==='back'?-1:1)*(along?x:d);
        if(inside<1.1&&inside> -1.1)cover=smooth(saturate(.5+inside/2.2));
      }
      value=Math.max(value,cover);
    }
    return value;
  };
  function cameraThrough(v,on){
    if(on){
      for(const e of v.members)for(const c of e.colliders||[]){
        if((e===v.members[0]&&c.maxY<=e.pos.y+.22)||v.ignore.has(c))continue;
        v.ignore.set(c,c.flags.camIgnore);c.flags.camIgnore=true;
      }
    }else{
      for(const [c,old] of v.ignore)if(old===undefined)delete c.flags.camIgnore;else c.flags.camIgnore=old;
      v.ignore.clear();
    }
  }
  function reset(v){
    batches?.sync(v,true);cameraThrough(v,false);
    for(const face of v.faces.values())fadeFace(face,0);
    v.faces.clear();v.instances.clear();v.cut=false;v.peek=0;
  }
  function refresh(){
    if(!dirty)return;
    dirty=false;batches?.dispose();
    const children=new Map();
    for(const c of H.list('structure')){
      const id=props(c.ent).$homeAnchor;
      if(!id)continue;
      if(!children.has(id))children.set(id,[]);
      children.get(id).push(c.ent);
    }
    for(const [z,v] of views){
      reset(v);
      v.members=z.structures=[z.ent,...(children.get(props(z.ent).$homeId)||[])];
      for(const e of v.members){
        e.object3D?.traverse(o=>{
          if(!o.name?.startsWith('house:'))return;
          const side=o.name.slice(6);
          if(!HOME_FACES.includes(side)&&side!=='roof')return;
          if(!v.faces.has(side))v.faces.set(side,{groups:[],mats:new Map(),value:0});
          v.faces.get(side).groups.push(o);
        });
      }
      openings(z,v.members);
    }
    batches=streetBatches(H,views);
    D.streetStats=batches.stats;
  }
  function add(z){
    const v={members:[],faces:new Map(),ignore:new Map(),instances:new Map(),cut:false,peek:0,door:doorTick(z.ent,ctx)};
    views.set(z,v);dirty=true;
    return {
      tick(dt){
        refresh();v.door?.(dt);
        const p=ctx.player,cam=ctx.camera?.camera?.position;
        const allowed=enabled(z.ent)&&props(z.ent).cutRoof!==false&&p&&!p.dead;
        const cut=enabled(z.ent)&&((D.active&&D.zone===z)||(allowed&&
          p.pos.y<z.ent.pos.y+z.H+z.floorY-.01&&p.pos.y>=z.ent.pos.y-.15&&z.contains(p.pos,v.cut?.42:.28)));
        const peek=allowed&&!cut&&!D.active?exterior(z,v,p,cam,ctx):0;
        const revealing=!!(cut||peek);
        if(revealing!==!!(v.cut||v.peek))cameraThrough(v,revealing);
        v.cut=cut;v.peek=peek;
        let fading=false;
        if(!revealing)for(const f of v.faces.values())if(f.value>0){fading=true;break;}
        batches?.sync(v,revealing||fading);
        if(!revealing&&!fading)return;
        const origin=D.active&&D.zone===z?z.ent.pos:p?.pos||z.ent.pos;
        const l=cam?z.toLocal(position.copy(cam).sub(origin).add(z.ent.pos)):{x:0,z:1};
        const norm=Math.hypot(l.x,l.z)||1;
        for(const [side,f] of v.faces){
          const roof=side==='roof';
          const axis=side==='left'?-l.x:side==='right'?l.x:side==='back'?-l.z:l.z;
          const hide=peek?(peek&faceMask[side])!==0:cut&&(roof||axis/norm>(f.value>0?.16:.24));
          const delta=dt/(roof?.075:.16);
          fadeFace(f,saturate(f.value+(hide?delta:-delta)));
        }
      },
      dispose(){reset(v);views.delete(z);dirty=true;},
    };
  }
  return {add,refresh,dispose(){batches?.dispose();for(const v of views.values())reset(v);views.clear();
    for(const geometry of H._shellShapes||[])geometry.dispose();
    H._shellShapes?.clear();H._shells?.clear();}};
}
