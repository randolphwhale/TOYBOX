// A tilted column can turn its top into a wall under a standing actor.
// Resolve distances to the rounded cap's actual triangles in material
// coordinates. Uniform scales preserve the closest point exactly.
import {Triangle} from 'three';
import {V,M,part,run,tick,round,suite} from './common.mjs';
const cases=[];
const fixture=(type,scale,motion)=>[
 part('s','start',[40,1,40]),
 part('floor','ground_slab',[0,0,0],{},[6,1,6]),
 part('park','ground_slab',[40,0,40]),
 part('test',type,[0,1,0],motion?{$motion:motion}:{},scale)
];
function cap(m){
 if(m.scale.x!==m.scale.y||m.scale.y!==m.scale.z)throw Error('pillar probe requires uniform scale');
 const root=m._motionTilt||m.object3D;
 root.updateWorldMatrix(true,true);
 const inv=root.matrixWorld.clone().invert(),triangles=[];
 root.traverse(o=>{
  if(!o.visible||!o.isMesh||!o.geometry?.attributes.position)return;
  const g=o.geometry,mat=new M().multiplyMatrices(inv,o.matrixWorld);
  const at=n=>new V().fromBufferAttribute(g.attributes.position,g.index?g.index.getX(n):n).applyMatrix4(mat);
  const count=g.index?.count||g.attributes.position.count;
  for(let i=0;i<count;i+=3){
   const tri=new Triangle(at(i),at(i+1),at(i+2));
   if(Math.min(tri.a.y,tri.b.y,tri.c.y)<3.6499||tri.getArea()<1e-10)continue;
   triangles.push({tri,n:tri.getNormal(new V())});
  }
 });
 if(triangles.length<16)throw Error('missing rounded cap');
 const tmp=new V(),pt=new V();
 return centre=>{
  root.updateWorldMatrix(true,false);
  const local=root.worldToLocal(centre.clone());
  let d=Infinity,inside=true;
  for(const {tri,n} of triangles){
   if(n.dot(tmp.subVectors(local,tri.a))>1e-6)inside=false;
   tri.closestPointToPoint(local,pt);
   d=Math.min(d,pt.distanceToSquared(local));
  }
  return Math.sqrt(d)*m.scale.x*(inside?-1:1);
 };
}
for(const hz of [20,30,60,120])for(const [axis,size,period] of [['x',2.5,4],['z',2.5,5],['x',1,4]])for(const hero of [false,true]){
 cases.push([[hero?'hero':'walker',axis,size,hz].join(' '),()=>{
  const parts=fixture('pillar',[size,size,size],{kind:'spin',axis,period});
  return run(parts,(w,p,ctx)=>{
   const m=w.byId.get('test'),at=[0,1+4*size+.02,0];
   const a=hero?p:ctx.spawn('enemy_walker',{pos:at});
   if(!hero){
    tick(w,1,hz);a.think=()=>{};a.contactDamage=0;
   }
   const b=a.body,r=b.radius*.9,H=b.height;
   a.pos.fromArray(at);b.vel.set(0,0,0);
   let frames=0,max=0,when=-1,land=0,away=0,wall=0,minY=Infinity,signed;
   for(let i=0;i<Math.ceil(hz*period*.34);i++){
    tick(w,1,hz);
    if(a.dead||a.dying||a.alive===false||a.downT>0)break;
    if(!signed)signed=cap(m);
    const on=b.grounded&&b.groundCollider?.owner===m;
    if(on)land++;else if(land)away++;
    if(b.wallCollider?.owner===m)wall++;
    minY=Math.min(minY,a.pos.y);
    // Match the existing p2_moving upper-body probe. Walking contact
    // includes some overlap of the uphill rim at the actor's feet.
    const angle=Math.acos(Math.min(1,Math.max(-1,b.groundNormal.y)));
    const lift=Math.max((b.stepHeight??.35)+.15-r,on?Math.min(H*.75,
     Math.max(H*.45,b.radius*Math.tan(Math.min(angle,1.3))+.1)):0);
    const centre=a.pos.clone();centre.y+=(lift+.92*H)*.5;
    const pen=r-signed(centre);
    if(!Number.isFinite(pen))throw Error('nonfinite cap distance at frame '+i);
    if(pen>max){max=pen;when=i/hz}
    frames++;
   }
   return {frames,land,away,wall,minY:round(minY),max:round(max),when:round(when),
    ok:frames===Math.ceil(hz*period*.34)&&land>0&&away>0&&minY>.94&&max<.10};
  });
 }]);
}
for(const [type,scale,move] of [
 ['pillar',[2.5,2.5,2.5]],['block',[3,2,3]],['block',[3,2,3],{kind:'spin',axis:'y',period:3}],
 ['ramp',[5,6,5]],['ramp_steep',[5,7,5]]
]){
 cases.push([type+(move?' turning':' static'),()=>run(fixture(type,scale,move),(w,p)=>{
  const m=w.byId.get('test'),c=m.colliders[0];
  p.pos.set(0,c.worldTop(0,0)+.02,0);p.vel.set(0,0,0);
  const start=p.pos.clone();
  let steep=0,land=0,lost=0,wall=0;
  for(let i=0;i<180;i++){
   tick(w);
   if(p.body.steep)steep++;
   if(p.grounded&&p.body.groundCollider?.owner===m)land++;
   if(land&&!p.grounded)lost++;
   if(p.body.wallCollider?.owner===m)wall++;
  }
  const travel=p.pos.distanceTo(start),slide=type==='ramp_steep';
  return {land,steep,lost,wall,travel:round(travel),ok:Number.isFinite(travel)&&!wall&&land>0&&
   (slide?steep>10&&travel>3:!lost&&!steep&&land>150&&travel<.1)};
 })]);
}
await suite(cases);
