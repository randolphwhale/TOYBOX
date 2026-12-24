// Townsfolk HUD in cut paper (drawing: ui/handheld/paper.js, on the picture's own pixels): the flag with the interact key and one word, notes
// for what people say or feel in passing, and the text box: a sheet with the speaker's name on a ribbon, text with effects ({wave} {shake}
// {big} {small}, colours, live key glyphs), a scrap for the mood of a line, and answers on a sheet of their own (number keys, arrows, hover,
// click). Reads ctx._npcHub (systems/npc.js) every frame; the hub owns timing, blips and input: this only draws, and turns clicks into picks.
// The words are also in the page as plain text (.hn-text, .hn-name, .hn-choice), for screen readers and the checks.
// Export portraitURL(def, part, {hero}) -> data URL ('' without WebGL): cached head-and-shoulders render, used by the editor.
import * as THREE from 'three';
import { h } from '../../editor/dom.js';
import { menuGlyph, menuCodes } from './menunav.js';
import { promptWord, pressing } from '../../input/pressPrompt.js';
import { kit as meshKit } from '../../gfx/meshkit.js';
import { shared } from '../../gfx/materials.js';
import { onGlyphChange, glyphInfo } from '../../input/glyphs.js';
import { Pane, grid, snap } from '../handheld/pane.js';
import { C, drawKey, keyWidth } from '../handheld/style.js';
import { flag, flagSize, note, noteSize, layoutText, drawWords, moves, sheet, ribbon, scrap, choices, CHOICE_H, more } from '../handheld/paper.js';
import { textWidth, wrapText, fitText } from '../handheld/letters.js';

// a smile for happy; the heart is only for love (w, 2026-12-24)
const EMOTE = { alarm: '!', smile: '☺', heart: '♥', note: '♪', wave: 'Hi!', question: '?', angry: '#!', sad: '...' }, EMOTE_INK = { alarm: C.redDark, heart: C.red, note: C.blueDark, wave: C.tealDark, angry: C.redDark };
const MOOD = { happy: '☺', love: '♥', music: '♪', wave: 'Hi!', angry: '#!', surprised: '!', worried: '?', confused: '?', sad: '...' };
// the key that goes on: the same one the flag over a neighbour shows, when the text box takes it
const nextKey = () => { const k = glyphInfo('action'); return k.kind === 'pad' || menuCodes('confirm').includes(k.code) ? k : { label: menuGlyph('confirm') }; };
const _p = new THREE.Vector3();

// ------------------------------------------------------------------ portraits
const PSIZE = 144;
const pcache = new Map();
// Each sign has its own title, illustration, shape and action glyphs. A
// weak key lets these portraits go when their readers leave the world.
let signCache = new WeakMap();
onGlyphChange(() => { signCache = new WeakMap(); });
let pr = null, prFailed = false, pscene = null, pcam = null;
function portraitRenderer() {
  if (pr || prFailed) return pr;
  try {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = PSIZE;
    pr = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    pr.setPixelRatio(1); pr.setSize(PSIZE, PSIZE, false); pr.outputColorSpace = THREE.SRGBColorSpace; pr.toneMapping = THREE.ACESFilmicToneMapping; pr.toneMappingExposure = 1.15; pr.setClearColor(0, 0);
    pscene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xf4fbff, 0x8d8a7a, 1.6); const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(2, 4, 5);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 1.2); rim.position.set(-4, 3, -3); pscene.add(hemi, key, rim);
    pcam = new THREE.PerspectiveCamera(24, 1, 0.02, 100);
  } catch (e) { prFailed = true; pr = null; }
  return pr;
}
export function portraitURL(def, part, o = {}) {
  if (!def || typeof document === 'undefined') return '';
  const cache = o.reader ? signCache : pcache;
  const k = o.reader || (def.id + '|' + JSON.stringify(part?.props?.look || part?.props?.color || '') + (o.hero ? '|h' : ''));
  if (cache.has(k)) return cache.get(k);
  let url = '';
  try {
    const R = portraitRenderer(); if (!R || def.stub || typeof def.buildMesh !== 'function') { cache.set(k, ''); return ''; }
    const obj = def.buildMesh(part || { type: def.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, meshKit);
    if (!obj) { cache.set(k, ''); return ''; }
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3(), b = new THREE.Box3();
    obj.traverseVisible((m) => { if (!m.isMesh || !m.geometry) return; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (mt?.transparent && (mt.opacity ?? 1) < 0.35) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); box.union(b); });
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.5, 0.5));
    const H = box.max.y - box.min.y, W = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    const headH = obj.userData?.npcHeight ? Math.min(H, obj.userData.npcHeight) : H;
    const top = box.min.y + headH, headSpan = Math.max(0.5, Math.min(headH * 0.52, Math.max(W, headH * 0.4)));
    const span = o.reader ? Math.max(headSpan, W * .97) : headSpan;
    const cy = top - headSpan * 0.5, cx = (box.min.x + box.max.x) / 2;
    const dist = (span * 0.62) / Math.tan(THREE.MathUtils.degToRad(pcam.fov / 2));
    pcam.position.set(cx + dist * 0.28, cy + span * 0.08, (box.min.z + box.max.z) / 2 + dist); pcam.lookAt(cx, cy, (box.min.z + box.max.z) / 2);
    pcam.near = dist / 40; pcam.far = dist * 4; pcam.updateProjectionMatrix();
    pscene.add(obj);
    const g0 = shared.grade?.value?.clone?.(); shared.grade?.value?.set?.(1, 1, 1, 0);
    try { R.render(pscene, pcam); url = R.domElement.toDataURL('image/png'); } finally { pscene.remove(obj); if (g0) shared.grade.value.copy(g0); }
    obj.traverse((m) => { if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose?.(); });
  } catch (e) { console.warn('[portrait]', def?.id, e); url = ''; }
  cache.set(k, url);
  return url;
}

const FAR = 18, NOTE_W = 170; // metres after which a note is only dots; widest note
const now = () => performance.now() / 1000;
export class DialogueHud {
  constructor(root) {
    this.root = root;
    this.layer = h('div', { class: 'hn-bubbles' });
    this.name = h('div', { class: 'hn-name' }); this.text = h('div', { class: 'hn-text' }); this.choices = h('div', { class: 'hn-choices' }); this.pane = new Pane('', true);
    this.box = h('div', { class: 'hn-dlg sd tb-hidden' }, this.pane.el, h('div', { class: 'hh-text' }, this.name, this.text), this.choices);
    this.box.addEventListener('click', (e) => { const d = this.ctx?._npcHub?.dlg; if (!d) return; const b = e.target.closest?.('[data-i]'); if (b) d.click = +b.dataset.i; else if (!d.choices.length) d.click = -1; });
    // hovering a choice focuses it when the pointer is free (needs a few px of real travel: a resting cursor never steals focus)
    let hx = null, hy = null;
    this.box.addEventListener('mousemove', (e) => {
      if (hx !== null && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) <= 4) return; hx = e.clientX; hy = e.clientY;
      const d = this.ctx?._npcHub?.dlg; const b = e.target.closest?.('[data-i]'); if (d && b) d.hover = +b.dataset.i;
    });
    root.append(this.layer, this.box);
    this.pool = []; this.L = {};
  }
  attach(ctx) { this.ctx = ctx; this.L = {}; this.box.classList.add('tb-hidden'); this._rest(0); }
  detach() { this.ctx = null; this.box.classList.add('tb-hidden'); this._rest(0); }
  _rest(n) { for (const b of this.pool.slice(n)) if (b.on) { b.on = false; b.el.style.display = 'none'; } }
  // a flag or note over the point _p (already projected). at: when it appeared, for the little hop
  _bubble(i, kind, key, size, paint, lift = 0) { // lift: units it stands higher, over the flag
    let b = this.pool[i];
    if (!b) { const pane = new Pane('', true), t = h('span', { class: 't hh-text' }), el = h('div', { class: 'hn-bubble' }, t, pane.el); this.layer.append(el); b = this.pool[i] = { el, t, pane, on: false, key: '' }; }
    if (!b.on || b.key !== key) { if (!b.on) { b.on = true; b.el.style.display = ''; } b.key = key; b.at = now(); b.el.className = 'hn-bubble ' + kind; b.t.textContent = key.slice(key.indexOf('|') + 1); }
    b.pane.draw(size.w, size.h, key, paint);
    const G = grid(true), k = now() - b.at, hop = k < 0.06 ? 4 : k < 0.12 ? -2 : k < 0.18 ? -1 : 0, W = G.W * G.u, w = Math.ceil(size.w * G.K) * G.px;
    const x = Math.min(W - w - 2 * G.u, Math.max(2 * G.u, G.ox + ((_p.x + 1) / 2) * W - w / 2)), y = Math.max(2 * G.u, G.oy + ((1 - _p.y) / 2) * G.H * G.u - (size.h - 2 - hop + lift) * G.u);
    b.el.style.transform = `translate(${snap(x, G.ox, true)}px, ${snap(y, G.oy, true)}px)`;
    return i + 1;
  }
  _flag(i, word) { const key = glyphInfo('action'); return this._bubble(i, 'prompt', key.label + '|' + word, flagSize(key, word), (g) => flag(g, key, word)); }
  _note(i, kind, text, o = {}) { const lines = o.big ? [text] : wrapText(text, NOTE_W); return this._bubble(i, kind, kind + '|' + text, noteSize(lines, o.big), (g) => note(g, lines, o), o.lift); }
  _over(e, y, cam) { _p.set(0, y, 0); if (e.gravityFrame) _p.applyQuaternion(e.gravityFrame.q); _p.add(e.pos).project(cam); return _p.z <= 1 && Math.abs(_p.x) <= 1.2 && Math.abs(_p.y) <= 1.2; }
  update() {
    const ctx = this.ctx; if (!ctx) return;
    const hub = ctx._npcHub, cam = ctx.camera?.camera;
    let n = 0; const press = pressing(ctx); // the prompt of a piece that reads the key itself (input/pressPrompt.js)
    if (press && cam && !hub?.near && !hub?.panel && !ctx.cutscene && !ctx.player?.mounted && this._over(press.ent, press.y, cam)) n = this._flag(n, promptWord(press.word));
    if (hub && cam && hub.obj === ctx.objectives && !ctx.cutscene) {
      const pp = ctx.player?.pos;
      for (const e of hub.inter) {
        if (e.alive === false || !e.pos || e._act === 2 || e.inactive) continue;
        const near = hub.near === e && !hub.panel; if (hub.panel && (hub.panel.owner === e || hub.panel.kind === 'dialogue')) continue; // nobody talks over a conversation
        const feel = !e.bubble && EMOTE[e.emoteKind] ? e.emoteKind : '', word = near ? wordOf(e) : '', lift = word ? 40 : 0; // the prompt stays under whatever he says or feels
        if (!e.bubble && !feel && !word) continue;
        const d = pp ? Math.sqrt(e.pos.distanceToSquared(pp)) : 8; if (d > 30 || !this._over(e, e.bubbleY ?? 2, cam)) continue;
        if (word) n = this._flag(n, word); if (feel) n = this._note(n, 'emote ' + feel, EMOTE[feel], { big: true, color: EMOTE_INK[feel] || C.ink, lift }); else if (e.bubble) n = this._note(n, 'say', d > FAR ? '...' : e.bubble, { lift });
      }
    }
    this._rest(n);
    this._talk(hub && hub.panel?.kind === 'dialogue' ? hub.dlg : null);
  }
  _talk(d) {
    const L = this.L; if (!d) { if (L.open) { this.box.classList.add('tb-hidden'); L.open = false; L.d = null; } return; }
    const G = grid(true), t = now(); if (!L.open || L.d !== d) { L.open = true; L.d = d; L.at = t; L.lineId = L.G = null; this.box.classList.remove('tb-hidden'); }
    const line = d.line || { text: d.text || '', segs: null, emote: '' }, shown = Math.floor(d.shown), sp = d.speaker || { name: d.name };
    if (L.lineId !== d.lineId || L.G !== G.key) { // a new line: lay the words out once, so nothing moves while they are typed
      L.lineId = d.lineId; L.G = G.key; L.lineAt = t; L.said = -1; L.segs = Array.isArray(line.segs) && line.segs.length ? line.segs : [{ t: line.text || '', fx: '', color: '' }];
      const keyOf = (k) => ({ label: k.replace(/^\[|\]$/g, '') }), most = G.W - 40; L.w = Math.min(456, most); L.pitch = 23; L.words = layoutText(L.segs, L.w - 50, 1.12, keyOf);
      if (L.words.lines > 4) { L.w = Math.min(540, most); L.pitch = 19; L.words = layoutText(L.segs, L.w - 46, 1, keyOf); }
      L.h = Math.max(2, L.words.lines) * L.pitch + 34; L.name = fitText(sp.name || d.name || '', L.w - 120); this.name.textContent = sp.name || d.name || ''; this.name.classList.toggle('hero', !!sp.hero);
    }
    if (L.said !== shown) { L.said = shown; this.text.textContent = L.segs.map((s) => s.t).join('').slice(0, shown); }
    const ch = d.choices, cs = ch.map((c) => c.label).join('|') + G.key, TOP = 16, cw = ch.length ? Math.min(L.w - 60, Math.ceil(Math.max(90, ...ch.map((c) => textWidth(c.label, { size: 1.05 })))) + 34) : 0;
    const H1 = ch.length ? ch.length * CHOICE_H + 25 : 0, W = L.w + 36, H = TOP + H1 + L.h + 16, x = 18, y = TOP + H1, cx = x + L.w - cw - 8;
    if (L.ch !== cs) { L.ch = cs; L.sel = null; this.choices.replaceChildren(...ch.map((c, i) => h('button', { class: 'hn-choice', 'data-i': i, style: { left: (cx - 8) * G.u + 'px', top: (TOP + 6 + i * CHOICE_H) * G.u + 'px', width: (cw + 16) * G.u + 'px', height: CHOICE_H * G.u + 'px' } }, c.label))); }
    if (L.sel !== d.sel) { L.sel = d.sel; [...this.choices.children].forEach((b, i) => b.classList.toggle('sel', i === d.sel)); }
    // the sheet slides up as it opens; the corner nods once the line is complete
    const age = t - L.at, rise = age < 0.04 ? 14 : age < 0.08 ? 6 : age < 0.12 ? 2 : 0, wait = !d.typing && !ch.length, nod = wait && t % 0.8 < 0.4 ? 1 : 0, mood = MOOD[line.emote] || '', pop = t - L.lineAt < 0.09 ? 3 : 0;
    const alive = moves(L.segs) ? Math.floor(t * 20) : 0, key = nextKey(); if (this.pane.el.ariaKeyShortcuts !== key.label) this.pane.el.ariaKeyShortcuts = key.label;
    this.pane.draw(W, H, [L.lineId, shown, cs, d.sel, wait, nod, mood && pop, alive, key.label, L.name, rise].join('~'), (g) => {
      const Y = y + rise; sheet(g, x, Y, L.w, L.h); if (L.name) { const w = ribbon(g, x + 12, Y - 11, L.name, sp.hero ? { color: C.teal, dark: C.tealDark } : {}); if (mood) scrap(g, x + 12 + w + 6, Y - 2 - pop, mood); }
      drawWords(g, L.words, x + 24, Y + 21, L.pitch, shown, t);
      if (wait) { const kw = keyWidth(key); drawKey(g, key, x + L.w - 12 - kw, Y + L.h - 14 - nod); more(g, x + L.w - 12 - kw - 21, Y + L.h - 9, nod); }
      if (ch.length) choices(g, cx, TOP, cw, ch.map((c) => fitText(c.label, cw - 26, { size: 1.05 })), d.sel);
    });
    const above = parseFloat(document.documentElement.style.getPropertyValue('--hz-dlg')) || 0, low = above > 30 ? above / G.u - 6 : 0; // above the meters and spells, when there are any
    Object.assign(this.box.style, { left: snap(G.ox + ((G.W - W) / 2) * G.u, G.ox, true) + 'px', top: snap(G.oy + Math.max(0, G.H - low - H) * G.u, G.oy, true) + 'px', width: W * G.u + 'px', height: H * G.u + 'px' });
  }
}
function wordOf(e) { if (e.prompt === '') return ''; return promptWord((typeof e.prompt === 'string' && e.prompt) || (typeof e.interactLabel === 'string' && e.interactLabel) || (e.isStall || (e.isNPC && (e.stallRef || e.shopId) && !e.script?.length && !e.dialogueName) ? 'Shop' : 'Talk')); }
