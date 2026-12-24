// W5a-SCHOOL. Styles for the lesson dock, pointer ring, ghost cursor, school book, first-use tips and suggestion chips (one <style>).
// Same look as the editor: white rounded cards, chunky ink type, .tb-act buttons (src/ui/ui.css variables).
export const SCHOOL_CSS = `
.tb-school-dock{position:fixed;left:14px;bottom:14px;width:340px;max-width:calc(100vw - 28px);background:#fff;border-radius:20px;box-shadow:var(--shadow);
 pointer-events:auto;z-index:72;font-family:var(--font);color:var(--ink);padding:12px 14px 12px;border:2px solid #e8edf8;animation:tbSchoolIn .28s cubic-bezier(.3,1.4,.5,1)}
body[data-ui-modal] .tb-school-offer{display:none}
body:has(.tb-modal-back) .tb-school-offer{display:none}
.tb-school-dock.play{width:300px;opacity:.96}
.tb-school-dock .sd-head{display:flex;align-items:center;gap:8px;cursor:grab;user-select:none;margin:-2px 0 6px}
.tb-school-dock .sd-chip{font:900 11px var(--font);color:#fff;border-radius:999px;padding:3px 9px;white-space:nowrap}
.tb-school-dock .sd-title{font:900 15px var(--font);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-school-dock .sd-x{border:0;background:var(--soft);width:28px;height:28px;border-radius:10px;cursor:pointer;font:900 14px var(--font);color:var(--ink2)}
.tb-school-dock .sd-say{font:800 15px/1.35 var(--font);margin:2px 0 4px}
.tb-school-dock .sd-sub{font:600 12.5px/1.4 var(--font);color:var(--ink2);margin:0 0 8px}
.tb-school-dock .sd-steps{display:flex;gap:5px;margin:6px 0 8px}
.tb-school-dock .sd-steps i{flex:1;height:7px;border-radius:5px;background:var(--soft2)}
.tb-school-dock .sd-steps i.done{background:var(--play)} .tb-school-dock .sd-steps i.on{background:var(--sun)}
.tb-school-dock .sd-help{display:flex;gap:6px;margin:4px 0 6px}
.tb-school-dock .sd-help .tb-act{flex:1;height:36px;font-size:13px}
.tb-school-dock .sd-foot{display:flex;gap:4px;justify-content:space-between;border-top:2px solid var(--soft);padding-top:7px}
.tb-school-dock .sd-foot button{border:0;background:transparent;font:800 12px var(--font);color:var(--ink2);cursor:pointer;padding:4px 6px;border-radius:8px}
.tb-school-dock .sd-foot button:hover{background:var(--soft);color:var(--ink)}
.tb-school-dock .sd-done{font:900 18px var(--font);margin:4px 0}
.tb-school-dock .sd-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.tb-school-dock .sd-row .tb-act{flex:1;padding:0 10px;height:38px;font-size:13px}
.tb-school-dock kbd{font-size:11px}
.tb-school-pill{position:fixed;left:14px;bottom:14px;z-index:72;pointer-events:auto;border:0;border-radius:999px;background:var(--sun);color:var(--ink);font:900 13px var(--font);
 padding:9px 16px;box-shadow:0 3px 0 var(--sun2);cursor:pointer}
.tb-school-ring{position:fixed;z-index:73;pointer-events:none;border:3px solid var(--sun2);box-shadow:0 0 0 4px rgba(255,198,26,.35);animation:tbSchoolPulse 1.1s ease-in-out infinite}
.tb-school-ghost{position:fixed;left:0;top:0;z-index:74;pointer-events:none;opacity:.78;filter:drop-shadow(0 3px 4px rgba(0,0,0,.25))}
.tb-school-ghost.tap svg{animation:tbSchoolTap .26s ease-out}
@keyframes tbSchoolPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.12);opacity:.65}}
@keyframes tbSchoolTap{50%{transform:scale(.8)}}
@keyframes tbSchoolIn{from{transform:translateY(20px);opacity:0}}
.tb-school-book{display:flex;flex-direction:column;gap:12px;max-height:min(64vh,560px);overflow:auto;padding-right:4px}
.tb-school-book .sb-wing{display:flex;gap:10px;align-items:center;background:var(--soft);border-radius:16px;padding:10px 12px}
.tb-school-book .sb-wing b{font:900 15px var(--font)} .tb-school-book .sb-wing small{display:block;font:600 12px var(--font);color:var(--ink2)}
.tb-school-book .sb-track h4{margin:4px 0 6px;font:900 14px var(--font);display:flex;align-items:center;gap:8px}
.tb-school-book .sb-track h4 em{font:800 11px var(--font);color:var(--ink3);font-style:normal}
.tb-school-book .sb-lessons{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px}
.tb-school-book .sb-lesson{border:2px solid var(--line);background:#fff;border-radius:13px;padding:7px 10px;text-align:left;cursor:pointer;font:800 13px var(--font);display:flex;gap:8px;align-items:center}
.tb-school-book .sb-lesson:hover,.tb-school-book .sb-lesson:focus-visible{border-color:var(--blue)}
.tb-school-book .sb-lesson.done{background:#effbf2;border-color:#bfe9cb}
.tb-school-book .sb-lesson .ok{width:20px;height:20px;border-radius:50%;background:var(--soft2);flex:none;display:grid;place-items:center;color:#fff;font:900 12px var(--font)}
.tb-school-book .sb-lesson.done .ok{background:var(--play)}
.tb-school-book .sb-lesson small{display:block;font:600 11px var(--font);color:var(--ink3)}
.tb-school-tip{position:fixed;z-index:58;pointer-events:auto;max-width:300px;background:var(--ink);color:#fff;border-radius:14px;padding:8px 12px;font:700 12.5px/1.35 var(--font);
 box-shadow:var(--shadow);display:flex;gap:9px;align-items:center;animation:tbSchoolIn .25s ease-out}
.tb-school-tip svg{flex:none}.tb-school-tip button{border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:8px;font:800 11px var(--font);padding:3px 7px;cursor:pointer}
.tb-school-chips{position:fixed;z-index:57;pointer-events:auto;display:flex;gap:6px;transform:translateX(-50%)}
.tb-school-chips button{border:0;border-radius:999px;background:#fff;color:var(--ink);font:800 12px var(--font);padding:6px 11px;box-shadow:0 2px 0 #dfe5f3,0 6px 16px rgba(42,50,82,.15);cursor:pointer}
.tb-school-chips button:hover{background:var(--sun)}
.tb-teachme{border:0;background:var(--soft);color:var(--blue2);font:800 11px var(--font);border-radius:8px;padding:2px 7px;cursor:pointer;margin-left:6px}
`;
export function ensureSchoolCss() {
  if (typeof document === 'undefined' || document.getElementById('tb-school-css')) return;
  const st = document.createElement('style'); st.id = 'tb-school-css'; st.textContent = SCHOOL_CSS; document.head.append(st);
}
