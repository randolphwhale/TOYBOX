// Stream 0D, extended by V1-12 (Menus). Menu navigation feel (PLAN3 6 / 3.9 MenuNav, docs/design/controls.md 4.6): every keyboard-
// driven in-play panel at 30 / 60 / 144 fps.
//   tap   (key down 70 ms, released)        -> exactly 1 move
//   hold  (key down 1.0 s)                  -> exactly the MenuNav count for the frames the key was seen (1 + repeats at 320 ms +
//                                              k x 110 ms), capped by the room left in the list, and never more than 8
//   end   (hold 3 s, then one tap)          -> a held repeat stops at the last item (never wraps), the tap then wraps to the first
//   guard (panel opened with E held 1 s)    -> 0 confirms until E is released; the next E tap confirms
//   back  (Esc tap)                         -> the panel closes
//   closeGuard (talk closed with Space)     -> the hero does not jump (MenuNav swallows the closing key for gameplay)
// World panels run headless in node: real World + real play/Input.js (Input.simulateKey drives its raw key set exactly like
// keydown / keyup; Enter / Escape go to the shared window tracker of ui/hud/menunav.js, which node has no window for). Moves are
// counted from the panel's own selection index (delta in the pressed direction per frame) and cross-checked with the 'ui' blips.
// DOM panels (Costume Workshop, Box Machine, Sticker Book) run in the real build with puppeteer (--browser, default on; --no-browser
// skips): real key events, the panel's MenuNav ticked by hand at the chosen fps (globalThis.__tbMenuNav.manual / tick).
// Panels with no navigable menu (stable, style meter, fusion tome, hatchery den, party, athletics, volley, scorecards, dogfight, hub)
// are listed in NO_MENU with the reason.
// Usage: node dev/qa/menu.nav.mjs [--json] [panelFilter] [--v] [--no-browser] [--build] [--dist /tmp/V1-12/dist]
import { engine, makeWorld, silence, finish, flag, opt, FILTER, log, table, ROOT, openApp, sleep } from './lib.mjs';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const FPS = [30, 60, 144];
const TAP_MS = 70, HOLD_MS = 1000, HOLD_MAX = 8, DELAY = 0.32, REPEAT = 0.11;
const E = await engine();
const { garageShowcase } = await import(path.join(ROOT, 'src/franchises/_base/w7_garage.js'));
const { npcHub } = await import(path.join(ROOT, 'src/systems/npc.js'));
const { ensureSatchel } = await import(path.join(ROOT, 'src/systems/satchel.js'));
const { ensureGarage } = await import(path.join(ROOT, 'src/systems/garage.js'));
const { rawKeys } = await import(path.join(ROOT, 'src/ui/hud/menunav.js'));

const base = (extra) => ({ version: 1, name: 'qa-menu', settings: { killY: -30, timeLimit: 0 }, parts: [
  { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [6, 1, 6], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], yaw: 0, props: {} }, ...extra] });

// MenuNav's count for a key seen down on `frames` consecutive render frames of 1/fps
function expectedMoves(frames, fps) {
  const held = (frames - 1) / fps; let n = 1;
  if (held + 1e-9 >= DELAY) n += Math.floor((held - DELAY) / REPEAT + 1e-9) + 1;
  return n;
}

// Each panel: level + open(w, {held}) -> { index(), n(), isOpen(), probe() (changes on confirm), next } (null if it cannot open)
const PANELS = {
  garage: {
    level: () => garageShowcase(),
    open(w) {
      const ctx = w.ctx, p = ctx.player;
      const ride = w.entities.find((e) => e.part?.type === 'kart') || w.entities.find((e) => e.mountable);
      const bay = w.entities.find((e) => e.part?.type === 'garage_bay');
      if (!ride || !bay) return null;
      p.pos.copy(ride.pos); p.mount(ride); step(w, 60, 10);
      const G = ctx.garage || ensureGarage(ctx);
      if (!G.openPanel(bay, ride)) return null;
      return { index: () => G.panel?.row ?? -1, n: () => G.hudState().panel?.rows.length || 1, isOpen: () => !!G.panel, probe: () => (G.panel ? 'open' : 'closed'), next: 'KeyS' };
    },
  },
  dialogue: {
    level: () => base([{ id: 'n', type: 'npc_meadow_baker', pos: [0, 1, 2.2], yaw: 180, props: {} }]),
    open(w) {
      const npc = w.entities.find((e) => e.part?.type === 'npc_meadow_baker'); if (!npc) return null;
      const H = npcHub(w.ctx);
      const choices = 'Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel Igloo'.split(' ').map((l) => ({ label: l, text: l, reply: 'ok' }));
      const d = H.openDialogue(npc, [{ text: 'Pick one.', choices }], { name: 'QA' }); if (!d) return null;
      step(w, 60, 2); d.shown = 999; d.wait = 0; // skip the typewriter
      return { index: () => d.sel, n: () => choices.length, isOpen: () => H.panel?.kind === 'dialogue', probe: () => `${d.i}|${!!d.picked}|${H.panel?.kind === 'dialogue'}`, next: 'KeyS' };
    },
  },
  shop: {
    level: () => base([{ id: 'v', type: 'vendor_stall', pos: [0, 1, 2.6], yaw: 180, props: { title: 'QA Shop', stock: 'heart:5, key:10, mana:6, heart:7, key:11, mana:8, heart:9', style: 'meadow' } }]),
    open(w) {
      const st = w.entities.find((e) => e.part?.type === 'vendor_stall'); if (!st?.openShop) return null;
      step(w, 60, 2); st.openShop(); const H = npcHub(w.ctx);
      return { index: () => H.shop?.sel ?? -1, n: () => H.shop?.items?.length || 1, isOpen: () => H.panel?.kind === 'shop', probe: () => `${H.shop?.flash?.t ?? ''}|${H.shop?.items?.map((i) => i.sold).join(',')}`, next: 'KeyS' };
    },
  },
  bench: {
    level: () => base([{ id: 'b', type: 'satchel_bench', pos: [0, 1, 2], yaw: 180, props: {} }]),
    open(w) {
      const be = w.entities.find((e) => e.part?.type === 'satchel_bench'); if (!be) return null;
      const S = w.ctx.satchel || ensureSatchel(w.ctx); step(w, 60, 2);
      if (!S.openBench(be)) return null;
      return { index: () => S.bench.sel, n: () => S.recipeCount || 1, isOpen: () => !!S.bench.open, probe: () => `${S.bench.msgT > 0 ? S.bench.msg : ''}|${S.bench.made}`, next: 'KeyS' };
    },
  },
};
const NO_MENU = {
  stable: 'proximity info card (stable stall); no selectable items',
  style: 'combo meter HUD; no input',
  fusion: 'Fusion Tome is a proximity list shown while you stand at the tome; no selectable items',
  hatchery: 'Pal Den roster: number keys 1-6 toggle followers (press edges, no repeat), E pages; walking keys must keep walking',
  party: 'Party Cup: E at the host starts, Jump / E skips the podium (press edges); no menu',
  athletics: 'event HUD + prompts only', volley: 'match HUD only', scorecards: 'score card HUD only', dogfight: 'flight HUD only', hub: 'travel card only',
};

function step(w, fps, frames) { for (let i = 0; i < frames; i++) w.update(1 / fps); }
const key = (w, code, down) => { if (code === 'Escape' || code === 'Enter' || code === 'Backspace') { rawKeys().feed(code, down); } else w.input.simulateKey(code, down); };

async function measure(name, fps, mode) {
  const P = PANELS[name];
  let blips = 0;
  const s = silence();
  let w, h, res;
  try {
    rawKeys().clear();
    w = await makeWorld(P.level(), { scene: false });
    w.deps.sfx = { play(n) { if (n === 'ui') blips++; }, setListener() {} };
    w.ctx.player.iframes = 1e9;
    step(w, fps, Math.round(fps * 0.5));
    if (mode === 'guard') key(w, 'KeyE', true); // the interact key that opened the panel is still held
    h = P.open(w);
    if (!h) { res = { err: 'could not open' }; return res; }
    if (mode === 'guard') {
      const p0 = h.probe(); step(w, fps, fps);
      const held = h.probe() !== p0 || !h.isOpen() ? 'confirmed while held' : null;
      key(w, 'KeyE', false); step(w, fps, Math.round(fps * 0.2));
      const p1 = h.probe(); key(w, 'KeyE', true); step(w, fps, Math.round(fps * 0.07) || 1); key(w, 'KeyE', false); step(w, fps, Math.round(fps * 0.3));
      const after = h.probe() !== p1 || !h.isOpen();
      res = held ? { err: held } : after ? { ok: true } : { err: 'tap E after release did nothing' };
      return res;
    }
    step(w, fps, Math.round(fps * 0.4)); // panel open, keys released (opening guard)
    if (mode === 'back') {
      key(w, 'Escape', true); step(w, fps, Math.max(1, Math.round(fps * 0.07))); key(w, 'Escape', false); step(w, fps, Math.round(fps * 0.2));
      res = h.isOpen() ? { err: 'Esc did not close it' } : { ok: true };
      return res;
    }
    const code = h.next; const dur = mode === 'tap' ? TAP_MS : mode === 'end' ? 3000 : HOLD_MS;
    let idx = h.index(), moves = 0, multi = 0, wrapped = false, downFrames = 0; const start = idx; blips = 0;
    const frames = Math.round(((dur + 400) / 1000) * fps);
    let t = 0; key(w, code, true); let down = true;
    for (let f = 0; f < frames; f++) {
      if (down && t >= dur / 1000 - 1e-9) { key(w, code, false); down = false; }
      if (down) downFrames++;
      w.update(1 / fps); t += 1 / fps;
      if (!h.isOpen()) { res = { err: 'panel closed itself' }; break; }
      const ni = h.index(), n = h.n(); if (ni < idx) wrapped = true; const d = n > 0 ? ((ni - idx) % n + n) % n : 0; if (d > 1) multi++; moves += d; idx = ni;
    }
    if (down) key(w, code, false);
    if (!res) {
      const n = h.n(), room = Math.max(0, n - 1 - start);
      res = { moves: Math.max(moves, blips), idxMoves: moves, blips, multi, n, room, want: mode === 'tap' ? 1 : Math.min(expectedMoves(downFrames, fps), room) };
      if (mode === 'end') {
        const atEnd = h.index() === n - 1;
        step(w, fps, Math.round(fps * 0.2)); key(w, code, true); step(w, fps, Math.max(1, Math.round(fps * 0.07))); key(w, code, false); step(w, fps, Math.round(fps * 0.2));
        res.end = !wrapped && atEnd ? (h.index() === 0 ? 'ok' : 'tap did not wrap (' + h.index() + ')') : wrapped ? 'held repeat wrapped' : 'did not reach the end (' + idx + '/' + (n - 1) + ')';
      }
    }
  } catch (e) { res = { err: String(e?.message || e).slice(0, 120) }; }
  finally { try { w?.dispose(); } catch (e) {} s.restore(); rawKeys().clear(); }
  if (s.errs.length && !res.err && flag('v')) res.consoleErrors = s.errs.length;
  return res;
}

// close guard: a dialogue closed with Space (held 0.6 s) must not make the hero jump
async function leakTest(fps) {
  const s = silence(); let w, res;
  try {
    rawKeys().clear();
    w = await makeWorld(PANELS.dialogue.level(), { scene: false }); w.ctx.player.iframes = 1e9;
    step(w, fps, fps);
    const npc = w.entities.find((e) => e.part?.type === 'npc_meadow_baker'); const H = npcHub(w.ctx);
    const d = H.openDialogue(npc, [{ text: 'Bye now.', choices: [] }], { name: 'QA' }); step(w, fps, 2); d.shown = 999; d.wait = 0;
    step(w, fps, Math.round(fps * 0.3));
    const p = w.ctx.player, y0 = p.pos.y; let maxY = y0;
    key(w, 'Space', true);
    for (let i = 0; i < Math.round(fps * 0.6); i++) { w.update(1 / fps); maxY = Math.max(maxY, p.pos.y); }
    const closed = H.panel == null;
    key(w, 'Space', false);
    for (let i = 0; i < Math.round(fps * 0.5); i++) { w.update(1 / fps); maxY = Math.max(maxY, p.pos.y); }
    res = !closed ? { err: 'Space did not close the talk' } : maxY - y0 > 0.05 ? { err: `hero jumped ${(maxY - y0).toFixed(2)} m` } : { ok: true };
  } catch (e) { res = { err: String(e?.message || e).slice(0, 120) }; }
  finally { try { w?.dispose(); } catch (e) {} s.restore(); rawKeys().clear(); }
  return res;
}

const rows = [], offenders = []; let fails = 0, skips = 0;
for (const name of Object.keys(PANELS)) {
  if (FILTER && !name.includes(FILTER)) continue;
  for (const fps of FPS) {
    const tap = await measure(name, fps, 'tap'), hold = await measure(name, fps, 'hold'), end = await measure(name, fps, 'end');
    const guard = await measure(name, fps, 'guard'), back = await measure(name, fps, 'back');
    const tapOk = !tap.err && tap.moves === 1 && !tap.multi;
    const holdOk = !hold.err && hold.moves === hold.want && hold.moves >= 1 && hold.moves <= HOLD_MAX && !hold.multi;
    const endOk = !end.err && end.end === 'ok', guardOk = !guard.err, backOk = !back.err;
    const errs = [tap, hold, end, guard, back].filter((r) => r.err).map((r) => r.err);
    const st = tapOk && holdOk && endOk && guardOk && backOk ? 'PASS' : errs.length && !(tapOk || holdOk) ? 'ERR' : 'FAIL';
    if (st !== 'PASS') fails++;
    rows.push({ panel: name, fps, tap: tap.err ? 'err' : tap.moves, hold1s: hold.err ? 'err' : `${hold.moves}/${hold.want}`, end: end.err ? 'err' : end.end, guard: guard.err || 'ok', back: back.err || 'ok', 'idx/blips': tap.err || hold.err ? '' : `${tap.idxMoves}/${tap.blips} ${hold.idxMoves}/${hold.blips}`, result: st });
    if (st !== 'PASS') offenders.push(`${name} @${fps}fps: tap=${tap.err || tap.moves} (want 1), 1s hold=${hold.err || hold.moves} (want ${hold.want}), end=${end.err || end.end}, guard=${guard.err || 'ok'}, back=${back.err || 'ok'}`);
  }
}

if (!FILTER || 'leak'.includes(FILTER) || 'dialogue'.includes(FILTER)) for (const fps of FPS) {
  const r = await leakTest(fps); if (r.err) { fails++; offenders.push(`close guard @${fps}fps: ${r.err}`); }
  rows.push({ panel: 'closeGuard', fps, tap: '-', hold1s: '-', end: '-', guard: r.err || 'no jump', back: '-', 'idx/blips': '', result: r.err ? 'FAIL' : 'PASS' });
}

// ------------------------------------------------------------------ DOM panels in the real build
const DOM = [
  { name: 'workshop', open: 'workshop', args: { inPlay: false }, next: 'ArrowDown' },
  { name: 'boxgen', open: 'boxgen', args: {}, next: 'ArrowDown' },
  { name: 'stickerBook', open: 'stickerBook', args: {}, next: 'ArrowRight' },
].filter((d) => !FILTER || d.name.toLowerCase().includes(FILTER.toLowerCase()));
if (DOM.length && !flag('no-browser')) {
  const dist = opt('dist', '/tmp/V1-12/dist');
  let app = null;
  try {
    if (flag('build') || !fs.existsSync(path.join(dist, 'index.html'))) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    app = await openApp(dist, { width: 1280, height: 720, gc: false });
    const { pg } = app;
    // G0.5 (CONTRACTS3 20): boxgen (and other wave-6/7 _base panels) live in the lazy extras chunk; their openers register when it loads
    await pg.evaluate(() => window.app?.editor?.registry?.ensurePacks?.(['extras'])).catch(() => {});
    const has = await pg.evaluate(() => Object.keys(globalThis.__tbMenuNav?.panels || {}));
    const tick = (fps, ms) => pg.evaluate((fps, n) => { for (let i = 0; i < n; i++) globalThis.__tbMenuNav.tick(1 / fps); }, fps, Math.max(1, Math.round((ms / 1000) * fps)));
    const info = () => pg.evaluate(() => globalThis.__tbMenuNav.focus());
    const live = () => pg.evaluate(() => globalThis.__tbMenuNav.live);
    async function openDom(D) {
      await pg.evaluate(() => { globalThis.__tbMenuNav.manual = true; });
      const ok = await pg.evaluate((n, a) => { try { return !!globalThis.__tbMenuNav.panels[n]?.(a); } catch (e) { return 'ERR ' + e.message; } }, D.open, D.args);
      await sleep(150); await tick(60, 300); // opening guard
      return ok;
    }
    async function closeDom() { await pg.keyboard.down('Escape'); await tick(60, 70); await pg.keyboard.up('Escape'); await tick(60, 200); await sleep(350); return (await live()) === 0; }
    for (const D of DOM) {
      if (!has.includes(D.open)) { rows.push({ panel: D.name, fps: '-', tap: '-', hold1s: '-', end: '', guard: '', back: '', 'idx/blips': '', result: 'ERR (no opener)' }); fails++; continue; }
      for (const fps of FPS) {
        const r = { panel: D.name, fps };
        const run = async (ms) => {
          const o = await openDom(D); if (o !== true) return { err: 'open: ' + o };
          const i0 = await info(); let downFrames = 0;
          await pg.keyboard.down(D.next);
          const frames = Math.max(1, Math.round((ms / 1000) * fps));
          for (let f = 0; f < frames; f++) { downFrames++; await pg.evaluate((fps) => globalThis.__tbMenuNav.tick(1 / fps), fps); }
          await pg.keyboard.up(D.next); await tick(fps, 400);
          const i1 = await info();
          const closed = await closeDom();
          return { moves: (i1?.moves ?? 0) - (i0?.moves ?? 0), want: expectedMoves(downFrames, fps), closed, n: i1?.n };
        };
        const tap = await run(TAP_MS), hold = await run(HOLD_MS);
        const tapOk = !tap.err && tap.moves === 1, holdOk = !hold.err && hold.moves >= 1 && hold.moves <= HOLD_MAX && (hold.moves === hold.want || hold.moves < hold.want /* stopped at the edge */);
        const backOk = !tap.err && tap.closed && hold.closed;
        const st = tapOk && holdOk && backOk ? 'PASS' : 'FAIL'; if (st !== 'PASS') fails++;
        rows.push(Object.assign(r, { tap: tap.err || tap.moves, hold1s: hold.err || `${hold.moves}/${hold.want}`, end: '-', guard: '-', back: backOk ? 'ok' : 'Esc did not close', 'idx/blips': 'dom', result: st }));
        if (st !== 'PASS') offenders.push(`${D.name} @${fps}fps: tap=${tap.err || tap.moves}, hold=${hold.err || hold.moves}/${hold.want}, back=${backOk}`);
      }
    }
    if (app.errors.length && flag('v')) log(app.errors.slice(0, 8).join('\n'));
  } catch (e) { rows.push({ panel: 'dom', fps: '-', tap: '-', hold1s: '-', end: '', guard: '', back: '', 'idx/blips': '', result: 'ERR ' + String(e.message || e).slice(0, 80) }); fails++; }
  finally { try { await app?.close(); } catch (e) {} }
} else if (DOM.length) { for (const D of DOM) { rows.push({ panel: D.name, fps: '-', tap: '-', hold1s: '-', end: '', guard: '', back: '', 'idx/blips': '', result: 'SKIP (--no-browser)' }); skips++; } }
for (const [k, why] of Object.entries(NO_MENU)) { if (FILTER && !k.includes(FILTER)) continue; rows.push({ panel: k, fps: '-', tap: '-', hold1s: '-', end: '', guard: '', back: '', 'idx/blips': '', result: 'n/a: ' + why.slice(0, 60) }); skips++; }

log(table(rows));
finish({ name: 'menu.nav', status: fails ? 'FAIL' : 'PASS', summary: `${rows.length - skips - fails}/${rows.length - skips} panel x fps cases pass (tap=1, 1 s hold = MenuNav count <=${HOLD_MAX}, held repeat stops at the end, open guard, Esc closes); ${skips} rows without a menu / skipped`, metrics: { cases: rows.length - skips, fails }, offenders, rows,
  notes: ['V1-12: every panel navigates through ui/hud/menunav.js (input/MenuNav.js) once per render frame from raw key state: 320 ms delay, 110 ms repeat, wrap on tap, stop at the end on hold, E / Enter / Space confirm, Esc / Backspace back.',
    'Before V1-12 (0D baseline): garage, dialogue, shop and satchel bench moved once per render frame while held at 30 / 60 fps (edge detection of inp.move inside physics substeps) and never repeated at 144 fps.'] });
