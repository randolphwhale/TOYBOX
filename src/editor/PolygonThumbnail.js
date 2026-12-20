
import {cleanArt} from '../parts/polygonDecor.js';

export function displayColour(layer,look){
 const tint=look?.colors?.[layer.color.slice(1).toLowerCase()];
 return typeof tint==='string'&&/^#[0-9a-f]{6}$/i.test(tint)?tint:layer.color;
}
// Small oblique drawings for the shelf, inspector and brush. No offscreen
// WebGL renderers or cached image URLs. The asset remains plain level JSON.
export function designThumb(raw,look=null,size=66){
 const art=cleanArt(raw),c=document.createElement('canvas');
 c.setAttribute('role','img');c.setAttribute('aria-label',art.name);
 c.className='tb-design-thumb';c.width=c.height=2*size;
 c.style.cssText='width:'+size+'px;height:'+size+'px;flex:none;border-radius:12px;background:#ecf3fa';
 const ctx=c.getContext('2d');
 if(!ctx)return c;
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 const project=(q,z)=>q.pts.map(([x,y])=>{
  const u=x-.28*z,v=-y+.15*z;
  minX=Math.min(minX,u);maxX=Math.max(maxX,u);
  minY=Math.min(minY,v);maxY=Math.max(maxY,v);
  return [u,v];
 });
 const faces=art.layers.map(q=>({
  color:displayColour(q,look),z:q.z+q.depth/2,
  back:project(q,q.z-q.depth/2),front:project(q,q.z+q.depth/2)
 })).sort((a,b)=>a.z-b.z);
 const s=1.7*size/Math.max(maxX-minX,maxY-minY);
 ctx.translate(size,size);ctx.scale(s,s);ctx.translate(-(maxX+minX)/2,-(maxY+minY)/2);
 function paint(pts,color,shade=false){
  ctx.beginPath();for(const p of pts)ctx.lineTo(...p);ctx.closePath();
  ctx.fillStyle=color;ctx.fill();
  if(shade){ctx.fillStyle='#1d294c55';ctx.fill()}
 }
 for(const {front,back,color} of faces){
  paint(back,color,true);
  for(let i=0;i<front.length;i++){
   const j=(i+1)%front.length;
   paint([back[i],front[i],front[j],back[j]],color,true);
  }
  paint(front,color);
 }
 return c;
}
