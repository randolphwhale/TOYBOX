// Per-placement finishes. Keep shared kit materials pristine and never change gameplay visibility.
const source = new WeakMap();
const swatch = m => source.get(m) || m?.color?.getHexString();
export function palette(root) {
  const colors = new Set();
  root?.traverse(o => {
    if (!o.material || o.userData?.actorBatch) return;
    for (const m of [o.material].flat()) if (swatch(m)) colors.add(swatch(m));
  });
  return [...colors];
}
export function dress(root, look, play=false) {
  if (!root || !look) return;
  const copies = new Map(), masks = [];
  function paint(m) {
    if (!m) return m;
    if (copies.has(m)) return copies.get(m);
    const key = swatch(m), hex = look.colors?.[key];
    const tint = key && /^#[0-9a-f]{6}$/i.test(hex);
    if (!tint && !(play && (look.invisible || look.channel))) return m;
    const copy = m.clone();
    if (key) source.set(copy,key);
    if (tint) {
      copy.color.set(hex);
      if (m.emissive?.getHexString()===key) copy.emissive.set(hex);
    }
    copies.set(m,copy);
    masks.push([copy,m.colorWrite,m.depthWrite]);
    return copy;
  }
  root.traverse(o => {
    if (!o.material) return;
    if (play && o.isMesh && look.shadow && look.shadow !== 'default') o.castShadow = look.shadow === 'on';
    o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
  });
  if (!play) return;
  // Three's depth pass uses separate shadow materials. Suppress only colour + camera depth.
  const set = on => {
    const hide = !!look.invisible !== !!on;
    for (const [m,color,depth] of masks) {
      m.colorWrite = !hide && color;
      m.depthWrite = !hide && depth;
    }
  };
  set(false);
  return set;
}
