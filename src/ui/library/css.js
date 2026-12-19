// fx_share. Library screen styles (the buttons, chips and toasts come from src/editor/share/css.js).
import { ensureShareCss } from '../../editor/share/css.js';
let done = false;
export function ensureLibraryCss() {
  ensureShareCss();
  if (done || typeof document === 'undefined' || !document.head) return; done = true;
  const s = document.createElement('style'); s.id = 'tbl-css'; s.textContent = CSS; document.head.append(s);
}
const CSS = `
.tbl-root{position:fixed;inset:0;z-index:82;display:flex;flex-direction:column;pointer-events:auto;font-family:var(--font,system-ui);color:var(--ink,#2a3252);background:radial-gradient(circle at 1px 1px,#d4dcf2 1px,transparent 1.5px) 0 0/22px 22px,linear-gradient(180deg,#eef3ff,#f8f4ff);animation:tbsFade .16s ease-out}
.tbl-root.out{opacity:0;transition:opacity .14s}
.tbl-top{flex:none;display:flex;align-items:center;gap:8px;min-height:60px;padding:8px 14px;background:#fffffff2;box-shadow:0 1px 0 #e3e8f5,0 4px 18px #2a325214;flex-wrap:wrap}
.tbl-brand{display:flex;align-items:center;gap:7px;color:#9b6bff;font:900 17px var(--font,system-ui);padding-right:6px}
.tbl-brand b{color:var(--ink,#2a3252)}
.tbl-tabs{display:flex;gap:4px;background:#f1f4fb;border-radius:14px;padding:4px}
.tbl-tab{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border:0;border-radius:11px;background:none;font:900 14px var(--font,system-ui);color:var(--ink2,#4a5277);cursor:pointer}
.tbl-tab i{font-style:normal;font-size:12px;background:#e3e8f5;border-radius:999px;padding:1px 8px;color:var(--ink3,#7d86a8)}
.tbl-tab.on{background:#fff;color:#3d7cf0;box-shadow:0 2px 8px #2a325218}.tbl-tab.on i{background:#e3eeff;color:#3d7cf0}
.tbl-tab:focus-visible{outline:3px solid #4d8dff}
.tbl-spacer{flex:1}
.tbl-search{height:38px;width:190px;border-radius:12px;border:2px solid #e3e8f5;padding:0 12px;font:700 14px var(--font,system-ui);outline:none;color:var(--ink,#2a3252)}
.tbl-search:focus,.tbl-select:focus{border-color:#4d8dff}
.tbl-select{height:38px;border-radius:12px;border:2px solid #e3e8f5;padding:0 8px;font:800 13px var(--font,system-ui);background:#fff;color:var(--ink,#2a3252)}
.tbl-main{flex:1;overflow:auto;padding:18px 18px 24px}
.tbl-strip{display:flex;align-items:center;gap:10px;max-width:1240px;margin:0 auto 14px;padding:10px 14px;border-radius:16px;background:#fff;box-shadow:0 2px 10px #2a325212;color:#3d7cf0}
.tbl-strip-t{flex:1;display:flex;flex-direction:column;color:var(--ink,#2a3252)}.tbl-strip-t b{font:900 14px var(--font,system-ui)}.tbl-strip-t small{font:700 12px var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:14px;max-width:1240px;margin:0 auto}
.tbl-card{display:flex;flex-direction:column;background:#fff;border-radius:18px;box-shadow:0 3px 14px #2a325214;overflow:hidden;transition:transform .12s,box-shadow .12s;border:2px solid transparent}
.tbl-card:hover{transform:translateY(-2px);box-shadow:0 8px 24px #2a325224}
.tbl-card.on{border-color:#9b6bff}
.tbl-thumb{position:relative;aspect-ratio:16/9;background:linear-gradient(160deg,#cfe6ff,#e9f4ff) center/cover no-repeat}
.tbl-card.game .tbl-thumb{background-image:linear-gradient(160deg,#9b6bff,#2a1846)}
.tbl-logo{position:absolute;left:10px;right:10px;bottom:9px;font:900 17px/1.1 var(--font,system-ui);text-shadow:0 2px 0 #0006,0 0 14px #0008;overflow-wrap:anywhere;pointer-events:none}
.tbl-play{position:absolute;inset:0;margin:auto;width:58px;height:58px;border-radius:50%;border:0;background:#38b357e6;color:#fff;display:grid;place-items:center;cursor:pointer;opacity:0;transform:scale(.8);transition:all .14s;box-shadow:0 6px 18px #0004}
.tbl-card:hover .tbl-play,.tbl-play:focus-visible{opacity:1;transform:none}
.tbl-meta{padding:10px 12px 2px;display:flex;flex-direction:column;gap:2px;min-width:0}
.tbl-name{font:900 15px/1.25 var(--font,system-ui);cursor:text;border-radius:6px;padding:1px 3px;margin:0 -3px;overflow-wrap:anywhere}
.tbl-name:hover{background:#f1f4fb}.tbl-name:focus-visible{outline:3px solid #4d8dff}
.tbl-rename{font:900 15px var(--font,system-ui);border:2px solid #4d8dff;border-radius:8px;padding:2px 6px;outline:none;color:var(--ink,#2a3252);min-width:0}
.tbl-meta small{font:700 12px var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbl-acts{display:flex;gap:6px;padding:10px 12px 12px;align-items:center;margin-top:auto}
.tbl-acts .tbs-btn{flex:1;min-width:0;padding:0 8px}
.tbl-more{width:30px;height:30px;flex:none}
.tbl-menu{position:fixed;z-index:3;min-width:190px;background:#fff;border-radius:14px;box-shadow:0 12px 36px #0b102a40;padding:6px;display:flex;flex-direction:column;animation:tbsPop .16s ease-out}
.tbl-mi{display:flex;align-items:center;gap:9px;height:36px;padding:0 10px;border:0;background:none;border-radius:9px;font:800 13.5px var(--font,system-ui);color:var(--ink,#2a3252);cursor:pointer;text-align:left}
.tbl-mi:hover,.tbl-mi:focus-visible{background:#f1f4fb;outline:none}.tbl-mi.danger{color:#d8344a}
.tbl-empty{grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:8px;padding:60px 20px;color:var(--ink3,#7d86a8);text-align:center}
.tbl-empty b{font:900 18px var(--font,system-ui);color:var(--ink,#2a3252)}.tbl-empty p{margin:0 0 6px;font:700 14px var(--font,system-ui);max-width:420px}
.tbl-foot{flex:none;display:flex;align-items:center;gap:14px;padding:8px 16px;background:#fffffff0;box-shadow:0 -1px 0 #e3e8f5;flex-wrap:wrap}
.tbl-store{display:flex;align-items:center;gap:8px}.tbl-store small{font:700 12px var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbl-meter{width:120px;height:8px;border-radius:99px;background:#e9edf7;overflow:hidden}.tbl-meter i{display:block;height:100%;border-radius:99px}
@media (max-width:760px){.tbl-search{width:120px}.tbl-brand b{display:none}}
`;
