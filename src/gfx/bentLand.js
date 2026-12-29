// The model of a bent strip of land (play/bends.js): turf on its faces and a round edge of earth between, in the Terrain Block's
// looks. Covered: grass all over. Stepped and Strata: grass hangs over the edge from each face in a scalloped lip. As a planet Lad
// walks on both faces, so both have grass. As ordinary land only the upper or outer one has, and the other is bare earth.
import * as THREE from 'three';
import {terrainEarth} from './terrainBlock.js';
import {turfOf,grassFace,rimOf,LIP} from '../play/bends.js';
import {geometry,grassSkin,toPart,scaleOf} from './planetMesh.js';

const V=THREE.Vector3,LOBE=2.6,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const evenly=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
// Grows one mesh out of rows of points {p, n, c, t}
class Mesh{
 constructor(){this.pos=[];this.nor=[];this.uv=[];this.col=[];this.idx=[]}
 put({p,n,c=1,t=[0,0]}){this.pos.push(p.x,p.y,p.z);this.nor.push(n.x,n.y,n.z);this.uv.push(...t);this.col.push(c,c,c);return this.pos.length/3-1}
 tri(a,b,c){ // the side its normal is on is the front
  const P=this.pos,N=this.nor,e=(i,j)=>[0,1,2].map(k=>P[j*3+k]-P[i*3+k]),[x,y]=[e(a,b),e(a,c)],m=k=>N[a*3+k]+N[b*3+k]+N[c*3+k];
  const s=(x[1]*y[2]-x[2]*y[1])*m(0)+(x[2]*y[0]-x[0]*y[2])*m(1)+(x[0]*y[1]-x[1]*y[0])*m(2);if(s>0)this.idx.push(a,b,c);else if(s<0)this.idx.push(a,c,b);
 }
 // Two neighbouring rows, which may have different numbers of points. f: how far along its row each point is, 0..1
 zip(A,fa,B,fb){let i=0,j=0;while(i<A.length-1||j<B.length-1)if(j===B.length-1||i<A.length-1&&fa[i+1]<=fb[j+1]){this.tri(A[i],A[i+1],B[j]);i++}else{this.tri(B[j],B[j+1],A[i]);j++}}
 rows(list){for(let j=1;j<list.length;j++)for(let i=1;i<list[j].length;i++){const [A,B]=[list[j-1],list[j]];this.tri(A[i-1],A[i],B[i]);this.tri(A[i-1],B[i],B[i-1])}}
 done(){return geometry(this.pos,this.nor,this.uv,this.idx,this.col)}
}


export function bentLand(shape,part){
 const {strip,r}=shape,{from:first,to:final,half,at,closed}=strip,planet=!!part?.props?.planet,look=part?.props?.sides||'stepped',covered=look==='covered';
 const scale=scaleOf(part),pal=part?.props?.$look?.palette,g=new THREE.Group(),flatEnds=strip.flat;
 // Down the edge everything is measured in metres (u) from the end of the upper face, so that the lips look alike on every size
 const rim=rimOf(shape),U=rim.all,snug=Math.min(r,LIP),deep=shape.thick/2;
 const thick=turfOf(shape,part?.props),top=grassFace(shape); // top: the face that has grass on ordinary land too
 // ---- where the rows of the faces lie: close enough that the bend looks round, and that the lip's scallops do
 const step=covered?Math.min(2.6,2*Math.sqrt(.06*(shape.size[1]/2))):LOBE/6,along=[];
 for(const s of strip.segs){const a=Math.max(first,s.s0),b=Math.min(final,s.s0+s.len),n=Math.max(1,Math.ceil((b-a)/step),s.R?Math.ceil(Math.abs(s.sweep)/.16):0);for(let i=0;i<n;i++)along.push(a+(b-a)*i/n)}along.push(final);
 const few=evenly(-half,half,clamp(Math.round(half*2/12),1,6)),many=evenly(-half,half,Math.max(2,Math.ceil(half*2/step))),unit=z=>(z+half)/(2*half);
 const mid=along.map(s=>at(s)),frame=(i,z)=>{const e=at(along[i],z);return e};
 // ---- the edge all the way round, as points {p, n, o: outward, m: metres along}
 const fan=(e,a,b,out)=>{for(let i=1;i<6;i++){const w=i/6;out.push({p:e.p,n:e.n,o:a.clone().lerp(b,.5+(w-.5)*(1+.1*(1-4*(w-.5)**2))).normalize()})}},minus=v=>v.clone().negate();
 const edges=[],last=along.length-1,far=along.map((s,i)=>{const e=frame(i,half);return {p:e.p,n:e.n,o:e.o,i}}),near=along.map((s,i)=>{const e=frame(i,-half);return {p:e.p,n:e.n,o:minus(e.o),i}});
 if(closed||flatEnds)edges.push(far,near);
 else{
  const E=at(final,half),F=at(final,-half),A=at(first,-half),B=at(first,half),out=[...far];
  fan(E,E.o,E.t,out);for(const z of [...many].reverse()){const e=at(final,z);out.push({p:e.p,n:e.n,o:e.t})}
  fan(F,F.t,minus(F.o),out);out.push(...[...near].reverse());
  fan(A,minus(A.o),minus(A.t),out);for(const z of many){const e=at(first,z);out.push({p:e.p,n:e.n,o:minus(e.t)})}
  fan(B,minus(B.t),B.o,out);out.push(far[0]);edges.push(out);
 }
 for(const e of edges){let m=0;const a=new V(),b=new V();e.forEach((q,i)=>{if(i){a.copy(q.p).addScaledVector(q.o,r);b.copy(e[i-1].p).addScaledVector(e[i-1].o,r);m+=a.distanceTo(b)}q.m=m});e.whole=closed||!flatEnds}
 // A point on the edge: u = 0 on the upper face, U on the lower one. lean: how steeply a lip falls toward its rim there
 const onEdge=(q,u,lift=0,lean=0)=>{
  const {up,out,nu:c,no:s}=rim.at(u),n=q.n.clone().multiplyScalar(c).addScaledVector(q.o,s),p=q.p.clone().addScaledVector(q.n,up).addScaledVector(q.o,out).addScaledVector(n,lift);
  if(lean)n.addScaledVector(q.o,c*lean).addScaledVector(q.n,-s*lean).normalize();return {p,n};
 };
 const face=(k,m,dress)=>{ // one flat face; k = 1 the upper one
  const rows=along.map((s,i)=>{const z=!closed&&!flatEnds&&(i===0||i===last)?many:few;return {f:z.map(unit),ids:z.map(w=>{const e=at(s,w),n=e.n.multiplyScalar(k);return m.put({p:e.p.addScaledVector(n,deep-(dress?thick:0)),n,...dress?.(s,w)})})}});
  for(let i=1;i<rows.length;i++)m.zip(rows[i-1].ids,rows[i-1].f,rows[i].ids,rows[i].f);
 };
 const grassy=k=>covered||planet||!top||k===top;
 // ---- grass
 const REST=.62*snug; // where a lip ends
 const hang=(e,q,k)=>{const L=e.at(-1).m,n=Math.max(2,Math.round(L/LOBE)),x=q.m/L*Math.PI*2+(k>0?0:1.9);return REST+snug*(.2*Math.sin(x*n)+.09*Math.sin(x*Math.max(1,Math.round(n*.38))+1))};
 const turf=[];
 for(const k of [1,-1])if(grassy(k)){
  const m=new Mesh();face(k,m);
  if(covered){if(k===1||!grassy(1))for(const e of edges)m.rows(rim.steps(0,U).map(u=>e.map(q=>m.put(onEdge(q,u)))))}
  else for(const e of edges){
   // 1 along the face, 0 at the rim: the turf rounds down onto the earth in its last bit
   const cut=thick*1.5,rows=[1,.55,.2,0,0].map((x,j)=>({x,j})),turn=Math.ceil(REST/Math.sqrt(.08*r));
   m.rows([...Array.from({length:turn},(_,i)=>e.map(q=>{const u=(hang(e,q,k)-cut)*i/turn;return m.put(onEdge(q,k>0?u:U-u))})),...rows.map(({x,j})=>e.map(q=>{
    const end=hang(e,q,k),b=end-cut*x,a=k>0?b:U-b,low=j===4,lift=low?-thick*1.6:-thick*(1-Math.sqrt(1-(1-x)**2))*.75;
    return m.put({...onEdge(q,low?(k>0?end-cut*.5:U-end+cut*.5):a,lift,x<1?k*[0,.35,1.1,2.4,3][j]:0),c:[1,1,.94,.8,.55][j]});
   }))]);
  }
  // The grass turns down over a loop's cut ends, so that no line of earth shows where it meets the ground
  if(shape.kind==='loop'&&flatEnds)for(const i of [0,last]){
   const x=i?1:-1,lip=e=>[.3*snug,REST].map(a=>onEdge(e[i],k>0?a:U-a).p),up=at(along[i]).n.multiplyScalar(k);
   const brow=[...lip(near).reverse(),...many.map(z=>at(along[i],z).p.addScaledVector(up,deep)),...lip(far)];
   const fold=(rows,n)=>m.rows(rows.map(([down,out])=>brow.map(q=>m.put({p:q.clone().addScaledVector(up,-down).add(new V(x*out,0,0)),n}))));
   fold([[0,0],[0,.012],[.16,.012]],up.clone().add(new V(x*.15,0,0)).normalize());fold([[.16,.012],[.16,0]],minus(up));
  }
  turf.push(m.done());
 }
 for(const t of turf)g.add(grassSkin(t,part,scale));
 if(covered){if(flatEnds)ends();return g}
 // ---- earth: the edge, tucked under the lips, and a face without grass
 const earth=terrainEarth(pal),strata=look==='strata',mat=strata?earth.strata():earth.stepped(2)[0].mat,down=strata?earth.band:earth.tile,m=new Mesh();
 // Strata on a broad face is one band, as on a flat block's underside, and the bands round the rim start from it: striped, it looks like a plank
 const BAND=.37,bare=grassy(1)?grassy(-1)?0:-1:1,band=u=>strata&&bare?(bare>0?u:U-u)/down+BAND:u/down;
 const from=grassy(1)?.3*snug:0,to=U-(grassy(-1)?.3*snug:0),skip=Math.max(1,Math.floor(Math.sqrt(.16*Math.min(...strip.segs.map(s=>s.R||Infinity)))/step)),marks=rim.steps(from,to,.32*snug,grassy(1),grassy(-1));
 for(const e of edges){
  const L=e.at(-1).m,tiles=e.whole?earth.seam(L)/L:1/earth.tile;
  // Away from the lips a large piece needs fewer points along than the scallops do, but as many as the bare face where that begins, or the sky shows between them
  const some=e.filter(q=>q.i===undefined||q.i===last||q.i%skip===0),near=u=>grassy(1)&&u<LIP*1.6||grassy(-1)&&U-u<LIP*1.6||skip<2,f=row=>row.map(q=>q.m/L);
  let was=null;for(const a of marks){const row=near(a)||bare&&(a===from||a===to)?e:some,ids=row.map(q=>{
   const under=Math.min(grassy(1)?a-hang(e,q,1):9,grassy(-1)?U-a-hang(e,q,-1):9);
   return m.put({...onEdge(q,a,-thick),t:[q.m*tiles,band(a)],c:1-.3*(1-clamp(under/.4,0,1))});
   });if(was)m.zip(was.ids,was.f,ids,f(row));was={ids,f:f(row)}}
 }
 if(bare)face(bare,m,(s,z)=>({t:[s/earth.tile,strata?BAND:(z+half)/down],c:.95}));
 const body=new THREE.Mesh(toPart(m.done(),scale),mat);body.castShadow=body.receiveShadow=true;g.add(body);if(flatEnds)ends();
 return g;
 // Ends cut flat: the soles of an arch on the ground, and both ends of a loop (those stay just under its grass, which turns down over them: they would shine through that of the land beside it)
 function ends(){
  const earth=terrainEarth(pal),m=new Mesh();
  for(const i of [0,last]){
   const c=at(along[i]),n=shape.kind==='loop'?new V(i?1:-1,0,0):new V(0,-1,0),ring=[];
   for(const [e,flip] of [[edges[0],0],[edges[1],1]])for(const a of rim.steps(0,U)){const b=flip?U-a:a,turf=shape.kind!=='loop'&&(b<REST&&grassy(1)||b>U-REST&&grassy(-1)),p=onEdge(e[i],b,turf?0:-thick).p;ring.push(m.put({p,n,t:[p.z/earth.tile,.37],c:.8}))}
   const o=m.put({p:c.p,n,t:[c.p.z/earth.tile,.37],c:.8});ring.forEach((a,j)=>m.tri(o,a,ring[(j+1)%ring.length]));
  }
  const b=new THREE.Mesh(toPart(m.done(),scale),earth.strata());b.receiveShadow=true;g.add(b);
 }
}
