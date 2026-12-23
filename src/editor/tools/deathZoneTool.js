// The Death Zones mode: opened from Level settings ("Death zones") or the command palette. The level's boundary is drawn in the
// world as red striped walls. Every face can be switched on, dragged, typed or told to follow the outermost piece on its side;
// the panel on the right also holds the long-fall rule. What the data means and what happens in play: src/play/deathZones.js.
//
//   zoneInfo(ed) -> { zones, planes, bounds, issues }  cached until the level changes (Level settings, "Test here", Motion panel)
import * as THREE from 'three';
import { registerTool } from './registry.js';
import { injectCss } from './pathWidget.js';
import { screenOf, worldPx, rayAxisT, ovGroup, ovDispose, ovLine, ovArrow } from '../Brushes.js';
import { h, kbdHtml } from '../dom.js';
import { icon } from '../icons.js';
import { FACES, FACE, LIMIT, LOST, readZones, zonesPatch, levelBounds, partBounds, countsAsPiece, resolveZones, faceAt, zoneSummary } from '../../play/deathZones.js';

const RED = 0xff3b4e, HOT = 0xffd23f;
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const metres = (v) => String(Math.round(v * 10) / 10).replace('-', '−') + ' m';
const EMPTY = { min: [-8, 0, -8], max: [8, 4, 8], outer: {} };
const get = (v, axis) => (axis === 0 ? v.x : axis === 1 ? v.y : v.z);

// ------------------------------------------------------------------ what the level's zones come to
const INFO = new WeakMap();
export function zoneInfo(ed) {
  let c = INFO.get(ed);
  if (!c) { INFO.set(ed, (c = {})); for (const ev of ['added', 'removed', 'changed', 'reset', 'settings']) ed.store.on(ev, () => { c.info = null; if (ev !== 'settings') c.bounds = undefined; });
    ed.registry?.onLoaded?.(() => { c.info = null; c.bounds = undefined; }); } // real sizes arrive with a lazy chunk
  if (c.info) return c.info;
  const level = ed.store.getLevel(), def = (t) => ed.def(t);
  if (c.bounds === undefined) c.bounds = levelBounds(level, def);
  const zones = readZones(level.settings), planes = resolveZones(zones, c.bounds);
  return (c.info = { zones, planes, bounds: c.bounds });
}
// Things in the level that these zones would break. Only worked out while the mode is open.
function issuesOf(ed, zones, planes) {
  const out = [], past = (lo, hi) => FACES.find((f) => f.id in planes && (f.sign < 0 ? hi[f.axis] < planes[f.id] : lo[f.axis] > planes[f.id]));
  for (const [a, b] of [['bottom', 'top'], ['left', 'right'], ['back', 'front']]) if (a in planes && b in planes && planes[b] - planes[a] < 2) out.push({ text: `${FACE[a].label} and ${FACE[b].label.toLowerCase()} leave no room to play in.` });
  const level = ed.store.getLevel(), start = level.parts.find((p) => p.type === 'start');
  if (start && past([start.pos[0], start.pos[1] + 0.9, start.pos[2]], [start.pos[0], start.pos[1] + 0.05, start.pos[2]])) out.push({ text: 'The Start is inside a death zone, so the hero dies at once.', ids: [start.id] });
  const tracks = new Map(), ids = [];
  for (const p of level.parts) { const d = ed.def(p.type); if (p.type === 'start' || !d || !countsAsPiece(p.type, d)) continue; const b = partBounds(p, d, level, tracks); if (past(b.min, b.max)) ids.push(p.id); }
  if (ids.length) out.push({ text: ids.length === 1 ? 'One piece is completely inside a death zone.' : `${ids.length} pieces are completely inside a death zone.`, ids });
  if (!Object.keys(planes).length && !zones.fall.on) out.push({ info: true, text: `Nothing ends a fall here. A hero who gets ${LOST} m away from every piece still comes back.` });
  return out;
}

// ------------------------------------------------------------------ the walls
const VS = 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const FS = `
uniform vec3 uCenter, uColor; uniform float uNear, uFar, uAlpha, uTime; uniform int uAxis; varying vec3 vW;
void main(){
  vec2 p = uAxis == 0 ? vW.zy : uAxis == 1 ? vW.xz : vW.xy;
  float fade = 1.0 - smoothstep(uNear, uFar, distance(vW, uCenter));
  float s = (p.x + p.y) / 6.0 - uTime * 0.05, w = fwidth(s), f = abs(fract(s) - 0.5);
  float stripe = mix(smoothstep(0.25 - w, 0.25 + w, f), 0.5, clamp(w * 2.0 - 0.4, 0.0, 1.0));
  float a = mix(0.13, 0.36, stripe) * uAlpha * fade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.62, 0.62), stripe * 0.25), a);
}`;
const wallMat = (axis) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uCenter: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(RED) }, uNear: { value: 40 }, uFar: { value: 140 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uAxis: { value: axis } } });

const ST = { on: false, group: null, walls: {}, chips: {}, el: null, active: 'bottom', hover: null, drag: null, key: '', view: null, issues: null, issueKey: '' };

// zones shown right now: the ones being dragged, else the level's
function shown(ed) {
  const info = zoneInfo(ed); if (!ST.drag) return info;
  return { ...info, zones: ST.drag.zones, planes: resolveZones(ST.drag.zones, info.bounds) };
}
// where the arrow of a face sits: on the face, in front of whatever the camera looks at
function anchor(ed, face, at, planes, box) {
  if (ST.drag?.id === face.id) { const p = [...ST.drag.anchor]; p[face.axis] = at; return p; }
  const p = [0, 1, 2].map((i) => {
    let lo = box.min[i], hi = box.max[i];
    for (const f of FACES) if (f.axis === i && f.id in planes) { if (f.sign < 0) lo = Math.max(lo, planes[f.id]); else hi = Math.min(hi, planes[f.id]); }
    return lo > hi ? (lo + hi) / 2 : clamp(get(ed.cam.target, i), lo, hi);
  });
  p[face.axis] = at; return p;
}
function rebuild(ed) {
  const { zones, planes, bounds } = shown(ed), box = bounds || EMPTY;
  const size = Math.max(...[0, 1, 2].map((i) => box.max[i] - box.min[i])), mid = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2), far = Math.max(160, size * 1.6);
  const key = JSON.stringify([zones, planes, box.min, box.max, ST.active, ST.hover]); if (key === ST.key) return; ST.key = key;
  ovDispose(ST.group); const g = (ST.group = ovGroup(ed, 'death-zones')); ST.walls = {}; ST.arrows = {};
  const span = (i) => { let lo = mid[i] - far, hi = mid[i] + far; for (const f of FACES) if (f.axis === i && f.id in planes) { if (f.sign < 0) lo = planes[f.id]; else hi = planes[f.id]; } return [lo, hi]; };
  for (const f of FACES) {
    if (!(f.id in planes)) continue;
    const [u, v] = [0, 1, 2].filter((i) => i !== f.axis), U = span(u), V = span(v); if (U[0] >= U[1] || V[0] >= V[1]) continue;
    const corner = (a, b) => { const p = [0, 0, 0]; p[f.axis] = planes[f.id]; p[u] = a; p[v] = b; return p; };
    const q = [corner(U[0], V[0]), corner(U[1], V[0]), corner(U[1], V[1]), corner(U[0], V[1])];
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], 3));
    const mat = wallMat(f.axis); mat.userData.ovOwn = true;
    const center = [...mid]; center[f.axis] = planes[f.id]; mat.uniforms.uCenter.value.set(...center); mat.uniforms.uNear.value = Math.max(30, size * 0.7); mat.uniforms.uFar.value = far;
    if (f.id === ST.active) mat.uniforms.uColor.value.set(0xff2038);
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 40; m.frustumCulled = false; m.raycast = () => {}; g.add(m); ST.walls[f.id] = { mesh: m, box: { u, v, U, V } };
    // a bright seam where two faces meet
    for (const e of FACES) if (e.id in planes && e.axis !== f.axis && FACES.indexOf(e) > FACES.indexOf(f)) {
      const k = 3 - e.axis - f.axis, K = span(k), a = [0, 0, 0], b = [0, 0, 0]; a[f.axis] = b[f.axis] = planes[f.id]; a[e.axis] = b[e.axis] = planes[e.id]; a[k] = Math.max(K[0], mid[k] - far * 0.6); b[k] = Math.min(K[1], mid[k] + far * 0.6);
      if (a[k] < b[k]) g.add(ovLine([a, b], RED, { opacity: 0.8, width: 0.25 }));
    }
    const pair = new THREE.Group(), dir = [0, 0, 0]; dir[f.axis] = 1; const col = ST.hover === f.id || ST.active === f.id ? HOT : 0xffffff;
    pair.add(ovArrow([0, 0, 0], dir, 1, col, { thick: 0.07, head: 0.42 }), ovArrow([0, 0, 0], dir.map((x) => -x), 1, col, { thick: 0.07, head: 0.42 }));
    g.add(pair); ST.arrows[f.id] = pair;
  }
  for (const f of FACES) {
    const s = zones.faces[f.id], c = ST.chips[f.id];
    c.className = 'dz-chip' + (s.on ? '' : ' off') + (ST.active === f.id ? ' on' : '') + (ST.hover === f.id ? ' hot' : '');
    c.replaceChildren(...(s.on ? [h('b', {}, f.label), metres(planes[f.id]), s.mode === 'auto' ? h('i', {}, metres(s.gap) + ' past the pieces') : null] : [h('b', {}, '+ ' + f.label)]).filter(Boolean));
  }
}
function placeHandles(ed) {
  const { zones, planes, bounds } = shown(ed), box = bounds || EMPTY, root = ed.ui.root.getBoundingClientRect(), eye = ed.camera.position; ST.spots = {};
  for (const f of FACES) {
    const s = zones.faces[f.id], at = s.on ? planes[f.id] : faceAt(f, { ...s, mode: 'auto' }, box);
    const p = anchor(ed, f, at, planes, box), q = screenOf(ed, p), c = ST.chips[f.id];
    const arrow = ST.arrows[f.id]; if (arrow) { arrow.position.set(...p); arrow.scale.setScalar(worldPx(ed, p, 38)); }
    c.style.display = q.ok ? '' : 'none'; if (!q.ok) continue;
    const hw = c.offsetWidth / 2 + 4, hh = c.offsetHeight / 2 + 4; let dy = s.on ? 58 : 0;
    for (let n = 0; n < 6; n++) { const o = Object.values(ST.spots).find((t) => Math.abs(t.x - q.x) < t.w + hw && Math.abs(t.y + t.dy - q.y - dy) < t.h + hh - 6); if (!o) break; dy = o.y + o.dy - q.y + o.h + hh - 4; } // names never cover each other
    c.style.transform = `translate(${Math.round(q.x - root.left)}px, ${Math.round(q.y - root.top + dy)}px) translate(-50%, -50%)`;
    ST.spots[f.id] = { x: q.x, y: q.y, dy, w: hw, h: hh, on: s.on };
    // a wall between the camera and the level only gets a hint of colour, so the level stays readable
    const w = ST.walls[f.id]; if (w) { w.mesh.material.uniforms.uAlpha.value = (f.sign * (get(eye, f.axis) - at) > 0 ? 0.4 : 1) * (ST.hover === f.id ? 1.35 : 1); w.mesh.material.uniforms.uTime.value = performance.now() / 1000; }
  }
}
// the face under the mouse: its arrow or name first, then the wall itself where no piece is in front of it
function pick(ed) {
  const m = ed.mouse; let best = null, bd = Infinity;
  for (const f of FACES) {
    const s = ST.spots?.[f.id]; if (!s) continue; const d = Math.hypot(m.x - s.x, m.y - s.y);
    if ((s.on && d < 40) || (Math.abs(m.x - s.x) < s.w && Math.abs(m.y - s.y - s.dy) < s.h)) if (d < bd) { bd = d; best = { id: f.id, on: s.on }; }
  }
  if (best) return best;
  const ray = ed.raycaster.ray, o = [ray.origin.x, ray.origin.y, ray.origin.z], d = [ray.direction.x, ray.direction.y, ray.direction.z], { planes, bounds } = shown(ed); let near = Infinity;
  const box = bounds || EMPTY, reach = Math.max(30, ...[0, 1, 2].map((i) => box.max[i] - box.min[i])) * 1.5;
  for (const f of FACES) {
    const w = ST.walls[f.id]; if (!w || f.sign * (o[f.axis] - planes[f.id]) > 0) continue; // grab walls from the inside only
    const t = (planes[f.id] - o[f.axis]) / d[f.axis]; if (!(t > 0) || t >= near) continue;
    const { u, v, U, V } = w.box, a = o[u] + d[u] * t, b = o[v] + d[v] * t, away = Math.hypot(a - (box.min[u] + box.max[u]) / 2, b - (box.min[v] + box.max[v]) / 2);
    if (a < U[0] || a > U[1] || b < V[0] || b > V[1] || away > reach) continue; near = t; best = { id: f.id, on: true };
  }
  if (best) { const hit = ed.hitPart(true); if (hit && hit.hit.distance < near) return null; }
  return best;
}

// ------------------------------------------------------------------ changes (each one is a single undo step)
const copy = (ed) => structuredClone(zoneInfo(ed).zones);
function commit(ed, zones, label) { ed.setSettings(zonesPatch(zones), label); ed.ui.schedulePanel(true); ed.ui.refreshStatus(); }
function change(ed, id, patch, label) { const z = copy(ed); Object.assign(z.faces[id], patch); commit(ed, z, label); }
// move a face to a world coordinate, whichever way it is defined
function moveTo(zones, face, v, bounds) {
  const s = zones.faces[face.id]; v = clamp(v, -LIMIT, LIMIT);
  if (s.mode === 'auto') s.gap = r2(Math.max(0, face.sign * (v - faceAt(face, { mode: 'auto', gap: 0 }, bounds)))); else s.at = r2(v);
}
function toggle(ed, id) {
  const { zones, bounds } = zoneInfo(ed), f = FACE[id], s = zones.faces[id], on = !s.on, patch = { on };
  // a face switched on for the first time appears just outside the pieces, not somewhere among them
  if (on && s.mode === 'fixed' && id !== 'bottom' && !ed.store.getLevel().settings.deathZones?.faces?.[id]) patch.at = Math.round(faceAt(f, { mode: 'auto', gap: 15 }, bounds || EMPTY));
  ST.active = id; ed.sound?.('tool'); change(ed, id, patch, f.label + (on ? ' death zone on' : ' death zone off')); ed.ui.refreshToolModes?.();
}
function setMode(ed, id, mode) {
  const { zones, bounds } = zoneInfo(ed), f = FACE[id], at = faceAt(f, zones.faces[id], bounds), z = copy(ed);
  z.faces[id].mode = mode; moveTo(z, f, mode === 'fixed' ? Math.round(at) : at, bounds); // it stays where it is
  commit(ed, z, f.label + (mode === 'auto' ? ' follows the pieces' : ' stays put'));
}
function select(ed, id) { if (ST.active === id) return; ST.active = id; ed.ui.refreshToolModes?.(); ed.ui.schedulePanel(true); }
function nudge(ed, step) {
  const f = FACE[ST.active], info = zoneInfo(ed); if (!info.zones.faces[f.id].on) return;
  const z = copy(ed); moveTo(z, f, info.planes[f.id] + step, info.bounds); commit(ed, z, 'Move ' + f.label.toLowerCase() + ' death zone');
}
function frame(ed) {
  const { planes, bounds } = zoneInfo(ed), box = bounds || EMPTY, b = new THREE.Box3(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max));
  for (const f of FACES) if (f.id in planes) { const c = b.getCenter(new THREE.Vector3()), k = 'xyz'[f.axis], edge = f.sign < 0 ? box.min[f.axis] : box.max[f.axis]; c[k] = edge + clamp(planes[f.id] - edge, -90, 90); b.expandByPoint(c); }
  ed.cam.frameBox(b); ed.cam.goalDist = Math.min(220, ed.cam.goalDist * 1.3); // the panels cover both sides of the view
}

// ------------------------------------------------------------------ the panel
injectCss('dz-css', `
.dz-chips{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.dz-chip{position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:14px;background:#fff;color:var(--ink);font:800 12.5px var(--font);white-space:nowrap;box-shadow:0 0 0 2px #ff3b4e,0 3px 0 rgba(42,50,82,.22)}
.dz-chip b{font-weight:900}.dz-chip i{font-style:normal;color:var(--ink3);font-size:11.5px}
.dz-chip.on{background:#ff3b4e;color:#fff}.dz-chip.on i{color:#ffe0e3}.dz-chip.hot{box-shadow:0 0 0 3px #ffd23f,0 3px 0 rgba(42,50,82,.22)}
.dz-chip.off{background:rgba(255,255,255,.72);box-shadow:0 0 0 1.5px rgba(42,50,82,.25);height:24px;font-size:11.5px;color:var(--ink3)}.dz-chip.off.on{color:#c81f33;background:#fff}
.dz-face{border-radius:12px;padding:5px 8px;margin:0 -4px 4px;cursor:pointer}.dz-face.on{background:#fff0f1;box-shadow:0 0 0 2px #ff9aa4 inset}
.dz-head{display:flex;align-items:center;gap:8px;min-height:30px;font:900 13px var(--font);color:var(--ink)}.dz-head span{flex:1}.dz-head small{font:800 12px var(--font);color:var(--ink3)}
.dz-body{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;padding:4px 0 5px}.dz-body .tb-seg button{flex:1;min-width:0;padding:0 4px}
.dz-warn{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;margin-bottom:8px;border-radius:12px;background:#fff3d6;font:700 12px/1.35 var(--font);color:var(--ink)}.dz-warn.info{background:var(--soft)}
.dz-warn div{flex:1}.dz-warn button{border:0;background:none;padding:0;margin-top:3px;font:900 12px var(--font);color:#c81f33;cursor:pointer;display:block}
`);
// c = { ui, ed, kids, acts, row, sec, control } from PropsPanel
function panel({ ui, ed, kids, acts, row, sec, control }) {
  const { zones, planes, bounds } = zoneInfo(ed);
  const num = (spec, v, set) => control({ type: 'number', step: 0.1, unit: 'm', ...spec }, [v], { live: () => {}, commit: set }, { key: spec.label, label: spec.label, ui });
  const switchOf = (v, set) => control({ type: 'bool' }, [v], { live: () => {}, commit: set });
  kids.push(h('div', { class: 'tb-ph' }, h('div', { class: 'tb-thumb', style: { background: '#ffe3e6', color: '#e3243a' }, html: icon('volume', 28) }), h('div', {}, h('h3', {}, 'Death zones'), h('p', {}, 'Past a red wall, the hero falls and dies. Drag a wall, or set it here.'))));
  const key = JSON.stringify([zones, ST.issueGen]); if (key !== ST.issueKey) { ST.issueKey = key; ST.issues = issuesOf(ed, zones, planes); }
  for (const w of ST.issues) kids.push(h('div', { class: 'dz-warn' + (w.info ? ' info' : '') }, h('span', { html: icon(w.info ? 'info' : 'warn', 16) }), h('div', {}, w.text,
    w.ids ? h('button', { onclick: () => { ed.setTool('select'); ed.setSelection(w.ids); ed.focusSelection(); } }, 'Show me') : null)));
  kids.push(sec('Walls', ...FACES.map((f) => {
    const s = zones.faces[f.id];
    const head = h('div', { class: 'dz-head' }, h('span', {}, f.label), s.on && s.mode === 'auto' ? h('small', {}, 'now ' + metres(planes[f.id])) : null, switchOf(s.on, () => toggle(ed, f.id)));
    const body = !s.on ? null : h('div', { class: 'dz-body' },
      h('div', { class: 'tb-seg' }, [['fixed', 'Stays put'], ['auto', 'Follows pieces']].map(([m, l]) => h('button', { class: s.mode === m ? 'on' : '', 'data-tip': l, 'data-sub': m === 'auto' ? `Keeps its distance from the ${f.outer} piece as you build` : 'Always at the same place', onclick: () => s.mode !== m && setMode(ed, f.id, m) }, l))),
      s.mode === 'auto' ? row('Distance', num({ label: 'Distance', soft: [0, 100], hard: [0, LIMIT] }, s.gap, (v) => change(ed, f.id, { gap: v }, f.label + ' distance')), false, `Metres past the ${f.outer} piece, counting everywhere a moving piece goes`)
        : row(f.axis === 1 ? 'Height' : 'Position', num({ label: f.label, soft: f.sign < 0 ? [-100, 0] : [0, 100], hard: [-LIMIT, LIMIT] }, s.at, (v) => change(ed, f.id, { at: v }, f.label + ' death zone')), false, f.axis === 1 ? 'Height in the world' : `Position along ${f.axis === 0 ? 'left and right (x)' : 'back and front (z)'}`));
    return h('div', { class: 'dz-face' + (ST.active === f.id ? ' on' : ''), dataset: { face: f.id }, onpointerdown: () => { ST.active = f.id; ed.ui.refreshToolModes?.(); } }, head, body);
  }), !bounds ? h('p', { class: 'tb-row-note' }, 'There are no pieces to follow yet.') : null));
  const setFall = (patch, label) => { const z = copy(ed); Object.assign(z.fall, patch); commit(ed, z, label); };
  kids.push(sec('Long falls', row('Falling kills', switchOf(zones.fall.on, (v) => setFall({ on: v }, v ? 'Long falls on' : 'Long falls off')), false, 'Falling too far ends in the falling death, wherever the hero is'),
    zones.fall.on ? row('Further than', num({ label: 'Further than', soft: [5, 100], hard: [1, LIMIT] }, zones.fall.max, (v) => setFall({ max: v }, 'Longest fall'))) : null,
    h('p', { class: 'tb-row-note' }, zones.fall.on ? 'Measured from the top of the fall, whichever way gravity pulls, on planets too. Gliding, swimming, climbing and flying start it again.' : 'For levels with no floor to fall to, like a string of planets.')));
  acts.push(h('button', { class: 'tb-act', 'data-tip': 'Back to one floor at −30 m', onclick: () => { ST.active = 'bottom'; commit(ed, readZones({}), 'Reset death zones'); } }, h('span', { html: icon('undo', 18) }), 'Reset'));
  acts.push(h('button', { class: 'tb-act', 'data-tip': 'Show every wall', onclick: () => frame(ed) }, h('span', { html: icon('focus', 18) }), 'Show all'));
  acts.push(h('button', { class: 'tb-act primary', 'data-tip': 'Back to Level settings', 'data-key': 'Esc', onclick: () => ed.setTool('select') }, h('span', { html: icon('check', 18) }), 'Done'));
}
// the row in Level settings
export function deathZoneRow(ed) {
  const { zones, planes } = zoneInfo(ed);
  return h('div', { class: 'dz-row' }, h('button', { class: 'tb-act', style: { width: '100%' }, 'data-tip': 'Death zones', 'data-sub': 'See and move the edge of the level: past it, the hero falls and dies', onclick: () => ed.setTool('deathzones') }, h('span', { html: icon('volume', 18) }), 'Death zones…'),
    h('p', { class: 'tb-row-note', style: { margin: '8px 0 10px' } }, zoneSummary(zones, planes)));
}

// ------------------------------------------------------------------ the tool
const setHover = (ed, id) => { if (ST.hover === id) return; ST.hover = id; ed.canvas.style.cursor = id ? 'grab' : ''; };
function endDrag(ed, keep) {
  const d = ST.drag; ST.drag = null; ST.key = ''; ed.canvas.style.cursor = ''; ed.ui.hoverTag?.(null);
  if (d && keep && d.moved) commit(ed, d.zones, 'Move ' + FACE[d.id].label.toLowerCase() + ' death zone');
}
const tool = {
  id: 'deathzones', label: 'Death zones', icon: 'volume', color: '#e3243a', order: 160, rail: false, panel,
  tip: 'The edge of the level: past it, the hero falls and dies', keywords: 'fall limit kill floor void pit ceiling boundary bounds wall out of level die',
  modes: FACES.map((f, i) => ({ id: f.id, label: f.label, key: String(i + 1), tip: 'Pick the ' + f.label.toLowerCase() + ' wall' })),
  mode: () => ST.active, setMode: (id, ed) => select(ed, id),
  help: [['Move a wall', 'Drag it, or its arrow'], ['Finer steps', 'Shift drag'], ['Pick a wall', '1 – 6'], ['Switch it on or off', 'Enter'], ['Move the picked wall', 'Arrow keys'], ['Move it 10 m', 'Shift arrow keys']],
  hint: () => { const k = kbdHtml, S = '<span class="sep">•</span>'; return ST.drag ? `Release to set ${S} ${k('Shift')} finer ${S} ${k('Esc')} cancel` : `Drag a red wall to move it ${S} click a <b>&nbsp;+&nbsp;</b> to add one ${S} ${k('1')}–${k('6')} pick ${S} ${k('Enter')} on or off ${S} arrow keys move ${S} ${k('Esc')} done`; },
  activate(ed) {
    ST.on = true; ST.hover = ST.drag = null; ST.key = ST.issueKey = ''; ST.issueGen = 0; ST.active = 'bottom'; ed.clearSelection();
    const c = ed.cam; ST.view = { t: c.goalTarget.clone(), yaw: c.goalYaw, pitch: c.goalPitch, dist: c.goalDist, lens: c.lens };
    ST.el = h('div', { class: 'dz-chips' }, FACES.map((f) => (ST.chips[f.id] = h('div', { class: 'dz-chip' })))); ed.ui.root.prepend(ST.el);
    // undo, redo and edits from anywhere else redraw the panel
    ST.off = ['settings', 'reset', 'added', 'removed', 'changed'].map((ev) => ed.store.on(ev, () => { if (ST.drag) endDrag(ed, false); if (ev !== 'settings') ST.issueGen++; ed.ui.schedulePanel(); }));
    c.goalPitch = Math.min(c.goalPitch, 0.42); frame(ed);
  },
  deactivate(ed) {
    endDrag(ed, false); setHover(ed, null); ST.on = false; ovDispose(ST.group); ST.group = null; ST.el?.remove(); ST.el = null; for (const f of ST.off || []) f?.();
    const v = ST.view, c = ed.cam; if (v && v.lens === c.lens) { c.goalTarget.copy(v.t); c.goalYaw = v.yaw; c.goalPitch = v.pitch; c.goalDist = v.dist; c.flyT = 0.7; } ST.view = null;
  },
  update(dt, ed) { rebuild(ed); placeHandles(ed); },
  onHover(ed) { if (!ST.drag) { ed.scene3d.setHover(null); const p = ed.mouse.in ? pick(ed) : null; setHover(ed, p?.id || null); if (p && !p.on) ed.canvas.style.cursor = 'pointer'; } },
  onPointerDown(e, ed) {
    const p = pick(ed); if (!p) return;
    if (!p.on) { toggle(ed, p.id); return; }
    select(ed, p.id); const f = FACE[p.id], info = zoneInfo(ed), at = info.planes[p.id], a = anchor(ed, f, at, info.planes, info.bounds || EMPTY), dir = [0, 0, 0]; dir[f.axis] = 1;
    // looking straight along the axis a mouse ray says nothing about depth: go by the mouse's up and down instead
    const along = Math.abs(get(ed.raycaster.ray.direction, f.axis)) > 0.93;
    ST.drag = { id: p.id, zones: copy(ed), at, anchor: a, dir, along, y: e.clientY, t0: rayAxisT(ed.raycaster.ray, a, dir), px: worldPx(ed, a, 1), moved: false }; ST.key = '';
    ed.canvas.style.cursor = 'grabbing'; ed.ui.refreshStatus();
  },
  onPointerMove(e, ed) {
    const d = ST.drag; if (!d) return; const f = FACE[d.id], { bounds, planes } = zoneInfo(ed);
    const by = d.along ? (d.y - e.clientY) * d.px : rayAxisT(ed.raycaster.ray, d.anchor, d.dir) - d.t0, step = e.shiftKey ? 0.1 : 1;
    let v = Math.round((d.at + by) / step) * step;
    const other = FACES.find((o) => o.axis === f.axis && o !== f); if (other.id in planes) v = f.sign < 0 ? Math.min(v, planes[other.id] - 2) : Math.max(v, planes[other.id] + 2);
    moveTo(d.zones, f, v, bounds); d.moved = true; const now = resolveZones(d.zones, bounds)[f.id];
    ed.ui.hoverTag?.(d.zones.faces[f.id].mode === 'auto' ? `${metres(d.zones.faces[f.id].gap)} past the pieces` : `${f.label} ${metres(now)}`, e.clientX, e.clientY, 'place');
  },
  onPointerUp(e, ed) { if (ST.drag) { endDrag(ed, true); ed.ui.refreshStatus(); } },
  onKey(e, ed) {
    if (e.code === 'Escape' && ST.drag) { endDrag(ed, false); ed.ptr = null; ed.ui.refreshStatus(); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!e.repeat) toggle(ed, ST.active); return true; }
    // up and right move toward the top, the right and the back of the view; down and left the other way
    const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.code]; if (!way) return false;
    nudge(ed, way * (e.shiftKey ? 10 : 1) * (FACE[ST.active].axis === 2 && e.code.length < 10 ? -1 : 1)); return true;
  },
};
registerTool(tool);
export default tool;
