// When the graphics card resets (the computer slept, the driver restarted, or the browser took the card back from a game left
// waiting), three.js rebuilds everything it had there. A texture painted on a 2D canvas cannot be rebuilt: the browser empties that
// canvas in the same reset, so three uploads nothing, and grass, earth and bricks turn black.
//
// So a copy of every canvas that becomes a texture is kept in main memory, packed as PNG, and painted back before the next picture.
// It hears of every texture by its needsUpdate, so every piece is covered, with nothing to remember when a new one is made.
//
// A picture that is painted once on a canvas of the interface and then kept is the same case: keepCanvas(canvas).
//
//   const keep = keepPictures(renderer, THREE.Texture, again);   again(): everything is back, the interface may paint itself anew
//   keep.busy   true while the pictures are being painted back: draw nothing until then

const SETTLE = 1500; // ms without a repaint before the copy is made: a canvas repainted all the time (an arcade screen) paints itself again anyway
const AT_ONCE = 4; // copies started in one go, so that a new level does not pack all of its textures in the same moment

const blank = (canvas) => { // the browser hands an emptied canvas back fully transparent
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(canvas, 0, 0, 16, 16); return !g.getImageData(0, 0, 16, 16).data.some((v) => v);
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const kept = new WeakMap(); // canvas -> { at: last painted, blob, w, h }
const live = new Set(); // weak references, so a level that is gone takes its canvases with it
let wake = null;
export function keepCanvas(canvas) { // call it again when the canvas is painted anew
  if (typeof HTMLCanvasElement === 'undefined' || !(canvas instanceof HTMLCanvasElement)) return canvas;
  let k = kept.get(canvas); if (!k) { kept.set(canvas, k = { blob: null }); live.add(new WeakRef(canvas)); }
  k.at = performance.now(); k.due = true; wake?.(); return canvas;
}

export function keepPictures(renderer, Texture, again = () => {}) {
  const gl = renderer.getContext(), dom = renderer.domElement;
  let timer = 0, resets = 0;
  const keep = { busy: false, copied: 0, restored: 0, get waiting() { let n = 0; for (const ref of live) { const c = ref.deref(); if (c && kept.get(c).due) n++; } return n; } };

  wake = () => { if (!timer) timer = setTimeout(copy, SETTLE); }; if (live.size) wake();
  // every new or repainted texture says needsUpdate, also one that has not been drawn yet
  const { set } = Object.getOwnPropertyDescriptor(Texture.prototype, 'needsUpdate');
  Object.defineProperty(Texture.prototype, 'needsUpdate', { configurable: true, set(on) { set.call(this, on); if (on === true && !keep.busy) keepCanvas(this.image); } });

  function copy() {
    timer = 0; if (keep.busy || gl.isContextLost()) return;
    const now = performance.now(); let started = 0, more = false;
    for (const ref of live) {
      const c = ref.deref(); if (!c) { live.delete(ref); continue; }
      const k = kept.get(c); if (!k.due) continue;
      if (now - k.at < SETTLE || started >= AT_ONCE) { more = true; continue; }
      started++; k.due = false; const at = k.at, reset = resets, w = c.width, h = c.height;
      try { c.toBlob((blob) => { if (blob && reset === resets && at === k.at && !gl.isContextLost()) { Object.assign(k, { blob, w, h }); keep.copied++; } }); } catch (e) {} // (a canvas that may not be read)
    }
    if (more) timer = setTimeout(copy, started ? 60 : SETTLE / 3);
  }

  async function paintBack(canvas) {
    const k = kept.get(canvas); if (!k.blob || k.w !== canvas.width || k.h !== canvas.height || !blank(canvas)) return; // still there, or painted anew since
    const picture = await createImageBitmap(k.blob), g = canvas.getContext('2d'); if (!g || blank(picture)) return; // (it was empty all along)
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'copy'; g.drawImage(picture, 0, 0); g.restore();
    picture.close(); if (blank(canvas)) return canvas; // the canvas itself is not back yet: once more
    keep.restored++;
  }
  dom.addEventListener('webglcontextlost', () => { resets++; keep.busy = true; });
  dom.addEventListener('webglcontextrestored', async () => {
    const mine = resets; let todo = [...live].map((ref) => ref.deref()).filter(Boolean);
    try { for (let i = 0; todo.length && i < 20 && mine === resets; i++) { if (i) await sleep(50); todo = (await Promise.all(todo.map((c) => paintBack(c).catch(() => null)))).filter(Boolean); } }
    finally { if (mine === resets) { keep.busy = false; if (keep.waiting) wake(); try { again(); } catch (e) { console.error('[keep]', e); } } }
  });
  return keep;
}
