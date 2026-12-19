// W5a-INFRA (V3_WAVE5 1.3): LevelBuilder, the builder every built-in game level is written with (chunk games.js).
// Lifted from the private class of src/editor/game/templates.js (which now imports it) and extended. Every helper emits exactly what the
// matching editor tool writes (same prop names, '$' keys, ext layout: dev/qa/g_builder.mjs checks each one), so a built-in level is
// plain level JSON a maker could have made. Pure: no engine imports, no randomness (pass a seed to rng()).
//
// const L = new LevelBuilder(name, settings?)          settings merge over { sky: 'day', killY: -30, timeLimit: 0 }
//   add(type, pos, { yaw, scale, rot, props, group, pid, hidden, tags, motion, ai, id }) -> part   (pos rounded to 1 cm; ids p1, p2, ...)
//   block(type, x, z, top, w = 2, d = w, h = 1, o?) -> part   w and d are scale factors (2 m base for block / grass_block), h is metres. A block whose TOP is at `top` (blocks: 1 m tall, bottom-centre origin)
//   ramp(type, x, z, y, { yaw, scale, props })     -> part
//   coinArc(x0, z0, y0, x1, z1, y1, n = 3, pidBase?) -> parts   coins in a hop arc across a gap ($pid = pidBase + i when given)
//   row(type, from[x,y,z], to[x,y,z], n, o?) -> parts            n parts evenly from..to (inclusive)
//   ring(type, center[x,y,z], r, n, o?) -> parts                 n parts on a horizontal circle, facing outwards
//   grid(type, origin[x,y,z], nx, nz, step, o?) -> parts
//   path(name, pts, { closed, curve, radius, nodes, sharp, at, rider, riders, speed, lift }) -> path_track part (shape 'custom', $path;
//                                   pts in world metres; the part sits at `at` (default: the first point), $path.pts are local to it)
//   motion(part, spec) -> part      sets part.props.$motion (spec as the Motion panel writes it; `track: '<path name>'` to ride a path)
//   group(name, parts) -> parts     adds `name` to each part's $group (string when one, array when several)
//   rule(when, then, { name, id, color, if, any, else, once, eachOnce, enabled }) -> rule   appended to ext.rules (then: action | list);
//                                   once defaults by trigger (vocab defaultOnce), colour = the least used rule colour, as the Rules panel
//   zone(name, pos, size[w,h,d], props?) -> trigger_zone part   (scale = size / def size)
//   cam(pos, size[w,h,d], props?) -> cam_volume part
//   sign(text, pos, { yaw, props }) -> signpost part             text may use {action} glyph tokens
//   note(text, at[x,y,z], { title, id }) -> note                 maker note (ext.editor.notes, I10)
//   npc(type, pos, dialogueName, o?) -> part                     an NPC part whose `dialogue` prop names ext.dialogues[dialogueName]
//   dialogue(name, tree) -> tree                                 ext.dialogues[name] (story.js builds trees from script text)
//   door(target, pos, { yaw, color, entrance, label }) -> progress_door   target: a level id of the game; entrance: an entry_point name there
//   entrance(name, pos, { yaw }) -> entry_point part
//   star(pid, label, pos, o?) -> bonus_star part                 $pid is an authored name (never an index)
//   checkpoint(pos, o?) -> checkpoint part
//   start(pos, { yaw }) / goal(pos, { type = 'goal_star' })
//   ext() -> level.ext (created on demand, v:3 layout);  setExt(key, value);  vars(obj)
//   level(extra?) -> level JSON { version: 1, name, settings, parts, ext? }
// rng(seed) -> () => 0..1 (Mulberry32);  hashStr(s) -> uint32
import { defaultOnce } from '../../logic/vocab.js';
import { LEVEL_EXT_VERSION, LEVEL_EXT_KEYS, LEVEL_EXT_ARRAYS } from '../../core/constants.js';
export function rng(seed = 1) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
// = src/editor/rulesView.js RULE_COLOURS / pickColour (the editor module cannot be imported here)
export const RULE_COLOURS = ['#ff5d73', '#3f9dff', '#2fbf71', '#a46bff', '#ff8a2a', '#16b8c4', '#ff6fcf', '#8a9a1c', '#e0a300', '#5b6cff'];
export function pickColour(rules) {
  const used = new Map(RULE_COLOURS.map((c) => [c, 0]));
  for (const r of rules || []) if (used.has(r?.color)) used.set(r.color, used.get(r.color) + 1);
  let best = RULE_COLOURS[0], n = Infinity; for (const [c, k] of used) if (k < n) { n = k; best = c; }
  return best;
}
// def sizes of the volume parts (trigger_zone, cam_volume) so `size` in metres becomes a scale; kept in sync by g_builder.mjs
export const VOLUME_SIZE = { trigger_zone: [4, 3, 4], cam_volume: [8, 4, 8] };

export class LevelBuilder {
  constructor(name, settings = {}) { this.name = name; this.settings = { sky: 'day', killY: -30, timeLimit: 0, ...settings }; this.parts = []; this.n = 0; this._ext = null; this._rn = 0; }
  add(type, pos, o = {}) {
    const p = { id: o.id || 'p' + ++this.n, type, pos: pos.map(r2), rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props ? { ...o.props } : {} };
    if (o.pid != null) p.props.$pid = String(o.pid);
    if (o.hidden) p.props.$hidden = true;
    if (o.tags) p.props.$tags = [...o.tags];
    if (o.motion) p.props.$motion = { ...o.motion };
    if (o.ai) p.props.$ai = { ...o.ai };
    this.parts.push(p); if (o.group) this.group(o.group, [p]);
    return p;
  }
  block(type, x, z, top, w = 2, d = w, hgt = 1, o = {}) { return this.add(type, [x, top - hgt, z], { ...o, scale: [w, hgt, d] }); }
  ramp(type, x, z, y, o = {}) { return this.add(type, [x, y, z], o); }
  coinArc(x0, z0, y0, x1, z1, y1, n = 3, pidBase = null) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / (n + 1); const lift = Math.sin(t * Math.PI) * 1.4;
      out.push(this.add('coin', [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 1.1 + lift, z0 + (z1 - z0) * t], pidBase ? { props: { $pid: pidBase + i } } : {}));
    }
    return out;
  }
  row(type, a, b, n, o = {}) { const out = []; for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : i / (n - 1); out.push(this.add(type, [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t), o)); } return out; }
  ring(type, c, r, n, o = {}) { const out = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; out.push(this.add(type, [c[0] + Math.sin(t) * r, c[1], c[2] + Math.cos(t) * r], { ...o, yaw: r2((t * 180) / Math.PI) })); } return out; }
  grid(type, c, nx, nz, step, o = {}) { const out = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push(this.add(type, [c[0] + i * step, c[1], c[2] + j * step], o)); return out; }
  path(name, pts, o = {}) {
    // = the Motion tool's free-standing track (src/editor/tools/motionTool.js finishDraw): origin = first point, local points, riders 0
    const at = o.at || pts[0]; const closed = !!o.closed; const curve = o.curve || 'smooth';
    const props = { name, shape: 'custom', closed, curve, radius: o.radius ?? 1.5, riders: 0, rider: '', mode: closed ? 'loop' : 'pingpong',
      $path: { pts: pts.map((q) => [r3(q[0] - at[0]), r3(q[1] - at[1]), r3(q[2] - at[2])]), closed, curve } };
    if (o.nodes) props.$path.nodes = o.nodes; if (o.sharp) props.$path.sharp = [...o.sharp];
    if (o.rider) { props.rider = o.rider; props.riders = o.riders ?? 4; }
    if (o.speed != null) props.speed = o.speed; if (o.lift != null) props.lift = o.lift;
    return this.add('path_track', at.map(r3), { props });
  }
  motion(part, spec) { part.props.$motion = { ...spec }; return part; }
  group(name, parts) {
    for (const p of parts) {
      const g = p.props.$group; const cur = Array.isArray(g) ? g : g == null || g === '' ? [] : [g];
      if (!cur.includes(name)) { const nx = [...cur, name]; p.props.$group = nx.length === 1 ? nx[0] : nx; }
    }
    return parts;
  }
  ext() {
    // = LevelStore ensureExt / store.getExt() (what every editor ext edit starts from)
    if (!this._ext) { this._ext = { v: LEVEL_EXT_VERSION }; for (const k of LEVEL_EXT_KEYS) this._ext[k] = LEVEL_EXT_ARRAYS.includes(k) ? [] : {}; }
    return this._ext;
  }
  setExt(key, value) { this.ext()[key] = value; return value; }
  vars(o) { Object.assign(this.ext().vars, o); return this.ext().vars; }
  rule(when, then, o = {}) {
    // = the Rules panel's new rule (src/editor/panels/rulesPanel.js newRule): { id: 'r<n>', name, color (least used), when, then, once }
    const rules = this.ext().rules; let m = 0; for (const r of rules) { const k = /^r(\d+)/.exec(String(r.id)); if (k) m = Math.max(m, +k[1]); }
    const r = { id: o.id || 'r' + (m + 1), name: o.name || '', color: o.color || pickColour(rules), when: { ...when }, then: (then == null ? [] : Array.isArray(then) ? then : [then]).map((a) => ({ ...a })), once: o.once != null ? !!o.once : defaultOnce(when.on) };
    if (o.if) r.if = o.if; if (o.any) r.any = true; if (o.else) r.else = o.else; if (o.eachOnce) { r.eachOnce = true; if (o.once == null) r.once = false; }
    if (o.enabled === false) r.enabled = false;
    rules.push(r); return r;
  }
  zone(name, pos, size = VOLUME_SIZE.trigger_zone, props = {}) { const d = VOLUME_SIZE.trigger_zone; return this.add('trigger_zone', pos, { scale: size.map((s, i) => r2(s / d[i])), props: { name, ...props } }); }
  cam(pos, size = VOLUME_SIZE.cam_volume, props = {}) { const d = VOLUME_SIZE.cam_volume; return this.add('cam_volume', pos, { scale: size.map((s, i) => r2(s / d[i])), props: { ...props } }); }
  sign(text, pos, o = {}) { return this.add('signpost', pos, { yaw: o.yaw || 0, props: { ...(o.props || {}), text } }); }
  note(text, at, o = {}) {
    const ed = this.ext().editor || (this.ext().editor = {}); const notes = ed.notes || (ed.notes = []);
    const n = { id: o.id || 'n' + (notes.length + 1), at: at.map(r2), text }; if (o.title) n.title = o.title; notes.push(n); return n;
  }
  dialogue(name, tree) { this.ext().dialogues[name] = tree; return tree; }
  npc(type, pos, dialogueName, o = {}) { return this.add(type, pos, { ...o, props: { ...(o.props || {}), dialogue: dialogueName } }); }
  door(target, pos, o = {}) {
    const props = { target }; if (o.entrance) props.entrance = o.entrance; if (o.label) props.label = o.label; if (o.color != null) props.color = o.color;
    return this.add('progress_door', pos, { yaw: o.yaw || 0, props: { ...props, ...(o.props || {}) } });
  }
  entrance(name, pos, o = {}) { return this.add('entry_point', pos, { yaw: o.yaw || 0, props: { name } }); }
  star(pid, label, pos, o = {}) { return this.add('bonus_star', pos, { ...o, props: { ...(o.props || {}), $pid: String(pid), label: label || '' } }); }
  checkpoint(pos, o = {}) { return this.add('checkpoint', pos, o); }
  start(pos, o = {}) { return this.add('start', pos, { yaw: o.yaw || 0 }); }
  goal(pos, o = {}) { return this.add(o.type || 'goal_star', pos, { yaw: o.yaw || 0, props: o.props }); }
  level(extra = {}) { const l = { version: 1, name: this.name, settings: this.settings, parts: this.parts }; if (this._ext) l.ext = this._ext; return { ...l, ...extra }; }
}
