// A picture of a weapon or tool from its own model, for the gear strip: gearPicture(record, done, look) -> done(image), or done(null) when it has none. look: the colours its maker gave it.
// Uses the editor's thumbnail studio and its store (gfx/thumbnails.js); a new picture is taken when the browser is idle, never in the middle of a frame.
import { keepCanvas } from '../../gfx/keepPictures.js';
import { makeThumbnail, loadThumbnail } from '../../gfx/thumbnails.js';
const made = new Map(), later = (fn) => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 600 }) : setTimeout(fn, 60));
const taken = (def) => loadThumbnail(def).then((url) => url || new Promise((res) => later(() => res(makeThumbnail(def))))).then((url) => new Promise((res) => { if (!url || url === 'empty') return res(null); const img = new Image(); img.onload = () => res(trim(img)); img.onerror = () => res(null); img.src = url; })).catch(() => null);
export function gearPicture(rec, done, look = null) {
  if (!rec?.buildMesh) return done(null);
  const id = rec.id + (look ? ' ' + JSON.stringify(look) : ''); let p = made.get(id);
  if (!p) {
    // how it is turned for its picture: a weapon whose usual turn hides its shape brings its own (`picture` in its record)
    const turn = rec.picture || (rec.kind === 'ranged' ? [0, -0.9, 0.35] : [-0.25, 0.5, -0.75]);
    const def = { id: 'held:' + id, thumbProps: rec.picture && { turn }, buildMesh: (part, kit) => { const m = rec.buildMesh(kit, look ? { props: { $look: look } } : null), g = kit.group(m); m.rotation.set(...turn); return g; } };
    made.set(id, p = taken(def));
  }
  p.then(done);
}
// the same for a whole piece (a mount in a shop, say), from its own thumbnail
export const partPicture = (def, done) => (def?.buildMesh && !def.stub ? taken(def).then(done) : done(null));
// only the thing itself, without the empty room around it, and the same shape all white for its rim
function trim(img) {
  const W = img.naturalWidth, H = img.naturalHeight, all = document.createElement('canvas'); all.width = W; all.height = H; const q = all.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0);
  const d = q.getImageData(0, 0, W, H).data; let l = W, t = H, r = 0, b = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 90) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  if (r <= l || b <= t) return null; const w = r - l + 1, h = b - t + 1, make = (fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return keepCanvas(c); };
  const top = make((g) => g.drawImage(all, -l, -t)), flat = (color) => make((g) => { g.drawImage(top, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h); });
  return { top, white: flat('#ffffff'), dark: flat('#24305a'), w, h };
}
// the thing with a white rim and a soft shadow, size units across its longer side, x, y its middle
export function cutout(g, p, x, y, size, rim = size > 34 ? 2.4 : 1.8) {
  const k = (size - rim * 2) / Math.max(p.w, p.h), w = p.w * k, h = p.h * k, put = (c, dx, dy) => g.drawImage(c, x - w / 2 + dx, y - h / 2 + dy, w, h), round = (c, dy = 0, dx = 0) => { for (let i = 0; i < 16; i++) put(c, Math.cos((i * Math.PI) / 8) * rim + dx, Math.sin((i * Math.PI) / 8) * rim + dy); };
  g.save(); g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.12; round(p.dark, 2.5, 1.5); g.globalAlpha = 1; round(p.white); put(p.top, 0, 0); g.restore();
}
