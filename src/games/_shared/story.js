// W5a-INFRA (V3_WAVE5 1.3): dialogues and cutscenes for built-in games, in the exact stored formats the editor writes.
//   dialogue(text | script) -> tree   level.ext.dialogues[name] / game.story.dialogues[name] (systems/npc.js "dialogue trees").
//     `script` = the Dialogue editor's branch model { branches: [{ name, rows: [...], next }] } (compiled with treeFromScript, a copy of
//     src/editor/game/DialogueEditor.js treeFromScript: dev/qa/g_builder.mjs checks both give the same tree).
//     `text` = the same model written as plain text, one row per line:
//        # name            starts a branch (the first branch may omit it: it is called 'start')
//        Who: line         a line said by Who ('@hero' = the hero; no "Who:" = whoever started the talk). Tokens: {hero}, {action} ...
//        - Label -> name   a choice (goto a branch; without "-> name" the talk continues below)
//        ! {"do": ...}     an effect (Rules action JSON) on the row above;   ? {"flag": ...}  a condition on the row above
//        ~ emote           the emote of the line above (happy, worried, angry, surprised, sad, love, music, wave)
//        -> name           where the branch goes when it ends ('$end' = end the talk; default: end)
//   cutscene({ title, subtitle, color, opts, shots, actors, words, signals, sounds, screen }) -> cutscene (systems/director.js format)
//     shots:  camera shots [{ pos, look, trans, dur, hold, ease, fov, move, to, lookTo, amount, target, orbit, shake, caption }]
//     actors: [{ target, keys: [...] }]  words / signals / sounds / screen: item lists of their track kind
//   L.dialogue(name, dialogue(...)) / L.setExt('cutscenes', ...) put them in a level (or game.story.* for game-wide ones).
const END = '$end';
const clone = (v) => JSON.parse(JSON.stringify(v));

// ---- copy of DialogueEditor.treeFromScript (keep in sync; g_builder.mjs compares)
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

// plain text -> branch model
export function scriptFromText(text) {
  const branches = []; let br = null;
  const open = (name) => { br = { name, rows: [], next: END }; branches.push(br); return br; };
  const last = () => br?.rows[br.rows.length - 1];
  for (const raw of String(text).split('\n')) {
    const line = raw.trim(); if (!line) continue;
    if (line.startsWith('#')) { open(line.slice(1).trim() || 'b' + (branches.length + 1)); continue; }
    if (!br) open('start');
    let m;
    if ((m = /^->\s*(.+)$/.exec(line))) { br.next = m[1].trim() === 'end' ? END : m[1].trim(); continue; }
    if ((m = /^-\s*(.+?)(?:\s*->\s*(.+))?$/.exec(line))) { br.rows.push({ kind: 'choice', label: m[1].trim(), goto: m[2] ? (m[2].trim() === 'end' ? END : m[2].trim()) : '', if: [], do: [] }); continue; }
    if ((m = /^!\s*(\{.*\})$/.exec(line))) { const r = last(); if (!r) throw new Error('dialogue: effect before any line: ' + line); r.do.push(JSON.parse(m[1])); continue; }
    if ((m = /^\?\s*(\{.*\})$/.exec(line))) { const r = last(); if (!r) throw new Error('dialogue: condition before any line: ' + line); r.if.push(JSON.parse(m[1])); continue; }
    if ((m = /^~\s*([a-z]+)$/.exec(line))) { const r = last(); if (r && r.kind === 'line') r.emote = m[1]; continue; }
    m = /^(@hero|[^:{}]{1,32}):\s+(.*)$/.exec(line);
    br.rows.push({ kind: 'line', who: m ? m[1].trim() : '', say: m ? m[2] : line, emote: '', do: [], if: [] });
  }
  return { branches: branches.length ? branches : [{ name: 'start', rows: [], next: END }], layout: {} };
}
export function dialogue(src) { return treeFromScript(typeof src === 'string' ? scriptFromText(src) : src); }

export function cutscene(o = {}) {
  const cs = { tracks: [] };
  for (const k of ['title', 'subtitle', 'color']) if (o[k] != null) cs[k] = o[k];
  if (o.opts) cs.opts = { ...o.opts };
  if (o.shots?.length) cs.tracks.push({ kind: 'camera', shots: o.shots.map((s) => ({ trans: 'cut', dur: 0, hold: 2, ...s })) });
  for (const a of o.actors || []) cs.tracks.push({ kind: 'actor', target: a.target, keys: a.keys.map((x) => ({ ...x })) });
  for (const [kind, key] of [['words', 'words'], ['signal', 'signals'], ['sound', 'sounds'], ['screen', 'screen']]) if (o[key]?.length) cs.tracks.push({ kind, items: o[key].map((x) => ({ ...x })) });
  return cs;
}
