import {Box3,Matrix4,Vector3,Vector4} from 'three';
import {patchOccShader,markOccPatched,OCC} from './occluderFade.js';

export const obstructionChoices=[['auto','Dark shape, and a hole close up'],['outline','Dark shape only'],['opaque','Solid: Lad is out of sight']];
export const modeOf=level=>level.ext?.player?.obstruction||level.ext?.gameObstruction||'auto';

// Opaque blockers draw between Lad's dark shape (10) and the real hero (20).
// The depth test therefore cuts the silhouette to the exact visible mesh.
export function setupPassage(w,e){
  const look=e.part?.props?.$look, mode=look?.obstruction||modeOf(w.level);
  const reveal=look?.passage, root=e.object3D;
  if(!root)return;
  if(reveal||mode==='opaque')root.traverse(o=>{
    if(o.isMesh&&!o.userData.tbShape&&o.renderOrder<10)o.renderOrder=15;
  });
  if(!reveal&&!look?.obstruction)return;
  const center=new Vector4(),radius=Math.min(12,Math.max(.5,+look.radius||2.3));
  if(reveal){
    const state={center,radius,amount:0};
    if(!e.colliders.length){
      // Already-permeable foliage and set dressing have no authored solid.
      // Bound individual meshes in piece space, so moving and rotating work.
      root.updateWorldMatrix(true,true);
      const inv=root.matrixWorld.clone().invert(),bounds=new Box3();
      root.traverse(o=>{
        if(!o.isMesh||!o.geometry||o.userData?.editorOnly)return;
        const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();
        bounds.union(g.boundingBox.clone().applyMatrix4(new Matrix4().multiplyMatrices(inv,o.matrixWorld)));
      });
      if(!bounds.isEmpty())state.bounds=bounds;
    }
    w._passages.set(e,state);
  }
  const release=repaint(root,'passage32|'+(reveal||mode),sh=>{
      if(!reveal){blockerOf(mode)(sh);return}
      // Ordered coverage preserves depth writes, shadows and correct ordering
      // with nested walls. Measure distance on the plane through Lad.
      sh.uniforms.uReveal={value:center};
      sh.uniforms.uRadius={value:radius};
      sh.fragmentShader='uniform vec4 uReveal; uniform float uRadius;\n'+sh.fragmentShader.replace('tbOccDither();',`
        if(uReveal.w>0.001){
          vec3 toLad=uReveal.xyz-cameraPosition;
          vec3 ray=normalize(vTbOccW-cameraPosition);
          float distanceToPath=length(toLad-ray*max(dot(toLad,ray),0.0));
          float clear=uReveal.w*${reveal==='whole'?'0.73':'(1.0-smoothstep(0.62*uRadius,uRadius,distanceToPath))'};
          if(tbOccB4(gl_FragCoord.xy/max(1.0,uOccQ.z))<clear)discard;
        }`);
  });
  e._releasePassage=()=>{release();w._passages.delete(e)};
}
const blockerOf=mode=>sh=>{sh.uniforms.uOccEnabled={value:mode==='auto'?1:0}};
// Gives every mesh under root its own copy of its material, with edit(shader) worked into it. Returns the way to throw the copies away.
function repaint(root,name,edit,tune){
  const copies=new Map();
  const paint=m=>{
    if(!m||m.isRawShaderMaterial)return m;
    if(copies.has(m))return copies.get(m);
    const copy=m.clone(),key=m.customProgramCacheKey(),before=m.onBeforeCompile;
    copy.customProgramCacheKey=()=>key+'|'+name;
    copy.onBeforeCompile=markOccPatched(function(sh,r){
      before.call(this,sh,r);
      if(!sh.fragmentShader.includes('tbOccDither'))patchOccShader(sh);
      if(sh.fragmentShader.includes('tbOccDither'))edit(sh);
    });
    tune?.(copy);copies.set(m,copy);return copy;
  };
  root.traverse(o=>{if(o.isMesh&&!o.userData.tbShape)o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material)});
  return ()=>{for(const m of copies.values())m.dispose();copies.clear()};
}
// The Camera setting for a model that stands for several pieces at once (terrain/joins.js): what setupPassage does for one piece.
export function obstruct(w,root,look){
  const mode=look?.obstruction||modeOf(w.level);
  if(mode==='opaque')root.traverse(o=>{if(o.isMesh&&o.renderOrder<10)o.renderOrder=15});
  return look?.obstruction?repaint(root,'passage32|'+mode,blockerOf(mode)):null;
}

// ---------- false blocks inside a joined shape (terrain/joins.js) ----------
// The joined shape has no walls where a false block meets the others. From outside nobody can tell; from inside, the ground beside it would be
// hollow. So the shape without the false block is built as well, cut down to the part that borders on it, and shown while Lad or the camera is
// in there. A block that reveals the path also clears its own part of the joined shape, the way it would clear itself.
//   members: the entities; fake: '' | 'plain' (never shows itself) | 'reveal', per member; blocks: their boxes in the model's frame, in metres;
//   build(blocks): the same model for fewer blocks
const SLOTS=4,ROUND=.2,NEAR=.4; // at most four blocks clear at a time; how far a block's lip and rounded edges reach past its box; how much of the ground beside it comes along
export function passageThrough(w,{model,members,fake,blocks,scale,build}){
  const unit=(v,add=0)=>new Vector3(...v.map((x,i)=>(x+add)/scale[i]));
  // a side that borders on nothing goes on as far as the lip and the ledges stick out there
  const free=(i,end,way)=>blocks[i][end].map((v,a)=>{
    const met=!blocks[i].land&&blocks.some((b,j)=>j!==i&&[0,1,2].every(k=>k===a?Math.abs(b[end==='lo'?'hi':'lo'][k]-v)<.1||(b.lo[k]<v+way*.01&&b.hi[k]>v+way*.01):b.lo[k]<blocks[i].hi[k]-.02&&b.hi[k]>blocks[i].lo[k]+.02));
    return v+way*(met?-.02:ROUND)});
  const rooms=fake.flatMap((kind,i)=>kind?[{i,kind,e:members[i],lo:unit(blocks[i].lo,-ROUND),hi:unit(blocks[i].hi,ROUND),in:[unit(blocks[i].lo,.02),unit(blocks[i].hi,-.02)],all:[unit(free(i,'lo',-1)),unit(free(i,'hi',1))]}]:[]);
  const frame=new Matrix4(),lad=new Vector3(),eye=new Vector3(),painted=[],release=[];
  const clears=(root,skip,tune)=>{
    const u={uJoinFrame:{value:frame},uJoinAt:{value:[]},uJoinLo:{value:[]},uJoinHi:{value:[]},uJoinHow:{value:[]},uEyeIn:{value:0},uEyeLo:{value:new Vector3()},uEyeHi:{value:new Vector3()}};
    for(let k=0;k<SLOTS;k++){u.uJoinAt.value.push(new Vector4());u.uJoinLo.value.push(new Vector3());u.uJoinHi.value.push(new Vector3());u.uJoinHow.value.push(new Vector4())}
    painted.push({u,skip,own:!tune});
    release.push(repaint(root,'joinPassage',sh=>{
      Object.assign(sh.uniforms,u);
      sh.fragmentShader=`uniform mat4 uJoinFrame; uniform vec4 uJoinAt[${SLOTS}]; uniform vec3 uJoinLo[${SLOTS}]; uniform vec3 uJoinHi[${SLOTS}]; uniform vec4 uJoinHow[${SLOTS}]; uniform float uEyeIn; uniform vec3 uEyeLo; uniform vec3 uEyeHi;\n`+sh.fragmentShader.replace('tbOccDither();',`
        // With the camera inside a false block nothing of it shows: its walls look outward, but the ledges between its layers would hang in the air as lines
        if(uEyeIn>0.5){vec3 q=(uJoinFrame*vec4(vTbOccW,1.0)).xyz;if(all(greaterThan(q,uEyeLo))&&all(lessThan(q,uEyeHi)))discard;}
        if(uJoinAt[0].w>0.001){
          vec3 inJoin=(uJoinFrame*vec4(vTbOccW,1.0)).xyz; float clear=0.0;
          for(int i=0;i<${SLOTS};i++){
            if(uJoinAt[i].w<=0.001||any(lessThan(inJoin,uJoinLo[i]))||any(greaterThan(inJoin,uJoinHi[i])))continue;
            vec3 toLad=uJoinAt[i].xyz-cameraPosition, ray=normalize(vTbOccW-cameraPosition);
            float off=length(toLad-ray*max(dot(toLad,ray),0.0));
            clear=max(clear,uJoinAt[i].w*(uJoinHow[i].y>0.5?0.73:1.0-smoothstep(0.62*uJoinHow[i].x,uJoinHow[i].x,off)));
          }
          if(tbOccB4(gl_FragCoord.xy/max(1.0,uOccQ.z))<clear)discard;
        }
        tbOccDither();`);
    },tune));
  };
  // the ground beside these rooms, as it is without them
  const beside=(of,skip)=>{
    const near=(b,r)=>[0,1,2].every(a=>b.lo[a]<blocks[r.i].hi[a]+1&&b.hi[a]>blocks[r.i].lo[a]-1),out=new Set(of.map(r=>r.i));
    const rest=blocks.filter((b,i)=>!out.has(i)&&of.some(r=>near(b,r)));if(!rest.length)return null;
    rest.like=model.userData.measured;
    const g=build(rest),boxes=of.map(r=>[unit(blocks[r.i].lo,-NEAR),unit(blocks[r.i].hi,NEAR)]);
    g.traverse(o=>{if(!o.isMesh)return;o.geometry=cut(o.geometry,boxes);o.castShadow=false;o.userData.noBatch=true});
    clears(g,skip,m=>{m.polygonOffset=true;m.polygonOffsetFactor=1;m.polygonOffsetUnits=2});
    g.visible=false;g.userData.onCall=true;model.add(g);return g;
  };
  // (blocks at angles to each other each draw themselves, so only the block itself has to clear: the ground beside it stays)
  const own=blocks[0]?.land?rooms.map(r=>model.children[r.i]):[model];
  for(const m of own){m.traverse(o=>{if(o.isMesh)o.userData.noBatch=true});clears(m,null)}
  const plain=rooms.filter(r=>r.kind==='plain'),walls=[];
  if(plain.length)walls.push({of:plain,g:beside(plain,null)});
  for(const r of rooms)if(r.kind==='reveal')walls.push({of:[r],g:beside([r],r)});
  const inside=(p,r)=>p.x>r.lo.x&&p.y>r.lo.y&&p.z>r.lo.z&&p.x<r.hi.x&&p.y<r.hi.y&&p.z<r.hi.z;
  return {
    rooms,walls,
    update(camera){
      model.updateWorldMatrix(true,false);frame.copy(model.matrixWorld).invert();
      const p=w.player;if(p?.pos){lad.set(0,p.height*.5,0);if(p.gravityFrame)lad.applyQuaternion(p.gravityFrame.q);lad.add(p.pos).applyMatrix4(frame)}
      if(camera)eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(frame);
      const open=[];for(const r of rooms){r.state=r.kind==='reveal'?w._passages.get(r.e):null;if(r.state?.amount>.001)open.push(r)}
      open.sort((a,b)=>b.state.amount-a.state.amount);
      const seen=camera&&rooms.find(r=>eye.x>r.in[0].x&&eye.y>r.in[0].y&&eye.z>r.in[0].z&&eye.x<r.in[1].x&&eye.y<r.in[1].y&&eye.z<r.in[1].z);
      for(const {u,skip,own} of painted){
        u.uEyeIn.value=seen?1:0;if(seen){const [lo,hi]=own?seen.all:seen.in;u.uEyeLo.value.copy(lo);u.uEyeHi.value.copy(hi)}
        const now=open.filter(r=>r!==skip);
        for(let k=0;k<SLOTS;k++){const r=now[k],at=u.uJoinAt.value[k];if(!r){at.w=0;continue}
          at.copy(r.state.center);u.uJoinLo.value[k].copy(r.lo);u.uJoinHi.value[k].copy(r.hi);u.uJoinHow.value[k].set(r.state.radius,r.e.part.props.$look.passage==='whole'?1:0,0,0)}
      }
      for(const {of,g} of walls)if(g)g.visible=of.some(r=>r.state?.amount>.001||p?.pos&&inside(lad,r)||camera&&inside(eye,r));
    },
    dispose(){for(const f of release)f()},
  };
}
// only the triangles that reach into one of the boxes
function cut(g,boxes){
  const p=g.attributes.position,ix=g.index?g.index.array:Array.from({length:p.count},(_,i)=>i),keep=[];
  for(let i=0;i<ix.length;i+=3){
    const t=[ix[i],ix[i+1],ix[i+2]],low=f=>Math.min(...t.map(f)),high=f=>Math.max(...t.map(f)),X=v=>p.getX(v),Y=v=>p.getY(v),Z=v=>p.getZ(v);
    if(boxes.some(([lo,hi])=>high(X)>lo.x&&low(X)<hi.x&&high(Y)>lo.y&&low(Y)<hi.y&&high(Z)>lo.z&&low(Z)<hi.z))keep.push(...t);
  }
  g.setIndex(keep);return g;
}
const axis=new Vector3(),mid=new Vector3(),point=new Vector3(),matrix=new Matrix4();
export function updatePassages(w,p,dt){
  OCC.uOccEnabled.value=modeOf(w.level)==='auto'?1:0;
  if(!w._passages.size||!p)return;
  axis.set(0,1,0);
  if(p.gravityFrame)axis.applyQuaternion(p.gravityFrame.q);
  mid.copy(p.pos).addScaledVector(axis,p.height*.5);
  for(const [e,s] of w._passages){
    let inside=false;
    if(!e.inactive&&e.alive!==false&&s.bounds){
      e.object3D.updateWorldMatrix(true,false);matrix.copy(e.object3D.matrixWorld).invert();
      for(let j=-1;j<=1;j++){
        point.copy(mid).addScaledVector(axis,j*p.height*.49).applyMatrix4(matrix);
        if(s.bounds.containsPoint(point)){inside=true;break}
      }
    }
    if(!e.inactive&&e.alive!==false)for(const c of e.colliders){
      if(c.removed)continue;
      for(let j=-1;j<=1;j++){
        const h=j*p.height*.4;
        if(c.containsPoint(mid.x+axis.x*h,mid.y+axis.y*h,mid.z+axis.z*h)){inside=true;break}
      }
      if(inside)break;
    }
    s.amount=inside?Math.min(1,s.amount+dt*8):Math.max(0,s.amount-dt*6);
    s.center.set(mid.x,mid.y,mid.z,s.amount);
  }
}
