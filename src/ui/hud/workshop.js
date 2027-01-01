// W7-09 Hero Roster HUD + Costume Workshop overlay. Self-mounting under #ui (falls back to body). Safe in node (no DOM: no-ops).
//   heroUI() -> {banner(hero, passive, bark), update(dt, {prompt, hero, passive}), hide()}: "Now playing" card on hero swaps
//     and a bottom prompt ("E  Play as ..."); hides itself when updates stop (world disposed).
//   openWorkshop({hero, inPlay, onChange(outfit), onClose(outfit)}): modal Costume Workshop. Mixes hats, outfits (defineCostume
//     records), colours and accessories over the current hero with a live turntable preview (own small WebGL canvas, disposed
//     on close). Saves to the current game or standalone level (systems/heroes.js). In the editor (no inPlay) it also picks the saved
//     hero. Esc / Done closes. In play it releases the mouse (the game waits behind the pause screen) and resumes on Done.
import { mirror, units } from '../handheld/mirror.js';
import { Flag } from '../handheld/flag.js';
import * as THREE from 'three';
import { domNav, hintHTML, registerPanelOpener } from './menunav.js';
import { PlayerModel, HAT_STYLES, BACK_STYLES, FACE_STYLES, LOOK_DEFAULTS } from '../../play/PlayerModel.js';
import { kit as defaultKit } from '../../gfx/meshkit.js';
import { allCostumes } from '../../systems/api.js';
import { sliceList, inSlice } from '../../successor/curation.js';
import { FRANCHISES, getFranchise } from '../../core/constants.js';
import { HEROES, PASSIVES, getHero, loadHeroData, saveHeroData, resolveOutfit, blankOutfit, cleanOutfit, DEFAULT_HERO } from '../../systems/heroes.js';

const hex = (n) => '#' + ((n >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w7hr{position:absolute;inset:0;pointer-events:none;z-index:32} .w7hr *{box-sizing:border-box}
.w7hr .bn{position:absolute;left:50%;top:44u;transform:translate(-50%,-14u);opacity:0;transition:opacity .25s,transform .35s ease-out;display:flex;gap:9u;align-items:center;padding:8u 22u 12u 11u;--hh:sheet var(--hc) hats 0} .w7hr .bn.on{opacity:1;transform:translate(-50%,0)}
.w7hr .bn .g{width:32u;height:32u;display:flex;align-items:center;justify-content:center;font-size:19u;color:#fff;--hh:badge var(--hc)} .w7hr .bn small{display:block;font-size:14u;color:#8f6d5b} .w7hr .bn b{display:block;font-size:19u;font-weight:800} .w7hr .bn .pa{display:inline-block;margin-top:4u;font-size:14u;color:#fff;padding:2u 8u 5u;--hh:btn leaf 6} .w7hr .bn .pa.cl{--hh:btn teal 6}
.w7hr .bn .bk{position:absolute;right:-12u;top:-18u;font-size:15u;padding:5u 9u 8u;white-space:nowrap;--hh:strip gold}
.w7hr .pr{position:absolute;left:50%;bottom:75u;transform:translateX(-50%);display:none} .w7hr .pr.on{display:flex}
.w7ws{position:fixed;inset:0;z-index:80;pointer-events:auto;display:grid;place-items:center;--hh:veil #2a2140 .45} .w7ws *{box-sizing:border-box} .w7ws button{border:0;background:none;padding:0;cursor:pointer}
.w7ws .pn{width:min(624u,98vw);height:min(338u,96vh);display:grid;grid-template-columns:196u 1fr;grid-template-rows:auto 1fr auto;gap:0 12u;padding:9u 14u 14u;--hh:cloth sound}
.w7ws .hd{grid-column:1/-1;display:flex;align-items:center;gap:10u;padding:0 0 6u} .w7ws .hd b{font-size:22u;font-weight:800;white-space:nowrap} .w7ws .hd span{font-size:14u;color:#8f6d5b} .w7ws .hd .x{margin-left:auto;flex:none;width:24u;height:25u;font-size:15u;padding-bottom:3u;--hh:btn #f3dfb6 7}
.w7ws .lf{grid-row:2/4;display:flex;flex-direction:column;align-items:center;gap:5u;min-height:0;padding:6u;--hh:sunk #ffe3bd 9} .w7ws .lf canvas{width:100%;flex:1 1 0;min-height:0;object-fit:contain;cursor:grab;touch-action:none}
.w7ws .hn{text-align:center} .w7ws .hn b{display:block;font-size:18u;font-weight:800} .w7ws .hn small{font-size:14u;color:#8f6d5b} .w7ws .hn i{display:inline-block;font-style:normal;margin-top:4u;font-size:14u;line-height:1;color:#fff;padding:3u 8u 6u;--hh:btn leaf 6}
.w7ws .kh .tb-hintbar{gap:2u 8u} .w7ws .tabs{display:flex;gap:3u;--hh:line} .w7ws .tabs button{flex:1;text-align:center;height:27u;padding-top:6u;font-size:15u;color:#fff;--k:blue;--hh:tab var(--k)} .w7ws .tabs button.on{padding-top:0;font-weight:800;--hh:tab var(--k) on} .w7ws .tabs button:nth-child(2){--k:orange} .w7ws .tabs button:nth-child(3){--k:leaf} .w7ws .tabs button:nth-child(4){--k:pink} .w7ws .tabs button:nth-child(5){--k:violet} .w7ws .tabs button.nav-focus{color:#5b3a2b;--hh:tab gold on}
.w7ws .bd{overflow:auto;padding:4u 14u 6u 3u;margin-right:-9u} .w7ws .grid,.w7ws .heroes{display:grid;grid-template-columns:repeat(auto-fill,minmax(108u,1fr));gap:5u}
.w7ws .ch{padding:5u 8u 8u !important;font-size:15u;line-height:1;text-align:left;display:flex;align-items:center;gap:5u;min-height:30u;--hh:card #fffaf0 paper 6} .w7ws .ch.on{--hh:card #ffe8a8 paper 6} .w7ws .ch.nav-focus{--hh:card #fffaf0 paper 6 | chosen gold 6} .w7ws .ch.on.nav-focus{--hh:card #ffe8a8 paper 6 | chosen red 6}
.w7ws .ch .dots{display:flex;gap:1u;flex:none} .w7ws .ch .dots i{width:11u;height:11u;background:none !important;--hh:badge var(--c)} .w7ws .ch .gl{flex:none;width:19u;height:19u;display:grid;place-items:center;color:#fff;font-size:12u;background:none !important;--hh:badge var(--c)} .w7ws .heroes .ch small{display:block;margin-top:2u;font-size:13u;color:#2c7a2a}
.w7ws h4{margin:8u 0 5u;font-size:16u;font-weight:800} .w7ws h4:first-child{margin-top:2u}
.w7ws .crow{display:grid;grid-template-columns:70u 1fr auto;align-items:center;gap:6u;padding:4u 0 5u;--hh:line} .w7ws .crow label{font-size:15u} .w7ws .sw{display:flex;flex-wrap:wrap;gap:3u} .w7ws .sw button{width:16u;height:16u;background:none !important;--hh:badge var(--c)} .w7ws .sw button.on{--hh:badge var(--c) | chosen ink 8} .w7ws .sw button.nav-focus{--hh:badge var(--c) | chosen gold 8} .w7ws .crow input[type=color]{width:22u;height:16u;border:0;padding:0;cursor:pointer}
.w7ws .rs{height:20u;padding:0 7u 3u !important;font-size:14u;--hh:btn #f3dfb6 5}
.w7ws .ft{grid-column:2;display:flex;gap:6u;align-items:center;padding:6u 0 0} .w7ws .ft button{height:27u;padding:0 10u 3u !important;font-size:15u;white-space:nowrap;--hh:btn #f3dfb6 7} .w7ws .ft .go{margin-left:auto;color:#fff;font-size:18u;font-weight:800;padding:0 16u 4u !important;--hh:btn leaf 8} .w7ws :is(.ft button,.rs,.x).nav-focus{color:#5b3a2b !important;--hh:btn gold 7 !important}
.w7ws .ft .tg{display:flex;align-items:center;gap:6u;font-size:15u;white-space:nowrap;cursor:pointer;user-select:none} .w7ws .ft .tg i{width:20u;height:20u;--hh:toggle} .w7ws .ft .tg.on i{--hh:toggle on} .w7ws .ft .tg.nav-focus{color:#c4283f}
.w7ws.tight .pn{grid-template-columns:118u minmax(0,1fr);gap:0 9u;padding:9u 11u 13u} .w7ws.tight .hd span{display:none} .w7ws.tight .crow label{font-size:13.5u} .w7ws.tight .crow{grid-template-columns:52u minmax(0,1fr) auto} .w7ws.tight .ft{gap:4u} .w7ws.tight .ft button{font-size:13u;padding:0 5u 3u !important} .w7ws.tight .ft button svg{display:none} .w7ws.tight .ft .go{font-size:15u;padding:0 9u 4u !important} .w7ws.tight .tabs button{font-size:13u} .w7ws.tight .ft .tg{font-size:13u;gap:3u}
.w7ws .note{font-size:14u;line-height:1.1;color:#8f6d5b;margin:7u 0 0}
`;
function doc() { const d = globalThis.document; return d?.createElement ? d : null; }
function style(d) { if (!d.getElementById('w7hr-style')) { const s = d.createElement('style'); s.id = 'w7hr-style'; s.textContent = units(CSS); d.head?.appendChild(s); } }
function E(d, tag, cls, text) { const e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

// ------------------------------------------------------------------ hero banner + prompt
const NOOP = { banner() {}, update() {}, hide() {} };
let inst = null;
export function heroUI() { if (!inst) inst = buildHeroUI() || NOOP; return inst; }
function buildHeroUI() {
  const d = doc(); if (!d) return null; style(d);
  const root = E(d, 'div', 'w7hr');
  const bn = E(d, 'div', 'bn'), g = E(d, 'div', 'g'), tx = E(d, 'div'), bk = E(d, 'div', 'bk');
  bn.append(g, tx, bk);
  const pr = E(d, 'div', 'pr');
  pr.classList.add('hh-keep'); root.append(bn, pr); mirror(root, { hud: true });
  let bnT = 0, lastT = 0, timer = null, lastPr = null, fl = null;
  const host = () => d.getElementById('ui') || d.body;
  const mount = () => { const h = host(); if (h && root.parentNode !== h) h.appendChild(root); lastT = Date.now(); if (!timer) timer = setInterval(() => { if (Date.now() - lastT > 700) api.hide(); }, 400); };
  const api = {
    banner(hero, passive, bark) {
      if (!hero) return; mount();
      const fr = getFranchise(hero.franchise);
      bn.style.setProperty('--hc', hex(hero.look?.colors?.shirt ?? fr?.color ?? 0x1fbfae));
      g.textContent = fr?.glyph || '★';
      tx.textContent = '';
      const s = E(d, 'small', null, 'Now playing'); const b = E(d, 'b', null, `${hero.name}`); const t = E(d, 'small', null, hero.title);
      const pa = E(d, 'span', 'pa' + (passive && passive !== PASSIVES.none ? '' : ' cl'), passive ? `${passive.label}: ${passive.text}` : 'Classic');
      tx.append(s, b, t, pa);
      bk.textContent = bark || ''; bk.style.display = bark ? '' : 'none';
      bn.classList.remove('on'); void bn.offsetWidth; bn.classList.add('on'); bnT = 3.4;
    },
    update(dt, st = {}) {
      mount();
      if (bnT > 0) { bnT -= dt; if (bnT <= 0) bn.classList.remove('on'); }
      const p = st.prompt || null;
      if (p !== lastPr) {
        lastPr = p; pr.classList.toggle('on', !!p); if (!fl) pr.append((fl = new Flag()).el); fl.set(p || '');
      }
    },
    hide() { bn.classList.remove('on'); bnT = 0; lastPr = null; pr.classList.remove('on'); if (timer) { clearInterval(timer); timer = null; } root.parentNode?.removeChild(root); },
  };
  return api;
}

// ------------------------------------------------------------------ Costume Workshop
const PALETTE = [0xff4d4d, 0xe0384f, 0xff8a3d, 0xffd23f, 0x6cd24a, 0x2f8f3a, 0x2ec4b6, 0x7fc8f0, 0x4d8dff, 0x1f2a5c, 0x9b6bff, 0x4a2d7a, 0xff7ab8, 0xfff6e6, 0xb9c2cf, 0x8a5a2e, 0x2a2a3a];
const SKINS = [0xffe6d0, 0xffcf9e, 0xf0b888, 0xd99a6a, 0xb07848, 0x8d5a3a, 0x6a4028, 0x4a2c1c, 0xf0e2ff, 0xc8f0d8];
const HAIRS = [0x1a1210, 0x3a2a1a, 0x7a3f1d, 0xc06a2a, 0xe0a030, 0xf2dca0, 0xf4f4f4, 0x2ff3ff, 0xff7ab8, 0x9b6bff];
const SLOTS = [['shirt', 'Top', PALETTE], ['shorts', 'Bottoms', PALETTE], ['hat', 'Hat', PALETTE], ['pom', 'Pom & trim', PALETTE], ['scarf', 'Scarf', PALETTE],
  ['mitten', 'Mittens', PALETTE], ['boot', 'Boots', PALETTE], ['hair', 'Hair', HAIRS], ['skin', 'Skin tone', SKINS]];
let open = null;
export const workshopOpen = () => !!open;

export function openWorkshop(opts = {}) {
  const d = doc(); if (!d) return null;
  if (open) { try { open.close(); } catch (e) {} }
  style(d);
  const data = opts.inPlay && opts.data || loadHeroData();
  let outfit = cleanOutfit(data.outfit);
  let hero = opts.hero || getHero(data.hero) || getHero(DEFAULT_HERO);
  const inPlay = !!opts.inPlay;
  let costumes = []; try { costumes = sliceList('costume', allCostumes().filter((c) => c && c.id), data.costume); } catch (e) {} // legacy library off: no legacy-world costumes
  const frIdx = (f) => { const i = FRANCHISES.findIndex((x) => x.id === f); return i < 0 ? 99 : i; };
  costumes.sort((a, b) => frIdx(a.franchise) - frIdx(b.franchise) || String(a.label).localeCompare(String(b.label)));

  // ---- DOM
  const back = E(d, 'div', 'w7ws'); const pn = E(d, 'div', 'pn'); back.append(pn);
  const hd = E(d, 'div', 'hd'); hd.append(E(d, 'b', null, 'Costume Workshop'), E(d, 'span', null, inPlay ? 'Mix and match, then hit Done' : 'Your look in every level (saved on this device)'));
  const x = E(d, 'button', 'x', '✕'); x.title = 'Close'; hd.append(x);
  const lf = E(d, 'div', 'lf'); const cv = E(d, 'canvas'); cv.width = 600; cv.height = 680; cv.dataset.live = '1';
  const hn = E(d, 'div', 'hn'); lf.append(cv, hn);
  const rt = E(d, 'div'); rt.style.display = 'flex'; rt.style.flexDirection = 'column'; rt.style.minHeight = '0';
  const tabs = E(d, 'div', 'tabs'); const bd = E(d, 'div', 'bd'); bd.style.flex = '1'; rt.append(tabs, bd);
  const ft = E(d, 'div', 'ft');
  pn.append(hd, lf, rt, ft);
  const host = d.getElementById('ui') || d.body; host.appendChild(back); const drawn = mirror(back);

  // ---- preview (own small renderer; disposed on close)
  let renderer = null, scene = null, cam = null, model = null, table = null, raf = 0, yaw = 0.5, spinV = 0.9, drag = null, hopT = 0, lastNow = 0;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(600, 680, false);
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(30, 600 / 680, 0.1, 50); cam.position.set(0, 1.3, 5.6); cam.lookAt(0, 0.95, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9b0, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2.5, 4, 3); scene.add(sun);
    model = new PlayerModel(defaultKit, {});
    table = new THREE.Group();
    const tg = new THREE.CylinderGeometry(0.9, 1, 0.18, 40), tm = new THREE.MeshToonMaterial({ color: 0xff8a3d });
    const top = new THREE.CylinderGeometry(0.86, 0.86, 0.02, 40), topm = new THREE.MeshToonMaterial({ color: 0xffe2b0 });
    const a = new THREE.Mesh(tg, tm); a.position.y = -0.09; const b = new THREE.Mesh(top, topm); b.position.y = 0.005;
    table.add(a, b); table.userData.dispose = () => { tg.dispose(); tm.dispose(); top.dispose(); topm.dispose(); };
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshToonMaterial({ color: [0xffd23f, 0x4d8dff, 0xff4d4d, 0x6cd24a][i % 4] })); const an = (i / 8) * Math.PI * 2; s.position.set(Math.sin(an) * 0.93, -0.09, Math.cos(an) * 0.93); table.add(s); }
    scene.add(table); scene.add(model.root);
  } catch (e) { console.warn('[workshop] preview unavailable', e); renderer = null; }
  const fakeP = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null };
  const applyPreview = () => { if (!model) return; try { model.setHeroLook(hero?.look || null); model.setOutfit(resolveOutfit(outfit)); } catch (e) { console.error(e); } };
  const hop = () => { hopT = 0.5; try { model?.squash(1.3); } catch (e) {} };
  const frame = (now) => {
    if (!open || !renderer) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, lastNow ? (now - lastNow) / 1000 : 1 / 60); lastNow = now;
    if (!drag) yaw += spinV * dt;
    fakeP.yaw = yaw; fakeP.stateTime += dt;
    if (hopT > 0) { hopT -= dt; const k = 1 - hopT / 0.5; fakeP.pos.y = Math.sin(k * Math.PI) * 0.35; fakeP.vel.y = Math.cos(k * Math.PI) * 4; fakeP.state = 'jump'; fakeP.grounded = false; }
    else { fakeP.pos.y = 0; fakeP.vel.y = 0; if (fakeP.state !== 'idle') { fakeP.state = 'idle'; fakeP.grounded = true; model?.squash(0.85); } }
    table.rotation.y = yaw;
    try { model.update(dt, fakeP); renderer.render(scene, cam); } catch (e) { console.error(e); cancelAnimationFrame(raf); }
  };
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw }; cv.setPointerCapture?.(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; });
  const endDrag = () => { if (drag) { drag = null; cv.style.cursor = ''; spinV = 0.5; } };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('dblclick', hop);

  // ---- state helpers
  const changed = (big) => { applyPreview(); if (big) hop(); try { opts.onChange?.(cleanOutfit(outfit)); } catch (e) {} renderTab(); renderHead(); };
  const renderHead = () => {
    hn.textContent = '';
    const pa = PASSIVES[hero?.passive] || PASSIVES.none;
    hn.append(E(d, 'b', null, hero?.name || 'Lad'), E(d, 'small', null, (hero?.title || '') + (outfit.on ? (outfit.preset || outfit.hat || Object.keys(outfit.colors).length ? ' · custom outfit' : '') : ' · hero look')));
    hn.append(d.createElement('br'), E(d, 'i', null, pa.label + ': ' + pa.text));
  };
  const chip = (label, on, onClick, extra) => { const b = E(d, 'button', 'ch' + (on ? ' on' : '')); if (extra) b.append(extra); b.append(d.createTextNode(label)); b.onclick = onClick; return b; };
  const dots = (cols) => { const s = E(d, 'span', 'dots'); for (const c of cols) { const i = E(d, 'i'); i.style.setProperty('--c', hex(c)); s.append(i); } return s; };
  const gl = (fr) => { const f = getFranchise(fr); const s = E(d, 'span', 'gl', f?.glyph || '★'); s.style.setProperty('--c', hex(f?.color ?? 0x8f97b8)); return s; };

  // ---- tabs
  const TABS = [['outfits', 'Outfits'], ['hats', 'Hats'], ['colours', 'Colours'], ['extras', 'Extras']];
  if (!inPlay) TABS.unshift(['heroes', 'Hero']);
  let tab = TABS[0][0];
  const renderTabs = () => { tabs.textContent = ''; for (const [id, l] of TABS) { const b = E(d, 'button', id === tab ? 'on' : '', l); b.onclick = () => { tab = id; renderTabs(); renderTab(); }; tabs.append(b); } };
  const renderTab = () => {
    const top = bd.scrollTop; bd.textContent = '';
    if (tab === 'heroes') {
      bd.append(E(d, 'h4', null, 'Your hero (used in levels that let you choose)'));
      const g = E(d, 'div', 'heroes');
      for (const h of HEROES.filter((x) => x.id === hero?.id || inSlice('hero', x.id))) { // legacy library off: Lad only (the 16 others are legacy-world heroes)
        const b = chip('', hero?.id === h.id, () => { hero = h; data.hero = h.id; saveHeroData({ ...data, outfit }); changed(true); }, gl(h.franchise));
        const t = E(d, 'span'); t.append(E(d, 'b', null, h.name), E(d, 'small', null, PASSIVES[h.passive]?.label || '')); b.append(t); b.title = h.blurb + ' — ' + (PASSIVES[h.passive]?.text || ''); g.append(b);
      }
      bd.append(g, E(d, 'p', 'note', 'Swap heroes in play at Hero Pedestals. A level can also force a starting hero (Level settings › Hero).'));
    } else if (tab === 'outfits') {
      bd.append(E(d, 'h4', null, 'Start from'));
      const g = E(d, 'div', 'grid');
      g.append(chip(`${hero?.name?.split(' ')[0] || 'Hero'}'s own look`, !outfit.preset && !outfit.hat && !Object.keys(outfit.colors).length && outfit.back === undefined, () => { outfit = { ...blankOutfit(), on: true }; changed(true); }, dots([hero?.look?.colors?.shirt ?? LOOK_DEFAULTS.shirt, hero?.look?.colors?.hat ?? LOOK_DEFAULTS.hat])));
      bd.append(g);
      let curFr = null, grid = null;
      for (const c of costumes) {
        if (c.franchise !== curFr) { curFr = c.franchise; bd.append(E(d, 'h4', null, getFranchise(curFr)?.label || 'Toybox')); grid = E(d, 'div', 'grid'); bd.append(grid); }
        grid.append(chip(c.label || c.id, outfit.preset === c.id, () => {
          const col = c.colors || {};
          outfit = { on: true, preset: c.id, colors: { shirt: col.body, hat: col.accent, ...(c.colors?.trim != null ? { scarf: c.colors.trim } : {}) }, ...(typeof c.hat === 'function' ? { hat: 'cos:' + c.id } : {}), ...(typeof c.back === 'function' ? { back: 'cos:' + c.id } : {}) };
          for (const k in outfit.colors) if (outfit.colors[k] == null) delete outfit.colors[k];
          changed(true);
        }, dots([c.colors?.body, c.colors?.accent].filter((v) => v != null))));
      }
      if (!costumes.length) bd.append(E(d, 'p', 'note', 'No costume records loaded.'));
    } else if (tab === 'hats') {
      const cur = outfit.hat;
      bd.append(E(d, 'h4', null, 'Workshop hats'));
      const g = E(d, 'div', 'grid');
      g.append(chip('Hero’s hat', cur === undefined, () => { delete outfit.hat; outfit.preset = undefined; changed(true); }));
      for (const h of HAT_STYLES) g.append(chip(h.label, cur === h.id, () => { outfit.hat = h.id; outfit.preset = undefined; changed(true); }));
      bd.append(g);
      const withHat = costumes.filter((c) => typeof c.hat === 'function');
      if (withHat.length) {
        bd.append(E(d, 'h4', null, 'Costume hats'));
        const g2 = E(d, 'div', 'grid');
        for (const c of withHat) g2.append(chip(c.label, cur === 'cos:' + c.id, () => { outfit.hat = 'cos:' + c.id; outfit.preset = undefined; changed(true); }, gl(c.franchise)));
        bd.append(g2);
      }
    } else if (tab === 'colours') {
      const L = { ...LOOK_DEFAULTS, ...(hero?.look?.colors || {}) };
      for (const [k, label, pal] of SLOTS) {
        const row = E(d, 'div', 'crow'); row.append(E(d, 'label', null, label));
        const sw = E(d, 'div', 'sw'); const cur = outfit.colors[k];
        for (const c of pal) { const b = E(d, 'button', cur === c ? 'on' : ''); b.style.setProperty('--c', hex(c)); b.title = hex(c); b.onclick = () => { outfit.colors[k] = c; outfit.preset = undefined; changed(false); }; sw.append(b); }
        const ci = E(d, 'input'); ci.type = 'color'; ci.value = hex(cur ?? L[k] ?? 0xffffff);
        ci.oninput = () => { outfit.colors[k] = parseInt(ci.value.slice(1), 16); outfit.preset = undefined; applyPreview(); };
        ci.onchange = () => changed(false);
        sw.append(ci);
        const rs = E(d, 'button', 'rs', 'Hero'); rs.title = 'Use the hero’s colour'; rs.onclick = () => { delete outfit.colors[k]; changed(false); };
        row.append(sw, rs); bd.append(row);
      }
      bd.append(E(d, 'p', 'note', 'Tip: drag the turntable to spin your hero, double-click to make them hop.'));
    } else if (tab === 'extras') {
      bd.append(E(d, 'h4', null, 'On your back'));
      const g = E(d, 'div', 'grid'); const cb = outfit.back;
      g.append(chip('Hero’s pick', cb === undefined, () => { delete outfit.back; changed(true); }));
      for (const b of BACK_STYLES) g.append(chip(b.label, cb === b.id, () => { outfit.back = b.id; changed(true); }));
      for (const c of costumes.filter((c) => typeof c.back === 'function')) g.append(chip(c.label, cb === 'cos:' + c.id, () => { outfit.back = 'cos:' + c.id; changed(true); }, gl(c.franchise)));
      bd.append(g);
      bd.append(E(d, 'h4', null, 'Face'));
      const g2 = E(d, 'div', 'grid'); const cf = outfit.face;
      g2.append(chip('Hero’s pick', cf === undefined, () => { delete outfit.face; changed(false); }));
      for (const f of FACE_STYLES) g2.append(chip(f.label, cf === f.id, () => { outfit.face = f.id; changed(false); }));
      bd.append(g2);
      bd.append(E(d, 'h4', null, 'Scarf'));
      const g3 = E(d, 'div', 'grid');
      for (const [v, l] of [[undefined, 'Hero’s pick'], [true, 'Scarf on'], [false, 'No scarf']]) g3.append(chip(l, outfit.scarf === v, () => { if (v === undefined) delete outfit.scarf; else outfit.scarf = v; changed(false); }));
      bd.append(g3);
    }
    bd.scrollTop = top;
  };

  // ---- footer
  const tg = E(d, 'label', 'tg' + (outfit.on ? ' on' : '')); tg.append(E(d, 'i'), d.createTextNode('Wear outfit'));
  tg.onclick = () => { outfit.on = !outfit.on; tg.classList.toggle('on', outfit.on); changed(true); };
  const rnd = E(d, 'button', null, '⚄ Surprise me');
  const pick = (a) => a[(Math.random() * a.length) | 0];
  rnd.onclick = () => {
    outfit = { on: true, hat: pick(HAT_STYLES).id, colors: { shirt: pick(PALETTE), shorts: pick(PALETTE), hat: pick(PALETTE), pom: pick(PALETTE), scarf: pick(PALETTE), mitten: pick(PALETTE), boot: pick(PALETTE) } };
    if (Math.random() < 0.55) outfit.back = pick(BACK_STYLES).id;
    if (Math.random() < 0.45) outfit.face = pick(FACE_STYLES).id;
    tg.classList.add('on'); changed(true);
  };
  const rs = E(d, 'button', null, 'Reset'); rs.onclick = () => { outfit = blankOutfit(); tg.classList.add('on'); changed(true); };
  const done = E(d, 'button', 'go', 'Done');
  ft.append(tg, rnd, rs, done);

  // ---- open / close
  // V1-12: keyboard focus over every control through the shared MenuNav (W/S/A/D or arrows move, Q / Enter / Space pick, E / R tab,
  // Esc / Backspace close; tap = 1 move, hold = 320 ms then every 110 ms); the hero never sees these keys
  const tabStep = (dir) => { const i = TABS.findIndex(([id]) => id === tab); const n = TABS.length; tab = TABS[(i + dir + n) % n][0]; renderTabs(); renderTab(); fnav?.focus(tabs.querySelector('button.on'), false); };
  let fnav = null;
  const onKey = (e) => {
    if (fnav?.onKey(e, true)) e.preventDefault();
    e.stopPropagation(); e.stopImmediatePropagation?.();
  };
  const onKeyUp = (e) => { fnav?.onKey(e, false); e.stopPropagation(); e.stopImmediatePropagation?.(); };
  globalThis.addEventListener?.('keydown', onKey, true); globalThis.addEventListener?.('keyup', onKeyUp, true);
  // F2: a modal of src/input/uiStack.js (through domNav below): pointer free + cursor, world waits in play, Esc closes it (never the
  // pause menu), the pointer comes back by itself when it closes
  function close() {
    if (!open) return; open = null;
    cancelAnimationFrame(raf); try { fnav?.stop(); } catch (e) {} fnav = null;
    globalThis.removeEventListener?.('keydown', onKey, true); globalThis.removeEventListener?.('keyup', onKeyUp, true);
    const fin = cleanOutfit(outfit);
    if (!inPlay) saveHeroData({ ...data, hero: data.hero, outfit: fin });
    try { model?.dispose(); } catch (e) {}
    try { table?.traverse((o) => { if (o.isMesh && o.parent === table && o.geometry?.parameters?.radius === 0.05) { o.geometry.dispose(); o.material.dispose(); } }); table?.userData.dispose?.(); } catch (e) {}
    try { renderer?.dispose(); renderer?.forceContextLoss?.(); } catch (e) {}
    drawn.stop(); back.remove();
    try { opts.onClose?.(fin); } catch (e) { console.error(e); }
  }
  x.onclick = () => close(); done.onclick = () => close();
  back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  back.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  open = { close };
  applyPreview(); renderTabs(); renderTab(); renderHead();
  fnav = domNav(back, { id: 'workshop', pause: inPlay, selector: '.pn button, .pn label.tg, .pn input[type=color]', onBack: () => close(), onTab: tabStep, start: () => tabs.querySelector('button.on') });
  const hintEl = E(d, 'span', 'kh'); hintEl.innerHTML = hintHTML([[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'pick'], [['tabPrev', 'tabNext'], 'tab'], ['back', 'done']]); lf.append(hintEl);
  if (renderer) raf = requestAnimationFrame(frame);
  return open;
}
registerPanelOpener('workshop', openWorkshop); // V1-12: dev/qa/menu.nav.mjs opens it in the browser
