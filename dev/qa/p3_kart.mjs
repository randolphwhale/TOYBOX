// Rumble strip coverage and a complete mounted chase through both loop geometries.
// node dev/qa/p3_kart.mjs [--fps 30|60|144]
import { installDomStub, engine, makeWorld, stubInput, setInput, heavySlot, opt, finish } from './lib.mjs';
heavySlot(); installDomStub();
const { kit, THREE, registry } = await engine();
await registry.ensureAll?.();
const K = await import('../../src/parts/kit_kart_track.js');
const V = THREE.Vector3, fails = [], fps = +opt('fps', 60);
let edges = 0, probes = 0;
for (const def of registry.allDefs().filter(d => K.isTrackPiece(d.id))) {
  const part = { type: def.id, id: 'test', scale: [1,1,1], pos: [0,0,0], props: { edgeL: 'kerb', edgeR: 'kerb' } };
  const geom = K.pieceGeom(part);
  if (!geom) continue;
  const root = def.buildMesh(part, kit); root.updateMatrixWorld(true);
  // At each sample interval the top must be one contiguous layer.
  const ray = new THREE.Raycaster(); ray.far = 0.065;
  const edgesHere = root.children.filter(m => m.userData.trackEdge === 'kerb' || m.instanceColor && m.geometry.parameters?.width === 0.6);
  for (const seg of geom.segs) if (seg.prof.kind === 'flat') for (const sign of [1,-1]) {
    if ((sign > 0 ? seg.edgeL : seg.edgeR) !== 'kerb') continue;
    edges++;
    const strips = edgesHere.splice(0, 1); // alternate routes can legitimately cross
    let defects = 0;
    const corner = (i,dx) => new V(...seg.P[i]).addScaledVector(new V(...seg.L[i]), sign * (seg.W[i] / 2 + 0.3) + dx).addScaledVector(new V(...seg.U[i]), 0.06);
    for (let i = 1; i < seg.n; i++) {
      const dir = new V(...seg.U[i]).lerp(new V(...seg.U[i-1]), 0.37).normalize().negate();
      // On a twisting surface the bilinear midpoint can be off the triangle.
      const at = corner(i,-0.3).lerp(corner(i,0.3),0.5).multiplyScalar(0.63).addScaledVector(corner(i-1,0.3),0.37);
      ray.set(at.addScaledVector(dir, -0.035), dir); probes++;
      const hits = ray.intersectObjects(strips);
      if (hits.length !== 1 || Math.abs(hits[0].distance - 0.035) > 0.008) defects++;
    }
    if (defects) fails.push(def.id + ' edge ' + sign + ': ' + defects + ' uneven/overlapping intervals');
  }
}
if (!edges) fails.push('No kerbs tested');
const stats = [];
for (const [type,radius] of [['kt_loop',4],['kt_loop_tilted',4],['kt_loop',6],['kt_loop_tilted',6],['kt_loop',9],['kt_loop_tilted',10]]) {
  const { parts } = K.layChain([['kt_straight',{ length: 24 }],[type,{ radius }],['kt_straight',{ length: 40 }]], { pos:[0,12,0], yaw:0 }, 'p');
  const pos = K.localToWorld(parts[0], [0,K.DECK_Y,3]);
  const lvl = { version:1, name: type, settings:{killY:-120,kits:{kart:true}}, parts:[...parts,
    { id:'kart', type:'kart_racer', pos, rot:0, yaw:0, scale:[1,1,1], props:{} },
    { id:'st', type:'start', pos:[6,pos[1]+1,3], rot:0, yaw:0, scale:[1,1,1], props:{} }] };
  const w = await makeWorld(lvl, { noBatch:true }), inp = stubInput(); setInput(w, inp);
  const k = w.entities.find(e=>e.isKart), cam = w.camera.camera;
  w.player.mount(k); const T = k.kb.track; T.ensure();
  let minUp=1, maxTurn=0, maxRelativeTurn=0, minBack=100, minClear=100, maxStep=0, done=false, prev=null;
  for (let i=0; i<fps*15; i++) {
    const sf=k.surf;
    if (sf) {
      const a=T.routePoint(sf.d+8+Math.abs(k.speed)*0.3,0);
      if (a) inp.move.x=THREE.MathUtils.clamp(new V(...a.pos).sub(k.pos).dot(k.kb._right(new V()))*0.25,-1,1);
    }
    inp.move.z=1; w.update(1/fps);
    if (i<fps*2 || k.kb.mode!=='track') continue;
    const seg=T.segs[k.kb.seg];
    if (seg.part.id==='p3' && k.kb.s>9) { done=true; break; }
    minUp=Math.min(minUp,k.camUp.y);
    const rel=cam.position.clone().sub(k.pos);
    minBack=Math.min(minBack,-rel.dot(k.camFwd));
    const r=rel.applyQuaternion(k.kb.quat.clone().invert());
    const under=T.locate(cam.position.toArray(), {minH:-2,maxH:5,slack:0.1});
    if (under) minClear=Math.min(minClear,under.h);
    const local = k.kb.quat.clone().invert().multiply(cam.quaternion);
    if (prev) {
      maxRelativeTurn=Math.max(maxRelativeTurn,local.angleTo(prev.local)*fps);
      maxTurn=Math.max(maxTurn,cam.quaternion.angleTo(prev.q)*fps);
      maxStep=Math.max(maxStep,r.distanceTo(prev.r)*fps);
    }
    prev={q:cam.quaternion.clone(), r, local};
  }
  stats.push({type,radius,done,minUp,maxTurn,maxRelativeTurn,minBack,minClear,maxStep});
  if (!done || minUp>-0.9 || maxRelativeTurn>4 || maxTurn>Math.max(6,42/radius) || minBack<Math.min(radius < 5 ? 1.4 : radius * 0.44, 2.5) || minClear<(radius < 5 ? 0.2 : 0.4) || /* the smallest loop: there is no room for the full distance behind him */ maxStep>26) fails.push(type+' poor chase '+JSON.stringify(stats.at(-1)));
  w.dispose();
}
console.log({edges,probes,stats});
finish({name:'p3_kart',status:fails.length?'FAIL':'PASS',summary:edges+' edges, '+probes+' probes, '+stats.length+' loop drives at '+fps+' Hz, '+fails.length+' failures',offenders:fails});
