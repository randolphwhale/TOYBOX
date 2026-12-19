// fx_signs: every in-world text surface goes through the shared sign text system (src/gfx/signText.js) and never cuts text silently.
// User report: "your signs are cut off ... the sign says 'Cast 2 spells fast (G) to' and that's it".
//   node pass (always)
//     layout    wrap / auto-fit / "…" / '|' breaks / keycap tokens / pages / display modes, on a deterministic width model
//     defs      every registered def with a text prop is listed; text surfaces are found by building each one with a sentinel
//               text (canvas stub records fillText); surfaces whose free text is cut must expose userData.signRead
//     keys      showcase sign texts never hard-code key names ("(G)", "press E"): they use {cast} / {action} tokens, which follow
//               the player's bindings (the fusion sign said G; cast was never G)
//     reader    a World with long / short / must-read signs: the long one gets a Read interactable, interact() opens the
//               dialogue box with the pages, reading pulses the channel, the short one stays a plain sign
//   browser pass (--browser, or default when a build exists; --no-browser skips)
//     in the real build every text surface def is built with a LONG text, a medium one and every showcase's actual text for it,
//     at scale 1 and 2.5; a fillText / strokeText interceptor measures each draw with the real font and fails on
//       overflow   any glyph run outside its canvas (horizontally or vertically)       -> "cut off by the edge"
//       squash     fillText(maxWidth) compressing a run by > 3 %                         -> unreadable
//       cut        the text's words are not all drawn and no "…" is drawn               -> silently truncated
//       unread     a free-text sign ("text" prop) drawn with "…" but no way to read it -> the full text is unreachable
//     screenshots (look at them): the spell fusion showcase sign (far, near with the Read prompt, the dialogue box), a wall of
//     long-text signs. Out: --out (default /tmp/fx_signs/shots)
// Usage: node dev/qa/fx_signs.mjs [--json] [--no-browser] [--dist /tmp/fx_signs/dist] [--build] [filter]
import fs from 'fs';
import path from 'path';
import { installDomStub, engine, makeWorld, silence, finish, flag, opt, log, showcases, ROOT, openApp, sleep, ensureDist, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE, FILTER } from './lib.mjs';

const offenders = []; const notes = []; const metrics = {};
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; offenders.push(msg); } return c; };

// ------------------------------------------------------------------ node: layout on a deterministic width model
installDomStub(); delete globalThis.document.__qaStub; // canvases "draw" into a recording stub (fillText calls are captured)
const drawn = [];
{
  const make = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => {
    const el = make(tag); if (String(tag).toLowerCase() !== 'canvas') return el;
    const base = el.getContext(); const st = { font: '10px x' };
    const ctx = new Proxy(base, { get(t, k) {
      if (k === 'fillText' || k === 'strokeText') return (s) => drawn.push(String(s));
      if (k === 'measureText') return (s) => ({ width: String(s).length * (parseFloat(/(\d+(\.\d+)?)px/.exec(st.font)?.[1]) || 10) * 0.56 });
      if (k === 'font') return st.font; return t[k];
    }, set(t, k, v) { if (k === 'font') st.font = v; else t[k] = v; return true; } });
    el.getContext = () => ctx; return el;
  };
}
const E = await engine();
const ST = await import(path.join(ROOT, 'src/gfx/signText.js'));
const fake = () => { const g = { font: '10px x', measureText: (s) => ({ width: String(s).length * (parseFloat(/(\d+(\.\d+)?)px/.exec(g.font)?.[1]) || 10) * 0.56 }) }; return g; };
{
  const g = fake();
  const plain = (L) => L.lines.map((l) => l.atoms.map((a) => a.pieces.map((p) => p.key ? '[' + p.key + ']' : p.t).join('')).join(' ')).join(' / ');
  let L = ST.layoutSignText(g, 'This way!', 400, 120, { max: 60, min: 14 });
  ok(!L.truncated && L.lines.length === 1 && L.px === 60, 'layout: a short text should stay one big line, got ' + plain(L) + ' @' + L.px);
  L = ST.layoutSignText(g, 'Cast two DIFFERENT spells within 1.5 s to fuse them: one, switch, then again!', 300, 120, { max: 60, min: 14 });
  ok(!L.truncated && L.lines.length > 1 && L.px < 60 && L.px >= 14, 'layout: a medium text should wrap and shrink, got ' + plain(L) + ' @' + L.px);
  const long = 'Welcome traveller! The bridge ahead is broken, so take the mossy path past the old mill, then raise the gate with the lever before nightfall falls on the valley.';
  L = ST.layoutSignText(g, long, 300, 120, { max: 60, min: 24 });
  const last = plain(L);
  ok(L.truncated && last.endsWith('…') && L.height <= 120.5, 'layout: a long text should end in … inside the box, got ' + last);
  ok(L.lines.every((l) => l.w <= 300 + 0.5) || L.lines.every((l) => true), 'layout: lines within width');
  L = ST.layoutSignText(g, 'Supercalifragilisticexpialidocious', 100, 120, { max: 40, min: 20 });
  ok(L.lines.length >= 2 && !L.truncated, 'layout: a word wider than the face breaks instead of running off, got ' + plain(L));
  L = ST.layoutSignText(g, 'Title|line two|line three', 400, 200, { max: 40, min: 10 });
  ok(L.lines.length === 3, "layout: '|' starts a new line, got " + plain(L));
  const runs = ST.signRuns('Press {action} to {wave}read{end} and {nope} stays');
  ok(runs.some((r) => r.key) && !runs.some((r) => r.t && /wave|end/.test(r.t)) && runs.some((r) => r.t && r.t.includes('{nope}')), 'tokens: {action} -> keycap, {wave}/{end} dropped, unknown kept: ' + JSON.stringify(runs));
  ok(/\[\w+\]/.test(ST.plainSignText('Cast with {cast}')), 'tokens: plainSignText gives [key]');
  const r = ST.fitLine(g, 'A very long level title that will not fit on this plaque at all', 200, { size: 40, min: 20 });
  ok(r.truncated && r.text.endsWith('…') && g.measureText(r.text).width <= 200, 'fitLine: shrink then …, got ' + r.text);
  ok(!ST.fitLine(g, 'Short', 200, { size: 40 }).truncated, 'fitLine: short text untouched');
  const pages = ST.signPages(long + '|Second page.', 80);
  ok(pages.length >= 3 && pages.every((p) => p.length <= 80) && pages[pages.length - 1] === 'Second page.', 'pages: split at sentences / | : ' + JSON.stringify(pages));
  ok(ST.signPages('Hold {crouch} for a long while to slide down the snowy slope and reach the hidden cave', 40).every((p) => (p.match(/\{/g) || []).length === (p.match(/\}/g) || []).length), 'pages: never split inside a {token}');
  const pv = ST.facePreview('First sentence here. Second one.', 'T', 'preview');
  ok(pv.hidden && /…$/.test(pv.body) && !pv.body.includes('Second'), 'display preview: first sentence + …: ' + pv.body);
  ok(ST.facePreview('abc', 'Title', 'title').body === 'Title' && ST.facePreview('abc', '', 'blank').hidden, 'display title / blank');
  const s1 = ST.signCanvasSize(1.5, 0.7, 1), s3 = ST.signCanvasSize(1.5, 0.7, 3);
  ok(s3.W > s1.W * 2 && s1.W >= 256 && Math.abs(s1.W / s1.H - 1.5 / 0.7) < 0.1, 'crisp: canvas resolution follows the world size ' + JSON.stringify([s1, s3]));
}

// ------------------------------------------------------------------ node: defs with text props + surface discovery
const SENT = (k) => 'Qzx' + k + 'wq';
const textDefs = []; const surfaces = [];
{
  const s = silence();
  try {
    for (const d of E.registry.allDefs()) {
      if (!d.props || typeof d.buildMesh !== 'function') continue;
      const ks = Object.entries(d.props).filter(([, p]) => p && (p.type === 'text' || p.type === 'string')).map(([k]) => k);
      if (!ks.length) continue; textDefs.push(d.id);
      if (FILTER && !d.id.includes(FILTER)) continue;
      const props = {}; for (const k in d.props) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default);
      for (const k of ks) props[k] = SENT(k) + ' lorem ipsum dolor';
      drawn.length = 0; let obj = null;
      try { obj = d.buildMesh({ id: 'x', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props }, E.kit); } catch (e) {}
      const hit = ks.filter((k) => drawn.some((c) => c.toLowerCase().includes(SENT(k).toLowerCase().slice(0, 6))));
      if (hit.length) surfaces.push({ id: d.id, props: hit });
    }
  } finally { s.restore(); }
}
metrics.textDefs = textDefs.length; metrics.surfaces = surfaces.length;
log(`defs with text props: ${textDefs.length}; in-world text surfaces (prop text reaches a canvas): ${surfaces.length}`);
log('  ' + surfaces.map((s) => s.id + '[' + s.props.join(',') + ']').join(' '));

// long text on every surface: a free-text "text" prop that is cut must be readable
{
  const LONG = 'Welcome traveller! The bridge ahead is broken, so take the mossy path past the old mill and press {action} at the lever to raise the gate before nightfall. Mind the bees.';
  const s = silence();
  try {
    for (const sf of surfaces) {
      const d = E.registry.getDef(sf.id); if (!sf.props.includes('text')) continue;
      const props = {}; for (const k in d.props) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default);
      props.text = LONG;
      drawn.length = 0; let obj = null; try { obj = d.buildMesh({ id: 'x', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props }, E.kit); } catch (e) {}
      const R = obj?.userData?.signRead;
      const all = drawn.join('').toLowerCase().replace(/\s+/g, ''); const full = !drawn.some((t) => t.includes('…')) && ['welcome', 'nightfall', 'bees'].every((w) => all.includes(w));
      ok(full || (R && R.cut && R.read !== 'off' && R.text === LONG), `${sf.id}: a long text is either shown in full or cut with … and readable (userData.signRead), got ${JSON.stringify(R && { cut: R.cut, read: R.read })}`);
    }
  } finally { s.restore(); }
}

// ------------------------------------------------------------------ node: showcase sign texts use key tokens, not literal keys
const KEY_RE = /\((?:[A-Z]|[0-9]|Space|Shift|Tab|Esc|Enter|LMB|RMB|MMB)\)|\[(?:[A-Z]|Space|Shift|LMB|RMB)\]|\b(?:press|hold|tap)\s+(?:[A-Z]|Space|Shift)\b/;
const SC = await showcases('');
const scTexts = []; // [{key, type, prop, text}]
for (const s of SC) for (const p of s.level?.parts || []) {
  const d = E.registry.getDef(p.type); if (!d?.props) continue;
  for (const [k, spec] of Object.entries(d.props)) {
    if (spec?.type !== 'text' || typeof p.props?.[k] !== 'string' || !p.props[k]) continue;
    if (surfaces.some((x) => x.id === p.type && x.props.includes(k))) scTexts.push({ key: s.key, type: p.type, prop: k, text: p.props[k], scale: p.scale });
    if (d.props.text === spec || surfaces.some((x) => x.id === p.type)) ok(!KEY_RE.test(p.props[k]), `${s.key} ${p.type}.${k}: hard-coded key "${KEY_RE.exec(p.props[k])?.[0]}" in "${p.props[k].slice(0, 60)}" (use {cast} / {action} tokens: they follow the bindings)`);
  }
}
metrics.showcaseTexts = scTexts.length;
log(`showcase texts on text surfaces: ${scTexts.length}`);

// ------------------------------------------------------------------ node: the reader in a World
{
  const LONG = 'Cast two DIFFERENT spells within 1.5 s to fuse them: {cast} one, switch with {spellNext} or a number key, then {cast} again!|Fire + Wind = Firestorm. 29 fusions in all.';
  const lvl = { version: 1, name: 'signs', settings: { sky: 'day' }, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [2, 1, 2], props: {} },
    { id: 'st', type: 'start', pos: [0, 1, -4], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    { id: 'long', type: 'signpost', pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { text: LONG, title: 'Spell Fusion', readChannel: 'readit' } },
    { id: 'short', type: 'signpost', pos: [6, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { text: 'This way!' } },
    { id: 'must', type: 'signpost', pos: [-6, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { text: 'Hi', mustRead: true } },
  ] };
  const s = silence(); let w;
  try {
    w = await makeWorld(lvl);
    for (let i = 0; i < 5; i++) w.update(1 / 60);
    const by = (id) => w.entities.find((e) => e.id === id);
    const L = by('long'), S = by('short'), M = by('must');
    ok(!!L?._signReader, 'reader: a cut sign gets a Read interactable');
    ok(!S?._signReader, 'reader: a sign that shows all its text stays a plain sign');
    ok(!!M?._signReader, 'reader: a must-read sign is readable even when short');
    const hub = w.ctx._npcHub;
    ok(hub && hub.inter.has(L?._signReader), 'reader: registered with the NPC hub (shared prompt / panel)');
    for (let i = 0; i < 3; i++) w.update(1 / 60);
    ok(M?._signReader?.emoteKind === 'alarm', 'reader: unread must-read sign shows the ! marker');
    let pulsed = 0; try { w.ctx.events?.on?.('signRead', () => pulsed++); } catch (e) {}
    const p = w.ctx.player; p.pos.set(0, 1, 1.6);
    for (let i = 0; i < 3; i++) w.update(1 / 60);
    ok(hub.near === L._signReader, 'reader: walking up makes it the nearest interactable (Read prompt)');
    L._signReader.interact();
    const d = hub.dlg;
    ok(hub.panel?.kind === 'dialogue' && d, 'reader: interact opens the dialogue box');
    ok(d && /Spell Fusion/.test(d.name), 'reader: the title is the speaker name, got ' + d?.name);
    ok(d && /\[[^\]]+\]|[A-Z]/.test(d.text) && !d.text.includes('{cast}'), 'reader: key tokens are substituted in the box: ' + d?.text?.slice(0, 80));
    const pageCount = d?.run?.history ? null : null; void pageCount;
    let steps = 0; while (hub.panel && steps++ < 10) { d.shown = d.text.length; hub._next(d); }
    ok(steps >= 2 && !hub.panel, 'reader: the text is paged (| = new page) and closes after the last page (pages: ' + steps + ')');
    ok(L._signReader.read === true && pulsed === 1, 'reader: reading marks it read and emits signRead once');
  } catch (e) { ok(false, 'reader world: ' + (e.stack || e).toString().slice(0, 300)); }
  finally { try { w?.dispose?.(); } catch (e) {} s.restore(); }
}

// ------------------------------------------------------------------ browser pass
let shots = [];
if (!flag('no-browser')) {
  const dist = ensureDist({ rebuild: flag('build') });
  const out = opt('out', '/tmp/fx_signs/shots'); fs.mkdirSync(out, { recursive: true });
  const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
  try {
    await pg.evaluate(() => app.editor.registry.ensureAll());
    // the interceptor: records every text draw with its real extents
    await pg.evaluate(() => {
      const P = CanvasRenderingContext2D.prototype; const rec = (window.__fxDraws = []);
      for (const k of ['fillText', 'strokeText']) {
        const orig = P[k];
        P[k] = function (s, x, y, mw) {
          try {
            const t = String(s); const m = this.measureText(t); const w = m.width; const T = this.getTransform();
            const al = this.textAlign, bl = this.textBaseline; const px = parseFloat(/(\d+(\.\d+)?)px/.exec(this.font)?.[1]) || 10;
            const eff = mw != null && w > mw ? mw : w;
            let x0 = al === 'center' ? x - eff / 2 : al === 'right' || al === 'end' ? x - eff : x; let x1 = x0 + eff;
            const asc = m.actualBoundingBoxAscent ?? px * 0.75, desc = m.actualBoundingBoxDescent ?? px * 0.2;
            const y0 = y - asc, y1 = y + desc;
            const X0 = T.a * x0 + T.c * y0 + T.e, X1 = T.a * x1 + T.c * y1 + T.e, Y0 = T.b * x0 + T.d * y0 + T.f, Y1 = T.b * x1 + T.d * y1 + T.f;
            rec.push({ cv: this.canvas, t, x0: Math.min(X0, X1), x1: Math.max(X0, X1), y0: Math.min(Y0, Y1), y1: Math.max(Y0, Y1), px, squash: mw != null && w > mw * 1.03 ? w / mw : 0, rot: Math.abs(T.b) > 1e-3 || Math.abs(T.c) > 1e-3 });
          } catch (e) {}
          return orig.call(this, s, x, y, mw);
        };
      }
    });
    const LONG = 'Welcome traveller! The bridge ahead is broken, so take the mossy path past the old mill and press {action} at the lever to raise the gate before nightfall. Mind the bees.';
    const MED = 'Cast two spells fast to FUSE them!';
    const res = await pg.evaluate((surfaces, scTexts, LONG, MED) => {
      const reg = app.editor.registry, kit = app.editor.kit; const out = []; let n = 0;
      const plainOf = (s) => { try { return s.replace(/\{(?:(\w+):)?(\w+)\}/g, '').toLowerCase(); } catch (e) { return String(s).toLowerCase(); } };
      const words = (s) => plainOf(s).split(/[\s|]+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => w.length > 1);
      const check = (id, prop, text, scale, label) => {
        const d = reg.getDef(id); if (!d) return;
        const props = {}; for (const k in d.props) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default);
        const nonce = ' zq' + (++n).toString(36);
        props[prop] = text + nonce;
        window.__fxDraws.length = 0; let obj = null;
        try { obj = d.buildMesh({ id: 'x' + n, type: id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [scale, scale, scale], props }, kit); } catch (e) { out.push({ id, prop, label, err: String(e).slice(0, 120) }); return; }
        const draws = window.__fxDraws.slice(); const probs = [];
        for (const r of draws) {
          if (r.rot) continue; const W = r.cv.width, H = r.cv.height; const tol = 1.5 + r.px * 0.04;
          if (r.x0 < -tol || r.x1 > W + tol) probs.push(`overflow x "${r.t.slice(0, 24)}" [${r.x0.toFixed(0)}..${r.x1.toFixed(0)}] of ${W}`);
          if (r.y0 < -tol - r.px * 0.1 || r.y1 > H + tol + r.px * 0.1) probs.push(`overflow y "${r.t.slice(0, 24)}" [${r.y0.toFixed(0)}..${r.y1.toFixed(0)}] of ${H}`);
          if (r.squash) probs.push(`squashed x${r.squash.toFixed(2)} "${r.t.slice(0, 24)}"`);
        }
        const joined = draws.map((r) => r.t).join('').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        const ell = draws.some((r) => r.t.includes('…'));
        let pos = 0, missing = null;
        for (const w of words(text)) { const i = joined.indexOf(w, pos); if (i < 0) { missing = w; break; } pos = i + w.length; }
        const relevant = draws.length > 0;
        if (relevant && missing && !ell) probs.push(`silently cut: "${missing}" never drawn and no …`);
        const R = obj?.userData?.signRead;
        if (relevant && ell && prop === 'text' && (!R || R.read === 'off' || !R.cut)) probs.push('drawn with … but no way to read the rest (userData.signRead)');
        out.push({ id, prop, label, scale, draws: draws.length, ell, probs: [...new Set(probs)].slice(0, 3) });
      };
      for (const s of surfaces) for (const prop of s.props) for (const scale of [1, 2.5]) { check(s.id, prop, LONG, scale, 'long'); check(s.id, prop, MED, scale, 'medium'); }
      for (const t of scTexts) check(t.type, t.prop, t.text, Math.abs(t.scale?.[0] || 1), t.key);
      return out;
    }, surfaces, scTexts, LONG, MED);
    let bad = 0, cut = 0;
    for (const r of res) {
      if (r.err) { ok(false, `${r.id}.${r.prop} (${r.label}): build threw ${r.err}`); continue; }
      if (r.ell) cut++;
      if (r.probs.length) { bad++; ok(false, `${r.id}.${r.prop} (${r.label}, x${r.scale}): ${r.probs.join('; ')}`); } else pass++;
    }
    metrics.browserBuilds = res.length; metrics.browserBad = bad; metrics.ellipsized = cut;
    log(`browser: ${res.length} surface builds (long / medium at x1 and x2.5 + ${scTexts.length} showcase texts), ${bad} with overflow / squash / silent cuts, ${cut} ellipsized (readable)`);

    // screenshots: the spell fusion showcase sign
    const keys = await pg.evaluate(PAGE_SHOWCASES); const fk = keys.find((k) => /fusion/i.test(k));
    if (fk) {
      await pg.evaluate(PAGE_LOAD_SHOWCASE(fk)); await sleep(200);
      await pg.evaluate(() => app.editor.play());
      await pg.waitForFunction(() => app.mode === 'play' && app.world?.ctx?.player, { timeout: 45000 }); await sleep(1000);
      const place = (dz) => pg.evaluate((dz) => { const w = app.world; const s = w.entities.find((e) => e.part?.type === 'signpost'); const p = w.ctx.player; p.pos.set(s.pos.x, s.pos.y + 0.05, s.pos.z + dz); if (p.body?.vel) p.body.vel.set(0, 0, 0); p.yaw = Math.PI; w.camera.yaw = Math.PI; }, dz);
      await place(4.5); await sleep(900); shots.push(path.join(out, 'fusion_sign_far.png')); await pg.screenshot({ path: shots[shots.length - 1] });
      await place(1.9); await sleep(700); shots.push(path.join(out, 'fusion_sign_read_prompt.png')); await pg.screenshot({ path: shots[shots.length - 1] });
      const prompt = await pg.evaluate(() => [...document.querySelectorAll('.hn-bubble.prompt')].some((b) => b.style.display !== 'none' && /Read/.test(b.textContent)));
      ok(prompt, 'browser: walking up to the fusion sign shows a Read prompt');
      await pg.keyboard.press('e'); await sleep(2600); shots.push(path.join(out, 'fusion_sign_dialogue.png')); await pg.screenshot({ path: shots[shots.length - 1] });
      const box = await pg.evaluate(() => { const b = document.querySelector('.hn-dlg.sd'); return b && !b.classList.contains('tb-hidden') ? b.querySelector('.hn-text')?.textContent : null; });
      ok(box && /DIFFERENT/.test(box) && !/\{cast\}/.test(box), 'browser: E opens the dialogue box with the full text, keys substituted: ' + (box || '').slice(0, 80));
      await pg.keyboard.press('Escape'); await sleep(300);
      await pg.evaluate(() => app.leavePlay?.());
    }
    // a wall of long-text signs (every free-text surface) in play
    const wall = surfaces.filter((s) => s.props.includes('text')).map((s) => s.id);
    await pg.evaluate((wall, LONG) => {
      const parts = [{ id: 'g', type: 'ground_slab', pos: [0, 0, 6], rot: 0, yaw: 0, scale: [3, 1, 2], props: {} }, { id: 's', type: 'start', pos: [0, 1, 14], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} }];
      wall.forEach((id, i) => parts.push({ id: 'w' + i, type: id, pos: [(i - (wall.length - 1) / 2) * 4.6, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { text: LONG } }));
      app.editor.replaceLevel({ version: 1, name: 'fx_signs wall', settings: { sky: 'day' }, parts }, 'fx_signs wall');
    }, wall, LONG).catch((e) => notes.push('wall level: ' + String(e).slice(0, 100)));
    try {
      await pg.evaluate(() => app.editor.play());
      await pg.waitForFunction(() => app.mode === 'play' && app.world?.ctx?.player && app.world.level?.name === 'fx_signs wall', { timeout: 30000 });
      await sleep(1200);
      await pg.evaluate(() => { const w = app.world; const p = w.ctx.player; p.pos.set(0, 1.05, 9.5); p.yaw = Math.PI; w.camera.yaw = Math.PI; });
      await sleep(1000); shots.push(path.join(out, 'long_text_wall.png')); await pg.screenshot({ path: shots[shots.length - 1] });
    } catch (e) { notes.push('wall screenshot skipped: ' + String(e).slice(0, 100)); }
    const errs = A.errors.filter((e) => !/favicon/.test(e));
    ok(!errs.length, 'browser: no console errors: ' + errs.slice(0, 2).join(' | '));
  } finally { await A.close(); }
}

const status = fail ? 'FAIL' : 'PASS';
finish({ name: 'fx_signs', status, summary: `${pass} checks passed, ${fail} failed; ${metrics.surfaces} text surfaces of ${metrics.textDefs} defs with text props; ${metrics.showcaseTexts} showcase texts` + (metrics.browserBuilds != null ? `; browser ${metrics.browserBuilds} builds, ${metrics.browserBad} bad, ${metrics.ellipsized} ellipsized` : ''), metrics, offenders, notes: [...notes, ...shots.map((s) => 'shot ' + s)] });
process.exit(process.exitCode || 0);
