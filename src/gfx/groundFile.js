// Finished ground surfaces in a file, for a page that always shows the same level (see readyShapes in terrainBlock.js; the file is made by the page's
// own bake script, from the same version of the code). gzip of: [length of the list, 4 bytes][list, JSON][numbers].
//   list = [[key, [shape | null, ...]], ...]   shape = { n: points, at: [[attribute, numbers per point], ...], own: has tbL and tbN, i: length of the index }
//   numbers: 4 bytes each, stored as all first bytes, all second bytes and so on, which packs better; an index as steps from one entry to the next
import { BufferGeometry, BufferAttribute } from 'three';
import { readyShapes } from './terrainBlock.js';

export async function loadGround(url) {
  const file = await fetch(url); if (!file.ok) throw new Error(url + ' ' + file.status);
  const raw = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), size = new DataView(raw).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size)));
  let at = 4 + size;
  const words = (n) => { const from = new Uint8Array(raw, at, n * 4), to = new Uint8Array(n * 4); at += n * 4; for (let q = 0, i = 0; q < 4; q++) for (let k = q; k < n * 4; k += 4) to[k] = from[i++]; return to.buffer; };
  for (const [key, shapes] of list) {
    readyShapes.set(key, shapes.map((s) => { if (!s) return null; const g = new BufferGeometry(), put = (name, a, k) => g.setAttribute(name, new BufferAttribute(a, k));
      for (const [name, k] of s.at) { const a = new Float32Array(words(s.n * k)); if (name !== 'color' || k === 3) { put(name, a, k); continue; }
        const c = new Float32Array(s.n * 3); for (let i = 0; i < s.n; i++) c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = a[i]; put(name, c, 3); } // one grey per point
      if (s.own) { put('tbL', g.attributes.position.array.slice(), 3); put('tbN', g.attributes.normal.array.slice(), 3); }
      const d = new Int32Array(words(s.i)); let last = 0, top = 0; for (let i = 0; i < s.i; i++) { d[i] = last += d[i]; if (last > top) top = last; }
      g.setIndex(new BufferAttribute(top >= 65535 ? new Uint32Array(d) : new Uint16Array(d), 1)); return g; }));
    await new Promise((r) => setTimeout(r, 0));
  }
}
