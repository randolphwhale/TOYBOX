// k2_mode: one stylesheet for the mode kit's play HUD, results card, Level Settings card and HUD layout panel (injected once).
const CSS = `
.md-hud { position: fixed; inset: 0; pointer-events: none; z-index: 28; font: 800 15px var(--font, system-ui, sans-serif); color: #fff; }
.md-w { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 5px 12px 6px; border-radius: 14px; background: rgba(28,32,56,.74); box-shadow: 0 4px 14px rgba(0,0,0,.25); white-space: nowrap; transform-origin: 50% 50%; }
.md-w .lb { font-size: 11px; letter-spacing: .8px; text-transform: uppercase; opacity: .85; }
.md-w .v { display: flex; align-items: center; gap: 7px; font: 900 24px var(--font, system-ui); font-variant-numeric: tabular-nums; line-height: 1.05; }
.md-w .v small { font-size: 15px; opacity: .75; }
.md-w .mb { width: 100%; min-width: 90px; height: 6px; border-radius: 3px; background: rgba(255,255,255,.2); overflow: hidden; }
.md-w .mb i { display: block; height: 100%; width: 0; border-radius: 3px; transition: width .18s; }
.md-w.bump { animation: mdbump .32s ease-out; } @keyframes mdbump { 0% { transform: var(--tf) scale(1.22); } 100% { transform: var(--tf) scale(1); } }
.md-w.warn .v { color: #ff8a8a; animation: mdwarn .9s ease-in-out infinite; } @keyframes mdwarn { 50% { opacity: .55; } }
.md-w.bar .track { width: 180px; height: 14px; border-radius: 7px; background: rgba(255,255,255,.18); overflow: hidden; box-shadow: inset 0 2px 0 rgba(0,0,0,.25); }
.md-w.bar .track i { display: block; height: 100%; border-radius: 7px; transition: width .2s; }
.md-w.bar .v { font-size: 13px; }
.md-w.icons .row { display: flex; gap: 3px; } .md-w.icons .row span { display: inline-flex; transition: opacity .2s, transform .2s; } .md-w.icons .row span.off { opacity: .22; transform: scale(.82); filter: grayscale(1); }
.md-w.msg { font: 800 17px var(--font, system-ui); } .md-w.msg.banner { background: rgba(28,32,56,.86); padding: 10px 22px; font: 900 30px var(--font, system-ui); letter-spacing: .5px; text-shadow: 0 3px 0 rgba(0,0,0,.3); }
.md-w.msg.plain { background: none; box-shadow: none; text-shadow: 0 2px 0 rgba(0,0,0,.5), 0 0 10px rgba(0,0,0,.4); }
.md-w kbd, .md-auto kbd { font-size: 12px; }
.md-auto { position: absolute; left: 50%; top: var(--hz-mdauto, 8px); transform: translateX(-50%); display: flex; gap: 8px; align-items: center; }
.md-chip { display: flex; align-items: center; gap: 7px; padding: 5px 13px; border-radius: 999px; background: rgba(28,32,56,.74); box-shadow: 0 4px 14px rgba(0,0,0,.25); font: 900 20px var(--font, system-ui); font-variant-numeric: tabular-nums; }
.md-chip small { font: 800 11px var(--font, system-ui); opacity: .8; letter-spacing: .6px; text-transform: uppercase; }
.md-chip.warn { color: #ff8a8a; } .md-chip .vs { opacity: .6; font-size: 14px; } .md-chip .rv { color: #ff8a8a; }
.md-chip .pip { width: 11px; height: 11px; border-radius: 50%; background: rgba(255,255,255,.25); display: inline-block; } .md-chip .pip.w { background: #52d06a; } .md-chip .pip.l { background: #ff5d73; }
.md-banner { position: absolute; left: 50%; top: 24%; width: max-content; max-width: 90%; transform: translate(-50%, -50%) scale(.9); text-align: center; opacity: 0; transition: opacity .2s, transform .3s cubic-bezier(.3,1.6,.5,1); }
.md-banner.on { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.md-banner b { display: block; font: 900 46px var(--font, system-ui); letter-spacing: 1px; text-shadow: 0 5px 0 rgba(20,22,40,.55), 0 0 24px rgba(0,0,0,.35); }
.md-banner span { display: inline-block; margin-top: 6px; padding: 6px 16px; border-radius: 999px; background: rgba(28,32,56,.82); font: 800 16px var(--font, system-ui); max-width: 70vw; white-space: normal; }
.md-count { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); font: 900 120px var(--font, system-ui); text-shadow: 0 6px 0 rgba(30,34,60,.6), 0 0 30px rgba(255,200,60,.5); opacity: 0; }
.md-count.pop { animation: mdpop .55s ease-out forwards; } @keyframes mdpop { 0% { opacity: 0; transform: translate(-50%,-50%) scale(1.8); } 20% { opacity: 1; transform: translate(-50%,-50%) scale(1); } 85% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%,-50%) scale(.85); } }
.md-pop { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%); font: 900 34px var(--font, system-ui); opacity: 0; text-shadow: 0 4px 0 rgba(30,34,60,.6); }
.md-pop.go { animation: mdpop2 .8s ease-out forwards; } @keyframes mdpop2 { 0% { opacity: 0; transform: translate(-50%,-30%) scale(.6); } 20% { opacity: 1; transform: translate(-50%,-50%) scale(1.1); } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%,-80%) scale(1); } }
.md-beat { position: absolute; left: 50%; bottom: 24%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px; }
.md-beat .ring { width: 34px; height: 34px; border-radius: 50%; border: 4px solid rgba(255,255,255,.75); box-shadow: 0 0 0 3px rgba(28,32,56,.5); }
.md-beat .g { font: 900 22px var(--font, system-ui); opacity: 0; text-shadow: 0 3px 0 rgba(30,34,60,.6); } .md-beat .g.go { animation: mdpop2 .6s ease-out forwards; }
.md-fly { position: absolute; transform: translate(-50%, -50%); font: 900 22px var(--font, system-ui); text-shadow: 0 3px 0 rgba(30,34,60,.7); white-space: nowrap; will-change: transform, opacity; }
.md-toast { position: absolute; left: 50%; bottom: 30%; transform: translateX(-50%); padding: 7px 16px; border-radius: 999px; background: rgba(28,32,56,.88); font: 800 15px var(--font, system-ui); opacity: 0; transition: opacity .2s; } .md-toast.on { opacity: 1; }
.md-res-back { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; background: rgba(14,16,30,.45); pointer-events: auto; font: 800 15px var(--font, system-ui); color: #fff; }
.md-res { width: min(440px, 92vw); padding: 20px 24px 16px; border-radius: 22px; background: linear-gradient(180deg, #2c3358, #1d2240); box-shadow: 0 18px 50px rgba(0,0,0,.45); text-align: center; animation: mdin .35s cubic-bezier(.3,1.5,.5,1); }
@keyframes mdin { 0% { transform: scale(.8); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
.md-res h2 { margin: 0; font: 900 34px var(--font, system-ui); letter-spacing: 1px; } .md-res h2.win { color: #ffd84a; } .md-res h2.lose { color: #ff8a8a; }
.md-res .why { margin: 4px 0 10px; opacity: .85; } .md-res .big { font: 900 52px var(--font, system-ui); font-variant-numeric: tabular-nums; line-height: 1; }
.md-res .medal { display: inline-flex; align-items: center; gap: 8px; margin: 8px 0 2px; padding: 5px 14px; border-radius: 999px; font-size: 16px; text-transform: uppercase; color: #1d2240; }
.md-res .nb { color: #ffd84a; margin-top: 4px; } .md-res .rows { margin: 12px 0 14px; display: grid; grid-template-columns: 1fr auto; gap: 4px 14px; text-align: left; font-size: 14px; }
.md-res .rows span { opacity: .8; } .md-res .rows b { font-variant-numeric: tabular-nums; text-align: right; }
.md-res .btns { display: flex; gap: 10px; justify-content: center; } .md-res button { font: 900 16px var(--font, system-ui); padding: 10px 18px; border-radius: 14px; border: 0; cursor: pointer; background: #3d4777; color: #fff; }
.md-res button.pri { background: #ffc61a; color: #2a2100; } .md-res .hint { margin-top: 10px; font-size: 12px; opacity: .75; }
/* Level Settings card */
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
.md-lay .wid .md-w { position: static; transform: none; }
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
