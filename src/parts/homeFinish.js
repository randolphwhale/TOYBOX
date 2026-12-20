// Keep furniture art, previews and saved placement records on the same scale.
// Entity owns the root transform in play. Any fitting lives *inside* it.
const fitted=new WeakMap();
export function fitFurniture(k,f,model,constant=false){
  if(!model?.isObject3D||!k.THREE?.Box3)return model;
  let t=constant&&fitted.get(f);
  if(!t){
    const {min,max}=new k.THREE.Box3().setFromObject(model,true);
    if(!Number.isFinite(min.x+max.x+min.y+max.y+min.z+max.z))return model;
    const [w,h,d]=f.size;
    // Preserve the original pivot if possible. Re-centre projecting details
    // symmetrically only on axes where they would pierce walls or neighbours.
    const align=(a,b,r)=>{
      if(a>=-r-.0005&&b<=r+.0005)return [1,0];
      const scale=Math.min(1,2*r/Math.max(.00001,b-a));
      return [scale,Math.max(-r-a*scale,Math.min(0,r-b*scale))];
    };
    const [sx,x]=align(min.x,max.x,w/2),[sz,z]=align(min.z,max.z,d/2);
    const span=max.y-min.y,sy=span>h+.0005?h/span:1;
    const y=(f.layer==='ceiling'?h-max.y*sy:-min.y*sy);
    t={sx,sy,sz,x,y:Math.abs(y)>.0005?y:0,z};
    if(constant)fitted.set(f,t);
  }
  const {sx,sy,sz,x,y,z}=t;
  if(sx===1&&sy===1&&sz===1&&!x&&!y&&!z)return model;
  const root=k.group(),local=k.group();
  root.userData.furn=f.id;
  local.scale.set(sx,sy,sz);local.position.set(x,y,z);
  local.add(model);root.add(local);
  return root;
}

// Franchise pieces have their own paint and materials. Keep outlines, decals
// and the colours of signal lights, tint the housing and upholstery.
const finishes=new WeakMap();
export function alternatePaint(root,variant){
  if(!variant||!root?.traverse)return;
  const finish=m=>{
    if(!m?.color||m.transparent||m.isShaderMaterial||m.isMeshBasicMaterial||m.emissive?.getHex())return m;
    let a=finishes.get(m);
    if(!a)finishes.set(m,a=[]);
    if(a[variant])return a[variant];
    const c=m.color,copy=m.clone(),v=Math.max(c.r,c.g,c.b);
    const hue=variant===1?0x68cfc6:0xff9666;
    copy.color.setHex(hue).multiplyScalar(Math.pow(v,.74)).lerp(c,.45);
    a[variant]=copy;
    return copy;
  };
  root.traverse(o=>{
    if(o.isMesh&&o.material)o.material=Array.isArray(o.material)?o.material.map(finish):finish(o.material);
  });
}

export function customFurniture(k,f,part){
  const model=f.build(k,f,part);
  const v=+part?.props?.variant;
  if(v===1||v===2)alternatePaint(model,v);
  return fitFurniture(k,f,model);
}
