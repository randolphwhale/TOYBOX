// Lass's skirt in the moves where a boot or a leg used to show through it (tiptoe, pushing, a net, going round and up a tree, crawling), played with
// real keys in the real World. dev/lad/skirt.mjs measures every scene. Run: node dev/qa/successor/skirt_scenes.test.mjs
import { SCENES } from '../../lad/scenes.mjs';
import { play } from '../../lad/headless.mjs';
import { through } from '../../lad/skirt.mjs';
let bad = 0;
for (const [name, state, most] of [['walk', 'tiptoe', 0], ['push', 'run', 0], ['net', 'net', 0.06], ['around_tree', 'pole', 0.05], ['updown_tree', 'pole', 0.12], ['crawl', 'crouch', 0.12]]) { // most: the share of frames in which a little may show
  let n = 0, hit = 0; await play({ ...SCENES[name], who: 'lass' }, (p, f) => { if (f < 3 || f % 2 || p.state !== state) return; n++; if (through(p.model) > 2) hit++; });
  const ok = n > 10 && hit <= n * most; if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}: a leg shows through her skirt in ${hit} of ${n} frames`);
}
console.log(bad ? `${bad} FAILED` : 'All passed.'); process.exit(bad ? 1 : 0);
