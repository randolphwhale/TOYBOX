import { questRows } from '../../game/QuestIndex.js';
// V2-09 Story: the dialogue editor (editor_ux.md 13). Registers two panels through src/editor/panels/registry.js:
//   'talk'     (right dock, "Talk"): with a townsfolk selected, its conversation written like a chat right there (one-line NPC in
//              3 actions: select, Talk, type); with nothing selected, the Story overview (every dialogue and cutscene, who uses them).
//   'dialogue' (float, "Dialogue"): the big editor: dialogue list, Script view (bubbles, choices as chips, conditions and effects as
//              coloured tokens, branches), Tree view (auto-laid-out graph, drag a choice's dot onto a branch to rewire, orphans and dead
//              ends flagged) and Try it (plays the talk with portraits, debug toggles for every condition, an effect log).
// Data: level.ext.dialogues[name] = {nodes, start, layout} (systems/npc.js "dialogue trees"); NPC part prop `dialogue` = name.
// The editor works on a branch model and compiles it to nodes on every edit: scriptFromTree(tree) / treeFromScript(script).
// Undo: every edit is one history step (typing bursts merge: committed after a pause or on blur), ext and NPC props together.
// Keys (Script view): Enter new line / choice below · Tab at the start of a line makes it a choice (Shift+Tab back) · Backspace on an
// empty row deletes it · '/' in an empty row: effect menu · '[' in an empty row: condition menu · '{' insert menu (hero name,
// counter, item count, text effects) · Up / Down at the ends move between rows · Ctrl+Enter Try it.
// API: openDialogueEditor(ed, name?, {tab:'script'|'tree'|'try'}), listDialogues(level), scriptFromTree, treeFromScript,
//   uniqueName(map, base), speakersOf(ed).
import { registerPanel } from '../panels/registry.js';
import { registerSelectionAction } from '../tools/registry.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';
const ico = (n, s = 14) => h('span', { class: 'dg-ico', html: icon(n, s) });
import { PatchParts, xform } from '../History.js';
import { normalizeDialogue, createTalk, formatLine, talkConditions, describeTalkCond, describeTalkAction, legacyToTree, EMOTE_KINDS } from '../../systems/npc.js';
import { portraitURL } from '../../ui/hud/dialogue.js';

// ------------------------------------------------------------------ model: tree <-> script (branches)
export const END = '$end';
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const condList = (c) => (c == null ? [] : Array.isArray(c) ? c.filter(isObj) : isObj(c) ? (Array.isArray(c.all) ? c.all : [c]) : []);
const legacyChoiceDo = (c) => { const out = arr(c.do).filter(isObj).map((a) => ({ ...a })); if (c.ch === 'shop') out.push({ do: 'shop' }); else if (c.ch) out.push({ do: 'setChannel', channel: c.ch }); for (const s of arr(c.set)) if (isObj(s)) { if (s.flag != null) out.push({ do: 'setGameFlag', flag: s.flag }); else if (s.var != null && s.add != null) out.push({ do: 'addVar', var: s.var, value: +s.add || 0 }); else if (s.var != null) out.push({ do: 'setVar', var: s.var, value: +s.value || 0 }); else if (s.quest != null) out.push({ do: 'quest', value: s.quest }); else if (s.channel != null) out.push({ do: 'setChannel', channel: s.channel }); else if (s.do) out.push({ ...s }); } return out; };

export function scriptFromTree(tree) {
  const raw = isObj(tree) && Array.isArray(tree.nodes) ? tree.nodes.filter(isObj) : (normalizeDialogue(tree)?.nodes || []);
  const nodes = raw.map((n, i) => ({ ...n, id: n.id != null && n.id !== '' ? String(n.id) : 'n' + (i + 1), choices: arr(n.choices).filter(isObj) }));
  if (!nodes.length) return { branches: [{ name: 'start', rows: [], next: END }], layout: {} };
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const falls = (n) => !n.choices.length && n.goto == null && !n.end;
  const heads = new Set([0]);
  const startId = isObj(tree) && tree.start != null && idx.has(String(tree.start)) ? String(tree.start) : nodes[0].id;
  heads.add(idx.get(startId));
  const mark = (g) => { if (g != null && idx.has(String(g))) heads.add(idx.get(String(g))); };
  nodes.forEach((n, i) => { mark(n.goto); mark(n.else); n.choices.forEach((c) => mark(c.goto)); if (i > 0 && !falls(nodes[i - 1])) heads.add(i); });
  // replies of legacy choices become little branches of their own
  const extra = [];
  const branches = [];
  const order = [...heads].sort((a, b) => a - b);
  for (let hi = 0; hi < order.length; hi++) {
    const a = order[hi], b = hi + 1 < order.length ? order[hi + 1] : nodes.length;
    const rows = [];
    for (let i = a; i < b; i++) {
      const n = nodes[i];
      if (String(n.say ?? n.text ?? '') !== '' || !n.choices.length) rows.push({ kind: 'line', who: n.who || '', say: String(n.say ?? n.text ?? ''), emote: n.emote || '', do: arr(n.do).filter(isObj).map((x) => ({ ...x })), if: condList(n.if) });
      for (const c of n.choices) {
        let goto = c.goto != null ? String(c.goto) : '';
        if (c.reply) { const rn = 'reply ' + (extra.length + 1); extra.push({ name: rn, rows: [{ kind: 'line', who: '', say: String(c.reply), emote: '', do: [], if: [] }], next: goto || (i + 1 < nodes.length ? nodes[i + 1].id : END) }); goto = rn; }
        else if (!goto) goto = i + 1 < nodes.length ? (i + 1 < b ? '' : nodes[i + 1].id) : END;
        else if (idx.get(goto) === i + 1 && i + 1 < b) goto = '';
        rows.push({ kind: 'choice', label: String(c.label ?? 'OK'), goto, if: condList(c.if), do: legacyChoiceDo(c) });
      }
    }
    const last = nodes[b - 1];
    let next = END;
    if (last.end) next = END; else if (last.choices.length) next = END; else if (last.goto != null) next = String(last.goto) === 'end' ? END : String(last.goto); else if (b < nodes.length) next = nodes[b].id;
    branches.push({ name: nodes[a].id, rows, next });
  }
  // the start branch first
  const si = branches.findIndex((br) => br.name === startId); if (si > 0) branches.unshift(branches.splice(si, 1)[0]);
  branches.push(...extra);
  return { branches, layout: isObj(tree?.layout) ? { ...tree.layout } : {} };
}
export function treeFromScript(script) {
  const nodes = []; const brs = script.branches || [];
  for (const br of brs) {
    const rows = br.rows || []; const lineIdx = []; let cur = null;
    const startN = nodes.length;
    rows.forEach((r) => {
      if (r.kind === 'choice') { if (!cur) { cur = { id: '', say: '', choices: [] }; nodes.push(cur); lineIdx.push(cur); } cur.choices.push(r); }
      else { cur = { id: '', who: r.who || undefined, say: r.say || '', emote: r.emote || undefined, do: r.do?.length ? clone(r.do) : undefined, if: r.if?.length ? clone(r.if.length === 1 ? r.if[0] : r.if) : undefined, choices: [] }; nodes.push(cur); lineIdx.push(cur); }
    });
    if (!lineIdx.length) { cur = { id: '', say: '', choices: [] }; nodes.push(cur); lineIdx.push(cur); }
    lineIdx.forEach((n, k) => { n.id = k === 0 ? br.name : `${br.name}.${k + 1}`; });
    lineIdx.forEach((n, k) => {
      const nextLine = lineIdx[k + 1];
      const after = nextLine ? nextLine.id : (br.next || END);
      if (n.choices.length) {
        n.choices = n.choices.map((c) => { const o = { label: c.label || '…', goto: c.goto || after }; if (c.if?.length) o.if = clone(c.if.length === 1 ? c.if[0] : c.if); if (c.do?.length) o.do = clone(c.do); return o; });
      } else { delete n.choices; if (!nextLine) n.goto = br.next || END; }
      if (!n.say) delete n.say;
      for (const k2 of Object.keys(n)) if (n[k2] === undefined) delete n[k2];
    });
    if (nodes.length === startN) nodes.push({ id: br.name, goto: br.next || END });
  }
  const out = { nodes, start: brs[0]?.name || nodes[0]?.id };
  if (script.layout && Object.keys(script.layout).length) out.layout = clone(script.layout);
  return out;
}
export function uniqueName(map, base) { let n = String(base || 'Talk').trim() || 'Talk', k = 1, s = n; while (map && Object.prototype.hasOwnProperty.call(map, s)) s = `${n} ${++k}`; return s; }
export function listDialogues(level) { return Object.keys(level?.ext?.dialogues || {}); }
const lineCount = (tree) => (Array.isArray(tree?.nodes) ? tree.nodes.filter((n) => n && (n.say || n.text)).length : typeof tree === 'string' ? tree.split('|').length : 0);

// ------------------------------------------------------------------ undo commands (History accepts any {label, do(store), undo(store)})
class SetExtEntries {
  constructor(key, before, after, label) { this.key = key; this.before = clone(before); this.after = clone(after); this.label = label; }
  apply(store, m) { const ext = store.getExt(); const map = { ...(ext[this.key] || {}) }; for (const [k, v] of Object.entries(m)) { if (v === undefined || v === null) delete map[k]; else map[k] = clone(v); } store.setExt({ [this.key]: map }); }
  do(store) { this.apply(store, this.after); }
  undo(store) { this.apply(store, this.before); }
}
class Batch { constructor(cmds, label) { this.cmds = cmds; this.label = label; } do(s) { for (const c of this.cmds) c.do(s); } undo(s) { for (const c of [...this.cmds].reverse()) c.undo(s); } }
export { SetExtEntries, Batch };
export function ensureStoryCss() { ensureCss(); }

// ------------------------------------------------------------------ speakers
const isNpcDef = (d) => !!d && (d.npc || (Array.isArray(d.tags) && d.tags.includes('townsfolk')));
export function speakersOf(ed) {
  const out = []; const seen = new Set();
  for (const p of ed.store.getLevel().parts || []) {
    const d = ed.def?.(p.type) || ed.registry?.getDef?.(p.type); if (!isNpcDef(d)) continue;
    const name = String(p.props?.name || d.label || p.type).trim(); if (seen.has(name.toLowerCase())) continue; seen.add(name.toLowerCase());
    out.push({ name, def: d, part: p, color: 0x4d8dff });
  }
  return out;
}
const hexc = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
function speakerFace(sp, size = 28) {
  const url = sp?.def ? portraitURL(sp.def, sp.part) : '';
  const el = h('span', { class: 'dg-face', style: { width: size + 'px', height: size + 'px', '--fc': sp?.hero ? '#ff8a3d' : sp?.voice ? '#8a6bff' : '#4d8dff' } });
  if (url) el.append(h('img', { src: url, alt: '' })); else el.append(h('b', {}, sp?.hero ? '★' : String(sp?.name || '?').charAt(0).toUpperCase()));
  return el;
}

// ------------------------------------------------------------------ styles
const CSS = `
.dg{font:600 13px var(--font);color:var(--ink);display:flex;flex-direction:column;gap:8px;min-height:0}
.dg button{font-family:var(--font)}
.dg-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dg-bar select,.dg-bar input{height:30px;border-radius:10px;border:0;background:var(--soft);padding:0 10px;font:800 13px var(--font);color:var(--ink)}
.dg-btn{border:0;height:30px;padding:0 11px;border-radius:10px;background:var(--soft);color:var(--ink2);font:800 12.5px var(--font);cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.dg-btn:hover{background:#fff;color:var(--ink);box-shadow:0 0 0 2px var(--line) inset}
.dg-btn.pri{background:var(--blue);color:#fff}.dg-btn.pri:hover{background:var(--blue2);color:#fff}
.dg-btn.on{background:#e8f0ff;color:var(--blue);box-shadow:0 0 0 2px var(--blue) inset}
.dg-btn.dang:hover{color:#e0453a}
.dg-btn svg{width:15px;height:15px}.dg-ico{display:inline-flex;align-items:center;flex:none}
.dg-seg{display:inline-flex;background:var(--soft);border-radius:11px;padding:2px;gap:2px}.dg-seg .dg-btn{height:26px;background:transparent}.dg-seg .dg-btn.on{background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.08)}
.dg-sp{flex:1}
.dg-body{display:flex;gap:10px;min-height:0;flex:1}
.dg-list{width:150px;flex:none;display:flex;flex-direction:column;gap:3px;overflow:auto;max-height:62vh}
.dg-list button{border:0;text-align:left;padding:7px 9px;border-radius:10px;background:transparent;cursor:pointer;font:800 12.5px var(--font);color:var(--ink2);display:flex;flex-direction:column;gap:1px}
.dg-list button small{font:600 11px var(--font);color:var(--ink3)}
.dg-list button:hover{background:var(--soft)}.dg-list button.on{background:#e8f0ff;color:var(--blue)}
.dg-main{flex:1;min-width:0;overflow:auto;max-height:62vh;padding-right:4px}
.dg-compact .dg-main{max-height:none}
.dg-br{background:#fff;border-radius:14px;box-shadow:0 0 0 1.5px var(--line) inset;padding:8px 8px 6px;margin-bottom:8px}
.dg-br.orphan{box-shadow:0 0 0 2px #ffb4a8 inset}
.dg-brh{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.dg-brh .hash{font:900 14px var(--font);color:var(--blue)}
.dg-brh input{border:0;background:transparent;font:900 13px var(--font);color:var(--ink);width:150px;padding:2px 4px;border-radius:6px}
.dg-brh input:focus{background:var(--soft);outline:0}
.dg-brh .tag{font:800 10.5px var(--font);padding:1px 7px;border-radius:7px;background:var(--soft);color:var(--ink3)}
.dg-brh .tag.warn{background:#ffe6e1;color:#d4402f}
.dg-row{display:flex;align-items:flex-start;gap:6px;padding:3px 2px;border-radius:10px;position:relative}
.dg-row:focus-within{background:#f6f9ff}
.dg-row.choice{padding-left:30px}
.dg-row .arrow{position:absolute;left:10px;top:9px;color:var(--blue);font:900 13px var(--font)}
.dg-face{flex:none;border-radius:50%;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--fc) 35%,#fff),var(--fc));overflow:hidden;display:grid;place-items:center;position:relative;box-shadow:0 2px 0 rgba(0,0,0,.1)}
.dg-face img{width:118%;height:118%;object-fit:cover;margin-top:6%}
.dg-face b{color:#fff;font:900 13px var(--font)}
.dg-who{border:0;background:transparent;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:1px;width:46px;flex:none}
.dg-who small{font:800 9.5px/1.1 var(--font);color:var(--ink3);max-width:46px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-bub{flex:1;min-width:0;background:var(--soft);border-radius:4px 14px 14px 14px;padding:5px 8px;display:flex;flex-direction:column;gap:3px}
.dg-row.choice .dg-bub{background:#eef4ff;border-radius:14px;border:1.5px dashed #b9cdf7}
.dg-ta{border:0;background:transparent;resize:none;width:100%;font:700 13.5px/1.35 var(--font);color:var(--ink);padding:0;outline:0;min-height:19px;overflow:hidden}
.dg-ta::placeholder{color:var(--ink3);font-weight:600}
.dg-toks{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.dg-toks:empty{display:none}
.dg-tok{border:0;border-radius:8px;padding:2px 8px;font:800 11px var(--font);cursor:pointer;display:inline-flex;gap:4px;align-items:center}
.dg-tok.cond{background:#fff3c4;color:#8a6200}.dg-tok.act{background:#dff7e6;color:#1d7a3d}.dg-tok.go{background:#e3ecff;color:#2f5fcf}.dg-tok.emo{background:#ffe4f0;color:#b23a72}
.dg-tok.go.end{background:#eceef5;color:var(--ink2)}.dg-tok.go.bad{background:#ffe1dc;color:#d4402f}
.dg-tok:hover{filter:brightness(.96)}
.dg-tok i{font-style:normal;opacity:.6}
.dg-rowx{opacity:0;border:0;background:transparent;cursor:pointer;color:var(--ink3);font:900 14px var(--font);padding:4px;align-self:center}
.dg-row:hover .dg-rowx,.dg-row:focus-within .dg-rowx{opacity:1}
.dg-rowx:hover{color:#e0453a}
.dg-add{display:flex;gap:4px;margin-top:4px;padding-left:52px;align-items:center;flex-wrap:wrap}
.dg-add .dg-btn{height:24px;font-size:11.5px;padding:0 8px}
.dg-add .then{margin-left:auto;font:800 11px var(--font);color:var(--ink3);display:flex;align-items:center;gap:4px}
.dg-pop{position:fixed;z-index:60;background:#fff;border-radius:14px;box-shadow:0 10px 40px rgba(42,50,82,.25),0 0 0 1px rgba(0,0,0,.05);padding:8px;min-width:200px;max-width:300px;max-height:60vh;overflow:auto;font:700 13px var(--font);color:var(--ink)}
.dg-pop h4{margin:2px 4px 6px;font:900 11px var(--font);text-transform:uppercase;letter-spacing:.5px;color:var(--ink3)}
.dg-pop .it{display:flex;align-items:center;gap:8px;width:100%;border:0;background:transparent;text-align:left;padding:6px 8px;border-radius:9px;cursor:pointer;font:800 13px var(--font);color:var(--ink)}
.dg-pop .it:hover,.dg-pop .it.on{background:var(--soft)}
.dg-pop .it small{display:block;font:600 11px var(--font);color:var(--ink3)}
.dg-pop .frm{display:flex;flex-direction:column;gap:6px;padding:4px}
.dg-pop .frm label{display:flex;flex-direction:column;gap:2px;font:800 11px var(--font);color:var(--ink3)}
.dg-pop .frm input,.dg-pop .frm select{height:30px;border:0;border-radius:9px;background:var(--soft);padding:0 9px;font:800 13px var(--font);color:var(--ink)}
.dg-pop .row2{display:flex;gap:6px}.dg-pop .row2>*{flex:1}
.dg-empty{padding:18px;text-align:center;color:var(--ink3);font:700 13px var(--font)}
.dg-empty b{display:block;color:var(--ink);font:900 15px var(--font);margin-bottom:4px}
.dg-tree{position:relative;min-height:380px;background:radial-gradient(circle,#dfe5f3 1px,transparent 1px) 0 0/18px 18px;border-radius:12px;overflow:auto;max-height:62vh}
.dg-tree svg{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}
.dg-tn{position:absolute;width:200px;background:#fff;border-radius:12px;box-shadow:0 3px 0 rgba(0,0,0,.08),0 0 0 1.5px var(--line) inset;padding:7px 8px;cursor:grab;user-select:none}
.dg-tn.start{box-shadow:0 3px 0 rgba(0,0,0,.08),0 0 0 2px var(--blue) inset}
.dg-tn.orphan{box-shadow:0 3px 0 rgba(0,0,0,.08),0 0 0 2px #ff8c7a inset}
.dg-tn.drop{box-shadow:0 0 0 3px #34c768 inset}
.dg-tn h5{margin:0 0 4px;font:900 12.5px var(--font);color:var(--blue);display:flex;gap:4px;align-items:center}
.dg-tn h5 em{font:800 10px var(--font);font-style:normal;color:#d4402f;margin-left:auto}
.dg-tn p{margin:0 0 3px;font:600 11.5px/1.3 var(--font);color:var(--ink2);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.dg-tn .ch{position:relative;font:800 11px var(--font);color:#2f5fcf;background:#eef4ff;border-radius:7px;padding:3px 18px 3px 7px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dg-tn .port{position:absolute;right:3px;top:50%;width:11px;height:11px;margin-top:-5.5px;border-radius:50%;background:var(--blue);box-shadow:0 0 0 2px #fff;cursor:crosshair}
.dg-tn .ch.bad .port{background:#e0453a}
.dg-tn .nx{position:relative;font:800 10.5px var(--font);color:var(--ink3);margin-top:3px;padding-right:18px;text-align:right}
.dg-try{display:flex;gap:10px;min-height:340px}
.dg-try .stage{flex:1;background:linear-gradient(180deg,#bfe3ff,#e8f6ff);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:58vh}
.dg-try .msg{display:flex;gap:8px;align-items:flex-end;animation:dgIn .25s ease-out}
.dg-try .msg.hero{flex-direction:row-reverse}
.dg-try .msg .tx{background:#fff;border-radius:14px 14px 14px 4px;padding:7px 11px;font:700 13.5px/1.35 var(--font);box-shadow:0 2px 0 rgba(0,0,0,.08);max-width:78%}
.dg-try .msg.hero .tx{border-radius:14px 14px 4px 14px;background:#fff4e8}
.dg-try .msg .nm{display:block;font:900 11px var(--font);color:var(--nc,#4d8dff);margin-bottom:1px}
.dg-try .fxl{align-self:center;font:800 11px var(--font);color:#1d7a3d;background:#dff7e6cc;border-radius:8px;padding:2px 9px}
.dg-try .chs{display:flex;flex-direction:column;gap:5px;align-items:flex-end}
.dg-try .chs button{border:0;border-radius:12px;background:var(--blue);color:#fff;font:800 13px var(--font);padding:7px 13px;cursor:pointer;box-shadow:0 2px 0 rgba(0,0,0,.15)}
.dg-try .chs button:hover{background:var(--blue2)}
.dg-try .endl{align-self:center;font:900 12px var(--font);color:var(--ink3);padding:6px}
.dg-try .side{width:210px;flex:none;display:flex;flex-direction:column;gap:6px;overflow:auto;max-height:58vh}
.dg-try .side h4{margin:4px 0 0;font:900 11px var(--font);text-transform:uppercase;letter-spacing:.5px;color:var(--ink3)}
.dg-try .tg{display:flex;gap:6px;align-items:center;font:700 12px var(--font);padding:5px 7px;border-radius:9px;background:var(--soft);cursor:pointer}
.dg-try .tg input{accent-color:var(--blue)}
.dg-ov{display:flex;flex-direction:column;gap:6px}
.dg-ov h4{margin:6px 0 2px;font:900 11px var(--font);text-transform:uppercase;letter-spacing:.5px;color:var(--ink3);display:flex;align-items:center;gap:6px}
.dg-ov h4 .dg-btn{margin-left:auto;height:24px;font-size:11px;text-transform:none;letter-spacing:0}
.dg-ov .it{display:flex;align-items:center;gap:8px;border:0;background:var(--soft);border-radius:11px;padding:7px 9px;cursor:pointer;text-align:left;font:800 12.5px var(--font);color:var(--ink)}
.dg-ov .it:hover{background:#e8f0ff}
.dg-ov .it small{display:block;font:600 11px var(--font);color:var(--ink3)}
.dg-npc{display:flex;align-items:center;gap:9px;padding:2px 2px 4px}
.dg-npc b{font:900 15px var(--font)}
.dg-npc small{display:block;font:700 11.5px var(--font);color:var(--ink3)}
.dg-hint{font:600 11.5px/1.35 var(--font);color:var(--ink3);padding:2px 4px}
.dg-hint kbd{font:800 10.5px var(--font);background:var(--soft);border-radius:5px;padding:0 5px;color:var(--ink2)}
@keyframes dgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
`;
function ensureCss() { if (typeof document === 'undefined' || document.getElementById('dg-css')) return; const s = document.createElement('style'); s.id = 'dg-css'; s.textContent = CSS; document.head.appendChild(s); }

// ------------------------------------------------------------------ popover
let popEl = null, popOff = null;
export function closePop() { if (popEl) { popEl.remove(); popEl = null; } if (popOff) { popOff(); popOff = null; } }
export function openPop(anchor, build) {
  closePop(); ensureCss();
  const el = h('div', { class: 'dg-pop', onpointerdown: (e) => e.stopPropagation() });
  popEl = el; document.body.append(el);
  build(el, closePop);
  const r = anchor.getBoundingClientRect(), W = el.offsetWidth, H = el.offsetHeight;
  let x = r.left, y = r.bottom + 6; if (x + W > innerWidth - 8) x = innerWidth - W - 8; if (y + H > innerHeight - 8) y = Math.max(8, r.top - H - 6);
  el.style.left = Math.max(8, x) + 'px'; el.style.top = y + 'px';
  const away = (e) => { if (popEl && !popEl.contains(e.target) && !anchor.contains(e.target)) closePop(); };
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closePop(); } };
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); }, 0);
  popOff = () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); };
  const first = el.querySelector('input,select'); if (first) setTimeout(() => first.focus(), 0);
  return el;
}
// a small form inside a popover: fields [{key, label, kind:'text'|'number'|'select', options, value, list}] -> onDone(values)
export function popForm(el, title, fields, onDone, close) {
  el.append(h('h4', {}, title));
  const frm = h('div', { class: 'frm' }); const inputs = {};
  for (const f of fields) {
    let inp;
    if (f.kind === 'select') inp = h('select', {}, (f.options || []).map(([v, l]) => h('option', { value: v, selected: String(v) === String(f.value ?? '') }, l)));
    else { inp = h('input', { type: f.kind === 'number' ? 'number' : 'text', value: f.value ?? '', placeholder: f.placeholder || '', list: f.list ? 'dg-dl-' + f.key : null, step: f.step || null }); if (f.list) frm.append(h('datalist', { id: 'dg-dl-' + f.key }, f.list.map((v) => h('option', { value: v })))); }
    inputs[f.key] = inp; frm.append(h('label', {}, f.label, inp));
  }
  const done = () => { const v = {}; for (const f of fields) { const x = inputs[f.key].value; v[f.key] = f.kind === 'number' ? +x || 0 : x; } close(); onDone(v); };
  frm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } });
  frm.append(h('button', { class: 'dg-btn pri', onclick: done }, 'Done'));
  el.append(frm);
}

// ------------------------------------------------------------------ vocabularies for menus
function levelQuests(ed) { const ob = ed.store.getLevel().settings?.objectives || []; return [...new Set(ob.map((o) => o?.group).filter(Boolean))]; }
// Qualify new dialogue targets. Old unqualified names keep RPG-first lookup.
export function dialogueQuests(ed) {
  const board = globalThis.window?.__tbGameBoard;
  const game = board?.editingLevel?.() ? board.currentGame() : null;
  const rows = levelQuests(ed).map(id => ({ id, scope: 'level', label: 'Level goals · ' + id }));
  const rpg = new Map();
  for (const [source, where] of [[game?.story?.quests, 'Campaign'], [ed.store.getExt().rpg?.quests, 'Level']]) {
    for (const q of questRows(source)) rpg.set(q.id, { id: q.id, scope: 'rpg', label: where + ' RPG · ' + (q.name || q.id) + ' (' + q.id + ')' });
  }
  return [...rows, ...rpg.values()];
}
function questForm(ed, v, condition, el, onDone, close) {
  const key = condition ? 'quest' : 'value', rows = dialogueQuests(ed);
  if (v[key] && !rows.some(x => x.id === v[key] && x.scope === v.questScope))
    rows.unshift({ id: v[key], scope: v.questScope, label: (v.questScope ? 'Missing ' + v.questScope : 'Original lookup') + ' · ' + v[key] });
  const fields = rows.length ? [{ key, label: 'Quest', kind: 'select', options: rows.map((q,i) => [String(i),q.label]),
    value: String(Math.max(0,rows.findIndex(x => x.id === v[key] && x.scope === v.questScope))) }] :
    [{ key, label: 'Quest name or ID', value: v[key] || '' }, { key:'questScope', label:'From', kind:'select', options:[['level','Level goals'],['rpg','RPG quests']] }];
  if (condition) fields.push({ key:'state', label:'Is', kind:'select', options:[['none','not started'],['active','under way'],['done','done'],['started','started or done']], value:v.state || 'active' });
  return popForm(el, condition ? 'Quest state' : 'Start a quest', fields, x => {
    const target = rows.length ? rows[+x[key]] : { id:x[key], scope:x.questScope };
    if (target?.id) onDone({ ...(condition ? {quest:target.id,state:x.state} : {do:'quest',value:target.id}), ...(target.scope ? {questScope:target.scope} : {}) });
  }, close);
}
const ITEMS = ['coin', 'star', 'key', 'heart', 'spark'];
const ACTION_MENU = [
  ['give', 'Give', 'an item, coins, a star…'], ['take', 'Take', 'an item from the hero'], ['setGameFlag', 'Remember', 'set a flag ("helped Mossby")'],
  ['forget', 'Forget', 'clear a flag'], ['addVar', 'Change a counter', 'add to (or take from) a rule counter'], ['setVar', 'Set a counter', 'to a number'],
  ['quest', 'Start a quest', 'level goals or an RPG quest'], ['shop', 'Open the shop', "the speaker's vendor stall"], ['startBattle', 'Start a battle', 'with the speaker'],
  ['playCutscene', 'Play a cutscene', 'after the talk'], ['setChannel', 'Switch a channel on', 'doors, platforms…'], ['pulse', 'Pulse a channel', 'a short signal'],
  ['heal', 'Heal the hero', ''], ['win', 'Win the level', 'after the talk'], ['end', 'End the talk', 'right here'],
];
const COND_MENU = [['item', 'Has an item', 'e.g. 6 acorns'], ['flag', 'Remembers', 'a flag is set'], ['noflag', "Hasn't done", 'a flag is not set'], ['var', 'Counter compare', 'e.g. lanterns ≥ 3'],
  ['first', 'First time talking', ''], ['notfirst', 'Talked before', ''], ['quest', 'Quest state', 'not started / active / done'], ['channel', 'Channel is on', '']];
const EMOTES = ['', 'happy', 'worried', 'angry', 'surprised', 'sad', 'love', 'music'];
const EMO_ICON = { happy: '♥', worried: '?', angry: '#!', surprised: '!', sad: '…', love: '❤', music: '♪' };

function actionForm(ed, verb, a, onDone, el, close) {
  const cuts = Object.keys(ed.store.getExt().cutscenes || {});
  const v = a || {};
  switch (verb) {
    case 'give': case 'take': return popForm(el, verb === 'give' ? 'Give' : 'Take', [{ key: 'value', label: 'Item', value: v.value ?? 'coin', list: ITEMS }, { key: 'n', label: 'How many', kind: 'number', value: v.n ?? 1 }], (x) => onDone({ do: verb, value: x.value || 'coin', ...(x.n > 1 ? { n: x.n } : {}) }), close);
    case 'setGameFlag': case 'forget': return popForm(el, verb === 'forget' ? 'Forget' : 'Remember', [{ key: 'flag', label: 'Flag name', value: v.flag ?? '', placeholder: 'e.g. helped Mossby' }], (x) => x.flag && onDone({ do: 'setGameFlag', flag: x.flag, ...(verb === 'forget' ? { value: false } : {}) }), close);
    case 'addVar': return popForm(el, 'Change a counter', [{ key: 'var', label: 'Counter', value: v.var ?? '', list: Object.keys(ed.store.getExt().vars || {}) }, { key: 'value', label: 'Add (negative takes)', kind: 'number', value: v.value ?? 1 }], (x) => x.var && onDone({ do: 'addVar', var: x.var, value: x.value }), close);
    case 'setVar': return popForm(el, 'Set a counter', [{ key: 'var', label: 'Counter', value: v.var ?? '', list: Object.keys(ed.store.getExt().vars || {}) }, { key: 'value', label: 'To', kind: 'number', value: v.value ?? 0 }], (x) => x.var && onDone({ do: 'setVar', var: x.var, value: x.value }), close);
    case 'quest': return questForm(ed, v, false, el, onDone, close);
    case 'playCutscene': return popForm(el, 'Play a cutscene', [cuts.length ? { key: 'value', label: 'Cutscene', kind: 'select', options: cuts.map((c) => [c, c]), value: v.value } : { key: 'value', label: 'Cutscene name', value: v.value ?? '' }], (x) => x.value && onDone({ do: 'playCutscene', value: x.value }), close);
    case 'setChannel': case 'pulse': return popForm(el, verb === 'pulse' ? 'Pulse a channel' : 'Switch a channel on', [{ key: 'channel', label: 'Channel', value: v.channel ?? 'A', list: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] }], (x) => x.channel && onDone({ do: verb, channel: x.channel }), close);
    default: close(); onDone({ do: verb }); return null;
  }
}
function condForm(ed, kind, c, onDone, el, close) {
  const v = c || {};
  switch (kind) {
    case 'item': return popForm(el, 'Has an item', [{ key: 'item', label: 'Item', value: v.item ?? 'coin', list: ITEMS }, { key: 'n', label: 'At least', kind: 'number', value: v.n ?? 1 }], (x) => onDone({ item: x.item || 'coin', n: Math.max(1, x.n) }), close);
    case 'flag': case 'noflag': return popForm(el, kind === 'flag' ? 'Remembers' : "Hasn't done", [{ key: 'flag', label: 'Flag name', value: v.flag ?? '' }], (x) => x.flag && onDone(kind === 'flag' ? { flag: x.flag } : { flag: x.flag, is: false }), close);
    case 'var': return popForm(el, 'Counter compare', [{ key: 'var', label: 'Counter', value: v.var ?? '', list: Object.keys(ed.store.getExt().vars || {}) }, { key: 'op', label: 'Is', kind: 'select', options: [['>=', 'at least'], ['<', 'less than'], ['=', 'exactly'], ['!=', 'not']], value: v.op ?? '>=' }, { key: 'value', label: 'Number', kind: 'number', value: v.value ?? 1 }], (x) => x.var && onDone({ var: x.var, op: x.op, value: x.value }), close);
    case 'quest': return questForm(ed, v, true, el, onDone, close);
    case 'channel': return popForm(el, 'Channel is on', [{ key: 'channel', label: 'Channel', value: v.channel ?? 'A', list: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] }], (x) => x.channel && onDone({ channel: x.channel }), close);
    case 'first': close(); onDone({ first: true }); return null;
    case 'notfirst': close(); onDone({ first: true, not: true }); return null;
    default: close(); return null;
  }
}
const condKind = (c) => (c.item != null ? 'item' : c.flag != null ? (c.is === false ? 'noflag' : 'flag') : c.var != null ? 'var' : c.first ? (c.not ? 'notfirst' : 'first') : c.quest != null ? 'quest' : c.channel != null ? 'channel' : 'item');
const condText = (c) => (c.first && c.not ? 'talked before' : (c.not ? 'not ' : '') + describeTalkCond(c));
const actVerb = (a) => (a.do === 'setGameFlag' && a.value === false ? 'forget' : a.do);

// ------------------------------------------------------------------ the editor state (one per editor; both panels share it)
const S = { ed: null, name: null, script: null, tab: 'script', pending: null, pendingT: 0, applying: false, views: new Set(), npcId: null, lastSel: '' };
function ext(ed) { return ed.store.getExt(); }
function dialogues(ed) { return ext(ed).dialogues || {}; }
function loadScript(name) { const t = dialogues(S.ed)[name]; S.name = name; S.script = t != null ? scriptFromTree(t) : null; }
// write the current script to the level: live (no undo entry yet); commit() turns the burst into one undo step
function applyLive(label = 'Edit dialogue') {
  const ed = S.ed; if (!ed || !S.name || !S.script) return;
  const map = dialogues(ed);
  if (!S.pending) S.pending = { name: S.name, before: map[S.name] !== undefined ? clone(map[S.name]) : undefined, label, extra: null };
  const tree = treeFromScript(S.script);
  S.applying = true; try { ed.store.setExt({ dialogues: { ...map, [S.name]: tree } }); } finally { S.applying = false; }
  ed.autosave?.schedule?.();
  clearTimeout(S.pendingT); S.pendingT = setTimeout(commit, 900);
}
function commit() {
  clearTimeout(S.pendingT); const p = S.pending; if (!p || !S.ed) return; S.pending = null;
  const after = dialogues(S.ed)[p.name];
  const cmd = new SetExtEntries('dialogues', { [p.name]: p.before }, { [p.name]: after }, p.label);
  S.ed.history.push(p.extra ? new Batch([cmd, ...p.extra], p.label) : cmd, false);
}
// structural edits: commit what was typing, apply, commit again (one undo step per action)
function structural(label, fn) { commit(); fn(); applyLive(label); commit(); refreshAll(); }
function setTree(name, tree, label, extraCmds = []) {
  commit(); const ed = S.ed; const map = dialogues(ed);
  const cmd = new SetExtEntries('dialogues', { [name]: map[name] }, { [name]: tree }, label);
  S.applying = true; try { ed.history.push(extraCmds.length ? new Batch([cmd, ...extraCmds], label) : cmd); } finally { S.applying = false; }
  ed.autosave?.schedule?.();
}
function refreshAll(except) { for (const v of S.views) if (v !== except) { try { v.render(); } catch (e) { console.warn('[dialogue editor]', e); } } }
function npcPatch(ed, part, props, label) { const before = [{ id: part.id, patch: xform(part) }]; const a = xform(part); a.props = { ...a.props, ...props }; for (const k of Object.keys(props)) if (props[k] === undefined) delete a.props[k]; return new PatchParts(before, [{ id: part.id, patch: a }], label); }

export function newDialogue(ed, base = 'Talk', tree = null, npcPart = null) {
  const name = uniqueName(dialogues(ed), base);
  const t = tree || { nodes: [{ id: 'start', say: '' }], start: 'start' };
  const extra = npcPart ? [npcPatch(ed, npcPart, { dialogue: name }, 'Give a conversation')] : [];
  setTree(name, t, 'New dialogue “' + name + '”', extra);
  loadScript(name); refreshAll(); return name;
}
function renameDialogue(ed, from, to) {
  to = String(to || '').trim(); if (!to || to === from) return false;
  const map = dialogues(ed); if (map[to] !== undefined) { ed.ui?.toast?.('There is already a dialogue called “' + to + '”', 'bad', 1800); return false; }
  commit();
  const cmds = [new SetExtEntries('dialogues', { [from]: map[from], [to]: undefined }, { [from]: undefined, [to]: map[from] }, 'Rename dialogue')];
  for (const p of ed.store.getLevel().parts) if (p.props?.dialogue === from) cmds.push(npcPatch(ed, p, { dialogue: to }, 'Rename dialogue'));
  S.applying = true; try { ed.history.push(new Batch(cmds, 'Rename dialogue')); } finally { S.applying = false; }
  S.name = to; refreshAll(); return true;
}
function deleteDialogue(ed, name) {
  commit(); const map = dialogues(ed);
  const cmds = [new SetExtEntries('dialogues', { [name]: map[name] }, { [name]: undefined }, 'Delete dialogue')];
  for (const p of ed.store.getLevel().parts) if (p.props?.dialogue === name) cmds.push(npcPatch(ed, p, { dialogue: undefined }, 'Delete dialogue'));
  S.applying = true; try { ed.history.push(new Batch(cmds, 'Delete dialogue “' + name + '”')); } finally { S.applying = false; }
  ed.ui?.toast?.('Deleted “' + name + '” (Undo brings it back)', '', 1800);
  const rest = Object.keys(dialogues(ed)); if (rest.length) loadScript(rest[0]); else { S.name = null; S.script = null; }
  refreshAll();
}
// the townsfolk who speaks a dialogue (its default speaker): the selected one when it uses it, else the first that does
function ownerFor(ed, name) {
  if (S.owner?.part?.props?.dialogue === name && ed.store.get(S.owner.part.id)) return S.owner;
  const p = ed.store.getLevel().parts.find((q) => q.props?.dialogue === name); if (!p) return null;
  const d = ed.def?.(p.type); return { name: String(p.props?.name || d?.label || p.type), def: d, part: p };
}
function usedBy(ed, name) { return ed.store.getLevel().parts.filter((p) => p.props?.dialogue === name).map((p) => String(p.props?.name || ed.def?.(p.type)?.label || p.type)); }

// ------------------------------------------------------------------ Script view (shared by both panels)
function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(19, ta.scrollHeight) + 'px'; }
function scriptView(root, opts = {}) {
  const ed = S.ed; const sc = S.script; root.replaceChildren();
  if (!sc) return;
  const speakers = speakersOf(ed);
  const owner = opts.owner || null; // {name, def, part} of the NPC whose talk this is
  const spFor = (who) => {
    if (!who) return owner || { name: 'Speaker', voice: false };
    if (who === '@hero') return { name: 'Hero', hero: true };
    const s = speakers.find((x) => x.name.toLowerCase() === who.toLowerCase()); return s || { name: who, voice: true };
  };
  const reachable = reach(sc);
  const brNames = sc.branches.map((b) => b.name);
  const focusRow = (bi, ri, atEnd = true) => { setTimeout(() => { const el = root.querySelector(`[data-b="${bi}"][data-r="${ri}"] textarea`); if (el) { el.focus(); const n = atEnd ? el.value.length : 0; el.setSelectionRange(n, n); } }, 0); };
  sc.branches.forEach((br, bi) => {
    const box = h('div', { class: 'dg-br' + (bi > 0 && !reachable.has(br.name) ? ' orphan' : '') });
    if (bi > 0 || sc.branches.length > 1) {
      const nameIn = h('input', { value: br.name, 'aria-label': 'Branch name', onchange: (e) => renameBranch(bi, e.target.value) });
      box.append(h('div', { class: 'dg-brh' }, h('span', { class: 'hash' }, '#'), nameIn,
        bi === 0 ? h('span', { class: 'tag' }, 'start') : !reachable.has(br.name) ? h('span', { class: 'tag warn', 'data-tip': 'No choice or branch leads here' }, 'never reached') : null,
        h('span', { class: 'dg-sp' }),
        bi > 0 ? h('button', { class: 'dg-rowx', style: { opacity: 1 }, 'data-tip': 'Delete this branch', onclick: () => structural('Delete branch', () => { sc.branches.splice(bi, 1); for (const b of sc.branches) { if (b.next === br.name) b.next = END; for (const r of b.rows) if (r.goto === br.name) r.goto = END; } }) }, '×') : null));
    }
    br.rows.forEach((r, ri) => box.append(rowEl(br, bi, r, ri)));
    const thenSel = h('select', { class: 'dg-then', onchange: (e) => structural('Branch end', () => { br.next = e.target.value; }) },
      h('option', { value: END, selected: (br.next || END) === END }, 'end the talk'), brNames.filter((n) => n !== br.name).map((n) => h('option', { value: n, selected: br.next === n }, 'go to #' + n)));
    const lastIsChoice = br.rows.length && br.rows[br.rows.length - 1].kind === 'choice';
    box.append(h('div', { class: 'dg-add' },
      h('button', { class: 'dg-btn', onclick: () => structural('Add line', () => { const prev = [...br.rows].reverse().find((x) => x.kind === 'line'); br.rows.push({ kind: 'line', who: prev?.who || '', say: '', emote: '', do: [], if: [] }); }) || focusRow(bi, br.rows.length - 1) }, '+ line'),
      h('button', { class: 'dg-btn', onclick: () => structural('Add choice', () => { br.rows.push({ kind: 'choice', label: '', goto: '', if: [], do: [] }); }) || focusRow(bi, br.rows.length - 1) }, '+ choice'),
      lastIsChoice ? null : h('span', { class: 'then' }, 'then', thenSel)));
    root.append(box);
  });
  root.append(h('div', { class: 'dg-bar' }, h('button', { class: 'dg-btn', onclick: () => { const nm = uniqueBranch(sc, 'branch'); structural('Add branch', () => { sc.branches.push({ name: nm, rows: [{ kind: 'line', who: '', say: '', emote: '', do: [], if: [] }], next: END }); }); focusRow(sc.branches.length - 1, 0); } }, ico('plus', 14), 'New branch'),
    opts.compact ? null : h('span', { class: 'dg-hint', html: '<kbd>Enter</kbd> new line · <kbd>Tab</kbd> make a choice · <kbd>/</kbd> effect · <kbd>[</kbd> condition · <kbd>{</kbd> insert · <kbd>Ctrl Enter</kbd> try it' })));

  function rowEl(br, bi, r, ri) {
    const isChoice = r.kind === 'choice';
    const ta = h('textarea', { class: 'dg-ta', rows: 1, placeholder: isChoice ? 'What the hero can answer…' : (ri === 0 && bi === 0 ? 'Type what they say…' : 'Next line…'), spellcheck: 'true' });
    ta.value = isChoice ? r.label : r.say;
    ta.addEventListener('input', () => { if (isChoice) r.label = ta.value; else r.say = ta.value; autosize(ta); applyLive(isChoice ? 'Edit choice' : 'Edit line'); });
    ta.addEventListener('blur', () => commit());
    ta.addEventListener('keydown', (e) => onKey(e, br, bi, r, ri, ta));
    setTimeout(() => autosize(ta), 0);
    const toks = h('div', { class: 'dg-toks' });
    for (const [ci, c] of (r.if || []).entries()) toks.append(h('button', { class: 'dg-tok cond', 'data-tip': 'Condition — click to edit, right-click to remove', onclick: (e) => openPop(e.currentTarget, (el, close) => condForm(ed, condKind(c), c, (nc) => structural('Edit condition', () => { r.if[ci] = nc; }), el, close)), oncontextmenu: (e) => { e.preventDefault(); structural('Remove condition', () => r.if.splice(ci, 1)); } }, h('i', {}, 'if'), condText(c)));
    for (const [ai, a] of (r.do || []).entries()) toks.append(h('button', { class: 'dg-tok act', 'data-tip': 'Effect — click to edit, right-click to remove', onclick: (e) => openPop(e.currentTarget, (el, close) => actionForm(ed, actVerb(a), a, (na) => structural('Edit effect', () => { r.do[ai] = na; }), el, close)), oncontextmenu: (e) => { e.preventDefault(); structural('Remove effect', () => r.do.splice(ai, 1)); } }, '⚡', describeTalkAction(a)));
    if (isChoice) {
      const nextLine = br.rows.slice(ri + 1).find((x) => x.kind === 'line');
      const g = r.goto || ''; const bad = g && g !== END && !brNames.includes(g);
      const label = g === END ? 'ends the talk' : g ? '→ #' + g : nextLine ? '→ next line' : br.next && br.next !== END ? '→ #' + br.next : 'ends the talk';
      toks.append(h('button', { class: 'dg-tok go' + (g === END || (!g && !nextLine && (!br.next || br.next === END)) ? ' end' : '') + (bad ? ' bad' : ''), 'data-tip': 'Where this choice leads', onclick: (e) => openPop(e.currentTarget, (el, close) => {
        el.append(h('h4', {}, 'This choice leads to'));
        const pick = (v) => { close(); structural('Choice target', () => { r.goto = v; }); };
        el.append(h('button', { class: 'it' + (!g ? ' on' : ''), onclick: () => pick('') }, 'Continue', h('small', {}, nextLine ? 'the next line below' : 'where this branch goes')));
        el.append(h('button', { class: 'it' + (g === END ? ' on' : ''), onclick: () => pick(END) }, 'End the talk'));
        for (const n of brNames) if (n !== br.name) el.append(h('button', { class: 'it' + (g === n ? ' on' : ''), onclick: () => pick(n) }, '#' + n));
        el.append(h('button', { class: 'it', onclick: () => { const nm = uniqueBranch(sc, (r.label || 'answer').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join(' ') || 'answer'); close(); structural('New branch', () => { sc.branches.push({ name: nm, rows: [{ kind: 'line', who: '', say: '', emote: '', do: [], if: [] }], next: END }); r.goto = nm; }); focusRow(sc.branches.length - 1, 0); } }, '+ New branch for it'));
      }) }, bad ? '→ missing #' + g : label));
    } else if (r.emote) toks.append(h('button', { class: 'dg-tok emo', onclick: (e) => emotePop(e.currentTarget, r) }, (EMO_ICON[r.emote] || '') + ' ' + r.emote));
    const more = h('button', { class: 'dg-tok', style: { background: 'transparent', color: 'var(--ink3)' }, 'data-tip': 'Add a condition, an effect' + (isChoice ? '' : ' or an emote'), onclick: (e) => openPop(e.currentTarget, (el, close) => {
      el.append(h('h4', {}, 'Effects'), ...ACTION_MENU.map(([v, l, s]) => h('button', { class: 'it', onclick: () => actionForm(ed, v, null, (a) => structural('Add effect', () => { (r.do ||= []).push(a); }), (el.replaceChildren(), el), close) }, h('span', {}, l, s ? h('small', {}, s) : null))));
      el.append(h('h4', {}, 'Only if'), ...COND_MENU.map(([v, l, s]) => h('button', { class: 'it', onclick: () => condForm(ed, v, null, (c) => structural('Add condition', () => { (r.if ||= []).push(c); }), (el.replaceChildren(), el), close) }, h('span', {}, l, s ? h('small', {}, s) : null))));
      if (!isChoice) el.append(h('h4', {}, 'Emote'), h('div', { class: 'dg-bar' }, EMOTES.filter(Boolean).map((m) => h('button', { class: 'dg-btn' + (r.emote === m ? ' on' : ''), onclick: () => { close(); structural('Emote', () => { r.emote = r.emote === m ? '' : m; }); } }, (EMO_ICON[m] || '') + ' ' + m))));
    }) }, '+');
    toks.append(more);
    const bub = h('div', { class: 'dg-bub' }, ta, toks);
    const x = h('button', { class: 'dg-rowx', 'data-tip': 'Delete', onclick: () => structural('Delete row', () => { br.rows.splice(ri, 1); }) }, '×');
    if (isChoice) return h('div', { class: 'dg-row choice', 'data-b': bi, 'data-r': ri }, h('span', { class: 'arrow' }, '➜'), bub, x);
    const sp = spFor(r.who);
    const who = h('button', { class: 'dg-who', 'data-tip': 'Who says it', onclick: (e) => speakerPop(e.currentTarget, r) }, speakerFace(sp, 30), h('small', {}, sp.name));
    return h('div', { class: 'dg-row', 'data-b': bi, 'data-r': ri }, who, bub, x);
  }
  function emotePop(anchor, r) { openPop(anchor, (el, close) => { el.append(h('h4', {}, 'Emote')); for (const m of EMOTES) el.append(h('button', { class: 'it' + (r.emote === m ? ' on' : ''), onclick: () => { close(); structural('Emote', () => { r.emote = m; }); } }, m ? (EMO_ICON[m] + ' ' + m) : 'none')); }); }
  function speakerPop(anchor, r) {
    openPop(anchor, (el, close) => {
      const pick = (w) => { close(); structural('Speaker', () => { r.who = w; }); };
      el.append(h('h4', {}, 'Who says it'));
      if (owner) el.append(h('button', { class: 'it' + (!r.who ? ' on' : ''), onclick: () => pick('') }, speakerFace(owner, 24), h('span', {}, owner.name, h('small', {}, 'whoever you talk to'))));
      else el.append(h('button', { class: 'it' + (!r.who ? ' on' : ''), onclick: () => pick('') }, speakerFace({ name: '?' }, 24), h('span', {}, 'Whoever you talk to', h('small', {}, 'the townsfolk that starts it'))));
      el.append(h('button', { class: 'it' + (r.who === '@hero' ? ' on' : ''), onclick: () => pick('@hero') }, speakerFace({ hero: true }, 24), h('span', {}, 'The hero')));
      for (const s of speakers) if (!owner || s.name !== owner.name) el.append(h('button', { class: 'it' + (r.who === s.name ? ' on' : ''), onclick: () => pick(s.name) }, speakerFace(s, 24), h('span', {}, s.name, h('small', {}, s.def?.label || ''))));
      const vin = h('input', { placeholder: 'Narrator, a voice on the radio…', style: { height: '30px', border: 0, borderRadius: '9px', background: 'var(--soft)', padding: '0 9px', font: '800 13px var(--font)' }, onkeydown: (e) => { if (e.key === 'Enter' && vin.value.trim()) pick(vin.value.trim()); } });
      el.append(h('h4', {}, 'Or a voice'), vin);
    });
  }
  function onKey(e, br, bi, r, ri, ta) {
    const isChoice = r.kind === 'choice';
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commit(); openDialogueEditor(ed, S.name, { tab: 'try' }); return; }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const at = ta.selectionStart, txt = ta.value, tail = txt.slice(at);
      structural(isChoice ? 'Add choice' : 'Add line', () => {
        if (isChoice) { r.label = txt.slice(0, at); br.rows.splice(ri + 1, 0, { kind: 'choice', label: tail, goto: '', if: [], do: [] }); }
        else { r.say = txt.slice(0, at); br.rows.splice(ri + 1, 0, { kind: 'line', who: r.who || '', say: tail, emote: '', do: [], if: [] }); }
      });
      focusRow(bi, ri + 1, false); return;
    }
    if (e.key === 'Tab' && !isChoice && !e.shiftKey && ta.selectionStart === 0 && ta.selectionEnd === 0 && ri > 0) { e.preventDefault(); structural('Make a choice', () => { br.rows[ri] = { kind: 'choice', label: r.say, goto: '', if: r.if || [], do: r.do || [] }; }); focusRow(bi, ri); return; }
    if (e.key === 'Tab' && isChoice && e.shiftKey) { e.preventDefault(); structural('Make a line', () => { const prev = br.rows.slice(0, ri).reverse().find((x) => x.kind === 'line'); br.rows[ri] = { kind: 'line', who: prev?.who || '', say: r.label, emote: '', do: r.do || [], if: r.if || [] }; }); focusRow(bi, ri); return; }
    if (e.key === 'Backspace' && !ta.value && br.rows.length > 0) { e.preventDefault(); structural('Delete row', () => { br.rows.splice(ri, 1); }); if (ri > 0) focusRow(bi, ri - 1); return; }
    if (e.key === '/' && !ta.value) { e.preventDefault(); ta.nextSibling?.lastChild?.click(); return; }
    if (e.key === '[' && !ta.value) { e.preventDefault(); openPop(ta, (el, close) => { el.append(h('h4', {}, 'Only if'), ...COND_MENU.map(([v, l, s]) => h('button', { class: 'it', onclick: () => condForm(ed, v, null, (c) => structural('Add condition', () => { (r.if ||= []).push(c); }), (el.replaceChildren(), el), close) }, h('span', {}, l, s ? h('small', {}, s) : null)))); }); return; }
    if (e.key === '{') {
      e.preventDefault(); const at = ta.selectionStart, end = ta.selectionEnd;
      const ins = (s, wrap) => { const sel = ta.value.slice(at, end); const v = ta.value.slice(0, at) + (wrap ? `{${s}}${sel || 'text'}{/}` : `{${s}}`) + ta.value.slice(end); ta.value = v; ta.dispatchEvent(new Event('input')); ta.focus(); };
      openPop(ta, (el, close) => {
        el.append(h('h4', {}, 'Insert'));
        el.append(h('button', { class: 'it', onclick: () => { close(); ins('hero'); } }, "Hero's name"));
        el.append(h('button', { class: 'it', onclick: () => { el.replaceChildren(); popForm(el, 'A counter value', [{ key: 'v', label: 'Counter', list: Object.keys(ed.store.getExt().vars || {}) }], (x) => x.v && ins('var ' + x.v), close); } }, 'A counter value'));
        el.append(h('button', { class: 'it', onclick: () => { el.replaceChildren(); popForm(el, 'How many the hero has', [{ key: 'v', label: 'Item', list: ITEMS, value: 'coin' }], (x) => x.v && ins('have ' + x.v), close); } }, 'How many the hero has'));
        el.append(h('button', { class: 'it', onclick: () => { close(); ins('action'); } }, 'The Interact key'));
        el.append(h('h4', {}, 'Effect on the selected words'), h('div', { class: 'dg-bar' }, ['bold', 'wave', 'shake', 'big', 'small', 'slow', 'red', 'blue', 'green', 'gold', 'purple'].map((f) => h('button', { class: 'dg-btn', onclick: () => { close(); ins(f, true); } }, f))));
      }); return;
    }
    if (e.key === 'ArrowUp' && ta.selectionStart === 0 && ri > 0) { e.preventDefault(); focusRow(bi, ri - 1); return; }
    if (e.key === 'ArrowDown' && ta.selectionStart === ta.value.length && ri < br.rows.length - 1) { e.preventDefault(); focusRow(bi, ri + 1, false); }
  }
  function renameBranch(bi, nv) {
    nv = String(nv || '').trim().replace(/[#.]/g, '').slice(0, 40); const old = sc.branches[bi].name;
    if (!nv || nv === old) { refreshAll(); return; }
    if (sc.branches.some((b) => b.name === nv)) { ed.ui?.toast?.('A branch is already called “' + nv + '”', 'bad', 1600); refreshAll(); return; }
    structural('Rename branch', () => { sc.branches[bi].name = nv; for (const b of sc.branches) { if (b.next === old) b.next = nv; for (const r of b.rows) if (r.goto === old) r.goto = nv; } if (sc.layout?.[old]) { sc.layout[nv] = sc.layout[old]; delete sc.layout[old]; } });
  }
}
function uniqueBranch(sc, base) { let n = base, k = 1; while (sc.branches.some((b) => b.name === n)) n = `${base} ${++k}`; return n; }
// branch names reachable from the start
function reach(sc) {
  const seen = new Set(); const by = new Map(sc.branches.map((b) => [b.name, b])); const q = [sc.branches[0]?.name];
  while (q.length) { const n = q.pop(); if (!n || seen.has(n) || !by.has(n)) continue; seen.add(n); const b = by.get(n); if (b.next && b.next !== END) q.push(b.next); for (const r of b.rows) if (r.kind === 'choice' && r.goto && r.goto !== END) q.push(r.goto); }
  return seen;
}

// ------------------------------------------------------------------ Tree view
function treeView(root) {
  const sc = S.script; root.replaceChildren(); if (!sc) return;
  const wrap = h('div', { class: 'dg-tree' }); root.append(wrap);
  const reachable = reach(sc), names = sc.branches.map((b) => b.name);
  // auto layout: columns by BFS depth from the start, saved positions win
  const depth = new Map([[names[0], 0]]); const q = [names[0]]; const by = new Map(sc.branches.map((b) => [b.name, b]));
  while (q.length) { const n = q.shift(); const b = by.get(n); const outs = [...b.rows.filter((r) => r.kind === 'choice').map((r) => r.goto), b.next]; for (const t of outs) if (t && t !== END && by.has(t) && !depth.has(t)) { depth.set(t, depth.get(n) + 1); q.push(t); } }
  let orphanCol = Math.max(0, ...depth.values()) + 1; const colN = new Map(); const pos = new Map();
  for (const b of sc.branches) {
    const d = depth.has(b.name) ? depth.get(b.name) : orphanCol; const k = colN.get(d) || 0; colN.set(d, k + 1);
    const saved = sc.layout?.[b.name]; pos.set(b.name, Array.isArray(saved) ? [saved[0], saved[1]] : [16 + d * 240, 16 + k * 170]);
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg'); wrap.append(svg);
  const els = new Map();
  for (const b of sc.branches) {
    const [x, y] = pos.get(b.name);
    const lines = b.rows.filter((r) => r.kind === 'line').slice(0, 2);
    const node = h('div', { class: 'dg-tn' + (b === sc.branches[0] ? ' start' : '') + (!reachable.has(b.name) && b !== sc.branches[0] ? ' orphan' : ''), style: { left: x + 'px', top: y + 'px' }, 'data-n': b.name },
      h('h5', {}, '#' + b.name, !reachable.has(b.name) && b !== sc.branches[0] ? h('em', {}, 'never reached') : null),
      ...lines.map((r) => h('p', {}, r.say || '…')));
    const chs = b.rows.filter((r) => r.kind === 'choice');
    chs.forEach((r) => { const bad = r.goto && r.goto !== END && !by.has(r.goto); node.append(h('div', { class: 'ch' + (bad ? ' bad' : ''), 'data-tip': bad ? 'Leads to a missing branch' : 'Drag the dot onto a branch' }, r.label || '…', h('span', { class: 'port', 'data-port': '1', _r: '' }))); });
    if (!chs.length) node.append(h('div', { class: 'nx' }, b.next && b.next !== END ? 'then →' : 'ends', h('span', { class: 'port', 'data-port': 'next' })));
    node.addEventListener('dblclick', () => { S.tab = 'script'; refreshAll(); setTimeout(() => { const bx = [...document.querySelectorAll('.dg-main .dg-br')][sc.branches.indexOf(b)]; bx?.scrollIntoView({ block: 'center' }); bx?.querySelector('textarea')?.focus(); }, 30); });
    wrap.append(node); els.set(b.name, node);
    // drag the node; drag from a port to rewire
    node.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); const port = e.target.closest('.port');
      const W = wrap.getBoundingClientRect();
      if (port) {
        const chIdx = [...node.querySelectorAll('.port')].indexOf(port);
        const rowRef = chs.length ? chs[chIdx] : null;
        const tmp = document.createElementNS(svgNS, 'path'); tmp.setAttribute('stroke', '#34c768'); tmp.setAttribute('stroke-width', '3'); tmp.setAttribute('fill', 'none'); tmp.setAttribute('stroke-dasharray', '6 4'); svg.append(tmp);
        const pr = port.getBoundingClientRect(); const sx = pr.left + 5 - W.left + wrap.scrollLeft, sy = pr.top + 5 - W.top + wrap.scrollTop;
        let over = null;
        const mv = (ev) => { const ex = ev.clientX - W.left + wrap.scrollLeft, ey = ev.clientY - W.top + wrap.scrollTop; tmp.setAttribute('d', `M${sx},${sy} C${sx + 60},${sy} ${ex - 60},${ey} ${ex},${ey}`); const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.dg-tn'); if (over && over !== t) over.classList.remove('drop'); over = t && t !== node ? t : null; if (over) over.classList.add('drop'); };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); tmp.remove(); if (over) { over.classList.remove('drop'); const tn = over.dataset.n; structural('Rewire', () => { if (rowRef) rowRef.goto = tn; else b.next = tn; }); } };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); return;
      }
      const ox = e.clientX, oy = e.clientY, [x0, y0] = pos.get(b.name); let moved = false;
      const mv = (ev) => { const nx = Math.max(0, x0 + ev.clientX - ox), ny = Math.max(0, y0 + ev.clientY - oy); if (Math.abs(ev.clientX - ox) + Math.abs(ev.clientY - oy) > 3) moved = true; pos.set(b.name, [nx, ny]); node.style.left = nx + 'px'; node.style.top = ny + 'px'; drawEdges(); };
      const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moved) structural('Move branch', () => { sc.layout ||= {}; sc.layout[b.name] = pos.get(b.name).map(Math.round); }); };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
  }
  function drawEdges() {
    svg.replaceChildren(); const W = wrap.getBoundingClientRect(); let mx = 0, my = 0;
    for (const b of sc.branches) {
      const node = els.get(b.name); const ports = [...node.querySelectorAll('.port')];
      const chs = b.rows.filter((r) => r.kind === 'choice');
      const targets = chs.length ? chs.map((r) => r.goto || nextAfter(b, r)) : [b.next];
      ports.forEach((p, i) => {
        const t = targets[i]; if (!t || t === END) return; const tn = els.get(t);
        const pr = p.getBoundingClientRect(); const sx = pr.left + 5 - W.left + wrap.scrollLeft, sy = pr.top + 5 - W.top + wrap.scrollTop;
        const path = document.createElementNS(svgNS, 'path'); path.setAttribute('fill', 'none'); path.setAttribute('stroke-width', '2.5');
        if (!tn) { path.setAttribute('stroke', '#e0453a'); path.setAttribute('d', `M${sx},${sy} l40,0`); path.setAttribute('stroke-dasharray', '4 3'); svg.append(path); return; }
        const tr = tn.getBoundingClientRect(); const ex = tr.left - W.left + wrap.scrollLeft, ey = tr.top + 14 - W.top + wrap.scrollTop;
        const dx = Math.max(40, Math.abs(ex - sx) * 0.5);
        path.setAttribute('stroke', chs.length ? '#4d8dff' : '#9aa3c4'); path.setAttribute('d', `M${sx},${sy} C${sx + dx},${sy} ${ex - dx},${ey} ${ex},${ey}`); svg.append(path);
        mx = Math.max(mx, sx, ex); my = Math.max(my, sy, ey);
      });
      mx = Math.max(mx, node.offsetLeft + node.offsetWidth); my = Math.max(my, node.offsetTop + node.offsetHeight);
    }
    svg.setAttribute('width', mx + 40); svg.setAttribute('height', my + 40);
  }
  requestAnimationFrame(drawEdges);
}
function nextAfter(b, r) { const i = b.rows.indexOf(r); const nl = b.rows.slice(i + 1).find((x) => x.kind === 'line'); return nl ? b.name : b.next; }

// ------------------------------------------------------------------ Try it
function tryView(root) {
  const ed = S.ed; root.replaceChildren(); if (!S.name) return;
  const tree = dialogues(ed)[S.name]; if (tree == null) return;
  const conds = talkConditions(tree);
  const tog = S.tryToggles ||= new Map();
  const stage = h('div', { class: 'stage' }); const side = h('div', { class: 'side' });
  const owner = ownerFor(ed, S.name); const speakers = speakersOf(ed);
  const condKey = (c) => JSON.stringify(c);
  side.append(h('button', { class: 'dg-btn pri', onclick: () => run() }, ico('restart', 14), 'Start again'));
  if (conds.length) {
    side.append(h('h4', {}, 'Pretend that…'));
    for (const c of conds) {
      const k = condKey(c); if (!tog.has(k)) tog.set(k, !!c.first);
      const cb = h('input', { type: 'checkbox', checked: tog.get(k), onchange: () => { tog.set(k, cb.checked); run(); } });
      side.append(h('label', { class: 'tg' }, cb, describeTalkCond(c)));
    }
  } else side.append(h('div', { class: 'dg-hint' }, 'No conditions in this talk. Add some with the + on a line or choice ("only if the hero has 6 acorns").'));
  side.append(h('div', { class: 'dg-hint' }, 'Effects are only listed here; they happen for real in play.'));
  root.append(h('div', { class: 'dg-try' }, stage, side));
  function face(who) {
    if (!who) return owner || { name: 'Townsfolk' };
    if (who === '@hero') return { name: 'You', hero: true };
    return speakers.find((s) => s.name.toLowerCase() === who.toLowerCase()) || { name: who, voice: true };
  }
  function run() {
    stage.replaceChildren();
    const env = { heroName: 'Hero', cond: (c) => { const { not, ...rest } = c; const v = tog.get(condKey(rest)); return v == null ? true : v; }, run: (a) => { if (a.do === 'end') return 'end'; stage.append(h('div', { class: 'fxl' }, '⚡ ' + describeTalkAction(a))); }, onChoice: (c) => { if (c.ch === 'shop') stage.append(h('div', { class: 'fxl' }, '⚡ open the shop')); else if (c.ch) stage.append(h('div', { class: 'fxl' }, '⚡ switch channel ' + c.ch + ' on')); return c.ch === 'shop'; } };
    env.fmt = (t) => formatLine(t, { heroName: 'Hero', getVar: () => 0, have: () => 0 });
    const R = createTalk(tree, env).start();
    const show = () => {
      stage.querySelector('.chs')?.remove();
      if (R.done) { stage.append(h('div', { class: 'endl' }, '— end of the talk —')); stage.scrollTop = 1e6; return; }
      const L = R.cur; const sp = face(L.who);
      stage.append(h('div', { class: 'msg' + (sp.hero ? ' hero' : '') }, speakerFace(sp, 34), h('div', { class: 'tx', style: { '--nc': sp.hero ? '#ff8a3d' : '#4d8dff' } }, h('span', { class: 'nm' }, sp.name + (L.emote ? '  ' + (EMO_ICON[L.emote] || '') : '')), ...L.segs.map((s) => h('span', { style: { color: s.color || null, fontSize: s.fx === 'big' ? '1.3em' : s.fx === 'small' ? '.82em' : null, fontStyle: s.fx === 'wave' || s.fx === 'shake' ? 'italic' : null, fontWeight: s.fx === 'bold' || s.fx === 'big' ? 900 : null } }, s.t)))));
      const chs = h('div', { class: 'chs' });
      if (L.choices.length) L.choices.forEach((c, i) => chs.append(h('button', { onclick: () => { stage.append(h('div', { class: 'msg hero' }, h('div', { class: 'tx' }, c.label))); R.choose(i); show(); } }, `${i + 1}. ${c.label}`)));
      else chs.append(h('button', { onclick: () => { R.next(); show(); } }, 'Next ▼'));
      stage.append(chs); stage.scrollTop = 1e6;
    };
    show();
  }
  run();
}

// ------------------------------------------------------------------ the big window
function bigView(body, ed) {
  ensureCss(); S.ed = ed;
  const root = h('div', { class: 'dg' }); body.replaceChildren(root);
  const view = { render };
  S.views.add(view);
  function render() {
    const names = listDialogues(ed.store.getLevel());
    if (S.name && !names.includes(S.name)) { S.name = null; S.script = null; }
    if (!S.name && names.length) loadScript(names[0]);
    else if (S.name && !S.pending) loadScript(S.name);
    const bar = h('div', { class: 'dg-bar' });
    if (S.name) {
      const nameIn = h('input', { value: S.name, style: { width: '170px', fontWeight: 900 }, 'aria-label': 'Dialogue name', onchange: (e) => { if (!renameDialogue(ed, S.name, e.target.value)) e.target.value = S.name; } });
      bar.append(nameIn,
        h('span', { class: 'dg-seg' }, ['script', 'tree', 'try'].map((t) => h('button', { class: 'dg-btn' + (S.tab === t ? ' on' : ''), onclick: () => { commit(); S.tab = t; render(); } }, t === 'script' ? 'Script' : t === 'tree' ? 'Tree' : '▶ Try it'))),
        h('span', { class: 'dg-sp' }),
        h('span', { class: 'dg-hint' }, (() => { const u = usedBy(ed, S.name); return u.length ? 'Spoken by ' + u.join(', ') : 'Not given to anyone yet'; })()),
        h('button', { class: 'dg-btn dang', 'data-tip': 'Delete this dialogue (Undo brings it back)', onclick: () => deleteDialogue(ed, S.name) }, ico('trash', 14)));
    }
    const list = h('div', { class: 'dg-list' }, names.map((n) => h('button', { class: n === S.name ? 'on' : '', onclick: () => { commit(); loadScript(n); render(); } }, n, h('small', {}, `${lineCount(dialogues(ed)[n])} lines${usedBy(ed, n).length ? ' · ' + usedBy(ed, n)[0] : ''}`))),
      h('button', { onclick: () => { newDialogue(ed, 'Talk'); S.tab = 'script'; render(); setTimeout(() => root.querySelector('.dg-main textarea')?.focus(), 30); } }, '+ New dialogue'));
    const main = h('div', { class: 'dg-main' });
    if (!S.name) main.append(h('div', { class: 'dg-empty' }, h('b', {}, 'No dialogues yet'), 'Select a townsfolk and open Talk, or make one here and give it to someone with its Conversation setting.', h('div', { style: { marginTop: '10px' } }, h('button', { class: 'dg-btn pri', onclick: () => { newDialogue(ed, 'Talk'); render(); } }, '+ New dialogue'))));
    else if (S.tab === 'tree') treeView(main);
    else if (S.tab === 'try') tryView(main);
    else scriptView(main, { owner: ownerFor(ed, S.name) });
    root.replaceChildren(bar, h('div', { class: 'dg-body' }, list, main));
  }
  render();
  return view;
}

// ------------------------------------------------------------------ the Talk panel (right dock)
function npcOf(ed) { const sel = ed.selectedParts?.() || []; if (sel.length !== 1) return null; const p = sel[0]; const d = ed.def?.(p.type); return isNpcDef(d) ? { part: p, def: d, name: String(p.props?.name || d.label || p.type) } : null; }
function talkView(body, ed) {
  ensureCss(); S.ed = ed;
  const root = h('div', { class: 'dg dg-compact' }); body.replaceChildren(root);
  const view = { render, ed };
  S.views.add(view);
  function render() {
    const npc = npcOf(ed); view.sig = selSig(ed);
    if (!npc) { overview(root, ed); return; }
    const owner = { name: npc.name, def: npc.def, part: npc.part };
    S.owner = owner;
    const dn = npc.part.props?.dialogue; const has = dn && dialogues(ed)[dn] !== undefined;
    const head = h('div', { class: 'dg-npc' }, speakerFace(owner, 44), h('div', {}, h('b', {}, npc.name), h('small', {}, has ? 'Conversation “' + dn + '”' : dn ? 'Conversation “' + dn + '” is missing' : 'Quick lines (type below to make a conversation)')));
    const names = listDialogues(ed.store.getLevel());
    const pick = h('select', { 'aria-label': 'Conversation', onchange: (e) => {
      const v = e.target.value;
      if (v === '__new') { newDialogue(ed, npc.name, legacyTree(npc.part, npc.def), npc.part); return; }
      ed.history.push(npcPatch(ed, npc.part, { dialogue: v || undefined }, v ? 'Give conversation' : 'Back to quick lines')); refreshAll();
    } }, h('option', { value: '', selected: !has }, 'Quick lines only'), names.map((n) => h('option', { value: n, selected: has && n === dn }, n)), h('option', { value: '__new' }, '+ New conversation'));
    const tools = h('div', { class: 'dg-bar' }, pick, h('span', { class: 'dg-sp' }),
      h('button', { class: 'dg-btn', 'data-tip': 'Play it in a preview', 'data-key': 'Ctrl Enter', onclick: () => { ensureTalk(npc); commit(); openDialogueEditor(ed, npc.part.props?.dialogue, { tab: 'try' }); } }, '▶ Try'),
      h('button', { class: 'dg-btn', 'data-tip': 'Open the big editor (tree view, all dialogues)', onclick: () => { ensureTalk(npc); commit(); openDialogueEditor(ed, npc.part.props?.dialogue, { tab: 'script' }); } }, ico('scale', 14)));
    const main = h('div', { class: 'dg-main' });
    if (has) { if (S.name !== dn || !S.script || !S.pending) loadScript(dn); scriptView(main, { owner, compact: true }); }
    else {
      // quick lines shown as a script: the first keystroke turns them into a real conversation (one undo step)
      S.name = null; S.script = scriptFromTree(legacyTree(npc.part, npc.def));
      const tmp = h('div'); scriptView(tmp, { owner, compact: true }); main.append(tmp);
      tmp.addEventListener('focusin', () => { if (S.name) return; const name = uniqueName(dialogues(ed), npc.name); const t = treeFromScript(S.script); const live = S.script;
        setTree(name, t, 'Give ' + npc.name + ' a conversation', [npcPatch(ed, npc.part, { dialogue: name }, 'Give conversation')]); S.name = name; S.script = live; }, { once: true });
    }
    root.replaceChildren(head, tools, main);
  }
  function ensureTalk(npc) { const dn = npc.part.props?.dialogue; if (dn && dialogues(ed)[dn] !== undefined) return; newDialogue(ed, npc.name, legacyTree(npc.part, npc.def), npc.part); }
  render();
  return view;
}
function legacyTree(part, def) { const src = part.props?.lines ?? def?.props?.lines?.default ?? ''; const t = legacyToTree(src || 'Hello there!'); if (!t.nodes.length) t.nodes.push({ id: 'n1', say: '' }); return t; }
function selSig(ed) { return [...(ed.selection || [])].join(',') + '|' + (npcOf(ed)?.part.props?.dialogue || ''); }
function overview(root, ed) {
  const lvl = ed.store.getLevel(); const dl = dialogues(ed); const cs = ed.store.getExt().cutscenes || {};
  const npcs = speakersOf(ed);
  root.replaceChildren(h('div', { class: 'dg-ov' },
    h('div', { class: 'dg-hint' }, 'Select a townsfolk to write what it says, right here.'),
    h('h4', {}, 'Dialogues', h('button', { class: 'dg-btn', onclick: () => { const n = newDialogue(ed, 'Talk'); openDialogueEditor(ed, n); } }, '+ New')),
    ...Object.keys(dl).map((n) => h('button', { class: 'it', onclick: () => openDialogueEditor(ed, n) }, h('span', {}, n, h('small', {}, `${lineCount(dl[n])} lines · ${usedBy(ed, n).join(', ') || 'not given to anyone'}`)))),
    !Object.keys(dl).length ? h('div', { class: 'dg-hint' }, 'None yet.') : null,
    h('h4', {}, 'Cutscenes', h('button', { class: 'dg-btn', onclick: () => { openCutscenes(ed, true); } }, '+ New')),
    ...Object.keys(cs).map((n) => h('button', { class: 'it', onclick: () => openCutscenes(ed, false, n) }, h('span', {}, n, h('small', {}, cs[n]?.opts?.start === 'levelStart' ? 'plays at level start' : 'played by a rule or a talk')))),
    !Object.keys(cs).length ? h('div', { class: 'dg-hint' }, 'None yet. Fly the camera, press K to add shots.') : null,
    h('h4', {}, 'Townsfolk'),
    ...npcs.map((s) => h('button', { class: 'it', onclick: () => { ed.selection.clear(); ed.selection.add(s.part.id); ed.onStoreChange?.(true); ed.ui?.refreshAll?.(); try { ed.cam.flyTo(new (ed.cam.target.constructor)(...s.part.pos), 2); } catch (e) {} } }, speakerFace(s, 26), h('span', {}, s.name, h('small', {}, s.part.props?.dialogue ? 'says “' + s.part.props.dialogue + '”' : 'quick lines')))),
    !npcs.length ? h('div', { class: 'dg-hint' }, 'No townsfolk in this level yet: find them in the palette under Items (search "townsfolk").') : null));
}
function openCutscenes(ed, create, name) { try { globalThis.__tbCutsceneEditor?.open(ed, name, { create }); } catch (e) { console.warn(e); } }

// ------------------------------------------------------------------ entry points
export function openDialogueEditor(ed, name, o = {}) {
  S.ed = ed; commit();
  if (name && dialogues(ed)[name] !== undefined) loadScript(name);
  if (o.tab) S.tab = o.tab;
  if (!ed.ui?.openPanel?.('dialogue')) { refreshAll(); return; }
  refreshAll();
}
function hookStore(ed) {
  if (ed.__dgHooked) return; ed.__dgHooked = true;
  const onExt = () => { if (S.applying) return; S.pending = null; clearTimeout(S.pendingT); if (S.name && dialogues(ed)[S.name] === undefined) { S.name = null; S.script = null; } else if (S.name) loadScript(S.name); refreshAll(); };
  ed.store.on?.('ext', onExt); ed.store.on?.('reset', () => { S.pending = null; S.name = null; S.script = null; refreshAll(); });
  ed.store.on?.('changed', () => { if (!S.applying) for (const v of S.views) if (v.ed && v.sig !== selSig(ed) && !v.root?.contains?.(document.activeElement)) v.render(); });
}
if (typeof document !== 'undefined') {
  registerPanel({
    id: 'talk', title: 'Talk', icon: 'characters', dock: 'right', order: 60,
    build(el, ed) { hookStore(ed); const v = talkView(el, ed); v.root = el; el.__view = v; },
    onShow(el, ed) { el.__view?.render(); },
    onHide() { commit(); closePop(); },
    update(dt, el, ed) { const v = el.__view; if (!v) return; const s = selSig(ed); if (s !== v.sig && !el.contains(document.activeElement)) v.render(); else if (s !== v.sig) v.sig = s; },
  });
  registerPanel({
    id: 'dialogue', title: 'Dialogue', icon: 'characters', dock: 'float', order: 60,
    build(el, ed) {
      hookStore(ed); const win = el.parentElement; if (win) { win.style.width = 'min(920px, 94vw)'; win.style.maxHeight = '84vh'; win.addEventListener('pointerdown', () => { win.style.zIndex = Math.max(30, +win.style.zIndex || 0); }); }
      const v = bigView(el, ed); el.__view = v;
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !popEl) { commit(); } });
    },
    onShow(el, ed) {
      const win = el.parentElement; if (win && !win.dataset.dgPlaced) { win.dataset.dgPlaced = '1'; const w = Math.min(920, innerWidth * 0.94); win.style.left = Math.max(8, (innerWidth - w) / 2) + 'px'; win.style.top = '64px'; }
      if (win) win.style.zIndex = Math.max(30, +win.style.zIndex || 0);
      el.__view?.render();
    },
    onHide() { commit(); closePop(); },
  });
  // floating bar for one selected townsfolk: Talk (select, Talk, type: one-line NPC in 3 actions)
  registerSelectionAction({ id: 'talk', icon: 'characters', tip: 'Talk: what it says', sub: 'Write its lines, choices and what they do', color: '#d9587a', order: 35,
    when: (ed, ps) => ps.length === 1 && isNpcDef(ed.def?.(ps[0].type)), run: (ed) => ed.ui?.openPanel?.('talk') });
  globalThis.__tbDialogueEditor = { open: openDialogueEditor, newDialogue };
}
