// Wave 3 W3-02: kart TRACK BUILDING in the editor (loaded on demand by the selection actions / commands that
// src/parts/kit_kart_track.js registers, so the editor never pays for it until a maker touches a kart piece).
//   openNextPicker(ed, parts, btn)  "Next piece": a menu of every track piece by family; the pick snaps onto the selected
//                                   piece's open end (main branch first), matching its width, theme and edges; repeat-last on top
//   snapSelected(ed, parts)         "Snap to track": moves the selected piece so its entry sits on the nearest free open end
//   closeLoop(ed, parts)            "Close the loop": fits a Connector from the open end back to the start grid (or nearest free entry)
//   driveFromHere(ed, parts)        "Drive from here": play-tests with the hero already in a kart on this piece
//   placeStarter(ed)                command: drops a ready-made closed circuit (grid, kicker, 4 corners) with a kart in front of the camera
//   trackDoctor(ed)                 command: bakes the track like play mode does and lists open ends, gaps, sharp joins, OVERLAPS,
//                                   missing grid / kart
// Overlap rule (fx_kart): two road surfaces may never share space (z-fighting decks, a deck through a deck, karts flicking between
// them). Next piece, Snap and Close the loop REFUSE a placement that would clash (the toast says what to do: bridge over with a Ramp
// Up, or pick another piece); the starter circuit is placed where it is clear; a piece dragged into another by hand is outlined in
// red (live, while the editor is open) and listed by the Track Doctor. Detection: findOverlaps() in ./index.js (headroom OVERLAP_CLEAR).
// Drawn tracks: the Ribbon tool's road / track / bridge / halfpipe / tube profiles are baked by the same track service, so a spline
// drawn with it is a kart track too (karts stick to its banks and tubes; the race follows it).
import * as THREE from 'three';
import { pieceSockets, placeOnSocket, connectorBetween, KT_FAMILIES, KT_PIECES, starterTrack, pieceGeom, isTrackPiece, isGridPiece, localToWorld, DECK_Y, kartZoneOf } from '../../../parts/kit_kart_track.js';
import { isKartPiece } from '../../../parts/ownKarts.js';
import { popMenu } from '../../../editor/dom.js';
import { PatchParts, xform } from '../../../editor/History.js';
import { glyphText } from '../../../input/glyphs.js';
import { createTrack, OVERLAP_CLEAR } from './index.js';
import { requestDrive } from '../physics/index.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const toast = (ed, t, k = 'info', ms = 1800) => { try { ed.ui?.toast?.(t, k, ms); } catch (e) { /* */ } };
let lastType = null;
const INHERIT = ['theme', 'surface', 'edgeL', 'edgeR', 'verge', 'supports'];

// every socket of every track piece in the level, with which ones are joined
function allSockets(ed, exceptId = null) {
  const list = [];
  for (const p of ed.store.parts) { if (!isTrackPiece(p.type) || p.id === exceptId) continue; for (const s of pieceSockets(p)) list.push({ ...s, part: p }); }
  for (const a of list) a.joined = list.some((b) => b.part !== a.part && b.type !== a.type && dist(a.pos, b.pos) < 0.8);
  return list;
}
const freeOuts = (ed, part) => { const all = allSockets(ed); return all.filter((s) => s.part.id === part.id && s.type === 'out' && !s.joined).sort((a, b) => (a.role === 'main' ? 0 : 1) - (b.role === 'main' ? 0 : 1) || (a.virtual ? 1 : 0) - (b.virtual ? 1 : 0)); };

// ------------------------------------------------------------------ overlap validation
const yawOf = (p) => ((p.rot || 0) * Math.PI) / 2 + ((p.yaw || 0) * Math.PI) / 180;
const entOf = (p) => ({ part: p, pos: { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, yaw: yawOf(p), scale: { x: p.scale?.[0] || 1 }, alive: true });
const isRoad = (p) => isTrackPiece(p.type) || p.type === 'terrain_ribbon';
// bake a list of parts (no world needed) and return the road clashes; only = ids of parts whose clashes matter (null: all)
export function overlapsOf(parts, only = null) {
  const T = createTrack(null, { entities: parts.filter(isRoad).map(entOf) }); T.ensure();
  const list = T.overlaps(only ? { only: new Set(only) } : undefined);
  return { T, list };
}
const nameOf = (p) => (p?.type || 'piece').replace(/^kt_/, '').replace(/_/g, ' ');
function clashText(r) { return r.kind === 'coplanar' ? `${nameOf(r.a.part)} and ${nameOf(r.b.part)} lie in the same place` : `${nameOf(r.a.part)} runs ${r.dy.toFixed(1)} m from ${nameOf(r.b.part)} (needs ${OVERLAP_CLEAR} m headroom)`; }
// would adding / moving `cand` (part objects with ids) make roads clash? -> clashes that involve them
function clashesWith(ed, cand) {
  const ids = new Set(cand.map((p) => p.id)); const parts = ed.store.parts.filter((p) => !ids.has(p.id)).concat(cand);
  return overlapsOf(parts, [...ids]).list;
}
// red outline of every clash (live): translucent red strips over both roads where they overlap
let watching = null;
function overlayGroup(ed) { const host = ed.scene3d?.overlay; if (!host) return null; let g = host.getObjectByName('kt-overlaps'); if (!g) { g = new THREE.Group(); g.name = 'kt-overlaps'; host.add(g); } return g; }
const RED = new THREE.MeshBasicMaterial({ color: 0xff2f45, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
export function showOverlaps(ed, res) {
  const g = overlayGroup(ed); if (!g) return 0; for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose?.(); }
  const { T, list } = res; if (!list.length) return 0;
  const pos = [];
  for (const r of list) for (const side of [r.a, r.b]) {
    const seg = T.segs[side.seg]; if (!seg) continue; const s0 = Math.max(0, side.s0 - 1.5), s1 = Math.min(seg.len, side.s1 + 1.5); const n = Math.max(1, Math.ceil((s1 - s0) / 1));
    for (let k = 0; k < n; k++) {
      const a = s0 + ((s1 - s0) * k) / n, b = s0 + ((s1 - s0) * (k + 1)) / n; const fa = T.frame(seg, a, {}), fb = T.frame(seg, b, {});
      const q = (f, u) => { const sp = T.surfacePoint(seg, f === fa ? a : b, u, 0.12, {}); return sp.pos; };
      const a0 = q(fa, -fa.W / 2), a1 = q(fa, fa.W / 2), b0 = q(fb, -fb.W / 2), b1 = q(fb, fb.W / 2);
      pos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(geo, RED); m.renderOrder = 999; m.raycast = () => {}; g.add(m); return list.length;
}
// live check while the editor is open: any track change re-checks (debounced) and redraws the red outline
function watch(ed) {
  if (watching === ed || !ed?.store?.on) return; watching = ed; let tm = null; let lastN = 0;
  const kick = (ps) => {
    if (ps && !ps.some?.((p) => isRoad(p))) return; clearTimeout(tm);
    tm = setTimeout(() => { try { const res = overlapsOf(ed.store.parts); const n = showOverlaps(ed, res); if (n > lastN) toast(ed, `Road overlap: ${clashText(res.list[0])}. Move it, or bridge over with a Ramp Up (Track Doctor lists them)`, 'bad', 3200); lastN = n; } catch (e) { /* */ } }, 160);
  };
  for (const ev of ['added', 'changed', 'removed']) ed.store.on(ev, kick); ed.store.on('reset', () => kick(null));
  kick(null);
}

function newPieceOn(ed, sock, type, from) {
  const def = ed.def(type); const props = { ...(ed.defaultProps?.(def) || {}) };
  for (const k of INHERIT) if (from?.props?.[k] != null && def?.props?.[k]) props[k] = from.props[k];
  if (def?.props?.width && sock.w) props.width = r3(sock.w);
  const place = placeOnSocket(sock, type, props); if (place.pitchIn) props.pitchIn=r3(place.pitchIn); else delete props.pitchIn; if (place.rollIn) props.rollIn = r3(place.rollIn);
  return { type, pos: place.pos.map(r3), rot: 0, yaw: r3(place.yaw), scale: [1, 1, 1], props };
}

export function openNextPicker(ed, parts, btn) {
  const part = parts?.[0]; if (!part) return;
  const outs = freeOuts(ed, part);
  if (!outs.length) { toast(ed, 'This piece has no free open end: select the last piece of the track'); return; }
  const sock = outs[0];
  watch(ed);
  const add = (type) => {
    const np = newPieceOn(ed, sock, type, part);
    const clash = clashesWith(ed, [{ ...np, id: '__kt_probe' }]);
    if (clash.length) { lastType = type; toast(ed, `${ed.def(type)?.label || 'That piece'} would run into the track here (${clashText(clash[0])}). Pick another piece, or climb first with a Ramp Up to bridge over`, 'bad', 3600); return; }
    const added = ed.addParts([np], 'Add track piece');
    if (added?.length) { lastType = type; ed.setSelection([added[0].id]); ed.sound?.('place'); if (outs.length > 1) toast(ed, `Added. This piece has ${outs.length - 1} more open end${outs.length > 2 ? 's' : ''}`, 'info', 1600); }
  };
  const fams = KT_FAMILIES.filter(([id]) => KT_PIECES.some((k) => k.family === id && k.ribbon));
  const sections = [];
  if (lastType && ed.def(lastType)) sections.push({ title: 'Again', items: [{ id: 'again', label: ed.def(lastType).label, sub: 'Repeat the last piece', icon: 'plus', run: () => add(lastType) }] });
  for (const [fid, flabel] of fams) sections.push({ title: flabel, items: KT_PIECES.filter((k) => k.family === fid && k.ribbon).map((k) => ({ id: k.id, label: k.label, sub: ed.def(k.id)?.description, icon: 'plus', run: () => add(k.id) })) });
  try { popMenu(ed.ui.uiRoot, btn || { left: ed.mouse?.x ?? 40, top: ed.mouse?.y ?? 40, right: ed.mouse?.x ?? 40, bottom: ed.mouse?.y ?? 40 }, sections, { columns: 3, cls: 'kt-next' }); }
  catch (e) { add(lastType || 'kt_straight'); }
}

export function snapSelected(ed, parts) {
  const part = parts?.[0]; if (!part) return;
  const ins = pieceSockets(part).filter((s) => s.type === 'in'); if (!ins.length) { toast(ed, 'This piece has no entry to snap'); return; }
  const outs = allSockets(ed, part.id).filter((s) => s.type === 'out' && !s.joined && !s.virtual);
  let best = null, bd = 30;
  for (const s of outs) { const d = dist(s.pos, ins[0].pos); if (d < bd) { bd = d; best = s; } }
  if (!best) { toast(ed, 'No open track end within 30 m'); return; }
  const place = placeOnSocket(best, part.type, part.props || {});
  const before = [{ id: part.id, patch: xform(part) }];
  const props = { ...(part.props || {}) }; if (place.pitchIn) props.pitchIn=r3(place.pitchIn); else delete props.pitchIn; if (place.rollIn) props.rollIn = r3(place.rollIn); else delete props.rollIn;
  const after = [{ id: part.id, patch: { ...xform(part), pos: place.pos.map(r3), rot: 0, yaw: r3(place.yaw), props } }];
  watch(ed);
  const clash = clashesWith(ed, [{ ...part, pos: place.pos.map(r3), rot: 0, yaw: r3(place.yaw), props }]);
  if (clash.length) { toast(ed, `Snapping there would overlap the track (${clashText(clash[0])}): pick another open end or reshape the track`, 'bad', 3200); return; }
  ed.history.push(new PatchParts(before, after, 'Snap to track')); ed.sound?.('place'); toast(ed, 'Snapped onto the track', 'good', 1100);
}

export function closeLoop(ed, parts) {
  const part = parts?.[0]; if (!part) return;
  const outs = freeOuts(ed, part).filter((s) => !s.virtual); if (!outs.length) { toast(ed, 'Select the piece with the open end'); return; }
  const out = outs[0]; const all = allSockets(ed);
  const ins = all.filter((s) => s.type === 'in' && !s.joined && s.part.id !== part.id);
  const grid = ins.find((s) => s.part.type === 'kt_grid') || ins.find((s) => isGridPiece(s.part));
  const target = grid || ins.sort((a, b) => dist(a.pos, out.pos) - dist(b.pos, out.pos))[0];
  if (!target) { toast(ed, 'No free track start to close onto'); return; }
  const props = connectorBetween(out, target); const np = newPieceOn(ed, out, 'kt_connector', part); Object.assign(np.props, props);
  const g = pieceGeom({ ...np, id: 'probe' }); const len = g?.segs?.[0]?.len || 0;
  if (!g || !(len > 0.5) || len > 600) { toast(ed, 'Those ends are too far apart for one connector: add pieces first', 'bad', 2200); return; }
  // a connector whose ends do not face each other folds back over itself or over the track: refuse, say how to fix it
  watch(ed);
  const clash = clashesWith(ed, [{ ...np, id: '__kt_close' }]);
  if (clash.length) { toast(ed, `A connector here would fold over the track (${clashText(clash[0])}). Add pieces until the open end faces the start, then close the loop`, 'bad', 3800); return; }
  const added = ed.addParts([np], 'Close the loop'); if (added?.length) { ed.setSelection([added[0].id]); toast(ed, `Loop closed with a ${Math.round(len)} m connector`, 'good', 1600); }
}

export function driveFromHere(ed, parts) {
  const part = parts?.[0]; if (!part) return;
  const g = pieceGeom(part); const s0 = g?.segs?.[0]; if (!s0) return;
  const at = localToWorld(part, [s0.P[Math.min(4, s0.n - 1)][0], s0.P[Math.min(4, s0.n - 1)][1], s0.P[Math.min(4, s0.n - 1)][2]]);
  const t = s0.T[Math.min(4, s0.n - 1)]; const yl = Math.atan2(t[0], t[2]); const yaw = yl + ((part.yaw || 0) * Math.PI) / 180 + ((part.rot || 0) * Math.PI) / 2;
  if (!ed.store.parts.some((p) => isKartPiece(p.type))) {
    ed.addParts([{ type: 'ladmobile', pos: at.map(r3), rot: 0, yaw: r3((yaw * 180) / Math.PI), scale: [1, 1, 1], props: { ...(ed.defaultProps?.(ed.def('ladmobile')) || {}) } }], 'Add a kart');
    toast(ed, 'Added a Ladmobile to drive', 'info', 1400);
  }
  requestDrive({ pos: at, yaw, t: Date.now() });
  const side = [at[0] + Math.cos(yaw) * 2.5, at[1] + 0.6, at[2] - Math.sin(yaw) * 2.5];
  try { ed.cancelGesture?.(); ed.autosave?.flush?.(); } catch (e) { /* */ }
  if (ed.deps?.onPlay) ed.deps.onPlay({ spawnAt: new THREE.Vector3(...side), spawnYaw: yaw }); else ed.play?.();
}

export function placeStarter(ed) {
  const c = ed.cam?.goalTarget || { x: 0, y: 0, z: 0 }; const y = Number.isFinite(ed.layerY) ? ed.layerY : c.y || 0;
  // the starter never lands on existing road: try the spot in front of the camera, then rings of spots around it
  watch(ed);
  let list = null;
  for (let ring = 0; ring <= 3 && !list; ring++) for (let k = 0; k < (ring ? 8 : 1) && !list; k++) {
    const a = (k / 8) * Math.PI * 2, d = ring * 130; const cand = starterTrack([r3(c.x - 40 + Math.cos(a) * d), y, r3(c.z - 6 + Math.sin(a) * d)], 0).map((p, i) => ({ ...p, id: '__st' + i }));
    if (!clashesWith(ed, cand).length) list = cand;
  }
  if (!list) { toast(ed, 'No clear space for a starter circuit near the camera: move the view to open ground', 'bad', 3000); return; }
  list = list.map((p) => ({ ...p, id: null }));
  if (!ed.store.parts.some((p) => p.type === 'start')) { const k = list.find((p) => isKartPiece(p.type)); if (k) list.push({ type: 'start', pos: [k.pos[0] + 4, k.pos[1] + 0.5, k.pos[2]], rot: 0, yaw: k.yaw, scale: [1, 1, 1], props: {} }); }
  const added = ed.addParts(list, 'Kart starter track');
  if (added?.length) { ed.setSelection(added.map((p) => p.id)); ed.focusSelection?.(); toast(ed, glyphText('Starter circuit placed. Select a piece and use Next piece to change it; in play, {action} hops into the kart', { html: false }), 'good', 3200); }
}

// ------------------------------------------------------------------ Track Doctor
export function diagnose(level) {
  const ents = (level.parts || []).filter((p) => isTrackPiece(p.type) || p.type === 'terrain_ribbon' || kartZoneOf(p)).map((p) => ({ part: p, pos: { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, yaw: ((p.rot || 0) * Math.PI) / 2 + ((p.yaw || 0) * Math.PI) / 180, scale: { x: p.scale?.[0] || 1 }, alive: true }));
  const T = createTrack(null, { entities: ents }); T.ensure(); const issues = [];
  if (!T.segs.length) return { stats: T.stats(), issues: [{ kind: 'empty', text: 'No kart track pieces yet: use "New kart track" or place a Start Grid', part: null }] };
  for (const s of T.segs) {
    if (!s.next.length && !s.gapNext?.length && !s.closed && s.part && pieceGeom(s.part)?.segs?.[s.k]?.open?.end !== false) issues.push({ kind: 'open', text: `${s.part.type.replace('kt_', '')}: open end (karts fly off here)`, part: s.part });
    for (const n of s.next) { const B = T.segs[n]; const d = s.T[s.n - 1][0] * B.T[0][0] + s.T[s.n - 1][1] * B.T[0][1] + s.T[s.n - 1][2] * B.T[0][2]; if (d < 0.97) issues.push({ kind: 'kink', text: `${s.part.type.replace('kt_', '')} -> ${B.part.type.replace('kt_', '')}: sharp join (${Math.round((Math.acos(Math.min(1, d)) * 180) / Math.PI)} deg)`, part: B.part }); }
  }
  // near misses: an open end that almost meets a free start
  for (const s of T.segs) { if (s.next.length || s.closed) continue; const e = s.P[s.n - 1]; for (const B of T.segs) { if (B === s || B.prev.length) continue; const d = dist(e, B.P[0]); if (d > 0.4 && d < 4) issues.push({ kind: 'gap', text: `${s.part.type.replace('kt_', '')}: ${d.toFixed(1)} m from the next piece (use Snap to track)`, part: s.part }); } }
  for (const r of T.overlaps()) issues.push({ kind: 'overlap', text: `Overlap: ${clashText(r)}`, part: r.b.part || r.a.part });
  if (!T.segs.some((s) => s.partType === 'kt_grid' || (s.part && isGridPiece(s.part)))) issues.push({ kind: 'grid', text: 'No Start Grid: races start at the first piece', part: null });
  if (!T.closed) issues.push({ kind: 'loop', text: 'The main route is not a closed loop (fine for a sprint)', part: null });
  if (!(level.parts || []).some((p) => isKartPiece(p.type))) issues.push({ kind: 'kart', text: 'No kart to drive in the level', part: null });
  return { stats: T.stats(), issues };
}
export function trackDoctor(ed, btn) {
  watch(ed);
  const { stats, issues } = diagnose(ed.store.getLevel ? ed.store.getLevel() : ed.store.level);
  const head = `${stats.segs} road sections, ${Math.round(stats.length)} m${stats.closed ? ', closed loop' : ''}`;
  const items = issues.length ? issues.slice(0, 24).map((it, i) => ({ id: 'iss' + i, label: it.text, icon: it.kind === 'open' || it.kind === 'gap' || it.kind === 'overlap' ? 'warn' : 'info', run: () => { if (it.part) { ed.setSelection([it.part.id]); ed.focusSelection?.(); } } }))
    : [{ id: 'ok', label: 'All good: every piece joins up', icon: 'check', run: () => {} }];
  try { popMenu(ed.ui.uiRoot, btn || { left: 80, top: 80, right: 80, bottom: 80 }, [{ title: 'Track Doctor: ' + head, items }], { width: 460 }); }
  catch (e) { toast(ed, head + (issues.length ? ` (${issues.length} notes)` : ''), issues.length ? 'info' : 'good', 2600); }
  return { stats, issues };
}

// An editable flight path in the same coordinate frame used by the kart.
import { gravityPresets, parseGravity } from '../../../parts/kit_kart_track.js';
import { h } from '../../../editor/dom.js';
export function shapeGravity(ed, [part]) {
  if (part?.type !== 'kt_gravity_run') return;
  const modal=ed.ui.modal, props={...part.props};
  let yaw=0.62, tilt=0.36, drag=null, segment=null;
  const canvas=h('canvas',{width:920,height:600,style:{width:'100%',background:'#15274a',borderRadius:'15px',touchAction:'none',cursor:'grab'}});
  const info=h('div',{style:{padding:'7px 2px',fontWeight:'bold'}});
  const button=(label,fn)=>h('button',{type:'button',class:'tb-btn',onclick:fn},label);
  const text=h('textarea',{id:'gravity-steps','aria-label':'Road commands',spellcheck:'false',style:{width:'100%',height:'145px',resize:'vertical',padding:'10px',border:'2px solid #cfdbef',borderRadius:'9px',font:'bold 14px/1.5 monospace'}});
  const select=h('select',{'aria-label':'Road templates',style:{width:'100%',padding:'7px',borderRadius:'8px'}},h('option',{value:''},'Load a template…'), ...Object.keys(gravityPresets).map(k=>h('option',{value:k},k)));
  const group=(...nodes)=>h('div',{style:{display:'flex',flexWrap:'wrap',gap:'5px',alignItems:'center',margin:'6px 0'}},...nodes);
  const insert=(s)=>{text.value=(text.value.trim()+'\n'+s).trim();text.scrollTop=text.scrollHeight;update();};
  const load=s=>{text.value=s.split(/;\s*/).join('\n');update();};
  const route=()=>text.value.trim().split(/[;\n]+/).map(s=>s.trim()).filter(Boolean).join('; ');
  const apply=button('Apply road',()=>{
    const patch={...xform(part),props:{...props,route:route()}};
    const clash=clashesWith(ed,[{...part,...patch}]);
    if(clash.length){info.textContent=clashText(clash[0])+'. Adjust the route first.';return;}
    ed.history.push(new PatchParts([{id:part.id,patch:xform(part)}],[{id:part.id,patch}],'Shape gravity run'));
    modal.close();ed.sound?.('place');watch(ed);
  });
  function draw(){
    if(!segment)return;
    const s=segment,c=canvas.getContext('2d'), W=canvas.width,H=canvas.height;
    c.clearRect(0,0,W,H);
    const project=([x,y,z])=>{
      const d=x*Math.sin(yaw)+z*Math.cos(yaw);
      return [x*Math.cos(yaw)-z*Math.sin(yaw),-y*Math.cos(tilt)+d*Math.sin(tilt),d*Math.cos(tilt)+y*Math.sin(tilt)];
    };
    const edges=s.P.map((p,i)=>[-1,1].map(side=>project(p.map((x,j)=>x+side*s.L[i][j]*s.W[i]/2))));
    const points=edges.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const x0=Math.min(...xs),y0=Math.min(...ys),dx=Math.max(...xs)-x0,dy=Math.max(...ys)-y0;
    const k=Math.min((W-120)/(dx||1),(H-120)/(dy||1));
    const xy=p=>[W/2+k*(p[0]-x0-dx/2),H/2+k*(p[1]-y0-dy/2)];
    const path=(ps,color,width=0)=>{c.beginPath();ps.forEach(p=>c.lineTo(...xy(p)));if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke();}else{c.closePath();c.fillStyle=color;c.fill();}};
    const order=edges.slice(1).map((_,i)=>i+1).sort((a,b)=>edges[a][0][2]-edges[b][0][2]);
    for(const i of order){
      const [a,b]=edges[i-1],[d,e]=edges[i];
      const fill=s.U[i][1]<-0.1?'#b18cf8':Math.abs(s.U[i][1])<0.55?'#ffb65a':'#55c5db';
      path([a,b,e,d],fill);path([a,b,e,d,a],fill,1);
      path([a,d],'#dfffff',3);path([b,e],'#dfffff',3);
      if(Math.floor(s.S[i]/3)%2===0)path([project(s.P[i-1]),project(s.P[i])],'#234469',3);
    }
    for(const i of [0,s.n-1]){
      const [x,y]=xy(project(s.P[i]));
      c.fillStyle=i?'#ffd254':'#93ffad';c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.fill();
      c.font='bold 22px system-ui';c.textAlign='center';c.fillText(i?'OUT':'IN',x,y-18);
    }
  }
  function update(){
    const errors=parseGravity(text.value,props.width??12).errors;
    apply.disabled=!!errors.length;
    if(errors.length){info.textContent=errors[0];return;}
    segment=pieceGeom({...part,props:{...props,route:route()}}).segs[0];
    const heights=segment.P.map(p=>p[1]-DECK_Y);
    info.textContent=Math.round(segment.len)+' m long  ·  '+Math.round(Math.min(...heights))+' to '+Math.round(Math.max(...heights))+' m high  ·  Exit '+Math.round(Math.asin(segment.T.at(-1)[1])*180/Math.PI)+'°';
    draw();
  }
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,tilt];canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(drag){yaw=drag[2]+(e.clientX-drag[0])/100;tilt=drag[3]+(e.clientY-drag[1])/100;draw();}};
  canvas.onlostpointercapture=()=>{drag=null;};
  select.onchange=()=>{if(select.value)load(gravityPresets[select.value]);select.value='';};
  text.oninput=update;
  const stepButtons=Object.entries({'Straight':'line 18','Climb':'pitch 90 16','Dive':'pitch -90 16','Left':'turn 45 25','Right':'turn -45 25','Twist':'roll 90 38','Spiral':'spiral 1 25 90'}).map(([label,op])=>button('+ '+label,()=>insert(op)));
  const body=h('div',{style:{display:'grid',gridTemplateColumns:'1.25fr 1fr',gap:'20px'}},
    h('div',{},canvas,info,group(...[['Top',0,Math.PI/2],['Side',Math.PI/2,0],['Orbit',0.62,0.36]].map(([label,y,t])=>button(label,()=>{yaw=y;tilt=t;draw();}))),
      'Drag to orbit. Blue is level, gold is vertical, violet is inverted.'),
    h('div',{},select,group(...stepButtons),text,
      h('div',{style:{fontSize:'13px',lineHeight:'1.5'}},'Edit metres and degrees directly. Turn and pitch take angle, radius. Pitch also accepts a sideways offset. Roll takes angle, distance. Spiral takes turns, radius, distance. Negative angles reverse direction.')));
  const card=modal.show({title:'Shape road · Gravity Run',iconName:'flag',body,foot:group(button('Cancel',()=>modal.close()),apply)});
  card.style.width='min(980px,95vw)';
  load(props.route||gravityPresets['Sky bridge']);
}
