// fern "Thunderfern Valley" models: one chunky toy-dinosaur builder shared by enemies and mounts, plus small helpers.
// Palette (fkit 'fern'): jungle green, clay orange, bone white, lava, stone, amber. Everything toon + low-poly.
import { fkit } from '../_shared/fkit.js';

export const FERN = {
  jungle: 0x2f8f3a, dark: 0x1d5a26, leaf: 0x5cc04a, lime: 0x9ad94a, clay: 0xd9692b, clayDark: 0xa84a1e, bone: 0xf0e8d6,
  lava: 0xff5a1f, stone: 0xa89a80, stoneDark: 0x7d705c, amber: 0xffb02e, tar: 0x2b2230, sand: 0xe8c98a, mud: 0x8a5a36,
  teal: 0x2fb3a0, purple: 0x8a4fc0, sky: 0x8fd6ff, berry: 0xe8455a, moss: 0x6f9a3a,
};
export const F_ = (kit) => fkit(kit, 'fern');
export const mat = (kit, c, o) => kit.mat(c, o);
export const glowMat = (kit, c, k = 0.9) => kit.mat(c, { emissive: c, emissiveIntensity: k });

// cone pointing along -Z (tail) starting at origin
export function tailCone(kit, r, len, c) { const t = kit.cone(r, len, c, 10); t.rotation.x = -Math.PI / 2; return t; }
// cone pointing +Z (horns / beaks)
export function hornZ(kit, r, len, c) { const t = kit.cone(r, len, c, 8); t.rotation.x = Math.PI / 2; return t; }

/**
 * Toy dinosaur. Returns { g, refs } where refs = {legs[], arms[], tail, head, jaw, wings[], neck, body}.
 * o: color, belly, accent, len (body half-length), r (body radius), sy, legH, legR, biped, neck (length), neckTilt,
 *    head (radius), snout, eyes ('round'|'angry'|'slit'|...), crest, frill, horns (n), plates (n), sail, club, spikes,
 *    wings (span), tail (length), teeth, beak, tusks, trunk, fur
 */
export function dino(kit, o = {}) {
  const F = F_(kit);
  const col = o.color ?? FERN.jungle, belly = o.belly ?? FERN.bone, acc = o.accent ?? FERN.clay;
  const g = kit.group(); const refs = { legs: [], arms: [], tail: null, head: null, jaw: null, wings: [], neck: null, body: null };
  const R = o.r ?? 0.45, L = o.len ?? 0.7, sy = o.sy ?? 0.85, legH = o.legH ?? 0.45, legR = o.legR ?? R * 0.22;
  const bodyY = legH, cy = bodyY + R * sy; // body centre height
  const body = kit.blob(R, col, undefined, o.sx ?? 1, sy, L / R); body.position.set(0, bodyY, 0); g.add(body); refs.body = body;
  const bel = kit.blob(R * 0.78, belly, undefined, 0.9, sy * 0.6, (L / R) * 0.85); bel.position.set(0, bodyY - 0.02, 0.06); g.add(kit.trim(bel));
  // legs
  const hipY = cy - R * 0.1;
  const legPos = o.biped ? [[-R * 0.55, -L * 0.15], [R * 0.55, -L * 0.15]] : [[-R * 0.62, L * 0.55], [R * 0.62, L * 0.55], [-R * 0.62, -L * 0.55], [R * 0.62, -L * 0.55]];
  legPos.forEach(([x, z], i) => {
    const piv = kit.group(); piv.position.set(x, hipY, z);
    const thigh = kit.cyl(legR * (o.biped ? 1.5 : 1.1), legR, hipY - 0.08, o.legColor ?? col, 10); thigh.position.y = -hipY + 0.08; piv.add(thigh);
    const foot = kit.roundedBox(legR * 2.6, 0.12, legR * 3.2, 0.05, o.footColor ?? (o.fur ? FERN.stoneDark : F.pal.dark)); foot.position.set(0, -hipY, legR * 0.5); piv.add(foot);
    if (o.biped || o.claws) for (const cx of [-1, 0, 1]) { const c = hornZ(kit, 0.035, 0.12, FERN.bone); c.position.set(cx * legR * 0.8, -hipY + 0.05, legR * 2.1); piv.add(c); }
    piv.userData.phase = i % 2 === 0 ? 0 : Math.PI; if (!o.biped && (i === 1 || i === 2)) piv.userData.phase = Math.PI; if (!o.biped && (i === 0 || i === 3)) piv.userData.phase = 0;
    g.add(piv); refs.legs.push(piv);
  });
  if (o.biped && o.arms !== false) for (const sx of [-1, 1]) {
    const piv = kit.group(); piv.position.set(sx * R * 0.6, cy, L * 0.75);
    const a = kit.cyl(legR * 0.5, legR * 0.45, 0.28, col, 8); a.position.y = -0.28; a.rotation.x = 0.5; piv.add(a);
    g.add(piv); refs.arms.push(piv);
  }
  // tail
  const tl = o.tail ?? L * 1.6;
  if (tl > 0) {
    const tp = kit.group(); tp.position.set(0, cy + R * 0.1, -L * 0.8);
    const tc = tailCone(kit, R * (o.tailR ?? 0.62), tl, col); tc.rotation.x = -Math.PI / 2 + (o.tailLift ?? 0.12); tp.add(tc);
    if (o.club) { const cl = kit.sphere(R * 0.45, acc); cl.position.set(0, -R * 0.45 + tl * 0.12, -tl * 0.95); cl.scale.set(1.3, 0.8, 1); tp.add(cl); for (const sx of [-1, 1]) { const s = kit.cone(0.08, 0.25, FERN.bone, 6); s.rotation.z = -sx * Math.PI / 2; s.position.set(sx * R * 0.55, tl * 0.12, -tl * 0.95); tp.add(s); } }
    if (o.spikes) for (const sx of [-1, 1]) for (const k of [0.72, 0.88]) { const s = kit.cone(0.06, 0.32, FERN.bone, 6); s.rotation.z = -sx * 1.1; s.position.set(sx * R * 0.18, tl * 0.1, -tl * k); tp.add(s); }
    g.add(tp); refs.tail = tp;
  }
  // plates / sail along the back
  if (o.plates) for (let i = 0; i < o.plates; i++) {
    const k = i / Math.max(1, o.plates - 1); const z = L * 0.7 - k * L * 1.7; const h = (0.28 + Math.sin(k * Math.PI) * 0.34) * (o.plateScale ?? 1);
    for (const sx of o.plates > 4 ? [-1, 1] : [0]) { const p = kit.wedge(0.08, h, h * 0.9, i % 2 ? acc : FERN.clayDark); p.position.set(sx * 0.1, cy + R * sy * 0.85 - (sx ? 0.03 : 0), z - h * 0.45); p.rotation.z = sx * 0.15; g.add(p); }
  }
  if (o.sail) { const s = kit.cyl(L * 0.9, L * 0.9, 0.06, acc, 16); s.rotation.z = Math.PI / 2; s.position.set(-0.03, cy + R * sy * 0.6 - 0.05, 0); s.scale.set(1, 1, 0.7); const sv = kit.group(s); g.add(sv); for (let i = -2; i <= 2; i++) { const sp = kit.cyl(0.03, 0.03, L * 0.75 - Math.abs(i) * 0.08, FERN.bone, 6); sp.position.set(0, cy + R * sy * 0.6, i * L * 0.28); g.add(sp); } refs.sail = sv; }
  if (o.fur) { const f = kit.blob(R * 1.04, o.fur, undefined, 1.02, sy * 0.75, (L / R) * 0.8); f.position.set(0, cy - R * 0.1, -0.02); g.add(f); }
  if (o.shell) { const s = kit.blob(R * 1.06, o.shell, undefined, 1.05, sy * 0.8, (L / R) * 0.95); s.position.set(0, cy - R * 0.2, 0); g.add(s); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const st = kit.cone(0.09, 0.18, FERN.bone, 6); st.position.set(Math.sin(a) * R * 0.55, cy + R * sy * 0.55, Math.cos(a) * L * 0.6); g.add(st); } }
  // neck + head
  const neckLen = o.neck ?? 0;
  const hp = kit.group(); const headR = o.head ?? R * 0.62;
  const neckBase = [0, cy + R * 0.2, L * 0.85];
  if (neckLen > 0) {
    const np = kit.group(); np.position.set(...neckBase); np.rotation.x = o.neckTilt ?? 0.5;
    const nk = kit.cyl(headR * 0.55, R * 0.45, neckLen, col, 12); np.add(nk); g.add(np); refs.neck = np;
    hp.position.set(0, neckLen, 0); hp.rotation.x = -(o.neckTilt ?? 0.5); np.add(hp);
  } else { hp.position.set(0, cy + R * 0.35, L * 0.95); g.add(hp); }
  refs.head = hp;
  const skull = kit.blob(headR, o.headColor ?? col, undefined, 1, 0.82, 1.15); skull.position.y = -headR * 0.75; hp.add(skull);
  const sn = o.snout ?? headR * 0.9;
  if (o.beak) { const bk = hornZ(kit, headR * 0.42, sn * 1.6, acc); bk.position.set(0, -headR * 0.1, headR * 0.7); hp.add(bk); }
  else { const muzzle = kit.roundedBox(headR * 1.3, headR * 0.6, sn, 0.08, o.headColor ?? col); muzzle.position.set(0, -headR * 0.25, headR * 0.55 + sn * 0.5 - 0.05); hp.add(muzzle); }
  const jaw = kit.group(); jaw.position.set(0, -headR * 0.3, headR * 0.5);
  const jm = kit.roundedBox(headR * 1.15, headR * 0.3, sn * (o.beak ? 1.1 : 1), 0.06, belly); jm.position.set(0, -headR * 0.25, sn * 0.45); jaw.add(jm);
  if (o.teeth !== false && !o.beak) for (const sx of [-1, 1]) for (const k of [0.35, 0.7]) { const tth = kit.cone(0.04, 0.09, FERN.bone, 5); tth.position.set(sx * headR * 0.42, -headR * 0.02, sn * k); jaw.add(tth); }
  hp.add(jaw); refs.jaw = jaw;
  const eyes = F.eyes(o.eyes ?? 'round'); eyes.scale.setScalar(o.eyeScale ?? headR * 1.6); eyes.position.set(0, headR * 0.15 - 0.05, headR * 0.95); hp.add(eyes); refs.eyes = eyes;
  if (o.crest) { const c = kit.wedge(0.08, headR * 0.9, headR * 1.4, acc); c.position.set(0, headR * 0.3, -headR * 0.9); hp.add(c); if (o.crest > 1) { const c2 = kit.wedge(0.08, headR * 0.7, headR * 1.1, FERN.amber); c2.position.set(0.14, headR * 0.25, -headR * 0.75); hp.add(c2); const c3 = c2.clone(); c3.position.x = -0.14; hp.add(c3); } }
  if (o.dome) { const d = kit.sphere(headR * 0.75, acc); d.position.set(0, -headR * 0.2, -headR * 0.1); hp.add(d); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const k = kit.cone(0.05, 0.12, FERN.bone, 5); k.position.set(Math.sin(a) * headR * 0.7, headR * 0.1, Math.cos(a) * headR * 0.5 - headR * 0.1); hp.add(k); } }
  if (o.frill) { const fr = kit.cyl(headR * 1.5, headR * 1.5, 0.07, acc, 14); fr.rotation.x = Math.PI / 2 - 0.35; fr.position.set(0, -headR * 0.35, -headR * 0.55); hp.add(fr); for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI; const k = kit.cone(0.07, 0.2, FERN.bone, 5); k.position.set(Math.sin(a) * headR * 1.5, -headR * 0.3 + Math.cos(a) * headR * 1.35, -headR * 0.75); k.rotation.z = -a; hp.add(k); } refs.frill = fr; }
  if (o.horns) { const n = o.horns; const hs = [[0, headR * 0.0, headR * 1.3, 0.12, 0.35]]; if (n >= 3) hs.push([-headR * 0.45, headR * 0.35, headR * 0.6, 0.1, 0.55], [headR * 0.45, headR * 0.35, headR * 0.6, 0.1, 0.55]); for (const [x, y, z, r, l] of hs) { const h = hornZ(kit, r, l * (o.hornScale ?? 1), FERN.bone); h.position.set(x, y - headR * 0.1, z); h.rotation.x = Math.PI / 2 - 0.5; hp.add(h); } }
  if (o.tusks) for (const sx of [-1, 1]) { const t = kit.torus(0.28, 0.06, FERN.bone); t.rotation.y = Math.PI / 2; t.position.set(sx * headR * 0.5, -headR * 1.25, headR * 0.6); t.scale.set(1, 1, 0.9); hp.add(t); }
  if (o.trunk) { const tr = kit.group(); tr.position.set(0, -headR * 0.4, headR * 0.95); const s1 = kit.cyl(headR * 0.25, headR * 0.3, headR * 1.4, o.headColor ?? col, 10); s1.rotation.x = Math.PI; tr.add(s1); tr.rotation.x = 0.3; hp.add(tr); refs.trunk = tr; }
  if (o.ears) for (const sx of [-1, 1]) { const e = kit.cyl(headR * 0.55, headR * 0.55, 0.06, o.headColor ?? col, 12); e.rotation.z = Math.PI / 2; e.position.set(sx * headR * 0.95, -headR * 0.9, -headR * 0.1); hp.add(e); }
  if (o.wings) {
    for (const sx of [-1, 1]) {
      const wp = kit.group(); wp.position.set(sx * R * 0.7, cy + R * 0.3, L * 0.2);
      const w1 = kit.roundedBox(o.wings, 0.05, L * 1.1, 0.02, o.wingColor ?? acc); w1.position.set(sx * o.wings * 0.5, 0, -L * 0.35); wp.add(w1);
      const w2 = kit.roundedBox(o.wings * 0.45, 0.05, L * 0.6, 0.02, o.wingColor ?? acc); w2.position.set(sx * o.wings * 0.78, 0, -L * 0.9); wp.add(w2);
      const bone = kit.cyl(0.04, 0.04, o.wings, FERN.bone, 6); bone.rotation.z = -sx * Math.PI / 2; bone.position.set(0, 0.04, L * 0.2); wp.add(bone);
      g.add(wp); refs.wings.push(wp); wp.userData.side = sx;
    }
  }
  return { g, refs };
}

// procedural gait: call every frame. moving 0..1, rate = stride frequency
export function animDino(refs, t, moving, o = {}) {
  if (!refs) return;
  const rate = o.rate ?? 10, amp = (o.amp ?? 0.6) * moving;
  for (const l of refs.legs) l.rotation.x = Math.sin(t * rate + l.userData.phase) * amp;
  for (const [i, a] of refs.arms.entries()) a.rotation.x = Math.sin(t * rate + i * Math.PI) * 0.3 * moving - 0.2;
  if (refs.tail) { refs.tail.rotation.y = Math.sin(t * (o.tailRate ?? 3)) * (o.tailAmp ?? 0.25); refs.tail.rotation.x = Math.sin(t * rate * 2) * 0.05 * moving; }
  if (refs.head && !o.noHead) refs.head.rotation.x = (o.headPitch ?? 0) + Math.sin(t * rate * 2) * 0.05 * moving + Math.sin(t * 1.7) * 0.04;
  if (refs.jaw) refs.jaw.rotation.x = o.jaw ?? (Math.max(0, Math.sin(t * 2.3)) * 0.12);
  for (const w of refs.wings) w.rotation.z = (o.flap ?? 0) * w.userData.side;
  if (refs.neck && o.neckSway) refs.neck.rotation.z = Math.sin(t * 0.9) * o.neckSway;
}

export const refsOf = (obj) => obj?.userData?.fern || obj?.userData?.rig?.root?.userData?.fern || null;

// leafy fern frond cluster (scenery + decoration)
export function frond(kit, len = 1, c = FERN.leaf, n = 6) {
  const g = kit.group();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; const f = kit.group(); f.rotation.y = a;
    const leaf = kit.blob(0.18 * len, c, undefined, 0.6, 0.15, 3); leaf.position.set(0, 0.25 * len, 0.45 * len); leaf.rotation.x = -0.45; f.add(leaf);
    g.add(f);
  }
  return g;
}
// palm tree
export function palm(kit, h = 4, lean = 0.15) {
  const g = kit.group();
  const segs = 5; let y = 0; let x = 0;
  for (let i = 0; i < segs; i++) { const s = kit.cyl(0.2 - i * 0.015, 0.24 - i * 0.015, h / segs, i % 2 ? FERN.mud : 0xa8703f, 8); s.position.set(x, y, 0); g.add(s); y += h / segs; x += lean * (h / segs) * 0.5; }
  const crown = kit.group(); crown.position.set(x, y, 0);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const f = kit.group(); f.rotation.y = a; const l = kit.blob(0.32, i % 2 ? FERN.leaf : FERN.jungle, undefined, 0.55, 0.12, 4.2); l.position.set(0, -0.1, 1.6); l.rotation.x = 0.35; f.add(l); crown.add(f); }
  const heart = kit.blob(0.34, FERN.jungle, undefined, 1, 0.7, 1); heart.position.y = -0.3; crown.add(heart);
  for (const [cx, cz] of [[0.15, 0.1], [-0.12, 0.12], [0, -0.15]]) { const c = kit.sphere(0.13, FERN.mud); c.position.set(cx, -0.3, cz); crown.add(c); }
  g.add(crown); g.userData.crown = crown;
  return g;
}
