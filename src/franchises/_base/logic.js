// W3-logic stream. Sparkwire logic (W3-01), Gauntlet waves (W3-13), Director's Chair (W3-16), Mutator Dice (W3-23).
// Default export: part defs (shown under 'meadow'). Named export: bossRush (template level using every mini-boss / boss def).
// Channels stay plain strings (Signals). Every logic part reads input channels from props (inA/inB/inC/in/reset...) and writes
// props.out (some write several outputs). Status lamps glow while an output is ON and pop when it changes.
// Editor: each logic part's editorGizmo draws arcing wires (channel coloured, dark at the source end -> bright at the sink end)
// from every part that outputs one of its input channels, and to every non-logic part (doors, platforms...) listening on its
// outputs. Positions come from the editor's LevelStore (globalThis.app.editor.store), refreshed every few frames.
// Systems (director / mutators) are ticked by a per-ctx hub driven from these parts' updates (see report for World hooks).
import { fitLine, fillFit } from '../../gfx/signText.js';
import { consumePress, hintOnce } from '../../play/Input.js';
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { partYaw } from '../../core/math.js';
import { Mech, num, bool, str, chan, glow, chanColor, V3, toLocal } from '../../parts/mech_util.js';
import { box, cyl } from '../../collision/shapes.js';
import { director, bossIntro, EASE_NAMES } from '../../systems/director.js';
import { mutators, MUTATORS } from '../../systems/mutators.js';
import { WaveRun, parseWaves, WAVE_PRESETS, WAVE_PRESET_NAMES, bossRushWaves, isBossDef } from '../../systems/waves.js';
import { cutsceneUI } from '../../ui/hud/cutscene.js';

const DEG = Math.PI / 180;
const OFF = 0x4a5068, BODY = 0x2b3045, BODY2 = 0x3a4160, TRIM = 0xffd23f;
const CH = (label, d) => ({ type: 'channel', label, default: d });
const N = (label, d, min, max, step) => ({ type: 'number', label, default: d, min, max, step });
const B = (label, d) => ({ type: 'bool', label, default: d });
const S = (label, options, d) => ({ type: 'select', label, options, default: d });
const T = (label, d) => ({ type: 'text', label, default: d });
const hashCol = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return new THREE.Color().setHSL((h % 360) / 360, 0.75, 0.58).getHex(); };
const colOf = (ch) => { const c = chanColor(ch); return c === 0xffffff && !/^[A-H]$/.test(ch) ? hashCol(ch) : c; };

// ------------------------------------------------------------------ per-ctx hub (ticks director + mutators)
const hubs = new WeakMap();
function hubAdd(ctx) { let h = hubs.get(ctx); if (!h) { h = { n: 0 }; hubs.set(ctx, h); } h.n++; }
function hubTick(ctx, dt) { try { director(ctx).tick(dt); mutators(ctx).tick(dt); } catch (e) { if (!hubTick._e) { hubTick._e = true; console.error('[logic hub]', e); } } }
function hubRemove(ctx) {
  const h = hubs.get(ctx); if (!h) return; h.n--;
  if (h.n <= 0) { h.n = 0; try { director(ctx).reset(); mutators(ctx).reset(); cutsceneUI().reset(); } catch (e) { console.error(e); } }
}

// ------------------------------------------------------------------ visuals
const labelCache = new Map();
function labelMat(kit, text, bg = '#1d2136', fg = '#ffffff') {
  const key = text + bg + fg; if (labelCache.has(key)) return labelCache.get(key);
  let m;
  const doc = globalThis.document;
  if (!doc?.createElement) m = kit.mat(bg);
  else {
    const c = doc.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#ffffff33'; g.lineWidth = 8; g.strokeRect(6, 6, 244, 116);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    fillFit(g, text, 128, 68, 220, { size: 72, min: 26, weight: 900 }); // fx_signs: shrink, then "…" (was drawn past the plate)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    m = new THREE.MeshBasicMaterial({ map: tex });
  }
  labelCache.set(key, m); return m;
}
function plate(kit, w, d, mat) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return new THREE.Mesh(g, mat); }
function peg(kit, ch, r = 0.09, len = 0.22) { const m = kit.cyl(r, r, len, colOf(ch), 10, { emissive: new THREE.Color(colOf(ch)).multiplyScalar(0.25).getHex() }); m.rotation.x = Math.PI / 2; return m; }
function setLampMat(kit, lamp, on, c) { if (!lamp) return; const m = on ? glow(kit, c) : kit.mat(OFF); lamp.traverse((o) => { if (o.isMesh) o.material = m; }); }
// chunky logic box: base, label plate, input pegs (back), output peg (front), status lamp
function gateMesh(kit, label, ins, outs, color = 0x9b6bff, w = 1.3, d = 1.1) {
  const g = kit.group();
  g.add(kit.roundedBox(w, 0.5, d, 0.12, BODY));
  const rim = kit.roundedBox(w + 0.06, 0.1, d + 0.06, 0.04, color); g.add(rim);
  const top = plate(kit, w - 0.24, d - 0.34, labelMat(kit, label)); top.position.y = 0.505; top.position.z = -0.06; g.add(top);
  ins.forEach((ch, i) => { const p = peg(kit, ch); p.position.set((i - (ins.length - 1) / 2) * 0.38, 0.25, -d / 2 - 0.08); g.add(p); });
  outs.forEach((ch, i) => { const p = peg(kit, ch, 0.12, 0.26); p.position.set((i - (outs.length - 1) / 2) * 0.36, 0.25, d / 2 + 0.1); g.add(p); });
  const lamp = kit.sphere(0.11, OFF); lamp.position.set(0, 0.48, d / 2 - 0.16); g.add(lamp);
  g.userData.refs = { lamp };
  return g;
}

// ------------------------------------------------------------------ editor wires
const IO = new Map(); // def id -> (part) => {ins:[ch], outs:[ch]}
const isStr = (v) => typeof v === 'string' && v !== '';
function genericChannels(p, reg) {
  const out = []; const pr = p.props || {}; const def = reg?.getDef?.(p.type);
  const keys = new Set([...Object.keys(pr), ...Object.keys(def?.props || {})]);
  for (const k of keys) {
    const spec = def?.props?.[k];
    if (!(spec?.type === 'channel' || /channel/i.test(k))) continue;
    const v = pr[k] ?? spec?.default; if (isStr(v)) out.push(v);
  }
  return out;
}
// shared per-editor index of channel users, rebuilt at most every 150 ms (all logic gizmos share it)
let _ci = { t: -1e9, parts: null, n: -1, list: [] };
function chanIndex(parts, reg) {
  const t = typeof performance !== 'undefined' ? performance.now() : Date.now(); // determinism-ok: editor cache
  if (_ci.parts === parts && _ci.n === parts.length && t - _ci.t < 150) return _ci.list;
  const list = [];
  for (const p of parts) {
    if (!p) continue; const io = IO.get(p.type);
    if (io) { let o = []; try { o = io(p).outs; } catch (e) {} if (o.length) list.push([p, { logic: true, outs: o }]); }
    else { const gc = genericChannels(p, reg); if (gc.length) list.push([p, { logic: false, outs: gc }]); }
  }
  _ci = { t, parts, n: parts.length, list }; return list;
}
let wireMat = null;
const wm = () => (wireMat ||= new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthTest: false }));
const SEG = 12, MAXW = 20;
const _wa = new THREE.Vector3(), _wb = new THREE.Vector3(), _wp = new THREE.Vector3(), _inv = new THREE.Matrix4(), _cA = new THREE.Color(), _cB = new THREE.Color();
function wireGizmo(part, extra) {
  const pos = new Float32Array(MAXW * SEG * 6), col = new Float32Array(MAXW * SEG * 6);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setDrawRange(0, 0);
  const l = new THREE.LineSegments(geo, wm()); l.frustumCulled = false; l.renderOrder = 998;
  let frame = 0; const id = part.id; const wires = [];
  l.onBeforeRender = () => {
    if ((frame++ % 10) !== 0) return;
    const ed = globalThis.app?.editor; const store = ed?.store; const parts = store?.parts; if (!parts) return;
    const reg = ed.registry; const self = store.byId?.get?.(id) || parts.find((p) => p.id === id) || part;
    const io = IO.get(self.type)?.(self) || { ins: [], outs: [] };
    wires.length = 0;
    const sp = self.pos || [0, 0, 0];
    for (const [p, e] of chanIndex(parts, reg)) {
      if (p === self || p.id === id) continue;
      if (e.logic) { for (const c of io.ins) if (e.outs.includes(c)) wires.push([p.pos, sp, c]); } // logic -> me (I draw my own inputs)
      else {
        for (const c of io.ins) if (e.outs.includes(c)) wires.push([p.pos, sp, c]);
        for (const c of io.outs) if (e.outs.includes(c)) wires.push([sp, p.pos, c]);
      }
      if (wires.length >= MAXW) break;
    }
    if (extra) extra(self, parts, wires);
    l.updateMatrixWorld(); _inv.copy(l.matrixWorld).invert();
    let n = 0;
    for (const [a, b, c] of wires) {
      if (n >= MAXW * SEG) break;
      _wa.set(+a[0] || 0, (+a[1] || 0) + 0.6, +a[2] || 0); _wb.set(+b[0] || 0, (+b[1] || 0) + 0.6, +b[2] || 0);
      const d = _wa.distanceTo(_wb); const lift = Math.min(3.5, 0.4 + d * 0.18);
      _cB.setHex(c === '#cam' ? 0xffffff : colOf(c)); _cA.copy(_cB).multiplyScalar(0.35);
      for (let i = 0; i < SEG; i++) {
        for (let j = 0; j < 2; j++) {
          const t = (i + j) / SEG; _wp.lerpVectors(_wa, _wb, t); _wp.y += Math.sin(Math.PI * t) * lift; _wp.applyMatrix4(_inv);
          const k = (n * 2 + j) * 3; pos[k] = _wp.x; pos[k + 1] = _wp.y; pos[k + 2] = _wp.z;
          col[k] = _cA.r + (_cB.r - _cA.r) * t; col[k + 1] = _cA.g + (_cB.g - _cA.g) * t; col[k + 2] = _cA.b + (_cB.b - _cA.b) * t;
        }
        n++;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.setDrawRange(0, n * 2);
  };
  const g = new THREE.Group(); g.add(l); return g;
}
function zoneGizmo(kit, w, h, d, color) {
  const g = kit.group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), kit.mat(color, { transparent: true, opacity: 0.12 })); g.add(m);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 })); g.add(e);
  return g;
}

// ------------------------------------------------------------------ base logic entity
class Logic extends Mech {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o.entityOpts);
    this.noSlow = true; this.alwaysActive = true; hubAdd(ctx);
    this.inKeys = o.ins || []; this.inCh = this.inKeys.map((k, i) => chan(part, k, o.inDefaults?.[i] ?? 'A'));
    this.val = this.inCh.map(() => false);
    this.out = o.out === false ? null : chan(part, 'out', o.outDefault ?? 'B');
    this.inv = bool(part, 'invert', false);
    this.outOn = null; this._init = false; this.lampK = 0; this.color = o.color ?? 0x9b6bff;
    this._outs = new Map(); // extra outputs state
  }
  // I12: seeded per-part stream (ctx.rng is rebuilt on restart, so the fork is re-made when it changes)
  rand() { const r = this.ctx?.rng; if (!r?.fork) return Math.random(); // determinism-ok: no sim rng (editor preview)
    if (this._rngOf !== r) { this._rngOf = r; this._rng = r.fork(this.part?.props?.$pid || ((this.part?.type || 'logic') + ':' + (this.part?.id ?? ''))); } return this._rng(); }
  sig(ch) { return !!this.ctx.signals?.get?.(ch); }
  onSignal(ch, on) {
    if (!this._init) return;
    for (let i = 0; i < this.inCh.length; i++) if (this.inCh[i] === ch) { const was = this.val[i]; this.val[i] = !!on; if (was !== !!on) this.input(i, !!on, was); }
  }
  input() { this.eval?.(); }
  emit(on) {
    on = !!on !== this.inv; if (on === this.outOn) return; const first = this.outOn === null; this.outOn = on;
    if (this.out) { if (!(first && !on && !this.sig(this.out))) this.ctx.signals?.set?.(this.out, on); }
    this.lamp(on, first);
  }
  setCh(ch, on) { on = !!on; if (this._outs.get(ch) === on) return; this._outs.set(ch, on); this.ctx.signals?.set?.(ch, on); let any = false; for (const v of this._outs.values()) any ||= v; this.lamp(any); }
  lamp(on, quiet) { setLampMat(this.ctx.kit, this.refs.lamp, on, this.lampColor ?? colOf(this.out || 'A')); if (!quiet) this.lampK = 1; }
  step(dt, ctx) {
    hubTick(ctx, dt);
    if (!this._init) { this._init = true; this.val = this.inCh.map((c) => this.sig(c)); this.start?.(); }
    this.tick?.(dt, ctx);
    if (this.lampK > 0) { this.lampK = Math.max(0, this.lampK - dt * 4); const l = this.refs.lamp; if (l) l.scale.setScalar(1 + this.lampK * 0.8); }
  }
  dispose() { hubRemove(this.ctx); }
}

// def factory: registers IO for wires, adds gizmo
const DEFS = [];
function L(spec) {
  const { io, gizmo, ...rest } = spec;
  if (io) IO.set(spec.id, io);
  const def = { category: 'contraptions', scaleMode: 'none', ...rest, tags: ['logic', 'sparkwire', 'signal', ...(spec.tags || [])] };
  def.editorGizmo = (part, kit) => { const g = new THREE.Group(); if (io) g.add(wireGizmo(part, spec.wireExtra)); if (gizmo) { try { const x = gizmo(part, kit); if (x) g.add(x); } catch (e) { console.warn(e); } } return g; };
  DEFS.push(def); return def;
}
const ioKeys = (ins, outs) => (p) => ({ ins: ins.map((k) => chan(p, k, null)).filter(Boolean), outs: outs.map((k) => chan(p, k, null)).filter(Boolean) });

// ================================================================== gates
const GATE_FN = {
  and: (v) => v.every(Boolean), or: (v) => v.some(Boolean), xor: (v) => (v.filter(Boolean).length & 1) === 1,
};
class Gate extends Logic {
  constructor(part, ctx, kind) {
    const n = Math.max(2, Math.min(3, num(part, 'inputs', 2) | 0));
    super(part, ctx, { ins: ['inA', 'inB', 'inC'].slice(0, n), inDefaults: ['A', 'B', 'C'], outDefault: 'D' }); this.fn = GATE_FN[kind];
  }
  start() { this.eval(); }
  eval() { this.emit(this.fn(this.val)); }
}
const gateProps = (d) => ({ inA: CH('Input A', 'A'), inB: CH('Input B', 'B'), inC: CH('Input C (3 inputs)', 'C'), inputs: S('Inputs', [2, 3], 2), out: CH('Output', d), invert: B('Invert output (NAND / NOR / XNOR)', false) });
const gateIO = (p) => { const n = Math.max(2, Math.min(3, num(p, 'inputs', 2) | 0)); return { ins: ['inA', 'inB', 'inC'].slice(0, n).map((k, i) => chan(p, k, 'ABC'[i])), outs: [chan(p, 'out', 'D')] }; };
for (const [kind, label, color, blurb] of [['and', 'AND', 0x52d06a, 'ON only while every input is ON'], ['or', 'OR', 0x4d8dff, 'ON while any input is ON'], ['xor', 'XOR', 0xff9a2e, 'ON while an odd number of inputs is ON']]) {
  L({ id: 'logic_' + kind, label: `${label} Gate`, description: `Sparkwire gate: ${blurb}. Invert for N${label}.`, size: [1.4, 0.6, 1.3], props: gateProps('D'), tags: ['gate', kind], io: gateIO,
    buildMesh: (part, kit) => { const io = gateIO(part); return gateMesh(kit, (bool(part, 'invert', false) ? 'N' : '') + label, io.ins, io.outs, color); },
    colliders: () => [box(1.3, 0.5, 1.1)], create: (part, ctx) => new Gate(part, ctx, kind) });
}
class NotGate extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['in'], outDefault: 'B' }); }
  start() { this.eval(); } eval() { this.emit(!this.val[0]); }
}
L({ id: 'logic_not', label: 'NOT Gate', description: 'Sparkwire inverter: output is ON while the input is OFF', size: [1.2, 0.6, 1.1], tags: ['gate', 'inverter'],
  props: { in: CH('Input', 'A'), out: CH('Output', 'B') }, io: ioKeys(['in'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, 'NOT', [chan(part, 'in')], [chan(part, 'out', 'B')], 0xff4d4d, 1.1, 1), colliders: () => [box(1.1, 0.5, 1)], create: (part, ctx) => new NotGate(part, ctx) });

// ================================================================== memory
class Latch extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['set', 'reset'], inDefaults: ['A', 'B'], outDefault: 'C' }); this.state = bool(part, 'startOn', false); }
  start() { this.emit(this.state); }
  input(i, on) { if (!on) return; this.state = i === 0; this.emit(this.state); this.sfx('switch', { pitch: this.state ? 1.3 : 0.8 }); }
}
L({ id: 'logic_latch', label: 'Latch (Set/Reset)', description: 'Remembers: Set turns the output ON, Reset turns it OFF (rising edges)', size: [1.4, 0.6, 1.3], tags: ['memory', 'latch', 'flipflop'],
  props: { set: CH('Set', 'A'), reset: CH('Reset', 'B'), out: CH('Output', 'C'), startOn: B('Starts ON', false), invert: B('Invert output', false) }, io: ioKeys(['set', 'reset'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, 'S·R', [chan(part, 'set'), chan(part, 'reset', 'B')], [chan(part, 'out', 'C')], 0xffd23f), colliders: () => [box(1.3, 0.5, 1.1)], create: (part, ctx) => new Latch(part, ctx) });

class Toggle extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['in'], outDefault: 'B' }); this.state = bool(part, 'startOn', false); }
  start() { this.emit(this.state); }
  input(i, on) { if (!on) return; this.state = !this.state; this.emit(this.state); }
}
L({ id: 'logic_toggle', label: 'Toggle (Flip-Flop)', description: 'Each time the input turns ON, the output flips', size: [1.3, 0.6, 1.2], tags: ['memory', 'toggle', 'flipflop'],
  props: { in: CH('Input', 'A'), out: CH('Output', 'B'), startOn: B('Starts ON', false), invert: B('Invert output', false) }, io: ioKeys(['in'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, 'FLIP', [chan(part, 'in')], [chan(part, 'out', 'B')], 0x2ec4b6, 1.2, 1.1), colliders: () => [box(1.2, 0.5, 1.1)], create: (part, ctx) => new Toggle(part, ctx) });

// ================================================================== time
class Delay extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['in'], outDefault: 'B' }); this.d = Math.max(0, num(part, 'time', 1)); this.q = []; }
  start() { this.emit(this.val[0]); }
  input(i, on) { this.q.push([this.t + this.d, on]); }
  tick() { while (this.q.length && this.q[0][0] <= this.t) this.emit(this.q.shift()[1]); }
}
L({ id: 'logic_delay', label: 'Delay', description: 'Repeats its input on the output after a delay', size: [1.3, 0.6, 1.2], tags: ['time', 'delay'],
  props: { in: CH('Input', 'A'), out: CH('Output', 'B'), time: N('Delay (s)', 1, 0, 30, 0.1), invert: B('Invert output', false) }, io: ioKeys(['in'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, num(part, 'time', 1) + 's', [chan(part, 'in')], [chan(part, 'out', 'B')], 0x9b6bff, 1.2, 1.1), colliders: () => [box(1.2, 0.5, 1.1)], create: (part, ctx) => new Delay(part, ctx) });

class Pulse extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['in'], outDefault: 'B' }); this.len = Math.max(0.05, num(part, 'time', 0.5)); this.edge = str(part, 'edge', 'rise', ['rise', 'fall', 'both']); this.timer = 0; }
  start() { this.emit(false); }
  input(i, on) { if ((on && this.edge !== 'fall') || (!on && this.edge !== 'rise')) { this.timer = this.len; this.emit(true); } }
  tick(dt) { if (this.timer > 0) { this.timer -= dt; if (this.timer <= 0) this.emit(false); } }
}
L({ id: 'logic_pulse', label: 'Pulse', description: 'Turns its output ON for a short time whenever the input changes (edge)', size: [1.3, 0.6, 1.2], tags: ['time', 'pulse', 'edge', 'monostable'],
  props: { in: CH('Input', 'A'), out: CH('Output', 'B'), time: N('Pulse length (s)', 0.5, 0.05, 20, 0.05), edge: S('Fires on', ['rise', 'fall', 'both'], 'rise'), invert: B('Invert output', false) }, io: ioKeys(['in'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, 'PULSE', [chan(part, 'in')], [chan(part, 'out', 'B')], 0xff7ab8, 1.2, 1.1), colliders: () => [box(1.2, 0.5, 1.1)], create: (part, ctx) => new Pulse(part, ctx) });

class Timer extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['in'], outDefault: 'B' });
    this.mode = str(part, 'mode', 'clock', ['clock', 'countdown']); this.period = Math.max(0.1, num(part, 'time', 2)); this.duty = Math.min(0.95, Math.max(0.05, num(part, 'duty', 0.5)));
    this.gated = bool(part, 'gated', false); this.auto = bool(part, 'auto', true); this.left = -1; this.ph = 0; this.offT = 0;
  }
  start() { this.emit(false); if (this.mode === 'countdown' && this.auto) this.left = this.period; }
  input(i, on) { if (this.mode === 'countdown' && on) { this.left = this.period; this.emit(false); } }
  tick(dt) {
    if (this.mode === 'clock') {
      if (this.gated && !this.val[0]) { if (this.outOn) this.emit(false); this.ph = 0; return; }
      this.ph = (this.ph + dt / this.period) % 1; const on = this.ph < this.duty; if (on !== (this.outOn !== this.inv)) this.emit(on);
    } else {
      if (this.offT > 0 && (this.offT -= dt) <= 0) this.emit(false);
      if (this.left >= 0) { this.left -= dt; this.ctx.signals?.setValue?.(this.out, Math.max(0, Math.ceil(this.left))); if (this.left <= 0) { this.left = -1; this.emit(true); this.offT = 0.5; this.sfx('switch', { pitch: 1.5 }); } }
    }
  }
}
L({ id: 'logic_timer', label: 'Timer / Clock', description: 'Clock: blinks its output every period (optionally only while the input is ON). Countdown: when the input turns ON (or at start), fires after the time; its value counts down for displays', size: [1.3, 0.8, 1.2], tags: ['time', 'clock', 'timer', 'countdown'],
  props: { mode: S('Mode', ['clock', 'countdown'], 'clock'), in: CH('Input / enable', 'A'), out: CH('Output', 'B'), time: N('Period / countdown (s)', 2, 0.1, 600, 0.1), duty: N('Clock ON fraction', 0.5, 0.05, 0.95, 0.05), gated: B('Clock only while input ON', false), auto: B('Countdown starts at level start', true), invert: B('Invert output', false) },
  io: ioKeys(['in'], ['out']),
  buildMesh: (part, kit) => { const g = gateMesh(kit, str(part, 'mode', 'clock') === 'clock' ? 'CLOCK' : 'TIMER', [chan(part, 'in')], [chan(part, 'out', 'B')], 0x39e6ff, 1.2, 1.1); const dial = kit.cyl(0.26, 0.26, 0.08, 'white', 20); dial.position.set(0.32, 0.5, -0.2); const hand = kit.box(0.04, 0.03, 0.22, 0x222233); hand.position.set(0.32, 0.585, -0.13); g.add(dial, hand); g.userData.refs.hand = hand; return g; },
  colliders: () => [box(1.2, 0.5, 1.1)], create: (part, ctx) => new Timer(part, ctx) });

// ================================================================== counting / chance / sequencing
class Counter extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['in', 'reset'], inDefaults: ['A', 'B'], outDefault: 'C' }); this.target = Math.max(1, num(part, 'target', 3) | 0); this.mode = str(part, 'mode', 'reach', ['reach', 'every']); this.n = 0; this.offT = 0; }
  start() { this.emit(false); this.ctx.signals?.setValue?.(this.out, 0); }
  input(i, on) {
    if (!on) return;
    if (i === 1) { this.n = 0; if (this.mode === 'reach') this.emit(false); }
    else { this.n++; this.sfx('switch', { pitch: 1 + Math.min(1, this.n / this.target) * 0.6 }); if (this.mode === 'reach') this.emit(this.n >= this.target); else if (this.n % this.target === 0) { this.emit(true); this.offT = 0.3; } }
    this.ctx.signals?.setValue?.(this.out, this.n); this.lampK = 1;
  }
  tick(dt) { if (this.offT > 0 && (this.offT -= dt) <= 0) this.emit(false); }
}
L({ id: 'logic_counter', label: 'Counter', description: 'Counts input pulses. Reach: output ON once the count hits the target. Every: pulses each N counts. Its value feeds number displays', size: [1.4, 0.6, 1.3], tags: ['count', 'counter', 'number'],
  props: { in: CH('Count input', 'A'), reset: CH('Reset', 'B'), out: CH('Output (+ value)', 'C'), target: N('Target', 3, 1, 999, 1), mode: S('Mode', ['reach', 'every'], 'reach'), invert: B('Invert output', false) }, io: ioKeys(['in', 'reset'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, '#' + (num(part, 'target', 3) | 0), [chan(part, 'in'), chan(part, 'reset', 'B')], [chan(part, 'out', 'C')], 0xffd23f), colliders: () => [box(1.3, 0.5, 1.1)], create: (part, ctx) => new Counter(part, ctx) });

const RND_OUTS = ['outA', 'outB', 'outC', 'outD'];
class Randomiser extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['in'], out: false }); this.n = Math.max(2, Math.min(4, num(part, 'outputs', 2) | 0));
    this.outsCh = RND_OUTS.slice(0, this.n).map((k, i) => chan(part, k, 'BCDE'[i])); this.mode = str(part, 'mode', 'pulse', ['pulse', 'hold']); this.timer = 0; this.cur = null; this.lampColor = 0xff9a2e;
  }
  start() { for (const c of this.outsCh) if (this.sig(c)) this.setCh(c, false); }
  input(i, on) {
    if (!on) return; const pick = this.outsCh[(this.rand() * this.n) | 0];
    if (this.mode === 'hold') for (const c of this.outsCh) this.setCh(c, c === pick); else { if (this.cur) this.setCh(this.cur, false); this.setCh(pick, true); this.timer = 0.4; }
    this.cur = pick; this.lampColor = colOf(pick); this.lamp(true); this.sfx('ui', { pitch: 0.8 + Math.random() * 0.6 }); // determinism-ok: sound/visual only
    const d = this.refs.die; if (d) d.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); // determinism-ok: visual only
  }
  tick(dt) { if (this.timer > 0 && (this.timer -= dt) <= 0 && this.cur) this.setCh(this.cur, false); const d = this.refs.die; if (d && this.timer > 0) { d.rotation.x += dt * 14; d.rotation.y += dt * 11; } }
}
const rndIO = (p) => ({ ins: [chan(p, 'in')], outs: RND_OUTS.slice(0, Math.max(2, Math.min(4, num(p, 'outputs', 2) | 0))).map((k, i) => chan(p, k, 'BCDE'[i])) });
L({ id: 'logic_random', label: 'Randomiser', description: 'When the input turns ON, picks one of its outputs at random (pulse it, or hold it ON until the next pick)', size: [1.5, 0.9, 1.3], tags: ['random', 'chance', 'dice'],
  props: { in: CH('Input', 'A'), outputs: S('Outputs', [2, 3, 4], 2), outA: CH('Output 1', 'B'), outB: CH('Output 2', 'C'), outC: CH('Output 3', 'D'), outD: CH('Output 4', 'E'), mode: S('Mode', ['pulse', 'hold'], 'pulse') }, io: rndIO,
  buildMesh: (part, kit) => { const io = rndIO(part); const g = gateMesh(kit, '?', io.ins, io.outs, 0xff9a2e, 1.5, 1.2); const die = kit.roundedBox(0.34, 0.34, 0.34, 0.06, 'white'); die.geometry.translate(0, -0.17, 0); die.position.set(-0.42, 0.72, -0.1); g.add(die); g.userData.refs.die = die; return g; },
  colliders: () => [box(1.5, 0.5, 1.2)], create: (part, ctx) => new Randomiser(part, ctx) });

const listCh = (s) => String(s || '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 16);
class Sequencer extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['in', 'reset'], inDefaults: ['A', 'H'], out: false });
    this.steps = listCh(str(part, 'outs', 'B,C,D,E')); if (!this.steps.length) this.steps = ['B'];
    this.mode = str(part, 'mode', 'step', ['step', 'timer']); this.interval = Math.max(0.1, num(part, 'interval', 1)); this.loop = bool(part, 'loop', true); this.i = -1; this.acc = 0; this.lampColor = 0x52d06a;
  }
  start() { for (const c of this.steps) if (this.sig(c)) this.setCh(c, false); if (this.mode === 'timer' && !this.gatedOff()) this.adv(); }
  gatedOff() { return this.mode === 'timer' && bool(this.part, 'gated', false) && !this.val[0]; }
  adv() {
    let ni = this.i + 1; if (ni >= this.steps.length) { if (!this.loop) return; ni = 0; }
    if (this.i >= 0) this.setCh(this.steps[this.i], false); this.i = ni; this.setCh(this.steps[ni], true); this.lampColor = colOf(this.steps[ni]); this.lamp(true);
    this.sfx('ui', { pitch: 0.9 + ni * 0.12 });
  }
  input(i, on) { if (!on) return; if (i === 1) { if (this.i >= 0) this.setCh(this.steps[this.i], false); this.i = -1; this.acc = 0; return; } if (this.mode === 'step') this.adv(); }
  tick(dt) { if (this.mode !== 'timer' || this.gatedOff()) return; this.acc += dt; if (this.acc >= this.interval) { this.acc -= this.interval; this.adv(); } }
}
const seqIO = (p) => ({ ins: [chan(p, 'in'), chan(p, 'reset', 'H')], outs: listCh(str(p, 'outs', 'B,C,D,E')) });
L({ id: 'logic_sequencer', label: 'Sequencer', description: 'Steps through a list of channels one at a time (on each input pulse, or on a timer); the current step is ON', size: [1.8, 0.6, 1.3], tags: ['sequence', 'sequencer', 'chase'],
  props: { outs: T('Step channels (comma list)', 'B,C,D,E'), mode: S('Advance', ['step', 'timer'], 'step'), in: CH('Step input / enable', 'A'), reset: CH('Reset', 'H'), interval: N('Timer interval (s)', 1, 0.1, 60, 0.1), gated: B('Timer only while input ON', false), loop: B('Loop', true) }, io: seqIO,
  buildMesh: (part, kit) => { const io = seqIO(part); return gateMesh(kit, 'SEQ ' + io.outs.length, io.ins, io.outs.slice(0, 6), 0x52d06a, 1.8, 1.2); },
  colliders: () => [box(1.8, 0.5, 1.2)], create: (part, ctx) => new Sequencer(part, ctx) });

class Relay extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['in'], outDefault: 'B' }); }
  start() { this.emit(this.val[0]); } eval() { this.emit(this.val[0]); }
}
L({ id: 'logic_relay', label: 'Channel Relay', description: 'Copies one channel onto another (optionally inverted) - a bridge between groups of switches and doors', size: [1.1, 0.6, 1.1], tags: ['relay', 'bridge', 'copy'],
  props: { in: CH('From', 'A'), out: CH('To', 'B'), invert: B('Invert', false) }, io: ioKeys(['in'], ['out']),
  buildMesh: (part, kit) => gateMesh(kit, '→', [chan(part, 'in')], [chan(part, 'out', 'B')], 0xb9c2cf, 1.05, 1), colliders: () => [box(1.05, 0.5, 1)], create: (part, ctx) => new Relay(part, ctx) });

// ================================================================== comparators / sensors
const SOURCES = ['coins', 'score', 'keys', 'stars', 'hearts', 'time', 'defeated', 'value'];
const OPS = { '>=': (a, b) => a >= b, '>': (a, b) => a > b, '==': (a, b) => a === b, '<=': (a, b) => a <= b, '<': (a, b) => a < b };
function readSource(ctx, src, vch, self) {
  const g = ctx.game; if (!g) return 0;
  switch (src) {
    case 'coins': return g.coins | 0; case 'score': return g.score?.get?.('player') ?? 0; case 'keys': return g.keys | 0; case 'stars': return g.stars | 0;
    case 'hearts': return g.hearts | 0; case 'time': return Math.floor(g.time || 0); case 'defeated': return self?._kills ?? 0;
    case 'value': return ctx.signals?.value?.(vch) ?? 0; default: return 0;
  }
}
class Compare extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: [], outDefault: 'A' }); this.src = str(part, 'source', 'coins', SOURCES); this.op = OPS[str(part, 'op', '>=', Object.keys(OPS))] || OPS['>='];
    this.amt = num(part, 'amount', 10); this.vch = str(part, 'valueChannel', 'C'); this.poll = 0; this._kills = 0;
    if (this.src === 'defeated') this._unsub = ctx.events?.on?.('enemyDied', () => { this._kills++; });
  }
  start() { this.emit(this.op(readSource(this.ctx, this.src, this.vch, this), this.amt)); }
  tick(dt) { if ((this.poll -= dt) > 0) return; this.poll = 0.1; this.emit(this.op(readSource(this.ctx, this.src, this.vch, this), this.amt)); }
  dispose() { this._unsub?.(); super.dispose(); }
}
L({ id: 'logic_compare', label: 'Comparator', description: 'Output ON while a game number (coins, score, keys, stars, hearts, time, enemies defeated or a channel value) passes the test', size: [1.4, 0.9, 1.3], tags: ['compare', 'coins', 'score', 'gate'],
  props: { source: S('Number', SOURCES, 'coins'), op: S('Test', Object.keys(OPS), '>='), amount: N('Amount', 10, undefined, undefined, 1), valueChannel: T('Value channel (Number = value)', 'C'), out: CH('Output', 'A'), invert: B('Invert output', false) },
  io: (p) => ({ ins: str(p, 'source', 'coins') === 'value' ? [str(p, 'valueChannel', 'C')] : [], outs: [chan(p, 'out', 'A')] }),
  buildMesh: (part, kit) => { const g = gateMesh(kit, `${str(part, 'op', '>=')}${num(part, 'amount', 10)}`, [], [chan(part, 'out', 'A')], 0xffb81a); const c = kit.coinMesh ? kit.coinMesh(0.22) : kit.disc(0.22, 0.06, 'gold'); c.position.set(-0.45, 0.52, -0.25); g.add(c); return g; },
  colliders: () => [box(1.3, 0.5, 1.1)], create: (part, ctx) => new Compare(part, ctx) });

// player-detector zone (size via scale)
class PlayerZone extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: [], outDefault: 'A' }); this.mode = str(part, 'mode', 'hold', ['hold', 'pulse', 'toggle', 'once']); this.inside = false; this.offT = 0; this.used = false; this.object3D.visible = bool(part, 'visibleInPlay', false); this.lampColor = colOf(this.out); }
  start() { this.emit(false); }
  tick(dt) {
    const l = this.playerLocal(); const inside = !!l && Math.abs(l.x) <= 2 && Math.abs(l.z) <= 2 && l.y >= -0.3 && l.y <= 3;
    if (this.offT > 0 && (this.offT -= dt) <= 0) this.emit(false);
    if (inside === this.inside) return; this.inside = inside;
    if (this.mode === 'hold') this.emit(inside);
    else if (inside && !this.used) {
      if (this.mode === 'toggle') this.emit(!(this.outOn !== this.inv)); else { this.emit(true); this.offT = this.mode === 'pulse' ? 0.3 : 0; if (this.mode === 'once') this.used = true; }
    }
  }
}
L({ id: 'logic_player_zone', label: 'Player Detector Zone', description: 'Invisible box (scale it) that sends a signal while the player is inside (hold), on entry (pulse / toggle) or once', size: [4, 3, 4], scaleMode: 'xyz', tags: ['sensor', 'zone', 'trigger', 'player'],
  props: { out: CH('Output', 'A'), mode: S('Mode', ['hold', 'pulse', 'toggle', 'once'], 'hold'), visibleInPlay: B('Visible in play', false), invert: B('Invert output', false) }, io: ioKeys([], ['out']),
  buildMesh: (part, kit) => { const c = colOf(chan(part, 'out', 'A')); const g = zoneGizmo(kit, 4, 3, 4, c); const eye = kit.sphere(0.25, 'white'); eye.position.y = 0.05; const pupil = kit.sphere(0.12, 0x222233); pupil.position.set(0, 0.18, 0.16); g.add(eye, pupil); const lamp = kit.sphere(0.1, OFF); lamp.position.set(0, 0.55, 0); g.add(lamp); g.userData.refs = { lamp }; return g; },
  create: (part, ctx) => new PlayerZone(part, ctx) });

class EnemySensor extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: [], outDefault: 'A' }); this.r = Math.max(1, num(part, 'radius', 12)); this.th = Math.max(0, num(part, 'count', 0) | 0); this.mode = str(part, 'mode', 'cleared', ['cleared', 'more']); this.seen = !bool(part, 'waitForEnemies', true); this.poll = 0; this.lampColor = 0xff4d4d; this.n = 0; }
  start() { this.emit(false); }
  tick(dt) {
    if ((this.poll -= dt) > 0) return; this.poll = 0.2;
    let n = 0; for (const e of this.ctx.world.entitiesInRadius(this.pos, this.r, 'actor')) if (e.isEnemy && e.alive !== false && !e.dead && !e.dying) n++;
    this.n = n; if (n > this.th) this.seen = true;
    this.emit(this.mode === 'cleared' ? this.seen && n <= this.th : n > this.th);
    this.ctx.signals?.setValue?.(this.out, n);
  }
}
L({ id: 'logic_enemy_sensor', label: 'Enemy Count Sensor', description: 'Watches a radius. Cleared: ON once enemies have been seen and their count drops to the threshold (arena cleared!). More: ON while more than the threshold are near', size: [1, 1.4, 1], tags: ['sensor', 'enemies', 'arena', 'count'],
  props: { radius: N('Radius (m)', 12, 1, 80, 1), count: N('Threshold', 0, 0, 50, 1), mode: S('Mode', ['cleared', 'more'], 'cleared'), waitForEnemies: B('Cleared waits until enemies appear', true), out: CH('Output (+ count value)', 'A'), invert: B('Invert output', false) },
  io: ioKeys([], ['out']),
  buildMesh: (part, kit) => { const g = kit.group(kit.cyl(0.35, 0.45, 0.9, BODY, 12)); const skull = kit.sphere(0.3, 0xf4f0e6); skull.position.y = 0.85; const e1 = kit.sphere(0.07, 0x222233), e2 = kit.sphere(0.07, 0x222233); e1.position.set(-0.11, 1.05, 0.24); e2.position.set(0.11, 1.05, 0.24); const lamp = kit.sphere(0.1, OFF); lamp.position.set(0, 0.55, 0.36); g.add(skull, e1, e2, lamp); g.userData.refs = { lamp }; return g; },
  gizmo: (part, kit) => { const r = num(part, 'radius', 12); const g = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide })); g.position.y = 0.05; return g; },
  colliders: () => [cyl(0.42, 0.9)], create: (part, ctx) => new EnemySensor(part, ctx) });

// weight plates
class Plate extends Logic {
  constructor(part, ctx, kind) { super(part, ctx, { ins: [], outDefault: 'A' }); this.kind = kind; this.who = str(part, 'who', kind === 'item' ? 'items' : 'anything', ['player', 'items', 'enemies', 'anything']); this.tag = str(part, 'tag', ''); this.settled = bool(part,'settled',false); this.poll = 0; this.press = 0; this.down = false; this.lampColor = colOf(this.out); this.toggle = bool(part, 'latch', false); this.latched = false; }
  start() { this.emit(false); }
  matchItem(e) { if (!this.tag) return true; const d = e.def; return e.part?.type === this.tag || (d?.tags || []).includes(this.tag); }
  tick(dt) {
    const sx = this.scale.x, sz = this.scale.z;
    if ((this.poll -= dt) <= 0) {
      this.poll = 0.05; let on = false;
      if (this.who === 'player' || this.who === 'anything') {
        const l = this.playerLocal(), body = this.ctx.borrow?.subject || this.player;
        on = !!l && !!body && Math.abs(l.x) <= 1.05 && Math.abs(l.z) <= 1.05 &&
          l.y > -0.3 && l.y < 0.6 && (body.grounded || body.mounted);
      }
      // Tick-Tock and Twinling are registered as suit colliders, outside
      // the actor list. Only the general pressure plate accepts an echo.
      if (!on && this.kind === 'pressure' && this.who === 'anything') {
        const props = this.player?._suitProps;
        if (props) for (const e of props) {
          if (!e.alive || !e.presses || e.synced === false || !this.matchItem(e)) continue;
          const l = toLocal(this, e.pos, this._plLocal);
          if (Math.abs(l.x) <= 1.05 && Math.abs(l.z) <= 1.05 && l.y > -.05 && l.y < .25) { on = true; break; }
        }
      }
      if (!on && this.who !== 'player') {
        for (const e of this.ctx.world.entitiesInRadius(this.pos, 1.3 * Math.max(sx, sz), 'actor')) {
          if (e === this || e === this.ctx.player || e.alive === false || e.isProjectile) continue;
          if (this.who === 'items' && !(e.isProp || e.carryable) ) continue;
          if (this.who === 'enemies' && !e.isEnemy) continue;
          if (e.isEnemy && (e.dead || e.dying)) continue;
          if (!this.matchItem(e)) continue;
          if (this.settled) {
            // Check actual support, including its local gravity proxy, so a
            // carried item or a prop resting beside the plate cannot count.
            const b=e.body, g=b?.groundCollider;
            if (e.carriedBy || e._goneT>0 || !b?.grounded || (g?.original||g)?.owner!==this) continue;
          } else {
            const h = this._motionTilt ? toLocal(this, e.pos, this._plLocal).y * this.scale.y : e.pos.y - this.pos.y;
            if (h < -.3 || h > .8) continue;
          }
          on = true; break;
        }
      }
      if (on !== this.down) { this.down = on; this.sfx('switch', { pitch: on ? 1.1 : 0.7 }); if (this.toggle) { if (on) { this.latched = !this.latched; this.emit(this.latched); } } else this.emit(on); }
    }
    this.press += ((this.down ? 1 : 0) - this.press) * Math.min(1, dt * 14);
    const top = this.refs.top; if (top) top.position.y = 0.06 - this.press * 0.07;
  }
}
const plateMesh = (kit, part, label, color) => {
  const g = kit.group(kit.roundedBox(2.2, 0.1, 2.2, 0.04, BODY));
  const top = kit.group(kit.roundedBox(1.9, 0.12, 1.9, 0.05, color)); top.position.y = 0.06; const lab = plate(kit, 1.2, 0.6, labelMat(kit, label)); lab.position.set(0, 0.125, 0); top.add(lab); g.add(top);
  const lamp = kit.sphere(0.09, OFF); lamp.position.set(0.95, 0.08, 0.95); g.add(lamp);
  g.userData.refs = { top, lamp }; return g;
};
L({ id: 'logic_pressure_plate', label: 'Pressure Plate', description: 'Floor plate: ON while the player (or anything heavy) stands on it. Latch makes each press flip it', size: [2.2, 0.2, 2.2], tags: ['plate', 'floor', 'pressure', 'switch'],
  props: { out: CH('Output', 'A'), who: S('Pressed by', ['player', 'items', 'enemies', 'anything'], 'anything'), latch: B('Latch (each press flips)', false), invert: B('Invert output', false) }, io: ioKeys([], ['out']),
  buildMesh: (part, kit) => plateMesh(kit, part, 'STEP', colOf(chan(part, 'out', 'A'))), colliders: () => [box(2.2, 0.1, 2.2)], create: (part, ctx) => new Plate(part, ctx, 'pressure') });
L({ id: 'logic_item_plate', label: 'Item Detector Plate', description: 'ON while a carried item / physics prop rests on it (optionally only one kind: part id or tag)', size: [2.2, 0.2, 2.2], tags: ['plate', 'item', 'detector', 'delivery', 'puzzle'],
  props: { out: CH('Output', 'A'), tag: T('Only this id / tag (blank = any)', ''), settled: {...B('Require a load resting on the plate',false),tip:'Only count an object supported by this plate. Carrying it across or rolling beside the plate will not activate it.'}, who: S('Detects', ['items', 'enemies', 'anything'], 'items'), latch: B('Latch (each press flips)', false), invert: B('Invert output', false) }, io: ioKeys([], ['out']),
  buildMesh: (part, kit) => plateMesh(kit, part, 'ITEM', 0xffb81a), colliders: () => [box(2.2, 0.1, 2.2)], create: (part, ctx) => new Plate(part, ctx, 'item') });

// laser tripwire along local +X
class Tripwire extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: [], outDefault: 'A' }); this.len = Math.max(1, num(part, 'length', 6)); this.mode = str(part, 'mode', 'pulse', ['pulse', 'hold', 'latch']); this.enemies = bool(part, 'enemies', false); this.broken = false; this.offT = 0; this.flash = 0; this.lampColor = 0xff2a2a; }
  start() { this.emit(false); }
  hit(e, r) { const l = toLocalP(this, e.pos); return l.x > 0.15 && l.x < this.len - 0.15 && Math.abs(l.z) < (r ?? 0.4) + 0.08 && l.y < 1.05 && l.y + (e.height ?? e.body?.height ?? 1.6) > 0.95; }
  tick(dt) {
    let b = false; const p = this.player; if (p && this.hit(p, p.radius)) b = true;
    if (!b && this.enemies) for (const e of this.ctx.world.entitiesInRadius(this.world(this.len / 2, 1, 0), this.len / 2 + 1, 'actor')) if (e.isEnemy && !e.dead && this.hit(e, e.body?.radius)) { b = true; break; }
    if (this.offT > 0 && (this.offT -= dt) <= 0) this.emit(false);
    if (b !== this.broken) {
      this.broken = b;
      if (b) { this.flash = 1; this.sfx('zap', { pitch: 1.4 }); if (this.mode === 'pulse') { this.emit(true); this.offT = 0.3; } else if (this.mode === 'latch') this.emit(true); }
      if (this.mode === 'hold') this.emit(b);
    }
    this.flash = Math.max(0, this.flash - dt * 3);
    const beam = this.refs.beam; if (beam) { const s = 1 + this.flash * 2.5 + Math.sin(this.t * 30) * 0.12; beam.scale.set(1, s, s); }
  }
}
const _tl = new THREE.Vector3();
function toLocalP(ent, w) { const dx = w.x - ent.pos.x, dz = w.z - ent.pos.z, c = Math.cos(-ent.yaw), s = Math.sin(-ent.yaw); return _tl.set(dx * c + dz * s, w.y - ent.pos.y, -dx * s + dz * c); }
L({ id: 'logic_tripwire', label: 'Laser Tripwire', description: 'Red beam between two posts (length along +X). Breaking it pulses, holds or latches its channel', size: [6, 1.3, 0.5], tags: ['laser', 'trip', 'sensor', 'beam', 'security'],
  props: { length: N('Length (m)', 6, 1, 30, 0.5), mode: S('Mode', ['pulse', 'hold', 'latch'], 'pulse'), enemies: B('Enemies trip it too', false), out: CH('Output', 'A'), invert: B('Invert output', false) }, io: ioKeys([], ['out']),
  buildMesh: (part, kit) => {
    const L2 = Math.max(1, num(part, 'length', 6)); const g = kit.group();
    for (const x of [0, L2]) { const post = kit.group(kit.cyl(0.14, 0.18, 1.2, BODY2, 10), kit.at(kit.sphere(0.13, 0xff2a2a, { emissive: 0x801010 }), 0, 0.88, 0)); post.position.x = x; g.add(post); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L2, 6).rotateZ(Math.PI / 2).translate(L2 / 2, 0, 0), kit.mat(0xff2a2a, { emissive: 0xff2a2a, transparent: true, opacity: 0.85 })); beam.position.y = 1.0; beam.castShadow = false; g.add(beam);
    const lamp = kit.sphere(0.08, OFF); lamp.position.set(0, 1.25, 0); g.add(lamp);
    g.userData.refs = { beam, lamp }; return g;
  },
  colliders: (part) => [cyl(0.18, 1.2), cyl(0.18, 1.2, [Math.max(1, num(part, 'length', 6)), 0, 0])], create: (part, ctx) => new Tripwire(part, ctx) });

// ================================================================== outputs: bulb, buzzer, display
class Bulb extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['channel'], out: false }); this.blink = bool(part, 'blink', false); this.c = colorProp(part, chan(part, 'channel')); this.lampColor = this.c; this.k = 0; }
  start() { this.eval(); }
  eval() { this.on = this.val[0] !== this.inv; this.lamp(this.on); }
  tick(dt) {
    const want = this.on && (!this.blink || Math.sin(this.t * 10) > 0); if (want !== this._lit) { this._lit = want; setLampMat(this.ctx.kit, this.refs.lamp, want, this.c); }
    this.k += ((want ? 1 : 0) - this.k) * Math.min(1, dt * 10); const h = this.refs.halo; if (h) { h.visible = this.k > 0.05; h.scale.setScalar(0.6 + this.k * 0.6 + Math.sin(this.t * 6) * 0.03); }
  }
}
function colorProp(part, ch) { const v = part?.props?.color; if (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v)) return parseInt(v.replace('#', ''), 16); if (Number.isFinite(v)) return v; return colOf(ch); }
L({ id: 'logic_bulb', label: 'Light Bulb Indicator', description: 'Lights up while its channel is ON (optional blink). Great for showing puzzle state', size: [0.8, 1.3, 0.8], tags: ['light', 'bulb', 'indicator', 'lamp'],
  props: { channel: CH('Channel', 'A'), blink: B('Blink', false), invert: B('Lit while OFF', false) }, io: (p) => ({ ins: [chan(p, 'channel')], outs: [] }),
  buildMesh: (part, kit) => {
    const g = kit.group(kit.cyl(0.32, 0.38, 0.2, BODY, 14), kit.at(kit.cyl(0.06, 0.06, 0.5, BODY2, 8), 0, 0.2, 0), kit.at(kit.cyl(0.18, 0.15, 0.18, 0xb9c2cf, 12), 0, 0.68, 0));
    const lamp = kit.sphere(0.27, OFF); lamp.position.y = 0.78; g.add(lamp);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10).translate(0, 1.05, 0), kit.mat(colorProp(part, chan(part, 'channel')), { transparent: true, opacity: 0.22, emissive: colorProp(part, chan(part, 'channel')) })); halo.visible = false; halo.castShadow = false; g.add(halo);
    g.userData.refs = { lamp, halo }; return g;
  },
  colliders: () => [cyl(0.35, 1.3)], create: (part, ctx) => new Bulb(part, ctx) });

const BUZZ_SOUNDS = ['buzz', 'ding', 'alarm', 'cheer', 'whistle', 'fanfare', 'boom', 'coin'];
const BUZZ_MAP = { buzz: ['zap', 0.5], ding: ['coin', 1.6], alarm: ['laser', 0.7], cheer: ['cheer', 1], whistle: ['whistle', 1], fanfare: ['win', 1.1], boom: ['explode', 1], coin: ['coin', 1] };
class Buzzer extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: ['channel'], out: false }); this.snd = BUZZ_MAP[str(part, 'sound', 'buzz', BUZZ_SOUNDS)]; this.rep = Math.max(0, num(part, 'repeat', 0)); this.acc = 0; this.shakeK = 0; this.lampColor = 0xffd23f; }
  start() { this.on = this.val[0]; this.lamp(this.on, true); }
  input(i, on) { this.on = on; this.lamp(on); if (on) { this.buzz(); this.acc = 0; } }
  buzz() { this.sfx(this.snd[0], { pitch: this.snd[1] }); this.shakeK = 1; this.burst('ring', this.world(0, 1, 0.3), { count: 1 }); }
  tick(dt) { if (this.on && this.rep > 0 && (this.acc += dt) >= this.rep) { this.acc = 0; this.buzz(); } this.shakeK = Math.max(0, this.shakeK - dt * 3); const h = this.refs.horn; if (h) h.rotation.z = Math.sin(this.t * 60) * 0.12 * this.shakeK; }
}
L({ id: 'logic_buzzer', label: 'Buzzer', description: 'Plays a sound when its channel turns ON (and repeats while ON if set)', size: [0.9, 1.2, 0.9], tags: ['sound', 'buzzer', 'alarm', 'bell'],
  props: { channel: CH('Channel', 'A'), sound: S('Sound', BUZZ_SOUNDS, 'buzz'), repeat: N('Repeat while ON (s, 0 = once)', 0, 0, 10, 0.1) }, io: (p) => ({ ins: [chan(p, 'channel')], outs: [] }),
  buildMesh: (part, kit) => {
    const g = kit.group(kit.roundedBox(0.8, 0.6, 0.6, 0.1, BODY));
    const horn = kit.group(); const cone = kit.cone(0.32, 0.5, TRIM, 16); cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0, 0.55); horn.add(cone, kit.at(kit.cyl(0.12, 0.12, 0.3, BODY2, 10), 0, -0.15, 0.2)); horn.position.y = 0.78; g.add(horn);
    const lamp = kit.sphere(0.08, OFF); lamp.position.set(0.28, 0.6, 0.2); g.add(lamp);
    g.userData.refs = { horn, lamp }; return g;
  },
  colliders: () => [box(0.8, 0.6, 0.6)], create: (part, ctx) => new Buzzer(part, ctx) });

const DISP_SRC = ['value', 'coins', 'score', 'keys', 'stars', 'hearts', 'time', 'defeated'];
class Display extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: [], out: false }); this.src = str(part, 'source', 'value', DISP_SRC); this.vch = chan(part, 'channel', 'C'); this.prefix = str(part, 'label', ''); this.digits = Math.max(1, Math.min(6, num(part, 'digits', 3) | 0)); this.colorHex = '#' + colOf(this.vch).toString(16).padStart(6, '0');
    this.last = null; this.poll = 0; this._kills = 0;
    if (this.src === 'defeated') this._unsub = ctx.events?.on?.('enemyDied', () => { this._kills++; });
    const doc = globalThis.document; const scr = this.refs.screen;
    if (doc?.createElement && scr) { this.cv = doc.createElement('canvas'); this.cv.width = 256; this.cv.height = 128; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.mat = new THREE.MeshBasicMaterial({ map: this.tex }); scr.material = this.mat; }
  }
  draw(v) {
    if (!this.cv) return; const g = this.cv.getContext('2d'); g.fillStyle = '#0b1a12'; g.fillRect(0, 0, 256, 128);
    const s = String(Math.max(-99999, Math.min(999999, Math.round(v)))).padStart(this.digits, '0');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = fitLine(g, '8'.repeat(s.length), 236, { size: this.prefix ? 70 : 78, min: 20, weight: 900, family: 'ui-monospace, monospace' }); // fx_signs: 6+ digits used to run off both edges
    g.fillStyle = '#ffffff10'; g.fillText('8'.repeat(s.length), 128, this.prefix ? 76 : 66);
    g.fillStyle = this.src === 'value' ? this.colorHex : '#59ff8f'; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.fillText(s, 128, this.prefix ? 76 : 66); g.shadowBlur = 0; void fit;
    if (this.prefix) { g.fillStyle = '#cfe'; fillFit(g, this.prefix, 128, 22, 232, { size: 24, min: 14, weight: 800 }); }
    this.tex.needsUpdate = true;
  }
  tick(dt) { if ((this.poll -= dt) > 0) return; this.poll = 0.1; const v = readSource(this.ctx, this.src, this.vch, this); if (v !== this.last) { if (this.last !== null) this.lampK = 0.6; this.last = v; this.draw(v); } }
  dispose() { this._unsub?.(); this.tex?.dispose(); this.mat?.dispose(); super.dispose(); }
}
L({ id: 'logic_display', label: 'Number Display', description: 'Glowing scoreboard: shows a channel value (counter, timer countdown, enemy sensor) or coins / score / time...', size: [2.2, 1.9, 0.4], tags: ['display', 'number', 'screen', 'score', 'scoreboard'],
  props: { source: S('Shows', DISP_SRC, 'value'), channel: CH('Value channel', 'C'), label: T('Caption', ''), digits: N('Digits', 3, 1, 6, 1) },
  io: (p) => ({ ins: str(p, 'source', 'value') === 'value' ? [chan(p, 'channel', 'C')] : [], outs: [] }),
  buildMesh: (part, kit) => {
    const g = kit.group(kit.at(kit.cyl(0.08, 0.1, 0.8, BODY2, 8), 0, 0, 0), kit.at(kit.roundedBox(2.2, 1.2, 0.3, 0.1, BODY), 0, 0.7, 0));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), labelMat(kit, str(part, 'label', '') || '000', '#0b1a12', '#59ff8f')); scr.position.set(0, 1.3, 0.155); g.add(scr);
    const lamp = kit.sphere(0.06, OFF); lamp.position.set(0.98, 1.78, 0.1); g.add(lamp);
    g.userData.refs = { screen: scr, lamp }; return g;
  },
  colliders: () => [box(2.2, 1.9, 0.3)], create: (part, ctx) => new Display(part, ctx) });

// ================================================================== player inputs: big lever
class Lever extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: [], outDefault: 'A' }); this.mode = str(part, 'mode', 'toggle', ['toggle', 'timed', 'once']); this.dur = Math.max(0.5, num(part, 'time', 5)); this.state = bool(part, 'startOn', false); this.timer = 0; this.used = false; this.ang = this.state ? 1 : 0; this.cd = 0; this.lampColor = colOf(this.out); }
  start() { this.emit(this.state); }
  flip() {
    if (this.cd > 0 || this.used) return; this.cd = 0.35;
    if (this.mode === 'toggle') this.state = !this.state; else { this.state = true; if (this.mode === 'once') this.used = true; else this.timer = this.dur; }
    this.emit(this.state); this.sfx('switch', { pitch: this.state ? 0.9 : 0.7 }); this.burst('star', this.world(0, 1.6, 0), { count: 6 });
  }
  onHit() { this.flip(); return true; }
  tick(dt) {
    if (this.cd > 0) this.cd -= dt;
    const p = this.player, nr = p && !this.used && p.pos.distanceTo(this.pos) < 2.4; if (nr) hintOnce(this.ctx, 'logic_lever', 'Big Lever: press {action} to pull it'); if (nr && consumePress(this.ctx.input)) this.flip();
    if (this.timer > 0 && (this.timer -= dt) <= 0) { this.state = false; this.emit(false); this.sfx('switch', { pitch: 0.6 }); }
    this.ang += ((this.state ? 1 : 0) - this.ang) * Math.min(1, dt * 10);
    const h = this.refs.handle; if (h) h.rotation.x = -0.7 + this.ang * 1.4;
  }
}
L({ id: 'logic_lever', label: 'Big Lever', description: 'Chunky floor lever: press Action next to it (or hit it) to flip its channel. Toggle, timed or one-shot', size: [1.6, 2.2, 1.2], tags: ['lever', 'switch', 'input', 'interact'],
  props: { out: CH('Channel', 'A'), mode: S('Mode', ['toggle', 'timed', 'once'], 'toggle'), time: N('Timed: seconds ON', 5, 0.5, 60, 0.5), startOn: B('Starts ON', false), invert: B('Invert output', false) }, io: ioKeys([], ['out']),
  buildMesh: (part, kit) => {
    const c = colOf(chan(part, 'out', 'A')); const g = kit.group(kit.roundedBox(1.5, 0.5, 1.1, 0.12, BODY), kit.at(kit.roundedBox(1.56, 0.1, 1.16, 0.04, c), 0, 0, 0));
    const slot = kit.box(0.24, 0.06, 0.8, 0x111522); slot.position.y = 0.5; g.add(slot);
    const handle = kit.group(kit.cyl(0.08, 0.08, 1.4, 0xb9c2cf, 10), kit.at(kit.sphere(0.24, c), 0, 1.3, 0)); handle.position.y = 0.45; g.add(handle);
    const lamp = kit.sphere(0.09, OFF); lamp.position.set(0.55, 0.5, 0.4); g.add(lamp);
    g.userData.refs = { handle, lamp }; handle.rotation.x = bool(part, 'startOn', false) ? 0.7 : -0.7; return g;
  },
  colliders: () => [box(1.5, 0.5, 1.1)], create: (part, ctx) => new Lever(part, ctx) });

// ================================================================== spawner
class Spawner extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['channel'], out: false }); this.type = str(part, 'spawnType', 'coin'); this.count = Math.max(1, Math.min(20, num(part, 'count', 1) | 0)); this.mode = str(part, 'mode', 'rise', ['rise', 'while']);
    this.interval = Math.max(0.2, num(part, 'interval', 2)); this.max = Math.max(1, num(part, 'maxAlive', 8) | 0); this.spread = Math.max(0, num(part, 'spread', 1)); this.launch = num(part, 'launch', 0); this.live = []; this.acc = 0; this.lampColor = 0x52d06a; this.ring = 0;
  }
  start() { if (this.val[0] && this.mode === 'while') this.acc = this.interval; }
  input(i, on) { this.lamp(on); if (on && this.mode === 'rise') this.fire(); }
  fire() {
    if (!this.type || !this.ctx.registry?.getDef?.(this.type)) return;
    this.live = this.live.filter((e) => e.alive !== false && !e.dead);
    for (let i = 0; i < this.count && this.live.length < this.max; i++) {
      const a = this.rand() * Math.PI * 2, r = this.spread * Math.sqrt(this.rand()); const p = this.world(Math.sin(a) * r, 1.0, Math.cos(a) * r);
      const vel = this.launch ? [Math.sin(a) * 2, this.launch, Math.cos(a) * 2] : undefined;
      let e = null; try { e = this.ctx.spawn(this.type, { pos: p, yaw: this.yaw / DEG, vel }); } catch (err) { console.error('[spawner]', err); }
      if (e) { this.live.push(e); this.burst('poof', p.clone(), { count: 10 }); }
    }
    this.ring = 1; this.sfx('whoosh', { pitch: 1.3 });
  }
  tick(dt) {
    if (this.mode === 'while' && this.val[0]) { this.acc += dt; if (this.acc >= this.interval) { this.acc = 0; this.fire(); } }
    this.ring = Math.max(0, this.ring - dt * 2); const r = this.refs.ring; if (r) { r.rotation.y += dt * (1 + this.ring * 8); r.scale.setScalar(1 + this.ring * 0.3); }
  }
}
L({ id: 'logic_spawner', label: 'Signal Spawner', description: 'Spawns any part (enemies, coins, crates, power-ups...) when its channel turns ON, or repeatedly while ON. Caps how many stay alive', size: [2, 0.5, 2], tags: ['spawner', 'spawn', 'generator', 'summon'],
  props: { channel: CH('Channel', 'A'), spawnType: { type: 'parttype', label: 'Spawns', default: 'coin' }, count: N('How many each time', 1, 1, 20, 1), mode: S('When', ['rise', 'while'], 'rise'), interval: N('While ON: every (s)', 2, 0.2, 30, 0.1), maxAlive: N('Max alive', 8, 1, 50, 1), spread: N('Spread (m)', 1, 0, 10, 0.5), launch: N('Launch up speed', 0, 0, 20, 1) },
  io: (p) => ({ ins: [chan(p, 'channel')], outs: [] }),
  buildMesh: (part, kit) => {
    const g = kit.group(kit.cyl(1, 1.05, 0.3, BODY, 24)); const ring = kit.group(kit.torus(0.75, 0.07, 0x52d06a, { emissive: 0x1a5a2a })); ring.rotation.x = 0; ring.position.y = 0.25;
    for (let i = 0; i < 4; i++) { const r = kit.box(0.14, 0.1, 0.3, TRIM); const a = (i / 4) * Math.PI * 2; r.position.set(Math.sin(a) * 0.75, 0.3, Math.cos(a) * 0.75); r.rotation.y = a; ring.add(r); }
    g.add(ring); const disc = plate(kit, 1.1, 1.1, labelMat(kit, '+', '#1d2136', '#59ff8f')); disc.position.y = 0.305; g.add(disc);
    const lamp = kit.sphere(0.09, OFF); lamp.position.set(0, 0.3, 0.92); g.add(lamp);
    g.userData.refs = { ring, lamp }; return g;
  },
  colliders: () => [cyl(1, 0.3)], create: (part, ctx) => new Spawner(part, ctx) });

// ================================================================== Director's Chair
class CameraMark extends Entity {
  constructor(part, ctx) { super(part, ctx); this.isCameraMark = true; this.object3D.visible = false; this.group = str(part, 'group', '1'); this.order = num(part, 'order', 1); }
}
const markCamPos = (part, out = new THREE.Vector3()) => { const p = part.pos || [0, 0, 0]; return out.set(+p[0] || 0, (+p[1] || 0) + num(part, 'height', 1.6), +p[2] || 0); };
function markLook(part, out = new THREE.Vector3()) {
  const yaw = partYaw(part), pitch = num(part, 'pitch', -10) * DEG, d = num(part, 'lookDist', 8);
  markCamPos(part, out); return out.add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d));
}
L({ id: 'camera_mark', label: 'Camera Mark', description: "Director's Chair: one camera shot. Marks with the same group play in order when a Cutscene Trigger fires. Rotate it to aim; pitch tilts", size: [0.8, 1.8, 0.8], tags: ['camera', 'cutscene', 'director', 'cinematic', 'shot'],
  props: { group: T('Cutscene group', '1'), order: N('Shot order', 1, 1, 50, 1), dur: N('Move time (s)', 1.5, 0, 20, 0.1), hold: N('Hold (s)', 1, 0, 20, 0.1), ease: S('Ease', EASE_NAMES, 'smooth'), lookAt: S('Look at', ['aim', 'player', 'boss'], 'aim'), pitch: N('Pitch (deg)', -10, -80, 80, 1), lookDist: N('Aim distance', 8, 1, 60, 1), height: N('Lens height', 1.6, 0, 20, 0.1), fov: N('Field of view', 55, 20, 100, 1), caption: T('Caption (optional)', ''), shake: N('Shake', 0, 0, 1, 0.05) },
  buildMesh: (part, kit) => {
    const g = kit.group(); const h = num(part, 'height', 1.6);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const leg = kit.cyl(0.03, 0.03, h, 0x222233, 6); leg.position.set(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25); leg.rotation.set(Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15); g.add(leg); }
    const cam = kit.group(kit.roundedBox(0.36, 0.34, 0.56, 0.06, 0x2b3045), kit.at(kit.disc(0.14, 0.06, 0x2b3045), -0.0, 0.42, -0.12, 0, 0, Math.PI / 2), kit.at(kit.disc(0.11, 0.06, 0x2b3045), 0, 0.4, 0.14, 0, 0, Math.PI / 2));
    const lens = kit.cone(0.13, 0.22, 0x111522, 14); lens.rotation.x = -Math.PI / 2; lens.position.set(0, 0.17, 0.5); cam.add(lens);
    const tally = kit.sphere(0.04, 0xff2a2a, { emissive: 0xff2a2a }); tally.position.set(0.12, 0.34, 0.24); cam.add(tally);
    cam.position.y = h - 0.17; cam.rotation.x = -num(part, 'pitch', -10) * DEG; g.add(cam);
    return g;
  },
  gizmo: (part) => {
    // frustum + aim line (local space: holder applies yaw)
    const h = num(part, 'height', 1.6), p = num(part, 'pitch', -10) * DEG, d = Math.min(3, num(part, 'lookDist', 8)), f = Math.tan((num(part, 'fov', 55) * DEG) / 2) * d;
    const dir = (x, y) => new THREE.Vector3(x, y, d).applyAxisAngle(new THREE.Vector3(1, 0, 0), -p).add(new THREE.Vector3(0, h, 0));
    const o = new THREE.Vector3(0, h, 0), c = [dir(-f * 1.6, -f), dir(f * 1.6, -f), dir(f * 1.6, f), dir(-f * 1.6, f)];
    const pts = [o, c[0], o, c[1], o, c[2], o, c[3], c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0]];
    const aim = new THREE.Vector3(0, Math.sin(p), Math.cos(p)).multiplyScalar(num(part, 'lookDist', 8)).add(o); pts.push(o, aim);
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true })); l.renderOrder = 999; return l;
  },
  io: () => ({ ins: [], outs: [] }),
  wireExtra: (self, parts, wires) => { // dashed path to the next shot of the same group
    const g = str(self, 'group', '1'), o = num(self, 'order', 1); let best = null;
    for (const p of parts) if (p.type === 'camera_mark' && p !== self && str(p, 'group', '1') === g && num(p, 'order', 1) > o && (!best || num(p, 'order', 1) < num(best, 'order', 1))) best = p;
    if (best) wires.push([self.pos, best.pos, '#cam']);
  },
  create: (part, ctx) => new CameraMark(part, ctx) });

function buildShots(ctx, group, fallbackAt) {
  const marks = ctx.entities.filter((e) => e.isCameraMark && e.alive !== false && e.group === group).sort((a, b) => a.order - b.order);
  const boss = () => { let best = null, bd = Infinity; const pp = ctx.player?.pos; for (const e of ctx.entities) if ((e.isBoss || isBossDef(e.def)) && e.isActor && !e.dead && e.alive !== false) { const d = pp ? e.pos.distanceToSquared(pp) : 0; if (d < bd) { bd = d; best = e; } } return best; };
  const shots = marks.map((m) => {
    const p = m.part; const la = str(p, 'lookAt', 'aim', ['aim', 'player', 'boss']);
    const look = la === 'player' && ctx.player ? ctx.player : la === 'boss' ? boss() || markLook(p) : markLook(p);
    return { pos: markCamPos(p), look, dur: num(p, 'dur', 1.5), hold: num(p, 'hold', 1), ease: str(p, 'ease', 'smooth'), fov: num(p, 'fov', 55), caption: str(p, 'caption', '') || null, shake: num(p, 'shake', 0) };
  });
  if (!shots.length && fallbackAt) { const c = fallbackAt.clone(); shots.push({ orbit: { center: c, radius: 9, height: 4, from: -0.6, to: 0.6 }, look: c, dur: 1, hold: 2, ease: 'out' }); }
  return shots;
}
class CutsceneTrigger extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['channel'], out: false }); this.object3D.visible = false;
    this.trig = str(part, 'trigger', 'zone', ['zone', 'channel', 'start']); this.group = str(part, 'group', '1'); this.once = bool(part, 'once', true); this.used = false; this.inside = false; this.delay = num(part, 'delay', 0); this.pending = -1;
  }
  start() { if (this.trig === 'start') this.pending = Math.max(0.05, this.delay); }
  input(i, on) { if (on && this.trig === 'channel') this.pending = Math.max(0.01, this.delay); }
  play() {
    if (this.used && this.once) return; const p = this.part;
    const shots = buildShots(this.ctx, this.group, this.pos.clone().add(V3(0, 1, 0)));
    const ok = director(this.ctx).play(shots, { title: str(p, 'title', ''), subtitle: str(p, 'subtitle', ''), letterbox: bool(p, 'letterbox', true), lockControls: bool(p, 'lockControls', true), skippable: bool(p, 'skippable', true), freeze: bool(p, 'freeze', true), channelOut: str(p, 'outChannel', '') || null, priority: 0 });
    if (ok) this.used = true;
  }
  tick(dt) {
    if (this.pending > 0 && (this.pending -= dt) <= 0) { this.pending = -1; this.play(); }
    if (this.trig !== 'zone') return;
    const l = this.playerLocal(); const inside = !!l && Math.abs(l.x) <= 2 && Math.abs(l.z) <= 2 && l.y >= -0.3 && l.y <= 3;
    if (inside && !this.inside && this.pending < 0) this.pending = Math.max(0.01, this.delay);
    this.inside = inside;
  }
}
L({ id: 'cutscene_trigger', label: 'Cutscene Trigger', description: "Director's Chair: plays the Camera Marks of its group (letterbox, optional title card, controls locked) when the player enters its zone, a channel turns ON, or at level start", size: [4, 3, 4], scaleMode: 'xyz', tags: ['camera', 'cutscene', 'director', 'cinematic', 'trigger', 'title'],
  props: { group: T('Cutscene group', '1'), trigger: S('Starts on', ['zone', 'channel', 'start'], 'zone'), channel: CH('Channel (Starts on = channel)', 'A'), delay: N('Delay (s)', 0, 0, 30, 0.1), title: T('Title card', ''), subtitle: T('Subtitle', ''), outChannel: T('Channel pulsed at the end', ''), once: B('Only once', true), letterbox: B('Letterbox', true), lockControls: B('Lock controls', true), skippable: B('Skippable (Jump / Action)', true), freeze: B('Freeze enemies', true) },
  io: (p) => ({ ins: str(p, 'trigger', 'zone') === 'channel' ? [chan(p, 'channel')] : [], outs: str(p, 'outChannel', '') ? [str(p, 'outChannel', '')] : [] }),
  buildMesh: (part, kit) => {
    const g = zoneGizmo(kit, 4, 3, 4, 0xffd23f);
    const board = kit.group(kit.box(0.9, 0.6, 0.06, 0x222233)); const top = kit.box(0.92, 0.14, 0.07, 'white'); top.position.y = 0.62; top.rotation.z = 0.25; board.add(top);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.1, 0.13, 0.075, 0x222233); s.position.set(-0.36 + i * 0.24, 0.64 + i * 0.06, 0); s.rotation.z = 0.25; board.add(s); }
    board.position.set(0, 0.1, 0); g.add(board); return g;
  },
  wireExtra: (self, parts, wires) => { const gname = str(self, 'group', '1'); let first = null; for (const p of parts) if (p.type === 'camera_mark' && str(p, 'group', '1') === gname && (!first || num(p, 'order', 1) < num(first, 'order', 1))) first = p; if (first) wires.push([self.pos, first.pos, '#cam']); },
  create: (part, ctx) => new CutsceneTrigger(part, ctx) });

class BossIntroTrigger extends Logic {
  constructor(part, ctx) { super(part, ctx, { ins: [], out: false }); this.r = num(part, 'radius', 14); this.used = false; this.object3D.visible = false; }
  tick() {
    if (this.used) return; const p = this.player; if (!p || p.pos.distanceTo(this.pos) > this.r) return;
    let best = null, bd = Infinity; for (const e of this.ctx.world.entitiesInRadius(this.pos, this.r * 3, 'actor')) if ((e.isBoss || isBossDef(e.def)) && !e.dead) { const d = e.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = e; } }
    if (best && bossIntro(this.ctx, best, { title: str(this.part, 'title', '') || undefined, subtitle: str(this.part, 'subtitle', '') || undefined })) this.used = true;
  }
}
L({ id: 'boss_intro_trigger', label: 'Boss Intro Trigger', description: "Director's Chair: when the player comes within the radius, the nearest boss gets a sweeping camera reveal with its name card", size: [1.4, 1, 1.4], tags: ['camera', 'cutscene', 'boss', 'intro', 'director'],
  props: { radius: N('Radius (m)', 14, 2, 60, 1), title: T('Title (blank = boss name)', ''), subtitle: T('Subtitle', '') },
  buildMesh: (part, kit) => { const g = kit.group(kit.cyl(0.6, 0.7, 0.2, 0x2b3045, 16)); const crown = kit.cone(0.4, 0.5, 0xffd23f, 5); crown.position.y = 0.2; g.add(crown); return g; },
  gizmo: (part) => { const r = num(part, 'radius', 14); const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.1, r, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide })); m.position.y = 0.05; return m; },
  create: (part, ctx) => new BossIntroTrigger(part, ctx) });

// ================================================================== Gauntlet waves
const DEFAULT_WAVES = 'enemy_walker*3 | enemy_walker*3, enemy_bouncer*2 | enemy_spiky*3, enemy_charger*2';
class WaveDirector extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['startChannel'], out: false });
    const preset = str(part, 'preset', 'custom', ['custom', ...WAVE_PRESET_NAMES]);
    const waves = preset !== 'custom' && WAVE_PRESETS[preset] ? parseWaves(WAVE_PRESETS[preset](), ctx.registry) : parseWaves(str(part, 'waves', DEFAULT_WAVES), ctx.registry);
    const inter = num(part, 'intermission', -1); if (inter >= 0) for (const w of waves) w.delay = Math.max(w.delay, inter);
    this.run = new WaveRun(ctx, this, { waves, tag: str(part, 'tag', ''), radius: num(part, 'radius', 10), intros: bool(part, 'bossIntros', true), reward: str(part, 'reward', 'heart', ['heart', 'coin', 'none']), loop: bool(part, 'loop', false), timeout: num(part, 'timeout', 0), waveChannel: str(part, 'waveChannel', '') || null, clearChannel: str(part, 'clearChannel', '') || null, name: str(part, 'title', '') || (preset === 'boss_rush' ? 'Boss Rush!' : 'Gauntlet!') });
    this.trig = str(part, 'startOn', 'zone', ['start', 'zone', 'channel']); this.startR = num(part, 'startRadius', 8); this.delay = num(part, 'startDelay', 1.5); this.lampColor = 0xff4d4d;
  }
  start() { this.lamp(false, true); }
  input(i, on) { if (on && this.trig === 'channel') this.go(); }
  go() { if (this.run.state === 'idle' && this.run.start()) { this.lamp(true); this.sfx('roar', { pitch: 0.8 }); } }
  tick(dt) {
    if (this.run.state === 'idle') {
      if (this.trig === 'start' && this.t >= this.delay) this.go();
      else if (this.trig === 'zone') { const p = this.player; if (p && p.pos.distanceTo(this.pos) < this.startR) this.go(); }
    } else this.run.tick(dt);
    const f = this.refs.flag; if (f) f.rotation.y = Math.sin(this.t * 3) * 0.25;
    const gem = this.refs.gem; if (gem) { gem.rotation.y += dt * (this.run.state === 'fight' ? 4 : 1); }
    if (this.run.state === 'done' && !this._doneLamp) { this._doneLamp = true; this.lampColor = 0x52d06a; this.lamp(true); }
  }
  dispose() { this.run.dispose(); super.dispose(); }
}
L({ id: 'wave_director', label: 'Gauntlet Wave Director', description: 'Runs waves of enemies with intermission countdowns, a wave HUD, boss reveals and channels per wave / on clear. Presets include Boss Rush (every mini-boss and boss). Custom waves: "enemy_walker*3, enemy_bouncer | enemy_golem" or JSON', size: [1.6, 3.2, 1.6], max: 8, tags: ['waves', 'gauntlet', 'arena', 'horde', 'boss rush', 'spawner'],
  props: { preset: S('Waves', ['custom', ...WAVE_PRESET_NAMES], 'custom'), waves: T('Custom waves (a*3, b | c)', DEFAULT_WAVES), title: T('Banner title', ''), startOn: S('Starts on', ['zone', 'start', 'channel'], 'zone'), startRadius: N('Zone radius (m)', 8, 1, 60, 1), startDelay: N('Start delay (s)', 1.5, 0, 30, 0.5), startChannel: CH('Start channel', 'A'), tag: T('Spawn point tag', ''), radius: N('Ring radius (no spawn points)', 10, 2, 60, 1), intermission: N('Min intermission (s, -1 = per wave)', -1, -1, 60, 1), reward: S('Reward between waves', ['heart', 'coin', 'none'], 'heart'), bossIntros: B('Boss intro cutscenes', true), loop: B('Loop forever', false), timeout: N('Wave time limit (s, 0 = none)', 0, 0, 600, 5), waveChannel: T('Pulse channel each wave', ''), clearChannel: T('Channel ON when cleared', '') },
  io: (p) => ({ ins: str(p, 'startOn', 'zone') === 'channel' ? [chan(p, 'startChannel')] : [], outs: [str(p, 'waveChannel', ''), str(p, 'clearChannel', '')].filter(Boolean) }),
  buildMesh: (part, kit) => {
    const g = kit.group(kit.cyl(0.8, 0.9, 0.4, BODY, 8), kit.at(kit.cyl(0.18, 0.22, 2.6, BODY2, 8), 0, 0.4, 0));
    const gong = kit.group(kit.torus(0.55, 0.08, TRIM)); gong.rotation.x = 0; const disc = kit.disc(0.55, 0.06, 0xd9a520); disc.rotation.x = Math.PI / 2; disc.position.y = 0.6; gong.add(disc); gong.position.set(0, 1.2, 0.25); g.add(gong);
    const flag = kit.group(kit.at(kit.box(0.9, 0.55, 0.04, 0xff4d4d), 0.47, 0, 0)); flag.position.set(0, 2.65, 0); g.add(flag);
    const gem = kit.mesh(new THREE.OctahedronGeometry(0.22, 0), 0xff4d4d, { emissive: 0x501010 }); gem.position.y = 3.15; g.add(gem);
    const lamp = kit.sphere(0.12, OFF); lamp.position.set(0, 0.42, 0.75); g.add(lamp);
    g.userData.refs = { flag, gem, lamp }; return g;
  },
  gizmo: (part) => { const r = num(part, 'radius', 10), z = num(part, 'startRadius', 8); const g = new THREE.Group(); for (const [rr, c] of [[r, 0xff4d4d], [z, 0xffd23f]]) { const m = new THREE.Mesh(new THREE.RingGeometry(rr - 0.1, rr, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide })); m.position.y = 0.05; g.add(m); } return g; },
  wireExtra: (self, parts, wires) => { const tag = str(self, 'tag', ''); for (const p of parts) if (p.type === 'wave_spawn_point' && String(p.props?.tag ?? '') === tag && wires.length < MAXW) wires.push([self.pos, p.pos, 'A']); },
  colliders: () => [cyl(0.85, 0.4), cyl(0.22, 3)], create: (part, ctx) => new WaveDirector(part, ctx) });

class SpawnPoint extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.ring = this.object3D.userData.refs?.ring; }
  update(dt) { this.t += dt; if (this.ring) this.ring.rotation.y += dt * 0.8; }
}
L({ id: 'wave_spawn_point', label: 'Wave Spawn Point', description: 'Where a Gauntlet Wave Director with the same tag spawns enemies (Boss points are preferred for bosses)', size: [2, 0.2, 2], tags: ['waves', 'spawn', 'gauntlet', 'arena'],
  props: { tag: T('Tag', ''), boss: B('Boss spawn', false) },
  buildMesh: (part, kit) => {
    const boss = bool(part, 'boss', false); const c = boss ? 0xff4d4d : 0x9b6bff; const g = kit.group(kit.cyl(1, 1, 0.06, 0x2b3045, 24));
    const ring = kit.group(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const r = kit.box(0.3, 0.05, 0.12, c, { emissive: c }); r.position.set(Math.sin(a) * 0.78, 0.06, Math.cos(a) * 0.78); r.rotation.y = a + Math.PI / 2; ring.add(r); }
    g.add(ring); const core = kit.cyl(0.35, 0.35, 0.05, c, 16, { emissive: new THREE.Color(c).multiplyScalar(0.4).getHex() }); core.position.y = 0.05; g.add(core);
    if (boss) { const cr = kit.cone(0.25, 0.3, TRIM, 5); cr.position.y = 0.1; g.add(cr); }
    g.userData.refs = { ring }; return g;
  },
  create: (part, ctx) => new SpawnPoint(part, ctx) });

// ================================================================== Mutator Dice
const mutProps = Object.fromEntries(MUTATORS.map((m) => ['m_' + m.id, B(m.label, false)]));
class MutatorDice extends Logic {
  constructor(part, ctx) {
    super(part, ctx, { ins: ['channel'], out: false });
    this.mode = str(part, 'mode', 'fixed', ['fixed', 'roll_start', 'roll_hit', 'channel']); this.n = Math.max(1, Math.min(4, num(part, 'count', 1) | 0)); this.rolls = Math.max(1, num(part, 'maxRolls', 3) | 0);
    this.pick = MUTATORS.filter((m) => bool(part, 'm_' + m.id, false)).map((m) => m.id); this.spin = 0; this.cd = 0; this.used = 0; this.lampColor = 0x9b6bff; this.bob = 0;
  }
  get M() { return mutators(this.ctx); }
  start() {
    if (this.mode === 'fixed') for (const id of this.pick) this.M.enable(id, { quiet: this.pick.length > 2 });
    else if (this.mode === 'roll_start') this.roll();
    else if (this.mode === 'channel' && this.val[0]) this.input(0, true);
  }
  roll() {
    if (this.used >= this.rolls && this.mode === 'roll_hit') return; this.used++;
    this.M.roll(this.n, this.pick.length ? this.pick : undefined); this.spin = 1.2; this.sfx('ui', { pitch: 0.7 }); this.burst('confetti', this.world(0, 1.5, 0), { count: 24 }); this.lamp(true);
  }
  input(i, on) { if (this.mode !== 'channel') return; for (const id of this.pick) on ? this.M.enable(id) : this.M.disable(id); this.lamp(on); }
  onHit() { if (this.mode === 'roll_hit' && this.cd <= 0) { this.cd = 1.2; this.roll(); } return true; }
  onContact(p, c) { if (c?.kind === 'head' || (c?.kind === 'side' && this.mode === 'roll_hit' && consumePress(this.ctx.input))) this.onHit(); }
  tick(dt) {
    if (this.cd > 0) this.cd -= dt;
    const p = this.player, nr = this.mode === 'roll_hit' && p && p.pos.distanceTo(this.pos) < 2.6; if (nr) hintOnce(this.ctx, 'logic_dice', 'Dice: press {action} (or hit it) to roll'); if (nr && consumePress(this.ctx.input)) this.onHit();
    const d = this.refs.die; if (!d) return;
    this.spin = Math.max(0, this.spin - dt); this.bob += dt;
    if (this.spin > 0) { d.rotation.x += dt * 12 * this.spin; d.rotation.z += dt * 9 * this.spin; } else { d.rotation.x += (Math.round(d.rotation.x / (Math.PI / 2)) * (Math.PI / 2) - d.rotation.x) * Math.min(1, dt * 6); d.rotation.z += (Math.round(d.rotation.z / (Math.PI / 2)) * (Math.PI / 2) - d.rotation.z) * Math.min(1, dt * 6); d.rotation.y += dt * 0.6; }
    d.position.y = 1.35 + Math.sin(this.bob * 2) * 0.08 + this.spin * 0.3;
  }
}
function diceMesh(kit) {
  const g = kit.group(); const s = 1.1;
  const body = kit.roundedBox(s, s, s, 0.16, 0x9b6bff); body.geometry.translate(0, -s / 2, 0); g.add(body);
  const pip = (x, y, z, ax) => { const m = kit.sphere(0.085, 'white'); m.geometry.translate(0, -0.085, 0); m.position.set(x, y, z); m.scale.set(ax === 'x' ? 0.4 : 1, ax === 'y' ? 0.4 : 1, ax === 'z' ? 0.4 : 1); g.add(m); };
  const h = s / 2 + 0.005, q = 0.27;
  pip(0, h, 0, 'y'); // 1 top
  for (const [a, b] of [[-q, -q], [q, q]]) pip(a, -h, b, 'y'); // 2 bottom
  for (const t of [-q, 0, q]) pip(t, t, h, 'z'); // 3 front
  for (const [a, b] of [[-q, -q], [q, q], [-q, q], [q, -q]]) pip(a, b, -h, 'z'); // 4 back
  for (const [a, b] of [[-q, -q], [q, q], [-q, q], [q, -q], [0, 0]]) pip(h, a, b, 'x'); // 5 right
  for (const [a, b] of [[-q, -q], [-q, 0], [-q, q], [q, -q], [q, 0], [q, q]]) pip(-h, a, b, 'x'); // 6 left
  return g;
}
L({ id: 'mutator_dice', label: 'Mutator Dice', description: 'Level twists! Fixed: the ticked mutators are on from the start. Roll at start / Roll on hit: random picks (from the ticked ones, or all). Channel: ticked mutators are on while the channel is ON. Also reads level settings.mutators', size: [1.6, 2.2, 1.6], max: 4, tags: ['mutator', 'dice', 'rules', 'modifier', 'party', 'chaos'],
  props: { mode: S('Mode', ['fixed', 'roll_start', 'roll_hit', 'channel'], 'roll_hit'), count: N('Mutators per roll', 1, 1, 4, 1), maxRolls: N('Max rolls (on hit)', 3, 1, 20, 1), channel: CH('Channel (channel mode)', 'A'), ...mutProps },
  io: (p) => ({ ins: str(p, 'mode', 'roll_hit') === 'channel' ? [chan(p, 'channel')] : [], outs: [] }),
  buildMesh: (part, kit) => {
    const g = kit.group(kit.cyl(0.7, 0.8, 0.35, BODY, 8), kit.at(kit.cyl(0.74, 0.74, 0.06, TRIM, 8), 0, 0.35, 0));
    const die = diceMesh(kit); die.position.y = 1.35; die.rotation.set(0.5, 0.6, 0.2); g.add(die);
    const lamp = kit.sphere(0.09, OFF); lamp.position.set(0, 0.25, 0.75); g.add(lamp);
    g.userData.refs = { die, lamp }; return g;
  },
  colliders: () => [cyl(0.75, 0.4), box(1.1, 1.1, 1.1, [0, 0.8, 0])], create: (part, ctx) => new MutatorDice(part, ctx) });

// ================================================================== Boss Rush template level
function buildBossRush() {
  const P = []; let k = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'br' + ++k, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // arena: 64 x 64 stone floor (top y = 1) with a low wall ring and four corner towers
  add('block', [0, 0, 0], { scale: [32, 1, 32], props: { color: '#c4cbd6', pattern: 'stone' } });
  add('block', [0, 0.02, 0], { scale: [8, 1, 8], props: { color: '#ffd23f', pattern: 'checker' } });
  for (const [x, z, sx, sz] of [[0, 33, 33, 1], [0, -33, 33, 1], [33, 0, 1, 33], [-33, 0, 1, 33]]) add('block', [x, 1, z], { scale: [sx, 1.5, sz], props: { color: '#8a93a6', pattern: 'stone' } });
  for (const [x, z] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) add('tower', [x, 1, z]);
  add('start', [0, 1, -24]);
  add('checkpoint', [0, 1, -20]);
  // the director: centre-south, zone start when the hero walks up
  add('wave_director', [0, 1, -14], { props: { preset: 'boss_rush', startOn: 'zone', startRadius: 6, tag: 'rush', reward: 'heart', bossIntros: true, title: 'Boss Rush!', clearChannel: 'H', timeout: 0 } });
  // spawn points: boss pad at the far side + 3 flank pads
  add('wave_spawn_point', [0, 1, 14], { props: { tag: 'rush', boss: true } });
  // W7: a shallow lagoon at the far end (wading depth) with its own boss pad: sea bosses such as the Maelstrom Kraken
  // rise from it (waves.js sends sea-tagged bosses to spawn points standing in water; land bosses keep the dry pad)
  add('water', [0, 1, 22], { scale: [4.5, 0.7, 3] });
  for (const [x, z, sx, sz] of [[0, 15.2, 9.2, 0.2], [-9.1, 21, 0.2, 6], [9.1, 21, 0.2, 6]]) add('block', [x, 1, z], { scale: [sx, 0.3, sz], props: { color: '#d9c38a', pattern: 'stone' } });
  add('wave_spawn_point', [0, 1, 22], { props: { tag: 'rush', boss: true } });
  add('wave_spawn_point', [-14, 1, 6], { props: { tag: 'rush' } });
  add('wave_spawn_point', [14, 1, 6], { props: { tag: 'rush' } });
  // scoreboard: bosses beaten
  add('logic_display', [-15, 1, -16], { yaw: 118, props: { source: 'defeated', label: 'FOES DOWN', digits: 2 } });
  add('logic_display', [15, 1, -16], { yaw: -118, props: { source: 'time', label: 'TIME', digits: 4 } });
  // intro cutscene: sweep across the arena at level start
  add('cutscene_trigger', [0, 1, -24], { props: { group: 'intro', trigger: 'start', delay: 0.2, title: 'Boss Rush', subtitle: `${bossRushWaves().length} bosses. One hero.`, lockControls: true } });
  add('camera_mark', [-26, 1, 26], { yaw: 135, props: { group: 'intro', order: 1, dur: 0, hold: 1.4, ease: 'cut', height: 9, pitch: -18, lookDist: 30, fov: 60 } });
  add('camera_mark', [26, 1, 26], { yaw: 225, props: { group: 'intro', order: 2, dur: 2.2, hold: 0.4, ease: 'inOut', height: 7, pitch: -16, lookDist: 30, fov: 55, caption: 'Every mini-boss and boss in the Toybox awaits...' } });
  add('camera_mark', [0, 1, -30], { yaw: 0, props: { group: 'intro', order: 3, dur: 1.8, hold: 0.6, ease: 'out', height: 3.5, pitch: -6, lookDist: 12, fov: 55, lookAt: 'player', caption: 'Walk up to the gong to begin.' } });
  // victory: when the gauntlet is cleared (channel H) a goal star rises in the middle + fanfare
  add('logic_spawner', [0, 1, 0], { props: { channel: 'H', spawnType: 'goal_star', count: 1, maxAlive: 1, spread: 0 } });
  add('logic_buzzer', [0, 1, -10], { props: { channel: 'H', sound: 'fanfare' } });
  add('logic_bulb', [-3, 1, -12], { props: { channel: 'H', blink: true } }); add('logic_bulb', [3, 1, -12], { props: { channel: 'H', blink: true } });
  // a mutator dice for brave players (roll on hit, max 2 rolls)
  add('mutator_dice', [10, 1, -22], { props: { mode: 'roll_hit', maxRolls: 2 } });
  // supplies
  for (const x of [-4, 4]) add('heart', [x, 1.5, -20]);
  add('coin_ring', [0, 1.5, -6]);
  return {
    version: 1, name: 'Boss Rush', settings: { sky: 'sunset', killY: -20, timeLimit: 0, gravity: 1, startGear: ['base_wooden_sword'], startSpells: [], objectives: [{ type: 'collect', tag: 'wave', count: bossRushWaves().length, label: `Beat all ${bossRushWaves().length} boss waves` }], objectiveMode: 'all' },
    parts: P,
  };
}
// plain level JSON (a few dozen small objects; cheap). getBossRush() returns a fresh copy.
export const bossRush = buildBossRush();
export const getBossRush = () => structuredClone(bossRush);

export default DEFS;
