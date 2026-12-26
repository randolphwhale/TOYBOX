// Planets: every piece that can be made into one is walked and hopped round, its hitbox and model are compared with its pull,
// and the editor's "which way is up" agrees with the running game.
import {engine,makeWorld,stubInput,setInput} from '../lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const {shapeGap}=await import('../../../src/play/planetShapes.js');
const {planetAt}=await import('../../../src/play/planetUp.js');
const {kit}=await import('../../../src/gfx/meshkit.js').catch(()=>({}));
const V=THREE.Vector3,Q=THREE.Quaternion;let bad=0;
const check=(name,ok,info='')=>{console.log((ok?'  ok   ':'  FAIL ')+name+(info?'  '+info:''));if(!ok)bad++};
const part=(id,type,pos,props={},scale=[1,1,1],yaw=0)=>({id,type,pos,props,scale,yaw,rot:0});
async function level(parts){const w=await makeWorld({name:'p',version:1,settings:{killY:-400},parts},{noBatch:true});w.player.invincible=true;w.keys=stubInput();setInput(w,w.keys);return w}
const upOf=p=>new V(0,1,0).applyQuaternion(p.gravityFrame?.q||new Q());
function follow(p,dir){let last=null;p._wish=()=>{
 const u=upOf(p);if(last)dir.applyQuaternion(new Q().setFromUnitVectors(last,u));last=u;dir.addScaledVector(u,-dir.dot(u)).normalize();
 const v=dir.clone(),f=p.ctx.worldRef.gravity?.inFrame;if(f)v.applyQuaternion(f.inv);v.y=0;if(v.length()<1e-3)return{x:0,z:0,mag:0};v.normalize();return{x:v.x,z:v.z,mag:1}}}

const pick=(process.argv[2]||'').split(',').filter(Boolean);
const cases=[
 ['terrain_block',[2,16,2],5],['terrain_block',[1,1,1],14],['terrain_block',[.5,4,2],8],['ice_block',[4,6,4],6],['vw_dungeon_wall',[4,4,2],9],
 ['land_acorn',[4,4,4],2],['land_donut',[2.6,2.6,2.6],4],['land_cone',[2.5,2.5,2.5],4],['land_log',[3,3,3],5],
 // stretched in the editor first: a flat and a steep cone, a long and a short log, a thin and a fat donut
 ['land_cone',[4,1.2,4],12],['land_cone',[1.6,4,1.6],8],['land_log',[2,2,6],8],['land_log',[6,6,2],5],['land_donut',[3,1.5,3],9],['land_donut',[2.6,3.4,2.6],4],
 // bent strips, thinner than the others, so their rims turn faster
 ['land_arch',[1,1,1],14],['land_arch',[2,1.4,2.5],14],['land_tunnel',[1,1,1],14],['land_tunnel',[1.6,1.6,.6],14],['land_half_pipe',[1,1,1],14],['land_half_pipe',[.8,1.8,2],14]];
for(const [type,scale,limit] of cases.filter(c=>!pick.length||pick.includes(c[0])))for(const hop of [false,true]){
 const make=()=>part('t',type,[3,5,-2],{planet:true},scale,25);
 const def=registry.getDef(type),at=planetAt(make(),def);
 if(!at){check(type+' is a planet',false);continue}
 const size=def.size.map((v,i)=>v*scale[i]),ring=type==='land_donut'?.34*size[0]:.1;
 const w=await level([part('start','start',[3+ring,5+size[1]+2,-2]),make()]),p=w.player,e=w.entities.find(x=>x.part?.id==='t'),S=e._surface.shape;
 follow(p,new V(1,0,.4).normalize());
 let turn=0,off=0,agree=0,top=0,last=null,low=1,refill=0;
 for(let i=0;i<900;i++){
  if(hop&&i%70===30){w.keys.jump.pressed=w.keys.jump.held=true}else if(hop&&i%70===50)w.keys.jump.held=false;
  w.update(1/60);if(i<90)continue;
  const u=upOf(p);if(last)turn=Math.max(turn,u.angleTo(last)*57.3);last=u;
  const local=p.pos.clone().sub(e.pos).applyAxisAngle(new V(0,1,0),-e.yaw),gap=shapeGap(S,local);
  if(p.grounded)off=Math.max(off,Math.abs(gap));top=Math.max(top,gap);
  if(S.r>=1.6)agree=Math.max(agree,at.up(p.pos).angleTo(u)*57.3);low=Math.min(low,u.y);
 }
 const name=`${type} ${size.map(x=>+x.toFixed(1)).join(' x ')} ${hop?'hopping':'running'}`;
 check(name+': all the way round',low<-.7,`lowest up ${low.toFixed(2)}`);
 check(name+': never turns fast',turn<limit,`${turn.toFixed(1)} degrees a frame at most`);
 check(name+': feet on the surface',off<.08,`${off.toFixed(3)} m`);
 check(name+': stays with the planet',top<(hop?6.5:.3),`${top.toFixed(1)} m at most`);
 if(S.r>=1.6)check(name+': the editor agrees which way is up',agree<3,`${agree.toFixed(1)} degrees`);
 w.dispose?.();
}
// A pattern is enlarged with its piece: a donut of any size has the normal donut's sprinkles, in the same places
{
 const spots=async k=>{const w=await level([part('start','start',[0,60,0]),part('t','land_donut',[0,0,0],{},[k,k,k])]);let s=null;w.entities.find(x=>x.part?.id==='t').object3D.traverse(m=>{if(m.name==='sprinkles')s=m.userData.spots});return s||[]};
 const one=await spots(1);
 for(const k of [.3,.5,2,4]){const s=await spots(k);check(`donut at ${k}x has the normal sprinkles`,one.length>9&&s.length===one.length&&s.every((p,i)=>Math.hypot(...p.map((x,j)=>x-one[i][j]))<1e-3),`${s.length} of ${one.length}`)}
}
// What you see is what is solid
for(const [type,scale] of [...cases,['land_loop',[1,1,1]],['land_loop',[1.5,1,2]]].filter(c=>!pick.length||pick.includes(c[0])))for(const planet of [true,false]){
 const def=registry.getDef(type);if(type.startsWith('vw_')||type==='ice_block'||!type.startsWith('land_')&&!planet)continue;
 const t=part('t',type,[0,0,0],{planet},scale),w=await level([part('start','start',[0,60,0]),t]),e=w.entities.find(x=>x.part?.id==='t');
 const root=e.object3D;root.updateMatrixWorld(true);const box=new THREE.Box3(),big=S=>Math.max(...['x','y','z'].map((k,i)=>S.size[i]-(box.max[k]-box.min[k])));let out=0,inn=0,n=0;const v=new V();
 const {planetShape}=await import('../../../src/play/planetShapes.js');
 const S=planetShape(def.planetKind,def.size.map((x,i)=>x*scale[i]),{planet});
 root.traverse(m=>{if(!m.isMesh||m.name==='grass-blades')return;const a=m.geometry.attributes.position;for(let i=0;i<a.count;i+=3){v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);const g=shapeGap(S,v);out=Math.max(out,g);box.expandByPoint(v);n++}});
 // and the upright colliders used by the camera
 let col=0;for(let i=0;i<400;i++){const a=i*2.39996,k=Math.sqrt((i+.5)/400)*.97,x=Math.cos(a)*k*S.size[0]/2,z=Math.sin(a)*k*S.size[2]/2;
  let hi=-1;for(const c of e.colliders)if(c.contains(x,z)&&c.worldTop(x,z)-c.worldBottom(x,z)>.01)hi=Math.max(hi,c.worldTop(x,z));if(hi<0)continue;v.set(x,hi,z);const g=shapeGap(S,v);if(g<S.r*.9)col=Math.max(col,Math.abs(g))}
 check(`${type} ${planet?'planet':'plain'}: model and hitbox match`,n>50&&out<.25&&col<.25&&big(S)<Math.max(.3,S.size[0]*.03),`model at most ${out.toFixed(2)} m proud, camera solid within ${col.toFixed(2)} m, model short by ${Math.max(0,big(S)).toFixed(2)} m at most`);w.dispose?.();
}
// What cannot be a planet
const slab=registry.getDef('terrain_block');
for(const [label,props] of [['springy',{footing:'spring'}],['moving belt',{footing:'moving belt'}],['one way',{passage:'one way'}],['false',{passage:'scenery'}],['uncoupled',{gravityUncoupled:true}],['not made into one',{planet:false}]])
 check('no pull when '+label,!planetAt(part('t','terrain_block',[0,0,0],{planet:true,...props},[2,8,2]),slab));
check('no pull under half a metre thick',!planetAt(part('t','terrain_block',[0,0,0],{planet:true},[2,.4,2]),slab));
for(const id of ['fence','signpost','tree','land_tree','spring','ladder'])check(id+' does not offer it',!registry.getDef(id).props?.planet&&!registry.getDef(id).props?.wrapGravity);
check('Pocket Planet answers too',planetAt(part('t','gravity_planetoid',[0,0,0]),registry.getDef('gravity_planetoid'))?.up([0,-5,0]).y<-.99);
check('older "Gravity follows terrain" answers too',planetAt(part('t','shape_cone',[0,0,0],{wrapGravity:true},[4,4,4]),registry.getDef('shape_cone'))?.up([0,-3,0]).y<-.9);
console.log(bad?`${bad} failed`:'all ok');process.exit(bad?1:0);
