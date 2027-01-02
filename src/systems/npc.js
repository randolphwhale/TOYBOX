// W3-06 Townsfolk & dialogue (stream W3-npc). defineNPC(spec) -> part def (category 'items', tags npc/townsfolk) creating an
// NPC actor; townsfolk(kit, look) builds the shared chunky villager rig; npcHub(ctx) is the per-play hub the HUD reads.
//
// defineNPC({ id, franchise, label, actor (a class of its own, extends NPC), buildMesh(kit, part) | look:{...townsfolk look}, idle:'bob'|'sway'|'hop'|'float'|'wave'|'tap',
//   voice:{pitch, rate}, lines (default script), bark, ouch:[..], height, tier, tags, description })
// Part props (all optional): name, tag (quest tag; default = def id), lines, bark, wander (m), quest (channel switched on when the
//   talk ends without choices = "quest accepted"), busy (lines while that quest runs), done (channel: quest finished) + thanks
//   (lines afterwards), wants (item tag the NPC takes from your hands -> report('deliver', {tag, to})), escort (follows you once
//   its quest is on; reaching a quest_flag with its tag reports 'escort'), shop (id of a vendor stall: talking opens it), flee.
// Script syntax (lines prop): lines split by '|'; choices inside a line: {Label} {Label>A} {Label>A>Reply line}. A choice with a
//   channel switches it on (ctx.signals.set(ch, true)); 'shop' as the channel opens the linked stall. Arrays of strings or
//   {text, choices:[{label, channel, reply}]} are accepted too.
// V2-09 Story: NPCs and rules play dialogue TREES (see "dialogue trees" below): part prop `dialogue` names an entry of
//   level.ext.dialogues (the editor's Talk / Dialogue panels write both); without one the legacy `lines` script plays as before.
//   Hub additions: openTree(npc, tree, opts), playDialogue(name, npc?, opts) (rules 'say' with a dialogue), dlg.line
//   {text, segs (text effects), choices, who, emote}, dlg.speaker {name, color, voice, entity, def, part, hero}.
// Every finished talk reports objectives 'talk' {tag, tags} and 'fetch' {to, toTags} (hand-in of collect-for-NPC quests).
// Hub (ctx._npcHub, rebuilt whenever ctx.objectives changes = play / restart):
//   { npcs:Set, inter:Set (interactables: {pos, talkRange, prompt, interact(), bubbleY}), near, panel:null|{kind, owner, ...},
//     dlg (dialogue state for the HUD: {npc, name, color, lines, i, shown, text, choices, sel, done}), shop (set by shop.js),
//     openDialogue(npc, script), openPanel(panel), closePanel(), tick(dt) }
// While a panel is open the hub owns the controls: it reads then zeroes the input fields (entities update before the player
// each substep, so the hero stands still). Dialogue: Q / Enter / Space / LMB advance (finish the line first), W/S or 1-4 pick a choice,
// Esc / Backspace end the talk.
// Conditions {quest} / {stat} / {level} ask ctx.quests and ctx.growth. The helperJoin / helperLeave verbs go to ctx.helpers; those of older RPG levels:
//   OLD_VERBS. Every finished talk emits ctx.events 'npcTalk' {npc, tag, tags, name}. The marker over a head: play/quests.js.
// V1-12 Menus: panel navigation comes from ui/hud/menunav.js (input/MenuNav.js) once per RENDER frame from raw key state, through a
//   frame hook (ctx.registerSystem frameUpdate): panel.step(0, k) with k = { up, down, left, right, dx, dy, rep (held repeat: stop at
//   list ends, see menunav step()), adv / act (confirm), close (back), tabPrev, tabNext, jump:false, digit:-1 }. The per-substep
//   tick still freezes the hero (lockInput) and calls panel.step(dt, k) with only the number-key press (digit) and timers.
import * as THREE from 'three';
import { padKeys } from '../input/padKeys.js';
import { panelNav, frameHook, step as navStep } from '../ui/hud/menunav.js';
import { intoBody } from '../play/actorFrame.js';
import { Actor } from '../play/Actor.js';
import { bounceOn } from '../play/bouncy.js';
import { fkit } from '../franchises/_shared/fkit.js';
import { compactLookTokens, glyphText } from '../input/glyphs.js';
import { haveItem } from '../logic/actions.js';

export const NPCS = new Map();
export const getNPC = (id) => NPCS.get(id) || null;
export const allNPCs = () => [...NPCS.values()];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const str = (v, d = '') => (typeof v === 'string' ? v : d);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// ------------------------------------------------------------------ script parsing
export function parseScript(src) {
  if (src == null || src === '') return [];
  const arr = Array.isArray(src) ? src : String(src).split('|');
  const out = [];
  for (const raw of arr) {
    if (raw && typeof raw === 'object') {
      const text = str(raw.text).trim(); const choices = Array.isArray(raw.choices) ? raw.choices.map((c) => ({ label: str(c.label, 'OK'), ch: c.channel ?? c.ch ?? null, reply: c.reply ?? null })) : [];
      if (text || choices.length) out.push({ text, choices });
      continue;
    }
    let s = String(raw ?? ''); const choices = [];
    if (s.includes('{')) { try { s = glyphText(s, { html: false }); } catch (e) {} } // key tokens ('{cast}', '{action}') before {Choice} parsing
    s = s.replace(/\{([^}]*)\}/g, (m, body) => { const [label, ch, ...rest] = body.split('>'); choices.push({ label: (label || 'OK').trim(), ch: ch && ch.trim() ? ch.trim() : null, reply: rest.length ? rest.join('>').trim() : null }); return ''; });
    s = s.trim();
    if (s || choices.length) out.push({ text: s, choices });
  }
  return out;
}

// ------------------------------------------------------------------ dialogue trees (V2-09 Story)
// Stored as level.ext.dialogues[name] (or GameProject story.dialogues[name]):
//   { nodes: [ { id, who?, say, emote?, choices?: [ { label, goto?, if?, set?, do? } ], goto?, do?: [action], if?, else?, end? } ],
//     start?: id, speakers?: { [name]: {color, part} } (editor hints), layout?: { [id]: [x, y] } (tree view, editor only) }
//   who      ''/missing = whoever started the talk; '@hero' = the hero; any other name = an NPC of the level with that name or
//            quest tag (its colour, voice and portrait), else an off-screen voice with that name.
//   say      the line. Tokens: {hero} {var NAME} {have ITEM} and key glyphs ({action}); effects {shake} {wave} {big} {slow}
//            {red} {blue} {green} {gold} {purple} ... closed by {/} (or the next effect).
//   emote    happy | worried | angry | surprised | sad | love | music | wave: drives the speaker's emote bubble / idle and the portrait.
//   if/else  node condition: when false the talk jumps to `else` (or the next node). Choices with a false `if` are hidden.
//            Conditions (object or array = all): {item, n} {flag, is} {var, op, value} {channel, on} {first: true} (first time this
//            talk is had) {quest, state: 'none'|'active'|'done'|'started'} {stat, op, value}; each may add not: true; {any: [...]}.
//   do / set effects: Rules actions ({do:'give', value:'star'}, setGameFlag, setVar, addVar, setChannel, pulse, playCutscene,
//            startBattle, teleport, win ...; run through ctx.rules.run) plus {do:'quest', value: questName} (starts a quest),
//            {do:'shop'} (opens the speaker's stall when the talk ends), {do:'emote', value}, {do:'end'}. A choice's `set` may also
//            be the shorthand {flag} / {var, value} / {var, add} / {channel}. Cutscenes, battles, races, teleports and win/lose wait
//            until the talk has closed.
//   goto     a node id, '$end' (end the talk) or '$start'. A node without goto (and without choices) continues with the next node;
//            a choice without goto continues where its node would.
// Legacy '|' scripts ({Label>A>Reply}) and arrays of {text, choices} convert through legacyToTree and play unchanged.
export const DIALOGUE_END = '$end';
export const EMOTE_KINDS = { happy: 'smile', love: 'heart', worried: 'question', confused: 'question', angry: 'angry', surprised: 'alarm', sad: 'sad', music: 'note', wave: 'wave' };
export const TEXT_FX = ['shake', 'wave', 'big', 'bold', 'slow', 'small'];
export const TEXT_COLORS = { red: '#ff4d4d', blue: '#3d8bff', green: '#2fbf5b', gold: '#e8a400', purple: '#9b5bff', pink: '#ff5fa8', grey: '#8a8fa8' };
const DEFERRED_VERBS = new Set(['playCutscene', 'startBattle', 'startRace', 'teleport', 'win', 'lose', 'shop']);
const isObjD = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arrD = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

export function legacyToTree(script) {
  const lines = Array.isArray(script) && script.every((l) => l && typeof l === 'object' && 'choices' in l && Array.isArray(l.choices)) ? script : parseScript(script);
  return { nodes: lines.map((l, i) => ({ id: 'n' + (i + 1), say: String(l.text ?? ''), choices: (l.choices || []).map((c) => ({ label: String(c.label ?? 'OK'), ...(c.ch ? { ch: c.ch } : {}), ...(c.reply ? { reply: String(c.reply) } : {}) })) })) };
}
// choice / node effect lists -> [action]
export function effectList(doList, set) {
  const out = [];
  for (const a of arrD(doList)) { if (typeof a === 'string' && a.trim()) out.push({ do: a.trim() }); else if (isObjD(a) && typeof a.do === 'string') out.push({ ...a }); }
  for (const s of arrD(set)) {
    if (!isObjD(s)) continue;
    if (typeof s.do === 'string') { out.push({ ...s }); continue; }
    if (s.flag != null) out.push({ do: 'setGameFlag', flag: String(s.flag), value: s.value === false || s.is === false ? false : true });
    else if (s.var != null && s.add != null) out.push({ do: 'addVar', var: String(s.var), value: +s.add || 0 });
    else if (s.var != null) out.push({ do: 'setVar', var: String(s.var), value: +s.value || 0 });
    else if (s.channel != null) out.push({ do: 'setChannel', channel: String(s.channel), value: s.value !== false });
    else if (s.quest != null) out.push({ do: 'quest', value: String(s.quest) });
  }
  return out;
}
function normChoiceD(c) {
  return { label: String(c.label ?? c.text ?? 'OK'), goto: c.goto != null && c.goto !== '' ? String(c.goto) : undefined, if: c.if ?? null,
    do: effectList(c.do, c.set), ch: c.ch ?? c.channel ?? null, reply: c.reply != null && c.reply !== '' ? String(c.reply) : null };
}
function normNodeD(n, i) {
  return { id: n.id != null && n.id !== '' ? String(n.id) : 'n' + (i + 1), who: typeof n.who === 'string' ? n.who.trim() : '', say: String(n.say ?? n.text ?? ''),
    emote: typeof n.emote === 'string' ? n.emote : '', choices: arrD(n.choices).filter(isObjD).map(normChoiceD),
    goto: n.goto != null && n.goto !== '' ? String(n.goto) : undefined, do: effectList(n.do, n.set), if: n.if ?? null,
    else: n.else != null && n.else !== '' ? String(n.else) : undefined, end: !!n.end };
}
// anything a maker or an old level may hold -> {nodes, start} | null
export function normalizeDialogue(src) {
  if (src == null || src === '') return null;
  let raw;
  if (typeof src === 'string') raw = legacyToTree(src).nodes;
  else if (Array.isArray(src)) raw = src.some((x) => isObjD(x) && ('say' in x || 'id' in x || 'who' in x)) ? src : legacyToTree(src).nodes;
  else if (isObjD(src) && Array.isArray(src.nodes)) raw = src.nodes;
  else if (isObjD(src) && src.lines != null) raw = legacyToTree(src.lines).nodes;
  else return null;
  const nodes = raw.filter(isObjD).map(normNodeD);
  const seen = new Set(); nodes.forEach((n, i) => { if (seen.has(n.id)) n.id = n.id + '_' + (i + 1); seen.add(n.id); });
  const start = isObjD(src) && src.start != null && seen.has(String(src.start)) ? String(src.start) : nodes[0]?.id ?? null;
  return { nodes, start };
}

// Text: tokens and effects -> {plain, segs:[{t, fx, color}], slow:Set<charIndex>}
export function formatLine(text, env = {}) {
  const segs = []; let fx = '', color = '';
  const push = (t) => { if (!t) return; const last = segs[segs.length - 1]; if (last && !last.key && last.fx === fx && last.color === color) last.t += t; else segs.push({ t, fx, color }); };
  const src = compactLookTokens(text);
  const re = /\{([^{}]{0,40})\}/g; let i = 0, m;
  while ((m = re.exec(src))) {
    push(src.slice(i, m.index)); i = re.lastIndex;
    const body = m[1].trim(), low = body.toLowerCase(), sp = body.split(/[\s:]+/);
    if (low === 'end' || low.startsWith('/')) { fx = ''; color = ''; continue; }
    if (TEXT_FX.includes(low) || low === 'b') { fx = low === 'b' ? 'bold' : low; continue; }
    if (TEXT_COLORS[low]) { color = TEXT_COLORS[low]; continue; }
    if (low === 'hero' || low === 'name') { push(env.heroName || 'friend'); continue; }
    if ((sp[0] || '').toLowerCase() === 'var' && sp[1]) { let v = 0; try { v = env.getVar ? env.getVar(sp.slice(1).join(' ')) : 0; } catch (e) {} push(String(Math.round((+v || 0) * 100) / 100)); continue; }
    if ((sp[0] || '').toLowerCase() === 'have' && sp[1]) { let v = 0; try { v = env.have ? env.have(sp.slice(1).join(' ')) : 0; } catch (e) {} push(String(v | 0)); continue; }
    let g = m[0]; try { g = glyphText(m[0], { html: false }); } catch (e) {}
    if (g !== m[0] && /^\[.*\]$/.test(g)) { segs.push({ t: g, fx: 'key', color: '', key: true }); continue; } // fx_signs: a keycap segment (dialogue.js draws <kbd>)
    push(g);
  }
  push(src.slice(i));
  let plain = ''; const slow = new Set();
  for (const s of segs) { if (s.fx === 'slow') for (let k = 0; k < s.t.length; k++) slow.add(plain.length + k); plain += s.t; }
  return { plain, segs, slow };
}

// Pure conversation runner: no DOM, no ctx. env = { cond(c) -> bool, run(action) -> 'end' | void, fmt(text) -> formatLine result,
// onChoice(choice) -> true when the choice took the talk over (shop) }
export function createTalk(tree, env = {}) {
  const T = normalizeDialogue(tree) || { nodes: [], start: null };
  const idIdx = new Map(T.nodes.map((n, i) => [n.id, i]));
  const fmt = env.fmt || ((t) => formatLine(t));
  const cond = (c) => evalTalkCond(c, env.cond);
  const R = { tree: T, cur: null, done: false, steps: 0, picked: null, history: [], ended: '' };
  const target = (g, from) => {
    if (g == null) return from + 1;
    const s = String(g); if (s === DIALOGUE_END || s === 'end' || s === '$END') return -1;
    if (s === '$start') return idIdx.get(T.start) ?? 0;
    if (idIdx.has(s)) return idIdx.get(s);
    try { env.warn?.(`no line called "${s}"`); } catch (e) {}
    return -1;
  };
  const runActs = (list) => { for (const a of list) { let r; try { r = env.run ? env.run(a) : undefined; } catch (e) { console.error('[dialogue action]', e); } if (r === 'end' || a.do === 'end') return true; } return false; };
  const line = (n, i, text = n.say, extra = {}) => {
    const f = fmt(text); const choices = n.choices.filter((c) => !c.if || cond(c.if));
    return { node: n, i, id: n.id, who: n.who, emote: n.emote, text: f.plain, segs: f.segs, slow: f.slow, choices, ...extra };
  };
  const finish = (why = 'end') => { R.done = true; R.cur = null; R.ended = why; };
  function enter(i) {
    let hops = 0;
    while (i >= 0 && i < T.nodes.length && hops++ < 256) {
      const n = T.nodes[i];
      if (n.if && !cond(n.if)) { i = n.else != null ? target(n.else, i) : i + 1; continue; }
      if (runActs(n.do)) { finish('action'); return; }
      const L = line(n, i);
      if (L.text || L.choices.length) { R.cur = L; R.history.push(L); R.steps++; return; }
      if (n.end) break;
      i = target(n.goto, i);
    }
    finish();
  }
  R.start = (id) => { R.done = false; R.picked = null; enter(id != null && idIdx.has(String(id)) ? idIdx.get(String(id)) : idIdx.get(T.start) ?? 0); return R; };
  R.next = () => {
    const L = R.cur; if (!L || R.done) return R;
    if (L.after != null) { enter(L.after); return R; }
    if (L.node.end) { finish(); return R; }
    enter(target(L.node.goto, L.i)); return R;
  };
  R.choose = (k) => {
    const L = R.cur; if (!L || R.done) return R;
    const c = typeof k === 'number' ? L.choices[k] : k; if (!c) return R;
    R.picked = c;
    if (runActs(c.do)) { finish('action'); return R; }
    let took = false; try { took = !!env.onChoice?.(c); } catch (e) { console.error('[dialogue choice]', e); }
    if (took) { finish('choice'); return R; }
    const to = c.goto != null ? target(c.goto, L.i) : L.node.goto != null ? target(L.node.goto, L.i) : L.node.end ? -1 : L.i + 1;
    if (c.reply) { const r = line({ ...L.node, choices: [], do: [], emote: '' }, L.i, c.reply, { after: to, reply: true }); R.cur = r; R.history.push(r); R.steps++; return R; }
    enter(to); return R;
  };
  return R;
}
// condition tree: object | array (all) | {any:[...]} | {not:true}; leaf -> env cond(c)
export function evalTalkCond(c, leaf) {
  if (c == null || c === true) return true;
  if (c === false) return false;
  if (Array.isArray(c)) return c.every((x) => evalTalkCond(x, leaf));
  if (!isObjD(c)) return true;
  let v;
  if (Array.isArray(c.any)) v = c.any.some((x) => evalTalkCond(x, leaf));
  else if (Array.isArray(c.all)) v = c.all.every((x) => evalTalkCond(x, leaf));
  else { try { v = leaf ? !!leaf(c) : true; } catch (e) { v = false; } }
  return c.not ? !v : v;
}
// every distinct leaf condition of a tree (editor "Try it" toggles, Game Doctor)
export function talkConditions(tree) {
  const T = normalizeDialogue(tree); const out = new Map();
  const walk = (c) => { if (c == null || typeof c !== 'object') return; if (Array.isArray(c)) { c.forEach(walk); return; } if (Array.isArray(c.any)) { c.any.forEach(walk); return; } if (Array.isArray(c.all)) { c.all.forEach(walk); return; } const { not, ...rest } = c; const k = JSON.stringify(rest); if (!out.has(k)) out.set(k, rest); };
  for (const n of T?.nodes || []) { walk(n.if); for (const ch of n.choices) walk(ch.if); }
  return [...out.values()];
}
export function describeTalkCond(c) {
  if (!c || typeof c !== 'object') return '';
  if (c.item != null) return `has ${Math.max(1, +c.n || +c.count || +c.value || 1)} ${c.item}`;
  if (c.flag != null) return c.is === false ? `has not done "${c.flag}"` : `remembers "${c.flag}"`;
  if (c.var != null) return `${c.var} ${c.op || '>='} ${c.value ?? 0}`;
  if (c.channel != null) return `channel ${c.channel} is ${c.on === false ? 'off' : 'on'}`;
  if (c.first) return 'first time talking';
  if (c.quest != null) return `quest "${c.quest}" is ${c.state || 'active'}`;
  if (c.stat != null) return `${c.stat} ${c.op || '>='} ${c.value ?? 1}`;
  return Object.entries(c).map(([k, v]) => `${k} ${v}`).join(', ');
}
export function describeTalkAction(a) {
  if (!a || typeof a !== 'object') return '';
  const v = a.value ?? a.item ?? a.name ?? '';
  switch (a.do) {
    case 'give': return `give ${a.n > 1 ? a.n + ' ' : ''}${v || 'coin'}`;
    case 'take': return `take ${a.n > 1 ? a.n + ' ' : ''}${v || 'coin'}`;
    case 'setGameFlag': return a.value === false ? `forget "${a.flag}"` : `remember "${a.flag ?? v}"`;
    case 'setVar': return `set ${a.var} to ${a.value}`;
    case 'addVar': return `${(+a.value || 0) < 0 ? 'lower' : 'raise'} ${a.var} by ${Math.abs(+a.value || 0)}`;
    case 'quest': return `start quest "${v}"`;
    case 'shop': return 'open the shop';
    case 'playCutscene': return `play cutscene "${v}"`;
    case 'startBattle': return 'start a battle';
    case 'setChannel': return `switch channel ${a.channel} ${a.value === false ? 'off' : 'on'}`;
    case 'pulse': return `pulse channel ${a.channel}`;
    case 'emote': return `emote ${v}`;
    case 'end': return 'end the talk';
    case 'heal': return 'heal the hero';
    case 'win': return 'win the level';
    default: return a.do + (v !== '' ? ' ' + v : '');
  }
}

// hub side: conditions, effects and speakers against a live ctx
function talkMemory(ctx) {
  const f = ctx.rules?.flags;
  if (f?.get) return { get: (k) => !!f.get(k), set: (k) => { try { f.set(k, true); } catch (e) {} } };
  const s = ctx.save; if (s?.active && s.getFlag) return { get: (k) => !!s.getFlag(k), set: (k) => { try { s.setFlag(k, true); } catch (e) {} } };
  const m = (ctx._talkMem ||= new Set()); return { get: (k) => m.has(k), set: (k) => { m.add(k); } };
}
const OPS = { '>=': (a, b) => a >= b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '<': (a, b) => a < b, '=': (a, b) => a === b, '==': (a, b) => a === b, '!=': (a, b) => a !== b };
function talkEnv(ctx, d) {
  const X = { ctx, inv: ctx.rules?.inventory || { get: () => 0 } };
  const have = (item) => { try { return haveItem(X, item); } catch (e) { return 0; } };
  const getVar = (n) => { try { return +ctx.rules?.vars?.get?.(n) || 0; } catch (e) { return 0; } };
  const mem = talkMemory(ctx);
  return {
    have, getVar, heroName: ctx.settings?.heroName || ctx.gameInfo?.game?.heroName || '',
    cond(c) {
      if (c.item != null) return have(c.item) >= Math.max(1, +(c.n ?? c.count ?? c.value) || 1);
      if (c.flag != null) { const on = ctx.rules?.flags?.get ? !!ctx.rules.flags.get(c.flag) : !!ctx.save?.getFlag?.(c.flag); return on === !(c.is === false || c.on === false || c.value === false); }
      if (c.var != null) return (OPS[c.op] || OPS['>='])(getVar(c.var), +c.value || 0);
      if (c.channel != null) return !!ctx.signals?.get?.(c.channel) === (c.on !== false && c.value !== false);
      if (c.first) return !mem.get('talked:' + d.key);
      if (c.quest != null) { const st = ctx.quests?.state(c.quest) || 'none'; const want = String(c.state || 'active'); return want === 'started' ? st !== 'none' : st === want; }
      if (c.stat != null) { const s = String(c.stat).toLowerCase(); let v; if (s === 'level') v = ctx.growth?.level ?? 1; else if (ctx.growth?.statOf?.(s)) v = ctx.growth.value(s); else if (/^sparks?$/.test(s)) v = +ctx.game?.coins || 0; else { const g = ctx.game || {}; v = +g[s.endsWith('s') ? s : s + 's'] || +g[s] || 0; } return (OPS[c.op] || OPS['>='])(v, +(c.value ?? 1) || 0); }
      if (c.level != null) { const v = ctx.growth?.level ?? 1; return (OPS[c.op] || OPS['>='])(v, +c.level || 1); }
      return true;
    },
    run(a) {
      const verb = a.do;
      if (verb === 'end') return 'end';
      if (verb === 'emote') { try { d.speaker?.entity?.emote?.(EMOTE_KINDS[a.value] || a.value || 'note', 1.6); } catch (e) {} return; }
      if (verb === 'quest') { const q = String(a.value ?? a.name ?? ''); try { ctx.quests?.start(q); } catch (e) { console.error(e); } return; }
      if (verb === 'questChoice') { ctx.quests?.choose(a.quest, +a.n || 0); return; }
      if (verb === 'memberJoin') { ctx.crew?.join(d.npc?.member); return; }
      if (verb === 'helperJoin') { ctx.helpers?.join(d.npc); return; } if (verb === 'helperLeave') { ctx.helpers?.leave(d.npc); return; }
      if (OLD_VERBS[verb]) { try { OLD_VERBS[verb](ctx, a, d.npc); } catch (e) { console.error(e); } return; }
      if (DEFERRED_VERBS.has(verb)) { d.after.push(a); return; }
      runTalkAction(ctx, a, d.npc);
    },
    onChoice(c) {
      if (c.ch === 'shop') { d.after.push({ do: 'shop' }); return true; }
      if (c.ch) { try { ctx.signals?.set?.(c.ch, true); } catch (e) { console.error(e); } }
      return false;
    },
    warn(msg) { try { ctx.rules?.debugLog && console.warn('[dialogue]', msg); } catch (e) {} },
  };
}
// what conversations of older RPG levels ask for
const OLD_VERBS = {
  rpgQuest: (c, a) => c.quests?.start(String(a.value ?? a.name ?? '')), rpgXp: (c, a) => c.growth?.giveXp(+a.value || 0, 'talk'), rpgItem: (c, a) => c.bag?.add(String(a.value ?? a.name ?? ''), Math.max(1, +a.n || 1)),
  rpgJoin: (c, a, npc) => c.helpers?.join(npc), rpgLeave: (c, a, npc) => c.helpers?.leave(npc), rpgHeal: (c) => c.game?.heal?.(c.game.maxHearts),
};
export function runTalkAction(ctx, a, owner) {
  if (a.do === 'shop') { try { owner?.openShop?.(); } catch (e) { console.error(e); } return; }
  if (ctx.rules?.run) { try { ctx.rules.run({ ...a }, owner ? { entity: owner } : undefined); } catch (e) { console.error('[dialogue]', e); } return; }
  // no rules system (bare harnesses): the common verbs by hand
  const g = ctx.game, v = a.value ?? a.item, n = Math.max(1, +a.n || 1);
  try {
    if (a.do === 'give' && /^coins?$/i.test(String(v || 'coin'))) g?.addCoins?.(n);
    else if (a.do === 'setGameFlag') ctx.save?.setFlag?.(a.flag ?? v, a.value !== false);
    else if (a.do === 'setChannel') ctx.signals?.set?.(a.channel, a.value !== false);
    else if (a.do === 'pulse') ctx.signals?.pulse?.(a.channel);
  } catch (e) { console.error(e); }
}
// who -> {name, color, voice, entity, def, part, hero}
export function resolveSpeaker(ctx, who, owner, fallbackName) {
  const w = String(who || '').trim();
  if (!w || w === '@self' || w === '@owner') return { name: owner?.displayName || fallbackName || 'Someone', color: owner?.color ?? 0x4d8dff, voice: owner?.voice || {}, entity: owner || null, def: owner?.def || null, part: owner?.part || null };
  if (w === '@hero' || /^(hero|you|player)$/i.test(w)) return { name: ctx.settings?.heroName || 'You', color: 0xff8a3d, voice: { pitch: 1.15, rate: 1.05 }, entity: ctx.player || null, hero: true };
  const lw = w.toLowerCase();
  const hub = ctx._npcHub;
  for (const e of hub?.npcs || []) { if (e.alive === false) continue; if (String(e.displayName || '').toLowerCase() === lw || e.tag === w || (e.tags || []).includes(lw.replace(/\s+/g, '_'))) return { name: e.displayName, color: e.color, voice: e.voice || {}, entity: e, def: e.def || null, part: e.part || null }; }
  let h = 0; for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0;
  const VOICE_COLORS = [0x8a6bff, 0x2fb8a6, 0xe86a92, 0x5b8def, 0xd9862b, 0x6aa84f];
  return { name: w, color: VOICE_COLORS[h % VOICE_COLORS.length], voice: { pitch: 0.85 + (h % 7) * 0.05 }, entity: null, voiceOnly: true };
}
export const findDialogue = (ctx, name) => { if (name == null || name === '') return null; const d = ctx.level?.ext?.dialogues; return d && Object.prototype.hasOwnProperty.call(d, name) ? d[name] : null; };

// ------------------------------------------------------------------ hub
export function npcHub(ctx) {
  let hub = ctx._npcHub;
  if (!hub || hub.obj !== ctx.objectives) { hub = ctx._npcHub = createHub(ctx); }
  return hub;
}
function createHub(ctx) {
  const nav = panelNav({ input: () => ctx.input, id: 'npc' });
  const H = {
    nav,
    obj: ctx.objectives, npcs: new Set(), inter: new Set(), flags: new Set(), near: null, panel: null, dlg: null, shop: null,
    lastT: -1, cool: 0, version: 0,
    add(e) { H.inter.add(e); if (e.isNPC) H.npcs.add(e); },
    remove(e) { H.inter.delete(e); H.npcs.delete(e); H.flags.delete(e); if (H.panel?.owner === e) H.closePanel(); if (H.near === e) H.near = null; },
    get busy() { return !!H.panel; },
    openPanel(panel) { if (H.panel) H.closePanel(); H.panel = panel; H.version++; nav.open({ pointer: panel.pointer !== false, kind: panel.kind }); /* F2: a uiStack modal (cursor free, Esc = this panel's back) */ try { ctx.events?.emit('dialogue', { open: true, kind: panel.kind }); } catch (e) {} },
    closePanel() {
      const p = H.panel; if (!p) return; H.panel = null; H.dlg = p.kind === 'dialogue' ? null : H.dlg; if (p.kind === 'shop') H.shop = null; nav.close();
      H.cool = 0.3; H.version++;
      try { p.onClose?.(); } catch (e) { console.error(e); }
      try { ctx.events?.emit('dialogue', { open: false, kind: p.kind }); } catch (e) {}
    },
    // Start a conversation from parsed legacy lines ([{text, choices:[{label, ch, reply}]}]). opts.onEnd(choiceOrNull)
    openDialogue(npc, script, opts = {}) {
      if (!Array.isArray(script) || !script.length) script = [{ text: '...', choices: [] }];
      return H.openTree(npc, legacyToTree(script), { ...opts, legacy: true });
    },
    // Play a named dialogue of the level (ext.dialogues) or a tree object. -> dialogue state | null
    playDialogue(name, npc = null, opts = {}) {
      const tree = typeof name === 'string' ? findDialogue(ctx, name) : name;
      if (!tree) return null;
      return H.openTree(npc, tree, { key: typeof name === 'string' ? name : opts.key, ...opts });
    },
    // V2-09: one runner for trees and legacy scripts. opts: {name, color, voice, key (talk memory), start (node id), onEnd(picked, d)}
    openTree(npc, tree, opts = {}) {
      const d = { npc, opts, lines: null, i: 0, shown: 0, wait: 0, sel: 0, picked: null, chose: false, blip: 0, after: [], key: String(opts.key ?? npc?.tag ?? npc?.displayName ?? opts.name ?? 'talk'), speaker: null, lineId: 0 };
      const env = talkEnv(ctx, d);
      env.fmt = (t) => formatLine(t, env);
      const run = createTalk(tree, env); d.run = run; d.lines = run.history;
      const EMPTY = { text: '', segs: [], slow: new Set(), choices: [], who: '' };
      const line = () => run.cur || EMPTY;
      Object.defineProperty(d, 'line', { get: line });
      Object.defineProperty(d, 'text', { get: () => line().text });
      Object.defineProperty(d, 'choices', { get: () => (d.shown >= line().text.length ? line().choices : []) });
      Object.defineProperty(d, 'typing', { get: () => d.shown < line().text.length });
      Object.defineProperty(d, 'name', { get: () => d.speaker?.name || opts.name || npc?.displayName || 'Someone' });
      Object.defineProperty(d, 'color', { get: () => d.speaker?.color ?? opts.color ?? npc?.color ?? 0x4d8dff });
      Object.defineProperty(d, 'voice', { get: () => d.speaker?.voice || opts.voice || npc?.voice || {} });
      d.glyph = opts.glyph || '';
      const onLine = () => { // a new line is up: speaker, emote, counters
        d.shown = 0; d.sel = 0; d.wait = 0; d.lineId++;
        const L = run.cur; if (!L) return;
        d.speaker = resolveSpeaker(ctx, L.who, npc, opts.name);
        if (L.emote) { const ent = d.speaker.entity; try { ent?.emote?.(EMOTE_KINDS[L.emote] || L.emote, 2.2); } catch (e) {} }
      };
      run.start(opts.start);
      if (run.done && !d.after.length) { // nothing to say (every line behind a false condition)
        if (npc?.say) { try { npc.say('...', 1.5); } catch (e) {} }
        try { opts.onEnd?.(null, d); } catch (e) { console.error(e); }
        H._runAfter(d);
        return null;
      }
      if (run.done) { H._runAfter(d); return null; }
      onLine();
      d._onLine = onLine;
      H.dlg = d;
      H.openPanel({
        kind: 'dialogue', owner: npc,
        step(dt, k) {
          const L = line(), n = L.text.length;
          if (d.shown < n) {
            if (d.wait > 0) d.wait -= dt;
            else {
              const slow = L.slow && L.slow.has(Math.floor(d.shown)) ? 0.32 : 1;
              const rate = 55 * (d.voice.rate || 1) * slow; const before = Math.floor(d.shown); d.shown = Math.min(n, d.shown + rate * dt); const after = Math.floor(d.shown);
              for (let c = before; c < after; c++) {
                const ch = L.text[c];
                if ('.!?'.includes(ch) && c < n - 1 && L.text[c + 1] === ' ') { d.wait = 0.16; d.shown = c + 1; break; }
                if (ch === ',' && c < n - 1) { d.wait = 0.06; d.shown = c + 1; break; }
                if (ch !== ' ' && ++d.blip % 2 === 0) { try { ctx.audio?.play('ui', { pitch: (d.voice.pitch || 1) * (0.82 + Math.random() * 0.36), volume: 0.45 }); } catch (e) {} }
              }
            }
            if (k.close) { H.closePanel(); return; }
            if (k.adv || k.digit >= 0 || d.click != null) { d.shown = n; d.wait = 0; d.click = null; }
            return;
          }
          const ch = L.choices;
          if (k.close) { H.closePanel(); return; }
          if (ch.length) {
            const mv = k.dy || k.dx; // choices: W/S and A/D both step
            if (mv) { const s2 = navStep(d.sel, mv, ch.length, k.rep); if (s2 !== d.sel) { d.sel = s2; sfx('ui', 1.3); } }
            if (d.hover != null) { if (d.hover !== d.sel && d.hover >= 0 && d.hover < ch.length) { d.sel = d.hover; sfx('ui', 1.3); } d.hover = null; }
            let pick = -1; if (k.digit >= 0 && k.digit < ch.length) pick = k.digit; else if (k.adv) pick = d.sel;
            if (d.click != null) { pick = d.click >= 0 ? d.click : -1; d.click = null; }
            if (pick >= 0) H._choose(d, pick);
            return;
          }
          if (k.adv || d.click != null) { d.click = null; H._next(d); }
        },
        onClose() {
          if (run.steps > 0) talkMemory(ctx).set('talked:' + d.key);
          try { opts.onEnd?.(d.picked, d); } catch (e) { console.error(e); }
          H._runAfter(d);
        },
      });
      return d;
    },
    _runAfter(d) {
      const list = d.after.splice(0); if (!list.length) return;
      for (const a of list) runTalkAction(ctx, a, d.npc);
    },
    _choose(d, k) {
      const c = d.line.choices[k]; if (!c) return;
      d.picked = c; d.chose = true; sfx('ui', 1.6);
      d.run.choose(k); d.i++;
      if (d.run.done) { H.closePanel(); return; }
      d._onLine?.();
    },
    _next(d) {
      d.run.next();
      if (d.run.done) { H.closePanel(); return; }
      d.i++; sfx('ui', 0.9); d._onLine?.();
    },
    // called by every interactable's update(); runs once per substep
    tick(dt) {
      // Some actors update in a temporary gravity frame. The other
      // interactables may still be in scene space. World calls us again
      // after the actors, before player input, with a consistent frame.
      if (ctx.worldRef?.gravity?.inFrame) return;
      const t = ctx.time; if (t === H.lastT) return; H.lastT = t;
      if (H.cool > 0) H.cool -= dt;
      const inp = ctx.input; const p = ctx.player;
      if (H.panel) {
        const owner = H.panel.owner;
        // A large readable sign can legitimately open beyond the usual 9 m.
        const reach = owner?.isSign ? Math.max(9, (owner.talkRange || 0) + .5) : 9;
        if (owner?.alive === false || (owner?.isSign && owner.inactive) || !p || p.dead ||
            (owner?.pos && p.pos.distanceTo(owner.pos) > reach)) { H.closePanel(); return; }
        const k = substepKeys(inp);
        lockInput(inp);
        // Signs use their own view of the writing. The conversation angle
        // still belongs to speaking characters and stalls.
        if (owner?.pos && p?.pos) {
          const to=intoBody(ctx,p,_v.subVectors(owner.pos,p.pos));
          const fy = Math.atan2(to.x,to.z);
          if (!owner.isSign || to.x * to.x + to.z * to.z > .0001) p.yaw += clampA(wrapA(fy - p.yaw), 8 * dt);
          const cam = ctx.camera; if (!owner.isSign && cam && Number.isFinite(cam.yaw)) cam.yaw += clampA(wrapA(fy + (H.panel.kind === 'shop' ? 0.2 : 0.6) - cam.yaw), 3 * dt);
        }
        try { H.panel.step?.(dt, k); } catch (e) { console.error('[npc panel]', e); H.closePanel(); }
        return;
      }
      if (nav.isOpen) nav.close();
      // nearest interactable in reach (prompt bubble + action)
      let best = null, bd = Infinity;
      if (p && !p.dead && !p.mounted) {
        for (const e of H.inter) {
          if (e.alive === false || e.inactive || !e.pos || e.canInteract?.() === false) continue;
          const r=e.talkRange??2.2, delta=intoBody(ctx,p,_v.subVectors(e.pos,p.pos));
          if (delta.y>1.6 || delta.y< -2.4) continue;
          const side=ctx.kits?.view?.sideReach?.(delta.x,delta.z), d2=side!=null?side*side:delta.x*delta.x+delta.z*delta.z; if (d2 < r * r && d2 < bd) { bd = d2; best = e; }
        }
      }
      H.near = best;
      if (best && H.cool <= 0 && inp?.action?.pressed) {
        const lo = p.loadout;
        if (!lo?.carry?.item || best.acceptsCarry?.(lo.carry.item)) {
          inp.action.pressed = false; if (inp.attack) inp.attack.pressed = false; if (inp.spin) inp.spin.pressed = false;
          try { best.interact(); } catch (e) { console.error('[npc interact]', e); }
          ctx.inside?.used(best.isFixture ? best.entity : best);
        }
      }
    },
  };
  // a controller's presses this frame. In a conversation B goes on, like the button that started it; in a shop it leaves
  let padSet = null, padFor = null; const press = (c, on) => { if (on) (padSet ||= new Set()).add(c); }, pads = { talk: padKeys(press, { 1: 'Enter' }), other: padKeys(press) };
  const padSteps = () => { const p = H.panel.kind === 'dialogue' ? pads.talk : pads.other; if (padFor !== H.panel || nav.covered) { padFor = nav.covered ? null : H.panel; p.reset(); } padSet = null; p.poll(); return padSet; };
  // once per render frame: MenuNav edges -> the open panel
  H.frame = (dt) => {
    if (!H.panel) { if (nav.isOpen) nav.close(); return; }
    const e = nav.update(dt), g = padSteps(), go = nav.pressed('action') && H.panel.kind === 'dialogue' && !nav.covered; // Interact, which began the talk, goes on too
    if (go) { e.confirm = e.any = true; e.tabPrev = e.tabNext = false; }
    if (!e.any && !(e.pick >= 0) && !g) return;
    if (g) { e.confirm ||= g.has('Enter'); e.back ||= g.has('Escape'); e.dx ||= +g.has('ArrowRight') - +g.has('ArrowLeft'); e.dy ||= +g.has('ArrowDown') - +g.has('ArrowUp'); }
    const k = { adv: e.confirm, act: e.confirm, close: e.back, jump: false, digit: e.pick, up: e.dy < 0, down: e.dy > 0, left: e.dx < 0, right: e.dx > 0,
      dx: e.dx, dy: e.dy, rx: e.rx, ry: e.ry, rep: e.dy ? e.ry : e.rx, tabPrev: e.tabPrev, tabNext: e.tabNext, frame: true };
    try { H.panel.step?.(0, k); } catch (err) { console.error('[npc panel]', err); H.closePanel(); }
  };
  H.unhook = frameHook(ctx, 'npcMenu', (dt) => { if (ctx._npcHub === H) H.frame(dt); else if (nav.isOpen) nav.close(); }, () => nav.close());
  const sfx = (n, pitch) => { try { ctx.audio?.play(n, { pitch, volume: 0.5 }); } catch (e) {} };
  return H;
}
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const clampA = (a, m) => (a > m ? m : a < -m ? -m : a);
// per substep: only the number-key quick pick (a press edge latched by play/Input, never repeats); navigation is per frame (H.frame)
function substepKeys(inp) {
  const k = { adv: false, act: false, close: false, jump: false, up: false, down: false, left: false, right: false, dx: 0, dy: 0, rx: false, ry: false, rep: false, digit: -1, tabPrev: false, tabNext: false, frame: false };
  if (inp) k.digit = Number.isInteger(inp.spellSel) ? inp.spellSel : -1;
  return k;
}
const LOCK = ['jump', 'crouch', 'action', 'dive', 'run', 'spin', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'respawn'];
export function lockInput(inp) {
  if (!inp) return;
  if (inp.move) { inp.move.x = 0; inp.move.z = 0; }
  if (inp.moveTap) { inp.moveTap.x = 0; inp.moveTap.z = 0; }
  if (inp.look) { inp.look.dx = 0; inp.look.dy = 0; } // arrow keys navigate the panel: they must not also orbit the camera
  if (Number.isFinite(inp.zoom)) inp.zoom = 0;
  for (const n of LOCK) { const s = inp[n]; if (s) { s.pressed = false; s.held = false; if ('released' in s) s.released = false; } }
  inp.spellSel = -1; inp.spellCycle = 0;
}

// ------------------------------------------------------------------ townsfolk rig (shared geometries, cached materials)
const GEO = new Map();
function G(key, make) { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; }
const sphereG = (r, sx = 1, sy = 1, sz = 1) => G(`s${r}_${sx}_${sy}_${sz}`, () => { const g = new THREE.SphereGeometry(r, 16, 12); g.scale(sx, sy, sz); return g; });
const capG = (r, len) => G(`c${r}_${len}`, () => { const g = new THREE.CapsuleGeometry(r, len, 4, 10); g.translate(0, -(len / 2 + r), 0); return g; }); // hangs down from origin
const cylG = (rt, rb, h, seg = 16) => G(`y${rt}_${rb}_${h}_${seg}`, () => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(0, h / 2, 0); return g; });
const coneG = (r, h, seg = 14) => G(`k${r}_${h}_${seg}`, () => { const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); return g; });
const boxG = (w, h, d) => G(`b${w}_${h}_${d}`, () => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return g; });
const torusG = (R, r) => G(`t${R}_${r}`, () => { const g = new THREE.TorusGeometry(R, r, 8, 20); g.rotateX(Math.PI / 2); return g; });

// look: { fr, skin, body, legs, accent, hair, hat, eyes, shape:'bean'|'round'|'tall'|'box'|'robot'|'ghost'|'stout', h, extras:[...], prop }
// extras: apron beard mustache cape pack scarf belt goggles bow ears_cat ears_bunny ears_round nose_long tail antenna
//         eyepatch collar shoulder vest skirt glow_core
// hats: cap tophat wizard witch tricorn cowboy helmet visor chef crown beanie bandana headband hood straw miner flower
//       halo horns sweatband none
// props: staff broom wrench basket lantern spear ball scroll mug flag book fish pickaxe umbrella clipboard tray hammer whistle
export function townsfolk(kit, look = {}) {
  const F = fkit(kit, look.fr || 'meadow');
  const M = (c) => (c == null ? F.m('base') : typeof c === 'string' ? F.m(c) : kit.mat(c));
  const mesh = (g, c, x = 0, y = 0, z = 0) => { const m = kit.mesh(g, M(c)); m.position.set(x, y, z); return m; };
  const skin = look.skin ?? 0xffd9b3, body = look.body ?? 'base', legsC = look.legs ?? 'dark', acc = look.accent ?? 'accent', hair = look.hair ?? 0x5a3a24;
  const shape = look.shape || 'bean', ex = new Set(look.extras || []);
  const root = new THREE.Group(); const bod = new THREE.Group(); root.add(bod);
  const refs = { bod };
  const hip = shape === 'ghost' ? 0.2 : 0.42;
  // The shared shoes sit just forward of the ankle. Custom rigs keep their
  // own pivots and can still use the same stride and gesture timing.
  if (shape !== 'ghost') {
    refs.shoeHip = hip;
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.13, hip, 0);
      leg.add(mesh(capG(0.085, shape === 'stout' ? 0.14 : 0.2), legsC));
      const foot = mesh(sphereG(0.1, 1, 0.6, 1.4), look.shoes ?? 'dark', 0, -hip + 0.04, 0.04); leg.add(foot);
      bod.add(leg); refs[sx < 0 ? 'legL' : 'legR'] = leg;
    }
  }
  // torso
  let topY;
  if (shape === 'box' || shape === 'robot') { const t = kit.roundedBox(0.56, 0.52, 0.4, 0.08, M(body)); t.position.y = hip - 0.04; bod.add(t); topY = hip + 0.48; }
  else if (shape === 'ghost') { bod.add(mesh(coneG(0.36, 0.8, 16), body, 0, 0.05)); bod.add(mesh(sphereG(0.36, 1, 0.7, 1), body, 0, 0.5)); topY = 0.86; }
  else if (shape === 'round' || shape === 'stout') { bod.add(mesh(sphereG(0.34, 1, shape === 'stout' ? 0.85 : 1, 0.92), body, 0, hip + 0.24)); topY = hip + 0.5; }
  else if (shape === 'tall') { bod.add(mesh(cylG(0.2, 0.27, 0.62), body, 0, hip - 0.05)); topY = hip + 0.55; }
  else { bod.add(mesh(sphereG(0.28, 1, 1.25, 0.9), body, 0, hip + 0.27)); topY = hip + 0.55; }
  if (ex.has('apron')) bod.add(mesh(boxG(0.34, 0.4, 0.04), look.apron ?? 'light', 0, hip - 0.02, 0.27));
  if (ex.has('vest')) { for (const sx of [-1, 1]) bod.add(mesh(boxG(0.12, 0.36, 0.04), acc, sx * 0.12, hip + 0.1, 0.27)); }
  if (ex.has('belt')) bod.add(mesh(torusG(0.29, 0.04), look.beltC ?? 'trim', 0, hip + 0.12));
  if (ex.has('skirt')) bod.add(mesh(coneG(0.36, 0.34, 14), acc, 0, hip - 0.12));
  if (ex.has('glow_core')) { const c = mesh(sphereG(0.08), 'glow', 0, hip + 0.28, 0.27); c.castShadow = false; bod.add(c); }
  if (ex.has('cape')) { const c = mesh(boxG(0.5, 0.62, 0.04), look.capeC ?? acc, 0, hip - 0.1, -0.27); c.rotation.x = 0.12; bod.add(c); }
  if (ex.has('pack')) { const pk = kit.roundedBox(0.36, 0.38, 0.2, 0.06, M(acc)); pk.position.set(0, hip + 0.06, -0.3); bod.add(pk); }
  if (ex.has('scarf')) bod.add(mesh(torusG(0.2, 0.06), look.scarfC ?? acc, 0, topY - 0.05));
  if (ex.has('collar')) bod.add(mesh(torusG(0.18, 0.045), 'light', 0, topY - 0.04));
  if (ex.has('shoulder')) for (const sx of [-1, 1]) bod.add(mesh(sphereG(0.12, 1, 0.6, 1), 'metal', sx * 0.3, topY - 0.08));
  if (ex.has('tail')) { const t = mesh(sphereG(0.1, 1, 1, 1.6), look.tailC ?? hair, 0, hip + 0.1, -0.32); bod.add(t); }
  // arms
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * (shape === 'round' || shape === 'stout' ? 0.36 : 0.3), topY - 0.1, 0);
    arm.add(mesh(capG(0.07, 0.24), look.sleeves ?? body));
    arm.add(mesh(sphereG(0.085), look.hands ?? skin, 0, -0.42, 0));
    arm.rotation.z = sx * 0.18;
    bod.add(arm); refs[sx < 0 ? 'armL' : 'armR'] = arm;
  }
  // held prop (right hand)
  if (look.prop) { const pr = propMesh(kit, F, M, look.prop); if (pr) { pr.position.set(0, -0.44, 0.06); refs.armR.add(pr); } }
  // head
  const head = new THREE.Group(); head.position.y = topY; bod.add(head); refs.head = head;
  const hr = look.headR ?? (shape === 'robot' ? 0 : 0.3);
  if (shape === 'robot') { const hb = kit.roundedBox(0.48, 0.4, 0.42, 0.1, M(look.headC ?? 'metal')); hb.position.y = 0.02; head.add(hb); }
  else if (shape !== 'ghost') head.add(mesh(sphereG(hr, 1, 0.95, 0.95), skin, 0, hr * 0.92));
  const hy = shape === 'robot' ? 0.22 : shape === 'ghost' ? -0.05 : hr * 0.92; // head centre
  const eyes = F.eyes(look.eyes || (shape === 'robot' ? 'visor' : 'round'));
  eyes.position.set(0, hy + 0.02, shape === 'robot' ? 0.22 : shape === 'ghost' ? 0.33 : hr * 0.86); eyes.scale.setScalar(shape === 'robot' ? 0.8 : 0.7); head.add(eyes);
  refs.eyes = eyes;
  if (shape !== 'robot' && shape !== 'ghost' && !look.noHair) head.add(mesh(sphereG(hr * 1.04, 1, 0.62, 1), hair, 0, hy + hr * 0.25, -0.03));
  if (ex.has('beard')) head.add(mesh(sphereG(0.2, 1.1, 0.9, 0.7), look.beardC ?? hair, 0, hy - 0.22, hr * 0.62));
  if (ex.has('mustache')) for (const sx of [-1, 1]) { const m = mesh(sphereG(0.07, 1.6, 0.6, 0.6), look.beardC ?? hair, sx * 0.08, hy - 0.1, hr * 0.92); m.rotation.z = sx * 0.3; head.add(m); }
  if (ex.has('nose_long')) { const n = mesh(coneG(0.06, 0.22, 8), skin, 0, hy - 0.04, hr * 0.9); n.rotation.x = Math.PI / 2; head.add(n); }
  else if (shape !== 'robot' && shape !== 'ghost') head.add(mesh(sphereG(0.05), look.noseC ?? skin, 0, hy - 0.06, hr * 0.97));
  if (ex.has('goggles')) { for (const sx of [-1, 1]) { const gg = mesh(torusG(0.08, 0.025), 'metal', sx * 0.12, hy + 0.16, hr * 0.8); gg.rotation.x = Math.PI / 2 - 0.3; head.add(gg); } }
  if (ex.has('eyepatch')) head.add(mesh(boxG(0.14, 0.12, 0.04), 0x1b1530, 0.12, hy - 0.04, hr * 0.92));
  if (ex.has('ears_cat')) for (const sx of [-1, 1]) { const e = mesh(coneG(0.09, 0.18, 4), hair, sx * 0.18, hy + hr * 0.7); e.rotation.z = -sx * 0.3; head.add(e); }
  if (ex.has('ears_bunny')) for (const sx of [-1, 1]) { const e = mesh(sphereG(0.07, 0.8, 2.6, 0.6), hair, sx * 0.12, hy + hr + 0.16); e.rotation.z = -sx * 0.15; head.add(e); }
  if (ex.has('ears_round')) for (const sx of [-1, 1]) head.add(mesh(sphereG(0.09, 1, 1, 0.5), hair, sx * 0.24, hy + hr * 0.7));
  if (ex.has('antenna')) { head.add(mesh(cylG(0.015, 0.015, 0.25, 6), 'metal', 0, hy + 0.2)); const b = mesh(sphereG(0.05), 'glow', 0, hy + 0.47); b.castShadow = false; head.add(b); }
  const hatY = shape === 'robot' ? 0.42 : shape === 'ghost' ? 0.3 : hy + hr * 0.7;
  const hat = hatMesh(kit, F, M, look.hat, look.hatC ?? acc, look.hatC2 ?? 'trim');
  if (hat) { hat.position.y = hatY; head.add(hat); }
  const h = look.h ?? 1.5, s = h / 1.5; root.scale.setScalar(s);
  root.userData.refs = refs; root.userData.npcHeight = (hatY + topY + (hat ? 0.28 : 0.05)) * s;
  return root;
}
function hatMesh(kit, F, M, kind, c, c2) {
  if (!kind || kind === 'none') return null;
  const g = new THREE.Group(); const add = (geo, col, x = 0, y = 0, z = 0) => { const m = kit.mesh(geo, M(col)); m.position.set(x, y, z); g.add(m); return m; };
  switch (kind) {
    case 'cap': add(sphereG(0.3, 1, 0.55, 1), c, 0, 0); add(cylG(0.2, 0.2, 0.03), c2, 0, 0.02, 0.24).scale.set(1, 1, 0.8); break;
    case 'tophat': add(cylG(0.38, 0.38, 0.03, 20), c, 0, 0); add(cylG(0.22, 0.22, 0.42, 18), c, 0, 0.02); add(cylG(0.225, 0.225, 0.07, 18), c2, 0, 0.06); break;
    case 'wizard': add(cylG(0.4, 0.4, 0.03, 20), c, 0, 0); { const k = add(coneG(0.27, 0.65, 14), c, 0, 0.02); k.rotation.z = 0.15; } add(sphereG(0.05), 'glow', 0.06, 0.4, 0.2); break;
    case 'witch': add(cylG(0.44, 0.44, 0.03, 20), c, 0, 0); { const k = add(coneG(0.24, 0.6, 12), c, 0, 0.02); k.rotation.x = -0.25; } add(cylG(0.245, 0.245, 0.07, 14), c2, 0, 0.03); break;
    case 'tricorn': { const b = add(cylG(0.4, 0.42, 0.12, 3), c, 0, 0); b.rotation.y = Math.PI; } add(sphereG(0.26, 1, 0.6, 1), c, 0, 0.06); add(torusG(0.39, 0.025), c2, 0, 0.1); break;
    case 'cowboy': add(cylG(0.46, 0.46, 0.03, 20), c, 0, 0).scale.set(1, 1, 0.85); add(cylG(0.2, 0.24, 0.26, 16), c, 0, 0.02); add(cylG(0.245, 0.245, 0.05, 16), c2, 0, 0.04); break;
    case 'helmet': add(sphereG(0.33, 1, 0.75, 1), c, 0, -0.04); add(boxG(0.06, 0.1, 0.5), c2, 0, 0.18); break;
    case 'visor': add(torusG(0.3, 0.04), c, 0, -0.05); { const v = add(boxG(0.42, 0.12, 0.05), 'glow', 0, -0.2, 0.26); v.castShadow = false; } break;
    case 'chef': add(cylG(0.22, 0.2, 0.22, 16), 0xffffff, 0, 0); add(sphereG(0.27, 1, 0.65, 1), 0xffffff, 0, 0.28); break;
    case 'crown': add(cylG(0.24, 0.22, 0.14, 8), 'trim', 0, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(coneG(0.05, 0.14, 4), 'trim', Math.sin(a) * 0.21, 0.13, Math.cos(a) * 0.21); } add(sphereG(0.04), c, 0, 0.08, 0.24); break;
    case 'beanie': add(sphereG(0.32, 1, 0.7, 1), c, 0, -0.02); add(torusG(0.3, 0.05), c2, 0, 0.0); add(sphereG(0.08), c2, 0, 0.24); break;
    case 'bandana': add(sphereG(0.315, 1, 0.55, 1), c, 0, -0.02); { const k = add(coneG(0.08, 0.2, 6), c, 0, -0.05, -0.3); k.rotation.x = -1.8; } break;
    case 'headband': add(torusG(0.3, 0.04), c, 0, -0.06); { const k = add(boxG(0.05, 0.22, 0.03), c, 0.06, -0.24, -0.3); k.rotation.z = 0.4; } break;
    case 'hood': add(sphereG(0.34, 1, 1, 1), c, 0, -0.17, -0.12); add(torusG(0.25, 0.05), c, 0, -0.32, 0.12).rotation.x = 0.35; break;
    case 'straw': add(cylG(0.5, 0.5, 0.03, 18), 0xf2d98d, 0, 0); add(cylG(0.18, 0.22, 0.18, 14), 0xf2d98d, 0, 0.02); add(cylG(0.225, 0.225, 0.05, 14), c, 0, 0.04); break;
    case 'miner': add(sphereG(0.32, 1, 0.65, 1), c, 0, -0.02); { const l = add(cylG(0.07, 0.07, 0.06, 10), 'glow', 0, 0.08, 0.28); l.rotation.x = Math.PI / 2; l.castShadow = false; } break;
    case 'flower': for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(sphereG(0.06), c, 0.18 + Math.cos(a) * 0.07, 0.02 + Math.sin(a) * 0.07, 0.1); } add(sphereG(0.045), 'trim', 0.18, 0.02, 0.12); break;
    case 'halo': { const t = add(torusG(0.2, 0.025), 'glow', 0, 0.18); t.castShadow = false; } break;
    case 'horns': for (const sx of [-1, 1]) { const k = add(coneG(0.06, 0.22, 8), c, sx * 0.18, 0); k.rotation.z = -sx * 0.5; } break;
    case 'sweatband': add(torusG(0.305, 0.05), c, 0, -0.08); break;
    default: return null;
  }
  return g;
}
function propMesh(kit, F, M, kind) {
  const g = new THREE.Group(); const add = (geo, col, x = 0, y = 0, z = 0) => { const m = kit.mesh(geo, M(col)); m.position.set(x, y, z); g.add(m); return m; };
  switch (kind) {
    case 'staff': add(cylG(0.03, 0.03, 1.1, 6), 'wood', 0, -0.45); { const o = add(sphereG(0.09), 'glow', 0, 0.68); o.castShadow = false; } break;
    case 'broom': add(cylG(0.025, 0.025, 1.0, 6), 'wood', 0, -0.2); add(coneG(0.13, 0.3, 8), 0xd9b25a, 0, -0.41); break; // bristles rest on the ground, fanned out at the bottom
    case 'wrench': add(boxG(0.05, 0.36, 0.03), 'metal', 0, -0.1); add(torusG(0.06, 0.02), 'metal', 0, 0.28).rotation.x = 0; break;
    case 'basket': add(cylG(0.14, 0.1, 0.14, 10), 0xc98a4b, 0, -0.12); add(sphereG(0.05), 0xff5a5a, 0.04, 0.04); add(sphereG(0.05), 0xffd23f, -0.04, 0.03); break;
    case 'lantern': add(cylG(0.09, 0.09, 0.18, 6), 'metal', 0, -0.24); { const l = add(sphereG(0.07), 'glow', 0, -0.15); l.castShadow = false; } break;
    case 'spear': add(cylG(0.025, 0.025, 1.2, 6), 'wood', 0, -0.5); add(coneG(0.05, 0.18, 6), 'metal', 0, 0.7); break;
    case 'ball': add(sphereG(0.14), 'accent', 0, -0.06, 0.08); break;
    case 'scroll': { const s = add(cylG(0.05, 0.05, 0.28, 8), 'light', -0.14, -0.04); s.rotation.z = Math.PI / 2; } break;
    case 'mug': add(cylG(0.07, 0.07, 0.14, 10), 'trim', 0, -0.08); add(cylG(0.065, 0.065, 0.02, 10), 0xffffff, 0, 0.06); break;
    case 'flag': add(cylG(0.02, 0.02, 0.9, 6), 'metal', 0, -0.3); add(boxG(0.02, 0.22, 0.32), 'accent', 0, 0.36, 0.16); break;
    case 'book': add(boxG(0.22, 0.28, 0.06), 'accent', 0, -0.16, 0.04); break;
    case 'fish': add(sphereG(0.08, 2, 1, 0.6), 0x7fc8ff, 0, -0.1, 0.05); add(coneG(0.06, 0.1, 4), 0x7fc8ff, 0.2, -0.1, 0.05).rotation.z = Math.PI / 2; break;
    case 'pickaxe': add(cylG(0.025, 0.025, 0.7, 6), 'wood', 0, -0.25); { const h = add(boxG(0.5, 0.06, 0.06), 'metal', 0, 0.42); h.rotation.z = 0.15; } break;
    case 'umbrella': add(cylG(0.02, 0.02, 0.9, 6), 'dark', 0, -0.2); add(coneG(0.45, 0.22, 10), 'accent', 0, 0.62); break;
    case 'clipboard': add(boxG(0.2, 0.28, 0.03), 'wood', 0, -0.18, 0.05); add(boxG(0.16, 0.2, 0.01), 0xffffff, 0, -0.15, 0.07); break;
    case 'hammer': add(cylG(0.03, 0.03, 0.5, 6), 'wood', 0, -0.2); add(boxG(0.26, 0.14, 0.14), 'metal', 0, 0.28); break;
    case 'whistle': add(sphereG(0.05, 1.4, 1, 1), 'trim', 0, -0.04, 0.08); break;
    case 'tray': add(cylG(0.2, 0.2, 0.02, 14), 'metal', 0, 0.0, 0.1); add(cylG(0.05, 0.05, 0.1, 8), 0xffffff, 0.05, 0.02, 0.1); break;
    default: return null;
  }
  return g;
}
// floating quest markers ('!' gold = has a quest, '!' green = ready to hand in, '...' = quest under way)
function markerMesh(kit, kind) {
  const g = new THREE.Group();
  const col = kind === 'ready' ? 0x5ef07a : kind === 'busy' ? 0xffffff : 0xffd23f;
  const m = kit.mat(col, { emissive: col, emissiveIntensity: 0.6 });
  if (kind === 'busy') { for (let i = -1; i <= 1; i++) { const d = new THREE.Mesh(sphereG(0.07), m); d.position.set(i * 0.17, 0.1, 0); g.add(d); } }
  else { const bar = new THREE.Mesh(boxG(0.13, 0.36, 0.13), m); bar.position.y = 0.2; const dot = new THREE.Mesh(boxG(0.13, 0.13, 0.13), m); g.add(bar, dot); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

// ------------------------------------------------------------------ the NPC actor
const OUCH = ['Hey!', 'Ow! Rude!', 'Help!', 'Eek!', 'What was that for?!'];
const HAPPY = ['Thank you!', 'Wonderful!', 'You did it!'];
export class NPC extends Actor {
  constructor(part, ctx, rec) {
    const s = Array.isArray(part.scale) ? +part.scale[0] || 1 : 1;
    super(part, ctx, { radius: 0.38 * s, height: (rec.height ?? 1.5) * s, hp: Infinity, stompable: false, contactDamage: 0, gravity: rec.idle === 'float' ? 0 : 40 });
    const P = part.props || {};
    this.rec = rec; this.isNPC = true; this.isEnemy = false; this.noPush = true;
    this.refs = this.object3D.userData.refs || {};
    this.displayName = str(P.name).trim() || rec.label;
    this.tag = str(P.tag).trim() || rec.id;
    this.tags = [this.tag, rec.id, 'npc', 'townsfolk', rec.franchise, ...(rec.tags || []), this.displayName.toLowerCase().replace(/\s+/g, '_')].filter(Boolean);
    this.color = rec.color ?? fkit(ctx.kit, rec.franchise || 'meadow').pal.accent;
    this.voice = { pitch: 1, rate: 1, ...(rec.voice || {}) };
    this.dialogueName = str(P.dialogue).trim() || null; // V2-09: a level dialogue tree by name (ext.dialogues)
    this.script = parseScript(P.lines ?? rec.lines);
    this.busyScript = parseScript(P.busy || rec.busy || '');
    this.thanksScript = parseScript(P.thanks || rec.thanks || '');
    this.barkText = str(P.bark ?? rec.bark);
    this.questCh = str(P.quest).trim() || null; this.doneCh = str(P.done).trim() || null;
    this.wants = str(P.wants).trim() || null; this.escort = !!P.escort; this.shopId = str(P.shop).trim() || null;
    this.flees = P.flee !== false;
    this.wanderR = clamp(+(P.wander ?? rec.wander ?? 3) || 0, 0, 30);
    this.talkRange = 2.3 * s; this.bubbleY = ((this.object3D.userData.npcHeight || this.body.height) + 0.25);
    this.home = this.pos.clone(); this.state = 'idle'; this.stateT = 0; this.pauseT = 1 + Math.random() * 3; this.target = new THREE.Vector3().copy(this.pos);
    this._stride = 0; this._gaitSpeed = 0;
    this.t = Math.random() * 10; this.fleeT = 0; this.fleeDir = new THREE.Vector3(); this.speed = 0;
    this.bubble = null; this.bubbleT = 0; this.emoteKind = null; this.emoteT = 0; this._barkCd = 2 + Math.random() * 4; this._wasNear = false;
    this.talking = false; this.escorting = false; this.arrived = false; this.delivered = 0; this.hopT = 0; this._spoken = false;
    this.marker = null; this._markKind = null; this.alwaysActive = false;
    this.hub = npcHub(ctx); this.hub.add(this);
  }
  get questOn() { return !this.questCh || !!this.ctx.signals?.get?.(this.questCh); }
  get questDone() { if (this.doneCh) return !!this.ctx.signals?.get?.(this.doneCh); return this.escort ? this.arrived : false; }
  canInteract() { return this.fleeT <= 0; }
  acceptsCarry(item) { return !!this.wants && this._matchesWant(item) && this._deliveryAllowed(); }
  // a delivery quest that targets us but hasn't started yet: don't swallow the item
  _deliveryAllowed() {
    const L = this.ctx.objectives?.list || []; let any = false;
    for (const ob of L) { if (ob.type !== 'deliver' || (ob.to && !this.tags.includes(ob.to))) continue; if (ob.tag && ob.tag !== this.wants) continue; any = true; if (ob.active && ob.n < ob.count) return true; }
    return !any;
  }
  _matchesWant(item) {
    if (!item || !this.wants) return false; const w = this.wants;
    const d = item.def; return item.part?.type === w || item.part?.props?.tag === w || (Array.isArray(d?.tags) && d.tags.includes(w)) || (item.rec?.id === w);
  }
  say(text, t = 3) { this.bubble = text; this.bubbleT = t; }
  emote(kind, t = 1.6) { this.emoteKind = kind; this.emoteT = t; }
  interact() {
    const ctx = this.ctx, lo = ctx.player?.loadout;
    if (lo?.carry?.item && this._matchesWant(lo.carry.item)) { if (this._deliveryAllowed()) { this._takeDelivery(lo.carry.item); return; } this.say('Hmm? I didn\'t order that... yet.', 2.5); this.emote('question', 1.5); return; }
    const asks = ctx.quests?.offer(this); if (asks) { this._talkTree(asks); return; } // a quest (play/quests.js)
    const vendor = !!(this.shopId || this.stallRef);
    const tree = this.dialogueName ? findDialogue(ctx, this.dialogueName) : null;
    if (tree) { this._talkTree(tree); return; }
    if (vendor && !this.script.length) { this.openShop(); return; }
    let script = this.script, mode = 'main';
    if (this.questDone && this.thanksScript.length) { script = this.thanksScript; mode = 'thanks'; }
    else if (this.questCh && this.questOn && this._spoken && this.busyScript.length) { script = this.busyScript; mode = 'busy'; }
    else if (this.questCh && this.questOn && this._spoken && !this.questDone) { script = this.busyScript.length ? this.busyScript : [{ text: this.escort ? 'Lead the way! I\'m right behind you.' : 'How is it going? I\'m counting on you!', choices: [] }]; mode = 'busy'; }
    if (vendor && mode === 'main' && !script.some((l) => l.choices.some((c) => c.ch === 'shop'))) script = [...script.slice(0, -1), { ...(script[script.length - 1] || { text: 'Want to see my wares?' }), choices: [{ label: 'Show me!', ch: 'shop', reply: null }, { label: 'Maybe later', ch: null, reply: null }] }];
    const hasChoices = script.some((l) => l.choices.length);
    this.talking = true; this.state = 'talk'; this.stateT = 0; this.body.vel.x = 0; this.body.vel.z = 0;
    this.emote(null, 0); this.bubble = null;
    this.hub.openDialogue(this, script, {
      onEnd: (picked) => {
        this.talking = false; this.state = 'idle'; this.stateT = 0; this.pauseT = 2;
        const first = !this._spoken; this._spoken = true;
        if (mode === 'main' && this.questCh && !hasChoices && first) { try { ctx.signals?.set?.(this.questCh, true); } catch (e) {} }
        const O = ctx.objectives;
        try { O?.report?.('talk', { tag: this.tag, tags: [...this.tags, this.displayName] }); } catch (e) { console.error(e); }
        try { if (O?.report?.('fetch', { to: this.tag, toTags: [...this.tags, this.displayName] })) { this.emote('smile'); this.say(HAPPY[(Math.random() * HAPPY.length) | 0], 2.5); } } catch (e) { console.error(e); }
        this._emitTalk();
        if (picked?.ch && picked.ch !== 'shop') this.emote('note', 1.2);
      },
    });
  }
  // V2-09: a dialogue tree decides everything itself (first-time lines, quest states, shop, gifts)
  _talkTree(tree) {
    const ctx = this.ctx;
    this.talking = true; this.state = 'talk'; this.stateT = 0; this.body.vel.x = 0; this.body.vel.z = 0; this.emote(null, 0); this.bubble = null;
    const done = (picked) => {
      this.talking = false; this.state = 'idle'; this.stateT = 0; this.pauseT = 2; this._spoken = true;
      const O = ctx.objectives;
      try { O?.report?.('talk', { tag: this.tag, tags: [...this.tags, this.displayName] }); } catch (e) { console.error(e); }
      try { if (O?.report?.('fetch', { to: this.tag, toTags: [...this.tags, this.displayName] })) { this.emote('smile'); this.say(HAPPY[(Math.random() * HAPPY.length) | 0], 2.5); } } catch (e) { console.error(e); }
      this._emitTalk();
      if (picked && (picked.ch || picked.do?.length) && picked.ch !== 'shop') this.emote('note', 1.2);
    };
    const d = this.hub.openTree(this, tree, { key: this.dialogueName, onEnd: done });
    if (!d) done(null);
  }
  // W3-08: every finished talk -> ctx.events 'npcTalk' {npc, tag, tags, name} (RPG quest Talk / Bring steps listen)
  _emitTalk() { this.ctx.inside?.fire(this, 'talked'); try { this.ctx.events?.emit('npcTalk', { npc: this, tag: this.tag, tags: this.tags, name: this.displayName }); } catch (e) { console.error(e); } }
  openShop() {
    const st = this.stallRef || (this.shopId ? this.ctx.getEntity?.(this.shopId) : null);
    if (st?.openShop && st.alive !== false) st.openShop(this); else this.say('Sorry, my stall is closed today.', 2.5);
  }
  _takeDelivery(item) {
    const ctx = this.ctx, lo = ctx.player?.loadout;
    try { lo.carry.release(); } catch (e) {}
    const tags = [this.wants, item.part?.type, ...(item.def?.tags || [])];
    try { item.object3D.visible = false; ctx.despawn?.(item); } catch (e) {}
    this.delivered++;
    let ok = false; try { ok = !!ctx.objectives?.report?.('deliver', { tag: this.wants, tags, to: this.tag, toTags: [...this.tags, this.displayName] }); } catch (e) { console.error(e); }
    this.emote('smile', 2); this.say(ok ? HAPPY[(Math.random() * HAPPY.length) | 0] : 'For me? How kind!', 2.5); this.hopT = 0.5;
    try { ctx.audio?.play('coin', { pos: this.pos, pitch: 1.3 }); ctx.particles?.burst('sparkle', this.pos.clone().setY(this.pos.y + this.body.height), { count: 14 }); } catch (e) {}
  }
  onHit(hit, ctx = this.ctx) {
    if (hit?.kind === 'stomp' || hit?.kind === 'pound') return false;
    if (this.fleeT > 0.5) return false;
    const from = hit?.from?.pos?.isVector3 ? hit.from.pos : hit?.from?.isVector3 ? hit.from : ctx.player?.pos;
    if (this.hub.panel?.owner === this) this.hub.closePanel();
    if (from) this.fleeDir.set(this.pos.x - from.x, 0, this.pos.z - from.z); else this.fleeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (this.fleeDir.lengthSq() < 1e-4) this.fleeDir.set(1, 0, 0); this.fleeDir.normalize();
    this.fleeT = this.flees ? 2.6 : 0.6; this.state = 'flee'; this.stateT = 0;
    this.body.vel.x = this.fleeDir.x * 6; this.body.vel.z = this.fleeDir.z * 6; if (this.body.grounded) this.body.vel.y = 6;
    this.emote('alarm', 1.8); this.say(this.rec.ouch?.[(Math.random() * this.rec.ouch.length) | 0] || OUCH[(Math.random() * OUCH.length) | 0], 2);
    this.hitFlash(0.3);
    try { ctx.audio?.play('ui', { pos: this.pos, pitch: (this.voice.pitch || 1) * 1.8 }); ctx.particles?.burst('star', this.pos.clone().setY(this.pos.y + this.body.height * 0.7), { count: 4 }); } catch (e) {}
    return true;
  }
  onPlayerContact(player, contact) {
    if (contact?.kind === 'stomp') { const hard = bounceOn(player, this, 10).pound; if (hard) this.visScale.set(1.45, 0.5, 1.45); else this.visScale.set(1.25, 0.7, 1.25); this.emote('alarm', 1.2); this.say('Oof! Get off!', 1.5); }
  }
  think(dt, ctx) {
    this.t += dt; this.stateT += dt;
    this.hub.tick(dt);
    if (this.bubbleT > 0) { this.bubbleT -= dt; if (this.bubbleT <= 0) this.bubble = null; }
    if (this.emoteT > 0) { this.emoteT -= dt; if (this.emoteT <= 0) this.emoteKind = null; }
    if (this.visScale.y < 1) { const k = Math.min(1, dt * 8); this.visScale.x += (1 - this.visScale.x) * k; this.visScale.y += (1 - this.visScale.y) * k; this.visScale.z += (1 - this.visScale.z) * k; }
    const p = ctx.player, b = this.body; const pd = p && !p.dead ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z, this.gravityFrame ? p.pos.y - this.pos.y : 0) : Infinity; // on a planet, not straight through it
    // ambient barks when the hero wanders close
    if ((this._barkCd -= dt) <= 0 && !this.talking && this.fleeT <= 0) {
      const near = pd < 7;
      if (near && !this._wasNear) { const tx = this.barkText || (this.questCh && !this.questOn ? 'Psst! Over here!' : ''); if (tx) { this.say(tx, 2.6); this._barkCd = 12; } else if (Math.random() < 0.5) { this.emote(Math.random() < 0.5 ? 'note' : 'wave', 1.4); this._barkCd = 9; } }
      this._wasNear = near;
      if (this._barkCd <= 0) this._barkCd = 1;
    }
    // automatic hand-over when the hero walks up carrying what we want
    if (this.wants && p && pd < 1.9 && !this.talking && this.questOn && this.fleeT <= 0) { const it = p.loadout?.carry?.item; if (it && this._matchesWant(it) && this._deliveryAllowed()) this._takeDelivery(it); }
    let wantSpeed = 0, faceYaw = null;
    if (this.fleeT > 0) {
      this.fleeT -= dt; wantSpeed = 5.5; faceYaw = Math.atan2(this.fleeDir.x, this.fleeDir.z);
      if (this.ledgeAhead(0.6, 1.5)) { this.fleeDir.multiplyScalar(-1); }
      if (this.fleeT <= 0) { this.state = 'idle'; this.pauseT = 1.5; }
    } else if (this.talking) {
      faceYaw = p ? Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : null;
    } else if ((this.escort && this.questOn && !this.arrived && this._spoken) || this.rpgEscort) {
      this.escorting = true;
      if (p && !p.dead) {
        const d = pd;
        if (d > 28 || (this.pos.y < p.pos.y - 8)) { // fell behind: catch up with a puff
          this.pos.set(p.pos.x - Math.sin(p.yaw) * 1.5, p.pos.y + 0.2, p.pos.z - Math.cos(p.yaw) * 1.5); b.vel.set(0, 0, 0);
          try { ctx.particles?.burst('poof', this.pos.clone(), { count: 8 }); } catch (e) {}
        } else if (d > 2.4) { wantSpeed = clamp(d * 1.3, 2, 7.5); faceYaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (b.grounded && this.wallAhead()) b.vel.y = 10; }
        else faceYaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      }
      for (const f of this.hub.flags) {
        if (f.alive === false || (f.flagTag && f.flagTag !== this.tag && !this.tags.includes(f.flagTag))) continue;
        if (Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) < f.radius) { this._arrive(f); break; }
      }
    } else if (this.wanderR > 0.2) {
      if (this.state === 'walk') {
        const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, d = Math.hypot(dx, dz);
        wantSpeed = 1.6 * (this.rec.walkSpeed ?? 1); faceYaw = Math.atan2(dx, dz);
        if (d < 0.4 || this.stateT > 8 || this.ledgeAhead(0.5, 1.0) || this.wallAhead()) { this.state = 'idle'; this.stateT = 0; this.pauseT = 1.5 + Math.random() * 4; wantSpeed = 0; }
      } else if (this.stateT > this.pauseT) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * this.wanderR;
        this.target.set(this.home.x + Math.cos(a) * r, this.pos.y, this.home.z + Math.sin(a) * r); this.state = 'walk'; this.stateT = 0;
      }
      if (this.state !== 'walk' && pd < 5) faceYaw = null;
    }
    if (faceYaw != null) this.yaw += clamp(wrap(faceYaw - this.yaw), -7 * dt, 7 * dt);
    else if (pd < 4.5 && !this.escorting && p) { const ty = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); this.yaw += clamp(wrap(ty - this.yaw), -2 * dt, 2 * dt); }
    const sp = this.speed += (wantSpeed - this.speed) * Math.min(1, dt * 8);
    if (sp > 0.05 && faceYaw != null) { const dir = this.fleeT > 0 ? this.fleeDir : _v.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); b.vel.x = dir.x * sp; b.vel.z = dir.z * sp; }
    else { const k = Math.max(0, 1 - dt * 10); b.vel.x *= k; b.vel.z *= k; }
    if (this.rec.idle === 'float') { const ty = this.home.y + 0.25 + Math.sin(this.t * 2) * 0.12; b.vel.y = (ty - this.pos.y) * 4; if (this.escorting && p) b.vel.y = (p.pos.y + 0.4 - this.pos.y) * 3; }
    if (this.hopT > 0) { this.hopT -= dt; if (b.grounded && this.rec.idle !== 'float') b.vel.y = 7; this.hopT = b.grounded ? 0 : this.hopT; }
    this._markerStep(dt);
    this._animate(dt, pd);
  }
  // V2-09: a cutscene drives this NPC along a path (frozen by the director): keep the walk cycle and head turns alive
  puppetStep(dt) { this.t += dt; this.stateT += dt; try { this._animate(dt, 99); } catch (e) {} }
  wallAhead() { try { const h = this.ctx.world.raycast(_w.set(this.pos.x, this.pos.y + 0.4, this.pos.z), _v.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), this.body.radius + 0.4); return !!h && h.collider?.owner !== this && !(h.collider?.owner?.isActor); } catch (e) { return false; } }
  _arrive(f) {
    this.arrived = true; this.escorting = false; this.home.copy(this.pos); this.wanderR = Math.min(this.wanderR, 1.5);
    this.emote('smile', 2.5); this.say(this.rec.arrived || 'We made it! Thank you!', 3); this.hopT = 0.5;
    try { this.ctx.objectives?.report?.('escort', { tag: this.tag, tags: this.tags }); this.ctx.audio?.play('cheer', { pos: this.pos }); this.ctx.particles?.burst('confetti', this.pos.clone().setY(this.pos.y + 1.6), { count: 24 }); } catch (e) {}
    try { f.onArrive?.(this); } catch (e) {}
  }
  _markerStep(dt) {
    let kind = null;
    if (!this.rpgEscort && (kind = this.ctx.quests?.marker(this))) { /* a quest of his, or a step that asks for him */ }
    else if (this.questCh && !this.questOn) kind = 'give';
    else if (this.questCh && this.questOn && !this.questDone && this._spoken) {
      kind = 'busy';
      const O = this.ctx.objectives;
      if (O?.list?.some((ob) => ob.active && ob.n < ob.count && ((ob.type === 'fetch' && ob.have >= ob.count && (!ob.to || this.tags.includes(ob.to))) || (ob.type === 'talk' && ob.tag && this.tags.includes(ob.tag))))) kind = 'ready';
      if (this.escorting) kind = null;
    } else if (!this.questCh) {
      const O = this.ctx.objectives; // a talk / hand-in target of someone else's quest
      if (O?.list?.some((ob) => ob.active && ob.n < ob.count && ((ob.type === 'talk' && ob.tag && this.tags.includes(ob.tag)) || (ob.type === 'fetch' && ob.have >= ob.count && ob.to && this.tags.includes(ob.to)) || (ob.type === 'deliver' && ob.to && this.tags.includes(ob.to) && this.ctx.player?.loadout?.carry?.item)))) kind = 'ready';
    }
    if (this.talking) kind = null;
    this.rpgMarkerKind = kind;
    if (kind !== this._markKind) {
      if (this.marker) { this.object3D.remove(this.marker); this.marker = null; }
      this._markKind = kind;
      if (kind) { this.marker = markerMesh(this.ctx.kit, kind); this.marker.position.y = this.bubbleY / (this.scale.y || 1) + 0.1; this.object3D.add(this.marker); }
    }
    if (this.marker) { this.marker.rotation.y += dt * 2.5; this.marker.position.y = this.bubbleY / (this.scale.y || 1) + 0.12 + Math.sin(this.t * 3) * 0.08; }
  }
  _animate(dt, pd) {
    const R = this.refs, t = this.t;
    // Integrate only THIS step. Multiplying the NPC's age by the current
    // cadence made the legs skip whole strides on even a slight speed change.
    // Also ease abrupt stops (talk, a blocked path or a director key) without
    // adding inertia to the actor or its collisions.
    const sp = Math.min(7.5, Math.hypot(this.body.vel.x, this.body.vel.z));
    const pace = this._gaitSpeed += (sp - this._gaitSpeed) * -Math.expm1(-22 * dt);
    if (pace > 0.005) this._stride = (this._stride + dt * (6 + pace * 2.2)) % (2 * Math.PI);
    else this._stride = this._gaitSpeed = 0;
    const u = Math.min(1, pace), moving = u * u * (3 - 2 * u), rest = 1 - moving;
    const swing = Math.sin(this._stride), pass = Math.cos(this._stride);
    const sw = swing * 0.7 * Math.min(1, pace / 2);
    if (R.legL) { R.legL.rotation.x = sw; R.legR.rotation.x = -sw; }
    let aL = -sw * 0.8, aR = sw * 0.8, zL = -0.18, zR = 0.18;
    const idle = this.rec.idle || 'bob';
    if (R.bod) {
      let y = 0, rz = 0;
      if (idle === 'bob') y = Math.sin(t * 2.4) * 0.025;
      else if (idle === 'sway') rz = Math.sin(t * 1.6) * 0.07;
      else if (idle === 'float') { y = Math.sin(t * 2) * 0.06; rz = Math.sin(t * 1.3) * 0.05; }
      else if (idle === 'hop') { const k = (t * 0.9) % 3; y = k < 0.4 ? Math.sin((k / 0.4) * Math.PI) * 0.18 : 0; }
      else if (idle === 'tap' && R.legR) R.legR.rotation.x -= rest * Math.max(0, Math.sin(t * 7)) * 0.3;
      if (idle === 'wave' && pd < 6 && !this.talking) { zR += rest * (2.4 + Math.sin(t * 9) * 0.35 - zR); aR *= moving; }
      // Rise as the feet pass, settle into the reach. Keep the supporting
      // sole level with the ground, lifting only the returning shoe. Use the
      // vertical radius of the turned ellipsoid from townsfolk() above.
      const rise = 0.022 - 0.046 * swing * swing;
      if (R.shoeHip != null) {
        const hip = R.shoeHip, c = Math.cos(sw), s = Math.sin(sw);
        const plant = (hip - 0.04) * c + Math.hypot(0.06 * c, 0.14 * s) - rise;
        const lift = 0.085 * pass * pass;
        R.legL.position.y = rest * hip + moving * (plant + 0.04 * s + (pass < 0 ? lift : 0));
        R.legR.position.y = rest * hip + moving * (plant - 0.04 * s + (pass > 0 ? lift : 0));
      }
      y = rest * y + moving * rise;
      rz *= rest;
      if (this.emoteKind === 'smile' || this.emoteKind === 'heart' || this.emoteKind === 'note') { zL = -2.6 + Math.sin(t * 10) * 0.2; zR = 2.6 - Math.sin(t * 10) * 0.2; aL = aR = 0; }
      if (this.emoteKind === 'alarm' || this.fleeT > 0) { zL = -2.9; zR = 2.9; aL = aR = Math.sin(t * 20) * 0.3; }
      R.bod.position.y = y; R.bod.rotation.z = rz;
    }
    if (this.talking) { const d = this.hub.dlg; if (d?.typing) { aR = -0.6 + Math.sin(t * 8) * 0.4; zR = 0.4; } }
    if (R.armL) { R.armL.rotation.x = aL; R.armR.rotation.x = aR; R.armL.rotation.z += (zL - R.armL.rotation.z) * Math.min(1, dt * 10); R.armR.rotation.z += (zR - R.armR.rotation.z) * Math.min(1, dt * 10); }
    if (R.head) { // look at the hero (clamped), nod while talking
      const p = this.ctx.player; let ty = 0, tx = 0;
      if (p && pd < 7) { ty = clamp(wrap(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - this.yaw), -1.1, 1.1); tx = clamp(-(p.pos.y + 1.2 - (this.pos.y + this.body.height)) / Math.max(1, pd) * 0.6, -0.35, 0.35); }
      if (this.talking && this.hub.dlg?.typing) tx += Math.sin(t * 14) * 0.08;
      R.head.rotation.y += (ty - R.head.rotation.y) * Math.min(1, dt * 6); R.head.rotation.x += (tx - R.head.rotation.x) * Math.min(1, dt * 6);
    }
  }
  dispose() { try { this.hub.remove(this); } catch (e) {} }
}

// ------------------------------------------------------------------ defineNPC
const ID_RE = /^[a-z0-9_]+$/;
export function defineNPC(spec) {
  if (!spec || typeof spec.id !== 'string' || !ID_RE.test(spec.id)) { console.error('[defineNPC] bad id', spec?.id); return null; }
  const rec = { idle: 'bob', height: 1.5, wander: 3, ...spec, label: spec.label || spec.id };
  if (NPCS.has(rec.id)) console.warn('[defineNPC] duplicate id', rec.id);
  NPCS.set(rec.id, rec);
  const build = (part, kit) => {
    if (typeof rec.buildMesh === 'function') { try { const m = rec.buildMesh(kit, part); if (m) { if (!m.userData.refs) m.userData.refs = {}; return m; } } catch (e) { console.error('[npc buildMesh ' + rec.id + ']', e); } }
    return townsfolk(kit, { fr: rec.franchise, ...(rec.look || {}) });
  };
  return {
    id: rec.id, category: 'items', inside: { when: ['talked', 'hit'] }, label: rec.label, franchise: rec.franchise, tier: rec.tier ?? 0,
    tags: ['npc', 'townsfolk', 'people', 'quest', ...(rec.tags || [])], npc: true,
    description: rec.description || `${rec.label}: a friendly local. Walk up and interact to talk. Give them a conversation (Story ▸ Talk), a quest, wants or escort.`,
    size: [1, rec.height ?? 1.5, 1], scaleMode: 'uniform',
    props: {
      name: { type: 'text', label: 'Name', default: rec.label },
      lines: { type: 'text', label: 'Lines ( | between, {Choice>A} )', default: typeof rec.lines === 'string' ? rec.lines : 'Hello there!', tip: 'Quick lines. For branching talks, choices with conditions and gifts, open Story ▸ Talk with this townsfolk selected.' },
      dialogue: { type: 'text', label: 'Conversation (Story)', default: '', tip: 'Name of a conversation made in the Talk / Dialogue editor. When set it replaces the quick lines.' },
      bark: { type: 'text', label: 'Greeting bubble', default: rec.bark || '' },
      wander: { type: 'number', label: 'Wander radius', default: rec.wander ?? 3, min: 0, max: 20, step: 0.5 },
      tag: { type: 'text', label: 'Quest tag', default: '' },
      quest: { type: 'select', label: 'Gives quest on channel', default: '', options: [{ value: '', label: 'No quest' }, ...'ABCDEFGH'.split('').map((c) => ({ value: c, label: 'Channel ' + c }))] },
      busy: { type: 'text', label: 'Lines while quest runs', default: '' },
      done: { type: 'select', label: 'Quest done channel', default: '', options: [{ value: '', label: 'None' }, ...'ABCDEFGH'.split('').map((c) => ({ value: c, label: 'Channel ' + c }))] },
      thanks: { type: 'text', label: 'Lines after the quest', default: '' },
      wants: { type: 'text', label: 'Wants item (tag)', default: '' },
      escort: { type: 'bool', label: 'Follows you (escort)', default: false },
      shop: { type: 'text', label: 'Vendor stall id', default: '' },
      flee: { type: 'bool', label: 'Runs when hit', default: true },
    },
    buildMesh: build,
    create: (part, ctx) => new (rec.actor || NPC)(part, ctx, rec),
  };
}
