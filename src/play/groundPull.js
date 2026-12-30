// The ordinary ground is a surface that pulls, like any other. Where a planet, or a piece with a field, stands on it, the two meet in a
// crease, and the rule is the one between two planets: he belongs to whichever is nearest. What he stands on keeps him until he
// walks or drives into the other one. So the ground round a tunnel is ordinary ground right up to the tunnel, the tunnel holds him all
// the way round, and going into the crease carries him from the one onto the other.
// A planet that hangs in the air stands on nothing. It takes whoever comes within its reach, as ever.
import {Vector3 as V,Quaternion as Q} from 'three';
import {MASK} from '../core/constants.js';
import {support} from './surfaceMoon.js';
import {surrounded} from './followField.js';

const Y=new V(0,1,0),DOWN=new V(0,-1,0),id=new Q();
const TOUCH=.3; // metres between the two that still count as standing on it
const FLOOR=.7; // how level ordinary ground has to be to pull
const real=c=>c?.original||c;

export class Footholds{
 constructor(w,fields){
  this.w=w;this.fields=fields.filter(f=>{const s=f._surface?.shape;return s&&!s.sense});
  this.own=new Map();this.pull=null;this.under=new Map();this.top=new Map();
 }
 // The pieces a field makes walkable all round: itself, or whatever solid lies in a field that has a shape of its own
 piecesOf(f){
  let own=this.own.get(f);if(own)return own;
  own=new Set([f._follows||f]);
  if(!f._follows&&!f.colliders?.length){
   const at=new Map();for(const e of this.w.entities)if(e.part&&!at.has(e.part))at.set(e.part,e);
   for(const x of surrounded(f.part,[...at.keys()],(t,p)=>at.get(p)?.def))own.add(at.get(x.part));
  }
  this.own.set(f,own);return own;
 }
 get pulling(){
  if(!this.pull){this.pull=new Set();for(const f of this.fields)for(const e of this.piecesOf(f))this.pull.add(e)}
  return this.pull;
 }
 ordinary(c){return !this.pulling.has(c.owner)&&!c.owner?.body}
 // Ordinary ground under a point
 floor(p,max){
  const hit=this.w.col.raycast(p,DOWN,max,MASK.SOLID,{skipOneWay:true,filter:c=>this.ordinary(c)});
  return hit&&hit.normal.y>FLOOR?hit:null;
 }
 // How near the ordinary ground is to a point that has none right under it: just past the edge of a floor it still has hold of him
 beside(f,p,max){
  let best=Infinity;
  for(const c of this.w.col.query(p.x-max,p.z-max,p.x+max,p.z+max,this.near??=[])){
   if(!(c.mask&MASK.SOLID)||c.flags.oneWay||c.minY>p.y+max||c.maxY<p.y-max||!this.ordinary(c)||this.onTop(f,c))continue;
   best=Math.min(best,Math.max(0,c.sdf(p.x,p.y,p.z)));
  }
  return best;
 }
 // Does it stand on ordinary ground? Found out once, for pieces that stay where they are
 stands(f){
  let yes=this.under.get(f);if(yes!==undefined)return yes;
  yes=false;const piece=f._follows||f;
  if(piece._static||!piece._lp&&!piece.motion){
   const s=f._surface,[w,h,d]=s.shape.size,[mx,mz]=s.shape.at||[0,0],lo=new V(1e9,1e9,1e9),hi=lo.clone().negate(),p=new V(),N=10;
   for(let i=0;i<8;i++){p.set(mx+(i&1?w/2:-w/2),i&2?h:0,mz+(i&4?d/2:-d/2)).applyQuaternion(s.q).add(f.pos);lo.min(p);hi.max(p)}
   for(let i=0;i<=N&&!yes;i++)for(let j=0;j<=N&&!yes;j++){
    p.set(lo.x+(hi.x-lo.x)*i/N,lo.y-1,lo.z+(hi.z-lo.z)*j/N);
    const {center,r}=support(f,p);p.sub(center).setLength(r).add(center);
    if(p.y>(lo.y+hi.y)/2)continue;
    p.y+=TOUCH;yes=!!this.floor(p,TOUCH*2);
   }
  }
  this.under.set(f,yes);return yes;
 }
 // Something that stands on top of the piece goes with it, and is not the ground
 onTop(f,c){
  let m=this.top.get(f);if(!m)this.top.set(f,m=new Map());
  let yes=m.get(c);if(yes!==undefined)return yes;
  const p=new V((c.minX+c.maxX)/2,(c.minY+c.maxY)/2,(c.minZ+c.maxZ)/2),{center}=support(f,p);
  yes=p.sub(center).normalize().y>.3;m.set(c,yes);return yes;
 }
 // How he is placed between the piece and the ground, from his middle
 place(e,f){
  const ride=e.mounted,b=ride?.kb?.body||ride?.body||e.body||e,old=e.gravityFrame,on=!!old?.orbit;
  const h=(b.height||e.height||1)/2,r=b.radius||e.radius||.4,was=Y.clone().applyQuaternion(on?old.q:id),mid=(ride?.pos||e.pos).clone().addScaledVector(was,h);
  const at=support(f,mid),n=mid.clone().sub(at.center),far=n.length()-at.r;if(at.past>0||at.over>.4||!(n.length()>1e-6))return null;n.normalize();
  const hit=this.floor(mid,Math.max(far,0)+3);
  const floor=hit&&!this.onTop(f,hit.collider)?hit:null;
  return {b,h,r,was,mid,on,n,far,down:floor?floor.dist:hit?Infinity:this.beside(f,mid,Math.max(far,0)+1),slope:floor?.normal};
 }
 // Has the ground hold of him, and not this field?
 keep(e,f){
  if(!f._surface?.shape||f._surface.shape.sense||!this.stands(f))return false;
  const p=this.place(e,f);if(!p||p.down===Infinity)return false;
  const foot=real(p.b.groundCollider||e.groundCollider),grounded=e.mounted?p.b.grounded:e.grounded??p.b.grounded;
  if(grounded&&foot){
   if(this.piecesOf(f).has(foot.owner))return false;
   if(!this.pulling.has(foot.owner)&&!this.onTop(f,foot))return true;
  }
  if(grounded)return !p.on;
  return p.on?p.down<p.far-.3:p.down<p.far+.3; // in the air the nearer one, with a little for the one he left
 }
 // Is he about to run into the other one? -> {field: null for the ground, from, up, mid, at: where his middle goes}
 crossing(e,usable){
  const old=e.gravityFrame,ride=e.mounted,b=ride?.kb?.body||ride?.body||e.body||e;
  if(!(ride?b.grounded:e.grounded??b.grounded)||old&&!old.orbit)return null;
  const h=(b.height||e.height||1)/2,r=b.radius||e.radius||.4,v=(b.vel?.isVector3?b.vel:e.vel);if(!v?.isVector3||v.lengthSq()<.04)return null;
  const room=Math.hypot(r,h)-h+.1; // his edge is this much nearer than his middle seems
  for(const f of old?.orbit?[old.field]:this.fields){
   if(!f?._surface?.shape||f._surface.shape.sense||!usable(f)||!this.stands(f))continue;
   const p=this.place(e,f);if(!p?.slope)continue;
   const [near,far,to,from]=p.on?[p.far,p.down,p.slope,p.n]:[p.down,p.far,p.n,p.slope],into=-v.dot(to);
   if(into<.2||far-near>room+into*.035||to.angleTo(from)<.35)continue;
   const g=from.clone().sub(to),at=p.mid.clone().addScaledVector(g,-2*(near-far)/g.lengthSq()).addScaledVector(p.on?Y:p.n,Math.max(0,h+.02-near)); // (his soles on it, not in it)
   return {field:p.on?null:f,from:p.was,up:p.on?Y.clone():p.n,mid:p.mid,at};
  }
  return null;
 }
}
