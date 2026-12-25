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
  const copies=new Map(), center=new Vector4(),radius=Math.min(12,Math.max(.5,+look.radius||2.3));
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
  const paint=m=>{
    if(!m||m.isRawShaderMaterial)return m;
    if(copies.has(m))return copies.get(m);
    const copy=m.clone(),key=m.customProgramCacheKey(),before=m.onBeforeCompile;
    copy.customProgramCacheKey=()=>key+'|passage32|'+(reveal||mode);
    copy.onBeforeCompile=markOccPatched(function(sh,r){
      before.call(this,sh,r);
      if(!sh.fragmentShader.includes('tbOccDither'))patchOccShader(sh);
      if(!sh.fragmentShader.includes('tbOccDither'))return;
      if(!reveal){
        sh.uniforms.uOccEnabled={value:mode==='auto'?1:0};
        return;
      }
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
    copies.set(m,copy);return copy;
  };
  root.traverse(o=>{if(o.isMesh&&!o.userData.tbShape)o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material)});
  e._releasePassage=()=>{for(const m of copies.values())m.dispose();copies.clear();w._passages.delete(e)};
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
