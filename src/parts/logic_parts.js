// v3 Wave 1 Rules stream (V1-06) owns. Logic parts that make rules tangible without writing a card:
//   trigger_zone     invisible named area for "when the hero enters / leaves [zone]" (can also hold a signal ON while occupied)
//   counter_display  "Group Progress Sign": live "3 / 6" of a group (collected / defeated / left / broken), cheers when done
//   var_display      "Counter Board": shows a rule counter (a named number) as big digits, optional HUD pill and goal value
//   poof_block       solid block that poofs in / out by itself (signal, group collected / defeated, zone, crumble, beat)
//   reward_spot      pedestal that watches a group and pops a reward out (with a camera glance) when the group is done
//   rule_timer       countdown / stopwatch on a post (start by level start, signal, touch or rule; ends with a signal / win / lose)
// Rule-driven helpers contribute their own rules through entity.partRules(ctx) (see logic/Rules.js) using the '@owner' target, so
// they show up in the F9 rule log like hand-made cards. Every name prop is also a group name (def.nameIsGroup) usable in rules.
// Conventions: bottom-centre origin, +Z front, props {type, default, label, tip}.
import {musicZone} from '../audio/zoneDirector.js';
import {listeningBand} from '../audio/zoneMix.js';
import { fitLine } from '../gfx/signText.js';
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { box } from '../collision/shapes.js';

const P = (label, type, def, tip, extra = {}) => ({ type, default: def, label, tip, ...extra });
const opts = (...pairs) => pairs.map(([value, label]) => ({ value, label }));
const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const bool = (part, k, d) => { const v = part?.props?.[k]; return v == null ? d : !!v; };
const str = (part, k, d) => { const v = part?.props?.[k]; return typeof v === 'string' ? v.trim() : d; };
const COLORS = { teal: 0x2ec4b6, gold: 0xffc61a, pink: 0xff5fa2, blue: 0x4d8dff, green: 0x52d06a, purple: 0x9b6bff, red: 0xff4d4d, orange: 0xff9a2e, white: 0xf2f4f8 };
const COLOR_OPTS = Object.keys(COLORS).map((k) => ({ value: k, label: k.charAt(0).toUpperCase() + k.slice(1) }));
const colorOf = (part, d = 'teal') => COLORS[str(part, 'color', d)] ?? COLORS[d];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const BODY = 0x2b3045, BODY2 = 0x3a4160;
const sfx = (ctx, name, pos, o = {}) => { try { ctx?.audio?.play?.(name, { pos, ...o }); } catch (e) {} };
const burst = (ctx, kind, pos, o = {}) => { try { ctx?.particles?.burst?.(kind, pos, o); } catch (e) {} };
const _v = new THREE.Vector3();
const canDraw = () => { const d = globalThis.document; return !!(d?.createElement && !d.__qaStub); };

// ------------------------------------------------------------------ canvas screen (node-safe: plain dark plane without a DOM)
function screen(w, h, px = 256) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x10162a, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  let cv = null, tex = null;
  if (canDraw()) {
    cv = globalThis.document.createElement('canvas'); cv.width = px; cv.height = Math.max(32, Math.round((px * h) / w));
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; mat.map = tex; mat.color.set(0xffffff);
  }
  const api = {
    mesh,
    draw(fn) { if (!cv) return; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); try { fn(g, cv.width, cv.height); } catch (e) {} tex.needsUpdate = true; },
    dispose() { tex?.dispose(); mat.dispose(); },
  };
  mesh.userData.screen = api;
  return api;
}
// fx_signs: shared fit (shrink to a readable floor, then "…"); returns the text to draw (was: shrink to 14 px, then overflow)
function fitFont(g, text, max, weight = 900, size = 96, family = 'system-ui, sans-serif') {
  return fitLine(g, text, max, { size, min: Math.max(12, Math.round(size * 0.45)), weight, family }).text;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function icon(g, kind, cx, cy, r, color) {
  g.save(); g.translate(cx, cy);
  if (kind === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fillStyle = color || '#ffd23f'; g.fill(); }
  else if (kind === 'enemy') { g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? r * 0.78 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fillStyle = color || '#ff5a5a'; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-r * 0.3, -r * 0.1, r * 0.2, 0, 7); g.arc(r * 0.3, -r * 0.1, r * 0.2, 0, 7); g.fill(); }
  else if (kind === 'gem') { g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.8, -r * 0.2); g.lineTo(0, r); g.lineTo(-r * 0.8, -r * 0.2); g.closePath(); g.fillStyle = color || '#5ad8ff'; g.fill(); }
  else if (kind === 'crate') { g.fillStyle = color || '#d99a55'; g.fillRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6); g.strokeStyle = '#8a5a2e'; g.lineWidth = r * 0.18; g.strokeRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6); }
  else { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = color || '#ffd23f'; g.fill(); g.lineWidth = r * 0.18; g.strokeStyle = '#c98a00'; g.stroke(); g.fillStyle = '#fff6'; g.fillRect(-r * 0.12, -r * 0.5, r * 0.24, r); }
  g.restore();
}
// Icon for a group from its first member (coins, stars, enemies, gems, breakables).
function groupIcon(ctx, name) {
  const m = ctx?.rules?.groups?.get?.(name)?.[0]; const t = m?.part?.type || ''; const cat = m?.def?.category;
  if (cat === 'enemies' || m?.isEnemy) return 'enemy';
  if (/star/.test(t)) return 'star'; if (/gem|crystal|shard/.test(t)) return 'gem';
  if (m?.def?.tags?.includes?.('breakable') || /crate|crumble|brick|pot/.test(t)) return 'crate';
  return 'coin';
}
// Visual pop / bob helper on a child node.
function popNode(node, t, base = 1) { if (!node) return; const k = Math.max(0, t); node.scale.setScalar(base * (1 + 0.35 * Math.sin(Math.min(1, k) * Math.PI) * (1 - Math.min(1, k)))); }

// ================================================================== trigger zone
const ZW = 4, ZH = 3, ZD = 4;
function zoneMesh(part, kit) {
  const c = colorOf(part, 'teal'); const round = str(part, 'shape', 'box') === 'round';
  const g = new THREE.Group();
  const geo = round ? new THREE.CylinderGeometry(ZW / 2, ZW / 2, ZH, 32, 1, true) : new THREE.BoxGeometry(ZW, ZH, ZD); geo.translate(0, ZH / 2, 0);
  const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
  fill.castShadow = false; fill.receiveShadow = false; fill.name = 'fill'; g.add(fill);
  const eg = new THREE.EdgesGeometry(round ? new THREE.CylinderGeometry(ZW / 2, ZW / 2, ZH, 24, 1) : new THREE.BoxGeometry(ZW, ZH, ZD)); eg.translate(0, ZH / 2, 0);
  const edges = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85 })); edges.name = 'edges'; g.add(edges);
  const floorG = round ? new THREE.CircleGeometry(ZW / 2, 32) : new THREE.PlaneGeometry(ZW, ZD); floorG.rotateX(-Math.PI / 2); floorG.translate(0, 0.02, 0);
  const floor = new THREE.Mesh(floorG, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false })); floor.name = 'floor'; g.add(floor);
  if(musicZone(part.props)){
    // The room mesh is scaled outside this builder. Convert metres back into
    // local units so stretching a gate never stretches its listening bands.
    const [sx,,sz]=part.scale||[1,1,1];
    const band=([x,z],color,name)=>{
      const w=x/sx,d=z/sz;
      if(!(w>0&&d>0))return;
      const pts=round?Array.from({length:48},(_,i)=>{
        const angle=i*Math.PI/24;
        return new THREE.Vector3(w*Math.cos(angle),.045,d*Math.sin(angle));
      }):[[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>new THREE.Vector3(x,.045,z));
      const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineDashedMaterial({color,dashSize:.15,gapSize:.07,transparent:true,opacity:.95}));
      line.computeLineDistances();
      line.name=name;g.add(line);
    };
    const x=ZW*sx/2,z=ZD*sz/2,spatial=part.props.musicSpatial;
    const inner=listeningBand(round,x,z,part.props);
    if(inner)band(inner,spatial?0xff95c3:0x73ffe4,spatial?'Half speaker gain':'Full music layer');
    const margin=num(part,'musicMargin',.35);
    if(!spatial&&margin>0)band([x+margin,z+margin],0xffc260,'Music exit');
  }
  void kit;
  return g;
}
class ZoneEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.round = str(part, 'shape', 'box') === 'round'; this.who = str(part, 'who', 'hero'); this.channel = str(part, 'channel', ''); this.show = bool(part, 'showInPlay', false);
    this.occ = false; this.t = 0; this.acc = 0;
    if(musicZone(part.props))this.offMusic=ctx.music?.addZone?.(this);
    if (!this.show) this.object3D.visible = false;
    else this.object3D.traverse((o) => { if (o.material?.transparent && o.name === 'fill') o.material.opacity = 0.06; });
  }
  dispose() { this.offMusic?.(); super.dispose?.(); }
  zoneContains(p, pad = 0) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c, ly = p.y - this.pos.y;
    const hx = (ZW / 2) * this.scale.x + pad, hz = (ZD / 2) * this.scale.z + pad, h = ZH * this.scale.y;
    if (ly < -pad || ly > h + pad) return false;
    return this.round ? (lx / hx) ** 2 + (lz / hz) ** 2 <= 1 : Math.abs(lx) <= hx && Math.abs(lz) <= hz;
  }
  occupied() {
    const ctx = this.ctx, P = ctx.player, hit = (e) => e?.pos && (this.zoneContains(e.pos, 0.05) || this.zoneContains(_v.set(e.pos.x, e.pos.y + (e.body?.height ?? 1.2) * 0.6, e.pos.z), 0.05));
    if (this.who !== 'enemies' && P && !P.dead && hit(P)) return true;
    if (this.who === 'hero') return false;
    const r = Math.hypot(ZW * this.scale.x, ZD * this.scale.z) / 2 + 2;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, r, (x) => (this.who === 'enemies' ? x.isEnemy : x.isActor) && x !== P) || []) if (e.alive !== false && !e.inactive && hit(e)) return true;
    return false;
  }
  update(dt) {
    this.t += dt;
    if (this.show) { const f = this.object3D.getObjectByName('edges'); if (f) f.material.opacity = 0.45 + 0.35 * Math.sin(this.t * 3); }
    if (!this.channel || (this.acc += dt) < 0.05) return; this.acc = 0;
    const o = this.occupied(); if (o !== this.occ) { this.occ = o; this.ctx.signals?.set?.(this.channel, o); }
  }
  onActiveChange(on) { if (!on && this.occ && this.channel) { this.occ = false; this.ctx.signals?.set?.(this.channel, false); } }
}

// ================================================================== group progress sign (counter display)
function boardMesh(kit, w, h, color, style) {
  const g = kit.group();
  const floating = style === 'floating';
  const board = kit.group(); board.name = 'board';
  if (!floating) g.add(kit.at(kit.cyl(0.07, 0.09, 1.3, BODY2, 8), 0, 0, 0));
  board.add(kit.roundedBox(w + 0.16, h + 0.16, 0.16, 0.07, BODY));
  const rim = kit.roundedBox(w + 0.24, h + 0.24, 0.08, 0.06, color); rim.position.z = -0.05; board.add(rim);
  const scr = screen(w, h); scr.mesh.position.z = 0.085; board.add(scr.mesh);
  const back = screen(w, h); back.mesh.position.z = -0.095; back.mesh.rotation.y = Math.PI; board.add(back.mesh);
  board.position.y = floating ? 1.4 : 1.3 + h / 2;
  g.add(board);
  if (floating) { const ring = kit.sparkleRing ? kit.sparkleRing(0.5, color) : null; if (ring) { ring.position.y = 0.05; g.add(ring); } }
  g.userData.refs = { board, scr, back };
  return g;
}
function drawProgress(scr, { label, val, total, done, doneText, iconKind, color }) {
  scr.draw((g, W, H) => {
    roundRect(g, 4, 4, W - 8, H - 8, 18); g.fillStyle = done ? '#1f6b3a' : '#10162a'; g.fill();
    g.strokeStyle = hex(color); g.lineWidth = 6; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (label) { g.fillStyle = '#cfe0ff'; g.fillText(fitFont(g, label.toUpperCase(), W - 40, 800, 22), W / 2, 22); }
    const cy = label ? H / 2 + 12 : H / 2;
    if (done) { g.fillStyle = '#fff'; g.fillText(fitFont(g, doneText || 'Done!', W - 40, 900, 54), W / 2, cy); return; }
    icon(g, iconKind, 46, cy, 24);
    const t = total > 0 ? `${val} / ${total}` : `${val}`;
    g.fillStyle = '#ffffff'; g.fillText(fitFont(g, t, W - 110, 900, 58), W / 2 + 26, cy);
    if (total > 0) { const f = Math.max(0, Math.min(1, val / total)); g.fillStyle = '#ffffff22'; g.fillRect(24, H - 18, W - 48, 8); g.fillStyle = hex(color); g.fillRect(24, H - 18, (W - 48) * f, 8); }
  });
}
class ProgressEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.refs = this.object3D.userData.refs || {};
    this.group = str(part, 'group', ''); this.mode = str(part, 'count', 'collected'); this.label = str(part, 'label', '') || this.group;
    this.doneText = str(part, 'doneText', 'Done!'); this.hideDone = bool(part, 'hideWhenDone', false); this.floating = str(part, 'style', 'sign') === 'floating';
    this.color = colorOf(part, 'gold'); this.acc = 1; this.last = ''; this.popT = 1; this.t = 0; this.done = false; this.doneT = 0;
  }
  read() {
    const G = this.ctx.rules?.groups; if (!G || !this.group) return { val: 0, total: 0, done: false };
    const total = G.count(this.group); let val, done;
    switch (this.mode) {
      case 'defeated': val = G.defeated(this.group); done = total > 0 && val >= total; break;
      case 'broken': val = G.broken(this.group); done = total > 0 && val >= total; break;
      case 'left': val = G.present(this.group); done = total > 0 && val === 0; return { val, total: 0, done };
      default: val = G.got(this.group); done = total > 0 && val >= total;
    }
    return { val, total, done };
  }
  update(dt) {
    this.t += dt;
    const b = this.refs.board; if (b) { if (this.floating) b.position.y = 1.4 + Math.sin(this.t * 2) * 0.08; if (this.popT < 1) { this.popT += dt * 3; popNode(b, this.popT); } }
    if (this.done && this.hideDone && (this.doneT += dt) > 1.8) { this.hideDone = false; this.setActive(false); return; }
    if ((this.acc += dt) < 0.1) return; this.acc = 0;
    const r = this.read(); const key = r.val + '/' + r.total + (r.done ? '!' : '');
    if (key === this.last) return;
    const first = this.last === ''; this.last = key;
    const d = { label: this.label, val: r.val, total: r.total, done: r.done, doneText: this.doneText, iconKind: groupIcon(this.ctx, this.group), color: this.color };
    drawProgress(this.refs.scr, d); drawProgress(this.refs.back, d);
    if (first) return;
    this.popT = 0;
    if (r.done && !this.done) { this.done = true; sfx(this.ctx, 'star', this.pos); burst(this.ctx, 'confetti', _v.set(this.pos.x, this.pos.y + 2, this.pos.z), { count: 30 }); }
    else sfx(this.ctx, 'blip', this.pos, { pitch: 1 + Math.min(1, r.total ? r.val / r.total : 0) * 0.5 });
  }
  dispose() { this.refs.scr?.dispose(); this.refs.back?.dispose(); }
}

// ================================================================== counter board (variable display)
function drawNumber(scr, { label, value, max, color, digits }) {
  scr.draw((g, W, H) => {
    roundRect(g, 4, 4, W - 8, H - 8, 16); g.fillStyle = max != null && value >= max ? '#1f6b3a' : '#0b1220'; g.fill();
    g.strokeStyle = hex(color); g.lineWidth = 6; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (label) { g.fillStyle = '#cfe0ff'; g.fillText(fitFont(g, label.toUpperCase(), W - 40, 800, 22), W / 2, 22); }
    const v = Math.round(value * 100) / 100; let s = Number.isInteger(v) ? String(Math.abs(v)).padStart(digits, '0') : String(Math.abs(v)); if (v < 0) s = '-' + s;
    if (max != null) s += ' / ' + max;
    const cy = label ? H / 2 + 12 : H / 2;
    s = fitFont(g, s, W - 36, 900, 66, 'ui-monospace, Menlo, monospace');
    g.fillStyle = '#ffffff12'; g.fillText(s.replace(/\d/g, '8'), W / 2, cy);
    g.fillStyle = hex(color); g.shadowColor = hex(color); g.shadowBlur = 14; g.fillText(s, W / 2, cy); g.shadowBlur = 0;
  });
}
class VarBoardEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.refs = this.object3D.userData.refs || {};
    this.var = str(part, 'var', 'Score') || 'Score'; this.label = str(part, 'label', '') || this.var; this.digits = Math.max(1, Math.min(6, num(part, 'digits', 2) | 0));
    const mx = num(part, 'max', 0); this.max = mx > 0 ? mx : null; this.color = colorOf(part, 'teal'); this.floating = str(part, 'style', 'board') === 'floating';
    this.last = null; this.acc = 1; this.popT = 1; this.t = 0;
    try { ctx.rules?.vars?.declare?.(this.var, bool(part, 'hud', false) ? { hud: { label: this.label, max: this.max } } : {}); } catch (e) {}
    if (bool(part, 'hud', false)) { const sp = ctx.rules?.vars?.spec?.(this.var); if (sp && !sp.hud) sp.hud = { label: this.label, max: this.max }; }
  }
  update(dt) {
    this.t += dt;
    const b = this.refs.board; if (b) { if (this.floating) b.position.y = 1.4 + Math.sin(this.t * 2) * 0.08; if (this.popT < 1) { this.popT += dt * 3; popNode(b, this.popT); } }
    if ((this.acc += dt) < 0.1) return; this.acc = 0;
    const v = this.ctx.rules?.vars?.get?.(this.var) ?? 0; if (v === this.last) return;
    const first = this.last === null; const up = v > (this.last ?? v); this.last = v;
    const d = { label: this.label, value: v, max: this.max, color: this.color, digits: this.digits };
    drawNumber(this.refs.scr, d); drawNumber(this.refs.back, d);
    if (first) return;
    this.popT = 0; sfx(this.ctx, this.max != null && v >= this.max ? 'star' : 'blip', this.pos, { pitch: up ? 1.2 : 0.8 });
    burst(this.ctx, 'sparkle', _v.set(this.pos.x, this.pos.y + (this.refs.board?.position.y ?? 1.6), this.pos.z), { count: 6 });
  }
  dispose() { this.refs.scr?.dispose(); this.refs.back?.dispose(); }
}

// ================================================================== poof block
const BW = 2, BH = 1, BD = 2;
function poofMesh(part, kit) {
  const c = colorOf(part, 'pink');
  const g = kit.group();
  const body = kit.roundedBox(BW, BH, BD, 0.14, c); body.name = 'body'; g.add(body);
  const lite = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.45).getHex();
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const s = kit.cyl(0.2, 0.2, 0.08, lite, 14); s.position.set(x, BH, z); g.add(s); }
  const band = kit.box(BW + 0.02, 0.12, BD + 0.02, new THREE.Color(c).multiplyScalar(0.7).getHex()); band.position.y = BH * 0.42; g.add(band);
  return g;
}
function ghostOutline(color) {
  const eg = new THREE.EdgesGeometry(new THREE.BoxGeometry(BW, BH, BD)); eg.translate(0, BH / 2, 0);
  const mat = new THREE.LineDashedMaterial({ color, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.75, depthWrite: false });
  const l = new THREE.LineSegments(eg, mat); l.computeLineDistances(); l.renderOrder = 2; l.visible = false; l.name = 'poof-ghost';
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  l.onBeforeRender = () => { const t = ((typeof performance !== 'undefined' ? performance.now() : 0) - t0) / 1000; mat.opacity = 0.45 + 0.3 * Math.sin(t * 3.2); };
  return l;
}
class PoofBlock extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    const pr = part.props || (part.props = {});
    this.when = str(part, 'when', 'rule'); this.action = str(part, 'action', 'appear'); this.watch = str(part, 'watch', ''); this.channel = str(part, 'channel', 'A');
    this.follow = bool(part, 'follow', true); this.secs = Math.max(0, num(part, 'seconds', 0)); this.beat = Math.max(0.25, num(part, 'beat', 2)); this.style = str(part, 'style', 'poof'); this.delay = Math.max(0, num(part, 'delay', 0));
    if (bool(part, 'startHidden', true)) pr.$hidden = true;
    this.left = 0; this.blinkT = 0;
    if (bool(part, 'outline', true) && ctx.root) { this.ghost = ghostOutline(colorOf(part, 'pink')); ctx.root.add(this.ghost); this.syncGhost(); }
  }
  syncGhost() { const g = this.ghost; if (!g) return; g.position.copy(this.pos); g.rotation.y = this.yaw; g.scale.copy(this.scale); g.updateMatrix(); }
  partRules() {
    const fx = this.style, act = (verb) => ({ do: verb, group: '@owner', fx, delay: this.delay || undefined, for: this.secs > 0 && verb !== 'appear' ? this.secs : undefined });
    const opp = { appear: 'vanish', vanish: 'appear', toggle: 'toggle' }[this.action] || 'vanish';
    const name = `Poof block (${this.when})`;
    switch (this.when) {
      case 'signal': { const out = [{ name, when: { on: 'channelOn', channel: this.channel }, then: [act(this.action)], once: false }]; if (this.follow && this.action !== 'toggle') out.push({ name: name + ' off', when: { on: 'channelOff', channel: this.channel }, then: [{ ...act(opp), for: undefined }], once: false }); return out; }
      case 'collectedAll': case 'defeatedAll': return this.watch ? [{ name, when: { on: this.when, group: this.watch }, then: [act(this.action)], once: true }] : [];
      case 'enter': return this.watch ? [{ name, when: { on: 'enter', zone: this.watch }, then: [act(this.action)], once: false }] : [];
      case 'stoodOn': return [{ name, when: { on: 'stoodOn', group: '@owner' }, then: [{ ...act(this.action === 'appear' ? 'vanish' : this.action), delay: this.delay || 0.5, for: this.secs || 3 }], once: false }];
      case 'every': return [{ name, when: { on: 'every', every: this.beat, start: this.beat }, then: [{ do: 'toggle', group: '@owner', fx }], once: false }];
      default: return [];
    }
  }
  onActiveChange(on) {
    if (this.ghost) { this.syncGhost(); this.ghost.visible = !on; }
    this.left = on && this.secs > 0 && this.action === 'appear' && this.when !== 'stoodOn' && this.when !== 'every' ? this.secs : 0;
    this.object3D.visible = on;
  }
  update(dt) {
    if (this.left > 0) {
      this.left -= dt;
      if (this.left < 1.5) { this.blinkT += dt * (this.left < 0.6 ? 16 : 9); this.object3D.visible = Math.sin(this.blinkT * Math.PI) > -0.3; }
      if (this.left <= 0) { this.object3D.visible = true; this.setActive(false, { fx: this.style !== 'instant' }); }
    }
    if (this.mover && this.ghost) this.syncGhost();
  }
  dispose() { if (this.ghost) { this.ghost.parent?.remove(this.ghost); this.ghost.geometry.dispose(); this.ghost.material.dispose(); this.ghost = null; } }
}

// ================================================================== reward spot
function rewardMesh(part, kit) {
  const c = colorOf(part, 'gold'); const g = kit.group();
  g.add(kit.cyl(0.8, 0.9, 0.35, BODY, 24));
  g.add(kit.at(kit.cyl(0.62, 0.7, 0.3, BODY2, 24), 0, 0.35, 0));
  const ring = kit.mesh ? kit.mesh(new THREE.TorusGeometry(0.66, 0.06, 8, 32), kit.glow(c)) : new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: c }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.66; ring.name = 'ring'; g.add(ring);
  const orb = kit.group(); orb.name = 'orb';
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.3, transparent: true, opacity: 0.85 }));
  orb.add(ball); orb.position.y = 1.35; g.add(orb);
  const scr = screen(1.3, 0.55); scr.mesh.position.set(0, 2.15, 0); scr.mesh.name = 'counter'; g.add(scr.mesh);
  if (!bool(part, 'showCounter', true)) scr.mesh.visible = false;
  g.userData.refs = { ring, orb, scr };
  return g;
}
const REWARD_PART = { goal_star: 'goal_star', key: 'key', coins: 'coin', heart: 'heart', gem: 'gem' };
class RewardSpot extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.refs = this.object3D.userData.refs || {};
    this.watch = str(part, 'watch', ''); this.when = str(part, 'when', 'collectedAll'); this.n = Math.max(1, num(part, 'n', 3) | 0);
    this.color = colorOf(part, 'gold'); this.t = 0; this.acc = 1; this.last = ''; this.done = false; this.doneT = 0; this.ruleId = null;
  }
  partRules() {
    const pr = this.part.props || {}; if (!this.watch) return [];
    const show = bool(this.part, 'showIt', true); const reward = str(this.part, 'reward', 'goal_star');
    const type = reward === 'custom' ? str(this.part, 'rewardPart', '') : REWARD_PART[reward] || (reward === 'none' ? '' : reward);
    const then = [];
    if (type) then.push({ do: 'spawn', part: type, n: reward === 'coins' ? 8 : 1, at: '@owner', pop: reward === 'coins', lift: 0.25, show });
    const app = str(this.part, 'appear', ''); if (app) then.push({ do: 'appear', group: app, show: show && !type });
    const opn = str(this.part, 'open', ''); if (opn) then.push({ do: 'open', group: opn });
    const ch = str(this.part, 'channel', ''); if (ch) then.push({ do: 'setChannel', channel: ch, value: true });
    const say = str(this.part, 'say', ''); if (say) then.push({ do: 'say', text: say, delay: show ? 1 : 0 });
    let when;
    switch (this.when) {
      case 'defeatedAll': when = { on: 'defeatedAll', group: this.watch }; break;
      case 'collectedN': when = { on: 'collectedN', group: this.watch, n: this.n }; break;
      case 'defeatedN': when = { on: 'defeatedN', group: this.watch, n: this.n }; break;
      case 'brokenAll': when = { on: 'broken', group: this.watch, all: true }; break;
      case 'stoodOnAll': when = { on: 'allAtOnce', group: this.watch, how: 'stoodOn' }; break;
      default: when = { on: 'collectedAll', group: this.watch };
    }
    this.ruleId = `reward:${this.part.id ?? this.watch}`;
    void pr;
    return [{ id: this.ruleId, name: `Reward for ${this.watch}`, when, then, once: true }];
  }
  progress() {
    const G = this.ctx.rules?.groups; if (!G) return { val: 0, total: 0 };
    const total = G.count(this.watch);
    switch (this.when) {
      case 'defeatedAll': return { val: G.defeated(this.watch), total };
      case 'defeatedN': return { val: Math.min(this.n, G.defeated(this.watch)), total: this.n };
      case 'collectedN': return { val: Math.min(this.n, G.got(this.watch)), total: this.n };
      case 'brokenAll': return { val: G.broken(this.watch), total };
      case 'stoodOnAll': return { val: 0, total: 0 };
      default: return { val: G.got(this.watch), total };
    }
  }
  update(dt) {
    this.t += dt; const { orb, ring, scr } = this.refs;
    if (orb?.visible) { orb.position.y = 1.35 + Math.sin(this.t * 2.2) * 0.1; orb.rotation.y += dt * 1.5; }
    if (ring) ring.rotation.z += dt * (this.done ? 3 : 0.8);
    if (this.done) { if (orb?.visible && (this.doneT += dt) > 0.05) { orb.visible = false; } return; }
    if ((this.acc += dt) < 0.12) return; this.acc = 0;
    const fired = this.ruleId && this.ctx.rules?.get?.(this.ruleId)?.fired > 0;
    if (fired) {
      this.done = true; const at = _v.set(this.pos.x, this.pos.y + 1.4 * this.scale.y, this.pos.z);
      burst(this.ctx, 'confetti', at, { count: 36 }); burst(this.ctx, 'sparkle', at, { count: 20, color: this.color }); sfx(this.ctx, 'star', at);
      if (scr?.mesh) scr.mesh.visible = false;
      return;
    }
    if (!scr?.mesh?.visible) return;
    const p = this.progress(); const key = p.val + '/' + p.total; if (key === this.last) return;
    const first = this.last === ''; this.last = key;
    scr.draw((g, W, H) => {
      roundRect(g, 4, 4, W - 8, H - 8, 18); g.fillStyle = '#10162acc'; g.fill(); g.strokeStyle = hex(this.color); g.lineWidth = 5; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; icon(g, groupIcon(this.ctx, this.watch), 40, H / 2, 22);
      const s = p.total ? `${p.val} / ${p.total}` : '?'; g.fillStyle = '#fff'; g.fillText(fitFont(g, s, W - 100, 900, 52), W / 2 + 22, H / 2);
    });
    if (!first) { sfx(this.ctx, 'blip', this.pos, { pitch: 1 + (p.total ? p.val / p.total : 0) * 0.6 }); if (orb) orb.scale.setScalar(1.3); }
    if (orb && orb.scale.x > 1) orb.scale.setScalar(Math.max(1, orb.scale.x - 0.05));
  }
  dispose() { this.refs.scr?.dispose(); }
}

// ================================================================== timer / stopwatch
function timerMesh(part, kit) {
  const c = colorOf(part, 'orange'); const g = kit.group();
  g.add(kit.cyl(0.45, 0.55, 0.2, BODY, 20));
  g.add(kit.at(kit.cyl(0.08, 0.1, 1.4, BODY2, 8), 0, 0.2, 0));
  const head = kit.group(); head.name = 'head'; head.position.y = 2.0;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.22, 32), kit.mat ? kit.mat(c) : new THREE.MeshStandardMaterial({ color: c })); rim.rotation.x = Math.PI / 2; head.add(rim);
  const face = screen(1.0, 1.0); face.mesh.position.z = 0.115; head.add(face.mesh);
  const back = screen(1.0, 1.0); back.mesh.position.z = -0.115; back.mesh.rotation.y = Math.PI; head.add(back.mesh);
  const bell = kit.group(); bell.name = 'bell'; bell.position.y = 0.66;
  bell.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), kit.mat ? kit.mat(0xffd23f) : new THREE.MeshStandardMaterial({ color: 0xffd23f })));
  head.add(bell); g.add(head);
  g.userData.refs = { head, face, back, bell };
  return g;
}
const fmtTime = (s, tenths) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return tenths ? `${m}:${r.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.ceil(r - 1e-6) === 60 ? 59 : Math.ceil(r - 1e-6)).padStart(2, '0')}`; };
class TimerEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.refs = this.object3D.userData.refs || {};
    this.name = str(part, 'name', 'Timer') || 'Timer'; this.mode = str(part, 'mode', 'countdown'); this.total = Math.max(1, num(part, 'seconds', 30));
    this.startOn = str(part, 'startOn', 'touch'); this.ch = str(part, 'channel', 'A'); this.stopCh = str(part, 'stopChannel', ''); this.out = str(part, 'outChannel', 'B');
    this.onEnd = str(part, 'onEnd', 'signal'); this.hud = bool(part, 'hud', true); this.label = str(part, 'label', '') || this.name; this.color = colorOf(part, 'orange');
    this.running = false; this.left = this.total; this.elapsed = 0; this.ended = false; this.last = ''; this.ringT = 0; this.touchCd = 0; this.t = 0;
    this.unsub = [];
    if (ctx.signals?.on) {
      if (this.startOn === 'signal' && this.ch) this.unsub.push(ctx.signals.on(this.ch, (on) => { if (on) this.start(); }));
      if (this.stopCh) this.unsub.push(ctx.signals.on(this.stopCh, (on) => { if (on) this.stop(true); }));
    }
    this.draw(true);
  }
  partRules() { return this.startOn === 'levelStart' ? [{ name: `${this.name} starts`, when: { on: 'levelStart' }, then: [{ do: 'motionStart', group: '@owner' }], once: true }] : []; }
  onRuleAction(verb) {
    if (verb === 'motionStart') { this.start(); return true; }
    if (verb === 'motionStop') { this.stop(true); return true; }
    if (verb === 'motionReverse') { this.reset(); return true; }
    if (verb === 'toggle') { if (this.running) this.stop(true); else this.start(); return true; }
    return false;
  }
  start() {
    if (this.running) return; if (this.ended) this.reset();
    this.running = true; this.ended = false; sfx(this.ctx, 'switch', this.pos, { pitch: 1.2 });
    if (this.mode === 'countdown' && this.hud) this.ctx.rules?.startTimer?.({ name: this.name, seconds: this.left, label: this.label });
    burst(this.ctx, 'sparkle', _v.set(this.pos.x, this.pos.y + 2, this.pos.z), { count: 10, color: this.color });
  }
  stop(byUser) {
    if (!this.running) return; this.running = false;
    if (this.mode === 'countdown') { if (this.hud) this.ctx.rules?.stopTimer?.(this.name); return; }
    if (byUser) {
      const R = this.ctx.rules, t = Math.round(this.elapsed * 100) / 100;
      R?.vars?.set?.(this.name, t);
      const bestKey = this.name + ' best', best = R?.vars?.get?.(bestKey) || 0, isBest = !best || t < best;
      if (isBest) R?.vars?.set?.(bestKey, t);
      try { this.ctx.game?.toast?.(`${this.label}: ${t.toFixed(2)} s${isBest ? ' (best!)' : ''}`); } catch (e) {}
      if (this.out) this.ctx.signals?.pulse?.(this.out);
      this.ringT = 1; sfx(this.ctx, isBest ? 'star' : 'checkpoint', this.pos);
    }
  }
  reset() { this.running = false; this.ended = false; this.left = this.total; this.elapsed = 0; if (this.hud) this.ctx.rules?.stopTimer?.(this.name); this.draw(true); }
  finish() {
    this.running = false; this.ended = true; this.left = 0; this.ringT = 1.5;
    sfx(this.ctx, 'switch', this.pos, { pitch: 0.6 }); burst(this.ctx, 'star', _v.set(this.pos.x, this.pos.y + 2.6, this.pos.z), { count: 12 });
    if (!this.hud) this.ctx.rules?.fire?.('timerEnd', { name: this.name });
    if (this.onEnd === 'signal' && this.out) this.ctx.signals?.pulse?.(this.out);
    else if (this.onEnd === 'hold' && this.out) this.ctx.signals?.set?.(this.out, true);
    else if (this.onEnd === 'win') this.ctx.game?.win?.({ force: true });
    else if (this.onEnd === 'lose') { try { this.ctx.player?.kill?.('timer'); } catch (e) {} }
  }
  draw(force) {
    const s = this.mode === 'stopwatch' ? fmtTime(this.elapsed, true) : fmtTime(this.left, this.left < 10);
    const low = this.mode === 'countdown' && this.left <= 5 && this.running;
    const key = s + (low ? '!' : '') + (this.ended ? 'e' : ''); if (!force && key === this.last) return; this.last = key;
    const paint = (g, W, H) => {
      g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 6, 0, 7); g.fillStyle = low ? '#5a0e16' : '#0e1424'; g.fill();
      const f = this.mode === 'countdown' ? this.left / this.total : (this.elapsed % 60) / 60;
      g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, f))); g.strokeStyle = hex(this.color); g.lineWidth = 12; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(fitFont(g, s, W - 70, 900, 64, 'ui-monospace, Menlo, monospace'), W / 2, H / 2 + 6);
      g.fillStyle = '#cfe0ff'; g.fillText(fitFont(g, this.label.toUpperCase(), W - 90, 800, 20), W / 2, H / 2 - 52);
      if (!this.running && !this.ended) { g.fillStyle = '#ffffffaa'; g.fillText(fitFont(g, this.startOn === 'touch' ? 'TOUCH TO START' : 'READY', W - 90, 800, 16), W / 2, H / 2 + 54); }
    };
    this.refs.face?.draw(paint); this.refs.back?.draw(paint);
  }
  update(dt) {
    this.t += dt; if (this.touchCd > 0) this.touchCd -= dt;
    if (this.startOn === 'touch' && !this.running && this.touchCd <= 0) {
      const P = this.ctx.player; if (P && !P.dead && Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < 1.1 && Math.abs(P.pos.y - this.pos.y) < 2.2) { this.touchCd = 1.5; if (this.mode === 'stopwatch' || !this.ended) this.start(); else { this.reset(); this.start(); } }
    }
    if (this.running) {
      if (this.mode === 'countdown') {
        const ht = this.hud ? this.ctx.rules?.timer?.(this.name) : null;
        if (this.hud && this.ctx.rules?.timer) { if (ht) this.left = ht.left; else this.left = Math.max(0, this.left - dt); if (!ht || this.left <= 0) this.finish(); }
        else { this.left -= dt; if (this.left <= 0) this.finish(); }
      } else this.elapsed += dt;
    }
    const bell = this.refs.bell; if (bell) { if (this.ringT > 0) { this.ringT -= dt; bell.rotation.z = Math.sin(this.t * 40) * 0.5 * Math.min(1, this.ringT); } else bell.rotation.z = 0; }
    this.draw(false);
  }
  dispose() { for (const u of this.unsub) u(); this.refs.face?.dispose(); this.refs.back?.dispose(); }
}

// ================================================================== defs
const LOGIC_TAGS = ['logic', 'rules', 'v3'];
export default [
  {
    id: 'trigger_zone', category: 'logic', label: 'Trigger Zone', size: [ZW, ZH, ZD], scaleMode: 'xyz', nameIsGroup: true,
    description: 'Invisible named area for rules: "when the hero enters the zone, close the gate". Stretch it to fit; it can also keep a signal ON while someone is inside.',
    tags: [...LOGIC_TAGS, 'zone', 'trigger', 'music', 'soundtrack', 'area', 'volume', 'sensor', 'region'], emits: ['enter', 'leave'], accepts: ['appear', 'vanish', 'toggle'],
    props: {
      name: P('Name', 'text', 'Zone', 'Rules pick this zone by its name (several zones may share a name: entering any counts)'),
      shape: P('Shape', 'select', 'box', 'A box or a round (cylinder) area', { options: opts(['box', 'Box'], ['round', 'Round']) }),
      who: P('Who counts for the signal', 'select', 'hero', 'Who switches the signal on by standing inside', { options: opts(['hero', 'The hero'], ['enemies', 'Enemies'], ['anyone', 'Anyone']) }),
      channel: P('Signal while inside', 'channel', '', 'Turns this signal ON while someone is inside and OFF when they leave (blank = none)'),
      musicCue: P('Track ID', 'text', '', 'Use a song ID, a built-in theme or silence. Blank keeps the music already playing.'),
      musicSpatial: P('Local speaker', 'bool', false, 'Play a Music Room tune from this zone’s centre over the level soundtrack. The zone sets its range. Built-in tunes use a toy arrangement.'),
      speakerGain: P('Speaker volume', 'number', 0.7, 'Maximum local level at the centre, fading to zero at the edges', {min:0,max:1,step:0.05}),
      musicFadeUnit: P('Fade units','select','seconds','Use seconds or count beats or whole bars in the current meter.',{
        placementDefault:'bars',options:opts(['seconds','Seconds'],['beats','Beats'],['bars','Bars'])}),
      musicFade: P('Enter fade', 'number', 1, 'Time to reach the new theme, up to twelve seconds.', {min:0,max:12,step:0.1}),
      musicExit: P('Exit fade', 'number', 1.5, 'Time to restore the underlying arrangement, up to twelve seconds.', {min:0,max:12,step:0.1,placementDefault:1}),
      musicSync: P('Enter on','select','now','Choose the next musical boundary.',{placementDefault:'bar',options:opts(['now','Immediately'],['beat','Next beat'],['bar','Next bar'],['marker','Named cue'])}),
      musicMarker: P('Entry cue','text','','Use the next matching cue of the level theme, or the next bar if missing.'),
      musicExitSync: P('Leave on','select','same','Set an independent boundary for leaving the zone.',{options:opts(['same','Same as entry'],['now','Immediately'],['beat','Next beat'],['bar','Next bar'],['marker','Named cue'])}),
      musicExitMarker: P('Exit cue','text','','Use a different cue of the level theme when leaving.'),
      musicPosition: P('Play from','select','beat','Keep the beat or choose a new position in a Music Room song.',{options:opts(['beat','Shared beat'],['restart','Beginning'],['resume','Last position'],['marker','Named cue'])}),
      musicTo: P('Start at cue','text','','Start the incoming song at this cue. The level beat keeps running.'),
      musicLeave: P('When leaving','select','restore','Return to the next active theme, keep the song or restart the outside song.',{options:opts(['restore','Restore mix'],['continue','Keep playing'],['restart','Restart outside'])}),
      musicEnterMotif: P('Entry jingle','text','','Play the first bar of a Music Room song when the zone comes in.'),
      musicExitMotif: P('Exit jingle','text','','Play the first bar of a Music Room song when the zone ends.'),
      musicStem: P('Layer name','text','','Bring in every instrument set to this named layer in the Music Room.'),
      musicStemGain: P('Layer level','number',1,'Strength of this named layer at full volume.',{min:0,max:1,step:.05}),
      musicFilter: P('Low-pass (Hz)','number',0,'Soften bright sounds. Zero disables the filter.',{min:0,max:18000,step:100}),
      musicMargin: P('Exit margin (m)','number',.35,'Wait this far past the edge before releasing a theme.',{min:0,max:4,step:.05}),
      musicStay: P('Minimum stay (s)','number',0,'Wait inside for this long before queuing the change.',{min:0,max:12,step:.1}),
      musicDirection: P('Approach','select','any','Use the direction of movement relative to the facing of the zone.',{options:opts(['any','Either way'],['front','Toward front'],['back','Toward back'])}),
      musicLayer: P('Extra intensity', 'number', 0, 'Adds drums or brings in lanes marked Intensity', {min:0,max:1,step:0.05}),
      musicFeather: P('Layer fade distance', 'number', 0, 'Metres from the edge to full extra intensity', {min:0,max:40,step:0.25}),
      musicPriority: P('Music priority', 'number', 0, 'Higher wins, then smaller zone', {min:-20,max:20,step:1}),
      musicSchedule: P('Music schedule', 'text', '', 'Optional calendar condition such as winter friday 17-23 | rain'),
      musicTime: P('Music time', 'select', 'any', 'Use the level clock', {options:opts(['any','Always'],['dawn','Dawn'],['day','Day'],['dusk','Dusk'],['night','Night'])}),
      showInPlay: P('Visible in play', 'bool', false, 'Shows a soft glowing outline during play (goal areas, safe spots)'),
      color: P('Colour', 'select', 'teal', 'Outline colour in the editor and in play', { options: COLOR_OPTS }),
    },
    buildMesh: zoneMesh, create: (part, ctx) => new ZoneEntity(part, ctx),
  },
  {
    id: 'counter_display', category: 'logic', label: 'Group Progress Sign', size: [1.9, 2.6, 0.3], scaleMode: 'uniform', nameIsGroup: false,
    description: 'Sign that counts a group live, like "3 / 6" coins or "2 foes left", and cheers when the group is done. Put it next to a coin trail or an arena.',
    tags: [...LOGIC_TAGS, 'counter', 'progress', 'sign', 'display', 'score', 'hud'],
    props: {
      group: P('Group', 'text', '', 'The group to count (its name from "Group as..." or a $group); "#coin" counts every coin'),
      count: P('Count', 'select', 'collected', 'What to count', { options: opts(['collected', 'Collected'], ['defeated', 'Defeated'], ['left', 'Still left'], ['broken', 'Broken']) }),
      label: P('Caption', 'text', '', 'Text above the number (blank = the group name)'),
      doneText: P('When done', 'text', 'Done!', 'Shown when the whole group is collected / defeated'),
      hideWhenDone: P('Poof away when done', 'bool', false, 'The sign vanishes in a poof shortly after the group is done'),
      style: P('Style', 'select', 'sign', 'A sign on a post, or a board floating in the air', { options: opts(['sign', 'Sign on a post'], ['floating', 'Floating board']) }),
      color: P('Colour', 'select', 'gold', 'Frame and progress-bar colour', { options: COLOR_OPTS }),
    },
    buildMesh: (part, kit) => { const g = boardMesh(kit, 1.6, 0.8, colorOf(part, 'gold'), str(part, 'style', 'sign')); const d = { label: str(part, 'label', '') || str(part, 'group', '') || 'Group', val: 0, total: 6, done: false, iconKind: 'coin', color: colorOf(part, 'gold') }; drawProgress(g.userData.refs.scr, d); drawProgress(g.userData.refs.back, d); return g; },
    create: (part, ctx) => new ProgressEntity(part, ctx),
  },
  {
    id: 'var_display', category: 'logic', label: 'Counter Board', size: [1.9, 2.6, 0.3], scaleMode: 'uniform', nameIsGroup: false,
    description: 'Scoreboard for a rule counter (a named number such as Switches or Boss hits). Rules add to it; it pops on every change and lights up at its goal.',
    tags: [...LOGIC_TAGS, 'counter', 'variable', 'number', 'scoreboard', 'display', 'hud'],
    props: {
      var: P('Counter', 'text', 'Score', 'Name of the rule counter to show (created on first use)'),
      label: P('Caption', 'text', '', 'Text above the digits (blank = the counter name)'),
      max: P('Goal (0 = none)', 'number', 0, 'Shows "n / goal" and glows green when reached', { min: 0, max: 9999, step: 1 }),
      digits: P('Digits', 'number', 2, 'Pads the number with zeros', { min: 1, max: 6, step: 1 }),
      hud: P('Also show on screen', 'bool', false, 'Adds a pill with this counter to the play screen'),
      style: P('Style', 'select', 'board', 'A board on a post, or floating in the air', { options: opts(['board', 'Board on a post'], ['floating', 'Floating board']) }),
      color: P('Colour', 'select', 'teal', 'Digit and frame colour', { options: COLOR_OPTS }),
    },
    buildMesh: (part, kit) => { const g = boardMesh(kit, 1.6, 0.8, colorOf(part, 'teal'), str(part, 'style', 'board') === 'floating' ? 'floating' : 'sign'); const mx = num(part, 'max', 0); const d = { label: str(part, 'label', '') || str(part, 'var', 'Score'), value: 0, max: mx > 0 ? mx : null, color: colorOf(part, 'teal'), digits: Math.max(1, num(part, 'digits', 2) | 0) }; drawNumber(g.userData.refs.scr, d); drawNumber(g.userData.refs.back, d); return g; },
    create: (part, ctx) => new VarBoardEntity(part, ctx),
  },
  {
    id: 'poof_block', category: 'contraptions', label: 'Poof Block', size: [BW, BH, BD], scaleMode: 'xyz',
    description: 'Solid block that poofs in or out on its own: when a signal turns on, when a group is all collected or defeated, when the hero enters a zone, when stood on (crumble) or on a beat. A dotted outline shows where it will appear.',
    tags: [...LOGIC_TAGS, 'platform', 'appear', 'vanish', 'hidden', 'switch block', 'beat block', 'crumble', 'reward'], emits: ['stoodOn'], accepts: ['appear', 'vanish', 'toggle'],
    props: {
      startHidden: P('Starts hidden', 'bool', true, 'Hidden at the start (dotted outline) until its cue makes it appear'),
      when: P('Cue', 'select', 'signal', 'What makes it poof', { options: opts(['rule', 'Only when a rule says'], ['signal', 'A signal turns on'], ['collectedAll', 'A group is all collected'], ['defeatedAll', 'A group is all defeated'], ['enter', 'The hero enters a zone'], ['stoodOn', 'Stood on (crumbles, then returns)'], ['every', 'On a beat (switches every N s)']) }),
      action: P('Then', 'select', 'appear', 'What the cue does to the block', { options: opts(['appear', 'Appear'], ['vanish', 'Vanish'], ['toggle', 'Switch there / gone']) }),
      channel: P('Signal', 'channel', 'A', 'Cue "a signal turns on": the signal to listen to'),
      follow: P('Follow the signal', 'bool', true, 'Cue "signal": undo it when the signal turns off again (hold-type plates)'),
      watch: P('Group or zone', 'text', '', 'Cue "group" or "zone": its name'),
      seconds: P('For seconds (0 = stays)', 'number', 0, 'Appear / vanish only for this long, then switch back (blinks before it goes)', { min: 0, max: 120, step: 0.5 }),
      delay: P('Delay (s)', 'number', 0, 'Wait this long after the cue (crumble default 0.5 s)', { min: 0, max: 30, step: 0.1 }),
      beat: P('Beat (s)', 'number', 2, 'Cue "on a beat": seconds between switches; pair a hidden and a visible block for beat-block courses', { min: 0.25, max: 30, step: 0.25 }),
      style: P('Poof style', 'select', 'poof', 'How it appears', { options: opts(['poof', 'Poof'], ['build', 'Build up'], ['drop', 'Drop in'], ['fade', 'Fade'], ['instant', 'Instant']) }),
      outline: P('Dotted outline while hidden', 'bool', true, 'Shows where the block will appear'),
      color: P('Colour', 'select', 'pink', 'Block colour', { options: COLOR_OPTS }),
    },
    buildMesh: poofMesh, colliders: () => [box(BW, BH, BD)], create: (part, ctx) => new PoofBlock(part, ctx),
  },
  {
    id: 'reward_spot', category: 'logic', label: 'Reward Spot', size: [1.8, 2.5, 1.8], scaleMode: 'uniform',
    description: 'Pedestal that watches a group: collect all of it (or defeat, break or stand on all of it) and a reward pops out with a camera glance. Shows "3 / 6" while you work on it; can also open, reveal or signal more.',
    tags: [...LOGIC_TAGS, 'reward', 'star', 'red coins', 'challenge', 'pedestal', 'prize'], accepts: ['appear', 'vanish', 'toggle'],
    props: {
      watch: P('Group', 'text', '', 'The group to watch (e.g. "Red coins")'),
      when: P('When', 'select', 'collectedAll', 'What finishes the challenge', { options: opts(['collectedAll', 'All collected'], ['defeatedAll', 'All defeated'], ['collectedN', 'N collected'], ['defeatedN', 'N defeated'], ['brokenAll', 'All broken'], ['stoodOnAll', 'All stood on at once']) }),
      n: P('N', 'number', 3, 'For "N collected / defeated"', { min: 1, max: 999, step: 1 }),
      reward: P('Reward', 'select', 'goal_star', 'What pops out', { options: opts(['goal_star', 'Goal star'], ['key', 'Key'], ['coins', 'Coin shower'], ['heart', 'Heart'], ['gem', 'Gem'], ['custom', 'Another part...'], ['none', 'Nothing']) }),
      rewardPart: P('Custom reward part', 'parttype', 'goal_star', 'Reward "Another part": which part pops out'),
      appear: P('Also make appear', 'text', '', 'A group that appears at the same time (blank = none)'),
      open: P('Also open', 'text', '', 'A door / gate group that opens at the same time (blank = none)'),
      channel: P('Also turn on signal', 'channel', '', 'A signal turned ON at the same time (blank = none)'),
      say: P('Caption', 'text', '', 'A line shown when the reward appears (blank = none)'),
      showIt: P('Show it', 'bool', true, 'The camera glides over to show the reward appearing'),
      showCounter: P('Show counter', 'bool', true, 'Floating "3 / 6" above the pedestal'),
      color: P('Colour', 'select', 'gold', 'Glow colour', { options: COLOR_OPTS }),
    },
    buildMesh: (part, kit) => { const g = rewardMesh(part, kit); g.userData.refs.scr.draw((c, W, H) => { roundRect(c, 4, 4, W - 8, H - 8, 18); c.fillStyle = '#10162acc'; c.fill(); c.strokeStyle = hex(colorOf(part, 'gold')); c.lineWidth = 5; c.stroke(); icon(c, 'coin', 40, H / 2, 22); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(fitFont(c, str(part, 'watch', '') ? '0 / ?' : '?', W - 100, 900, 52), W / 2 + 22, H / 2); }); return g; },
    colliders: () => [box(1.6, 0.65, 1.6)], create: (part, ctx) => new RewardSpot(part, ctx),
  },
  {
    id: 'rule_timer', category: 'logic', label: 'Timer / Stopwatch', size: [1.4, 2.9, 0.4], scaleMode: 'uniform', nameIsGroup: true,
    description: 'Clock on a post. Countdown: when it runs out it sends a signal, wins or ends the attempt (and "when the countdown ends" rules fire). Stopwatch: times a run and keeps the best time in a counter.',
    tags: [...LOGIC_TAGS, 'timer', 'stopwatch', 'countdown', 'clock', 'time trial', 'race'], emits: ['timerEnd'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'toggle'],
    props: {
      name: P('Name', 'text', 'Timer', 'Rules refer to it by this name ("start Timer", "when the countdown Timer ends")'),
      mode: P('Mode', 'select', 'countdown', 'Count down from a time, or time a run', { options: opts(['countdown', 'Countdown'], ['stopwatch', 'Stopwatch']) }),
      seconds: P('Seconds', 'number', 30, 'Countdown length', { min: 1, max: 3600, step: 1 }),
      startOn: P('Starts', 'select', 'touch', 'What starts it', { options: opts(['touch', 'When the hero touches it'], ['levelStart', 'When the level starts'], ['signal', 'When a signal turns on'], ['rule', 'Only when a rule says']) }),
      channel: P('Start signal', 'channel', 'A', 'Starts "when a signal turns on": the signal'),
      stopChannel: P('Stop signal', 'channel', '', 'Stops the clock when this signal turns on (stopwatch finish line); blank = none'),
      outChannel: P('Signal when done', 'channel', 'B', 'Flashed when the countdown ends or the stopwatch stops'),
      onEnd: P('When the countdown ends', 'select', 'signal', 'What happens at zero', { options: opts(['signal', 'Flash the signal'], ['hold', 'Turn the signal on'], ['win', 'Win the level'], ['lose', 'End the attempt'], ['none', 'Nothing (rules decide)']) }),
      hud: P('Show on screen', 'bool', true, 'Shows the countdown at the top of the screen while it runs'),
      label: P('Caption', 'text', '', 'Text on the clock face and screen (blank = the name)'),
      color: P('Colour', 'select', 'orange', 'Clock rim colour', { options: COLOR_OPTS }),
    },
    buildMesh: (part, kit) => timerMesh(part, kit), colliders: () => [box(0.9, 0.2, 0.9)], create: (part, ctx) => new TimerEntity(part, ctx),
  },
];
