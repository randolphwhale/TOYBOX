// node dev/remodel/combos.mjs <id...> [--dist=/tmp/dist] [--out=/tmp/combos] [--max=24]   "Every option with every other option"
// Draws the piece in the real editor in every combination of the settings that change how it looks, and writes sheets for a person to look at:
//   <id>-looks.jpg     every combination of the looks (the Appearance choices, grass on sides, planet), one column per size (as placed, small,
//                      large, and stretched where that is allowed)
//   <id>-options.jpg   the same for all other settings that change the model, in a set where every pair of values meets
//   <id>-colours.jpg   one row per combination, one column per colouring (all black, all white, clashing), when the piece has named colours
// Each picture is taken from above and from below. Which settings matter is found by trying them: a setting counts when a value changes the
// model. Row labels name only what differs from a new piece. Options that are fine one at a time can be
// wrong together, and only looking shows it, so this prints where the sheets are and never says that a piece passed.
import { createRequire } from 'module'; import fs from 'fs'; import { serve, ensureDist } from '../qa/lib.mjs';
const a = process.argv.slice(2), opt = (k, d) => a.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, ids = a.filter((x) => !x.startsWith('--')), dir = opt('out', '/tmp/combos'), MAX = +opt('max', 36);
const { chromium } = createRequire('/')('playwright'); const { srv, url } = serve(opt('dist') || ensureDist()); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 300, height: 240 } }); let bad = 0;
p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.message.slice(0, 300)); }); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { bad = 1; console.log('ERROR', m.text().slice(0, 300)); } });
await p.goto(url + '?notitle'); await p.waitForFunction(() => window.app?.editor, null, { timeout: 90000 }); await p.waitForTimeout(800);
await p.evaluate(() => { document.querySelectorAll('button').forEach((x) => { if (/^Got it|Skip|Not now/.test(x.textContent)) x.click(); }); app.renderer.setAnimationLoop(null); app.clock.getDelta = () => 1 / 60; });

// what can be chosen: [{ key, label, values: [[value, word], ...] }]
const FACES = [[['top'], 'top'], [[], 'none'], [['top', 'bottom', 'front', 'back', 'right', 'left'], 'all faces'], [['bottom'], 'bottom'], [['front', 'right'], 'two sides']];
const axesOf = (id) => p.evaluate(([id, FACES]) => {
  const d = app.editor.def(id); if (!d) return null; const out = [];
  for (const [key, q] of Object.entries(d.props || {})) {
    if (q.legacy || key.startsWith('$')) continue; const words = new Map((d.appearanceOptions || []).find((o) => o.key === key)?.options || []);
    const named = (v) => [v, String(words.get(v) ?? v)];
    if (q.type === 'faces') out.push({ key, label: q.label || key, dflt: q.default, values: FACES });
    else if (q.type === 'bool') out.push({ key, label: q.label || key, dflt: !!q.default, values: [[!!q.default, q.default ? 'on' : 'off'], [!q.default, q.default ? 'off' : 'on']] });
    else if (Array.isArray(q.options) && q.options.length > 1 && q.options.length <= 12) { const v = q.options.map((o) => (o && typeof o === 'object' ? o.value ?? o[0] : o)); out.push({ key, label: q.label || key, dflt: q.default ?? v[0], values: [q.default ?? v[0], ...v.filter((x) => x !== (q.default ?? v[0]))].map(named) }); }
    else if (q.type === 'number' && Number.isFinite(q.min) && Number.isFinite(q.max)) out.push({ key, label: q.label || key, dflt: q.default, values: [q.default, q.min, Math.min(q.max, Math.max(4, Math.abs(q.default || 0) * 4))].filter((x, i, l) => l.indexOf(x) === i).map(named) });
  }
  return { axes: out, scale: d.scaleMode || d.scale || d.resize || 'uniform', looks: Object.entries(d.props || {}).filter(([k, q]) => q.type === 'faces' || k === 'planet' || (d.appearanceOptions || []).some((o) => o.key === k)).map(([k]) => k), palette: (d.palette || []).map((s) => s.key), label: d.label };
}, [id, FACES]);
const place = (parts) => p.evaluate((parts) => { const ed = app.editor; ed.setTool('select'); ed.replaceLevel({ version: 1, name: 'combos', settings: { sky: 'day', killY: -90 }, ext: {}, parts }, 'combos'); for (let i = 0; i < 3; i++) app.frame(); }, parts);
const GAP = 120, part = (id, i, props, scale = [1, 1, 1]) => ({ id: 'p' + i, type: id, pos: [(i % 12) * GAP, 0, Math.floor(i / 12) * GAP], rot: 0, yaw: 0, scale, props });
// a fingerprint of how a placed piece looks
const prints = (n) => p.evaluate((n) => [...Array(n)].map((_, i) => {
  const m = app.editor.scene3d.entries.get('p' + i)?.model; if (!m) return 'none'; const s = []; m.updateMatrixWorld(true);
  m.traverse((o) => { if (!o.isMesh || !o.visible) return; const q = o.geometry.attributes.position; if (/blades/.test(o.name)) return s.push('blades'); let h = 0; // sown by place, so never twice the same
    const t = q.array, step = Math.max(1, Math.floor(t.length / 400)); for (let k = 0; k < t.length; k += step) h = (h * 31 + Math.round(t[k] * 500)) | 0;
    const e = o.matrixWorld.elements.map((v, k) => (k === 12 || k === 14 ? Math.round((v - Math.round(v / 120) * 120) * 100) : Math.round(v * 100))).join(); for (const x of [].concat(o.material)) h = (h * 31 + (x.color?.getHex() ?? 0) + (x.map?.source?.id ?? 0) * 7 + Math.round((x.opacity ?? 1) * 100) + Math.round((x.emissiveIntensity ?? 0) * 10)) | 0; s.push(q.count, h, e); });
  return s.join('|');
}), n);
const every = (axes) => [...Array(axes.reduce((n, ax) => n * ax.values.length, 1))].map((_, n) => axes.map((ax) => { const v = n % ax.values.length; n = Math.floor(n / ax.values.length); return v; }));
// every pair of values at least once, few rows
function pairs(axes) {
  const need = new Set(), rows = [], key = (i, x, j, y) => `${i}.${x}.${j}.${y}`; for (let i = 0; i < axes.length; i++) for (let j = i + 1; j < axes.length; j++) axes[i].values.forEach((_, x) => axes[j].values.forEach((__, y) => need.add(key(i, x, j, y))));
  while (need.size && rows.length < MAX) {
    const [i, x, j, y] = [...need][0].split('.').map(Number), row = axes.map((_, k) => (k === i ? x : k === j ? y : -1));
    axes.forEach((ax, k) => { if (row[k] >= 0) return; let best = 0, most = -1; ax.values.forEach((_, v) => { let n = 0; row.forEach((w, l) => { if (l !== k && w >= 0 && need.has(l < k ? key(l, w, k, v) : key(k, v, l, w))) n++; }); if (n > most) { most = n; best = v; } }); row[k] = best; });
    for (let m = 0; m < axes.length; m++) for (let n = m + 1; n < axes.length; n++) need.delete(key(m, row[m], n, row[n])); rows.push(row);
  }
  if (need.size) console.log(`  ${need.size} pairs of values left out: raise --max`); return rows;
}
const sizesFor = (mode) => ({ xyz: [['small', [0.3, 0.3, 0.3]], ['large', [3, 3, 3]], ['flat and wide', [3, 0.3, 3]], ['tall and thin', [0.4, 4, 0.4]], ['long', [4, 1, 0.4]]], xz: [['narrow', [0.4, 1, 0.4]], ['wide', [3, 1, 3]], ['long', [4, 1, 0.5]]], radial: [['small', [0.4, 0.4, 0.4]], ['large', [3, 3, 3]], ['wide', [3, 1, 3]], ['tall', [1, 3, 1]]], none: [] })[mode] || [['small', [0.4, 0.4, 0.4]], ['large', [3, 3, 3]]];
const COLOURS = [['all black', () => '#050505'], ['all white', () => '#ffffff'], ['clashing', (i) => ['#ff2fa0', '#2fff4d', '#2b46ff', '#ffe500'][i % 4]]];
async function sheet(file, id, rows, cols, title) { // cols: [name, scale, look]
  const cells = rows.flatMap((r) => cols.map((c) => ({ props: { ...r.props, ...(c[2] ? { $look: { palette: c[2] } } : {}) }, scale: c[1] })));
  const W = 200, H = 160, L = 190, T = 40; await p.evaluate(([w, h, W, H, L, T, cols, title]) => { const c = window.combo = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2f4a'; g.font = '700 14px system-ui, sans-serif'; g.fillText(title, 8, 16); cols.forEach((n, i) => g.fillText(n, L + i * W * 2 + 6, 34)); }, [L + cols.length * W * 2, T + rows.length * H, W, H, L, T, cols.map((c) => c[0]), title]);
  await place(cells.map((c, i) => part(id, i, c.props, c.scale)));
  for (let i = 0; i < cells.length; i++) await p.evaluate(([i, x, y, W, H, label]) => {
    const ed = app.editor, m = ed.scene3d.entries.get('p' + i)?.model, g = window.combo.getContext('2d'), c = ed.cam; if (label) { g.fillStyle = '#2a2f4a'; g.font = '600 12px system-ui, sans-serif'; label.forEach((t, k) => g.fillText(t, 8, y + 18 + k * 15)); }
    for (const [k, e] of ed.scene3d.entries) if (e.holder) e.holder.visible = k === 'p' + i;
    if (!m) { g.fillText('NO MODEL', x + 20, y + 60); return; } const B = ed.camera.position.constructor; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.updateMatrixWorld(true);
    m.traverse((o) => { if (!o.isMesh || !o.visible) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; for (const X of [b.min.x, b.max.x]) for (const Y of [b.min.y, b.max.y]) for (const Z of [b.min.z, b.max.z]) { const v = new B(X, Y, Z).applyMatrix4(o.matrixWorld).toArray(); v.forEach((q, k) => { lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); }); } });
    const r = Math.hypot(...hi.map((h, k) => h - lo[k])) / 2 || 1;
    [0.5, -0.35].forEach((pitch, k) => { c.goalTarget.set(...hi.map((h, q) => (h + lo[q]) / 2)); c.goalYaw = 0.65; c.goalPitch = pitch; c.goalDist = Math.max(0.5, r / Math.sin((ed.camera.fov / 2) * Math.PI / 180) * 0.95); c.snap(); app.frame(); g.drawImage(app.renderer.domElement, x + k * W, y, W, H); });
    g.strokeStyle = '#fffaf0'; g.lineWidth = 3; g.strokeRect(x, y, W * 2, H);
  }, [i, L + (i % cols.length) * W * 2, T + Math.floor(i / cols.length) * H, W, H, i % cols.length ? null : rows[Math.floor(i / cols.length)].words]);
  fs.writeFileSync(file, Buffer.from((await p.evaluate(() => window.combo.toDataURL('image/jpeg', 0.88))).split(',')[1], 'base64')); console.log('LOOK AT', file, `${rows.length} x ${cols.length}`);
}
for (const id of ids) {
  const D = await axesOf(id); if (!D) { console.log('no such piece', id); bad = 1; continue; }
  const flatList = D.axes.flatMap((ax) => ax.values.slice(1).map((v) => [ax, v])); await place([part(id, 0, {}), part(id, 1, {}), ...flatList.map(([ax, v], i) => part(id, i + 2, { [ax.key]: v[0] }))]);
  const f = await prints(flatList.length + 2); if (f[0] !== f[1]) console.log('  two equal pieces already differ, so every setting is taken');
  let axes = D.axes.map((ax) => ({ ...ax, values: [ax.values[0], ...ax.values.slice(1).filter((v) => f[2 + flatList.findIndex((q) => q[0] === ax && q[1] === v)] !== f[0])] })).filter((ax) => ax.values.length > 1);
  const isLook = (ax) => D.looks.includes(ax.key), look = axes.filter(isLook), rest = axes.filter((ax) => !isLook(ax)), count = (l) => l.reduce((n, ax) => n * ax.values.length, 1);
  const rowsOf = (list, axes) => list.map((r) => { const words = r.flatMap((v, k) => (v ? [`${axes[k].label}: ${axes[k].values[v][1]}`] : [])); return { props: Object.fromEntries(r.map((v, k) => [axes[k].key, axes[k].values[v][0]])), words: words.length ? words : ['as placed'] }; });
  const rows = rowsOf(count(look) <= MAX * 2 ? every(look) : pairs(look), look), sizes = [['as placed', [1, 1, 1]], ...sizesFor(D.scale)];
  console.log(`${D.label} (${id}): looks ${look.map((ax) => `${ax.key} ${ax.values.length}`).join(', ') || 'none'}; other settings that change the model ${rest.map((ax) => `${ax.key} ${ax.values.length}`).join(', ') || 'none'}`);
  await sheet(`${dir}/${id}-looks.jpg`, id, rows, sizes, `${D.label}: every look, by size`);
  if (rest.length) await sheet(`${dir}/${id}-options.jpg`, id, rowsOf((look.length + rest.length < 2 ? every : pairs)([...look, ...rest]), [...look, ...rest]), sizes.slice(0, 3), `${D.label}: other settings, in pairs`);
  if (D.palette.length) await sheet(`${dir}/${id}-colours.jpg`, id, rows.slice(0, 16), COLOURS.map(([n, c]) => [n, [1, 1, 1], Object.fromEntries(D.palette.map((k, i) => [k, c(i)]))]), `${D.label}: options by colour`);
}
await b.close(); srv.close(); process.exit(bad);
