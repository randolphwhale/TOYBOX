// The Colours palette in the Appearance section: blobs stay on the palette, apart from each other, left of the thumb hole.
//   node dev/qa/successor/paintPalette.test.mjs
import assert from 'node:assert/strict';
import { blobLayout } from '../../../src/editor/appearance.js';

for (const named of [false, true]) for (let n = 1; n <= 60; n++) {
  const { d, at } = blobLayout(n, named), tag = `${n}${named ? ' named' : ''}`;
  assert.equal(at.length, n, tag);
  at.forEach((p, i) => {
    assert.ok(Math.hypot(p.x - 92, p.y - 90) + d / 2 <= 88, `${tag}: blob ${i} is on the palette`);
    assert.ok(p.x + d / 2 < 185 - 18, `${tag}: blob ${i} is left of the hole`);
    for (const q of at.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= d + 1, `${tag}: blobs apart`);
  });
  // a half circle opening right: top and bottom mirror each other
  assert.ok(Math.abs(at.reduce((s, p) => s + p.y - 90, 0)) < 1e-6, `${tag}: level`);
  if (n <= 28) assert.ok(d >= 15, `${tag}: big enough to click (${d})`);
}
console.log('PASS paint palette layout');
