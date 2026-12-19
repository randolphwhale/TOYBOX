// Collision frames shared by trackside props. All distances here are measured
// in the track piece's local space. Entity placement applies the final yaw.
import { poly, cyl, surface } from './shapes.js';

export const place = (p,left,lateral,up=0) => [
  p[0]+left[0]*lateral, p[1]+left[1]*lateral+up, p[2]+left[2]*lateral
];

export function beam(width,height,depth,foot,yaw=0) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return poly([[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>[
    (c*x*width+s*z*depth)/2, (c*z*depth-s*x*width)/2
  ]),height,foot);
}

export function coneRoof(radius,height,foot) {
  return {...cyl(radius,height,foot),top:(u,v)=>Math.max(0,1-Math.hypot(u,v))};
}

// A rotation of an arch/height field needs the inverse rotation of its
// normalized sampling coordinates. Outside the footprint close the column.
export function mountSurface(d,offset,yaw) {
  if(Math.abs(yaw)<1e-8) return {...d,offset};
  const [rx,rz]=d.half,c=Math.cos(yaw),s=Math.sin(yaw);
  const hx=Math.abs(c)*rx+Math.abs(s)*rz,hz=Math.abs(s)*rx+Math.abs(c)*rz;
  const map=(sample,flat)=>(u,v)=>{
    const x=(u*hx*c-v*hz*s)/rx,z=(u*hx*s+v*hz*c)/rz;
    if(Math.abs(x)>1.000001||Math.abs(z)>1.000001)return 0;
    return sample?sample(x,z):flat;
  };
  return surface(hx*2,d.h,hz*2,map(d.top,1),offset,d.flags,map(d.bottom,0));
}
