// The interact prompt is the key and one word, always ("E Talk"): w's rule. Builds every piece in a small level of its own, walks Lad
// round it and collects what the prompt would say, then reads the source for prompts that only show in the middle of a game.
//   node dev/qa/successor/promptWords.test.mjs [--list]      --list prints every word with the pieces that use it
import fs from 'fs'; import path from 'path';
import { ROOT, engine, makeWorld, silence, finish, flag } from '../lib.mjs';
import { promptWord } from '../../../src/input/pressPrompt.js';

const bad = new Set(), words = new Map(), notes = [];
const one = (t) => typeof t === 'string' && t !== '' && promptWord(t) === t && t.length <= 9;
const take = (id, t) => { if (t === '' || t == null) return; if (!one(t)) bad.add(`${id}: "${t}" is not one plain word of at most 9 letters, with a capital`); else { if (!words.has(t)) words.set(t, new Set()); words.get(t).add(id); } };

// the cut-down for text a maker typed
for (const [a, b] of [['Turn the valve', 'Turn'], ['E: raise sail', 'Raise'], ['E  Fold', 'Fold'], ['{action} Wear it', 'Wear'], ['Talk', 'Talk'], ['', '']]) if (promptWord(a) !== b) bad.add(`promptWord("${a}") gives "${promptWord(a)}", not "${b}"`);

// ---------------------------------------------------------------- 1. every piece, with Lad beside it
const { registry } = await engine(); const q = silence(); await registry.ensureAll();
let built = 0; const GAP = 60;
const piece = (d, i) => { const props = {}; for (const k in d.props || {}) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default); return { id: 'it' + i, type: d.id, pos: [i * GAP, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props }; };
// twelve pieces share a level, far apart, because making a level takes most of the time. If that fails, each gets a level of its own
async function look(defs) {
  let w = null; const got = [];
  try {
    w = await makeWorld({ version: 1, name: 'P', settings: { noBatch: true, killY: -50 }, parts: [...defs.map((d, i) => ({ id: 'g' + i, type: 'ground_slab', pos: [i * GAP, 0, 0], rot: 0, yaw: 0, scale: [4, 1, 4], props: {} })), { id: 'st', type: 'start', pos: [0, 1, 6], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...defs.map(piece)] }, { scene: false });
    const p = w.player, ctx = w.ctx, type = (e) => e?.part?.type || e?.ent?.part?.type || e?.entity?.part?.type || defs[Math.max(0, Math.min(defs.length - 1, Math.round((e?.pos?.x || 0) / GAP)))].id;
    for (let i = 0; i < defs.length; i++) for (const [x, z] of [[0, 1.5], [0, -1.6], [1.5, 0]]) { p.teleport?.(new p.pos.constructor(i * GAP + x, 1.05, z)); for (let k = 0; k < 4; k++) { w.update(1 / 60); if (ctx._pressHere) got.push([type(ctx._pressHere.ent), ctx._pressHere.word]); } }
    for (const e of ctx._npcHub?.inter || []) got.push([type(e), e.prompt, e.bubble]);
    for (const c of ctx.kits?.home?.ctl?.values?.() || []) if (c.interact?.label) got.push([type(c), c.interact.label()]);
  } catch (e) { try { w?.dispose?.(); } catch (e2) {} if (defs.length === 1) return; for (const d of defs) await look([d]); return; }
  try { w.dispose?.(); } catch (e) {}
  built += defs.length;
  for (const [id, word, says] of got) { take(id, word); if (/^\s*(E\b\s*[: ]|\[E\]|press )/i.test(says || '')) bad.add(`${id}: says "${says}" in a speech bubble. Set .prompt to one word`); }
}
const defs = registry.allDefs().filter((d) => !d.stub); for (let i = 0; i < defs.length; i += 12) await look(defs.slice(i, i + 12));
q.restore();

// ---------------------------------------------------------------- 2. the source
const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter((f) => f.endsWith('.js') && !/\.gen\.js$/.test(f));
const LIT = `(?:'([^']*)'|"([^"]*)"|\`([^\`]*)\`)`;
const SHAPES = [
  [/\b(?:pressHere|nearAction|linkInteract|hubLink|linkE|useable)\((.*)$/, null], // each quoted text among the arguments
  [new RegExp(`\\bprompt: ${LIT}(?=[ ,}])`), /src\/(game|editor|games|packs\/heads|kits\/rpg\/data)|GameProject|SHOWCASE/], [new RegExp(`this\\.prompt = ${LIT}`), null],
  [new RegExp(`\\bverb: ${LIT} \\}\\)`), /quest|explore|rpg/], [new RegExp(`label[AB] = ${LIT}`), null],
];
for (const f of files) {
  const rel = 'src/' + f.split(path.sep).join('/'), src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'); if (/^src\/editor\/|\/editor\.js$/.test(rel)) continue;
  src.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return; const at = `${rel}:${i + 1}`;
    if (/(hintOnce|toast)\??\.?\(.*(press \{action\}|press interact|\{action\} [A-Z])/i.test(line)) bad.add(`${at}: tells the interact key in a toast. Use pressHere(ctx, this, 'Word')`);
    if (/\.bubble = .*(actionGlyph|\[E\]|'E[: ])/.test(line)) bad.add(`${at}: puts the interact key in a speech bubble. Set .prompt to one word`);
    for (const [re, skip] of SHAPES) {
      if (skip?.test(rel)) continue; const m = re.exec(line); if (!m || /^\s*(export )?(function|const nearAction)/.test(line)) continue;
      if (m.length > 2) { const t = m[1] ?? m[2] ?? m[3]; if (t && !one(t)) bad.add(`${at}: "${t}" is not one word`); }
      else for (const s of m[1].split(/\(\) => this|\)\s*(?:;|\|\||&&|\))/)[0].matchAll(new RegExp(LIT, 'g'))) { const t = s[1] ?? s[2] ?? s[3]; if (t && /[ :]/.test(t)) bad.add(`${at}: "${t}" is not one word`); }
    }
  });
}
if (built < 1000) bad.add(`only ${built} pieces could be built: the check no longer covers the game`);
if (words.size < 15) bad.add(`only ${words.size} different prompts were seen: the check no longer finds them`);
if (flag('list')) for (const [w, ids] of [...words].sort()) console.log(w.padEnd(10), [...ids].join(' '));
notes.push(`${built} pieces built, ${words.size} words: ${[...words.keys()].sort().join(', ')}`);
finish({ name: 'promptWords', status: bad.size ? 'FAIL' : 'PASS', summary: bad.size ? `${bad.size} prompts break the rule` : 'every interact prompt is one word', offenders: [...bad], notes }); process.exit(process.exitCode || 0);
