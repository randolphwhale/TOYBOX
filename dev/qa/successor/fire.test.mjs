// w's rule for fire (PIECE-CHECKLIST.md, section 2): every fire stays between two baselines, Comet and Molten lantern, light. This check holds what a machine can:
//   1. a remade piece that burns takes its fire from src/successor/models/r3/_hazards_fire.js and draws none of its own
//   2. each fire is made of flame parts of those two styles only, and is small enough for a handheld, in every version of the piece
// Whether it looks right is still for eyes:  node dev/models/firepieces.mjs /tmp/fire --still=1,3,10
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { serve } from '../../remodel/serve.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), MODELS = path.join(ROOT, 'src/successor/models'), TRIS = 3400, ALL = 6500, DRAWS = 3; // one flame, all flames of one piece, and calls for each fire (the glow on the ground is one more)
// made before the rule. Take a file off this list when it is remade; never add one
const OLDER = new Set(['world/_fire.js', 'world/_p_fire.js', 'world/elem_brazier.js', 'world/elem_oil_puddle.js', 'world/flame_jet.js', 'pieces/spell_fireball.js', 'pieces/pu_boots.js', 'pieces/base_bomb.js', 'r3/base_bomb.js']);
const SHARED = new Set(['_hazards_fire.js', '_hazards_fires.js', '_hazards_blaze.js']), EXHIBIT = /^(fires|fire_\w+|_hazards_fireshow)\.js$/; // the options w chose between, in the gallery only
const OWN = /(['"`])flames?\1|\b(?:addFlame|flameGeo|flameMat|makeBlaze)\b|_hazards_(?:fires|blaze)\.js|_(?:p_)?fire\.js['"]/;
let bad = 0; const fail = (m) => { bad++; console.log('FAIL ' + m); }, burn = [];
for (const dir of ['r3', 'pieces', 'world']) for (const f of fs.readdirSync(path.join(MODELS, dir)).filter((x) => x.endsWith('.js'))) {
  if (SHARED.has(f) || EXHIBIT.test(f)) continue; const text = fs.readFileSync(path.join(MODELS, dir, f), 'utf8'), shared = /_hazards_fire\.js['"]/.test(text), own = OWN.test(text.replace(/[^'"]*_hazards_fire\.js/g, '')) && !shared || /_hazards_(?:fires|blaze)\.js/.test(text);
  if (shared && !f.startsWith('_')) burn.push([dir, f.slice(0, -3)]); if (own && !OLDER.has(`${dir}/${f}`)) fail(`${dir}/${f}: draws its own fire. Use addFire and burn from r3/_hazards_fire.js`);
  if (shared && OLDER.has(`${dir}/${f}`)) fail(`${dir}/${f}: uses the shared fire now. Take it off the OLDER list in this check`);
}
const { chromium } = createRequire(import.meta.url)('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => fail('page error ' + e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/shot.html`); await p.waitForFunction('window.ready');
for (const [dir, id] of burn) {
  const list = await p.evaluate(async ([dir, id]) => { const m = (await import(`./models/${dir}/${id}.js`)).default, out = [];
    for (const v of [...(m.variants?.length ? m.variants : [{}]), ...(m.views || [])]) { const o = { ...v.opts, anim: (v.anims || m.anims)?.[0], dt: 1 / 60 }, g = (v.build || m.build)(o); (v.animate || m.animate)?.(g, 0.7, o); const fires = [];
      g.traverse((n) => { if (!n.userData.fire) return; let tris = 0, draws = 0, feet = 1; const parts = []; n.getObjectByName('fire').traverse((o) => { if (!o.isMesh) return; const q = o.geometry; draws++; parts.push(o.name); tris += (q.index ? q.index.count : q.attributes.position.count) / 3 * (q.isInstancedBufferGeometry ? q.instanceCount : 1); feet = Math.max(feet, new Set(Array.from({ length: q.attributes.spot?.count || 0 }, (_, i) => q.attributes.spot.getX(i) + ',' + q.attributes.spot.getY(i))).size); }); fires.push({ style: n.userData.fire, tris, draws, feet, parts }); }); out.push([v.label || 'as placed', fires]); } return out; }, [dir, id]);
  if (!list.some(([, f]) => f.length)) fail(`${id}: names the shared fire but no version of it burns`);
  for (const [label, fires] of list) { const total = fires.reduce((n, f) => n + f.tris, 0); if (total > ALL) fail(`${id}, ${label}: ${total} triangles of fire, more than ${ALL}`);
    for (const f of fires) { const each = Math.round(f.tris / f.feet); if (each > TRIS) fail(`${id}, ${label}: ${each} triangles for one flame, more than ${TRIS}`); if (f.draws > DRAWS) fail(`${id}, ${label}: ${f.draws} draws for one fire, more than ${DRAWS}`);
      const may = { comet: 'tongues puffs', lantern: 'cards veils' }[f.style]?.split(' '); if (!may || f.parts.some((x) => !may.includes(x))) fail(`${id}, ${label}: ${f.style} made of ${f.parts.join(' and ')} is not one of the two styles`);
      console.log(`${id}, ${label}: ${f.style}, ${f.feet} flame(s), ${f.tris} triangles, ${f.draws} draws`); } }
}
if (!burn.length) fail('no piece uses the shared fire'); await b.close(); s.close(); console.log(`${burn.length} burning pieces: ${bad ? bad + ' faults' : 'all on the shared fire and within budget'}`); process.exit(bad ? 1 : 0);
