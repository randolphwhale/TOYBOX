// W3-06 (stream W3-npc), polished for v3 by V2-09 Story. Townsfolk HUD: speech / emote / "Talk" bubbles projected over NPCs and
// stalls, and the dialogue box: a portrait rendered from the speaker's own model (head and shoulders), coloured name plate, text
// with effects ({wave} {shake} {big} {small} colours), per-line emotes (portrait bounce / shake / droop + badge), speaker changes
// (box recolours, portrait swaps), choices (number keys, arrows, hover, click) and a key-hint footer.
// Reads ctx._npcHub (systems/npc.js) every frame; the hub owns timing, blips and input — this widget only draws (and turns clicks
// into hub picks).
// Export portraitURL(def, part, {hero,whole}) -> data URL ('' without WebGL): cached head-and-shoulders render, also used by the editor.
import * as THREE from 'three';
import { h } from '../../editor/dom.js';
import { hintHTML, actionKbd } from './menunav.js';
import { kit as meshKit } from '../../gfx/meshkit.js';
import { shared } from '../../gfx/materials.js';
import { onGlyphChange } from '../../input/glyphs.js';

const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const EMOTE = { alarm: '!', heart: '♥', note: '♪', wave: 'Hi!', question: '?', angry: '#!', sad: '…' };
const EMO_CLASS = { happy: 'happy', love: 'happy', music: 'happy', wave: 'happy', angry: 'angry', surprised: 'surprised', worried: 'worried', confused: 'worried', sad: 'sad' };
const EMO_BADGE = { happy: '♥', love: '♥', music: '♪', wave: 'Hi!', angry: '#!', surprised: '!', worried: '?', confused: '?', sad: '…' };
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
  const k = o.reader || (def.id + '|' + JSON.stringify(part?.props?.look || part?.props?.color || '') + (o.hero ? '|h' : '') + (o.whole ? '|whole' : ''));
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
    const span = o.whole ? Math.max(.5,H,W) : o.reader ? Math.max(headSpan, W * .97) : headSpan;
    const cy = o.whole ? (box.max.y+box.min.y)/2 : top - headSpan * 0.5, cx = (box.min.x + box.max.x) / 2;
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

const CSS = `
.hud .hn-dlg.sd{--nc:#4d8dff;padding:16px 22px 18px 16px;gap:16px;border-radius:24px;transition:box-shadow .25s}
.hn-dlg.sd .sd-pf{position:relative;flex:none;width:92px;height:92px}
.hn-dlg.sd .sd-pf .disc{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--nc) 38%,#fff),var(--nc));box-shadow:inset 0 -6px 0 rgba(0,0,0,.18),0 3px 0 rgba(0,0,0,.12);overflow:hidden;transition:background .25s}
.hn-dlg.sd .sd-pf img{position:absolute;inset:-6% -6% -10% -6%;width:112%;height:116%;object-fit:cover;transform-origin:50% 90%}
.hn-dlg.sd .sd-pf b{position:absolute;inset:0;display:grid;place-items:center;font:900 40px var(--font);color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.25)}
.hn-dlg.sd .sd-pf .emo{position:absolute;right:-8px;top:-6px;min-width:26px;height:26px;padding:0 6px;border-radius:13px;background:#fff;color:var(--nc);font:900 15px/26px var(--font);text-align:center;box-shadow:0 2px 0 rgba(0,0,0,.18);opacity:0;transform:scale(.4);transition:opacity .2s,transform .25s cubic-bezier(.3,1.6,.5,1)}
.hn-dlg.sd .sd-pf .emo.on{opacity:1;transform:scale(1)}
.hn-dlg.sd .sd-pf.talk img,.hn-dlg.sd .sd-pf.talk b{animation:sdTalk .2s infinite alternate}
.hn-dlg.sd .sd-pf.happy img{animation:sdHop .38s 2 ease-out}
.hn-dlg.sd .sd-pf.angry .disc{background:radial-gradient(circle at 35% 30%,#ffb0a0,#e8453a)}.hn-dlg.sd .sd-pf.angry img{animation:sdShake .09s 6}
.hn-dlg.sd .sd-pf.surprised img{animation:sdPop .3s ease-out}
.hn-dlg.sd .sd-pf.worried img,.hn-dlg.sd .sd-pf.sad img{transform:rotate(-7deg) translateY(3px);filter:saturate(.8)}
.hn-dlg.sd .sd-pf.swap{animation:sdSwap .28s cubic-bezier(.3,1.5,.5,1)}
.hn-dlg.sd .hn-name{transition:background .25s}
.hn-dlg.sd .hn-name.hero{background:#ff8a3d}
.hn-dlg.sd .hn-text{font:800 19px/1.42 var(--font);min-height:56px}
.hn-dlg.sd .hn-text .fx-wave,.hn-dlg.sd .hn-text .fx-shake{display:inline-block}
.hn-dlg.sd .hn-text .fx-wave{animation:sdWave .9s ease-in-out infinite}
.hn-dlg.sd .hn-text .fx-shake{animation:sdJit .12s steps(2) infinite}
.hn-dlg.sd .hn-text .fx-big{font-size:1.38em;font-weight:900;line-height:1}
.hn-dlg.sd .hn-text .fx-bold{font-weight:900;color:var(--sd-ink,inherit);text-decoration:underline 2px rgba(232,164,0,.55);text-underline-offset:3px}
.hn-dlg.sd .hn-text .fx-small{font-size:.8em;opacity:.8}
.hn-dlg.sd .hn-text .gh{opacity:0}
.hn-dlg.sd .hn-choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:12px}
.hn-dlg.sd .hn-choice{justify-content:flex-start;text-align:left;line-height:1.2;padding:9px 14px 9px 8px}
.hn-dlg.sd .hn-choice .ar{margin-left:auto;opacity:0;transition:opacity .12s}
.hn-dlg.sd .hn-choice.sel .ar{opacity:1}
/* Keep the speaker's colour in the border and portrait. Bright nameplates
   and choices still need readable white text, including on pale backdrops. */
.hud .hn-dlg.sd{background:#fff}
.hud .hn-dlg.sd .hn-name,.hud .hn-dlg.sd .hn-choice.sel{background:color-mix(in srgb,var(--nc) 46%,#0a1530);color:#fff}
.hud .hn-dlg.sd .hn-name{overflow-wrap:anywhere;max-width:100%}
.hud .hn-dlg.sd .hn-text{overflow-wrap:anywhere;max-height:24vh;overflow:auto}
.hud .hn-dlg.sd .hn-choices:not(:empty){grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));max-height:29vh;padding:4px 3px;overflow:auto;overscroll-behavior:contain}
/* The box already rises into view. A second pop on each reply enlarges its hit
   area over its neighbour and clips quick-pick numbers against the scrollport. */
.hud .hn-dlg.sd .hn-choice{overflow-wrap:anywhere;min-width:0;min-height:42px;animation:none}
.hud .hn-dlg.sd .hn-choice.sel{transform:translateY(-1px);box-shadow:0 3px var(--nc)}
.hud .hn-dlg.sd .hn-choice:focus-visible{outline:2px solid #1547c1;outline-offset:1px}
.hud .hn-dlg.sd .hn-hint{background:#142039e8;padding:3px 10px;border-radius:10px;max-width:94vw}
.hud .hn-dlg.sd .sd-live{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.hud:has(.hn-dlg.sd:not(.tb-hidden)) .hud-controls{visibility:hidden}
@media(max-width:1050px){.hud:has(.hn-dlg.sd:not(.tb-hidden)) .hud-tabhint{visibility:hidden}}
@media(max-width:600px){.hud .hn-dlg.sd .sd-pf{display:none}.hud .hn-dlg.sd{padding:12px}.hud .hn-dlg.sd .hn-text{font-size:16px}.hud .hn-dlg.sd .hn-hint{font-size:11px;gap:2px;padding:3px 5px}}
@media(prefers-reduced-motion:reduce){.hud .hn-dlg.sd,.hud .hn-dlg.sd *{animation:none!important;transition:none!important}}
.hn-dlg.sd .sd-step{position:absolute;left:22px;top:-12px;display:flex;gap:4px}
.hn-dlg.sd .sd-step i{width:7px;height:7px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px var(--nc);opacity:.55}
.hn-dlg.sd .sd-step i.on{opacity:1;background:var(--nc)}
@keyframes sdTalk{from{transform:translateY(0)}to{transform:translateY(-2px) scaleY(1.02)}}
@keyframes sdHop{0%{transform:translateY(0)}40%{transform:translateY(-9px)}100%{transform:translateY(0)}}
@keyframes sdShake{0%{transform:translateX(-3px)}100%{transform:translateX(3px)}}
@keyframes sdPop{0%{transform:scale(1)}40%{transform:scale(1.14)}100%{transform:scale(1)}}
@keyframes sdSwap{0%{transform:scale(.7) rotate(-8deg);opacity:.3}100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes sdWave{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes sdJit{0%{transform:translate(0.6px,-0.6px)}100%{transform:translate(-0.6px,0.6px)}}
`;
function ensureCss() { if (typeof document === 'undefined' || document.getElementById('sd-dlg-css')) return; const s = document.createElement('style'); s.id = 'sd-dlg-css'; s.textContent = CSS; document.head.appendChild(s); }

export class DialogueHud {
  constructor(root) {
    ensureCss();
    this.root = root;
    this.layer = h('div', { class: 'hn-bubbles' });
    this.box = h('div', { class: 'hn-dlg sd tb-hidden', role:'dialog' });
    this.live = h('span', { class:'sd-live', role:'status', 'aria-atomic':'true' });
    this.disc = h('div', { class: 'disc' }); this.img = h('img', { alt: '', draggable: 'false' }); this.pGlyph = h('b'); this.emo = h('div', { class: 'emo' });
    this.img.style.display = 'none';
    this.disc.append(this.img, this.pGlyph);
    this.portrait = h('div', { class: 'sd-pf', 'aria-hidden':'true' }, this.disc, this.emo);
    this.name = h('div', { class: 'hn-name' });
    this.text = h('div', { class: 'hn-text' });
    this.choices = h('div', { class: 'hn-choices', role:'group', 'aria-label':'Replies' });
    this.next = h('div', { class: 'hn-next', html: '▼' });
    this.hint = h('div', { class: 'hn-hint' });
    this.box.append(this.portrait, h('div', { class: 'hn-body' }, this.name, this.text, this.choices), this.next, this.hint, this.live);
    // The play surface reserves Tab. Keep it in the open list and make the
    // focused button match the reply that Enter will actually choose. Raw
    // menu navigation still sees Enter, so avoid a second native button click.
    this.choices.addEventListener('keydown', e => {
      const hub = this.ctx?._npcHub, d = hub?.dlg, n = d?.choices?.length;
      if (!n || hub.nav?.covered || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Tab') {
        e.preventDefault(); e.stopPropagation();
        if (e.repeat) return;
        d.hover = null;
        d.sel = (d.sel + (e.shiftKey ? -1 : 1) + n) % n;
        this.choices.children[d.sel]?.focus({preventScroll:true});
      } else if (/^(Enter|NumpadEnter|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code)) {
        e.preventDefault();
      }
    });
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
  attach(ctx) { this.ctx = ctx; this.L = {}; this.box.classList.add('tb-hidden'); for (const b of this.pool) b.el.style.display = 'none'; }
  detach() { this.ctx = null; this.box.classList.add('tb-hidden'); for (const b of this.pool) b.el.style.display = 'none'; }
  _bubble(i) {
    let b = this.pool[i];
    if (!b) { const t = h('span', { class: 't' }); const el = h('div', { class: 'hn-bubble' }, t); this.layer.append(el); b = this.pool[i] = { el, t, last: '' }; }
    return b;
  }
  update() {
    const ctx = this.ctx; if (!ctx) return;
    const hub = ctx._npcHub, cam = ctx.camera?.camera;
    let n = 0;
    if (hub && cam && hub.obj === ctx.objectives && !ctx.cutscene) {
      const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
      const pp = ctx.player?.pos;
      for (const e of hub.inter) {
        if (e.alive === false || !e.pos || e._act === 2 || e.inactive) continue;
        const near = hub.near === e && !hub.panel;
        const talkingNow = hub.panel && hub.panel.owner === e;
        let kind = '', html = '';
        if (talkingNow) continue;
        if (e.bubble) { kind = 'say'; html = escTxt(e.bubble); }
        else if (e.emoteKind && EMOTE[e.emoteKind]) { kind = 'emote ' + e.emoteKind; html = EMOTE[e.emoteKind]; }
        else if (near) { kind = 'prompt'; const verb = typeof e.prompt === 'string' && e.prompt ? e.prompt : typeof e.interactLabel === 'string' && e.interactLabel ? e.interactLabel : e.isStall ? 'Shop' : e.isNPC && (e.stallRef || e.shopId) && !e.script?.length && !e.dialogueName ? 'Shop' : 'Talk'; html = `${actionKbd('action')} ${escTxt(verb)}`; } // W3: chests 'Open', wayposts 'Travel', villagers...
        if (!kind) continue;
        if (pp && e.pos.distanceToSquared(pp) > 900) continue;
        _p.set(0,e.bubbleY??2,0);
        if (e.gravityFrame) _p.applyQuaternion(e.gravityFrame.q);
        _p.add(e.pos).project(cam);
        if (_p.z > 1 || _p.x < -1.2 || _p.x > 1.2 || _p.y < -1.2 || _p.y > 1.2) continue;
        const b = this._bubble(n++);
        const key = kind + '|' + html;
        if (b.last !== key) { b.last = key; b.t.innerHTML = html; b.el.className = 'hn-bubble ' + kind; if (near && e.bubble) b.el.classList.add('near'); }
        const d = pp ? Math.sqrt(e.pos.distanceToSquared(pp)) : 8, s = Math.max(0.55, Math.min(1.1, 9 / Math.max(4, d)));
        b.el.style.display = '';
        b.el.style.transform = `translate(${((_p.x + 1) / 2) * W}px, ${((1 - _p.y) / 2) * H}px) translate(-50%, -100%) scale(${s.toFixed(2)})`;
      }
    }
    for (let i = n; i < this.pool.length; i++) if (this.pool[i].el.style.display !== 'none') this.pool[i].el.style.display = 'none';
    // dialogue box
    const d = hub && hub.panel?.kind === 'dialogue' ? hub.dlg : null; const L = this.L;
    if (!d) { if (L.open) { this.box.classList.add('tb-hidden'); L.open = false; L.d = null; } return; }
    if (!L.open || L.d !== d) {
      L.open = true; L.d = d; L.i = -1; L.shown = -1; L.ch = ''; L.lineId = -1; L.spk = null;
      this.box.classList.remove('tb-hidden'); this.box.classList.remove('pop'); void this.box.offsetWidth; this.box.classList.add('pop');
    }
    const line = d.line || { text: d.text || '', segs: null, emote: '' };
    if (L.lineId !== d.lineId) { // new line: speaker, emote
      L.lineId = d.lineId;
      this.box.setAttribute('aria-label', d.name || 'Dialogue');
      this.live.textContent = [d.name,line.text].filter(Boolean).join('. ');
      L.ch = null;
      this.text.scrollTop = 0; L.overflow = null;
      const sp = d.speaker || { name: d.name, color: d.color };
      const spKey = (sp.name || '') + '|' + (sp.def?.id || '') + '|' + (sp.hero ? 'h' : '');
      if (spKey !== L.spk) {
        const swap = L.spk != null; L.spk = spKey;
        this.box.style.setProperty('--nc', hex(sp.color ?? d.color));
        this.name.textContent = sp.name || d.name; this.name.classList.toggle('hero', !!sp.hero);
        let url = ''; if (sp.def) url = portraitURL(sp.def, sp.part, { reader: sp.entity?.isSign ? sp.entity : null });
        if (url) { this.img.src = url; this.img.style.display = ''; this.pGlyph.textContent = ''; }
        else { this.img.style.display = 'none'; this.pGlyph.textContent = sp.hero ? '★' : glyphOf(sp.name || d.name); }
        if (swap) { this.portrait.classList.remove('swap'); void this.portrait.offsetWidth; this.portrait.classList.add('swap'); }
      }
      for (const c of ['happy', 'angry', 'surprised', 'worried', 'sad']) this.portrait.classList.remove(c);
      const emo = EMO_CLASS[line.emote] || '';
      if (emo) { void this.portrait.offsetWidth; this.portrait.classList.add(emo); }
      this.emo.textContent = EMO_BADGE[line.emote] || ''; this.emo.classList.toggle('on', !!EMO_BADGE[line.emote]);
      L.shown = -1;
    }
    const shown = Math.floor(d.shown);
    if (L.i !== d.i || L.shown !== shown) {
      L.i = d.i; L.shown = shown;
      this.text.innerHTML = renderSegs(line, shown);
      if (L.overflow == null) L.overflow = this.text.scrollHeight > this.text.clientHeight;
      if (L.overflow) {
        const next = this.text.querySelector('.gh');
        if (next) this.text.scrollTop = Math.max(0, next.getBoundingClientRect().top - this.text.getBoundingClientRect().bottom + this.text.scrollTop + 30);
        else this.text.scrollTop = this.text.scrollHeight;
      }
      this.portrait.classList.toggle('talk', d.typing);
    }
    const ch = d.choices;
    if (L.ch !== ch.length || L.pad !== !!d.usingPad) {
      L.pad = !!d.usingPad;
      L.ch = ch.length; L.sel = -1;
      this.choices.replaceChildren(...ch.map((c, i) => h('button', { class:'hn-choice', 'data-i':i, 'aria-label':c.label },
        h('kbd', {}, String(i + 1)), h('span', {}, c.label), h('span', { class:'ar', 'aria-hidden':'true' }, '◀︎'))));
      this.next.style.display = ch.length ? 'none' : '';
      const keys = d.usingPad ? [['#D-pad','choose'], ['#A','pick']] : [[['up','down'],'choose'], ['confirm','pick']];
      if (d.usingPad) keys.push(['#B',d.opts?.canDefer?'later':'end']);
      else if (d.opts?.canDefer) keys.push(['back','later']);
      else keys.push(['#1-' + Math.min(ch.length,9), 'quick pick']);
      this.hint.innerHTML = hintHTML(ch.length ? keys : [[d.usingPad?'#A':'confirm',d.typing ? 'finish':'next'],[d.usingPad?'#B':'back',d.opts?.canDefer?'later':'end']]);
    }
    if (ch.length && L.sel !== d.sel) {
      L.sel = d.sel;
      for (const [i,button] of [...this.choices.children].entries()) {
        button.classList.toggle('sel',i===d.sel);
        button.setAttribute('aria-current',String(i===d.sel));
      }
      const selected = this.choices.children[d.sel];
      if (selected && !hub.nav?.covered) selected.focus({preventScroll:true});
      if (selected && this.choices.scrollHeight > this.choices.clientHeight) selected.scrollIntoView({block:'nearest'});
      this.live.textContent = [d.name,line.text,ch[d.sel]?.label,(d.sel+1)+' of '+ch.length].filter(Boolean).join('. ');
    }
    if (L.typing !== d.typing && !ch.length) { L.typing = d.typing; this.hint.innerHTML = hintHTML([[d.usingPad?'#A':'confirm',d.typing ? 'finish':'next'],[d.usingPad?'#B':'back',d.opts?.canDefer?'later':'end']]); }
    this.next.classList.toggle('wait', d.typing);
  }
}
const glyphOf = (name) => String(name || '?').replace(/^(the|old|cap'n|sheriff|baker|farmer|cadet|mistress|squire|elder|ranger|coach|auntie|uncle|granny|grandpa|captain|doctor|professor)\s+/i, '').charAt(0).toUpperCase() || '?';
const escTxt = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// text with effects, the first `shown` characters visible (the rest kept as invisible ghost text so the box never reflows)
function renderSegs(line, shown) {
  const segs = Array.isArray(line.segs) && line.segs.length ? line.segs : [{ t: line.text || '', fx: '', color: '' }];
  let out = '', pos = 0;
  for (const s of segs) {
    const vis = Math.max(0, Math.min(s.t.length, shown - pos)); pos += s.t.length;
    const a = s.t.slice(0, vis), b = s.t.slice(vis);
    const style = s.color ? ` style="color:${s.color}"` : '';
    if (s.fx === 'key') { out += vis ? `<kbd class="tb-key tb-key-sm">${escTxt(s.t.replace(/^\[|\]$/g, ''))}</kbd>` : `<span class="gh">${escTxt(s.t)}</span>`; continue; } // fx_signs: live key glyph
    if (s.fx === 'wave' || s.fx === 'shake') {
      let inner = ''; [...a].forEach((c, i) => { inner += c === ' ' ? ' ' : `<span class="fx-${s.fx}" style="animation-delay:${(-i * 0.07).toFixed(2)}s">${escTxt(c)}</span>`; });
      out += `<span${style}>${inner}</span>` + (b ? `<span class="gh">${escTxt(b)}</span>` : '');
    } else {
      const cls = s.fx ? ` class="fx-${s.fx}"` : '';
      out += (a ? `<span${cls}${style}>${escTxt(a)}</span>` : '') + (b ? `<span class="gh${s.fx ? ' fx-' + s.fx : ''}">${escTxt(b)}</span>` : '');
    }
  }
  return out;
}
