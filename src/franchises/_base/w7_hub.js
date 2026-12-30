// W7-01 The Attic hub + Level Links (runtime in systems/hub.js, overlay in ui/hud/hub.js, travel in App.js).
//   hub_portal        a toy box with a swirling doorway: walk in to go where it leads (props.showcase, see game/doorways.js); its name floats above.
//                     Leaving that level (win card, pause menu Exit, Tab) brings you back here, in front of this box.
//   link_door         a doorway to another door, area or level of the game (game/doorways.js). Walk through to go,
//                     bringing your gear, spell deck and pals along (props.carry).
//   scenery           hub_attic_floor, hub_attic_wall, hub_attic_bay (roof truss + boards with a skylight), hub_attic_gable
//                     (end wall with a round window), hub_rug, hub_lamp, hub_crate_stack, hub_banner
// Export hubShowcase: The Attic, one toy box per franchise plus a centre island of game-mode boxes, a gear locker and two link doors.
import { fillFit, drawSignText, readInfo, signProps } from '../../gfx/signText.js';
import * as THREE from 'three';
import { Mech, num, str, bool } from '../../parts/mech_util.js';
import { box } from '../../collision/shapes.js';
import { FRANCHISES, getFranchise } from '../../core/constants.js';
import { SPECIAL_SHOWCASE_KEYS } from '../index.js';
import { fitHubLabel, describeTarget, targetOptions, travelVia, goneThrough, ensureHub } from '../../systems/hub.js';

const WOOD = 0xb07a48, WOOD_D = 0x7a4e2c, WOOD_L = 0xd6a26a, PLANK = [0xc08a56, 0xb27c4a, 0xcc9862, 0xa8743f], CREAM = 0xfff1d6;
const MODE_GLYPH = { townShowcase: '⌂', raceShowcase: '⚑', matchShowcase: '⚽', bossRush: '☠', partyShowcase: '★', volleyShowcase: '◎', scorecardsShowcase: '⛳',
  modsShowcase: '⚒', fusionShowcase: '✦', styleShowcase: '✨', stableShowcase: '♞', stickersShowcase: '❀', boxgenShowcase: '⚄', garageShowcase: '⚙',
  dogfightShowcase: '✈', satchelShowcase: '⚒', hatcheryShowcase: '◯', athleticsShowcase: '☀', heroesShowcase: '♛' };
const MODE_COLORS = [0xff5a5a, 0xffb21a, 0x34c768, 0x2ec4b6, 0x4d8dff, 0x9b6bff, 0xff6fae, 0xff8a1f];
const hashStr = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const lighten = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
const darken = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0x000000), k).getHex();

// what a portal / door shows: colours, glyph, label (cheap; works in the editor without loading levels)
function look(target) {
  const d = describeTarget(target);
  const t = String(target || ''); const mode = /^mode:([^#:]+)/.exec(t)?.[1] || d.mode || null;
  const f = d.franchise && !mode ? getFranchise(d.franchise) : null;
  let color, accent, glyph;
  if (f) { color = f.color; accent = f.accent; glyph = f.glyph; }
  else if (mode) { color = MODE_COLORS[hashStr(mode) % MODE_COLORS.length]; accent = 0xffe7a0; glyph = MODE_GLYPH[mode] || '✦'; }
  else { color = 0xd9503f; accent = 0xffd23f; glyph = d.saved ? '✎' : '✦'; }
  return { ...d, color, accent, glyph, mode };
}

// ------------------------------------------------------------------ canvas bits (browser only; cached; never disposed)
const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (!hasDom()) return null;
  let t = texCache.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t); return t;
}
const css = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const BANNER_INFO = new Map();
// R3-A: a board's two lines never repeat each other ("Crumb Kingdom / Crumb Kingdom", "Town: Wobbleton Square / Town")
const normTxt = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
function boardLines(title, sub) {
  title = String(title || ''); sub = String(sub || '');
  const rel = (a, b) => { a = normTxt(a); b = normTxt(b); return !!a && !!b && (a.includes(b) || b.includes(a)); };
  const m = /^([^:]{2,}):\s+(.+)$/.exec(title);
  if (m) { title = m[2]; if (!sub || rel(m[1], sub) || rel(title, sub)) sub = m[1]; }
  else if (rel(title, sub)) sub = '';
  return [title, sub];
}
const labelMats = new Map();
function labelSprite(title, sub, color, glyph) {
  if (!hasDom()) return null;
  const key = [title, sub, color, glyph].join('|');
  let m = labelMats.get(key);
  if (!m) {
    const tex = canvasTex('lab|' + key, 640, 200, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#00000055'; rr(g, 18, 26, w - 36, h - 40, 40); g.fill();
      g.fillStyle = '#2b1e16'; rr(g, 14, 14, w - 28, h - 44, 40); g.fill();
      g.lineWidth = 8; g.strokeStyle = css(color); rr(g, 14, 14, w - 28, h - 44, 40); g.stroke();
      g.fillStyle = css(color); g.beginPath(); g.arc(88, (h - 30) / 2, 50, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 56px system-ui, sans-serif'; g.fillText(glyph || '✦', 88, (h - 30) / 2 + 3);
      g.textAlign = 'left'; g.fillStyle = '#fff'; fillFit(g, title, 158, sub ? 68 : 86, w - 200, { size: 50, min: 26, weight: 900 }); // fx_signs: shrink then "…" (was drawn past the board)
      if (sub) { g.fillStyle = '#ffdcae'; fillFit(g, sub, 160, 116, w - 200, { size: 30, min: 18, weight: 800 }); }
      g.fillStyle = '#2b1e16'; g.beginPath(); g.moveTo(w / 2 - 20, h - 31); g.lineTo(w / 2 + 20, h - 31); g.lineTo(w / 2, h - 6); g.closePath(); g.fill();
    });
    m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    labelMats.set(key, m);
  }
  const s = new THREE.Sprite(m); s.scale.set(4.4, 1.375, 1); s.name = 'label'; s.renderOrder = 3; s.userData.noClone = true; s.raycast = () => {};
  return fitHubLabel(s);
}
const swirlMats = new Map();
function swirlMat(kit, color) {
  let m = swirlMats.get(color); if (m) return m;
  const tex = canvasTex('swirl', 256, 256, (g, w) => {
    const c = w / 2; const grd = g.createRadialGradient(c, c, 4, c, c, c); grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.35, '#ffffffcc'); grd.addColorStop(1, '#ffffff22');
    g.fillStyle = grd; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffffff'; g.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) { g.lineWidth = 9; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = arm * Math.PI / 2 + t * 4.2, r = 10 + t * (c - 16); const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1; }
  });
  m = tex ? new THREE.MeshBasicMaterial({ map: tex, color: lighten(color, 0.25), transparent: true, depthWrite: false, side: THREE.DoubleSide }) : kit.glow(color);
  swirlMats.set(color, m); return m;
}
let DISC_G = null;
const discGeo = () => { if (!DISC_G) { DISC_G = new THREE.CircleGeometry(1, 40); DISC_G.userData.shared = true; } return DISC_G; };
function swirl(kit, color, r, name = 'swirl') {
  const m = new THREE.Mesh(discGeo(), swirlMat(kit, color)); m.scale.set(r, r, 1); m.name = name; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2; return m;
}
const plateMats = new Map();
function glyphPlate(kit, glyph, color, w, h) {
  const key = glyph + '|' + color;
  let m = plateMats.get(key);
  if (!m) {
    const tex = canvasTex('plate|' + key, 256, 128, (g, W, H) => { g.fillStyle = css(lighten(color, 0.15)); g.fillRect(0, 0, W, H); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 96px system-ui, sans-serif'; g.shadowColor = '#0006'; g.shadowOffsetY = 5; g.fillText(glyph, W / 2, H / 2 + 6); });
    m = tex ? new THREE.MeshBasicMaterial({ map: tex }) : kit.mat(color); plateMats.set(key, m);
  }
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.castShadow = false; return p;
}

// ------------------------------------------------------------------ hub_portal (toy box)
const PW = 3.2, PD = 2.6, PH = 2.72;
function portalMesh(part, kit) {
  const L = look(str(part, 'showcase', 'meadow'));
  const lab = str(part, 'label', '').trim();
  const body = L.color, acc = L.accent, dark = darken(body, 0.3), lite = lighten(body, 0.25);
  const g = kit.group();
  g.add(kit.roundedBox(PW, 0.22, PD, 0.06, dark));
  for (const sx of [-1, 1]) {
    const s = kit.roundedBox(0.36, PH - 0.22, PD, 0.06, body); s.position.set(sx * (PW / 2 - 0.18), 0.22, 0); g.add(s);
    const st = kit.box(0.08, PH - 0.22, 0.12, acc); st.position.set(sx * (PW / 2 + 0.005), 0.22, PD / 2 - 0.2); g.add(st);
    const st2 = kit.box(0.08, PH - 0.22, 0.12, acc); st2.position.set(sx * (PW / 2 + 0.005), 0.22, -PD / 2 + 0.2); g.add(st2);
  }
  const back = kit.box(PW - 0.04, PH - 0.24, 0.3, dark); back.position.set(0, 0.22, -PD / 2 + 0.16); g.add(back);
  // lintel with the franchise glyph plate, rim on top, corner nubs
  const lin = kit.roundedBox(PW, 0.62, PD, 0.06, body); lin.position.y = PH - 0.1; g.add(lin);
  const plate = glyphPlate(kit, L.glyph, body, 1.1, 0.5); plate.position.set(0, PH + 0.21, PD / 2 + 0.005); g.add(plate);
  const rim = kit.box(PW + 0.12, 0.12, PD + 0.12, acc); rim.position.y = PH + 0.5; g.add(rim);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const n = kit.cyl(0.2, 0.2, 0.16, acc, 14); n.position.set(x * (PW / 2 - 0.3), PH + 0.62, z * (PD / 2 - 0.3)); g.add(n); }
  // the lid, hinged at the back and propped open (closed for boxes with no level yet)
  const lid = kit.group(); lid.name = 'lid'; lid.position.set(0, PH + 0.62, -PD / 2);
  const lidB = kit.roundedBox(PW + 0.2, 0.24, PD + 0.1, 0.08, lite); lidB.position.set(0, 0, PD / 2); lid.add(lidB);
  const lidS = kit.box(PW + 0.24, 0.1, 0.24, acc); lidS.position.set(0, 0.02, PD / 2); lid.add(lidS);
  lid.rotation.x = L.ok ? -1.15 : 0; g.add(lid);
  // doorway: arch trim, swirl, back glow, warm light spilling out of the top
  const arch = kit.box(PW - 0.72, 0.1, 0.1, acc); arch.position.set(0, PH - 0.12, PD / 2 - 0.02); g.add(arch);
  if (L.ok) {
    const glowBack = kit.box(PW - 0.74, PH - 0.3, 0.04, kit.glow(darken(body, 0.1))); glowBack.position.set(0, 0.22, -PD / 2 + 0.32); glowBack.castShadow = false; g.add(glowBack);
    const sw = swirl(kit, body, 1.12); sw.position.set(0, 1.42, -PD / 2 + 0.38); g.add(sw);
    const sw2 = swirl(kit, acc, 0.7, 'swirl2'); sw2.position.set(0, 1.42, -PD / 2 + 0.42); g.add(sw2);
    const beam = kit.cyl(1.2, 0.9, 1.8, kit.glow(lighten(acc, 0.4), { transparent: true, opacity: 0.22, depthWrite: false }), 20); beam.position.y = PH + 0.6; beam.name = 'beam'; beam.castShadow = false; g.add(beam);
    const mat = kit.roundedBox(2.2, 0.05, 1.1, 0.04, acc); mat.position.set(0, 0, PD / 2 + 0.6); mat.castShadow = false; g.add(mat);
  } else {
    const door = kit.roundedBox(PW - 0.7, PH - 0.3, 0.14, 0.05, lite); door.position.set(0, 0.22, PD / 2 - 0.12); g.add(door);
    for (const y of [0.7, 1.5]) { const b = kit.box(PW - 0.7, 0.1, 0.18, acc); b.position.set(0, y, PD / 2 - 0.12); g.add(b); }
    const knob = kit.sphere(0.12, 0xffd23f); knob.position.set(0.8, 1.1, PD / 2); g.add(knob);
  }
  const [t1, t2] = lab ? [lab, L.ok || !L.sub ? L.sub : 'Coming soon'] : L.ok ? boardLines(L.label, L.sub) : [L.label, L.sub ? 'Coming soon' : ''];
  const sp = labelSprite(t1, t2, body, L.glyph);
  if (sp) { sp.position.set(0, PH + 2.15 + num(part, 'labelLift', 0), 0); g.add(sp); } // labelLift: the Attic staggers close rows of boxes
  return g;
}
class Portal extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.target = str(part, 'showcase', 'meadow');
    this.L = look(this.target); this.custom = str(part, 'label', '').trim();
    this.carry = bool(part, 'carry', false);
    this.r = { swirl: this.object3D.getObjectByName('swirl'), swirl2: this.object3D.getObjectByName('swirl2'), label: this.object3D.getObjectByName('label'), beam: this.object3D.getObjectByName('beam'), lid: this.object3D.getObjectByName('lid') };
    this.labelY = this.r.label?.position.y ?? 0; this.armed = false; this.used = false; this.warnT = 0; this.promptR = 6; this.promptHeight = PH - .3;
    if (this.r.label && !this.target && !this.custom) this.r.label.visible = false; // leads nowhere: only for show, so it says nothing
    this.entrance = str(part, 'entrance', '').trim();
    this.hub = ensureHub(ctx); if (this.target) this.hub?.add(this);
  }
  arrived() { this.armed = false; }
  promptInfo() { return { title: this.custom || this.L.label, sub: this.L.ok ? this.L.sub : 'This box is still being packed', glyph: this.L.glyph, color: this.L.color, tag: this.L.ok ? 'Walk in!' : 'Coming soon', closed: !this.L.ok }; }
  step(dt, ctx) {
    if (!this.hub || this.hub.disposed) { this.hub = ensureHub(ctx); if (this.target) this.hub?.add(this); }
    const r = this.r;
    if (r.swirl) r.swirl.rotation.z -= dt * 1.6; if (r.swirl2) r.swirl2.rotation.z += dt * 2.6;
    if (r.label) r.label.position.y = this.labelY + Math.sin(this.t * 1.8 + this.pos.z) * 0.1;
    if (r.beam) r.beam.scale.set(1 + Math.sin(this.t * 3) * 0.06, 1, 1 + Math.sin(this.t * 3) * 0.06);
    if (r.lid && this.L.ok) r.lid.rotation.x = -1.15 + Math.sin(this.t * 2.2 + this.pos.x) * 0.06;
    if (this.warnT > 0) this.warnT -= dt;
    const l = this.playerLocal(); if (!l || this.used) return;
    const inside = Math.abs(l.x) < 1.05 && l.z < PD / 2 - 0.25 && l.z > -PD / 2 && l.y > -0.6 && l.y < this.promptHeight;
    if (!inside) { if (this.t > 0.4) this.armed = true; return; }
    if (!this.armed || !this.target || this.player?.dead) return;
    if (!this.L.ok && this.warnT <= 0) this.L = look(this.target);
    if (!this.L.ok) { if (this.warnT <= 0) { this.warnT = 2.5; this.sfx('empty'); try { ctx.game?.toast?.(`${this.L.label}: coming soon!`); } catch (e) {} } return; }
    const front = this.world(0, 0.1, PD / 2 + 1.6), ahead = this.world(0, 0.1, PD / 2 + 2.6);
    const yaw = Math.atan2(ahead.x - front.x, ahead.z - front.z);
    this.burst('confetti', this.world(0, 1.4, 0), { count: 30 }); this.burst('sparkle', this.world(0, 1.4, 0.3), { count: 20, color: this.L.color });
    this.sfx('powerup', { pitch: 1.2 });
    this.used = goneThrough(travelVia(ctx, this.target, { entrance: this.entrance, hub: { pos: front, yaw }, carry: this.carry, color: this.L.color, title: this.custom || this.L.label, from: 'portal' }), this.target);
    if (!this.used) this.armed = false;
  }
  dispose() { this.hub?.remove?.(this); super.dispose?.(); }
}
const optionsGetter = () => ({ get() { try { return targetOptions({ blank: 'Nowhere', game: true }); } catch (e) { return []; } }, enumerable: true });
const portalProps = { showcase: { type: 'select', label: 'Leads to', default: '', hidden: true }, entrance: { type: 'text', label: 'Arrive at', default: '', hidden: true }, label: { type: 'text', label: 'Label (blank = level name)', default: '' }, carry: { type: 'bool', label: 'Bring gear, spells & pals', default: false, hidden: true } };
Object.defineProperty(portalProps.showcase, 'options', optionsGetter());
const hubPortal = {
  id: 'hub_portal', category: 'logic', label: 'Toy Box Portal', tier: 0, tags: ['hub', 'attic', 'portal', 'showcase', 'level', 'warp', 'toy box', 'world'],
  doorway: { prop: 'showcase', front: PD / 2 + 1.6, unset: 'meadow' }, // boxes from before this setting could be empty lead to the first showcase
  description: 'A toy box with a swirling doorway: walk in to go to another door in this area, another area, or another level of your game',
  size: [PW, PH + 0.8, PD], scaleMode: 'none', props: portalProps,
  buildMesh: (part, kit) => portalMesh(part, kit),
  colliders: (part) => {
    const c = [box(PW, 0.22, PD), box(0.36, PH - 0.22, PD, [-(PW / 2 - 0.18), 0.22, 0]), box(0.36, PH - 0.22, PD, [PW / 2 - 0.18, 0.22, 0]), box(PW, PH - 0.22, 0.3, [0, 0.22, -PD / 2 + 0.15]), box(PW, 0.74, PD, [0, PH - 0.1, 0])];
    if (part && !look(str(part, 'showcase', 'meadow')).ok) c.push(box(PW - 0.7, PH - 0.3, 0.2, [0, 0.22, PD / 2 - 0.12]));
    return c;
  },
  create: (part, ctx) => new Portal(part, ctx),
};

// ------------------------------------------------------------------ link_door
const stays = (target) => target === '@here' || target.startsWith('area:'); // the same level: everything he has comes along anyway
function doorMesh(part, kit) {
  const target = str(part, 'target', '');
  const L = look(target); const lab = str(part, 'label', '').trim();
  const dc = num(part, 'color', 0xd9503f), frame = WOOD, trim = 0xffd23f;
  const g = kit.group();
  for (const sx of [-1, 1]) { const p = kit.roundedBox(0.36, 3, 0.6, 0.06, frame); p.position.x = sx * 1.1; g.add(p); const b = kit.roundedBox(0.46, 0.3, 0.7, 0.05, WOOD_D); b.position.x = sx * 1.1; g.add(b); }
  const lin = kit.roundedBox(2.7, 0.46, 0.72, 0.08, frame); lin.position.y = 2.95; g.add(lin);
  const lt = kit.box(2.8, 0.1, 0.78, trim); lt.position.y = 3.38; g.add(lt);
  const sign = glyphPlate(kit, L.glyph, L.color, 0.8, 0.36); sign.position.set(0, 3.17, 0.365); g.add(sign);
  const sign2 = glyphPlate(kit, L.glyph, L.color, 0.8, 0.36); sign2.position.set(0, 3.17, -0.365); sign2.rotation.y = Math.PI; g.add(sign2);
  // the door itself swung open on its hinge, with a round window and a brass knob
  const hinge = kit.group(); hinge.name = 'door'; hinge.position.set(-0.92, 0, 0.28);
  const slab = kit.roundedBox(1.8, 2.75, 0.12, 0.06, dc); slab.position.set(0.9, 0.02, 0); hinge.add(slab);
  for (const y of [0.5, 1.7]) { const pn = kit.roundedBox(1.3, 0.7, 0.04, 0.04, lighten(dc, 0.2)); pn.position.set(0.9, y, 0.07); hinge.add(pn); }
  const kn = kit.sphere(0.09, 0xffd23f); kn.position.set(1.6, 1.3, 0.08); hinge.add(kn);
  hinge.rotation.y = L.ok ? -1.95 : 0; g.add(hinge);
  if (L.ok) {
    const sw = swirl(kit, L.color, 1); sw.scale.set(0.82, 1.3, 1); sw.position.set(0, 1.42, 0); g.add(sw);
    const sw2 = swirl(kit, 0xffffff, 1, 'swirl2'); sw2.scale.set(0.5, 0.8, 1); sw2.position.set(0, 1.42, 0.01); g.add(sw2);
  }
  const stepM = kit.roundedBox(2.6, 0.08, 1.3, 0.04, WOOD_D); g.add(stepM);
  const sp = labelSprite(lab || L.label, stays(target) ? '' : bool(part, 'carry', true) ? (L.ok ? 'Brings your gear, spells & pals' : L.sub) : L.sub, L.color, L.glyph);
  if (sp) { sp.position.set(0, 4.55, 0); sp.scale.multiplyScalar(0.9); g.add(sp); }
  return g;
}
class LinkDoor extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.target = str(part, 'target', ''); this.L = look(this.target); this.custom = str(part, 'label', '').trim(); this.carry = bool(part, 'carry', true);
    this.r = { swirl: this.object3D.getObjectByName('swirl'), swirl2: this.object3D.getObjectByName('swirl2'), label: this.object3D.getObjectByName('label'), door: this.object3D.getObjectByName('door') };
    this.labelY = this.r.label?.position.y ?? 0; this.armed = false; this.used = false; this.warnT = 0; this.promptR = 4.5; this.promptHeight = 2.7;
    if (this.r.label && !this.target && !this.custom) this.r.label.visible = false; // leads nowhere: only for show, so it says nothing
    this.entrance = str(part, 'entrance', '').trim();
    this.hub = ensureHub(ctx); if (this.target) this.hub?.add(this);
  }
  arrived() { this.armed = false; }
  promptInfo() { return { title: this.custom || this.L.label, sub: stays(this.target) ? '' : this.L.ok ? (this.carry ? 'Level Link • brings your gear, spells & pals' : 'Level Link') : this.L.sub, glyph: this.L.glyph, color: this.L.color, tag: this.L.ok ? 'Step through!' : 'Locked', closed: !this.L.ok }; }
  step(dt, ctx) {
    if (!this.hub || this.hub.disposed) { this.hub = ensureHub(ctx); if (this.target) this.hub?.add(this); }
    const r = this.r;
    if (r.swirl) r.swirl.rotation.z -= dt * 1.4; if (r.swirl2) r.swirl2.rotation.z += dt * 2.2;
    if (r.label) r.label.position.y = this.labelY + Math.sin(this.t * 1.7) * 0.08;
    if (r.door && this.L.ok) r.door.rotation.y = -1.95 + Math.sin(this.t * 1.3) * 0.05;
    if (this.warnT > 0) this.warnT -= dt;
    const l = this.playerLocal(); if (!l || this.used) return;
    const inside = Math.abs(l.x) < 0.85 && Math.abs(l.z) < 0.42 && l.y > -0.6 && l.y < this.promptHeight;
    if (!inside) { if (this.t > 0.4) this.armed = true; if (Math.abs(l.z) < 3) this.side = l.z >= 0 ? 1 : -1; return; }
    if (!this.armed || !this.target || this.player?.dead) return;
    if (!this.L.ok && this.warnT <= 0) this.L = look(this.target); // saved levels may have appeared since the level started
    if (!this.L.ok) { if (this.warnT <= 0) { this.warnT = 2.5; this.sfx('empty'); try { ctx.game?.toast?.(!this.target ? 'This door is not linked yet: pick a level for it in the editor' : this.L.saved ? `${this.L.label}: save a level in the editor first` : `${this.L.label}: coming soon!`); } catch (e) {} } return; }
    this.burst('sparkle', this.world(0, 1.4, 0), { count: 26, color: this.L.color }); this.burst('ring', this.world(0, 0.1, 0), { size: 1.6, color: this.L.color });
    // a door in a hub (a level with toy box portals) starts an Attic trip too: leaving brings you back out of this door
    let hub = null;
    if ([...(this.hub?.gates || [])].some((g) => g instanceof Portal)) {
      const sd = this.side || 1, front = this.world(0, 0.1, sd * 2.2), ahead = this.world(0, 0.1, sd * 3.2);
      hub = { pos: front, yaw: Math.atan2(ahead.x - front.x, ahead.z - front.z) };
    }
    this.used = goneThrough(travelVia(ctx, this.target, { entrance: this.entrance, carry: this.carry, hub, color: this.L.color, title: this.custom || this.L.label, from: 'door' }), this.target);
    if (!this.used) this.armed = false;
  }
  dispose() { this.hub?.remove?.(this); super.dispose?.(); }
}
const doorProps = { target: { type: 'select', label: 'Leads to', default: '', hidden: true }, entrance: { type: 'text', label: 'Arrive at', default: '', hidden: true }, label: { type: 'text', label: 'Label (blank = level name)', default: '' }, carry: { type: 'bool', label: 'Bring gear, spells & pals', default: true, hidden: true }, color: { type: 'color', label: 'Door colour', default: 0xd9503f } };
Object.defineProperty(doorProps.target, 'options', optionsGetter());
const linkDoor = {
  id: 'link_door', category: 'logic', label: 'Level Link Door', tier: 0, tags: ['link', 'door', 'level', 'travel', 'warp', 'portal', 'loadout', 'hub', 'next level'],
  doorway: { front: 2.2 },
  description: 'Walk through to another door in this area, to another area, or to another level of your game',
  size: [2.8, 3.5, 0.8], scaleMode: 'none', props: doorProps,
  buildMesh: (part, kit) => doorMesh(part, kit),
  colliders: (part) => [box(0.36, 3, 0.6, [-1.1, 0, 0]), box(0.36, 3, 0.6, [1.1, 0, 0]), box(2.7, 0.46, 0.72, [0, 2.95, 0]), ...(str(part, 'target', '') ? [] : [box(1.84, 2.77, 0.16, [0, 0, 0.29])])], // leads nowhere: a shut, solid door
  create: (part, ctx) => new LinkDoor(part, ctx),
};

// ------------------------------------------------------------------ attic scenery
const floor = {
  id: 'hub_attic_floor', category: 'land', label: 'Attic Floorboards', tier: 0, tags: ['attic', 'floor', 'wood', 'planks', 'hub', 'indoor'],
  description: '8 x 8 m of warm wooden floorboards', size: [8, 0.4, 8], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const base = kit.box(8, 0.375, 8, WOOD_D); g.add(base);
    for (let i = 0; i < 8; i++) {
      const off = (i % 3) * 1.3; // staggered butt joints
      for (const [z0, len] of [[-4, 2.6 + off], [-1.4 + off, 8 - 2.6 - off]]) {
        const p = kit.box(0.98, 0.025, len - 0.02, PLANK[(i + (z0 > -4 ? 1 : 0)) % PLANK.length]); p.position.set(-3.5 + i, 0.375, z0 + len / 2); g.add(p);
      }
    }
    return g;
  },
  colliders: () => [box(8, 0.4, 8)],
};
const wall = {
  id: 'hub_attic_wall', category: 'land', label: 'Attic Knee Wall', tier: 0, tags: ['attic', 'wall', 'wood', 'hub', 'indoor'],
  description: 'Low 8 m boarded wall with a skirting board, for the sides of an attic', size: [8, 4, 0.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (let i = 0; i < 8; i++) { const b = kit.box(8, 0.48, 0.36, i % 2 ? 0xe9d6b4 : 0xdfc8a2); b.position.y = i * 0.5; g.add(b); }
    const sk = kit.box(8.02, 0.3, 0.46, WOOD_D); g.add(sk);
    const cap = kit.box(8.02, 0.14, 0.5, WOOD); cap.position.y = 3.96; g.add(cap);
    for (const x of [-3.8, 3.8]) { const p = kit.box(0.3, 4, 0.5, WOOD); p.position.x = x; g.add(p); }
    return g;
  },
  colliders: () => [box(8, 4.1, 0.4)],
};
const SPAN = 40, KNEE = 4, RIDGE = 15;
const bay = {
  id: 'hub_attic_bay', category: 'land', label: 'Attic Roof Bay', tier: 0, tags: ['attic', 'roof', 'rafter', 'beam', 'hub', 'indoor', 'skylight'],
  description: 'One 8 m bay of a 40 m wide attic roof: a big wooden truss, sloped roof boards and a skylight each side (sunlight still pours in)', size: [SPAN + 1, RIDGE + 1, 8], scaleMode: 'none', props: { skylight: { type: 'bool', label: 'Skylights', default: true } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const half = SPAN / 2, rise = RIDGE - KNEE, len = Math.hypot(half, rise), ang = Math.atan2(rise, half);
    const sky = bool(part, 'skylight', true);
    for (const sx of [-1, 1]) {
      // rafter (at the bay's front edge) running from the knee wall to the ridge
      const raf = kit.box(len + 0.6, 0.7, 0.52, WOOD); raf.geometry.translate(0, -0.35, 0); raf.position.set(sx * half / 2, KNEE + rise / 2, 4 - 0.25); raf.rotation.z = sx * -ang; g.add(raf);
      // roof boards: two strips with a skylight between (no shadows, so the attic stays sunny)
      const segs = sky ? [[0, 0.38], [0.62, 1]] : [[0, 1]];
      for (const [a, b] of segs) {
        const t0 = a * len, t1 = b * len, mid = (t0 + t1) / 2;
        const bd = kit.box(t1 - t0, 0.22, 8, 0xc98f5e); bd.castShadow = false;
        const cx = sx * (half - Math.cos(ang) * mid), cy = KNEE + 0.5 + Math.sin(ang) * mid;
        bd.position.set(cx, cy, 0); bd.rotation.z = sx * -ang; g.add(bd);
      }
      if (sky) {
        const mid = 0.5 * len; const gl = kit.box(0.24 * len, 0.06, 7.6, kit.glow(0xfff0c8, { transparent: true, opacity: 0.35, depthWrite: false }));
        gl.castShadow = false; gl.position.set(sx * (half - Math.cos(ang) * mid), KNEE + 0.55 + Math.sin(ang) * mid, 0); gl.rotation.z = sx * -ang; g.add(gl);
      }
      const purl = kit.box(0.4, 0.4, 7.98, WOOD_D); purl.position.set(sx * half * 0.5, KNEE + rise * 0.5 + 0.1, 0); g.add(purl);
    }
    const collar = kit.box(SPAN * 0.5, 0.5, 0.45, WOOD); collar.position.set(0, KNEE + rise * 0.5 - 0.8, 4 - 0.25); g.add(collar);
    const king = kit.box(0.45, rise * 0.5 + 0.3, 0.45, WOOD); king.position.set(0, KNEE + rise * 0.5 - 0.6, 4 - 0.25); g.add(king);
    const ridge = kit.box(0.6, 0.6, 7.98, WOOD_D); ridge.position.set(0, RIDGE - 0.2, 0); g.add(ridge);
    return g;
  },
};
const gable = {
  id: 'hub_attic_gable', category: 'land', label: 'Attic Gable Wall', tier: 0, tags: ['attic', 'wall', 'gable', 'window', 'hub', 'indoor'],
  description: 'Triangular end wall for a 40 m attic, with a big round window glowing with evening light', size: [SPAN, RIDGE, 0.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); const half = SPAN / 2;
    const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(half, KNEE); sh.lineTo(0, RIDGE); sh.lineTo(-half, KNEE); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 8.2, 2.6, 0, Math.PI * 2, true); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false, curveSegments: 28 }); geo.translate(0, 0, -0.2);
    const w = kit.mesh(geo, 0xe3cda8); g.add(w);
    for (let i = 1; i < 7; i++) { const y = i * 2; const wd = y <= KNEE ? SPAN : SPAN * (RIDGE - y) / (RIDGE - KNEE); if (wd < 2) continue; const s = kit.box(wd - 0.04, 0.06, 0.44, 0xcfb48c); s.position.y = y; g.add(s); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.28, 10, 36), kit.mat(WOOD_D)); ring.position.y = 8.2; g.add(ring);
    const pane = new THREE.Mesh(new THREE.CircleGeometry(2.6, 36), kit.glow(0xffc983)); pane.position.set(0, 8.2, -0.05); pane.castShadow = false; g.add(pane);
    for (const r of [0, Math.PI / 2]) { const m = kit.box(5.2, 0.18, 0.2, WOOD_D); m.geometry.translate(0, -0.09, 0); m.position.set(0, 8.2, 0.05); m.rotation.z = r; g.add(m); }
    const sill = kit.box(3.4, 0.25, 0.7, WOOD); sill.position.y = 5.35; g.add(sill);
    return g;
  },
  // knee-high slab plus steps following the sloped gable up to the ridge (so a flying hero can't pass through the upper wall)
  colliders: () => [box(SPAN, KNEE + 0.2, 0.4), ...Array.from({ length: 10 }, (_, i) => { const y0 = KNEE + 0.2 + i * (RIDGE - KNEE - 0.2) / 10, hgt = (RIDGE - KNEE - 0.2) / 10, wd = SPAN * (RIDGE - (y0 + hgt / 2)) / (RIDGE - KNEE); return box(Math.max(0.5, wd), hgt, 0.4, [0, y0, 0]); })],
};
const rug = {
  id: 'hub_rug', category: 'land', label: 'Braided Rug', tier: 0, tags: ['attic', 'rug', 'carpet', 'cosy', 'decor', 'hub'],
  description: 'Round braided rag rug (decoration)', size: [6, 0.06, 6], scaleMode: 'uniform', props: { color: { type: 'color', label: 'Colour', default: 0xd9503f } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const c = num(part, 'color', 0xd9503f);
    const rings = [c, CREAM, lighten(c, 0.3), 0x4d8dff, CREAM, c, 0xffd23f];
    rings.forEach((col, i) => { const r = 3 - i * 0.42; const d = kit.mesh(new THREE.RingGeometry(i===rings.length-1?0:3-(i+1)*.42,r,48).rotateX(-Math.PI/2),col); d.position.y=.05; d.castShadow = false; g.add(d); });
    g.add(kit.mesh(new THREE.CylinderGeometry(3,3,.05,48,1,true).translate(0,.025,0),c));
    g.add(kit.mesh(new THREE.CircleGeometry(3,48).rotateX(Math.PI/2),c));
    return g;
  },
};
const lamp = {
  id: 'hub_lamp', category: 'land', label: 'Hanging Attic Lamp', tier: 0, tags: ['attic', 'lamp', 'light', 'bulb', 'cosy', 'decor', 'hub'],
  description: 'A warm bulb in an enamel shade hanging on a long cord (place it high: the cord goes up 7 m)', size: [1.2, 7.6, 1.2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const cord = kit.cyl(0.03, 0.03, 7, 0x2b1e16, 6); cord.position.y = 0.6; g.add(cord);
    const shade = kit.cone(0.6, 0.5, 0x2f6b4f, 20); shade.position.y = 0.3; g.add(shade);
    const rim = kit.torus(0.56, 0.04, 0xffd23f); rim.position.y = 0.24; rim.rotation.x = Math.PI / 2; g.add(rim);
    const bulb = kit.sphere(0.22, kit.glow(0xfff0b0)); bulb.position.y = 0.02; bulb.castShadow = false; g.add(bulb);
    const halo = kit.sphere(0.7, kit.glow(0xffe29a, { transparent: true, opacity: 0.16, depthWrite: false })); halo.position.y = -0.45; halo.castShadow = false; g.add(halo);
    return g;
  },
};
const crates = {
  id: 'hub_crate_stack', category: 'land', label: 'Attic Box Pile', tier: 0, tags: ['attic', 'boxes', 'crate', 'blocks', 'toys', 'decor', 'hub'],
  description: 'Cardboard boxes, a stack of storybooks and alphabet blocks (you can climb it)', size: [3, 2.4, 2.4], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); const CB = 0xc9a06a, TAPE = 0xe8d6a8;
    const a = kit.roundedBox(1.6, 1.2, 1.4, 0.04, CB); a.position.set(-0.6, 0, -0.3); g.add(a);
    const at = kit.box(1.62, 0.04, 0.3, TAPE); at.position.set(-0.6, 1.2, -0.3); g.add(at);
    const b = kit.roundedBox(1.1, 0.9, 1.0, 0.04, 0xb88e5a); b.position.set(-0.5, 1.2, -0.3); b.rotation.y = 0.3; g.add(b);
    const bt = kit.box(0.3, 0.04, 1.02, TAPE); bt.position.set(-0.5, 2.1, -0.3); bt.rotation.y = 0.3; g.add(bt);
    const books = [0xd9503f, 0x4d8dff, 0x34c768, 0xffb21a];
    books.forEach((c, i) => { const bk = kit.roundedBox(0.9 - i * 0.05, 0.16, 0.65, 0.03, c); bk.position.set(0.85, i * 0.17, 0.5); bk.rotation.y = (i - 1.5) * 0.12; g.add(bk); });
    const blocks = [[0xff5a5a, 0.5, -0.6], [0x4d8dff, 1.05, -0.45], [0xffd23f, 0.78, -0.55]];
    blocks.forEach(([c, x, z], i) => { const bl = kit.roundedBox(0.5, 0.5, 0.5, 0.06, c); bl.position.set(x, i === 2 ? 0.5 : 0, z); bl.rotation.y = i * 0.4; g.add(bl); });
    return g;
  },
  colliders: () => [box(1.6, 1.2, 1.4, [-0.6, 0, -0.3]), box(1.1, 0.9, 1.0, [-0.5, 1.2, -0.3]), box(0.9, 0.68, 0.65, [0.85, 0, 0.5]), box(1.2, 0.5, 0.6, [0.8, 0, -0.5])],
};
const banner = {
  id: 'hub_banner', goesOn: ['floor', 'wall'], category: 'land', label: 'Bunting Banner', tier: 0, tags: ['attic', 'banner', 'sign', 'bunting', 'text', 'decor', 'hub'],
  description: 'A painted cloth banner with your text, strung between two strings of bunting (hang it high)', size: [9, 2, 0.2], scaleMode: 'none', props: { text: { type: 'text', label: 'Text', default: 'THE ATTIC', tip: 'Wraps to two lines; longer text ends in … and is read in full with the interact key' }, color: { type: 'color', label: 'Colour', default: 0xd9503f }, ...signProps({ only: ['read', 'mustRead', 'readChannel'] }) },
  buildMesh: (part, kit) => {
    const g = kit.group(); const text = str(part, 'text', 'THE ATTIC') || ' '; const c = num(part, 'color', 0xd9503f);
    const cloth = kit.roundedBox(6, 1.5, 0.08, 0.06, c); cloth.position.y = 0.3; g.add(cloth);
    const tex = canvasTex('ban|' + text + '|' + c, 768, 192, (x, W, H) => { x.fillStyle = css(c); x.fillRect(0, 0, W, H); x.strokeStyle = '#fff6'; x.setLineDash([18, 12]); x.lineWidth = 6; x.strokeRect(14, 14, W - 28, H - 28); x.setLineDash([]); BANNER_INFO.set(text + '|' + c, drawSignText(x, text, { x: 40, y: 26, w: W - 80, h: H - 52 }, { max: 120, min: 44, maxLines: 2, weight: 900, ink: '#fff', shadow: '#0005', shadowOff: 6, lh: 1.02 })); }); // fx_signs: wraps to 2 lines, then "…" + Read (was a 28-letter cut)
    g.userData.signRead = readInfo(part, { text, info: BANNER_INFO.get(text + '|' + c) || { truncated: text.length > 40 }, bubbleY: 1.9, color: c, label: 'Banner' });
    if (tex) { const m = new THREE.MeshBasicMaterial({ map: tex }); for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5.9, 1.4), m); p.position.set(0, 1.05, s * 0.045); if (s < 0) p.rotation.y = Math.PI; p.castShadow = false; g.add(p); } }
    const flags = [0xff5a5a, 0xffb21a, 0x34c768, 0x2ec4b6, 0x4d8dff, 0x9b6bff];
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = sx * (3.2 + i * 0.4), y = 1.75 - i * 0.12; const f = kit.cone(0.16, 0.34, flags[(i + (sx > 0 ? 2 : 0)) % 6], 3); f.rotation.x = Math.PI; f.position.set(x, y + 0.34, 0); f.castShadow = false; g.add(f);
    }
    for (const sx of [-1, 1]) { const s = kit.box(1.8, 0.03, 0.03, 0xfff1d6); s.position.set(sx * 3.9, 1.72, 0); s.rotation.z = sx * 0.17; g.add(s); }
    return g;
  },
};

// ------------------------------------------------------------------ The Attic (showcase)
function buildAttic() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'atc' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const X0 = -16, Z0 = -32, NX = 5, NZ = 8, F = 1; // floor top at y = 1
  for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) add('hub_attic_floor', [X0 + i * 8, F - 0.4, Z0 + k * 8]);
  for (let k = 0; k < NZ; k++) { add('hub_attic_wall', [-20.2, F, Z0 + k * 8], { yaw: 90 }); add('hub_attic_wall', [20.2, F, Z0 + k * 8], { yaw: -90 }); add('hub_attic_bay', [0, F, Z0 + k * 8]); }
  add('hub_attic_gable', [0, F, Z0 - 4.2]); add('hub_attic_gable', [0, F, Z0 + NZ * 8 - 3.8], { yaw: 180 });
  add('start', [0, F, 23], { yaw: 180 });
  add('signpost', [-2.6, F, 19.6], { props: { text: 'Walk into a toy box to play!' } }); // R2-C first-time hint
  add('hub_banner', [0, F + 6.2, 16.5], { props: { text: 'THE ATTIC', color: 0xd9503f } });
  add('hub_rug', [0, F, 21], { props: { color: 0xd9503f } });
  add('hub_rug', [0, F, -2], { scale: [1.5, 1, 1.5], props: { color: 0x2ec4b6 } });
  // one toy box per franchise along the side walls, facing the aisles
  FRANCHISES.forEach((f, i) => {
    const left = i < 8, j = i % 8;
    add('hub_portal', [left ? -16.6 : 16.6, F, -29 + j * 7.2], { yaw: left ? 90 : -90, props: { showcase: f.id, label: '', carry: false } });
    if (j % 2 === 1) add('hub_lamp', [left ? -11 : 11, F + 6.5, -29 + j * 7.2 - 3.6]);
  });
  // centre island: the game-mode boxes, back to back
  const modes = (() => { try { return SPECIAL_SHOWCASE_KEYS.map((k) => k[0]).filter((m) => m !== 'hubShowcase'); } catch (e) { return []; } })();
  // R3-A: rows of four facing the entrance (they were two back-to-back rows facing the side aisles, so from the start every
  // name board stacked onto the next one). Rows 8 m apart, boards side by side, doorways in view as you walk up.
  const COLS = 4, DX = 5.5;
  modes.forEach((m, i) => {
    const row = Math.floor(i / COLS), inRow = Math.min(COLS, modes.length - row * COLS), col = i % COLS;
    add('hub_portal', [(col - (inRow - 1) / 2) * DX, F, 9 - row * 8], { props: { showcase: 'mode:' + m, label: '', carry: false } });
  });

  for (const z of [-24, -8, 8]) add('hub_lamp', [0, F + 7.5, z]);
  // gear locker + two Level Link doors by the entrance
  const gear = ['gear_base_wooden_sword', 'gear_base_slingshot', 'gear_base_shield', 'gear_base_grappling_hook'];
  gear.forEach((g, i) => add(g, [-9 + i * 1.6, F + 0.1, 25]));
  ['spell_heal', 'spell_spring_leap', 'spell_sparkle_nova'].forEach((s, i) => add(s, [6.4 + i * 1.6, F + 0.1, 25]));
  add('link_door', [-13, F, 25.4], { props: { target: 'realm', label: 'Gear test: Emberhold', carry: true, color: 0x6b3fa0 } });
  add('link_door', [13, F, 25.4], { props: { target: '@latest', label: 'My newest level', carry: true, color: 0x34c768 } });
  add('hub_crate_stack', [-17, F, 25], { yaw: 20 }); add('hub_crate_stack', [17.2, F, 24.6], { yaw: -150 });
  add('hub_crate_stack', [-17.2, F, -34], { yaw: 160 }); add('hub_crate_stack', [16.8, F, -34.2], { yaw: -30 });
  for (const [x, z] of [[-9.5, 18], [9.5, 18], [-9, -33], [9, -33]]) add('coin', [x, F + 0.4, z]);
  return {
    version: 1, name: 'The Attic', franchise: 'meadow',
    settings: { sky: 'sunset', killY: -20, timeLimit: 0, objectives: [], objectiveMode: 'all', music: true },
    parts: P,
  };
}
let _attic = null;
export const hubShowcase = () => (_attic ||= buildAttic());

export default [hubPortal, linkDoor, floor, wall, bay, gable, rug, lamp, crates, banner];
