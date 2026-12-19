// fx_signs: ONE text system for every in-world text surface (signposts, boards, plaques, banners, holo signs, displays).
// Root fix for "the sign says 'Cast 2 spells fast (G) to' and that's it": surfaces used to slice the string, shrink to a floor
// and then draw past the canvas edge, or squash with fillText's maxWidth. Here text is laid out once, properly:
//   - word wrap (long words break), auto-fit font size between a max and a readable min, an ellipsis "…" when it still does not
//     fit, never a silent cut, never a squash
//   - key hints: '{cast}', '{action}', '{vehicle:action}' tokens become keycaps of the CURRENT binding (rebinding redraws every live
//     face); dialogue effect tokens ({wave}, {red}, {end}…) are dropped on the face (the dialogue box plays them)
//   - crisp at any part scale: canvas resolution follows the face's world size (signCanvasSize)
//   - '|' is a line break on the face and a page break when read
// API
//   layoutSignText(g, text, w, h, o) -> {lines, px, lh, truncated, height}     (measure only; g = 2D context)
//   drawSignText(g, text, box {x,y,w,h}, o) -> info {truncated, px, lines}       (layout + paint into a canvas you own)
//   fitLine(g, text, maxW, o) -> {text, px, truncated}                          (single line: shrink to o.min, then "…")
//   fillFit(g, text, x, y, maxW, o) -> same, and paints it (o.stroke: outline first). Replaces every local fitFont helper
//   signCanvasSize(wM, hM, scale, o) -> {W, H}                                  (pixels for a face of wM x hM metres at a part scale)
//   signFace({text, title, mode, w, h, scale, style}) -> {texture|null, info}   (cached CanvasTexture of a whole face)
//   facePreview(text, title, mode) -> {body, title, hidden}                     (what the face shows for a display mode)
//   readInfo(part, o) -> userData.signRead record (World attaches a "Read" interactable, systems/signReader.js)
//   signProps(o) -> maker props {display, title, read, mustRead, readChannel}  (merge into a def's props)
//   plainSignText(text) -> text with glyph tokens as '[F]' (toasts, tooltips)
//   signPages(text, max) -> ['page', ...] for the dialogue box
import * as THREE from 'three';
import { compactLookTokens, glyph, onGlyphChange } from '../input/glyphs.js';
import { getBindings } from '../input/Bindings.js';

export const SIGN_FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
export const ELLIPSIS = '…';
const FX_TOKENS = new Set(['shake', 'wave', 'big', 'bold', 'b', 'slow', 'small', 'end', 'red', 'blue', 'green', 'gold', 'purple', 'pink', 'grey', 'hero', 'name']);

// ------------------------------------------------------------------ tokens -> runs
// -> [{t:'text'} | {key:'F'}] ; '|' kept as {br:true}
function keyLabel(ctx, a) {
  try {
    const b = getBindings(); const c = ctx || 'foot';
    const known = c === 'menu' ? b.codesFor(a, 'menu').length : b.describe(a, c).label !== a;
    if (!known) return null;
    return glyph(a, { context: c });
  } catch (e) { return null; }
}
export function signRuns(text) {
  const src = compactLookTokens(text); const out = []; const re = /\{([^{}]{0,40})\}/g; let i = 0, m;
  const pushT = (s) => { if (!s) return; const parts = s.split('|'); parts.forEach((p, k) => { if (k) out.push({ br: true }); if (p) out.push({ t: p }); }); };
  while ((m = re.exec(src))) {
    pushT(src.slice(i, m.index)); i = re.lastIndex;
    const body = m[1].trim(); const low = body.toLowerCase();
    const km = /^(?:(\w+):)?(\w+)$/.exec(body);
    const lab = km ? keyLabel(km[1], km[2]) : null;
    if (lab) { out.push({ key: lab }); continue; }
    if (FX_TOKENS.has(low) || low.startsWith('/') || /^(var|have)\s/.test(low)) continue;
    pushT(m[0]);
  }
  pushT(src.slice(i));
  return out;
}
export function hasTokens(text) { return /\{[^{}]{1,40}\}/.test(String(text ?? '')); }
export function plainSignText(text) { return signRuns(text).map((r) => (r.br ? ' ' : r.key ? '[' + r.key + ']' : r.t)).join('').replace(/\s+/g, ' ').trim(); }

// ------------------------------------------------------------------ layout
const fontOf = (o, px) => `${o.weight ?? 800} ${px}px ${o.family || SIGN_FONT}`;
// atoms: words made of pieces (text / key); line breaks as {br}
function atomize(runs) {
  const atoms = []; let cur = null; let space = false;
  const flush = () => { if (cur) { atoms.push(cur); cur = null; } };
  for (const r of runs) {
    if (r.br) { flush(); atoms.push({ br: true }); space = false; continue; }
    if (r.key) { if (!cur) { cur = { pieces: [], space }; space = false; } cur.pieces.push({ key: r.key }); continue; }
    const bits = r.t.split(/(\s+)/);
    for (const b of bits) {
      if (!b) continue;
      if (/^\s+$/.test(b)) { flush(); space = true; continue; }
      if (!cur) { cur = { pieces: [], space }; space = false; }
      cur.pieces.push({ t: b });
    }
  }
  flush();
  return atoms;
}
function pieceW(g, p, px) { return p.key ? keyW(g, p.key, px) : g.measureText(p.t).width; }
function keyW(g, label, px) { const f = g.font; g.font = f.replace(/\d+(\.\d+)?px/, Math.round(px * 0.78) + 'px'); const w = g.measureText(label).width; g.font = f; return Math.max(px * 0.95, w + px * 0.5) + px * 0.16; }
function atomW(g, a, px) { let w = 0; for (const p of a.pieces) w += pieceW(g, p, px); return w; }
// split an atom wider than maxW into several (character level; keys are atomic)
function breakAtom(g, a, px, maxW) {
  const out = []; let cur = { pieces: [], space: a.space }; let w = 0;
  for (const p of a.pieces) {
    if (p.key) { const kw = pieceW(g, p, px); if (w + kw > maxW && cur.pieces.length) { out.push(cur); cur = { pieces: [], space: false }; w = 0; } cur.pieces.push(p); w += kw; continue; }
    let s = '';
    for (const ch of [...p.t]) {
      const cw = g.measureText(s + ch).width;
      if (w + cw > maxW && (s || cur.pieces.length)) { if (s) cur.pieces.push({ t: s }); out.push(cur); cur = { pieces: [], space: false }; w = 0; s = ch; }
      else s += ch;
    }
    if (s) { cur.pieces.push({ t: s }); w += g.measureText(s).width; }
  }
  if (cur.pieces.length) out.push(cur);
  return out;
}
function wrap(g, atoms, px, maxW) {
  const lines = []; let cur = []; let w = 0; const sp = g.measureText(' ').width;
  const push = () => { lines.push({ atoms: cur, w }); cur = []; w = 0; };
  for (const a0 of atoms) {
    if (a0.br) { push(); continue; }
    const list = atomW(g, a0, px) > maxW ? breakAtom(g, a0, px, maxW) : [a0];
    for (const a of list) {
      const aw = atomW(g, a, px); const gap = cur.length && a.space ? sp : 0;
      if (cur.length && w + gap + aw > maxW) { push(); cur.push(a); w = aw; }
      else { cur.push(a); w += gap + aw; }
    }
  }
  if (cur.length || !lines.length) push();
  while (lines.length > 1 && !lines[lines.length - 1].atoms.length) lines.pop(); // trailing '|'
  return lines;
}
function lineWidth(g, line, px) { let w = 0; const sp = g.measureText(' ').width; line.atoms.forEach((a, i) => { w += (i && a.space ? sp : 0) + atomW(g, a, px); }); return w; }
// cut a line so that line + '…' fits maxW
function ellipsize(g, line, px, maxW) {
  const ew = g.measureText(ELLIPSIS).width; const atoms = line.atoms.map((a) => ({ ...a, pieces: a.pieces.map((p) => ({ ...p })) }));
  const L = { atoms, w: 0 };
  while (atoms.length && lineWidth(g, L, px) + ew > maxW) {
    const last = atoms[atoms.length - 1];
    if (atoms.length > 1) { atoms.pop(); continue; }
    const p = last.pieces[last.pieces.length - 1];
    if (!p || p.key || p.t.length <= 1) { last.pieces.pop(); if (!last.pieces.length) atoms.pop(); continue; }
    p.t = [...p.t].slice(0, -1).join('');
  }
  // never end on a dangling separator ("fast (G) to" -> "fast (G) to…" is fine; "to," -> "to…")
  const last = atoms[atoms.length - 1]; const lp = last?.pieces[last.pieces.length - 1];
  if (lp && lp.t) lp.t = lp.t.replace(/[\s,;:.\-–—]+$/, '') || lp.t;
  atoms.push({ pieces: [{ t: ELLIPSIS }], space: false });
  L.w = lineWidth(g, L, px); return L;
}
// o: {max (px), min (px), lh (line height factor), weight, family, maxLines}
export function layoutSignText(g, text, w, h, o = {}) {
  const runs = Array.isArray(text) ? text : signRuns(text);
  const atoms = atomize(runs); const lh = o.lh ?? 1.14;
  const maxPx = Math.max(6, Math.floor(o.max ?? h)); const minPx = Math.max(6, Math.min(maxPx, Math.floor(o.min ?? Math.max(10, h * 0.16))));
  if (!atoms.length) return { lines: [], px: maxPx, lh, truncated: false, height: 0, empty: true };
  const step = (px) => Math.max(1, Math.round(px * 0.05));
  for (let px = maxPx; px >= minPx; px -= step(px)) {
    g.font = fontOf(o, px);
    const lines = wrap(g, atoms, px, w);
    if (o.maxLines && lines.length > o.maxLines) continue;
    const H = lines.length * px * lh - px * (lh - 1);
    if (H <= h + 0.5) return { lines, px, lh, truncated: false, height: H };
  }
  const px = minPx; g.font = fontOf(o, px);
  const all = wrap(g, atoms, px, w);
  const fitN = Math.max(1, Math.min(o.maxLines || Infinity, Math.floor((h + px * (lh - 1)) / (px * lh) + 1e-6)));
  const lines = all.slice(0, fitN);
  const truncated = all.length > fitN;
  if (truncated) lines[lines.length - 1] = ellipsize(g, lines[lines.length - 1], px, w);
  return { lines, px, lh, truncated, height: lines.length * px * lh - px * (lh - 1) };
}
// paint a layout. o: {align 'center'|'left', ink, shadow (css colour), shadowOff, keyBg, keyInk, valign 'middle'|'top', outline}
export function drawLayout(g, L, box, o = {}) {
  const { x, y, w, h } = box; const px = L.px; g.font = fontOf(o, px); g.textBaseline = 'middle'; g.textAlign = 'left';
  const sp = g.measureText(' ').width;
  let cy = (o.valign === 'top' ? y : y + (h - L.height) / 2) + px / 2;
  for (const line of L.lines) {
    const lw = lineWidth(g, line, px);
    let cx = o.align === 'left' ? x : o.align === 'right' ? x + w - lw : x + (w - lw) / 2;
    line.atoms.forEach((a, i) => {
      if (i && a.space) cx += sp;
      for (const p of a.pieces) {
        if (p.key) { drawKey(g, p.key, cx, cy, px, o); cx += pieceW(g, p, px); continue; }
        if (o.outline) { g.lineJoin = 'round'; g.lineWidth = Math.max(2, px * 0.16); g.strokeStyle = o.outline; g.strokeText(p.t, cx, cy); }
        if (o.shadow) { g.fillStyle = o.shadow; const d = o.shadowOff ?? Math.max(1, px * 0.06); g.fillText(p.t, cx + d * 0.4, cy + d); }
        if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = px * 0.4; g.fillStyle = o.glow; g.fillText(p.t, cx, cy); g.shadowBlur = 0; }
        g.fillStyle = o.ink || '#fff'; g.fillText(p.t, cx, cy);
        cx += g.measureText(p.t).width;
      }
    });
    cy += px * L.lh;
  }
}
function drawKey(g, label, x, cy, px, o) {
  const w = keyW(g, label, px) - px * 0.16; const kh = px * 0.92; const x0 = x + px * 0.08; const r = kh * 0.24;
  g.save();
  g.fillStyle = o.keyShadow || 'rgba(0,0,0,0.35)'; rrect(g, x0, cy - kh / 2 + px * 0.07, w, kh, r); g.fill();
  g.fillStyle = o.keyBg || '#2a3252'; rrect(g, x0, cy - kh / 2, w, kh, r); g.fill();
  g.font = g.font.replace(/\d+(\.\d+)?px/, Math.round(px * 0.78) + 'px'); g.textAlign = 'center'; g.fillStyle = o.keyInk || '#ffffff';
  g.fillText(label, x0 + w / 2, cy + px * 0.02);
  g.restore();
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
export function drawSignText(g, text, box, o = {}) {
  const L = layoutSignText(g, text, box.w, box.h, o);
  if (!L.empty) drawLayout(g, L, box, o);
  return { truncated: L.truncated, px: L.px, lines: L.lines.length };
}
// ------------------------------------------------------------------ single line fit (labels, titles, plaques)
// o: {size (max px), min (px; default 45% of size, >= 10), weight, family}
export function fitLine(g, text, maxW, o = {}) {
  const s = plainSignText(text); const size = o.size ?? 32; const min = Math.max(8, Math.min(size, o.min ?? Math.max(10, Math.round(size * 0.45))));
  let px = size; g.font = fontOf(o, px);
  while (g.measureText(s).width > maxW && px > min) { px = Math.max(min, px - Math.max(1, Math.round(px * 0.05))); g.font = fontOf(o, px); }
  if (g.measureText(s).width <= maxW) return { text: s, px, truncated: false };
  let t = [...s]; while (t.length > 1 && g.measureText(t.join('').replace(/[\s,;:.\-–—]+$/, '') + ELLIPSIS).width > maxW) t.pop();
  return { text: t.join('').replace(/[\s,;:.\-–—]+$/, '') + ELLIPSIS, px, truncated: true };
}
export function fillFit(g, text, x, y, maxW, o = {}) {
  const r = fitLine(g, text, maxW, o);
  if (o.stroke) { const f = g.fillStyle; g.lineJoin = 'round'; g.lineWidth = o.lineWidth ?? Math.max(2, r.px * 0.16); g.strokeStyle = o.stroke; g.strokeText(r.text, x, y); g.fillStyle = f; }
  g.fillText(r.text, x, y);
  return r;
}

// ------------------------------------------------------------------ faces (whole sign textures)
// pixels for a face wM x hM metres shown at part scale `scale`: ~o.ppm px per metre (crisp up close), clamped, multiple of 32
export function signCanvasSize(wM, hM, scale = 1, o = {}) {
  const s = Math.max(0.2, Math.min(8, Math.abs(+scale) || 1)); const ppm = o.ppm ?? 340;
  const W = Math.min(o.maxW ?? 2048, Math.max(o.minW ?? 256, Math.ceil((wM * s * ppm) / 32) * 32));
  const H = Math.max(32, Math.min(2048, Math.round((W * hM) / wM)));
  return { W, H };
}
export const DISPLAY_MODES = ['auto', 'preview', 'title', 'blank'];
// what a face shows for a display mode. body may be cut by layout (auto/preview) -> "…" + Read
export function facePreview(text, title = '', mode = 'auto') {
  const t = String(text ?? ''); title = String(title ?? '').trim();
  if (mode === 'blank') return { title: '', body: '', hidden: !!(t.trim() || title) };
  if (mode === 'title') { const tt = title || firstWords(t); return { title: '', body: tt, big: true, hidden: plainSignText(t).trim() !== plainSignText(tt).trim() }; }
  if (mode === 'preview') {
    const page = t.split('|')[0]; const sent = /^(.*?[.!?])(\s|$)/.exec(page.trim()); const first = sent ? sent[1] : page;
    const more = plainSignText(first).trim() !== plainSignText(t).trim();
    return { title, body: more ? first.replace(/[\s,;:.]+$/, '') + ' ' + ELLIPSIS : first, hidden: more };
  }
  return { title, body: t, hidden: false };
}
const firstWords = (t) => { const p = plainSignText(t); const w = p.split(/\s+/).slice(0, 3).join(' '); return w.length < p.length ? w + ' ' + ELLIPSIS : w; };

const FACES = new Map(); const LIVE_TOKEN = new Set();
let glyphHooked = false;
function hookGlyphs() {
  if (glyphHooked) return; glyphHooked = true;
  try { onGlyphChange(() => { for (const f of LIVE_TOKEN) { try { f.paint(); f.texture.needsUpdate = true; } catch (e) {} } }); } catch (e) {}
}
const canDraw = () => { const d = globalThis.document; return !!(d?.createElement && !d.__qaStub); };
// style: {bg (css|null = transparent), plank (wood lines), ink, shadow, outline, titleInk, weight, family, pad (fraction of H), maxLines,
//   minFrac (min body px as a fraction of H), maxFrac, keyBg, keyInk, border (css), align, paint(g, W, H) custom background}
export function signFace(o) {
  const text = String(o.text ?? ''), title = String(o.title ?? ''), mode = DISPLAY_MODES.includes(o.mode) ? o.mode : 'auto';
  const st = o.style || {}; const { W, H } = o.W ? { W: o.W, H: o.H } : signCanvasSize(o.w, o.h, o.scale, st);
  const key = [o.styleKey || st.key || '', text, title, mode, W, H].join('\u0001');
  let f = FACES.get(key);
  if (f) { FACES.delete(key); FACES.set(key, f); return f; } // LRU touch
  f = { texture: null, info: { truncated: false, hidden: false, px: 0, W, H } };
  const pv = facePreview(text, title, mode);
  f.info.hidden = pv.hidden;
  if (canDraw()) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    f.paint = () => { if (!g) return; paintFace(g, W, H, pv, st, f.info); };
    f.paint();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.shared = true; t.userData.signFace = true;
    f.texture = t;
    if (hasTokens(text) || hasTokens(title)) { hookGlyphs(); LIVE_TOKEN.add(f); if (LIVE_TOKEN.size > 256) LIVE_TOKEN.delete(LIVE_TOKEN.values().next().value); }
  } else {
    // headless: measure with a rough width model so info.truncated is still meaningful for tests
    const g = { font: '', measureText: (s) => ({ width: String(s).length * (parseFloat(/(\d+(\.\d+)?)px/.exec(g.font)?.[1]) || 10) * 0.56 }) };
    paintFace(g, W, H, pv, st, f.info, true);
  }
  FACES.set(key, f); if (FACES.size > 160) FACES.delete(FACES.keys().next().value);
  return f;
}
function paintFace(g, W, H, pv, st, info, measureOnly = false) {
  const pad = Math.round(H * (st.pad ?? 0.1)); const padX = Math.round(Math.max(pad, W * (st.padX ?? 0.05)));
  if (!measureOnly) {
    g.clearRect(0, 0, W, H);
    if (st.paint) st.paint(g, W, H);
    else if (st.bg) {
      g.fillStyle = st.bg; g.fillRect(0, 0, W, H);
      if (st.plank) { g.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 1; i < 4; i++) g.fillRect(0, (H * i) / 4 - H * 0.012, W, Math.max(2, H * 0.022)); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, 0, W, Math.max(3, H * 0.045)); }
    }
    if (st.border) { g.strokeStyle = st.border; g.lineWidth = Math.max(3, H * 0.04); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth); }
  }
  let y = pad, h = H - pad * 2; const w = W - padX * 2;
  const drawO = { ink: st.ink || '#fff8ea', shadow: st.shadow, outline: st.outline, glow: st.glow, weight: st.weight ?? 800, family: st.family, keyBg: st.keyBg, keyInk: st.keyInk, align: st.align || 'center' };
  if (pv.title) {
    const tpx = Math.round(Math.min(h * 0.34, (st.titleFrac ?? 0.26) * H));
    g.font = fontOf({ weight: 900, family: st.family }, tpx);
    const r = fitLine(g, st.upper ? plainSignText(pv.title).toUpperCase() : pv.title, w, { size: tpx, min: Math.round(tpx * 0.6), weight: 900, family: st.family });
    if (!measureOnly) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (st.shadow) { g.fillStyle = st.shadow; g.fillText(r.text, W / 2 + 1, y + r.px / 2 + Math.max(1, r.px * 0.06)); }
      g.fillStyle = st.titleInk || st.ink || '#ffe07a'; g.fillText(r.text, W / 2, y + r.px / 2);
      g.fillStyle = st.titleInk || 'rgba(255,255,255,0.5)'; g.globalAlpha = 0.45; g.fillRect(W * 0.2, y + r.px * 1.12, W * 0.6, Math.max(2, H * 0.012)); g.globalAlpha = 1;
    }
    info.truncated = info.truncated || r.truncated;
    y += r.px * 1.3; h -= r.px * 1.3;
  }
  if (!pv.body) return;
  const maxPx = Math.round(Math.min(h, (pv.big ? st.bigFrac ?? 0.5 : st.maxFrac ?? 0.42) * H));
  const minPx = Math.round(Math.max(10, (st.minFrac ?? 0.13) * H));
  const body = st.upper ? signRuns(pv.body).map((r) => (r.t ? { t: r.t.toUpperCase() } : r)) : pv.body;
  const L = layoutSignText(g, body, w, h, { max: maxPx, min: Math.min(maxPx, minPx), weight: drawO.weight, family: st.family, maxLines: st.maxLines, lh: st.lh });
  info.truncated = info.truncated || L.truncated; info.px = L.px; info.lines = L.lines.length;
  if (!measureOnly && !L.empty) drawLayout(g, L, { x: padX, y, w, h }, drawO);
}

// ------------------------------------------------------------------ reading
// maker props for readable signs (merge: props: { text, ...signProps() })
export function signProps(o = {}) {
  const all = {
    title: { type: 'text', label: 'Title', default: o.title ?? '', tip: 'Optional heading on the sign and on the reading box' },
    display: { type: 'select', label: 'Sign face', default: o.display ?? 'auto', tip: 'What the sign itself shows. Long text always ends in … and can be read in full with the interact key',
      options: [{ value: 'auto', label: 'Full text (shrinks, … if too long)' }, { value: 'preview', label: 'First sentence + …' }, { value: 'title', label: 'Title only' }, { value: 'blank', label: 'Blank (read up close)' }] },
    read: { type: 'select', label: 'Reading', default: o.read ?? 'auto', tip: 'When walking up shows a Read prompt that opens the text in the dialogue box',
      options: [{ value: 'auto', label: 'When the face cannot show it all' }, { value: 'always', label: 'Always' }, { value: 'off', label: 'Never (face only)' }] },
    mustRead: { type: 'bool', label: 'Must read', default: !!o.mustRead, tip: 'Shows a ! over the sign until it has been read (tutorial hints, story beats)' },
    readChannel: { type: 'text', label: 'Signal when read', default: '', channel: true, tip: 'Channel pulsed the first time the sign is read (open a door after the briefing). Rules can listen for it' },
  };
  return Array.isArray(o.only) ? Object.fromEntries(o.only.map((k) => [k, all[k]])) : all; // o.only: a subset (surfaces without a title / display choice)
}
// a part's reading record (stored on the mesh root as userData.signRead; World hands it to systems/signReader.js)
// o: {text, title, face info, bubbleY (metres, unscaled), color, voice, label}
export function readInfo(part, o = {}) {
  const P = part?.props || {};
  const read = ['auto', 'always', 'off'].includes(P.read) ? P.read : o.read || 'auto';
  const text = String(o.text ?? P.text ?? '');
  const cut = !!(o.info?.truncated || o.info?.hidden);
  return { text, title: String(o.title ?? P.title ?? '').trim(), read, cut, mustRead: !!P.mustRead, channel: String(P.readChannel ?? '').trim(), bubbleY: o.bubbleY ?? 2.2, color: o.color ?? 0xc98a4b, label: o.label || '', voice: o.voice || null, range: o.range };
}
// '|' = page break; long pages split at sentence (then word) boundaries so each fits the dialogue box comfortably
export function signPages(text, max = 170) {
  const out = [];
  for (const raw of String(text ?? '').split('|')) {
    let p = raw.trim(); if (!p) continue;
    while (p.length > max) {
      let cut = -1; const re = /[.!?…]["')\]]?\s/g; let m;
      while ((m = re.exec(p)) && m.index + m[0].length <= max) cut = m.index + m[0].length;
      if (cut < max * 0.4) { cut = p.lastIndexOf(' ', max); if (cut < max * 0.4) cut = max; }
      // never split inside a {token}
      const open = p.lastIndexOf('{', cut), close = p.lastIndexOf('}', cut); if (open > close) cut = open;
      out.push(p.slice(0, cut).trim()); p = p.slice(cut).trim();
    }
    if (p) out.push(p);
  }
  return out;
}
