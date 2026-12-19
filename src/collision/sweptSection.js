import { surface } from './shapes.js';

// A ribbon can cross itself, stand vertically or roll upside down. Split it into
// short closed sections so each can supply its own floor and underside. Intersect
// vertical columns with the swept faces in part coordinates, before yaw/scale.
// A column outside the sweep returns coincident heights (no solid).
export function sweptSection(out, start, end, flags) {
  const pts = [...start, ...end], n = start.length;
  const bounds = [0,1,2].map(k => pts.map(p => p[k]));
  const [x,y,z] = bounds.map(a => Math.min(...a));
  const [w,h,d] = bounds.map((a,i) => Math.max(...a) - [x,y,z][i]);
  if (Math.min(w,h,d) < 1e-5) return;
  const faces = [];
  function tri(a,b,c) {
    const X = b[0]-a[0], Z = b[2]-a[2], U = c[0]-a[0], V = c[2]-a[2];
    const det = X*V-Z*U;
    if (Math.abs(det) < 1e-10) return;
    faces.push([a[0],a[2],V/det,-U/det,-Z/det,X/det,a[1]-y,b[1]-a[1],c[1]-a[1]]);
  }
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    tri(start[i],end[i],start[j]); tri(start[j],end[i],end[j]);
    if(i>0 && j>0) {tri(start[0],start[i],start[j]);tri(end[0],end[i],end[j]);}
  }
  let lastU, lastV, hi, lo;
  function height(u,v,upper) {
    if (u!==lastU || v!==lastV) {
      const px=x+(u+1)*w/2,pz=z+(v+1)*d/2;
      hi=-Infinity; lo=Infinity;
      for(let i=0;i<faces.length;i++) {
        const t=faces[i],dx=px-t[0],dz=pz-t[1];
        const a=dx*t[2]+dz*t[3],b=dx*t[4]+dz*t[5];
        if (a < -1e-7 || b < -1e-7 || a+b>1.0000001) continue;
        const f=(t[6]+a*t[7]+b*t[8])/h;
        if(f>hi) hi=f;
        if(f<lo) lo=f;
      }
      if(hi < lo) hi=lo=0;
      lastU=u; lastV=v;
    }
    return upper ? hi : lo;
  }
  const section=surface(w,h,d,(u,v)=>height(u,v,true),[x+w/2,y,z+d/2],flags,(u,v)=>height(u,v,false));
  section.sweep={start,end,origin:[x+w/2,y,z+d/2],w,h,d};
  out.push(section);
}

