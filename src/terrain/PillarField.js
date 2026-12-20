// Dense runs may have thousands of individually landable pillars. Keep
// collision independent of the lens and share a single indexed surface.
// Only its index changes with the view. No geometry churn during movement.
import * as T from 'three';
import {TRI_BUDGET} from '../core/constants.js';

const N=24, stride=N*2+(N+1)*2;
const pos0=new T.Vector3(), local=new T.Vector3(), box=new T.Box3();
const view=new T.Matrix4(), clip=new T.Matrix4(), frustum=new T.Frustum();
const radial=Array.from({length:N+1},(_,i)=>[Math.sin(i*2*Math.PI/N),Math.cos(i*2*Math.PI/N)]);
// Use the projected radius to limit the silhouette error. Below a
// pixel, reserve the visible cap and all walls even in the largest row.
const detail=r=>r>=16?24:r>=6?12:r>=2?8:r>=1?6:r>=.25?4:3;
const cost=n=>n===3?7:n===0?0:4*n-4;
const unit=new T.CylinderGeometry(1,1.05,1,N).translate(0,.5,0);
const unitMesh=new T.Mesh(unit,new T.MeshBasicMaterial());
const inverse=new T.Matrix4(),localRay=new T.Ray();
class PillarMesh extends T.Mesh {
  // Editor picks still follow a full cylinder after an overview, even
  // if the cast arrives before the next render of the closer view.
  raycast(raycaster,hits) {
    inverse.copy(this.matrixWorld).invert();
    localRay.copy(raycaster.ray).applyMatrix4(inverse);
    for (const c of this.cells) {
      if(!localRay.intersectsBox(c.box))continue;
      for(let i=c.first;i<c.end;i++){
        const p=this.pillars[i], start=hits.length;
        unitMesh.matrixWorld.makeScale(p.rx,p.y,p.rz).setPosition(p.x,p.base,p.z).premultiply(this.matrixWorld);
        unitMesh.raycast(raycaster,hits);
        for(let j=start;j<hits.length;j++){hits[j].object=this;hits[j].instanceId=i}
      }
    }
  }
}
export class PillarField extends T.LOD {
  constructor(parts,scale,info) {
    super();
    if(!parts)return;
    this.name='Stepping pillars';
    const count=parts.length,geo=new T.BufferGeometry();
    const [sx,sy,sz]=scale;
    const cells=[],size=count*stride*3,P=new Float32Array(size),A=new Float32Array(size),UV=new Float32Array(count*stride*2);
    const soil=info.side.map?!!info.side.map.userData.soil:info.vTile>=3;
    const sideTile=info.sideTile||2,topTile=info.topTile||2,vTile=info.vTile||4;
    let v=0;
    const add=(x,y,z,nx,ny,nz,u,w)=>{
      P[v*3]=x;P[v*3+1]=y;P[v*3+2]=z;
      const k=1/(Math.hypot(nx,ny,nz)||1);
      A[v*3]=k*nx;A[v*3+1]=k*ny;A[v*3+2]=k*nz;
      UV[v*2]=u;UV[v*2+1]=w;v++;
    };
    for (let i=0;i<count;i++) {
      const p=parts[i],{x,y,z,base,r}=p;
      const rx=p.rx=r/sx,rz=p.rz=r/sz;
      if(!i||i-cells.at(-1).first>=12||base!==parts[i-1].base)
        cells.push({box:new T.Box3(),first:i,level:0});
      cells.at(-1).end=i+1;
      const b=cells.at(-1).box;
      b.expandByPoint(pos0.set(x-rx*1.05,base,z-rz*1.05));
      b.expandByPoint(pos0.set(x+rx*1.05,base+y,z+rz*1.05));
      // Top and underside have independent normals and world-scale UVs.
      for(const end of [1,0])for(let j=0;j<N;j++){
        const [a,b]=radial[j],k=end?1:1.05;
        const tile=end?topTile:sideTile, u=a*r*k/tile;
        const v=!end&&soil?b*r*k/vTile-512:b*r*k/tile;
        add(x+rx*k*a,base+end*y,z+rz*k*b,0,end?1:-1,0,u,v);
      }
      // A level circular rim is an affine UV case. The shader repeats
      // the lower half of the soil texture, so a single continuous strip
      // preserves the lip at full density and at every overview distance.
      const drop=y*sy;
      for(const h of [0,drop])for(let j=0;j<=N;j++){
        const [a,b]=radial[j], k=1+.05*h/drop;
        add(x+rx*k*a,base+y-h/sy,z+rz*k*b,a*sx,.05*r/y,b*sz,j*2*Math.PI*r/(N*sideTile),
          1-h/vTile);
      }
    }
    for(const c of cells)c.sphere=c.box.getBoundingSphere(new T.Sphere());
    geo.setAttribute('position',new T.BufferAttribute(P,3));
    geo.setAttribute('normal',new T.BufferAttribute(A,3));
    geo.setAttribute('uv',new T.BufferAttribute(UV,2));
    geo.setIndex(new T.BufferAttribute(new (v>65535?Uint32Array:Uint16Array)(TRI_BUDGET.max*3),1).setUsage(T.DynamicDrawUsage));
    geo.userData.worldUV=true;geo.computeBoundingBox();geo.computeBoundingSphere();
    const mesh=new PillarMesh(geo,[info.top,info.side]);
    mesh.cells=cells;mesh.pillars=parts;mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.noBatch=true;mesh.name='Pillar row';
    this.add(mesh);
    this._init();
    this.update(null);
  }
  _init(){
    this._clip=new T.Matrix4();
    this._fresh=true;
  }
  copy(from) {
    T.Object3D.prototype.copy.call(this,from,false);
    const src=from.children[0],m=src.clone(false);
    m.cells=src.cells.map(c=>({...c,level:0}));m.pillars=src.pillars;
    // Independent draw lists for previews or placements. Vertex data is immutable.
    const g=src.geometry;
    m.geometry=new T.BufferGeometry();
    for(const [k,a] of Object.entries(g.attributes))m.geometry.setAttribute(k,a);
    m.geometry.boundingBox=g.boundingBox.clone();m.geometry.boundingSphere=g.boundingSphere.clone();
    m.geometry.userData={...g.userData};m.geometry.setIndex(g.index.clone());
    this.add(m);this._init();this.update(null);return this;
  }
  update(camera) {
    const mesh=this.children[0], cells=mesh.cells;
    if(camera){
      view.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
      clip.multiplyMatrices(camera.projectionMatrix,view);
      if(!this._fresh&&this._clip.equals(clip))return;
      this._clip.copy(clip);this._fresh=false;
      frustum.setFromProjectionMatrix(clip);
      local.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      const f=Math.abs(camera.projectionMatrix.elements[5]);
      const metric=camera.isOrthographicCamera ? 1 : 0;
      const world=mesh.matrixWorld;
      for (const c of cells) {
        const depth=-pos0.copy(c.sphere.center).applyMatrix4(view).z;
        // Approximate projected radius at 1080 px. A soft margin retains
        // adjacent shadow casters as well as the entire visible row.
        const p=mesh.pillars[c.first];
        const e=world.elements;
        const r=p.rx*Math.hypot(e[0],e[1],e[2]);
        const ext=c.box.getSize(pos0).multiplyScalar(.5),a=view.elements;
        const near=depth-Math.abs(ext.x*a[2])-Math.abs(ext.y*a[6])-Math.abs(ext.z*a[10]);
        const projected=540*f*r/(metric?1:Math.max(.1,near));
        const visible=frustum.intersectsBox(c.box);
        c.weight=visible?projected:0;
        if(c.level>3&&c.weight>0)c.weight*=detail(c.weight)<c.level?1.08:1;
        // Keep the lighting of the neighbouring cell across frustum edges.
        c.enabled=visible||frustum.intersectsBox(box.copy(c.box).expandByVector(pos0.set(8*p.rx,2*p.y,8*p.rz)));
        c.below=local.y<c.box.min.y;
      }
    }else for(const c of cells){c.enabled=true;c.weight=16;c.below=false}
    // Use a single screen-space tolerance across the view. A greedy pass
    // coarsens one side of a symmetric row and makes it pop under motion.
    let quality=1;
    const needed=q=>{
      let n=0;
      for(const c of cells)if(c.enabled)n+=cost(detail(c.weight*q))*(c.end-c.first);
      return n;
    };
    if(needed(1)>TRI_BUDGET.max){
      let lo=0,hi=1;
      for(let i=0;i<16;i++){
        const mid=(lo+hi)/2;
        if(needed(mid)>TRI_BUDGET.max)hi=mid;
        else lo=mid;
      }
      quality=lo;
    }
    let changed=false;
    for(const c of cells){
      const k=c.enabled?detail(c.weight*quality):0;
      if(c.level!==k||k===3&&c.lower!==c.below)changed=true;
      c.level=k;c.lower=c.below;
    }
    if(changed)this._draw(mesh);
  }
  _draw(mesh){
    const geo=mesh.geometry,idx=geo.index.array;
    let n=0;
    const tri=(i,j,k)=>{idx[n++]=i;idx[n++]=j;idx[n++]=k};
    geo.clearGroups();
    for (const sides of [false,true]) {
      const start=n;
      for (const c of mesh.cells){
        const k=c.level;if(!k)continue;
        const step=N/k;
        for(let p=c.first;p<c.end;p++){
          const base=p*stride;
          if(!sides){
            if(k!==3||!c.lower)for(let j=1;j<k-1;j++)tri(base,base+step*j,base+step*(j+1));
          }else{
            const b=base+N;
            if(k!==3||c.lower)for(let j=1;j<k-1;j++)tri(b,b+step*(j+1),b+step*j);
            const a=b+N,span=N+1;
            for(let j=0;j<k;j++){
              const u=a+j*step;
              tri(u,u+span,u+step);tri(u+span,u+span+step,u+step);
            }
          }
        }
      }
      if(n>start)geo.addGroup(start,n-start,sides?1:0);
    }
    geo.setDrawRange(0,n);
    geo.index.clearUpdateRanges();if(n)geo.index.addUpdateRange(0,n);
    geo.index.needsUpdate=true;
  }
}
