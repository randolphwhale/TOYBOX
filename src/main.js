import './ui/ui.css';
import { App, loadPlayChunk } from './App.js';
import { registry } from './registry.js';
import { unminifyLevel } from './core/LevelStore.js';
import { sampleLevel } from './sampleLevel.js';
import { ensureShows } from './franchises/index.js';

// W7 0C: franchises other than meadow are lazy chunks (assets/fr-<id>.js). Boot loads only the chunks the starting level
// needs, then builds the App. App.enterPlay / App.travel await registry.ensureFor() themselves (docs/HOOKS3.md);
// Editor / Palette / thumbnails handle chunks that arrive later natively; installLazyHooks() only prefetches on store reset.
const bootEl = () => document.getElementById('boot');
// W5a-FRONT (V3_WAVE5 2): the play-first front end (src/front/**, lazy chunk assets/front.js) paints the title before the editor, the
// play engine or the meadow chunk are in. Skipped (boot straight into the editor, as before) for a share link (#lvl=...), ?notitle,
// localStorage toybox.skipTitle = '1', and under headless automation unless ?title or toybox.forceTitle = '1' (other streams'
// harnesses rely on "headless skips the title"). Same rules as the old EditorUI title (src/editor/TitleScreen.js, now a shim).
function frontWanted() {
  try {
    if (/^#lvl=/.test(location.hash || '')) return false;
    const q = new URLSearchParams(location.search || ''); const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    if (q.has('notitle') || get('toybox.skipTitle') === '1') return false;
    if (q.has('title') || get('toybox.forceTitle') === '1') return true;
    if (navigator.webdriver && /Headless/i.test(navigator.userAgent || '')) return false;
  } catch (e) {}
  return true;
}
function startLevel() {
  try {
    const s = localStorage.getItem('toybox.autosave');
    if (s) { let o = JSON.parse(s); if (o && !Array.isArray(o.parts) && Array.isArray(o.p)) o = unminifyLevel(o); if (o && Array.isArray(o.parts) && o.parts.length) return o; }
  } catch (e) {}
  return sampleLevel;
}

// A tab left open while the site moves on: only the last few builds stay on it (dev/build/publish.mjs), so a file this page has not
// needed yet can be gone. Say so and offer the new version, instead of a button that does nothing. Vite sends the event.
addEventListener('vite:preloadError', async () => {
  if (!window.app || document.querySelector('.tb-stale')) return; // still starting: boot() deals with that
  const el = document.createElement('div'); el.className = 'tb-stale'; el.setAttribute('role', 'alert'); document.body.appendChild(el); el.hidden = true;
  const mine = document.querySelector('script[type=module]')?.getAttribute('src');
  let page = ''; try { const r = await fetch(location.pathname + location.search, { cache: 'reload' }); if (r.ok) page = await r.text(); } catch (e) { /* offline */ }
  const newer = page && mine && !page.includes(mine), text = document.createElement('span');
  text.textContent = newer ? 'There is a newer version of Toybox. Reload to keep going. Your level is saved.' : 'Part of Toybox could not load. Check your connection, then reload.';
  const button = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; return b; };
  el.append(text, button('Reload', () => { try { window.app?.editor?.autosave?.flush(); } catch (e) {} location.reload(); }), button('Later', () => el.remove()));
  el.hidden = false;
});

function installLazyHooks(app) {
  // Play / travel wait for the level's chunks natively (App.enterPlay / App.travel); Editor re-meshes stub parts and redraws the
  // palette on registry.onLoaded; Palette.setFrFilter / requestThumb load chunks; thumbnails never cache stubs (docs/HOOKS3.md 0C).
  // Left here: the editor's level can change without Play (load, showcase, undo): fetch what it names in the background.
  try { app.store?.on?.('reset', (l) => { registry.ensureFor(l); }); } catch (e) {}
}

// G0.5: the editor is a lazy chunk (assets/editor.js). Its fetch starts first thing; the shell (renderer + sky) paints meanwhile with
// a small "Loading the editor" pill. window.app is published (and #boot removed) once the editor is built, as before.
async function boot() {
  const t0 = performance.now();
  try { window.app = null; } catch (e) {} // shadow the <div id="app"> named property: window.app is the App once the editor is up

  // the front end first: its chunk is small and imports nothing lazy, so the title paints while the big chunks stream in
  let front = null;
  const frontP = frontWanted() ? import('./front/Front.js').then((m) => {
    front = m.createFront(); front.show('title', { boot: true });
    const b = bootEl(); if (b) b.style.display = 'none';
    window.__toyboxBoot = { ...(window.__toyboxBoot || {}), titleAt: Math.round(performance.now()) };
    return front;
  }).catch((e) => { console.error('[boot] front end', e); return null; }) : null;
  // P3 (CONTRACTS3 20): the play engine (assets/play.js) and the meadow parts (assets/meadow.js, through registry.ensureFor below)
  // are lazy chunks too; their fetches start now, in parallel with the editor's
  const playMod = loadPlayChunk(); playMod.catch((e) => console.warn('[boot] play chunk', e));
  // The editor, its stub meta (assets/meta.js) and the showcase levels (assets/shows.js: Worlds list, hub portals) are over a third of
  // the download and the title needs none of them. With a title they wait until it is up and the parts behind it are in; without
  // one (straight into the editor) everything is fetched side by side.
  const parts = registry.ensureFor(startLevel()).catch((e) => console.warn('[boot] chunk preload', e));
  const late = () => { import('./franchises/manifest.meta.gen.js').catch(() => {}); return Promise.all([import('./editor/Editor.js'), ensureShows()]); };
  const lateP = frontP ? Promise.all([frontP, parts, playMod.catch(() => null)]).then(late) : late();
  lateP.catch(() => {}); // reported where it is awaited, below
  await parts;
  let app;
  try {
    app = new App(document.getElementById('app'), document.getElementById('ui'));
    window.__toyboxShell = app;
    if (frontP) { const f = await frontP; if (f) app.attachFront(f); }
    const b = bootEl(); if (b && !app.frontEnd) { b.classList.add('shell'); b.textContent = 'Loading the editor\u2026'; }
    window.__toyboxBoot = { ...(window.__toyboxBoot || {}), modulesReadyAt: Math.round(t0), shellAt: Math.round(performance.now()), chunks: registry.loadedFranchises() };
    // the editor is built once the play chunk has run too (module-level registrations of play code - rule vocabulary, panels -
    // are in place, as when everything sat in app.js); a failed play chunk loads again on the first Play
    await app.loadEditor(Promise.all([lateP, app.loadPlay().catch(() => null)]).then(([[m]]) => m));
    window.app = app;
    installLazyHooks(app);
    Object.assign(window.__toyboxBoot, { ms: Math.round(performance.now() - t0), readyAt: Math.round(performance.now()), chunks: registry.loadedFranchises() });
  } catch (e) { console.error(e); if (bootEl()) { bootEl().classList.remove('shell'); bootEl().textContent = 'Failed to start: ' + e.message; } window.toyboxFresh?.(); return; }
  bootEl()?.remove?.();
}
boot();
