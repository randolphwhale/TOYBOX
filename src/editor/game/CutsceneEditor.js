import { availableSongs,chooseLocal,shelfOptions } from '../SongShelf.js';
import { Batch } from '../History.js';
import { levelSongs,cueTimes } from '../../audio/songFile.js';
// V2-09 Story: the cutscene editor (editor_ux.md 13, PLAN3 3.7). Registers the 'cutscene' panel (bottom drawer, widened to the
// whole view while open) through src/editor/panels/registry.js.
//   Top bar: pick / rename / delete a cutscene, + New (Empty, Level fly-by, Boss entrance, Door reveal, Ending), ▶ Preview,
//            "Add shot here" (K: the current editor view becomes a camera shot).
//   Timeline: ruler (click / drag to scrub: the 3D view shows that moment), Camera row (shot blocks: striped = transition, solid =
//            hold; drag the right edge = hold, the stripe edge = transition), one row per actor (keys; drag to retime), Captions,
//            Signals, Sound and Screen rows (drag to retime, right edge = length). "+" on a row adds at the playhead.
//   Inspector (right): the selected shot / key / item, or the cutscene's settings (when it plays, skippable, freezes, once ...).
//   Shots: transition cut / glide / arc / push, move still / dolly / push / pull / pan / crane / orbit / follow, look-at target
//          (tracks an actor while it moves), FOV, shake, "Use this view". Selecting a shot flies the editor camera to it.
//   Actor keys: walk / run / move draw their path in the level with the shared path widget (tools/pathWidget.js), jump / teleport /
//          face pick a spot, emote, appear, vanish.
//   Preview: drives the editor camera with systems/director.js sampleCamera, moves the actors' models with actorPose and draws
//          letterbox, captions, titles and fades over the view; everything snaps back when the preview ends.
// Data: level.ext.cutscenes[name] (format in systems/director.js). Every edit is one undo step (drags apply live, commit on release).
// API: openCutsceneEditor(ed, name?, {create}), CUT_PRESETS, makePreset(ed, kind); globalThis.__tbCutsceneEditor = {open}.
import * as THREE from 'three';
import { registerPanel } from '../panels/registry.js';
import { h, isTyping } from '../dom.js';
import { icon } from '../icons.js';
const ico = (n, s = 14) => h('span', { class: 'dg-ico', html: icon(n, s) });
import { partGroups } from '../../core/LevelStore.js';
import { normalizeCutscene, sampleCamera, actorPose, SHOT_TRANS, SHOT_MOVES, SCREEN_FX, EASE_NAMES } from '../../systems/director.js';
import { EMOTE_KINDS } from '../../systems/npc.js';
import { PathWidget } from '../tools/pathWidget.js';
import { SetExtEntries, uniqueName, speakersOf, ensureStoryCss, openPop, closePop } from './DialogueEditor.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const fill = (el, ...kids) => { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); return el; };
const clone = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
const r2 = (v) => Math.round(v * 100) / 100;
const r1 = (v) => Math.round(v * 10) / 10;
const v3a = (v) => [r2(v.x), r2(v.y), r2(v.z)];
const fmtT = (t) => (t < 10 ? t.toFixed(1) : t.toFixed(0)) + 's';
const ROW_KINDS = ['words', 'signal', 'sound', 'screen'];
const ROW_LABEL = { camera: 'Camera', words: 'Captions', signal: 'Signals', sound: 'Sound', screen: 'Screen' };
const ROW_ICON = { camera: 'camera', words: 'info', signal: 'link', sound: 'music', screen: 'sun', actor: 'characters' };
const MOVE_LABEL = { still: 'Still', dolly: 'Dolly', push: 'Push in', pull: 'Pull out', pan: 'Pan', crane: 'Crane up', orbit: 'Orbit', follow: 'Follow' };
const TRANS_LABEL = { cut: 'Cut', glide: 'Glide', arc: 'Swing', push: 'Push' };
const DO_LABEL = { walk: 'Walk', run: 'Run', move: 'Glide', jump: 'Jump', teleport: 'Pop to', face: 'Turn', emote: 'Emote', appear: 'Appear', vanish: 'Vanish' };
const FX_LABEL = { fadeOut: 'Fade out', fadeIn: 'Fade in', flash: 'Flash', shake: 'Shake', letterboxOn: 'Bars on', letterboxOff: 'Bars off', title: 'Title card' };

// ------------------------------------------------------------------ data helpers
const allCs = (ed) => ed.store.getExt().cutscenes || {};
// an editable copy in tracks form (legacy shot arrays / {shots} become a camera track)
export function rawCutscene(cs) {
  let d = Array.isArray(cs) ? { tracks: [{ kind: 'camera', shots: clone(cs) }] } : isObj(cs) ? clone(cs) : { tracks: [] };
  if (!Array.isArray(d.tracks)) { d.tracks = []; if (Array.isArray(d.shots)) d.tracks.push({ kind: 'camera', shots: d.shots }); }
  delete d.shots; d.opts = isObj(d.opts) ? d.opts : {};
  return d;
}
const trackOf = (d, kind, make = true) => { let t = d.tracks.find((x) => x && x.kind === kind); if (!t && make) { t = kind === 'camera' ? { kind, shots: [] } : { kind, items: [] }; d.tracks.push(t); } return t; };
const itemsOf = (d, kind) => (kind === 'camera' ? trackOf(d, 'camera', false)?.shots : trackOf(d, kind, false)?.items) || [];
const actorTracks = (d) => d.tracks.filter((t) => t && t.kind === 'actor');

// ------------------------------------------------------------------ presets
export const CUT_PRESETS = [
  ['empty', 'Empty', 'Start from nothing: fly the camera and press K'],
  ['flyby', 'Level fly-by', 'A sweeping look over the whole level that lands on the hero'],
  ['boss', 'Boss entrance', 'Push in on the boss with a shake and a title card'],
  ['door', 'Door reveal', 'Cut to a door or gate, send a signal that opens it, swing back'],
  ['ending', 'Ending', 'The camera cranes up, the screen fades and "The End" appears'],
];
function levelBox(ed) { const ids = ed.store.parts.map((p) => p.id); const b = ed.scene3d.boxOf(ids); if (!b || b.isEmpty()) return new THREE.Box3(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 4, 10)); return b; }
function startPos(ed) { const s = ed.store.parts.find((p) => p.type === 'start'); return s ? new THREE.Vector3(...s.pos) : ed.cam.target.clone(); }
const defOf = (ed, p) => ed.def?.(p.type) || ed.registry?.getDef?.(p.type);
const partName = (ed, p) => String(p.props?.name || '').trim();
function findPart(ed, test) { const sel = ed.selectedParts?.() || []; for (const p of sel) if (test(p, defOf(ed, p))) return p; return ed.store.parts.find((p) => test(p, defOf(ed, p))) || null; }
export function makePreset(ed, kind) {
  const lvl = ed.store.getLevel(); const B = levelBox(ed), c = B.getCenter(new THREE.Vector3()), size = B.getSize(new THREE.Vector3());
  const st = startPos(ed); const R = Math.max(10, Math.max(size.x, size.z) * 0.62);
  const look = (p) => [r2(p.x), r2(p.y + 1), r2(p.z)];
  if (kind === 'flyby') {
    return { title: '', opts: { start: 'levelStart', skippable: true },
      tracks: [{ kind: 'camera', shots: [
        { trans: 'cut', pos: [r2(c.x - R), r2(B.max.y + R * 0.55), r2(c.z + R)], look: [r2(c.x), r2(c.y), r2(c.z)], hold: 3.2, move: 'orbit', orbit: { deg: true, from: 0, to: 70 } },
        { trans: 'arc', dur: 2.2, hold: 0.8, ease: 'inOut', pos: [r2(st.x), r2(st.y + 3.2), r2(st.z + 7)], look: look(st), target: '@hero', move: 'push', amount: 0.15 },
      ] },
      { kind: 'screen', items: [{ at: 0, fx: 'fadeIn', dur: 0.8 }, { at: 0.5, fx: 'title', text: String(lvl.name || 'Here we go!'), dur: 2.4 }] }] };
  }
  if (kind === 'boss') {
    const boss = findPart(ed, (p, d) => !!(d?.boss || (d?.tags || []).includes('boss') || (d?.tags || []).includes('miniboss')));
    const bp = boss ? new THREE.Vector3(...boss.pos) : ed.cam.target.clone(); const bn = boss ? partName(ed, boss) || String(defOf(ed, boss)?.label || 'Boss').replace(/\s*\((mini-?boss|boss)\)\s*/i, '') : 'The Boss';
    const tgt = boss ? (partName(ed, boss) || boss.type) : '';
    return { opts: { start: 'rule', skippable: true, once: true },
      tracks: [{ kind: 'camera', shots: [
        { trans: 'cut', pos: [r2(bp.x + 9), r2(bp.y + 3), r2(bp.z + 11)], look: look(bp), target: tgt || undefined, hold: 1.2, move: 'orbit', orbit: { deg: true, from: 0, to: -25 } },
        { trans: 'push', dur: 0.9, hold: 1.8, ease: 'out', pos: [r2(bp.x + 2.4), r2(bp.y + 1.8), r2(bp.z + 4.2)], look: look(bp), target: tgt || undefined, shake: 0.35, fov: 48 },
      ] },
      { kind: 'screen', items: [{ at: 1.6, fx: 'flash', dur: 0.3 }, { at: 1.8, fx: 'title', text: bn, sub: 'Boss', dur: 2.2 }] }] };
  }
  if (kind === 'door') {
    const door = findPart(ed, (p, d) => /door|gate|portcullis|bridge/i.test(p.type + ' ' + (d?.label || '')));
    const dp = door ? new THREE.Vector3(...door.pos) : ed.cam.target.clone();
    return { opts: { start: 'rule', skippable: true },
      tracks: [{ kind: 'camera', shots: [
        { trans: 'cut', pos: [r2(dp.x + 3), r2(dp.y + 3.5), r2(dp.z + 9)], look: look(dp), hold: 2.2, move: 'push', amount: 0.25 },
        { trans: 'arc', dur: 1.6, hold: 0.4, pos: [r2(st.x), r2(st.y + 3.2), r2(st.z + 7)], look: look(st), target: '@hero' },
      ] },
      { kind: 'signal', items: [{ at: 0.9, channel: 'door', pulse: false }] },
      { kind: 'words', items: [{ at: 1, text: 'Something opened!', dur: 1.6 }] }] };
  }
  if (kind === 'ending') {
    return { opts: { start: 'rule', skippable: false, freezeEnemies: true },
      tracks: [{ kind: 'camera', shots: [
        { trans: 'glide', dur: 1.4, hold: 4.6, pos: [r2(st.x + 4), r2(st.y + 2.2), r2(st.z + 6)], look: look(st), target: '@hero', move: 'crane', amount: 7 },
      ] },
      { kind: 'screen', items: [{ at: 3.6, fx: 'fadeOut', dur: 1.4 }, { at: 4.8, fx: 'title', text: 'The End', sub: 'Thanks for playing', dur: 2.6, color: '#ffd23f' }] }] };
  }
  return { opts: { start: 'rule', skippable: true }, tracks: [{ kind: 'camera', shots: [] }] };
}

// ------------------------------------------------------------------ styles
const CSS = `
.tb-editor.cs-wide .tb-pdock-bottom{left:calc(var(--gap,10px) * 2 + var(--rail-w,52px));right:calc(var(--gap,10px) * 2)}
.tb-editor.cs-wide .tb-pdock-bottom.open{height:max(var(--dh,34vh),318px)}
.cs{display:flex;flex-direction:column;gap:6px;height:100%;min-height:0;font:600 13px var(--font);color:var(--ink)}
.cs-bar{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;min-width:0}
.cs-bar select,.cs-bar input{height:30px;border-radius:10px;border:0;background:var(--soft);padding:0 10px;font:800 13px var(--font);color:var(--ink);min-width:0}
.cs-bar .cs-t{font:900 12px var(--font);color:var(--ink2);min-width:74px;text-align:center;font-variant-numeric:tabular-nums}
.cs-bar .dg-btn.rec{background:#ffeceb;color:#d43c3c}.cs-bar .dg-btn.rec:hover{background:#ffdcda}
.cs-bar .dg-btn.play{background:var(--blue);color:#fff;min-width:96px;justify-content:center}.cs-bar .dg-btn.play:hover{background:var(--blue2);color:#fff}
.cs-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:8px}
.cs-tl{position:relative;min-height:0;overflow:auto;background:var(--soft);border-radius:12px;outline:none}
.cs-tl:focus-visible{box-shadow:0 0 0 2px var(--blue) inset}
.cs-grid{position:relative;display:grid;grid-template-columns:118px 1fr;min-width:100%}
.cs-hd{position:sticky;left:0;z-index:3;background:var(--soft);display:flex;align-items:center;gap:5px;padding:0 6px 0 8px;font:800 11.5px var(--font);color:var(--ink2);border-bottom:1px solid rgba(0,0,0,.05);min-width:0}
.cs-hd span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-hd svg{width:14px;height:14px;flex:none;opacity:.7}
.cs-hd button{border:0;width:20px;height:20px;border-radius:6px;background:#fff;color:var(--ink2);font:900 13px var(--font);cursor:pointer;display:grid;place-items:center;padding:0;flex:none}
.cs-hd button:hover{color:var(--blue);box-shadow:0 0 0 2px var(--blue) inset}
.cs-hd select{height:22px;border:0;border-radius:6px;background:#fff;font:800 11px var(--font);color:var(--ink);max-width:66px;padding:0 2px}
.cs-row{position:relative;height:30px;border-bottom:1px solid rgba(0,0,0,.05)}
.cs-row.cam{height:40px}
.cs-ruler{position:sticky;top:0;z-index:4;height:22px;background:#eef1f8;cursor:ew-resize;border-bottom:1px solid rgba(0,0,0,.07)}
.cs-ruler i{position:absolute;top:12px;width:1px;height:10px;background:rgba(40,50,80,.25)}
.cs-ruler i.mj{top:7px;height:15px}
.cs-ruler b{position:absolute;top:2px;font:800 9.5px var(--font);color:var(--ink3);transform:translateX(3px);pointer-events:none}
.cs-corner{position:sticky;top:0;left:0;z-index:5;background:#eef1f8;height:22px;border-bottom:1px solid rgba(0,0,0,.07);display:flex;align-items:center;padding-left:8px;font:900 10px var(--font);color:var(--ink3);letter-spacing:.4px;text-transform:uppercase}
.cs-ph{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#ff5a4e;z-index:2;pointer-events:none}
.cs-ph::before{content:'';position:absolute;top:0;left:-5px;border:6px solid transparent;border-top:8px solid #ff5a4e}
.cs-end{position:absolute;top:22px;bottom:0;background:repeating-linear-gradient(135deg,rgba(0,0,0,.035) 0 6px,transparent 6px 12px);pointer-events:none}
.cs-blk{position:absolute;top:4px;bottom:4px;border-radius:8px;background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.1),0 0 0 1px rgba(0,0,0,.06) inset;display:flex;align-items:center;overflow:hidden;cursor:grab;font:800 11px var(--font);color:var(--ink);white-space:nowrap;user-select:none;touch-action:none}
.cs-blk:hover{box-shadow:0 0 0 2px var(--line) inset,0 1px 0 rgba(0,0,0,.1)}
.cs-blk.on{box-shadow:0 0 0 2px var(--blue) inset,0 2px 6px rgba(42,90,255,.25);z-index:1}
.cs-blk .lb{padding:0 7px;overflow:hidden;text-overflow:ellipsis;position:relative;z-index:1;pointer-events:none;display:flex;align-items:center;gap:4px}
.cs-blk .lb small{font:700 10px var(--font);color:var(--ink3)}
.cs-blk .tr{position:absolute;left:0;top:0;bottom:0;background:repeating-linear-gradient(135deg,var(--bc,#4d8dff) 0 5px,color-mix(in srgb,var(--bc,#4d8dff) 70%,#fff) 5px 10px);opacity:.38}
.cs-blk .hd{position:absolute;left:0;top:0;bottom:0;background:var(--bc,#4d8dff);opacity:.2}
.cs-blk .eg{position:absolute;top:0;bottom:0;width:8px;cursor:ew-resize;z-index:2}
.cs-blk .eg:hover,.cs-blk .eg.act{background:rgba(42,90,255,.25)}
.cs-blk .eg.r{right:0}.cs-blk .eg.m{margin-left:-4px}
.cs-blk.cam{--bc:#4d8dff}.cs-blk.act{--bc:#16a99c}.cs-blk.words{--bc:#8a6bff}.cs-blk.screen{--bc:#ff8a3d}
.cs-blk.act .hd,.cs-blk.words .hd,.cs-blk.screen .hd{opacity:.16;width:100%}
.cs-blk.act::before,.cs-blk.words::before,.cs-blk.screen::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--bc)}
.cs-dia{position:absolute;top:6px;width:18px;height:18px;margin-left:-9px;cursor:grab;touch-action:none;z-index:1}
.cs-dia::before{content:'';position:absolute;inset:3px;transform:rotate(45deg);border-radius:3px;background:var(--dc,#e0a400);box-shadow:0 0 0 2px #fff}
.cs-dia.on::before{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--blue)}
.cs-dia.snd{--dc:#2bb673}
.cs-dia em{position:absolute;left:16px;top:1px;font:800 10.5px var(--font);font-style:normal;color:var(--ink2);white-space:nowrap;pointer-events:none}
.cs-empty{position:absolute;left:10px;top:50%;transform:translateY(-50%);font:700 11.5px var(--font);color:var(--ink3);pointer-events:none;white-space:nowrap}
.cs-ins{min-height:0;overflow:auto;background:#fff;border-radius:12px;box-shadow:0 0 0 1px rgba(0,0,0,.06) inset;padding:10px;display:flex;flex-direction:column;gap:7px}
.cs-ins h4{margin:0;font:900 12px var(--font);color:var(--ink);display:flex;align-items:center;gap:6px}
.cs-ins h4 .sp{flex:1}
.cs-ins label.f{display:grid;grid-template-columns:86px 1fr;align-items:center;gap:6px;font:800 11px var(--font);color:var(--ink3)}
.cs-ins input[type=text],.cs-ins input[type=number],.cs-ins select,.cs-ins textarea{height:28px;border:0;border-radius:8px;background:var(--soft);padding:0 8px;font:800 12.5px var(--font);color:var(--ink);min-width:0;width:100%;box-sizing:border-box}
.cs-ins textarea{height:auto;min-height:48px;padding:6px 8px;resize:vertical;font-weight:700;line-height:1.35}
.cs-ins input[type=range]{width:100%}
.cs-ins .chk{display:flex;align-items:center;gap:7px;font:800 12px var(--font);color:var(--ink2);cursor:pointer}
.cs-ins .row{display:flex;gap:6px;flex-wrap:wrap}
.cs-ins .row .dg-btn{height:28px;font-size:12px;padding:0 9px}
.cs-ins .hint{font:600 11.5px var(--font);color:var(--ink3);line-height:1.35}
.cs-ins .dg-seg{flex-wrap:wrap}.cs-ins .dg-seg .dg-btn{height:24px;font-size:11.5px;padding:0 8px}
.cs-pv{position:fixed;pointer-events:none;z-index:4;overflow:hidden}
.cs-pv .frm{position:absolute;overflow:hidden;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.9),0 0 0 4000px rgba(14,18,32,.62)}
.tb-editor.cs-pv-on .tb-palette,.tb-editor.cs-pv-on .tb-props,.tb-editor.cs-pv-on .tb-minimap,.tb-editor.cs-pv-on .tb-gizmobar,.tb-editor.cs-pv-on .tb-viewhint,.tb-editor.cs-pv-on .tb-core-pill,.tb-editor.cs-pv-on .tb-toolmodes{opacity:0;pointer-events:none;transition:opacity .2s}
.cs-pv .bar{position:absolute;left:0;right:0;height:11%;background:#05060a;transition:transform .35s}
.cs-pv .bar.t{top:0;transform:translateY(-100%)}.cs-pv .bar.b{bottom:0;transform:translateY(100%)}
.cs-pv.lb .bar{transform:none}
.cs-pv .fade{position:absolute;inset:0;background:#000;opacity:0}
.cs-pv .cap{position:absolute;left:50%;bottom:calc(11% + .6em);transform:translateX(-50%);max-width:80%;text-align:center;font:800 1em var(--font);color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 14px rgba(0,0,0,.5);opacity:0;transition:opacity .2s}
.cs-pv .cap.on{opacity:1}.cs-pv .cap b{display:block;font:900 .68em var(--font);letter-spacing:.6px;text-transform:uppercase;color:#ffd23f;margin-bottom:3px}
.cs-pv .ttl{position:absolute;left:0;right:0;top:34%;text-align:center;color:#fff;font:900 2.3em var(--font);letter-spacing:1px;text-shadow:0 3px 0 rgba(0,0,0,.4),0 0 24px rgba(0,0,0,.45);opacity:0;transition:opacity .25s,transform .25s;transform:scale(.96)}
.cs-pv .ttl.on{opacity:1;transform:none}.cs-pv .ttl small{display:block;font:800 .36em var(--font);letter-spacing:2px;text-transform:uppercase;opacity:.85;margin-top:4px}
.cs-pv .tag{position:absolute;left:10px;top:calc(11% + 8px);font:900 10px var(--font);letter-spacing:.6px;color:#fff;background:rgba(255,90,78,.92);padding:4px 9px;border-radius:999px;text-transform:uppercase}
.cs-pv .sig{position:absolute;right:10px;top:calc(11% + 8px);font:800 11px var(--font);color:#fff;background:rgba(0,0,0,.55);padding:4px 10px;border-radius:999px;opacity:0;transition:opacity .2s}
.cs-pv .sig.on{opacity:1}
.cs-none{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:100%;text-align:center;color:var(--ink3);font:700 12.5px var(--font)}
.cs-none b{font:900 15px var(--font);color:var(--ink)}
.cs-none .row{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
`;
function ensureCss() { ensureStoryCss(); if (document.getElementById('cs-css')) return; const s = document.createElement('style'); s.id = 'cs-css'; s.textContent = CSS; document.head.appendChild(s); }

// ------------------------------------------------------------------ state
const S = { ed: null, name: null, sel: null, t: 0, playing: false, preview: false, pv: null, drag: null, widget: null, wkey: '', pick: null, applying: false, view: null, liveBefore: null, endT: 0, posed: new Map() };
const cur = () => (S.name && allCs(S.ed)[S.name] !== undefined ? rawCutscene(allCs(S.ed)[S.name]) : null);
function commitCs(label, d, before, songUpdate) {
  const ed = S.ed; const name = S.name; if (!name) return;
  S.applying = true;
  try {
    const scene=new SetExtEntries('cutscenes', { [name]: before ?? allCs(ed)[name] }, { [name]: d }, label);
    ed.history.push(songUpdate?new Batch([songUpdate,scene],label):scene,true);
  } finally { S.applying = false; }
  ed.autosave?.schedule?.(); render();
}
function edit(label, fn) { const d = cur(); if (!d) return; const before = clone(allCs(S.ed)[S.name]); fn(d); commitCs(label, d, before); }
// live (during drags): apply without history; finish with endLive
function live(d) { if (!S.liveBefore) S.liveBefore = clone(allCs(S.ed)[S.name]); S.applying = true; try { S.ed.store.setExt({ cutscenes: { ...allCs(S.ed), [S.name]: d } }); } finally { S.applying = false; } }
function endLive(label) { const b = S.liveBefore; S.liveBefore = null; if (!b) return; const d = clone(allCs(S.ed)[S.name]); S.applying = true; try { S.ed.history.push(new SetExtEntries('cutscenes', { [S.name]: b }, { [S.name]: d }, label), false); } finally { S.applying = false; } S.ed.autosave?.schedule?.(); render(); }
function selItem(d) {
  const s = S.sel; if (!s || !d) return null;
  if (s.k === 'shot') return itemsOf(d, 'camera')[s.i] || null;
  if (s.k === 'key') return actorTracks(d)[s.tr]?.keys?.[s.i] || null;
  if (s.k === 'track') return actorTracks(d)[s.tr] || null;
  return itemsOf(d, s.k)[s.i] || null;
}

// ------------------------------------------------------------------ targets (actors / look-at) in the editor
function targetNames(ed) {
  const out = new Set(); const groups = new Set();
  for (const p of ed.store.parts) { const n = partName(ed, p); if (n) out.add(n); for (const g of partGroups(p) || []) groups.add(g); }
  return { names: [...out].sort(), groups: [...groups].filter((g) => !out.has(g)).sort() };
}
function partsFor(ed, name) {
  const s = String(name ?? '').trim(); if (!s) return [];
  if (s === '@hero' || s === 'hero') { const st = ed.store.parts.find((p) => p.type === 'start'); return st ? [st] : []; }
  const ls = s.toLowerCase();
  const byName = ed.store.parts.filter((p) => partName(ed, p).toLowerCase() === ls);
  if (byName.length) return byName;
  const byGroup = ed.store.parts.filter((p) => (partGroups(p) || []).includes(s)); if (byGroup.length) return byGroup;
  return ed.store.parts.filter((p) => p.type === s);
}
function pointOf(ed, name, out = new THREE.Vector3()) {
  const key = String(name ?? '').trim(); if (!key) return null;
  const posed = S.posed.get(key); if (posed) return out.set(posed[0], posed[1] + 1.1, posed[2]);
  const p = partsFor(ed, key)[0]; if (!p) return null;
  const sz = ed.scene3d.sizeOf?.(p) || [1, 1.6, 1]; return out.set(p.pos[0], p.pos[1] + (key === '@hero' ? 1.1 : Math.min(2.4, sz[1] * 0.65)), p.pos[2]);
}
function targetSelect(ed, value, onPick, { none = 'Nothing (fixed point)', hero = true } = {}) {
  const { names, groups } = targetNames(ed);
  const v = String(value ?? '');
  const opts = [h('option', { value: '', selected: !v }, none)];
  if (hero) opts.push(h('option', { value: '@hero', selected: v === '@hero' }, 'The hero'));
  if (names.length) opts.push(h('optgroup', { label: 'Named parts' }, names.map((n) => h('option', { value: n, selected: v === n }, n))));
  if (groups.length) opts.push(h('optgroup', { label: 'Groups' }, groups.map((n) => h('option', { value: n, selected: v === n }, n))));
  if (v && v !== '@hero' && !names.includes(v) && !groups.includes(v)) opts.push(h('option', { value: v, selected: true }, v + ' (missing)'));
  return h('select', { onchange: (e) => onPick(e.target.value) }, opts);
}
const targetLabel = (t) => (t === '@hero' || t === 'hero' ? 'Hero' : String(t || '?'));

// ------------------------------------------------------------------ camera helpers
function viewShot(ed) {
  const c = ed.camera; return { pos: v3a(c.position), look: v3a(ed.cam.target), fov: Math.round(c.fov || 60) };
}
function flyToShot(ed, s) {
  if (!s?.pos) return;
  const pos = new THREE.Vector3(...s.pos); const look = pointOf(ed, s.target) || (Array.isArray(s.look) ? new THREE.Vector3(...s.look) : null); if (!look) return;
  const d = pos.clone().sub(look); const dist = Math.max(3, d.length());
  const cam = ed.cam; cam.goalTarget.copy(look); cam.goalDist = dist; cam.goalPitch = Math.max(0.08, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, d.y / dist)))));
  let yaw = Math.atan2(d.x, d.z); while (yaw - cam.yaw > Math.PI) yaw -= Math.PI * 2; while (yaw - cam.yaw < -Math.PI) yaw += Math.PI * 2; cam.goalYaw = yaw; cam.flyT = 0.7;
}
function addShotHere() {
  const ed = S.ed; if (!S.name) { createCutscene('empty'); }
  const d = cur(); if (!d) return;
  const shots = trackOf(d, 'camera').shots; const sh = { ...viewShot(ed), trans: shots.length ? 'glide' : 'cut', dur: shots.length ? 1.5 : 0, hold: 1.5, move: 'still' };
  // insert after the shot under the playhead
  const C = normalizeCutscene(d); let at = shots.length;
  if (C.shots.length && S.t < C.camLength - 0.01) { let i = 0; while (i < C.shots.length - 1 && S.t >= C.shots[i].t1) i++; at = i + 1; }
  shots.splice(at, 0, sh);
  S.sel = { k: 'shot', i: at };
  const C2 = normalizeCutscene(d); S.t = C2.shots[at] ? C2.shots[at].t0 + C2.shots[at].dur : S.t;
  commitCs('Add camera shot', d);
  toast('Shot ' + (at + 1) + ' added from this view', 'good');
}
const toast = (t, k = '', ms = 1500) => { try { S.ed.ui?.toast?.(t, k, ms); } catch (e) {} };

// ------------------------------------------------------------------ create / rename / delete
function createCutscene(kind) {
  const ed = S.ed; const label = CUT_PRESETS.find((p) => p[0] === kind)?.[1] || 'Cutscene';
  const name = uniqueName(allCs(ed), kind === 'empty' ? 'Cutscene' : label);
  const d = makePreset(ed, kind);
  S.applying = true; try { ed.history.push(new SetExtEntries('cutscenes', { [name]: undefined }, { [name]: d }, 'New cutscene'), true); } finally { S.applying = false; }
  ed.autosave?.schedule?.();
  S.name = name; S.sel = null; S.t = 0; render();
  if (kind !== 'empty') { const sh = d.tracks[0]?.shots?.[0]; if (sh) flyToShot(ed, sh); }
  return name;
}
function renameCutscene(from, to) {
  const ed = S.ed; to = String(to || '').trim(); if (!to || to === from) return false;
  if (allCs(ed)[to] !== undefined) { toast('There is already a cutscene called “' + to + '”', 'info'); return false; }
  const v = allCs(ed)[from];
  S.applying = true; try { ed.history.push(new SetExtEntries('cutscenes', { [from]: v, [to]: undefined }, { [from]: undefined, [to]: v }, 'Rename cutscene'), true); } finally { S.applying = false; }
  ed.autosave?.schedule?.(); S.name = to; render(); toast('Renamed. Rules that play “' + from + '” need the new name.', 'info', 2400); return true;
}
function deleteCutscene(name) {
  const ed = S.ed; const v = allCs(ed)[name]; if (v === undefined) return;
  stopPreview(); disposeWidget();
  S.applying = true; try { ed.history.push(new SetExtEntries('cutscenes', { [name]: v }, { [name]: undefined }, 'Delete cutscene'), true); } finally { S.applying = false; }
  ed.autosave?.schedule?.(); S.name = Object.keys(allCs(ed))[0] || null; S.sel = null; render(); toast('Cutscene deleted (Undo brings it back)', '', 1800);
}

// ------------------------------------------------------------------ preview
function ensureOverlay() {
  if (S.pv) return S.pv;
  const frm = h('div', { class: 'frm' }, h('div', { class: 'fade' }), h('div', { class: 'bar t' }), h('div', { class: 'bar b' }), h('div', { class: 'ttl' }), h('div', { class: 'cap' }), h('div', { class: 'sig' }), h('div', { class: 'tag' }, 'Preview'));
  const el = h('div', { class: 'cs-pv' }, frm);
  document.body.append(el); S.pv = { el, frm, fade: el.querySelector('.fade'), ttl: el.querySelector('.ttl'), cap: el.querySelector('.cap'), sig: el.querySelector('.sig'), capKey: '', ttlKey: '', sigKey: '' };
  return S.pv;
}
function startPreview() {
  const ed = S.ed; if (S.preview) return;
  disposeWidget(); S.preview = true;
  const c = ed.camera; S.start = { pos: c.position.clone(), look: ed.cam.target.clone(), fov: c.fov || 60 }; S.fov0 = c.fov || 60;
  S.touched = new Map(); ensureOverlay().el.style.display = ''; S.aspect0 = c.aspect; S.lastNow = performance.now();
  document.querySelector('.tb-editor')?.classList.add('cs-pv-on');
}
// the cinematic frame: 16:9, as big as fits between the top bar and the drawer; the camera's view offset puts the shot in it
function frameRect(ed) {
  const r = ed.canvas.getBoundingClientRect();
  const tb = document.querySelector('.tb-topbar'); const top = Math.max(r.top, (tb ? tb.getBoundingClientRect().bottom : r.top) + 10);
  const dock = document.querySelector('.tb-pdock-bottom.open'); const bot = Math.min(r.bottom, dock ? dock.getBoundingClientRect().top - 12 : r.bottom - 10);
  const hv = Math.max(120, bot - top); const fw = Math.min(r.width - 24, (hv * 16) / 9); const fh = (fw * 9) / 16;
  return { r, x: r.left + (r.width - fw) / 2, y: top + (hv - fh) / 2, w: fw, h: fh };
}
function stopPreview() {
  if (!S.preview) return; const ed = S.ed; S.preview = false; S.playing = false; S.endT = 0;
  for (const [id, e] of S.touched || []) { const p = ed.store.get(id); if (p && e.holder) { ed.scene3d.applyXform(e.holder, p); e.holder.visible = true; e.holder.updateMatrix?.(); } }
  S.touched = new Map(); S.posed.clear();
  const c = ed.camera; c.clearViewOffset?.(); if (S.aspect0) c.aspect = S.aspect0; if (S.fov0) c.fov = S.fov0; c.updateProjectionMatrix();
  ed.cam.apply(); if (S.pv) S.pv.el.style.display = 'none';
  document.querySelector('.tb-editor')?.classList.remove('cs-pv-on');
  syncWidget(); syncBar();
}
function togglePlay() {
  const d = cur(); if (!d) return; const C = normalizeCutscene(d);
  if (S.playing) { S.playing = false; syncBar(); return; }
  if (!C.length) { toast('Add a shot first: fly the camera where you want it and press K', 'info', 2200); return; }
  if (S.t >= C.length - 0.05) S.t = 0;
  startPreview(); S.playing = true; S.endT = 0; S.lastNow = performance.now(); syncBar();
}
let _cache = { json: '', C: null };
function compiled(d) { const j = JSON.stringify(d); if (j !== _cache.json) _cache = { json: j, C: normalizeCutscene(d) }; return _cache.C; }
const _sample = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60, idx: -1, k: 1 };
function applyPreview(d) {
  const ed = S.ed; const C = compiled(d); const t = S.t;
  // actors first (the camera may track them)
  S.posed.clear();
  for (const tr of C.actors) {
    for (const p of partsFor(ed, tr.target)) {
      const e = ed.scene3d.entries.get(p.id); if (!e?.holder) continue;
      if (!S.touched.has(p.id)) { ed.scene3d.applyXform(e.holder, p); S.touched.set(p.id, { holder: e.holder, yaw: e.holder.rotation.y }); }
      const base = { pos: p.pos, yaw: S.touched.get(p.id).yaw };
      const pose = actorPose(tr.keys, t, base);
      e.holder.position.set(pose.pos[0], pose.pos[1], pose.pos[2]); e.holder.rotation.y = pose.yaw; e.holder.visible = pose.visible; e.holder.updateMatrix(); e.holder.updateMatrixWorld?.(true);
      if (!S.posed.has(tr.target)) S.posed.set(tr.target, pose.pos);
    }
  }
  const cam = ed.camera; const fr = frameRect(ed);
  cam.aspect = fr.w / fr.h; cam.setViewOffset(fr.w, fr.h, fr.r.left - fr.x, fr.r.top - fr.y, fr.r.width, fr.r.height); cam.updateProjectionMatrix();
  if (C.shots.length) {
    sampleCamera(C, t, S.start, (n) => pointOf(ed, n, new THREE.Vector3()), _sample);
    const s = C.shots[_sample.idx];
    let sx = 0, sy = 0; const shake = (s?.shake || 0) + screenShake(C, t); if (shake > 0) { sx = Math.sin(t * 53) * shake * 0.12; sy = Math.cos(t * 47) * shake * 0.12; }
    cam.position.copy(_sample.pos); cam.position.x += sx; cam.position.y += sy; cam.up.set(0, 1, 0); cam.lookAt(_sample.look);
    const f = Math.max(10, Math.min(110, _sample.fov || 60)); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  // overlay
  const pv = ensureOverlay(); const r = fr.r;
  Object.assign(pv.el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', display: '' });
  Object.assign(pv.frm.style, { left: fr.x - r.left + 'px', top: fr.y - r.top + 'px', width: fr.w + 'px', height: fr.h + 'px', fontSize: Math.max(11, fr.h * 0.05) + 'px' });
  let lb = C.opts.letterbox !== false; let fade = 0, flash = 0, title = null;
  for (const f of C.screen) {
    if (f.at > t) break; const u = f.dur > 0 ? Math.min(1, (t - f.at) / f.dur) : 1;
    if (f.fx === 'letterboxOn') lb = true; else if (f.fx === 'letterboxOff') lb = false;
    else if (f.fx === 'fadeOut') fade = u; else if (f.fx === 'fadeIn') fade = 1 - u;
    else if (f.fx === 'flash' && u < 1) flash = Math.max(flash, 1 - u);
    else if (f.fx === 'title' && u < 1) title = f;
  }
  pv.el.classList.toggle('lb', lb);
  pv.fade.style.background = flash > fade ? '#fff' : '#000'; pv.fade.style.opacity = String(Math.max(fade, flash * 0.85));
  const tk = title ? title.at + '|' + title.text : '';
  if (tk !== pv.ttlKey) { pv.ttlKey = tk; fill(pv.ttl, ...(title ? [String(title.text || ''), title.sub ? h('small', {}, String(title.sub)) : ''] : [])); pv.ttl.style.color = title?.color || '#fff'; }
  pv.ttl.classList.toggle('on', !!title);
  let w = null; for (const it of C.words) if (t >= it.at && t < it.at + it.dur) w = it;
  if (!w && C.shots[_sample.idx]?.caption) w = { text: C.shots[_sample.idx].caption, at: C.shots[_sample.idx].t0 };
  if (w) { const n = Math.floor((t - w.at) * 42); const key = w.at + '|' + n; if (key !== pv.capKey) { pv.capKey = key; const who = w.who ? (w.who === '@hero' ? 'Hero' : w.who) : ''; fill(pv.cap, ...(who ? [h('b', {}, who)] : []), String(w.text).slice(0, Math.max(0, n))); } }
  pv.cap.classList.toggle('on', !!w);
  let sg = null; for (const s of C.signals) if (t >= s.at && t < s.at + 0.9) sg = s;
  for (const s of C.sounds) if (t >= s.at && t < s.at + 0.9) sg = { label: (s.kind === 'music' ? '♪ ' : s.kind === 'silence' ? '♪ off ' : '♫ ') + (s.value || '') };
  const sk = sg ? sg.at + (sg.label || sg.channel || sg.flag || '') : '';
  if (sk !== pv.sigKey) { pv.sigKey = sk; pv.sig.textContent = sg ? sg.label || ('⚡ ' + (sg.channel ? 'channel “' + sg.channel + '”' : sg.flag ? 'flag ' + sg.flag : sg.rule ? 'rule ' + sg.rule : 'signal')) : ''; }
  pv.sig.classList.toggle('on', !!sg);
}
function screenShake(C, t) { let s = 0; for (const f of C.screen) if (f.fx === 'shake' && t >= f.at && t < f.at + f.dur) s = Math.max(s, (+f.value || 0.5) * (1 - (t - f.at) / f.dur)); return s; }

// ------------------------------------------------------------------ path widget for actor keys (gestures fed from capture listeners)
function disposeWidget() { if (S.widget) { try { S.widget.dispose(); } catch (e) {} S.widget = null; S.wkey = ''; } }
function syncWidget() {
  const ed = S.ed; const d = cur(); const s = S.sel; const k = d && s?.k === 'key' ? selItem(d) : null;
  const moving = k && (k.do === 'walk' || k.do === 'run' || k.do === 'move');
  if (!moving || S.preview || !S.open) { if (!S.widget?.drawing) disposeWidget(); return; }
  const key = S.name + '|' + s.tr + '|' + s.i;
  if (S.widget && S.wkey === key) { if (!S.widget.drawing && !S.widget.drag) S.widget.setState({ pts: (k.pts || []).map((q) => q.slice()), curve: k.curve || 'smooth' }); return; }
  disposeWidget();
  S.widget = makeWidget(ed, 'Path: ' + targetLabel(actorTracks(d)[s.tr]?.target) + ' ' + (DO_LABEL[k.do] || '').toLowerCase(), (st) => {
    edit('Actor path', (dd) => { const kk = actorTracks(dd)[s.tr]?.keys?.[s.i]; if (kk) { kk.pts = st.pts.map((q) => q.map(r2)); if (st.curve && st.curve !== 'smooth') kk.curve = st.curve; else delete kk.curve; } });
  });
  S.wkey = key; S.widget.setState({ pts: (k.pts || []).map((q) => q.slice()), curve: k.curve || 'smooth' });
  if ((k.pts || []).length) focusVisible(ed, k.pts);
}
// frame points in the part of the view above the drawer: the editor camera centres its target, so aim a little short of them
function focusVisible(ed, pts) {
  const b = new THREE.Box3(); for (const q of pts) b.expandByPoint(new THREE.Vector3(+q[0] || 0, +q[1] || 0, +q[2] || 0));
  const c = b.getCenter(new THREE.Vector3()), r = Math.max(2, b.getSize(new THREE.Vector3()).length() / 2);
  const cam = ed.cam; cam.focusOn(c, r);
  const fwd = new THREE.Vector3(-Math.sin(cam.goalYaw), 0, -Math.cos(cam.goalYaw));
  cam.goalTarget.addScaledVector(fwd, -cam.goalDist * 0.6); cam.flyT = 0.8;
}
function makeWidget(ed, label, onCommit, o = {}) {
  const wg = new PathWidget(ed, { label, color: 0x16a99c, curve: 'smooth', minPoints: 1, allowClose: false, nodeOptions: false, curveChips: true, place: 'surface', hover: 0.05,
    onChange: (st, m) => { if (m.final && !wg.drawing) onCommit(st); }, onFinish: (st) => onCommit(st), onCancel: () => { o.onCancel?.(); setTimeout(syncWidget, 0); }, ...o });
  return wg;
}
function drawPathFor(tr, i) {
  const ed = S.ed; const d = cur(); const k = actorTracks(d)[tr]?.keys?.[i]; if (!k) return;
  disposeWidget(); stopPreview();
  // start where the actor is at that moment
  const C = compiled(d); const ctr = C.actors.find((a) => a.target === actorTracks(d)[tr].target);
  const p = partsFor(ed, actorTracks(d)[tr].target)[0];
  let from = p ? p.pos.slice() : v3a(ed.cam.target);
  if (ctr && p) { const pose = actorPose(ctr.keys.filter((x) => x.at < (+k.at || 0)), Math.max(0, (+k.at || 0) - 0.001), { pos: p.pos, yaw: 0 }); from = pose.pos.map(r2); }
  S.sel = { k: 'key', tr, i };
  S.widget = makeWidget(ed, 'Click in the level to draw the path · Enter to finish', (st) => {
    edit('Draw actor path', (dd) => { const kk = actorTracks(dd)[tr]?.keys?.[i]; if (kk) kk.pts = st.pts.map((q) => q.map(r2)); });
    setTimeout(syncWidget, 0);
  });
  S.wkey = S.name + '|' + tr + '|' + i; S.widget.startDraw(from);
  render(); toast('Click in the level to add points, Enter or double-click to finish', 'info', 2400);
}
// one-shot spot picking in the 3D view (jump / teleport landing, face-at point, orbit centre)
function pickSpot(label, done) { stopPreview(); S.pick = done; toast(label + ' (Esc to cancel)', 'info', 2400); render(); }
function canvasHit(ed, e) { ed.setMouse(e); const hp = ed.hitPart(true); if (hp) return hp.hit.point.clone(); return ed.planeHit(ed.layerY ?? 0); }
function installGestures(ed) {
  if (ed.__csGest) return; ed.__csGest = true;
  const cv = ed.canvas;
  const stop = (e) => { e.stopImmediatePropagation(); e.stopPropagation(); e.preventDefault(); };
  cv.addEventListener('pointerdown', (e) => {
    if (!S.open || e.button !== 0 || e.altKey) return;
    if (S.pick) { const p = canvasHit(ed, e); const fn = S.pick; S.pick = null; stop(e); if (p) fn([r2(p.x), r2(p.y), r2(p.z)]); render(); return; }
    const wg = S.widget; if (!wg) return;
    ed.setMouse(e);
    const used = wg.pointerDown(e);
    if (used || wg.drawing) { stop(e); S.wdrag = true; try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
  }, true);
  addEventListener('pointermove', (e) => {
    const wg = S.widget; if (!S.open || !wg) return;
    if (e.target !== cv && !S.wdrag) return;
    ed.setMouse(e); const used = wg.pointerMove(e); const cur2 = wg.hover();
    if (cur2) cv.style.cursor = cur2;
    if (S.wdrag && used) stop(e);
  }, true);
  addEventListener('pointerup', (e) => { if (!S.wdrag) return; S.wdrag = false; const wg = S.widget; if (wg) { ed.setMouse(e); wg.pointerUp(e); stop(e); } }, true);
  addEventListener('keydown', (e) => {
    if (!S.open || e.repeat && e.code !== 'KeyK') return;
    if (e.code === 'Escape') {
      if (S.pick) { S.pick = null; stop(e); render(); return; }
      if (S.preview) { stopPreview(); stop(e); return; }
    }
    if (isTyping(e)) return;
    const wg = S.widget; if (wg && wg.keyDown(e)) { stop(e); return; }
    if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) { stop(e); if (!e.repeat) { if (S.preview) stopPreview(); addShotHere(); } return; }
    const inTl = S.view?.tl && S.view.tl.contains(document.activeElement);
    if (inTl && (e.code === 'Delete' || e.code === 'Backspace') && S.sel) { stop(e); deleteSel(); return; }
    if (inTl && e.code === 'Space') { stop(e); togglePlay(); return; }
  }, true);
}

// ------------------------------------------------------------------ item operations
function addItem(kind, trIndex) {
  const d = cur(); if (!d) { createCutscene('empty'); return addItem(kind, trIndex); }
  const at = r1(S.t);
  if (kind === 'camera') { addShotHere(); return; }
  if (kind === 'actor') {
    const tr = actorTracks(d)[trIndex]; if (!tr) return;
    tr.keys = tr.keys || []; tr.keys.push({ at, do: 'walk', pts: [] }); tr.keys.sort((a, b) => (+a.at || 0) - (+b.at || 0));
    const i = tr.keys.findIndex((k) => k.at === at && k.do === 'walk' && !k.pts.length);
    commitCs('Add actor key', d); drawPathFor(trIndex, i); return;
  }
  const tr = trackOf(d, kind); let it;
  if (kind === 'words') it = { at, text: 'Hello!', dur: 2 };
  else if (kind === 'signal') it = { at, channel: 'cutscene', pulse: true };
  else if (kind === 'sound') it = { at, kind: 'sfx', value: 'whoosh' };
  else it = { at, fx: 'fadeOut', dur: 0.8 };
  tr.items.push(it); tr.items.sort((a, b) => (+a.at || 0) - (+b.at || 0));
  S.sel = { k: kind, i: tr.items.indexOf(it) };
  commitCs('Add ' + (ROW_LABEL[kind] || kind).toLowerCase().replace(/s$/, ''), d);
  if (kind === 'words') setTimeout(() => S.view?.ins?.querySelector('textarea')?.focus(), 30);
}
function addActor() {
  const d = cur(); if (!d) createCutscene('empty');
  const dd = cur(); const sel = S.ed.selectedParts?.() || [];
  const named = sel.map((p) => partName(S.ed, p)).find(Boolean);
  const target = named || '@hero';
  dd.tracks.push({ kind: 'actor', target, keys: [] });
  const tr = actorTracks(dd).length - 1; S.sel = { k: 'track', tr };
  commitCs('Add actor', dd);
  if (!named && sel.length) toast('Give the selected part a Name to direct it; using the hero for now', 'info', 2600);
}
function deleteSel() {
  const s = S.sel; if (!s) return;
  edit('Delete from cutscene', (d) => {
    if (s.k === 'shot') itemsOf(d, 'camera').splice(s.i, 1);
    else if (s.k === 'key') actorTracks(d)[s.tr]?.keys?.splice(s.i, 1);
    else if (s.k === 'track') { const t = actorTracks(d)[s.tr]; d.tracks.splice(d.tracks.indexOf(t), 1); }
    else itemsOf(d, s.k).splice(s.i, 1);
  });
  S.sel = null; disposeWidget(); render();
}
function setField(label, fn) { edit(label, (d) => { const it = selItem(d); if (it) fn(it, d); }); }

// ------------------------------------------------------------------ the panel view
function syncBar() { const v = S.view; if (!v?.play) return; fill(v.play, S.playing ? '❚❚ Pause' : '▶ Preview'); v.stopBtn.style.display = S.preview ? '' : 'none'; }
function render() { if (S.view) { try { S.view.render(); } catch (e) { console.warn('[cutscene editor]', e); } } syncWidget(); }
function buildView(body, ed) {
  ensureCss(); S.ed = ed;
  const root = h('div', { class: 'cs' }); fill(body, root); body.style.height = '100%';
  const view = { render: draw, root };
  S.view = view;
  function draw() {
    const names = Object.keys(allCs(ed));
    if (S.name && !names.includes(S.name)) { S.name = null; S.sel = null; }
    if (!S.name && names.length) S.name = names[0];
    const d = cur();
    // ---- top bar
    const bar = h('div', { class: 'cs-bar' });
    const pick = h('select', { 'aria-label': 'Cutscene', style: { maxWidth: '170px' }, onchange: (e) => { stopPreview(); disposeWidget(); S.name = e.target.value; S.sel = null; S.t = 0; draw(); syncWidget(); } },
      names.map((n) => h('option', { value: n, selected: n === S.name }, n)));
    const newBtn = h('button', { class: 'dg-btn', 'data-tip': 'New cutscene', 'data-sub': 'Start empty or from a ready-made idea', onclick: (e) => openPop(e.currentTarget, (el, close) => {
      el.append(h('h4', {}, 'New cutscene'), ...CUT_PRESETS.map(([k, l, sub]) => h('button', { class: 'it', onclick: () => { close(); stopPreview(); createCutscene(k); } }, h('span', {}, l, h('small', {}, sub)))));
    }) }, ico('plus', 14), 'New');
    view.play = h('button', { class: 'dg-btn play', 'data-tip': 'Preview in the view', 'data-key': 'Space', onclick: togglePlay }, '▶ Preview');
    view.stopBtn = h('button', { class: 'dg-btn', 'data-tip': 'Stop the preview and get the editor camera back', 'data-key': 'Esc', style: { display: 'none' }, onclick: stopPreview }, '■ Stop');
    view.time = h('span', { class: 'cs-t' }, '0.0s');
    if (names.length) {
      bar.append(pick, h('input', { value: S.name, 'aria-label': 'Cutscene name', style: { width: '130px' }, onchange: (e) => { if (!renameCutscene(S.name, e.target.value)) e.target.value = S.name; } }), newBtn,
        h('span', { style: { width: '6px' } }), view.play, view.stopBtn, view.time,
        h('button', { class: 'dg-btn rec', 'data-tip': 'Add shot here', 'data-sub': 'The current view becomes a camera shot (after the one under the playhead)', 'data-key': 'K', onclick: () => { stopPreview(); addShotHere(); } }, ico('camera', 15), 'Add shot', h('kbd', { style: { font: '900 10px var(--font)', opacity: 0.7 } }, 'K')),
        h('button', { class: 'dg-btn', 'data-tip': 'Add an actor', 'data-sub': 'Direct the hero or a named part: walk, run, jump, turn, emote', onclick: addActor }, ico('characters', 15), 'Actor'),
        h('span', { style: { flex: '1' } }),
        h('button', { class: 'dg-btn', 'data-tip': 'Cutscene settings', 'data-sub': 'When it plays, skipping, freezing, title', onclick: () => { S.sel = null; disposeWidget(); draw(); } }, ico('gear', 15)),
        h('button', { class: 'dg-btn dang', 'data-tip': 'Delete this cutscene (Undo brings it back)', onclick: () => deleteCutscene(S.name) }, ico('trash', 14)));
    }
    if (!d) {
      fill(root, h('div', { class: 'cs-none' }, h('b', {}, 'No cutscenes yet'),
        h('div', {}, 'Fly the camera to a good view and press K to make the first shot, or start from an idea:'),
        h('div', { class: 'row' }, CUT_PRESETS.map(([k, l, sub]) => h('button', { class: 'dg-btn' + (k === 'empty' ? ' pri' : ''), 'data-tip': sub, onclick: () => createCutscene(k) }, l)))));
      return;
    }
    const C = compiled(d);
    const tl = h('div', { class: 'cs-tl', tabindex: '0' }); view.tl = tl;
    const ins = h('div', { class: 'cs-ins' }); view.ins = ins;
    fill(root, bar, h('div', { class: 'cs-body' }, tl, ins));
    drawTimeline(tl, d, C); drawInspector(ins, d, C); syncBar(); updateTime(C);
  }
  draw();
  return view;
}
function updateTime(C) { const v = S.view; if (!v?.time) return; v.time.textContent = fmtT(S.t) + ' / ' + fmtT(C?.length || 0); if (v.ph) v.ph.style.left = 118 + S.t * v.z + 'px'; }

// ---- timeline
function drawTimeline(tl, d, C) {
  const ed = S.ed; const v = S.view;
  const avail = Math.max(300, (tl.clientWidth || v.root.clientWidth - 290 || 700) - 118 - 14);
  const span = Math.max(8, C.length + 2);
  const z = Math.max(26, Math.min(140, avail / span)); v.z = z;
  const W = Math.max(avail, span * z);
  const grid = h('div', { class: 'cs-grid', style: { width: 118 + W + 'px' } });
  // ruler
  const ruler = h('div', { class: 'cs-ruler', style: { width: W + 'px' } });
  const step = z < 40 ? 2 : 1;
  for (let s = 0; s <= span; s += 0.5) { const mj = s % step === 0; if (!mj && z < 50) continue; ruler.append(h('i', { class: mj ? 'mj' : '', style: { left: s * z + 'px' } })); if (mj) ruler.append(h('b', { style: { left: s * z + 'px' } }, s + 's')); }
  ruler.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const r = ruler.getBoundingClientRect(); S.playing = false;
    const set = (x) => { S.t = Math.max(0, Math.min(C.length, (x - r.left) / z)); startPreview(); updateTime(C); syncBar(); };
    set(e.clientX); try { ruler.setPointerCapture(e.pointerId); } catch (er) {}
    const mv = (ev) => set(ev.clientX); const up = () => { ruler.removeEventListener('pointermove', mv); ruler.removeEventListener('pointerup', up); };
    ruler.addEventListener('pointermove', mv); ruler.addEventListener('pointerup', up);
  });
  grid.append(h('div', { class: 'cs-corner' }, 'Tracks'), ruler);
  const row = (kind, label, ic, extra, cls = '') => { const hd = h('div', { class: 'cs-hd' }, h('span', { html: icon(ic, 14) }), h('span', { class: 'n' }, label), ...(extra || [])); const r = h('div', { class: 'cs-row ' + cls, style: { width: W + 'px' } }); grid.append(hd, r); return r; };
  // camera
  const camRow = row('camera', 'Camera', 'camera', [h('button', { 'data-tip': 'Add shot here', 'data-key': 'K', onclick: () => { stopPreview(); addShotHere(); } }, '+')], 'cam');
  if (!C.shots.length) camRow.append(h('span', { class: 'cs-empty' }, 'Fly the camera to a view and press K'));
  C.shots.forEach((s, i) => {
    const on = S.sel?.k === 'shot' && S.sel.i === i;
    const b = h('div', { class: 'cs-blk cam' + (on ? ' on' : ''), style: { left: s.t0 * z + 'px', width: Math.max(10, (s.dur + s.hold) * z - 2) + 'px' } },
      h('div', { class: 'tr', style: { width: s.dur * z + 'px' } }), h('div', { class: 'hd', style: { left: s.dur * z + 'px', right: 0 } }),
      h('span', { class: 'lb', style: { marginLeft: Math.min(s.dur * z, 60) + 'px' } }, 'Shot ' + (i + 1), h('small', {}, (s.move !== 'still' ? MOVE_LABEL[s.move] : TRANS_LABEL[s.trans]) + (s.target ? ' · ' + targetLabel(s.target) : ''))));
    const edgeR = h('div', { class: 'eg r', 'data-tip': 'Drag: how long it holds' });
    b.append(edgeR);
    let edgeM = null; if (s.trans !== 'cut') { edgeM = h('div', { class: 'eg m', style: { left: s.dur * z + 'px' }, 'data-tip': 'Drag: how long the move into it takes' }); b.append(edgeM); }
    blockDrag(b, { onClick: () => { S.sel = { k: 'shot', i }; S.t = s.t0 + s.dur; disposeWidget(); if (S.preview) stopPreview(); flyToShot(ed, s); render(); },
      edges: [[edgeR, (dx) => { const dd = rawFrom(); const sh = itemsOf(dd, 'camera')[i]; sh.hold = r1(Math.max(0, (+s.hold) + dx / z)); return dd; }, 'Shot hold'],
        ...(edgeM ? [[edgeM, (dx) => { const dd = rawFrom(); const sh = itemsOf(dd, 'camera')[i]; const nd = Math.max(0.1, (+s.dur) + dx / z); sh.dur = r1(nd); sh.hold = r1(Math.max(0, (+s.hold) - (nd - s.dur))); return dd; }, 'Shot transition']] : [])] });
    camRow.append(b);
  });
  // actors
  actorTracks(d).forEach((tr, ti) => {
    const sel = targetSelect(ed, tr.target, (val) => edit('Actor target', (dd) => { actorTracks(dd)[ti].target = val || '@hero'; }), { none: 'Pick…' });
    const r = row('actor', targetLabel(tr.target), 'characters', [h('button', { 'data-tip': 'Add a move at the playhead', onclick: () => addItem('actor', ti) }, '+')]);
    const hd = r.previousSibling; hd.addEventListener('click', (e) => { if (e.target.closest('button')) return; S.sel = { k: 'track', tr: ti }; disposeWidget(); render(); }); hd.style.cursor = 'pointer';
    if (S.sel?.k === 'track' && S.sel.tr === ti) hd.style.boxShadow = '0 0 0 2px var(--blue) inset';
    void sel;
    const norm = C.actors.find((a) => a.target === String(tr.target ?? '@hero'));
    if (!(tr.keys || []).length) r.append(h('span', { class: 'cs-empty' }, 'Press + to make ' + targetLabel(tr.target).toLowerCase().replace(/^hero$/, 'the hero') + ' walk somewhere'));
    const kdur = (k) => { const nk = norm?.keys.find((x) => x.at === Math.max(0, +k.at || 0) && x.do === k.do && JSON.stringify(x.pts || null) === JSON.stringify((k.pts || null) && k.pts.map((q) => q.map(Number)))); return nk?.estDur ?? (k.do === 'jump' ? 0.8 : k.do === 'face' ? 0.35 : 0); };
    const klanes = laneOf((tr.keys || []).map((k) => [Math.max(0, +k.at || 0), Math.max(0, +k.at || 0) + Math.max(kdur(k), 48 / z)])); const knl = Math.max(1, ...klanes.map((x) => x + 1));
    if (knl > 1) r.style.height = 6 + knl * 24 + 'px';
    (tr.keys || []).forEach((k, ki) => {
      const dur = kdur(k);
      const on = S.sel?.k === 'key' && S.sel.tr === ti && S.sel.i === ki;
      const bad = (k.do === 'walk' || k.do === 'run' || k.do === 'move') && !(k.pts || []).length;
      const b = h('div', { class: 'cs-blk act' + (on ? ' on' : ''), style: { left: (+k.at || 0) * z + 'px', width: Math.max(dur * z, 46) + 'px', ...(bad ? { background: '#fff4e5' } : {}), ...(knl > 1 ? { top: 4 + klanes[ki] * 24 + 'px', bottom: 'auto', height: '22px' } : {}) } },
        h('div', { class: 'hd' }), h('span', { class: 'lb' }, DO_LABEL[k.do] || k.do, h('small', {}, bad ? 'no path' : k.do === 'emote' ? String(k.value || '') : dur ? fmtT(dur) : '')));
      blockDrag(b, { onClick: () => { S.sel = { k: 'key', tr: ti, i: ki }; S.t = +k.at || 0; if (S.preview) applyAt(); render(); }, move: (dx) => { const dd = rawFrom(); const kk = actorTracks(dd)[ti].keys[ki]; kk.at = r1(Math.max(0, (+k.at || 0) + dx / z)); return dd; }, label: 'Retime actor move' });
      r.append(b);
    });
  });
  // single tracks
  for (const kind of ROW_KINDS) {
    const r = row(kind, ROW_LABEL[kind], ROW_ICON[kind], [h('button', { 'data-tip': 'Add at the playhead', onclick: () => addItem(kind) }, '+')]);
    const items = itemsOf(d, kind);
    if (!items.length) r.append(h('span', { class: 'cs-empty' }, kind === 'words' ? 'Captions and lines of dialogue' : kind === 'signal' ? 'Open doors, start rules: send a channel at a moment' : kind === 'sound' ? 'Sound effects and music changes' : 'Fades, flashes, shakes, title cards'));
    // overlapping blocks stack in lanes (the row grows)
    const spanOf = (it) => { const at = Math.max(0, +it.at || 0); if (kind === 'signal' || kind === 'sound') return [at, at + 60 / z]; const dur = kind === 'words' ? Math.max(0.4, +it.dur || 1.2 + String(it.text || '').length * 0.055) : Math.max(0.15, +it.dur || (it.fx === 'flash' ? 0.35 : it.fx === 'shake' ? 0.6 : it.fx === 'title' ? 2.6 : 0.8)); return [at, at + Math.max(dur, 50 / z)]; };
    const lanes = laneOf(items.map(spanOf)); const nl = Math.max(1, ...lanes.map((x) => x + 1));
    if (nl > 1) r.style.height = 6 + nl * 24 + 'px';
    items.forEach((it, i) => {
      const laneTop = 4 + lanes[i] * 24;
      const on = S.sel?.k === kind && S.sel.i === i; const at = Math.max(0, +it.at || 0);
      const pick = () => { S.sel = { k: kind, i }; S.t = at; disposeWidget(); if (S.preview) applyAt(); render(); };
      const moveFn = (dx) => { const dd = rawFrom(); itemsOf(dd, kind)[i].at = r1(Math.max(0, at + dx / z)); return dd; };
      if (kind === 'signal' || kind === 'sound') {
        const b = h('div', { class: 'cs-dia' + (kind === 'sound' ? ' snd' : '') + (on ? ' on' : ''), style: { left: at * z + 'px', ...(nl > 1 ? { top: laneTop + 2 + 'px' } : {}) }, 'data-tip': kind === 'signal' ? 'Signal' : 'Sound' },
          h('em', {}, kind === 'signal' ? (it.channel ? '⚡ ' + it.channel : it.flag ? '⚑ ' + it.flag : it.rule ? '▶ ' + it.rule : '⚡') : (it.kind === 'music' ? '♪ ' : it.kind === 'silence' ? '♪ off' : '♫ ') + (it.kind === 'silence' ? '' : String(it.value || ''))));
        blockDrag(b, { onClick: pick, move: moveFn, label: 'Retime ' + kind });
        r.append(b); return;
      }
      const dur = kind === 'words' ? Math.max(0.4, +it.dur || 1.2 + String(it.text || '').length * 0.055) : Math.max(0.15, +it.dur || (it.fx === 'flash' ? 0.35 : it.fx === 'shake' ? 0.6 : it.fx === 'title' ? 2.6 : 0.8));
      const lbl = kind === 'words' ? [it.who ? h('small', {}, targetLabel(it.who) + ':') : null, String(it.text || '…')] : [FX_LABEL[it.fx] || it.fx, it.fx === 'title' && it.text ? h('small', {}, '“' + it.text + '”') : null];
      const edgeR = h('div', { class: 'eg r', 'data-tip': 'Drag: how long' });
      const b = h('div', { class: 'cs-blk ' + kind + (on ? ' on' : ''), style: { left: at * z + 'px', width: Math.max(16, dur * z - 2) + 'px', ...(nl > 1 ? { top: laneTop + 'px', bottom: 'auto', height: '22px' } : {}) } }, h('div', { class: 'hd' }), h('span', { class: 'lb' }, ...lbl), edgeR);
      blockDrag(b, { onClick: pick, move: moveFn, label: 'Retime ' + ROW_LABEL[kind].toLowerCase(), edges: [[edgeR, (dx) => { const dd = rawFrom(); itemsOf(dd, kind)[i].dur = r1(Math.max(0.2, dur + dx / z)); return dd; }, 'Change length']] });
      r.append(b);
    });
  }
  const end = h('div', { class: 'cs-end', style: { left: 118 + C.length * z + 'px', width: Math.max(0, (span - C.length) * z) + 'px' } });
  v.ph = h('div', { class: 'cs-ph', style: { left: 118 + S.t * z + 'px' } });
  grid.append(end, v.ph);
  const sx = tl.scrollLeft, sy = tl.scrollTop; fill(tl, grid); tl.scrollLeft = sx; tl.scrollTop = sy;
}
// greedy lanes for [start, end] spans (input order kept)
function laneOf(spans) { const ends = []; const order = spans.map((s, i) => i).sort((a, b) => spans[a][0] - spans[b][0]); const out = new Array(spans.length).fill(0); for (const i of order) { let l = ends.findIndex((e) => e <= spans[i][0] + 1e-6); if (l < 0) { l = ends.length; ends.push(0); } ends[l] = spans[i][1]; out[i] = l; } return out; }
function rawFrom() { return S.dragBase ? clone(S.dragBase) : cur(); }
// drag a block (move) or its edges; a click without movement calls onClick
function blockDrag(b, { onClick, move, label, edges = [] }) {
  const start = (e, fn, lbl) => {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX; let moved = false; S.dragBase = cur(); const tgt = e.currentTarget; try { tgt.setPointerCapture(e.pointerId); } catch (er) {}
    tgt.classList.add('act'); S.view?.tl?.focus({ preventScroll: true });
    const mv = (ev) => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true; if (fn) { live(fn(dx)); const C = compiled(cur()); const tl = S.view.tl; const ox = tl.scrollLeft; drawTimeline(tl, cur(), C); tl.scrollLeft = ox; updateTime(C); } };
    const up = () => { tgt.removeEventListener('pointermove', mv); tgt.removeEventListener('pointerup', up); tgt.removeEventListener('pointercancel', up); tgt.classList.remove('act'); S.dragBase = null; if (moved && fn) endLive(lbl); else onClick?.(); };
    tgt.addEventListener('pointermove', mv); tgt.addEventListener('pointerup', up); tgt.addEventListener('pointercancel', up);
  };
  b.addEventListener('pointerdown', (e) => start(e, move, label));
  for (const [el, fn, lbl] of edges) el.addEventListener('pointerdown', (e) => start(e, fn, lbl));
}
function applyAt() { const d = cur(); if (d && S.preview) applyPreview(d); }

// ---- inspector
const F = (label, el, tip) => h('label', { class: 'f', 'data-tip': tip || null }, label, el);
const num = (v, onSet, o = {}) => h('input', { type: 'number', value: v ?? '', step: o.step ?? 0.1, min: o.min ?? null, max: o.max ?? null, placeholder: o.ph || '', onchange: (e) => onSet(e.target.value === '' ? undefined : +e.target.value) });
const txt = (v, onSet, ph = '') => h('input', { type: 'text', value: v ?? '', placeholder: ph, onchange: (e) => onSet(e.target.value) });
const sel = (v, opts, onSet) => h('select', { onchange: (e) => onSet(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: String(k) === String(v ?? '') }, l)));
const chk = (v, label, onSet, tip) => h('label', { class: 'chk', 'data-tip': tip || null }, h('input', { type: 'checkbox', checked: !!v, onchange: (e) => onSet(e.target.checked) }), label);
const seg = (v, opts, onSet) => h('span', { class: 'dg-seg' }, opts.map(([k, l, tip]) => h('button', { class: 'dg-btn' + (k === v ? ' on' : ''), 'data-tip': tip || null, onclick: () => onSet(k) }, l)));
const setOr = (o, k, v) => { if (v === undefined || v === '' || v === null) delete o[k]; else o[k] = v; };
function drawInspector(el, d, C) {
  const ed = S.ed; const s = S.sel; const it = selItem(d);
  const head = (t, ic) => h('h4', {}, ic ? h('span', { html: icon(ic, 15) }) : null, t, h('span', { class: 'sp' }), s && s.k !== 'settings' ? h('button', { class: 'dg-btn dang', style: { height: '24px', padding: '0 7px' }, 'data-tip': 'Delete', 'data-key': 'Del', onclick: deleteSel }, ico('trash', 13)) : null);
  if (S.pick) { fill(el, h('h4', {}, 'Pick a spot'), h('div', { class: 'hint' }, 'Click in the level. Esc cancels.')); return; }
  if (!s || !it) {
    const o = d.opts || {};
    fill(el, h('h4', {}, h('span', { html: icon('gear', 15) }), 'Cutscene settings'),
      F('Plays', sel(o.start || 'rule', [['rule', 'When a rule or talk plays it'], ['levelStart', 'When the level starts'], ['entrance', 'When entering by a door']], (v) => edit('Cutscene start', (dd) => { dd.opts.start = v; })), 'Rules: "Play cutscene" action. Talks: the cutscene effect'),
      (o.start === 'entrance') ? F('Entrance', txt(o.entrance, (v) => edit('Cutscene entrance', (dd) => setOr(dd.opts, 'entrance', v.trim())), 'door name'), 'Only when the hero arrives by this entrance') : null,
      F('Title', txt(d.title, (v) => edit('Cutscene title', (dd) => setOr(dd, 'title', v)), 'optional title card')),
      d.title ? F('Subtitle', txt(d.subtitle, (v) => edit('Cutscene subtitle', (dd) => setOr(dd, 'subtitle', v)))) : null,
      chk(o.skippable !== false, 'Players can skip it (hold jump)', (v) => edit('Cutscene skippable', (dd) => { dd.opts.skippable = v; })),
      chk(o.freezeHero !== false, 'Hero waits while it plays', (v) => edit('Cutscene freeze hero', (dd) => { dd.opts.freezeHero = v; })),
      chk(o.freezeEnemies !== false, 'Enemies wait too', (v) => edit('Cutscene freeze enemies', (dd) => { dd.opts.freezeEnemies = v; })),
      chk(!!o.once, 'Only plays once per save', (v) => edit('Cutscene once', (dd) => { dd.opts.once = v; })),
      chk(o.letterbox !== false, 'Cinema bars', (v) => edit('Cutscene bars', (dd) => { dd.opts.letterbox = v; })),
      h('div', { class: 'hint' }, `${C.shots.length} shot${C.shots.length === 1 ? '' : 's'} · ${fmtT(C.length)}. Fly the camera and press K to add a shot after the playhead. Click the ruler to scrub.`));
    return;
  }
  if (s.k === 'shot') {
    const i = s.i; const ns = C.shots[i] || {};
    const up = (label, fn) => setField(label, (sh) => fn(sh));
    const move = ns.move;
    const arrival=ns.t0+ns.dur;
    const cues=cueTimes(ed.store.getLevel()).filter(c=>c.sec>=arrival);
    fill(el, head('Shot ' + (i + 1), 'camera'),
      h('div', { class: 'row' },
        h('button', { class: 'dg-btn pri', 'data-tip': 'Use this view', 'data-sub': 'The shot takes the editor camera as it is now', onclick: () => { stopPreview(); const v = viewShot(ed); up('Shot from view', (sh) => { sh.pos = v.pos; sh.look = v.look; }); } }, ico('camera', 14), 'Use this view'),
        h('button', { class: 'dg-btn', 'data-tip': 'Look through this shot', onclick: () => { stopPreview(); flyToShot(ed, ns); } }, ico('focus', 14)),
        h('button', { class: 'dg-btn', disabled: i === 0, 'data-tip': 'Move earlier', onclick: () => { edit('Reorder shots', (dd) => { const a = itemsOf(dd, 'camera'); [a[i - 1], a[i]] = [a[i], a[i - 1]]; }); S.sel = { k: 'shot', i: i - 1 }; render(); } }, '◀'),
        h('button', { class: 'dg-btn', disabled: i >= C.shots.length - 1, 'data-tip': 'Move later', onclick: () => { edit('Reorder shots', (dd) => { const a = itemsOf(dd, 'camera'); [a[i + 1], a[i]] = [a[i], a[i + 1]]; }); S.sel = { k: 'shot', i: i + 1 }; render(); } }, '▶')),
      F('Into it', seg(ns.trans, SHOT_TRANS.map((k) => [k, TRANS_LABEL[k], k === 'cut' ? 'Jump straight to it' : k === 'glide' ? 'Slide smoothly' : k === 'arc' ? 'Swing around what it looks at' : 'Glide with a quick zoom']), (v) => up('Shot transition', (sh) => { sh.trans = v; if (v === 'cut') { delete sh.dur; if (sh.ease === 'cut') delete sh.ease; } else { if (!(+sh.dur > 0)) sh.dur = 1.5; if (sh.ease === 'cut') delete sh.ease; } }))),
      ns.trans !== 'cut' ? F('Move time', num(ns.dur, (v) => up('Shot transition', (sh) => setOr(sh, 'dur', v)), { min: 0.1 })) : null,
      ns.trans !== 'cut' ? F('Easing', sel(ns.ease, EASE_NAMES.filter((e) => e !== 'cut').map((e) => [e, e === 'inOut' ? 'In and out' : e[0].toUpperCase() + e.slice(1)]), (v) => up('Shot easing', (sh) => { sh.ease = v; }))) : null,
      cues.length?F('End on cue',sel('',[['','Choose level cue…'],...cues.map((c,j)=>[String(j),c.name+' · '+c.sec+' s'])],v=>{
        if(v!=='')up('End shot on cue',sh=>sh.hold=cues[+v].sec-arrival);
      }),'Sets the hold from the start of the scene. Later shots follow this cut.'):null,
      F('Hold', num(ns.hold, (v) => up('Shot hold', (sh) => setOr(sh, 'hold', v)), { min: 0 }), 'Seconds the shot stays on screen after arriving'),
      F('Movement', sel(move, SHOT_MOVES.map((m) => [m, MOVE_LABEL[m]]), (v) => up('Shot movement', (sh) => { sh.move = v; if (v === 'orbit' && !sh.orbit) sh.orbit = { deg: true, from: 0, to: 90 }; if (v === 'dolly' && !sh.to) { const p = sh.pos || [0, 0, 0], l = sh.look || p; sh.to = [r2(p[0] + (l[0] - p[0]) * 0.4), r2(p[1] + (l[1] - p[1]) * 0.4), r2(p[2] + (l[2] - p[2]) * 0.4)]; } if (v === 'follow' && !sh.target) sh.target = '@hero'; }))),
      F('Look at', targetSelect(ed, ns.target, (v) => up('Shot look-at', (sh) => { setOr(sh, 'target', v); if (v) { const p = pointOf(ed, v); if (p) sh.look = v3a(p); } })), 'Keeps tracking it while it moves'),
      (move === 'push' || move === 'pull') ? F('Amount', h('input', { type: 'range', min: 0.05, max: 0.9, step: 0.05, value: ns.amount ?? 0.35, onchange: (e) => up('Shot amount', (sh) => { sh.amount = +e.target.value; }) })) : null,
      move === 'crane' ? F('Rise (m)', num(ns.amount ?? 3, (v) => up('Shot crane', (sh) => setOr(sh, 'amount', v)), { step: 0.5 })) : null,
      move === 'orbit' ? h('div', { class: 'row' }, F('From °', num(ns.orbit?.from ?? 0, (v) => up('Orbit', (sh) => { sh.orbit = { deg: true, ...(sh.orbit || {}), from: v ?? 0 }; }), { step: 5 })), F('To °', num(ns.orbit?.to ?? 90, (v) => up('Orbit', (sh) => { sh.orbit = { deg: true, ...(sh.orbit || {}), to: v ?? 90 }; }), { step: 5 }))) : null,
      move === 'dolly' ? h('div', { class: 'row' }, h('button', { class: 'dg-btn', 'data-tip': 'Where the dolly ends', 'data-sub': 'Fly the camera to the end spot first', onclick: () => { stopPreview(); const v = viewShot(ed); up('Dolly end', (sh) => { sh.to = v.pos; }); toast('Dolly ends at this view', 'good'); } }, 'End here (from view)')) : null,
      move === 'pan' ? h('div', { class: 'row' }, h('button', { class: 'dg-btn', 'data-tip': 'Where the pan ends', 'data-sub': 'Point the camera at the end spot first', onclick: () => { stopPreview(); const v = viewShot(ed); up('Pan end', (sh) => { sh.lookTo = v.look; }); toast('Pan ends looking here', 'good'); } }, 'Pan to here (from view)')) : null,
      F('Zoom (FOV)', h('input', { type: 'range', min: 20, max: 100, step: 1, value: ns.fov ?? 60, onchange: (e) => up('Shot zoom', (sh) => { sh.fov = +e.target.value; }) }), 'Lower = zoomed in'),
      F('Shake', h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: ns.shake ?? 0, onchange: (e) => up('Shot shake', (sh) => setOr(sh, 'shake', +e.target.value || undefined)) })),
      F('Caption', txt(ns.caption, (v) => up('Shot caption', (sh) => setOr(sh, 'caption', v)), 'optional text on screen')));
    return;
  }
  if (s.k === 'track') {
    const tr = it;
    fill(el, head('Actor', 'characters'),
      F('Who', targetSelect(ed, tr.target, (v) => edit('Actor target', (dd) => { actorTracks(dd)[s.tr].target = v || '@hero'; }), { none: 'Pick…' }), 'The hero, a named part (give it a Name in its settings) or a group'),
      h('div', { class: 'hint' }, 'Press + on its row to add a move at the playhead: walk or run along a path you draw, jump, turn, emote, appear or vanish.'),
      h('div', { class: 'row' }, h('button', { class: 'dg-btn pri', onclick: () => addItem('actor', s.tr) }, ico('plus', 14), 'Add a move here')));
    return;
  }
  if (s.k === 'key') {
    const k = it; const up = (label, fn) => setField(label, fn);
    const moving = k.do === 'walk' || k.do === 'run' || k.do === 'move';
    fill(el, head((DO_LABEL[k.do] || k.do) + ' · ' + targetLabel(actorTracks(d)[s.tr]?.target), 'characters'),
      F('Does', sel(k.do, ['walk', 'run', 'move', 'jump', 'teleport', 'face', 'emote', 'appear', 'vanish'].map((x) => [x, DO_LABEL[x]]), (v) => up('Actor move', (kk) => { kk.do = v; if ((v === 'jump' || v === 'teleport') && !kk.to) kk.to = kk.pts?.[kk.pts.length - 1] || null; if (v === 'emote' && !kk.value) kk.value = 'happy'; }))),
      F('At', num(k.at, (v) => up('Retime actor move', (kk) => { kk.at = Math.max(0, v || 0); }), { min: 0 }), 'Seconds from the start'),
      moving ? h('div', { class: 'row' }, h('button', { class: 'dg-btn pri', onclick: () => drawPathFor(s.tr, s.i) }, ico('pathBrush', 14), (k.pts || []).length ? 'Redraw path' : 'Draw path'), h('span', { class: 'hint' }, (k.pts || []).length ? (k.pts.length + ' points: drag them in the level') : 'Not drawn yet')) : null,
      moving || k.do === 'jump' || k.do === 'face' ? F('Time', num(k.dur, (v) => up('Actor move time', (kk) => setOr(kk, 'dur', v)), { min: 0.1, ph: 'auto' }), 'Leave empty: from the path length and walking speed') : null,
      (k.do === 'jump' || k.do === 'teleport') ? h('div', { class: 'row' }, h('button', { class: 'dg-btn pri', onclick: () => pickSpot('Click where it lands', (p) => up('Landing spot', (kk) => { kk.to = p; })) }, ico('target', 14), k.to ? 'Move landing spot' : 'Pick landing spot'), k.to ? h('span', { class: 'hint' }, k.to.map((x) => (+x).toFixed(1)).join(', ')) : h('span', { class: 'hint', style: { color: '#d43c3c' } }, 'Needs a spot')) : null,
      k.do === 'face' ? h('div', { class: 'row' }, h('button', { class: 'dg-btn', onclick: () => pickSpot('Click what it turns to', (p) => up('Turn toward', (kk) => { kk.face = p; delete kk.yaw; })) }, ico('target', 14), 'Turn toward a spot'), F('or angle', num(k.face ? '' : k.yaw, (v) => up('Turn angle', (kk) => { setOr(kk, 'yaw', v); delete kk.face; }), { step: 15, ph: '°' }))) : null,
      k.do === 'emote' ? F('Emote', sel(k.value, EMOTE_KINDS.map((x) => [x, x[0].toUpperCase() + x.slice(1)]), (v) => up('Emote', (kk) => { kk.value = v; }))) : null,
      h('div', { class: 'hint' }, moving ? 'Starts from wherever the actor is at that moment. Drag points in the level; click the line to add one.' : k.do === 'appear' || k.do === 'vanish' ? 'Shows or hides the actor at this moment.' : ''));
    return;
  }
  const up = (label, fn) => setField(label, fn);
  if (s.k === 'words') {
    const sp = speakersOf(ed);
    fill(el, head('Caption', 'info'),
      F('Who', sel(it.who || '', [['', 'Nobody (narration)'], ['@hero', 'The hero'], ...sp.map((x) => [x.name, x.name])], (v) => up('Caption speaker', (w) => setOr(w, 'who', v)))),
      h('textarea', { rows: 3, placeholder: 'What appears on screen', onchange: (e) => up('Caption text', (w) => { w.text = e.target.value; }) }, String(it.text || '')),
      h('div', { class: 'row' }, F('At', num(it.at, (v) => up('Retime caption', (w) => { w.at = Math.max(0, v || 0); }), { min: 0 })), F('Length', num(it.dur, (v) => up('Caption length', (w) => setOr(w, 'dur', v)), { min: 0.4, ph: 'auto' }))),
      chk(!!it.wait, 'Wait for a button press', (v) => up('Caption wait', (w) => setOr(w, 'wait', v || undefined)), 'The cutscene pauses on this line until the player presses a button'));
    return;
  }
  if (s.k === 'signal') {
    fill(el, head('Signal', 'link'),
      F('Channel', txt(it.channel, (v) => up('Signal channel', (x) => setOr(x, 'channel', v.trim())), 'e.g. door'), 'Doors, lifts and rules listening to this channel react'),
      chk(it.pulse !== false, 'Quick pulse (off again after a moment)', (v) => up('Signal pulse', (x) => { x.pulse = v; }), 'Untick to switch the channel on and leave it on'),
      F('Sets flag', txt(it.flag, (v) => up('Signal flag', (x) => setOr(x, 'flag', v.trim())), 'optional'), 'Rules can check this game flag later'),
      F('At', num(it.at, (v) => up('Retime signal', (x) => { x.at = Math.max(0, v || 0); }), { min: 0 })));
    return;
  }
  if (s.k === 'sound') {
    const level=ed.store.getLevel(),shelf=availableSongs(level);
    const songs=[...levelSongs(level),...shelfOptions(shelf)],cues=cueTimes(level);
    const choose=value=>chooseLocal(ed,value,shelf,({track,update})=>{
      const scene=cur(),item=selItem(scene);
      if(!scene||!item)return;
      item.value=track;
      commitCs('Choose song',scene,undefined,update);
    });
    fill(el, head('Sound', 'music'),
      F('Kind', seg(it.kind || 'sfx', [['sfx', 'Effect'], ['music', 'Music'], ['silence', 'Silence']], (v) => up('Sound kind', (x) => { x.kind = v; }))),
      it.kind !== 'silence' ? F(it.kind === 'music' ? 'Track' : 'Sound', txt(it.value, (v) => up('Sound', (x) => setOr(x, 'value', v.trim())), it.kind === 'music' ? 'e.g. boss' : 'e.g. whoosh')) : null,
      it.kind==='music'||it.kind==='silence'?chk(it.duringScene,'Only while this scene plays',
        v=>up('Scene music',x=>setOr(x,'duringScene',v||undefined)),
        'Release on the last shot or a skip. Any music rule underneath is kept.'):null,
      it.kind==='music'&&songs.length ? F('Saved songs',sel(it.value,[['','Choose song…'],...songs],v=>{if(v)choose(v)})):null,
      cues.length ? F('Snap to cue',sel('',[['','From scene start…'],...cues.map(({sec,name},i)=>[String(i),name+' · '+sec+' s'])],v=>{if(v!=='')up('Snap sound to cue',x=>x.at=cues[+v].sec)}),'Using the level theme from time zero'):null,
      F('At', num(it.at, (v) => up('Retime sound', (x) => { x.at = Math.max(0, v || 0); }), { min: 0 })));
    return;
  }
  if (s.k === 'screen') {
    fill(el, head(FX_LABEL[it.fx] || 'Screen', 'sun'),
      F('Effect', sel(it.fx, SCREEN_FX.map((x) => [x, FX_LABEL[x]]), (v) => up('Screen effect', (x) => { x.fx = v; if (v === 'title' && !x.text) x.text = 'Title'; }))),
      it.fx === 'title' ? F('Text', txt(it.text, (v) => up('Title text', (x) => { x.text = v; }))) : null,
      it.fx === 'title' ? F('Small text', txt(it.sub, (v) => up('Title subtext', (x) => setOr(x, 'sub', v)), 'optional')) : null,
      it.fx === 'title' ? F('Colour', h('input', { type: 'color', value: it.color || '#ffffff', style: { height: '28px', width: '100%', border: 0, background: 'none' }, onchange: (e) => up('Title colour', (x) => { x.color = e.target.value; }) })) : null,
      it.fx === 'shake' ? F('Strength', h('input', { type: 'range', min: 0.1, max: 1.5, step: 0.05, value: it.value ?? 0.5, onchange: (e) => up('Shake strength', (x) => { x.value = +e.target.value; }) })) : null,
      h('div', { class: 'row' }, F('At', num(it.at, (v) => up('Retime screen effect', (x) => { x.at = Math.max(0, v || 0); }), { min: 0 })), it.fx !== 'letterboxOn' && it.fx !== 'letterboxOff' ? F('Length', num(it.dur, (v) => up('Effect length', (x) => setOr(x, 'dur', v)), { min: 0.1, ph: 'auto' })) : null));
    return;
  }
  fill(el, head('Item'));
}

// ------------------------------------------------------------------ entry points
export function openCutsceneEditor(ed, name, o = {}) {
  S.ed = ed;
  if (o.create && !name) { if (!ed.ui?.openPanel?.('cutscene')) return; createCutscene('empty'); return; }
  if (name && allCs(ed)[name] !== undefined) { if (S.name !== name) { stopPreview(); disposeWidget(); S.sel = null; S.t = 0; } S.name = name; }
  ed.ui?.openPanel?.('cutscene'); render();
}
function hookStore(ed) {
  if (ed.__csHooked) return; ed.__csHooked = true;
  ed.store.on?.('ext', () => { if (S.applying || S.dragBase) return; if (S.open) render(); });
  ed.store.on?.('reset', () => { stopPreview(); disposeWidget(); S.name = null; S.sel = null; S.t = 0; if (S.open) render(); });
}
if (typeof document !== 'undefined') {
  registerPanel({
    id: 'cutscene', title: 'Cutscene', icon: 'camera', dock: 'bottom', order: 60, keywords: 'cutscene camera shot cinematic timeline story director',
    tip: 'Camera shots, actors, captions and signals on a timeline',
    build(el, ed) { hookStore(ed); installGestures(ed); buildView(el, ed); },
    onShow(el, ed) { S.open = true; S.ed = ed; ed.ui?.root?.classList.add('cs-wide'); document.querySelector('.tb-editor')?.classList.add('cs-wide'); requestAnimationFrame(() => render()); },
    onHide(el, ed) { S.open = false; stopPreview(); disposeWidget(); S.pick = null; closePop(); document.querySelector('.tb-editor')?.classList.remove('cs-wide'); },
    update(dt, el, ed) {
      if (S.widget) { try { S.widget.update(dt); } catch (e) {} }
      if (!S.preview) return;
      const d = cur(); if (!d) { stopPreview(); return; }
      const C = compiled(d);
      const now = performance.now(); const rdt = Math.min(0.25, Math.max(dt, (now - (S.lastNow || now)) / 1000)); S.lastNow = now;
      if (S.playing) {
        S.t += rdt;
        if (S.t >= C.length) { S.t = C.length; S.playing = false; S.endT = 0.9; syncBar(); }
      } else if (S.endT > 0) { S.endT -= dt; if (S.endT <= 0) { applyPreview(d); stopPreview(); updateTime(C); return; } }
      applyPreview(d); updateTime(C);
    },
  });
  globalThis.__tbCutsceneEditor = { open: openCutsceneEditor, createCutscene: (ed, kind) => { S.ed = ed; return createCutscene(kind); }, state: S };
}
