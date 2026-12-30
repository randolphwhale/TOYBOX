// Land takes a while to work out, and the editor, undo and play all ask for the same pieces again. The last ones are kept, up to so many
// corners in all. Whoever asks gets a model of their own to pose, paint and dispose of; only the long lists of numbers are shared, so
// that keeping one costs next to nothing while it is in use: give a mesh another geometry rather than changing the numbers in this one.
//   keepModel(key, build) -> Object3D      key: text that says everything the model depends on
import { BufferAttribute, BufferGeometry } from 'three';

const kept = new Map(), MOST = 3e6; let held = 0;
const cornersOf = (o) => { let n = 0; o.traverse((m) => { n += m.geometry?.attributes.position?.count || 0; }); return n; };
const same = (a) => new BufferAttribute(a.array, a.itemSize, a.normalized);
function like(from) {
  const g = new BufferGeometry(); g.name = from.name; for (const k in from.attributes) g.setAttribute(k, same(from.attributes[k])); if (from.index) g.setIndex(same(from.index));
  for (const s of from.groups) g.addGroup(s.start, s.count, s.materialIndex); g.boundingBox = from.boundingBox?.clone() || null; g.boundingSphere = from.boundingSphere?.clone() || null; g.userData = { ...from.userData }; return g;
}
export function keepModel(key, build) {
  let had = kept.get(key);
  if (!had) { const model = build(); had = { model, n: cornersOf(model) }; if (had.n > MOST / 2) return model; held += had.n; }
  kept.delete(key); kept.set(key, had); for (const [k, m] of kept) { if (held <= MOST) break; kept.delete(k); held -= m.n; }
  const copy = had.model.clone(true); copy.traverse((o) => { if (o.geometry) o.geometry = like(o.geometry); }); return copy;
}
