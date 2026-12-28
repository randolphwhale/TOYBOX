// Terrain section (props panel) for pieces with def.grassFaces: choose which of its faces carry grass.
// true: the six faces of a block. A list: only those (top, bottom, back, left, right, and sides for a wall that goes all the way round).
// The picker is an unfolded cube (a cross of six squares: Top in the middle row, the sides around it, Bottom below), each square
// green when it has grass and earth-coloured when not; click to flip one. Quick choices: Top only, All, None.
// Stored as part.props.grass: an array of face names (gfx/terrainBlock.js GRASS_FACES). Unset = top only.
import * as THREE from 'three';
import { GRASS_FACES, landFacesOf } from '../gfx/terrainBlock.js';
import { canBePlanet } from '../play/surfaceMoon.js';
const CSS = `
.tb-cube{display:grid;grid-template-columns:repeat(4,46px);grid-template-rows:repeat(3,46px);gap:4px;margin:6px 0 8px;justify-content:center}
.tb-cube button{border:0;border-radius:9px;cursor:pointer;font:800 10px/1.05 var(--font,system-ui);color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.35);
  box-shadow:inset 0 -3px 0 rgba(0,0,0,.18),0 1px 2px rgba(0,0,0,.15);padding:2px;transition:transform .1s}
.tb-cube button:hover,.tb-cube button:focus-visible{transform:scale(1.07);outline:2px solid #fff;outline-offset:1px}
.tb-cube button.g{background:linear-gradient(#4fd03f,#2ea82a)}
.tb-cube button.e{background:linear-gradient(#d39b52,#b97f3e)}
.tb-cube button.m{background:repeating-linear-gradient(135deg,#4fd03f 0 6px,#c88c46 6px 12px)}
.tb-cubeq{display:flex;gap:6px;justify-content:center;margin-bottom:4px}
.tb-cubeq .on{box-shadow:inset 0 0 0 2px #4fae3a}`;
function injectCss() { if (typeof document === 'undefined' || document.getElementById('tb-faces-css')) return; const s = document.createElement('style'); s.id = 'tb-faces-css'; s.textContent = CSS; document.head.append(s); }
const LABEL = { top: 'Top', bottom: 'Bottom', front: 'Front', back: 'Back', left: 'Left', right: 'Right', sides: 'Sides' };
const listOf = (c) => { const own = (d) => (Array.isArray(d.grassFaces) ? d.grassFaces : GRASS_FACES), first = own(c.defs[0]); return first.filter((f) => c.defs.every((d) => own(d).includes(f))); }, facesOf = (v, list) => landFacesOf(v ?? ['top'], list);
// cross layout (column, row): back above top; left, top, right, bottom... read as the cube unfolded around its top
const CELL = { back: [2, 1], left: [1, 2], top: [2, 2], right: [3, 2], front: [2, 3], bottom: [4, 2] }, ROW = { top: [1, 1], sides: [2, 1], bottom: [3, 1] };

// Pointing at a square lights up the matching face on the piece itself, however it is turned.
const AT = { top: [0, 1, 0], bottom: [0, -1, 0], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0] };
let lit = [];
const unlight = () => { for (const m of lit) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); } lit = []; };
function light(c, face, from) {
  unlight();
  for (const p of c.parts) for (const side of face === 'sides' ? ['front', 'back', 'left', 'right'] : [face]) {
    const model = c.ed.scene3d?.entries.get(p.id)?.model; if (!model) continue;
    const def = c.defs[c.parts.indexOf(p)] || c.defs[0], [w, h, d] = def.sizeFor?.(p) || def.size, n = AT[side], sc = p.scale || [1, 1, 1], gap = n.map((v, i) => v * 0.2 / (sc[i] || 1));
    const geo = new THREE.PlaneGeometry(n[0] ? d : w, n[1] ? d : h);
    if (n[0]) geo.rotateY(Math.PI / 2); if (n[1]) geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false }));
    m.position.set(n[0] * w / 2 + gap[0], h / 2 + n[1] * h / 2 + gap[1], n[2] * d / 2 + gap[2]); m.renderOrder = 50; m.raycast = () => {}; m.onBeforeRender = () => { if (!from.isConnected) queueMicrotask(unlight); }; // the panel moved on
    // in the scene itself, not under the model: a resting piece is drawn from a merged batch and its own model is hidden
    model.updateWorldMatrix(true, false); m.updateMatrix(); m.matrixAutoUpdate = false; m.matrix.premultiply(model.matrixWorld); c.ed.scene3d.scene.add(m); lit.push(m);
  }
}

// Land made into a planet has no separate faces (def.wholePlanet)
const whole = (c) => c.defs.every((d) => d.wholePlanet) && c.parts.every((p) => !!p.props?.planet && canBePlanet(p.props)), bare = (p) => Array.isArray(p.props?.grass) && !p.props.grass.length;

export const terrainFaces = {
  id: 'terrainFaces', title: 'Terrain', order: 7, color: '#4fae3a',
  appliesTo: (c) => c.defs.length > 0 && c.defs.every((d) => d?.grassFaces),
  isOn: () => true,
  summary: (c) => { if (whole(c)) return bare(c.parts[0]) ? 'No grass' : 'Grass all over'; const list = listOf(c), f = facesOf(c.values('grass')[0], list); return !f.length ? 'No grass' : f.length === list.length ? 'Grass on every face' : f.length === 1 && f[0] === 'top' ? 'Grass on top' : 'Grass: ' + f.map((x) => LABEL[x].toLowerCase()).join(', '); },
  render(host, c) {
    injectCss(); unlight();
    if (whole(c)) { // a planet: all grass or none
      const row = document.createElement('div'); row.className = 'tb-cubeq'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Grass'); row.style.margin = '6px 0';
      for (const [label, none] of [['Grass all over', false], ['No grass', true]]) {
        const b = document.createElement('button'), on = c.parts.every((p) => bare(p) === none); b.className = 'tb-act' + (on ? ' on' : ''); b.textContent = label; b.setAttribute('aria-pressed', String(on));
        b.onclick = () => c.set('grass', (old) => (none ? [] : Array.isArray(old) && !old.length ? undefined : old), 'Grass: ' + label.toLowerCase()); row.append(b);
      }
      const note = document.createElement('p'); note.className = 'tb-xnote'; note.textContent = 'A planet is grass all over, or bare earth.'; host.append(row, note); return;
    }
    const list = listOf(c), block = list.length === 6, around = list.includes('sides'), sets = c.parts.map((p) => new Set(p.props?.sides === 'covered' ? list : facesOf(p.props?.grass, list)));
    const state = (f) => { const n = sets.filter((s) => s.has(f)).length; return n === 0 ? 'e' : n === sets.length ? 'g' : 'm'; };
    const save = (fn, label) => c.set('grass', (old) => { const cur = new Set(facesOf(old, list)); const next = list.filter((f) => fn(cur).has(f)); return next.length === 1 && next[0] === 'top' ? undefined : next; }, label);
    const title = document.createElement('div'); title.className = 'tb-apsub'; title.textContent = 'Grass faces'; title.style.cssText = 'font:800 11px/1 var(--font,system-ui);text-transform:uppercase;letter-spacing:.6px;color:var(--ink3,#7a84a3);margin:4px 0 2px';
    const cube = document.createElement('div'); cube.className = 'tb-cube'; cube.setAttribute('role', 'group'); cube.setAttribute('aria-label', 'Grass faces');
    if (!block) cube.style.gridTemplate = around ? '46px / repeat(3,46px)' : '46px 46px / repeat(4,46px)';
    for (const f of list) {
      const st = state(f), b = document.createElement('button');
      b.className = st; b.textContent = LABEL[f]; [b.style.gridColumn, b.style.gridRow] = (around ? ROW : CELL)[f];
      b.setAttribute('aria-pressed', String(st === 'g')); b.setAttribute('data-tip', LABEL[f] + (st === 'g' ? ': grass' : st === 'e' ? ': earth' : ': mixed'));
      b.setAttribute('data-sub', 'Click to ' + (st === 'g' ? 'make it earth' : 'grow grass on it'));
      b.onclick = () => save((cur) => { const n = new Set(cur); if (st === 'g') n.delete(f); else n.add(f); return n; }, (st === 'g' ? 'Earth on ' : 'Grass on ') + LABEL[f].toLowerCase());
      b.onpointerenter = b.onfocus = () => light(c, f, b); b.onpointerleave = b.onblur = unlight;
      cube.append(b);
    }
    const quick = document.createElement('div'); quick.className = 'tb-cubeq';
    for (const [label, faces] of [['Top only', ['top']], ['All', list], ['None', []]]) {
      const b = document.createElement('button'); b.className = 'tb-act'; b.textContent = label;
      b.onclick = () => save(() => new Set(faces), 'Grass: ' + label.toLowerCase()); quick.append(b);
    }
    const note = document.createElement('p'); note.className = 'tb-xnote';
    note.textContent = (block ? 'This is the block unfolded around its top. ' : around ? '' : 'This is the slope unfolded around its top. ') + 'Point at a square to see which side it is.' + (block ? '' : ' With grass anywhere but on top alone, it stays separate from touching land.');
    host.append(title, cube, quick, note);
  },
};
