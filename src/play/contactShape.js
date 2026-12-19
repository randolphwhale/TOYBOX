// Horizontal body radius, vertical interval from the soles or chassis.
// Keep the rider and kart separate so a tall thin rider doesn't acquire a
// second vehicle-sized body floating above the chassis.
export function kartOf(p){
 const k=p?.mounted;
 return k?.body&&(k.isKart||k.part?.type==='kart')?k:null;
}
export function touches(a,e){
 const b=a.body||a,t=e.body||e;
 const dx=a.pos.x-e.pos.x,dz=a.pos.z-e.pos.z,r=(b.radius??.4)+(t.radius??.5);
 return dx*dx+dz*dz<r*r && a.pos.y<e.pos.y+(t.height??1)&&e.pos.y<a.pos.y+(b.height??1.6);
}
export function floorRing(e,p,r,above){
 const a=kartOf(p)||p;if(!a)return false;
 const dx=a.pos.x-e.pos.x,dz=a.pos.z-e.pos.z,h=a.pos.y-e.pos.y;
 return h>=-.32&&h<=above&&dx*dx+dz*dz<=r*r;
}
// Strike segment in enemy-local coordinates, including the weapon's offset.
export function weaponTouches(e,p,x,z0,z1,y,r){
 if(!p)return false;
 const k=kartOf(p);
 return strike(e,p,x,z0,z1,y,r)||!!(k&&strike(e,k,x,z0,z1,y,r));
}
function strike(e,p,x,z0,z1,y,r){
 const sn=Math.sin(e.yaw),cs=Math.cos(e.yaw),dx=p.pos.x-e.pos.x,dz=p.pos.z-e.pos.z;
 const u=dx*cs-dz*sn-x,v=dx*sn+dz*cs;
 const z=v-Math.max(z0,Math.min(z1,v)),b=p.body||p;
 const h=e.pos.y+y-p.pos.y,d=(b.radius??.4)+r;
 return u*u+z*z<=d*d&&h>=-r&&h<=(b.height??1.6)+r;
}

// Localised hazards can touch either the rider or a lower, wider chassis.
// A round spark has a spherical edge, including at the top of a jump.
function pointContact(a,x,y,z,r,h){
 const b=a.body||a,dx=a.pos.x-x,dz=a.pos.z-z;
 const radius=b.radius??.4,high=a.pos.y+(b.height??1.6);
 if(dx*dx+dz*dz>=(radius+r)**2)return false;
 if(h!=null)return a.pos.y<y+h && high>y;
 const dy=Math.max(a.pos.y-y,y-high,0);
 return !dy||dy*dy+Math.max(0,Math.hypot(dx,dz)-radius)**2<r*r;
}
export function hazardTouches(p,x,y,z,r,h){
 if(!p?.pos||p.dead)return false;
 if(pointContact(p,x,y,z,r,h))return true;
 const k=kartOf(p);
 return !!k&&pointContact(k,x,y,z,r,h);
}

// In the first cylinder's frame, clip the second cylinder to the first
// body's height. A slice at radial coordinate d projects to a rectangle
// in XZ. Its distance from the origin is convex in d, so we can check
// overlap without replacing wide bodies with narrow rounded capsules.
export function tiltedContact(a,h,r,e,k,b,n){
 const s=Math.hypot(n.x,n.z),c=Math.abs(n.y);
 const dx=e.x-a.x,dz=e.z-a.z,dy=n.y<0?a.y+h-e.y:e.y-a.y;
 if(dy-s*b>=h||dy+c*k+s*b<=0||dx*dx+dz*dz>(r+b+s*k)**2)return false;
 const x=(dx*n.x+dz*n.z)/s,z=Math.abs(dx*n.z-dz*n.x)/s;
 if(z>=b+r||x-c*b>=r||x+s*k+c*b<=-r)return false;
 let lo=Math.max(-b,(dy-h)/s),hi=Math.min(b,(dy+c*k)/s);
 if(lo>=hi)return false;
 function gap(d){
  const left=c>1e-12?Math.max(0,(s*d-dy)/c):0;
  const right=c>1e-12?Math.min(k,(h+s*d-dy)/c):k;
  const u=x+c*d;
  const X=Math.max(0,u+s*left,-u-s*right);
  const Z=Math.max(0,z-Math.sqrt(Math.max(0,b*b-d*d)));
  return X*X+Z*Z-r*r;
 }
 if(gap(lo)<0||gap(hi)<0)return true;
 for(let j=0;j<32;j++){
  const third=(hi-lo)/3,l=lo+third,u=hi-third;
  const L=gap(l),U=gap(u);
  if(L<0||U<0)return true;
  if(L<U)hi=u;else lo=l;
 }
 return gap((lo+hi)*.5)<0;
}

// A vertical body against a yawed box in the attacker's gravity frame.
// Clamp to the nearest corner so a grazing kart cannot hit empty space.
export function strikeBox(e,p,halfX,z0,z1,low,high){
 if(!p?.pos||p.dead)return null;
 const sn=Math.sin(e.yaw),cs=Math.cos(e.yaw);
 const test=a=>{
  const b=a.body||a,dy=a.pos.y-e.pos.y;
  if(dy>=high||dy+(b.height??1.6)<=low)return false;
  const x=a.pos.x-e.pos.x,z=a.pos.z-e.pos.z;
  const dx=Math.max(0,Math.abs(x*cs-z*sn)-halfX),v=x*sn+z*cs;
  const dz=Math.max(0,z0-v,v-z1);
  return dx*dx+dz*dz<(b.radius??.4)**2;
 };
 const k=kartOf(p);
 return k&&test(k)?k:test(p)?p:null;
}
