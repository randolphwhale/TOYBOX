// k2_mode: one stylesheet for the mode kit's play HUD, results card, Level Settings card and HUD layout panel (injected once).
import { units } from '../handheld/mirror.js';
const CSS = `
${units(`/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element. --s: the size the maker chose */
.md-hud { position: fixed; inset: 0; pointer-events: none; z-index: 28; color: #fff; }
.md-reach { position: absolute; top: 0; left: 50%; width: 4px; }
.md-w { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 3u; padding: 3u; white-space: nowrap; font-size: calc(var(--u) * 17 * var(--s, 1)); line-height: 1; transform-origin: 50% 50%; } .md-w * { --hh-text: bare; }
.md-w .lb { font-size: .85em; } .md-w .v { display: flex; align-items: center; gap: 5u; font-size: 1.3em; font-weight: 800; } .md-w .v small { font-size: .72em; } .md-w svg, .md-chip svg { width: 1.15em; height: 1.15em; flex: none; }
.md-w .mb { width: 100%; min-width: 60u; height: 8u; --hh: sunk #ecd8ae 4; } .md-w .mb i { display: block; height: 100%; width: 0; min-width: 8u; background: none !important; --hh: plain gold 4; transition: width .18s; }
.md-w.checklist { align-items: flex-start; padding: 6u 12u 10u; --hh: strip gold; } .md-w.checklist * { --hh-text: plain; color: #5b3a2b !important; } .md-w.checklist > div { padding: 1u 0; }
.md-w.bump { animation: mdbump .32s ease-out; } @keyframes mdbump { 40% { transform: var(--tf) translateY(-5u); } 100% { transform: var(--tf); } }
.md-w.warn .v { color: #ffb3a8; }
.md-w.bar .track { width: 120u; height: 11u; --hh: sunk #ecd8ae 5; } .md-w.bar .track i { display: block; height: 100%; min-width: 9u; background: none !important; --hh: plain var(--c, gold) 5; transition: width .2s; } 
.md-w.icons .row { display: flex; gap: 2u; font-size: 1.2em; } .md-w.icons .row span { display: inline-flex; transition: opacity .2s; } .md-w.icons .row span.off { opacity: .3; }
.md-w.msg.chip, .md-w.msg.banner { padding: 5u 14u 9u; --hh: strip teal; } .md-w.msg.chip *, .md-w.msg.banner * { --hh-text: plain; color: #5b3a2b !important; } .md-w.msg.banner { font-size: calc(var(--u) * 24 * var(--s, 1)); font-weight: 800; }
.md-auto { position: absolute; left: 50%; top: var(--hz-mdauto, 8u); transform: translateX(-50%); display: flex; gap: 14u; align-items: center; }
.md-chip { display: flex; align-items: center; gap: 4u; font-size: 23u; font-weight: 800; --hh-text: bare; } .md-chip * { --hh-text: bare; } .md-chip small { font-size: 16u; font-weight: 400; } .md-chip.warn { color: #ffb3a8; } .md-chip .vs { font-size: 17u; } .md-chip .rv { color: #ffb3a8; }
.md-chip .pip { width: 11u; height: 11u; --hh: hollow; } .md-chip .pip.w { --hh: badge leaf; } .md-chip .pip.l { --hh: badge red; }
.md-banner { position: absolute; left: 50%; top: 34%; width: max-content; max-width: 90%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 6u; text-align: center; opacity: 0; transition: opacity .2s; } .md-banner.on { opacity: 1; }
.md-banner b { font-size: 36u; font-weight: 800; --hh-text: bare; } .md-banner span { padding: 5u 14u 9u; font-size: 17u; color: #5b3a2b; max-width: 70vw; --hh: strip gold; }
.md-count { position: absolute; left: 50%; top: 62%; transform: translate(-50%, -50%); font-size: 70u; font-weight: 800; opacity: 0; --hh-text: bare; } .md-count.pop { animation: mdpop .55s ease-out forwards; } @keyframes mdpop { 0% { opacity: 0; transform: translate(-50%,-62%); } 20% { opacity: 1; transform: translate(-50%,-50%); } 85% { opacity: 1; } 100% { opacity: 0; } }
.md-pop { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%); font-size: 27u; font-weight: 800; opacity: 0; --hh-text: bare; } .md-pop.go { animation: mdpop2 .8s ease-out forwards; } @keyframes mdpop2 { 0% { opacity: 0; transform: translate(-50%,-30%); } 20%, 70% { opacity: 1; transform: translate(-50%,-50%); } 100% { opacity: 0; transform: translate(-50%,-80%); } }
.md-beat { position: absolute; left: 50%; bottom: 24%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 3u; } .md-beat .ring { width: 26u; height: 26u; --hh: badge teal; } .md-beat .ring.beat { --hh: badge gold; } .md-beat .g { font-size: 18u; font-weight: 800; opacity: 0; --hh-text: bare; } .md-beat .g.go { animation: mdpop2 .6s ease-out forwards; }
.md-fly { position: absolute; transform: translate(-50%, -50%); font-size: 18u; font-weight: 800; white-space: nowrap; --hh-text: bare; }
.md-toast { position: absolute; left: 50%; bottom: 30%; transform: translateX(-50%); padding: 5u 14u 9u; font-size: 16u; color: #5b3a2b; opacity: 0; transition: opacity .2s; --hh: strip teal; } .md-toast.on { opacity: 1; }
.md-res-back { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; pointer-events: auto; --hh: veil #1c2450 .45; } .md-res-back * { box-sizing: border-box; }
.md-res { width: min(330u, 94vw); max-height: 98vh; padding: 14u 26u 14u; text-align: center; --hh: sheet teal stars 0; }
.md-res h2 { margin: 0; font-size: 29u; font-weight: 800; } .md-res h2.win { color: #d1335b; } .md-res h2.lose { color: #6a5aa8; }
.md-res .why { margin: 4u 0 7u; font-size: 15u; color: #8f6d5b; } .md-res .big { font-size: 34u; font-weight: 800; }
.md-res .medal { display: inline-flex; align-items: center; gap: 6u; margin: 7u 0 1u; padding: 4u 12u 7u; font-size: 16u; background: none !important; --hh: btn var(--c) 9; } .md-res .medal svg { width: 17u; height: 17u; }
.md-res .nb { color: #d1335b; margin-top: 4u; font-size: 16u; } .md-res .rows { margin: 8u 0 11u; display: grid; grid-template-columns: 1fr auto; gap: 0 14u; text-align: left; font-size: 16u; } .md-res .rows span, .md-res .rows b { padding: 2u 0 3u; font-weight: 400; --hh: line; } .md-res .rows b { text-align: right; }
.md-res .btns { display: flex; gap: 9u; justify-content: center; } .md-res button { font-size: 17u; padding: 6u 16u 10u; border: 0; background: none; cursor: pointer; --hh: btn #f3dfb6 8; } .md-res button.pri { color: #fff; font-weight: 800; --hh: btn red 8; } .md-res button.nav-focus, .md-res button.tb-navfocus { --hh: btn #f3dfb6 8 | chosen gold 8; } .md-res button.pri.nav-focus, .md-res button.pri.tb-navfocus { --hh: btn red 8 | chosen gold 8; } .md-res .hint { display: none; }
`)}/* Level Settings card */
.md-card { display: flex; flex-direction: column; gap: 8px; }
.md-card .sum { padding: 8px 10px; border-radius: 10px; background: #f6f8fd; color: var(--ink2, #3a4058); font: 800 12.5px var(--font, system-ui); line-height: 1.35; }
.md-card .presets { display: flex; flex-wrap: wrap; gap: 5px; } .md-card .presets button { font: 800 11.5px var(--font, system-ui); padding: 5px 9px; border-radius: 999px; border: 2px solid #dfe5f3; background: #fff; color: var(--ink2, #3a4058); cursor: pointer; display: inline-flex; gap: 4px; align-items: center; }
.md-card .presets button:hover { border-color: #ffc61a; } .md-card .presets button.on { background: #fff4c7; border-color: #ffc61a; }
.md-card .kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(98px, 1fr)); gap: 5px; }
.md-card .kinds button { font: 800 11.5px var(--font, system-ui); padding: 7px 6px; border-radius: 10px; border: 2px solid #dfe5f3; background: #fff; color: var(--ink2, #3a4058); cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 3px; }
.md-card .kinds button.on { border-color: #4d8dff; background: #eaf2ff; color: #1d4fb0; }
.md-card h4 { margin: 6px 0 0; font: 900 11px var(--font, system-ui); letter-spacing: .8px; text-transform: uppercase; color: var(--ink3, #8f97b8); }
.md-card .tip { font: 700 11.5px var(--font, system-ui); color: var(--ink3, #8f97b8); margin: -2px 0 0; }
.md-card .tb-row { margin: 0; }
/* HUD layout panel */
.md-lay { display: flex; flex-direction: column; gap: 8px; font: 800 12.5px var(--font, system-ui); color: var(--ink2, #3a4058); }
.md-lay .scr { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: linear-gradient(180deg, #8fd0ff 0%, #c9ecff 55%, #7cc56a 56%, #5aa94a 100%); outline: none; box-shadow: inset 0 0 0 2px #2a3252; user-select: none; }
.md-lay .scr:focus-visible { box-shadow: inset 0 0 0 3px #ffc61a; }
.md-lay .res { position: absolute; border: 2px dashed rgba(42,50,82,.35); border-radius: 8px; color: rgba(42,50,82,.55); font: 800 9px var(--font, system-ui); padding: 2px 4px; pointer-events: none; }
.md-lay .anc { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: rgba(42,50,82,.25); pointer-events: none; } .md-lay .anc.on { background: #ffc61a; box-shadow: 0 0 0 3px rgba(255,198,26,.35); }
.md-lay .wid { position: absolute; cursor: grab; transform-origin: 0 0; }
.md-lay .scr { --u: 2px; } .md-lay .wid .md-reach { position: absolute; top: 0; left: 50%; width: 4px; }
.md-lay .wid .md-w { position: static; transform: none; text-shadow: 0 2px 0 #2a2140, 0 0 3px #2a2140; } .md-lay .wid .md-w.checklist, .md-lay .wid .md-w.msg:not(.plain) { background: #fff6e0; text-shadow: none; } .md-lay .wid .track, .md-lay .wid .mb { background: #ecd8ae; border-radius: 9px; } .md-lay .wid .track i, .md-lay .wid .mb i { background: #ffc62e !important; border-radius: 9px; }
.md-lay .wid.sel .md-w { outline: 3px solid #ffc61a; outline-offset: 2px; }
.md-lay .wid.drag { cursor: grabbing; }
.md-lay .bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .md-lay .bar button { font: 800 12px var(--font, system-ui); padding: 5px 10px; border-radius: 9px; border: 2px solid #dfe5f3; background: #fff; cursor: pointer; color: var(--ink2, #3a4058); }
.md-lay .bar button.on { border-color: #ffc61a; background: #fff4c7; }
.md-lay .grid9 { display: grid; grid-template-columns: repeat(3, 22px); gap: 3px; } .md-lay .grid9 button { width: 22px; height: 18px; padding: 0; border-radius: 4px; }
.md-lay .note { font: 700 11.5px var(--font, system-ui); color: var(--ink3, #8f97b8); }
.md-lay .empty { padding: 18px; text-align: center; color: var(--ink3, #8f97b8); }
`;
export function ensureModeCss() {
  if (typeof document === 'undefined' || !document.head || document.__qaStub) return;
  if (document.querySelector('style[data-tb="md-kit"]')) return;
  const st = document.createElement('style'); st.dataset.tb = 'md-kit'; st.textContent = CSS; document.head.append(st);
}
