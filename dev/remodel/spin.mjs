// node dev/remodel/spin.mjs <id[:variant]...> [--every] [--view=0] [--times=0,0.7] [--out=/tmp/shots]   "Spin it before you show it" (CRAFT.md)
// Each piece close up without ground, from 12 angles at three heights (low, level, high), from four steep angles below, from the top and from straight below, at each of the times. Writes <id>-<variant>-spin<time>.jpg to look at,
// and counts pixels where the BACK of a one-sided surface can be seen: any of them is a hole, a missing face or a face turned the wrong way.
// It also reports overlapping faces of different colours in one plane, which would flicker.
// --every looks at every variant and every view of the piece. dev/qa/successor/spin.test.mjs runs that in the gate.
// A piece with nothing to see fails too, so that a blank picture is never called clean.
// It can't see surfaces cutting through each other: that is what the pictures are for. Exits with 1 when anything is counted.
import { createRequire } from 'module'; import fs from 'fs'; import { serve } from './serve.mjs';
const a = process.argv.slice(2), opt = (k, d) => a.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, ids = a.filter((x) => !x.startsWith('--')), times = opt('times', '0,0.7').split(',').map(Number), dir = opt('out', '/tmp/shots');
const { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0; fs.mkdirSync(dir, { recursive: true });
p.on('pageerror', (e) => { bad = 1; console.log('PAGE ERROR', e.message); }); await p.goto(`http://127.0.0.1:${s.address().port}/shot.html`); await p.waitForFunction('window.ready');
const every = a.includes('--every'), jobs = [];
for (const id of ids) {
  const [name, variant = 0] = id.split(':'); if (!every) { for (const time of times) jobs.push([name, variant, +opt('view', 0), time]); continue; }
  const [variants, views] = await p.evaluate(async (name) => { for (const d of ['r3', 'world', 'pieces']) if ((await fetch(`./models/${d}/${name}.js`)).ok) { const m = (await import(`./models/${d}/${name}.js`)).default; return [Math.max(1, m.variants?.length || 0), Math.max(1, m.views?.length || 0)]; } throw new Error('no such piece: ' + name); }, name);
  for (const time of times) { for (let v = 0; v < variants; v++) jobs.push([name, v, 0, time]); for (let w = 1; w < views; w++) jobs.push([name, 0, w, time]); }
}
for (const [name, variant, view, time] of jobs) {
  const { url, seen, flat, empty } = await p.evaluate(async ([name, variant, view, time]) => {
    const { createStage, makeShow, boundsOf } = await import('./stage.js'), THREE = await import('three'), { flicker } = await import('./flicker.js'), C = 340, W = C * 6, H = C * 7, N = 42, c = document.createElement('canvas');
    const S = window.spinStage ||= createStage(c, { shadow: 1024 }); S.R.setPixelRatio(1); S.R.setSize(W, H, false); S.setGround(1, 1, 0, 'none'); S.models.clear();
    let mod; for (const d of ['r3', 'world', 'pieces']) if ((await fetch(`./models/${d}/${name}.js`)).ok) { mod = (await import(`./models/${d}/${name}.js`)).default; break; } // a file that is there and broken is an error
    if (!mod) throw new Error('no such piece: ' + name);
    const h = makeShow(mod, { variant, view }); h.animate(time, h.anims[0]); S.models.add(h.root);
    const box = boundsOf(h.root); if (box.isEmpty() || ![...box.min, ...box.max].every(Number.isFinite)) return { empty: true }; const mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2, seen = [], out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d', { willReadFrequently: true });
    const shots = (each) => { for (let i = 0; i < N; i++) { const el = i < 36 ? [-0.5, 0.08, 0.75][Math.floor(i / 12)] : [-1, -1, -1, -1, 1.54, -1.54][i - 36], az = i < 36 ? (i % 12) / 12 * Math.PI * 2 : i < 40 ? (i - 36) * Math.PI / 2 + 0.6 : 0, x = i % 6, y = Math.floor(i / 6); S.look(az, el, r / Math.sin(14 * Math.PI / 180) * 0.92, mid); S.aimSun(az, r * 1.4 + 0.6, mid); S.draw(C * x, H - C * (y + 1), C, C); each?.(i, x, y, Math.round(az * 180 / Math.PI), el); } };
    // backs in magenta, everything else black
    const back = (side) => { const m = new THREE.MeshBasicMaterial({ side: side === THREE.FrontSide ? THREE.DoubleSide : side }), one = side === THREE.FrontSide; m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <dithering_fragment>', `gl_FragColor = vec4(${one ? 'gl_FrontFacing ? vec3(0.0) : vec3(1.0, 0.0, 1.0)' : 'vec3(0.0)'}, 1.0);`); }; m.customProgramCacheKey = () => 'back' + one; return m; };
    const kept = [], sky = S.scene.background; h.root.traverse((o) => { if (o.isSprite) { kept.push([o, o.material, o.visible]); o.visible = false; } /* steam always faces the camera: it has no back */ if (o.isMesh) { kept.push([o, o.material, o.visible]); if (o.material.transparent || o.userData.marking) o.visible = false; /* a marking lies on another surface: its back is never drawn, and that surface is looked at instead */ else o.material = back(o.material.side); } });
    S.scene.background = new THREE.Color(0); shots(); g.drawImage(S.R.domElement, 0, 0);
    for (let i = 0; i < N; i++) { const d = g.getImageData(C * (i % 6), C * Math.floor(i / 6), C, C).data; let n = 0; const on = (k) => d[k] > 200; for (let y = 0; y < C - 1; y++) for (let x = 0; x < C - 1; x++) { const k = (y * C + x) * 4; if (on(k) && on(k + 4) && on(k + C * 4) && on(k + C * 4 + 4)) n++; } // single pixels along an outline are only rounding
      if (n) seen.push([i < 36 ? (i % 12) * 30 + ' deg ' + ['low', 'level', 'high'][Math.floor(i / 12)] : i < 40 ? 'steep below' : i < 41 ? 'top' : 'underside', n]); }
    S.scene.background = sky; for (const [o, m, v] of kept) { o.material = m; o.visible = v; }
    const labels = []; shots((i, x, y, deg, el) => labels.push([Math.abs(el) > 1.5 ? (el > 0 ? 'top' : 'underside') : `${deg} ${el < -0.9 ? 'steep below' : el < 0 ? 'low' : el > 0.5 ? 'high' : ''}`, x * C + 8, y * C + 20])); g.drawImage(S.R.domElement, 0, 0); g.font = '600 15px sans-serif'; g.fillStyle = '#113'; for (const l of labels) g.fillText(...l);
    return { url: out.toDataURL('image/jpeg', 0.92), seen, flat: flicker(h.root) };
  }, [name, +variant, view, time]);
  if (empty) { bad = 1; console.log(`${name}-${variant}: EMPTY, there is nothing to see. The model has no size or a broken one`); continue; }
  const out = `${dir}/${name}-${variant}${view ? '-view' + view : ''}-spin${time}.jpg`; fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); if (seen.length || flat.length) bad = 1;
  console.log(out, seen.length ? 'BACKS SEEN ' + seen.map((q) => q.join(': ')).join(', ') : 'closed', flat.length ? `FLICKER ${flat.length}: ${JSON.stringify(flat.slice(0, 4))}` : '');
}
await b.close(); s.close(); process.exit(bad);
