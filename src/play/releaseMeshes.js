// Each teardown owns its own set. Clones can reuse a shape or material
// many times in one tree. A later world can still use an external template.
export function releaseOnce(item, seen) {
  if (!item || seen.has(item)) return;
  seen.add(item);
  item.dispose?.();
}
export function releaseMeshes(root, seen = new Set(), ownPaint = false) {
  root?.traverse?.(m => {
    if (!m.isMesh && !m.isLine && !m.isPoints) return;
    if (!m.geometry?.userData?.shared && !m.userData?.sharedGeo) releaseOnce(m.geometry, seen);
    if (ownPaint && m.userData?.ownMat) {
      if (Array.isArray(m.material)) for (const paint of m.material) releaseOnce(paint, seen);
      else releaseOnce(m.material, seen);
    }
  });
}
