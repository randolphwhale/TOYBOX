// W5a-FRONT: the front end's styles (injected once; the chunk must not need assets/index.css changes). Same visual language as the
// rest of Toybox: white rounded cards with a soft 3D lip, the chunky six-colour TOYBOX logo, franchise colour chips, `.tb-act`
// buttons (ui.css), glyph keycaps (input/glyphs.js) and the shared yellow keyboard-focus ring of ui/hud/menunav.js (.tb-navfocus).
const CSS = `
.tbf { position: absolute; inset: 0; z-index: 60; pointer-events: auto; font-family: var(--font); color: var(--ink); user-select: none; -webkit-user-select: none; overflow: hidden; overflow: clip; } /* clip: the hills are wider than the window, and nothing may scroll the menu sideways */
.tbf:not(.demo) .tbf-demo-label,.tbf.demo :is(.tbf-stage,.tbf-hints,.tbf-veil,.tbf-version){display:none}
.tbf-demo-label{position:absolute;bottom:5%;left:50%;transform:translateX(-50%);background:#202846eb;color:white;white-space:pre;padding:12px 24px;border:2px solid white;border-radius:24px;font-weight:800}
.tbf.overlay { z-index: 95; }
.tbf.tbf-hidden { display: none; }
.tbf * { box-sizing: border-box; }
.tbf button { font-family: inherit; }
.tbf-ic { display: inline-grid; place-items: center; flex: none; }
.tbf-ic svg { display: block; }
/* CSS diorama: paints at once, fades when the live level backdrop is in */
.tbf-dio { position: absolute; inset: 0; background: linear-gradient(180deg, #5fb8f2 0%, #9ad8fb 46%, #d8f2ff 70%); transition: opacity 0.9s ease; }
.tbf.live .tbf-dio, .tbf.overlay .tbf-dio { opacity: 0; pointer-events: none; }
.tbf-dio .sun { position: absolute; right: 12%; top: 9%; width: 120px; height: 120px; border-radius: 50%; background: radial-gradient(circle, #fff7c2 0 38%, #ffd23f 39% 60%, rgba(255, 210, 63, 0) 61%); }
.tbf-dio .cl { position: absolute; height: 34px; border-radius: 30px; background: #fff; opacity: 0.9; box-shadow: 28px -14px 0 6px #fff, 62px 2px 0 0 #fff; animation: tbfDrift linear infinite; }
.tbf-dio .hill { position: absolute; bottom: -38vh; border-radius: 50%; }
.tbf-dio .h1 { left: -18vw; width: 78vw; height: 70vh; background: #7fd35a; box-shadow: inset 0 18px 0 #95e06f; }
.tbf-dio .h2 { right: -24vw; width: 86vw; height: 64vh; background: #5fbf48; box-shadow: inset 0 18px 0 #79d05d; }
.tbf-dio .h3 { left: 22vw; width: 64vw; height: 50vh; bottom: -34vh; background: #4fae3e; box-shadow: inset 0 14px 0 #67c252; }
.tbf-float { position: absolute; inset: 0; pointer-events: none; }
.tbf-float i { position: absolute; left: var(--x); bottom: -80px; width: 52px; height: 52px; border-radius: 17px; display: grid; place-items: center; font: 900 27px var(--font); font-style: normal; color: #fff; background: var(--fr); box-shadow: inset 0 -5px 0 rgba(0, 0, 0, 0.18), 0 6px 14px rgba(20, 30, 80, 0.25); transform: scale(var(--s)); animation: tbfRise var(--d) linear var(--dl) infinite; opacity: 0.88; }
.tbf.live .tbf-float i { opacity: 0.5; }
.tbf-veil { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(120% 90% at 50% 40%, rgba(20, 30, 80, 0) 30%, rgba(20, 30, 80, 0.35) 100%); opacity: 0; transition: opacity 0.6s; }
.tbf.live .tbf-veil { opacity: 1; }
.tbf.overlay .tbf-veil { opacity: 1; background: rgba(24, 20, 52, 0.55); backdrop-filter: blur(3px); }
@keyframes tbfRise { from { transform: translateY(0) rotate(-8deg) scale(var(--s)); } to { transform: translateY(-120vh) rotate(14deg) scale(var(--s)); } }
@keyframes tbfDrift { from { transform: translateX(-30vw); } to { transform: translateX(130vw); } }
@keyframes tbfIn { from { opacity: 0; transform: translateY(14px) scale(0.98); } to { opacity: 1; transform: none; } }
@keyframes tbfPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.05); } }
@keyframes tbfLetter { 0% { opacity: 0; transform: translateY(-80px) rotate(-10deg); } 60% { opacity: 1; transform: translateY(8px) rotate(3deg); } 100% { transform: none; } }
@keyframes tbfBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
/* stage + cards */
.tbf-stage { position: absolute; inset: 0 0 46px; display: grid; place-items: center; padding: 18px; }
.tbf-screen { animation: tbfIn 0.28s ease-out both; max-width: 100%; max-height: 100%; display: flex; flex-direction: column; align-items: center; min-height: 0; }
.tbf-card { position: relative; background: rgba(255, 255, 255, 0.95); border-radius: 32px; padding: 22px 28px 18px; box-shadow: 0 10px 0 rgba(30, 34, 80, 0.18), 0 24px 60px rgba(30, 34, 80, 0.3); max-height: calc(100vh - 90px); display: flex; flex-direction: column; min-height: 0; }
.tbf-card.wide { width: min(1120px, 96vw); }
.tbf-card.mid { width: min(880px, 94vw); }
.tbf-card.narrow { width: min(620px, 92vw); }
.tbf-head { display: flex; align-items: center; gap: 12px; margin: 0 0 12px; }
.tbf-head h2 { margin: 0; display: flex; align-items: center; gap: 9px; font: 900 27px var(--font); color: var(--ink); }
.tbf-head .sp { flex: 1; }
.tbf-head small { font: 800 13px var(--font); color: var(--ink3); }
.tbf-scroll { overflow-y: auto; overflow-x: hidden; min-height: 0; scrollbar-width: thin; padding: 4px 6px 8px; margin: 0 -6px; }
.tbf-back { height: 38px !important; padding: 0 14px 0 8px !important; flex: none; }
.tbf-sub { margin: 0 0 12px; font: 700 14px var(--font); color: var(--ink2); }
.tbf-note { font: 700 12.5px var(--font); color: var(--ink3); }
/* logo */
.tbf-logo { margin: 0; display: flex; justify-content: center; gap: 4px; line-height: 1; }
.tbf-logo span { display: inline-block; font: 900 clamp(64px, 11vw, 124px) var(--font); color: var(--c); letter-spacing: -1px; text-shadow: 0 6px 0 color-mix(in srgb, var(--c) 60%, #000), 0 12px 18px rgba(20, 30, 80, 0.35); -webkit-text-stroke: 3px #fff; paint-order: stroke fill; animation: tbfLetter 0.7s cubic-bezier(0.2, 1.4, 0.4, 1) both, tbfBob 3.2s ease-in-out infinite; animation-delay: calc(var(--i) * 60ms), calc(0.8s + var(--i) * 140ms); }
.tbf-logo.small span { font-size: clamp(40px, 6vw, 64px); -webkit-text-stroke: 2px #fff; text-shadow: 0 4px 0 color-mix(in srgb, var(--c) 60%, #000), 0 8px 12px rgba(20, 30, 80, 0.3); }
.tbf-title .tbf-logo { padding-block: 1.5vh; filter: drop-shadow(0 4px 0 #253057) drop-shadow(0 6px 10px #121d4e50); }
.tbf-title .tbf-logo span { -webkit-text-stroke: clamp(4px,.7vw,9px) white; line-height: 1.16; }
.tbf-tag::before, .tbf-tag::after { content: '✦'; color: #ffe170; font-size: .9em; }
.tbf-tag { display:flex; align-items:center; gap: .8em; padding: .38em 1.05em; margin: 8px 0 0; background: #172545e6; border-radius: 24px; box-shadow: 0 3px 0 #111b3633; text-align: center; font: 900 19px var(--font); color: #fff; text-shadow: 0 2px 0 rgba(20, 30, 80, 0.45); }
/* title */
.tbf-title { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.tbf-press { margin-top: 34px; border: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 10px; padding: 14px 30px; border-radius: 999px; background: white; color: var(--ink); font: 900 22px var(--font); box-shadow: 0 6px 0 rgba(30, 34, 80, 0.25), 0 14px 30px rgba(30, 34, 80, 0.25); animation: tbfPulse 1.8s ease-in-out infinite; }
.tbf-press kbd.tb-key { height: 30px; min-width: 30px; font-size: 14px; }
.tbf:has(.tbf-title) .tbf-hints { display:none; }
@media (max-height: 520px) {
  .tbf-title .tbf-logo span { font-size:min(12vw,20vh); }
  .tbf-title .tbf-tag { font-size:clamp(12px,3.2vh,16px); }
  .tbf-title .tbf-press { margin-top:12px; font-size:18px; padding:9px 22px; }
}
.tbf-version { position: absolute; left: 16px; bottom: 14px; font: 800 12px var(--font); color: rgba(255, 255, 255, 0.85); text-shadow: 0 1px 0 rgba(0, 0, 0, 0.3); }
/* main menu tiles */
.tbf-menu { display: flex; flex-direction: column; align-items: center; gap: 14px; width: min(960px, 96vw); }
.tbf-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; width: 100%; }
.tbf-tile { --b: #4d8dff; position: relative; border: 0; cursor: pointer; display: flex; align-items: center; gap: 14px; min-height: 104px; padding: 16px 18px; border-radius: 26px; text-align: left; color: #fff; background: linear-gradient(180deg, color-mix(in srgb, var(--b) 82%, #fff), var(--b)); box-shadow: inset 0 -5px 0 rgba(0, 0, 0, 0.16), 0 6px 0 color-mix(in srgb, var(--b) 55%, #000), 0 14px 26px rgba(30, 34, 80, 0.25); transition: transform 0.14s cubic-bezier(0.2, 1.6, 0.4, 1); }
.tbf-tile:hover, .tbf-tile.nav-focus { transform: translateY(-3px) scale(1.025); }
.tbf-tile:active { transform: translateY(3px); }
.tbf-tile .ico { width: 58px; height: 58px; flex: none; border-radius: 18px; display: grid; place-items: center; background: rgba(255, 255, 255, 0.25); }
.tbf-tile .tx { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
.tbf-tile b { font: 900 25px var(--font); text-shadow: 0 2px 0 rgba(0, 0, 0, 0.18); white-space: nowrap; }
.tbf-tile small { font: 800 13px var(--font); opacity: 0.94; line-height: 1.25; }
.tbf-tile.big { grid-row: span 2; flex-direction: column; justify-content: center; text-align: center; }
.tbf-tile.big .ico { width: 84px; height: 84px; border-radius: 26px; }
.tbf-tile.big b { font-size: 34px; }
.tbf-ring { position: absolute; right: 12px; bottom: 12px; width: 44px; height: 44px; }
.tbf-tile[data-tile=school] { padding-right: 62px; }
.tbf-ring svg { display: block; }
.tbf-tile .tbf-ring b { position: absolute; inset: 0; display: grid; place-items: center; font: 900 11px var(--font); text-shadow: none; white-space: nowrap; }
.tbf-foot { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 36px; } /* far enough below the tiles that left / right between tiles never jumps down to a link (ui/hud/menunav.js geometric focus) */
.tbf-link { border: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; height: 40px; padding: 0 16px; border-radius: 999px; background: rgba(255, 255, 255, 0.92); color: var(--ink); font: 800 14px var(--font); box-shadow: 0 4px 0 rgba(30, 34, 80, 0.2); }
.tbf-link:hover { background: #fff; }
.tbf-link b { color: #e09a00; }
/* list rows (Make, School, Toy Sets, first run) */
.tbf-rows { display: grid; gap: 10px; }
.tbf-rows.two { grid-template-columns: 1fr 1fr; }
.tbf-row { --b: #4d8dff; border: 0; cursor: pointer; display: flex; align-items: center; gap: 14px; padding: 13px 16px; border-radius: 20px; background: var(--soft); text-align: left; color: var(--ink); box-shadow: 0 3px 0 #dfe5f3; transition: transform 0.1s; min-height: 64px; }
.tbf-row:hover { background: var(--soft2); }
.tbf-row.nav-focus { transform: translateY(-2px); }
.tbf-row .ico { width: 46px; height: 46px; flex: none; border-radius: 14px; display: grid; place-items: center; color: #fff; background: var(--b); box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.15); }
.tbf-row .tx { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tbf-row b { font: 900 18px var(--font); }
.tbf-row small { font: 700 13px var(--font); color: var(--ink2); line-height: 1.3; }
.tbf-row.primary { background: linear-gradient(180deg, color-mix(in srgb, var(--b) 80%, #fff), var(--b)); color: #fff; box-shadow: 0 4px 0 color-mix(in srgb, var(--b) 55%, #000); }
.tbf-row.primary small { color: rgba(255, 255, 255, 0.92); }
.tbf-row.primary .ico { background: rgba(255, 255, 255, 0.25); }
/* Game Select shelf */
.tbf-shelf-h { margin: 6px 2px 8px; display: flex; align-items: center; gap: 8px; font: 900 15px var(--font); color: var(--ink2); text-transform: uppercase; letter-spacing: 0.6px; }
.tbf-shelf { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
.tbf-box { --c: #ffb21a; --c2: #9b6bff; position: relative; display: flex; flex-direction: column; border-radius: 22px; background: #fff; box-shadow: 0 0 0 2px var(--line), 0 5px 0 #dfe5f3; overflow: hidden; transition: transform 0.14s, box-shadow 0.14s; }
.tbf-box:has(.nav-focus), .tbf-box:hover { transform: translateY(-3px); box-shadow: 0 0 0 3px var(--c), 0 8px 0 color-mix(in srgb, var(--c) 40%, #dfe5f3); }
.tbf-cover { position: relative; height: 96px; background: linear-gradient(135deg, var(--c), var(--c2)); display: grid; place-items: center; overflow: hidden; }
.tbf-cover::before { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.12) 0 12px, transparent 12px 24px); }
.tbf-cover .lid { position: absolute; left: 0; right: 0; top: 0; height: 18px; background: rgba(0, 0, 0, 0.14); box-shadow: inset 0 -2px 0 rgba(255, 255, 255, 0.25); }
.tbf-cover .nm { position: relative; padding: 0 10px; text-align: center; font: 900 20px/1.05 var(--font); color: #fff; -webkit-text-stroke: 1.5px rgba(30, 20, 60, 0.55); paint-order: stroke fill; text-shadow: 0 3px 0 rgba(30, 20, 60, 0.35); }
.tbf-cover.illustrated::before { background:radial-gradient(#fff3 1px,transparent 1.6px) 0 0/11px 11px; mask-image:linear-gradient(90deg,transparent 10%,black 90%); }
.tbf-cover.illustrated .lid,.tbf-cover.illustrated .badge { display:none; }
.tbf-cover.illustrated svg { width:30%; position:absolute; right:3%; height:84%; transform:rotate(8deg); filter:drop-shadow(0 3px 0 #231b4b44); }
.tbf-cover.illustrated .nm { justify-self:start; width:69%; text-align:left; padding:0 0 0 14px; line-height:1.12; text-wrap:balance; text-shadow:0 2px 0 #1d164e66; -webkit-text-stroke:0; }
.tbf-box { container-type: inline-size; }
.tbf-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.tbf-cover .gl { position: absolute; right: 8px; bottom: 6px; display: flex; gap: 3px; }
.tbf-cover .gl kbd.tb-key { background: rgba(255, 255, 255, 0.9); color: var(--ink); box-shadow: 0 2px 0 rgba(0, 0, 0, 0.25); }
.tbf-cover .badge { position: absolute; left: 8px; top: 3px; padding: 2px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.9); font: 900 10.5px var(--font); color: var(--ink2); text-transform: uppercase; letter-spacing: 0.5px; }
.tbf-bx { padding: 9px 12px 10px; display: flex; flex-direction: column; gap: 5px; flex: 1; min-height: 0; }
.tbf-bx .tg { font: 700 12px/1.3 var(--font); color: var(--ink2); min-height: 31px; }
.tbf-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.tbf-chip { display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--soft); font: 800 11px var(--font); color: var(--ink2); }
.tbf-chip.k { background: color-mix(in srgb, var(--c) 18%, #fff); color: color-mix(in srgb, var(--c) 50%, var(--ink)); }
.tbf-prog { display: flex; align-items: center; gap: 6px; font: 800 11.5px var(--font); color: var(--ink2); }
.tbf-prog .bar { flex: 1; height: 8px; border-radius: 6px; background: var(--soft2); overflow: hidden; }
.tbf-prog .bar i { display: block; height: 100%; background: linear-gradient(90deg, #52c76a, #34c768); border-radius: 6px; }
.tbf-prog .st { color: #d98f00; }
.tbf-acts { display: flex; gap: 5px; margin-top: auto; }
.tbf-acts .tb-act { flex: 1; height: 34px; border-radius: 11px; font-size: 12.5px; gap: 4px; padding: 0 6px; white-space: nowrap; min-width: 0; }
.tbf-acts .tb-act.go { background: var(--play); color: #fff; box-shadow: 0 3px 0 var(--play2); }
.tbf-acts .tb-act.sm { flex: 0 0 auto; width: 38px; }
.tbf-box.new .tbf-cover { background: var(--soft); }
.tbf-box.new .tbf-cover .nm { color: var(--ink2); -webkit-text-stroke: 0; text-shadow: none; font-size: 16px; }
/* tabs + options (Settings) */
.tbf-tabs { display: flex; gap: 6px; align-items: center; margin: 0 0 12px; flex-wrap: wrap; }
.tbf-tab { border: 0; cursor: pointer; height: 38px; padding: 0 14px; border-radius: 12px; display: inline-flex; align-items: center; gap: 6px; background: var(--soft); color: var(--ink2); font: 800 14px var(--font); }
.tbf-tab.on { background: var(--ink); color: #fff; box-shadow: 0 3px 0 #12182e; }
.tbf-tabs .tabkey { margin: 0 2px; }
.tbf-opt { display: flex; align-items: center; gap: 14px; padding: 9px 4px; border-bottom: 2px solid var(--line); }
.tbf-opt:last-child { border-bottom: 0; }
.tbf-opt .lbl { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.tbf-opt .lbl b { font: 900 15px var(--font); }
.tbf-opt .lbl small { font: 700 12.5px var(--font); color: var(--ink2); }
.tbf-seg { display: flex; gap: 3px; padding: 3px; border-radius: 13px; background: var(--soft); flex: none; }
.tbf-seg button { border: 0; cursor: pointer; height: 32px; min-width: 44px; padding: 0 11px; border-radius: 10px; background: transparent; color: var(--ink2); font: 800 13px var(--font); white-space: nowrap; }
.tbf-seg button.on { background: #fff; color: var(--ink); box-shadow: 0 2px 0 #dfe5f3, 0 0 0 2px var(--blue) inset; }
.tbf-btn { border: 0; cursor: pointer; height: 36px; padding: 0 14px; border-radius: 11px; display: inline-flex; align-items: center; gap: 6px; background: var(--soft); color: var(--ink); font: 800 13px var(--font); box-shadow: 0 3px 0 #dfe5f3; white-space: nowrap; flex: none; }
.tbf-btn.primary { background: var(--blue); color: #fff; box-shadow: 0 3px 0 var(--blue2); }
.tbf-btn.danger { background: #ffe9e9; color: #c23a3a; box-shadow: 0 3px 0 #f2c9c9; }
.tbf-btn.armed { background: #ef5a5a; color: #fff; box-shadow: 0 3px 0 #b83636; }
.tbf-meter { height: 10px; border-radius: 6px; background: var(--soft2); overflow: hidden; width: 220px; }
.tbf-meter i { display: block; height: 100%; border-radius: 6px; min-width: 6px; }
.tbf-scheme { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.tbf-scheme .tbf-row { flex-direction: column; align-items: flex-start; min-height: 0; padding: 16px 18px; }
.tbf-scheme .tbf-row.on { box-shadow: 0 0 0 3px var(--blue) inset, 0 3px 0 #dfe5f3; }
.tbf-test { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
.tbf-test span { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 11px; border-radius: 999px; background: #fff; font: 800 13px var(--font); color: var(--ink2); box-shadow: 0 0 0 2px var(--line) inset; }
.tbf-test span.ok { background: #e3f8e8; color: #1f8a43; box-shadow: 0 0 0 2px #7fd99a inset; }
.tbf-test span.ok::before { content: '✓'; font-weight: 900; }
.tbf-timer { height: 6px; border-radius: 4px; background: var(--soft2); overflow: hidden; margin-top: 8px; }
.tbf-timer i { display: block; height: 100%; background: var(--blue); }
/* credits roll */
.tbf-roll { position: relative; height: min(56vh, 420px); overflow: hidden; border-radius: 20px; background: #221338; color: #fff; }
.tbf-roll::before, .tbf-roll::after { content: ''; position: absolute; left: 0; right: 0; height: 56px; z-index: 1; pointer-events: none; }
.tbf-roll::before { top: 0; background: linear-gradient(180deg, #221338, rgba(34, 19, 56, 0)); }
.tbf-roll::after { bottom: 0; background: linear-gradient(0deg, #221338, rgba(34, 19, 56, 0)); }
.tbf-roll .in { position: absolute; left: 0; right: 0; top: 0; padding: 40px 0 60px; text-align: center; animation: tbfRoll var(--dur, 40s) linear 1.2s infinite; }
html[data-tb-reduce-motion] .tbf-roll { overflow-y: auto; } html[data-tb-reduce-motion] .tbf-roll .in { position: static; animation: none; }
.tbf-roll h3 { margin: 26px 0 6px; font: 900 14px var(--font); color: #ffd23f; text-transform: uppercase; letter-spacing: 1.2px; }
.tbf-roll p { margin: 3px 0; font: 800 17px var(--font); }
.tbf-roll .big { font: 900 26px var(--font); margin-top: 30px; }
@keyframes tbfRoll { 0% { transform: translateY(0); } 100% { transform: translateY(-100%); } }
/* hint strip */
.tbf-hints { position: absolute; left: 0; right: 0; bottom: 0; height: 46px; display: flex; align-items: center; justify-content: center; gap: 18px; font: 800 13px var(--font); color: #fff; text-shadow: 0 1px 0 rgba(0, 0, 0, 0.35); background: linear-gradient(180deg, rgba(20, 30, 80, 0), rgba(20, 30, 80, 0.4)); }
.tbf-hints .tb-hintbar { display: flex; gap: 18px; }
.tbf-hints .tb-hintbar span { display: inline-flex; align-items: center; gap: 5px; }
.tbf-toast { position: absolute; left: 50%; bottom: 58px; transform: translateX(-50%); padding: 10px 18px; border-radius: 14px; background: var(--ink); color: #fff; font: 800 14px var(--font); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3); animation: tbfIn 0.2s ease-out; z-index: 5; max-width: 80vw; text-align: center; }
.tbf-toast.bad { background: #c23a3a; }
.tbf-toast.good { background: #1f8a43; }
@media (max-width: 1100px), (max-height: 680px) {
  .tbf-shelf { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .tbf-cover { height: 76px; } .tbf-cover .nm { font-size: 16px; }
  .tbf-bx .tg { min-height: 0; font-size: 11.5px; }
  .tbf-tile { min-height: 88px; padding: 12px 14px; } .tbf-tile b { font-size: 21px; } .tbf-tile .ico { width: 48px; height: 48px; }
  .tbf-tile.big b { font-size: 28px; } .tbf-tile.big .ico { width: 66px; height: 66px; }
  .tbf-card { padding: 16px 20px 14px; }
}
@media (max-width: 980px) { .tbf-shelf { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@media (max-width: 742px) { .tbf-shelf { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media (max-width: 508px) { .tbf-shelf { grid-template-columns: minmax(0,1fr); } }
.tbf-acts .tb-act[data-act="copy"] { flex: 0 0 92px; }
@container (max-width: 242px) {
  .tbf-acts .tb-act[data-act="copy"] { flex-basis: 82px; }
  .tbf-acts .tb-act[data-act="copy"] .tbf-ic, .tbf-acts .tb-act.go .tbf-ic { display:none; }
  .tbf-acts .tb-act.sm { width:32px; }
}
@media (max-height: 680px) { .tbf-logo.small span { font-size: 44px; } .tbf-menu { gap: 10px; } .tbf-foot { margin-top: 30px; } .tbf-row { min-height: 54px; padding: 9px 12px; } .tbf-row .ico { width: 38px; height: 38px; } .tbf-opt { padding: 6px 4px; } }
@media (prefers-reduced-motion: reduce) { .tbf-float i, .tbf-logo span, .tbf-press, .tbf-dio .cl { animation: none; } }
`;
export function ensureFrontCss() {
  if (typeof document === 'undefined' || document.getElementById('tbf-css')) return;
  const s = document.createElement('style'); s.id = 'tbf-css'; s.textContent = CSS; document.head.append(s);
}
