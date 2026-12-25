// W5a-FRONT: the front end's styles (injected once; the chunk must not need assets/index.css changes). The page is laid out here in
// units (12u: twelve pixels of the picture, handheld/pane.js) and drawn by ui/handheld/mirror.js in the finish every screen shares:
// `--hh` names what stands behind an element (mirror.js SURFACES), and all light, edges and patterns come from handheld/finish.js.
import { units } from '../ui/handheld/mirror.js';
const CSS = `
.tbf { position: absolute; inset: 0; z-index: 60; pointer-events: auto; user-select: none; -webkit-user-select: none; overflow: hidden; overflow: clip; } /* clip: nothing may scroll the menu sideways */
.tbf:not(.demo) .tbf-demo-label,.tbf.demo :is(.tbf-stage,.tbf-hints,.tbf-veil,.tbf-version){display:none}
.tbf-demo-label{position:absolute;bottom:14u;left:50%;transform:translateX(-50%);white-space:pre;padding:9u 26u 11u;--hh:strip gold}
.tbf.overlay { z-index: 95; }
.tbf.tbf-hidden { display: none; }
.tbf * { box-sizing: border-box; }
.tbf button { border: 0; background: none; box-shadow: none; cursor: pointer; text-align: inherit; padding: 0; margin: 0; font-size: inherit; }
.tbf :is(h1,h2,h3,p) { margin: 0; font-size: inherit; font-weight: inherit; }
.tbf :is(b,h2,h3) { font-weight: 800; }
.tbf .tbf-ic { display: inline-grid; place-items: center; flex: none; width: 18u !important; height: 18u !important; }
.tbf .tbf-ic svg { display: block; width: 100%; height: 100%; }
@property --shown { syntax: '<number>'; inherits: false; initial-value: 1; } .tbf-dio { position: absolute; inset: 0; --shown: 1; transition: --shown 0.9s ease; } .tbf.live .tbf-dio { --shown: 0; } /* the hills behind the title until the live level is in are drawn: backdrop.js */
.tbf-veil { position: absolute; inset: 0; pointer-events: none; }
.tbf.overlay .tbf-veil { --hh: veil #2a2140 0.5; }
body:has(.tbf.overlay:not(.tbf-hidden)) :is(.pause-card, .pause-pane, .tb-status, .tb-smallscreen) { visibility: hidden; } /* they showed behind the hints, or over the tabs */
@keyframes tbfIn { from { transform: translateY(12u); } to { transform: none; } }
@keyframes tbfLetter { 0% { transform: translateY(-90u); } 55% { transform: translateY(7u); } 78% { transform: translateY(-3u); } 100% { transform: none; } }
@keyframes tbfHop { 0%, 86%, 100% { transform: none; } 92% { transform: translateY(-5u); } }
@keyframes tbfBob { 0%, 100% { transform: none; } 50% { transform: translateY(3u); } }
/* stage + cards */
.tbf-stage { position: absolute; inset: 0 0 26u; display: grid; place-items: center; padding: 8u; }
.tbf-screen { animation: tbfIn 0.2s ease-out both; max-width: 100%; max-height: 100%; display: flex; flex-direction: column; align-items: center; min-height: 0; }
.tbf-card { position: relative; padding: 0 22u 20u; max-height: calc(100vh - 42u); display: flex; flex-direction: column; min-height: 0; --hh: sheet teal paper 0; }
.tbf-card.wide { width: min(620u, calc(100vw - 16u)); height: calc(100vh - 42u) !important; } .tbf-card.mid { width: min(580u, calc(100vw - 16u)); } .tbf-card.narrow { width: min(470u, calc(100vw - 16u)); }
[data-screen=make] .tbf-card { --hh: sheet leaf gifts 0; } [data-screen=school] .tbf-card, [data-screen=firstrun] .tbf-card { --hh: sheet blue stars 0; } [data-screen=sets] .tbf-card { --hh: sheet orange gifts 0; }
[data-screen=credits] .tbf-card { --hh: sheet pink hearts 0; } [data-screen=games] .tbf-card { --hh: sheet orange boots 0; } [data-screen=copy] .tbf-card { --hh: sheet leaf notes 0; }
[data-settings] { height: calc(100vh - 42u) !important; } [data-settings=controls] { --hh: cloth options !important; } [data-settings=camera] { --hh: cloth moves !important; } [data-settings=sound] { --hh: cloth sound !important; } [data-settings=display] { --hh: cloth extras !important; } [data-settings=game] { --hh: cloth muts !important; } [data-settings=data] { --hh: cloth main !important; }
.tbf-head { display: flex; align-items: center; gap: 10u; margin: 13u 0 9u; min-height: 27u; flex: none; }
.tbf-head h2 { display: flex; align-items: center; gap: 7u; font-size: 23u; white-space: nowrap; }
.tbf-head h2 .tbf-ic { width: 23u !important; height: 23u !important; color: #1aa6a0; }
.tbf-head .sp { flex: 1; } .tbf-head small { font-size: 14u; color: ${'#8f6d5b'}; }
.tbf-scroll { overflow-y: auto; overflow-x: hidden; min-height: 0; padding: 3u 14u 6u 3u; margin: 0 -10u 0 -3u; }
.tbf .tbf-back { height: 25u; padding: 0 11u 3u 6u; flex: none; }
.tbf-sub { margin: 0 0 9u !important; font-size: 15u !important; color: #8f6d5b; } .tbf-note { font-size: 14u !important; color: #8f6d5b; }
/* logo: letters cut out of felt */
.tbf-logo { display: flex; justify-content: center; gap: 1u; line-height: 1; }
.tbf-logo span { display: block; width: 68u; height: 84u; margin-right: -4u; --hh-text: none; --hh: letter var(--c) var(--c) big; animation: tbfLetter 0.6s ease-out both, tbfHop 6s linear infinite; animation-delay: calc(var(--i) * 70ms), calc(1.5s + var(--i) * 130ms); }
.tbf-logo span:last-child, .tbf-logo.small span:last-child { margin-right: 0; } .tbf-logo.small span { width: 41u; height: 51u; margin-right: -3u; animation: tbfHop 6s linear infinite; animation-delay: calc(1s + var(--i) * 130ms); }
.tbf-title { display: flex; flex-direction: column; align-items: center; gap: 10u; }
.tbf .tbf-tag { padding: 7u 30u 10u 18u; color: #fffaf0; font-size: 18u; --hh: ribbon teal; }
.tbf .tbf-press { margin-top: 26u; display: inline-flex; align-items: center; gap: 7u; padding: 10u 24u 14u; font-size: 20u; font-weight: 800; --hh: patch gold stars 14; animation: tbfBob 1.6s ease-in-out infinite; }
.tbf-press .tb-key { height: 24u; }
.tbf:has(.tbf-title) .tbf-hints { display:none; }
.tbf-version { position: absolute; left: 10u; bottom: 8u; font-size: 13u; color: #ffffff; --hh-text: bare; }
/* main menu: patches sewn from wool */
.tbf-menu { display: flex; flex-direction: column; align-items: center; gap: 11u; width: min(600u, calc(100vw - 20u)); }
.tbf-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9u; width: 100%; } .tbf-tiles:not(:has([data-tile=sets])) [data-tile=play] { grid-row: span 2; flex-direction: column; justify-content: center; text-align: center; gap: 10u; } .tbf-tiles:not(:has([data-tile=sets])) [data-tile=play] .ico { width: 62u; height: 62u; } .tbf .tbf-tiles:not(:has([data-tile=sets])) [data-tile=play] .ico .tbf-ic { width: 42u !important; height: 42u !important; } .tbf-tiles:not(:has([data-tile=sets])) [data-tile=play] b { font-size: 28u; }
.tbf .tbf-tile { --b: #4d8dff; --m: dots; position: relative; display: flex; align-items: center; gap: 9u; min-height: 76u; padding: 8u 12u 12u; color: #ffffff; --hh: patch var(--b) var(--m); }
.tbf .tbf-tile.nav-focus { --hh: patch var(--b) var(--m) | chosen gold 9; }
.tbf-tile[data-tile=play] { --m: boots; } .tbf-tile[data-tile=make] { --m: gifts; } .tbf-tile[data-tile=school] { --m: hats; } .tbf-tile[data-tile=settings] { --m: cogs; } .tbf-tile[data-tile=credits] { --m: hearts; } .tbf-tile[data-tile=sets] { --m: stars; }
.tbf-tile .ico { width: 38u; height: 38u; flex: none; display: grid; place-items: center; color: var(--b); --hh: badge #fff6e2; }
.tbf .tbf-tile .ico .tbf-ic { width: 25u !important; height: 25u !important; }
.tbf-tile .tx { display: flex; flex-direction: column; min-width: 0; gap: 3u; }
.tbf-tile b { font-size: 20u; white-space: nowrap; --hh-text: rim var(--b); } .tbf-tile small { font-size: 14u; line-height: 1.07; color: #fff6e2; }
.tbf-tile.big { grid-row: span 2; flex-direction: column; justify-content: center; text-align: center; } .tbf-tile.big b { font-size: 26u; }
.tbf-ring { position: absolute; right: 9u; bottom: 11u; width: 32u; height: 32u; } .tbf-ring svg { display: block; width: 100%; height: 100%; }
.tbf .tbf-tile[data-tile=school] { padding-right: 42u; } .tbf-tile[data-tile=school] .tx { margin-right: -8u; }
.tbf-tile .tbf-ring b { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12u; white-space: nowrap; }
.tbf-foot { display: flex; flex-wrap: wrap; justify-content: center; gap: 8u; margin-top: 16u; } /* far enough below the tiles that left / right between tiles never jumps down to a link (ui/hud/menunav.js geometric focus) */
.tbf .tbf-link { display: inline-flex; align-items: center; gap: 6u; height: 27u; padding: 0 13u 4u; font-size: 15u; --hh: btn cream 8 paper; } .tbf .tbf-link.nav-focus { --hh: btn gold 8 paper; }
.tbf-link .tbf-ic { color: #1aa6a0; } .tbf-link b { color: #c96a12; }
/* list rows (Make, School, Toy Sets, first run) */
.tbf-rows { display: grid; gap: 6u; } .tbf-rows.two { grid-template-columns: 1fr 1fr; }
.tbf .tbf-row { --b: #4d8dff; display: flex; align-items: center; gap: 11u; padding: 6u 16u 9u 10u; min-height: 45u; --hh: card #fffaf0 paper 8; }
.tbf .tbf-row.nav-focus { color: #fffaf0; --hh: band; }
.tbf-row .ico { width: 32u; height: 32u; flex: none; display: grid; place-items: center; color: #ffffff; --hh: badge var(--b); } .tbf .tbf-row .ico .tbf-ic { width: 20u !important; height: 20u !important; }
.tbf-row .tx { display: flex; flex-direction: column; gap: 3u; min-width: 0; } .tbf-row b { font-size: 18u; } .tbf-row small { font-size: 14u; color: #8f6d5b; line-height: 1.07; } .tbf-row.nav-focus small { color: #ffe9c8; }
/* Game Select: toy boxes on a shelf */
.tbf-shelf-h { margin: 3u 2u 6u; display: flex; align-items: center; gap: 6u; font-size: 17u; font-weight: 800; } .tbf-shelf-h .tbf-ic { color: #1aa6a0; } .tbf-shelf-h small { font-weight: 400; }
.tbf-shelf { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9u; margin-bottom: 10u; }
.tbf-box { --c: #ffb21a; --c2: #9b6bff; position: relative; display: flex; flex-direction: column; --hh: card #fffaf0 paper 7; } .tbf-box:has(.nav-focus) { --hh: card #fffaf0 paper 7 | chosen gold 7; }
.tbf-cover { position: relative; height: 52u; margin: 5u 5u 0; display: grid; place-items: center; overflow: hidden; background: none !important; --hh: patch var(--c) dots 5; }
.tbf-cover .lid, .tbf-cover .badge { display: none; } .tbf-cover .nm { padding: 0 8u; text-align: center; font-size: 17u; font-weight: 800; color: #ffffff; --hh-text: rim var(--c); }
.tbf-cover.illustrated svg { position: absolute; right: 5u; top: 5u; width: 38u; height: 38u; } .tbf-cover.illustrated .nm { justify-self: start; width: 68%; text-align: left; }
.tbf-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.tbf-bx { padding: 6u 8u 9u; display: flex; flex-direction: column; gap: 5u; flex: 1; min-height: 0; } .tbf-bx .tg { font-size: 14u; line-height: 1.05; color: #8f6d5b; }
.tbf-chips { display: flex; flex-wrap: wrap; gap: 4u; } .tbf-chip { display: inline-flex; align-items: center; height: 17u; padding: 0 7u 1u; font-size: 13u; --hh: sunk #f3dfb6 5; }
.tbf-prog { display: flex; align-items: center; gap: 6u; font-size: 13u; color: #8f6d5b; } .tbf-prog .bar { flex: 1; height: 8u; --hh: sunk #ecd8ae 4; } .tbf-prog .bar i { display: block; height: 100%; min-width: 8u; --hh: plain leaf 4; } .tbf-prog .st { color: #c97e00; }
.tbf-acts { display: flex; gap: 5u; margin-top: auto; }
.tbf .tb-act, .tbf .tbf-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5u; height: 26u; padding: 0 11u 3u; font-size: 15u; white-space: nowrap; min-width: 0; flex: none; color: #5b3a2b; --hh: btn #f3dfb6 7; }
.tbf .tb-act .tbf-ic { width: 14u !important; height: 14u !important; } .tbf .tbf-acts .tb-act { flex: 1; padding: 0 5u 3u; } .tbf .tbf-acts .tb-act.sm { flex: 0 0 28u; }
.tbf .tb-act.go, .tbf .tbf-btn.primary { color: #ffffff; --hh: btn leaf 7; } .tbf .tbf-btn.danger { color: #ffffff; --hh: btn pink 7; } .tbf .tbf-btn.armed { color: #ffffff; --hh: btn red 7; }
.tbf :is(.tb-act, .tbf-btn).nav-focus { color: #5b3a2b; --hh: btn gold 7; }
/* tabs + options (Settings) */
.tbf-tabs { display: flex; gap: 3u; align-items: flex-end; margin: 0 0 8u; flex: none; border-bottom: 0; --hh: line; }
.tbf .tbf-tab { height: 27u; padding: 6u 9u 0; display: inline-flex; align-items: center; justify-content: center; gap: 5u; font-size: 15u; color: #ffffff; flex: 1 1 auto; --k: teal; --hh: tab var(--k); } .tbf .tbf-tab.on { padding-top: 0; font-weight: 800; --hh: tab var(--k) on; } .tbf .tbf-tab.nav-focus { color: #5b3a2b; --hh: tab gold on; }
.tbf-tab[data-tab=controls] { --k: #4f9fe0; } .tbf-tab[data-tab=camera] { --k: #56a83c; } .tbf-tab[data-tab=sound] { --k: #ec7f2c; } .tbf-tab[data-tab=display] { --k: #8a63d2; } .tbf-tab[data-tab=game] { --k: #e2568d; } .tbf-tab[data-tab=data] { --k: #d99a10; }
.tbf .tbf-tab .tbf-ic { width: 15u !important; height: 15u !important; }
.tbf-opt { display: flex; align-items: center; gap: 12u; padding: 6u 2u 8u; --hh: line; } .tbf-opt:last-child { --hh: none; }
.tbf-opt .lbl { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3u; } .tbf-opt .lbl b { font-size: 17u; font-weight: 800; } .tbf-opt .lbl small { font-size: 14u; line-height: 1.05; color: #8f6d5b; }
.tbf-seg { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2u; padding: 3u; flex: none; max-width: 62%; --hh: sunk #f7e6c2 9; }
.tbf-slide { display: flex; align-items: center; gap: 9u; flex: none; } .tbf-slide input { width: 150u; height: 22u; margin: 0; cursor: pointer; } .tbf-slide b { min-width: 40u; font-size: 15u; font-weight: 400; text-align: right; }
.tbf .tbf-seg button { height: 22u; min-width: 30u; padding: 0 8u 2u; font-size: 15u; text-align: center; white-space: nowrap; color: #8f6d5b; }
.tbf .tbf-seg button.on { color: #ffffff; --hh: btn teal 7; } .tbf .tbf-seg button.nav-focus { color: #5b3a2b; --hh: btn #ffe28a 7; } .tbf .tbf-seg button.on.nav-focus { color: #5b3a2b; --hh: btn gold 7; }
.tbf-meter { height: 11u; width: 130u; --hh: sunk #ecd8ae 5; } .tbf-meter i { display: block; height: 100%; min-width: 11u; background: none !important; --hh: plain leaf 5; }
.tbf-scheme { display: grid; grid-template-columns: 1fr 1fr; gap: 10u; } .tbf .tbf-scheme .tbf-row { flex-direction: column; align-items: flex-start; padding: 12u 25u 14u 16u; } .tbf .tbf-scheme .tbf-row.on { color: #5b3a2b; --hh: card #fffaf0 paper 8 | chosen teal 8; } .tbf-scheme .tbf-row.on small { color: #8f6d5b; }
.tbf-test { display: flex; gap: 5u; flex-wrap: wrap; } .tbf-test span:not(.tb-key span) { display: inline-flex; align-items: center; gap: 3u; height: 25u; padding: 0 8u; font-size: 14u; --hh: sunk #f3dfb6 7; } .tbf-test span.ok:not(.tb-key span) { color: #ffffff; --hh: btn leaf 7; }
.tbf-timer { display: block; width: 100%; height: 8u; --hh: sunk #ecd8ae 4; } .tbf-timer i { display: block; height: 100%; --hh: plain teal 4; }
/* credits roll */
.tbf-roll { position: relative; height: 210u; overflow: hidden; color: #ffffff; --hh: patch #5b4a94 stars 8; }
.tbf-roll .in { position: absolute; left: 0; right: 0; top: 0; padding: 26u 0 40u; text-align: center; animation: tbfRoll var(--dur, 40s) linear 1.2s infinite; }
html[data-tb-reduce-motion] .tbf-roll { overflow-y: auto; } html[data-tb-reduce-motion] .tbf-roll .in { position: static; animation: none; } @media (prefers-reduced-motion: reduce) { .tbf-roll { overflow-y: auto; } .tbf-roll .in { position: static; } }
.tbf .tbf-roll h3 { margin: 18u 0 5u; font-size: 17u; color: #ffd84a; } .tbf .tbf-roll p { margin: 3u 0; font-size: 16u; } .tbf .tbf-roll .big { font-size: 25u; font-weight: 800; margin-top: 22u; }
@keyframes tbfRoll { 0% { transform: translateY(0); } 100% { transform: translateY(-100%); } }
/* hint strip */
.tbf-hints { position: absolute; left: 0; right: 0; bottom: 4u; height: 22u; display: flex; align-items: center; justify-content: center; font-size: 14u; color: #ffffff; --hh-text: bare; }
.tbf .tbf-hints .tb-hintbar > span { --hh-text: bare; }
.tbf-toast { position: absolute; left: 50%; bottom: 32u; transform: translateX(-50%); padding: 8u 22u 12u; font-size: 16u; animation: tbfIn2 0.2s ease-out; z-index: 5; max-width: 84vw; text-align: center; --hh: strip gold; } .tbf-toast.bad { --hh: strip red; } .tbf-toast.good { --hh: strip leaf; }
@keyframes tbfIn2 { from { transform: translate(-50%, 10u); } to { transform: translateX(-50%); } }
/* narrow windows (max-width: 560 units: .tight is set by mirror.js) */
.tbf.tight .tbf-tile b { font-size: 18u; } .tbf.tight .tbf-tile { padding: 6u 8u 10u; gap: 7u; min-height: 68u; } .tbf.tight .tbf-tile .ico { width: 30u; height: 30u; } .tbf.tight .tbf-tile small { font-size: 13u; } .tbf.tight .tbf-logo:not(.small) span { width: 56u; height: 70u; }
.tbf.tight .tbf-shelf { grid-template-columns: repeat(2, minmax(0, 1fr)); } .tbf.tight .tbf-opt { flex-wrap: wrap; gap: 5u; } .tbf.tight .tbf-opt .lbl { flex-basis: 100%; } .tbf.tight .tbf-seg { max-width: 100%; } .tbf.tight .tbf-tab .tbf-ic { display: none; } .tbf.tight .tbf-tab { padding-inline: 4u; } .tbf.tight .tbf-rows.two { grid-template-columns: 1fr; } .tbf.tight .tbf-card { padding-inline: 16u; } .tbf.tight .tbf-head small { display: none; }
.tbf.tight .tbf-tiles .tbf-tile { flex-direction: column; justify-content: center; text-align: center; padding: 8u 8u 12u; } .tbf.tight .tbf-tiles .tbf-tile .tx { margin: 0; } .tbf.tight .tbf-tiles .tbf-tile:not(.play) small, .tbf.tight .tbf-row small, .tbf.tight [data-firstrun] .tbf-sub { display: none; }
.tbf.tight .tbf-tiles .tbf-tile { min-height: 58u; gap: 3u; } .tbf.tight .tbf-tiles [data-tile=play] .ico { width: 56u; height: 56u; } .tbf.tight .tbf-menu .tbf-logo span { width: 42u !important; height: 52u !important; } .tbf.tight .tbf-menu { gap: 7u; padding-bottom: 14u; } .tbf.tight .tbf-foot { margin-top: 8u; } .tbf.tight .tbf-foot .n { display: none; }
.tbf.tight .tbf-card > .tbf-rows { min-height: 0; overflow-y: auto; } .tbf.tight .tbf-scheme .tbf-row { padding: 9u 22u 12u 12u; } .tbf.tight [data-screen=school] .tbf-sub { display: none; }
@media (prefers-reduced-motion: reduce) { .tbf *, .tbf-press, .tbf-logo span { animation: none !important; } } html[data-tb-reduce-motion] .tbf *:not(.in) { animation: none !important; }
`;
export function ensureFrontCss() {
  if (typeof document === 'undefined' || document.getElementById('tbf-css')) return;
  const s = document.createElement('style'); s.id = 'tbf-css'; s.textContent = units(CSS); document.head.append(s);
}
