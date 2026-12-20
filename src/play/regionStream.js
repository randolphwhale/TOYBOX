import { Frustum, Matrix4, Vector3, Sphere } from 'three';

// One dispatcher per scene. Other render hooks can be installed on either
// side of this one, including when a play session is restarted in place.
// A render deadline only governs speculative buffers. Simulation and
// required geometry are both independent of its duration.
const renderMs = () => performance.now(); // determinism-ok: renderer prefetch and GPU buffer retirement
const dispatchers = new WeakMap();
function dispatcher(scene) {
  let hooks = dispatchers.get(scene);
  if (!hooks) {
    const previous = scene.onBeforeRender;
    hooks = new Set();
    dispatchers.set(scene, hooks);
    scene.onBeforeRender = function(...args) {
      previous?.apply(this,args);
      for (const run of hooks) run(args[2]);
    };
  }
  return hooks;
}

export function streamRegions(world, chunks, build, drop, stats) {
  const hooks = dispatcher(world.deps.scene);
  const cells=Array.from(chunks,([key,ch])=>{ch.key=key;return ch});
  const planes = new Frustum(), clip = new Matrix4(), eye = new Vector3(), guard = new Sphere();
  const queue = [];
  let frame = 0;
  Object.assign(stats,{regions:chunks.size,resident:0,evictions:0,prefetched:0,required:0});
  for (const ch of cells) ch.sphere = ch.bounds.getBoundingSphere(new Sphere());
  function update(camera = world.deps.camera) {
    if (!camera?.isCamera) return;
    camera.updateWorldMatrix(true,false);
    eye.setFromMatrixPosition(camera.matrixWorld);
    planes.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const player = world.player?.pos;
    frame++;
    queue.length = 0;
    for (const ch of cells) {
      if (!ch.members.size) continue;
      const s = ch.sphere;
      const distance = Math.sqrt(Math.min(eye.distanceToSquared(s.center),
        player ? s.center.distanceToSquared(player) : Infinity)) - s.radius;
      // Include the shadow neighbourhood and actual geometry extents, even
      // when the origin of a long bridge is behind the camera.
      if (distance < 80 || planes.intersectsSphere(s)) {
        ch.last = frame;
        if (!ch.loaded) { build(ch.key); stats.required++; }
        continue;
      }
      guard.copy(s); guard.radius += 32;
      if (distance < 136 || planes.intersectsSphere(guard)) {
        ch.last = frame;
        if (!ch.loaded) { ch.priority = distance; queue.push(ch); }
      }
    }
    // Teleports and cuts get a complete frame. Speculative work and
    // retirement share a soft budget so a turn can't free an entire city.
    const end = renderMs() + 1;
    if (queue.length) queue.sort((a,b)=>a.priority-b.priority);
    for (let i=0;i<Math.min(4,queue.length) && renderMs()<end;i++) {
      build(queue[i].key); stats.prefetched++;
    }
    let freed = 0;
    for (const ch of cells) {
      if (ch.loaded && frame-ch.last>90) {
        if (renderMs()>=end) break;
        drop(ch); stats.evictions++;
        if (++freed===4) break;
      }
    }
  }
  hooks.add(update);
  return {update,dispose:()=>hooks.delete(update)};
}
