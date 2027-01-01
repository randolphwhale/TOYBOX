// node dev/remodel/driver.mjs   -> src/successor/models/r3/_karts_lass.js (Lass at the wheel, see driver.js)
import { createServer } from 'vite'; import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); process.env.TOYBOX_SKIP_MANIFEST = '1';
const { chromium } = createRequire('/')('playwright');
const vite = await createServer({ root: ROOT, server: { port: 5200 + (process.pid % 700), hmr: false, watch: null }, logLevel: 'error' }); await vite.listen();
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
await p.goto(vite.resolvedUrls.local[0] + 'dev/remodel/driver.html'); await p.waitForFunction('window.ready', null, { timeout: 240000 });
const d = await p.evaluate(() => window.driver()); console.log(d.parts.map((q) => [q.color, q.tris, q.same, !!q.map].join(' ')).join('\n'));
fs.writeFileSync(path.join(ROOT, 'src/successor/models/r3/_karts_lass.js'), `// Made by dev/remodel/driver.mjs: Lass's own model from the game, sitting at a kart's wheel (straight, left, right). For the gallery only.
import * as K from '../kit.js';
const { THREE } = K, bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const PARTS = ${JSON.stringify(d.parts.map(({ same, tris, ...q }) => q))};
const PICS = await Promise.all(PARTS.map(async (q) => { if (!q.map) return null; const im = new Image(); im.src = q.map; await im.decode(); return im; })); // her painted face, ready before she is
let made = null;
const make = () => made ??= PARTS.map((q, k) => {
  const g = new THREE.BufferGeometry(), P = q.p.map((s) => new THREE.Float32BufferAttribute(Float32Array.from(new Int16Array(bytes(s)), (x) => x / 8000), 3)), N = q.n.map((s) => new THREE.Float32BufferAttribute(Float32Array.from(new Int8Array(bytes(s)), (x) => x / 127), 3));
  g.setAttribute('position', P[0]); g.setAttribute('normal', N[0]); g.setIndex([...new Uint16Array(bytes(q.i))]); g.morphAttributes.position = P.slice(1); g.morphAttributes.normal = N.slice(1); if (q.u) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bytes(q.u)), 2));
  let map = null; if (q.map) { map = new THREE.Texture(PICS[k]); map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; }
  return [g, K.mat(q.color, { finish: 'crisp', side: q.side, ...(map ? { map, transparent: true, alphaTest: 0.35, depthWrite: false, offset: 1 } : {}) })];
});
// a Group to put on a kart's seat joint; steer it with lass.steer(-1 .. 1), 1 = left
export function seatLass(M) { const g = new THREE.Group(); g.position.y = -${0.345 * 1.25}; const L = make().map(([geo, m]) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o; }); M.J.seat.add(g); return { root: g, steer: (s) => { for (const o of L) { o.morphTargetInfluences[0] = Math.max(0, s); o.morphTargetInfluences[1] = Math.max(0, -s); } } }; }
export function driveLass(M, l) { l.steer(K.clamp(-M.J.wheel.rotation.z / 2, -1, 1)); }
`);
await b.close(); await vite.close(); process.exit(0);
