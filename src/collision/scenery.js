// Local-space compounds for rigid scenery assembled out of meshkit primitives.
// Build once before the entity receives world pose. The same transform is
// applied to the compound and the visible group, including editor stretches.
import { Box3, Vector3 } from 'three';
import { box, cyl, ellipsoid, poly, surface } from './shapes.js';
import { isPassableObject } from './passable.js';

const pieces = new Set(`
carni_queue_rails
champ_press_box champ_snack_stand champ_trophy_statue

crumb_toast_slab
dune_colossus_hand dune_colossus_head dune_flat_house dune_lotus_column dune_market_stall dune_sphinx_statue dune_urn_cluster
fern_broken_column fern_fossil_skull
fold_crayon_fence
frost_crag_rock frost_lift_tower
gulch_cow_skull gulch_hoodoo gulch_mesa_pillar gulch_rock_pile
meadow_hay_cart meadow_ladybird_rock meadow_root_arch
realm_palisade realm_round_tower
rock
star_antenna star_antenna_farm star_crater_rock star_egg_pods star_space_console
stomp_giant_toy_car
tide_amphora_pile tide_anchor_monument tide_brain_coral_dome tide_cannon_emplacement tide_cannonball_pile tide_rock_islet
volt_antenna_mast volt_noodle_stand volt_rooftop_garden
gloom_bone_pile gloom_grave_mound
`.trim().split(/\s+/));

export function fitScenery(id, root, original) {
  if (!pieces.has(id) || !original?.length || original.some(c =>
    !c?.flags?.solid || Object.keys(c.flags).some(k=>k!=='solid'))) return original;
  root.updateMatrixWorld(true);
  const shapes = [], bounds = new Box3(), size = new Vector3(), center = new Vector3();
  function visit(o) {
    if (!o.visible || isPassableObject(o)) return;
    if (o.isMesh && !o.isInstancedMesh && o.geometry) {
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      bounds.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      bounds.getSize(size); bounds.getCenter(center);
      const {x:w,y:h,z:d}=size, at=[center.x,bounds.min.y,center.z];
      // Leave moulding, decals and small fittings free of collision.
      if (Math.min(w,h,d) >= 0.055 && w*h*d >= 0.024 && bounds.max.y > 0) {
        const e=o.matrixWorld.elements;
        if (/Sphere|Dodecahedron|Icosahedron|Octahedron/.test(g.type)) {
          shapes.push(ellipsoid(w/2,h/2,d/2,at));
        } else if (g.type==='CylinderGeometry' && Math.hypot(e[4],e[6])<0.001 && Math.abs(w-d)<0.04) {
          shapes.push(cyl((w+d)/4,h,at));
        } else if (g.type==='BoxGeometry' && Math.abs(e[2])>0.001 && Math.hypot(e[4],e[6])<0.001) {
          const {min,max}=g.boundingBox;
          const corners=[[min.x,min.z],[max.x,min.z],[max.x,max.z],[min.x,max.z]].map(([x,z])=>{
            const p=new Vector3(x,0,z).applyMatrix4(o.matrixWorld);
            return [p.x-center.x,p.z-center.z];
          });
          shapes.push(poly(corners,h,at));
        } else if (g.type==='BoxGeometry' || g.type==='CylinderGeometry') {
          shapes.push(box(w,h,d,at));
        }
      }
    }
    for(const child of o.children) visit(child);
  }
  visit(root);
  return shapes.length && shapes.length <= 32 ? shapes : original;
}

// Project the faces of an individual rigid mesh onto a small acceleration
// grid. Each vertical query interpolates actual face heights in local space.
// Used only for opted-in solids without a matching simple primitive.
function fittedField(mesh, bounds, out, flags) {
  const {x:w,y:h,z:d}=bounds.getSize(new Vector3());
  const {x,y,z}=bounds.min;
  const g=mesh.geometry, pos=g.attributes.position, idx=g.index;
  const n=pos.count>80?8:3, cells=Array.from({length:n*n},()=>[]);
  const cell=v=>Math.min(n-1,Math.max(0,Math.floor(v*n)));
  const points=Array.from({length:pos.count},(_,i)=>{
    const p=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    return [(p.x-x)/w,(p.y-y)/h,(p.z-z)/d];
  });
  const point=i=>points[idx?idx.getX(i):i];
  for(let i=0;i+2<(idx?idx.count:pos.count);i+=3){
    const a=point(i),b=point(i+1),c=point(i+2);
    const X=b[0]-a[0],Z=b[2]-a[2],U=c[0]-a[0],V=c[2]-a[2], det=X*V-Z*U;
    if(Math.abs(det)<1e-10)continue;
    const f=[a[0],a[2],V/det,-U/det,-Z/det,X/det,a[1],b[1]-a[1],c[1]-a[1]];
    for(let j=cell(Math.min(a[0],b[0],c[0]));j<=cell(Math.max(a[0],b[0],c[0]));j++)
      for(let k=cell(Math.min(a[2],b[2],c[2]));k<=cell(Math.max(a[2],b[2],c[2]));k++)
        cells[j*n+k].push(f);
  }
  let lastU,lastV;
  const hits=[];
  function height(u,v,layer,top){
    if(lastU!==u||lastV!==v){
      lastU=u;lastV=v;hits.length=0;
      const a=(u+1)/2,b=(v+1)/2;
      for(const f of cells[cell(a)*n+cell(b)]){
        const rx=a-f[0],rz=b-f[1];
        const l=rx*f[2]+rz*f[3],r=rx*f[4]+rz*f[5];
        if(l< -1e-7||r< -1e-7||l+r>1.0000001)continue;
        const t=f[6]+l*f[7]+r*f[8];
        let i=0;while(i<hits.length&&hits[i]<t-1e-6)i++;
        if(i===hits.length||Math.abs(hits[i]-t)>1e-6)hits.splice(i,0,t);
      }
    }
    if(hits.length<=layer*2)return 0;
    const upper=hits[hits.length-1-layer*2];
    return top?upper:hits[hits.length-2-layer*2]??Math.max(0,upper-0.03/h);
  }
  // The two sides of an upright ring need distinct floors and ceilings.
  const layers=g.type==='TorusGeometry'?2:1;
  for(let i=0;i<layers;i++)out.push(surface(w,h,d,(u,v)=>height(u,v,i,true),
    [x+w/2,y,z+d/2],flags,(u,v)=>height(u,v,i,false)));
}

// A single rigid ellipsoid may have several differently coloured panels.
// Its parent can declare the local centre and radii of the whole shell.
// The columns of the transformed axes include all nested scales and turns.
// Their outer products give the exact squared extents. A nonzero cross
// term means an oblique ellipsoid, which our axis-aligned descriptor cannot
// represent. In that case retain the regular fit of each visible panel.
function solidEllipsoid(o,flags){
  const {center,radii}=o.userData.solidEllipsoid;
  if(![center,radii].every(a=>Array.isArray(a)&&a.length===3&&[...a].every(Number.isFinite))||
      radii.some(r=>r<=0))return null;
  const m=o.matrixWorld.elements;
  const rows=[0,1,2].map(i=>new Vector3(m[i]*radii[0],m[i+4]*radii[1],m[i+8]*radii[2]));
  const axes=rows.map(v=>v.length());
  for(let i=0;i<3;i++){
    if(!Number.isFinite(axes[i])||axes[i]<=.001)return null;
    for(let j=0;j<i;j++)if(Math.abs(rows[i].dot(rows[j]))>1e-7*axes[i]*axes[j])return null;
  }
  const c=new Vector3().fromArray(center).applyMatrix4(o.matrixWorld);
  if(!Number.isFinite(c.lengthSq()))return null;
  return ellipsoid(...axes,[c.x,c.y-axes[1],c.z],flags);
}

export function fitSolids(root, flags={}) {
  const out=[],animated=new Set();
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    for(const ref of Object.values(o.userData?.refs||{}))
      if(ref?.isObject3D&&ref!==root&&ref!==o)animated.add(ref);
  });
  function visit(o){
    if(!o.visible||isPassableObject(o)||animated.has(o))return;
    if(o.userData?.solidEllipsoid){
      const solid=solidEllipsoid(o,flags);
      if(solid){out.push(solid);return}
    }
    const g=o.geometry;
    if(o.isMesh&&!o.isInstancedMesh&&g?.attributes?.position){
      if(!g.boundingBox)g.computeBoundingBox();
      const bounds=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
      const {x:w,y:h,z:d}=bounds.getSize(new Vector3());
      const p=bounds.getCenter(new Vector3()),at=[p.x,bounds.min.y,p.z];
      const e=o.matrixWorld.elements;
      const upright=Math.hypot(e[4],e[6])<1e-5;
      if(Math.min(w,h,d)>.005&&w*h*d>.0001){
        if((g.type==='BoxGeometry'||g.userData.rounded)&&upright&&Math.min(Math.abs(e[0]),Math.abs(e[2]))<1e-5)
          out.push(box(w,h,d,at,flags));
        else if(g.type==='CylinderGeometry'&&upright&&Math.abs(w-d)<.01&&g.parameters.radiusTop===g.parameters.radiusBottom&&g.parameters.thetaLength>6.28)
          out.push(cyl((w+d)/4,h,at,flags));
        else if(g.type==='SphereGeometry'&&g.parameters.thetaLength>3.14&&g.parameters.phiLength>6.28&&upright)
          out.push(ellipsoid(w/2,h/2,d/2,at,flags));
        else fittedField(o,bounds,out,flags);
      }
    }
    for(const child of o.children)visit(child);
  }
  visit(root);
  return out;
}
