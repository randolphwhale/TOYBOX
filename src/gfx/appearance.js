import {Vector3} from 'three';
import {recolouring} from './paletteShades.js';
// Per-placement finishes. Keep shared kit materials pristine and never change gameplay visibility.
const source = new WeakMap();
const swatch = m => m?.userData?.ownColours ? null : source.get(m) || m?.color?.getHexString();
export function palette(root) {
  const colors = new Set();
  root?.traverse(o => {
    if (!o.material || o.userData?.actorBatch) return;
    for (const m of [o.material].flat()) if (swatch(m)) colors.add(swatch(m));
  });
  return [...colors];
}
// how much of the model each colour covers, in square metres of visible surface
export function coverage(root) {
  const area = new Map(), a=new Vector3(), b=new Vector3(), c=new Vector3();
  root?.updateMatrixWorld?.(true);
  root?.traverseVisible(o => {
    const p=o.isMesh && o.geometry?.attributes?.position; if (!p || !o.material || o.userData?.actorBatch) return;
    const ix=o.geometry.index, mats=[o.material].flat(), groups=mats.length>1 && o.geometry.groups.length ? o.geometry.groups : [{start:0,count:ix?ix.count:p.count,materialIndex:0}];
    const at=(v,i)=>v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld);
    for (const g of groups) {
      const key=swatch(mats[g.materialIndex]); if (!key) continue; let sum=0;
      for (let i=g.start;i+2<g.start+g.count;i+=3){at(a,i);at(b,i+1);at(c,i+2);sum+=b.sub(a).cross(c.sub(a)).length()/2;}
      if (sum) area.set(key,(area.get(key)||0)+sum*(o.isInstancedMesh?o.count:1));
    }
  });
  return area;
}
// def and part: the piece, for the colours that follow its main ones (paletteShades.js). look.colors, one material at a time, wins.
export function dress(root, look, play=false, def=null, part=null) {
  if (!root || !look) return;
  const shades = recolouring(look.palette, def, part, () => palette(root));
  const copies = new Map(), masks = [];
  function paint(m) {
    if (!m) return m;
    if (copies.has(m)) return copies.get(m);
    const key = swatch(m), hex = look.colors?.[key] || shades?.get(key);
    const tint = key && /^#[0-9a-f]{6}$/i.test(hex);
    if (!tint && !(play && (look.invisible || look.channel))) return m;
    const copy = m.userData.ownColours ? m : m.clone(); // (water: each body has its own already, and a colour of its own setting)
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
