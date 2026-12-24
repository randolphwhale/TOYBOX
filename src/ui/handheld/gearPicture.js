// A picture of a weapon or tool from its own model, for the gear strip: gearPicture(record, done) -> done(image), or done(null) when it has none.
// Uses the editor's thumbnail studio and its store (gfx/thumbnails.js); a new picture is taken when the browser is idle, never in the middle of a frame.
import { makeThumbnail, loadThumbnail } from '../../gfx/thumbnails.js';
const made = new Map(), later = (fn) => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 600 }) : setTimeout(fn, 60));
export function gearPicture(rec, done) {
  if (!rec?.buildMesh) return done(null);
  let p = made.get(rec.id);
  if (!p) {
    const def = { id: 'held:' + rec.id, buildMesh: (part, kit) => { const m = rec.buildMesh(kit, null), g = kit.group(m); m.rotation.set(rec.kind === 'ranged' ? 0 : -0.25, rec.kind === 'ranged' ? -0.9 : 0.5, rec.kind === 'ranged' ? 0.35 : -0.75); return g; } };
    made.set(rec.id, p = loadThumbnail(def).then((url) => url || new Promise((res) => later(() => res(makeThumbnail(def))))).then((url) => new Promise((res) => { if (!url || url === 'empty') return res(null); const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = url; })).catch(() => null));
  }
  p.then(done);
}
