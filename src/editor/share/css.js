// fx_share. Styles for the share dialogs, toasts, preview cards and the drop overlay (injected once).
let done = false;
export function ensureShareCss() {
  if (done || typeof document === 'undefined' || !document.head) return; done = true;
  const s = document.createElement('style'); s.id = 'tbs-css'; s.textContent = CSS; document.head.append(s);
}
const CSS = `
.tbs-back{position:fixed;inset:0;z-index:96;display:flex;align-items:center;justify-content:center;padding:18px;background:#1b2140a6;backdrop-filter:blur(3px);pointer-events:auto;font-family:var(--font,system-ui);color:var(--ink,#2a3252)}
.tbs-back.anim{animation:tbsFade .16s ease-out}.tbs-back.anim .tbs-dialog{animation:tbsPop .22s cubic-bezier(.3,1.4,.5,1)}
.tbs-back.out{opacity:0;transition:opacity .14s}
@keyframes tbsFade{from{opacity:0}}@keyframes tbsPop{from{transform:translateY(10px) scale(.97);opacity:0}}
.tbs-dialog{width:min(640px,100%);max-height:min(92vh,880px);display:flex;flex-direction:column;background:#fff;border-radius:22px;box-shadow:0 24px 70px #0b102a66,0 0 0 1px #ffffff40;overflow:hidden}
.tbs-dialog.wide{width:min(860px,100%)}
.tbs-dhead{display:flex;align-items:center;gap:12px;padding:16px 18px 12px;flex:none}
.tbs-dhead h2{margin:0;flex:1;font:900 20px var(--font,system-ui);letter-spacing:-.2px}
.tbs-dico{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;color:#fff;box-shadow:inset 0 -3px 0 #0002}
.tbs-x{width:36px;height:36px;border-radius:12px;border:0;background:#f1f4fb;color:var(--ink2,#4a5277);cursor:pointer;display:grid;place-items:center}
.tbs-x:hover{background:#e3e8f5}
.tbs-dbody{padding:4px 18px 16px;overflow:auto;flex:1;min-height:0}
.tbs-dfoot{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap;padding:12px 18px;background:#f7f9fe;border-top:1px solid #e9edf7;flex:none}
.tbs-dfoot.empty{display:none}
.tbs-dfoot .tbs-grow{flex:1}
.tbs-hidden{display:none!important}
.tbs-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:38px;padding:0 14px;border-radius:12px;border:0;background:#eef2fb;color:var(--ink,#2a3252);font:800 14px var(--font,system-ui);cursor:pointer;white-space:nowrap;box-shadow:inset 0 -2px 0 #0000000f;transition:transform .08s,background .12s}
.tbs-btn:hover{background:#e2e8f7}.tbs-btn:active{transform:translateY(1px)}
.tbs-btn:disabled{opacity:.45;cursor:default;transform:none}
.tbs-btn:focus-visible,.tbs-x:focus-visible,.tbs-link:focus-visible{outline:3px solid #4d8dff;outline-offset:2px}
.tbs-btn.primary{background:linear-gradient(180deg,#5c9bff,#3d7cf0);color:#fff;box-shadow:inset 0 -3px 0 #0002,0 3px 10px #3d7cf044}
.tbs-btn.primary:hover{background:linear-gradient(180deg,#6ba5ff,#4686f5)}
.tbs-btn.go{background:linear-gradient(180deg,#5fd27a,#38b357);color:#fff;box-shadow:inset 0 -3px 0 #0002,0 3px 10px #38b35744}
.tbs-btn.go:hover{background:linear-gradient(180deg,#6ddb87,#3fbd5f)}
.tbs-btn.danger{color:#d8344a}
.tbs-btn.copied{background:linear-gradient(180deg,#5fd27a,#38b357)!important;color:#fff!important}
.tbs-btn.small{height:30px;padding:0 10px;font-size:12.5px;border-radius:10px}
.tbs-btn.big{height:46px;padding:0 20px;font-size:15.5px;border-radius:14px}
.tbs-link{border:0;background:none;color:#3d7cf0;font:800 13px var(--font,system-ui);cursor:pointer;padding:2px 4px;border-radius:6px}
.tbs-link:hover{text-decoration:underline}
.tbs-sec{margin:14px 0 0}
.tbs-sec>h3{display:flex;align-items:center;gap:7px;margin:0 0 8px;font:900 14px var(--font,system-ui);color:var(--ink2,#4a5277);text-transform:none}
.tbs-sec>h3 .tbs-dim{font-weight:700;color:var(--ink3,#7d86a8)}
.tbs-hint{margin:6px 0 0;font:600 12.5px/1.45 var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbs-chip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;background:#f1f4fb;font:800 12px var(--font,system-ui);color:var(--ink2,#4a5277);white-space:nowrap}
.tbs-chip.good{background:#e3f8e8;color:#23913f}.tbs-chip.warn{background:#fff3dc;color:#b86e00}.tbs-chip.bad{background:#ffe8ec;color:#c4293f}
.tbs-chip.kind{background:#efe8ff;color:#7a4fe0}.tbs-chip.kind.game{background:#e3eeff;color:#2f6fe0}
.tbs-chips{display:flex;flex-wrap:wrap;gap:6px}
.tbs-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.tbs-btnrow{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:8px}
.tbs-field{display:flex;flex-direction:column;gap:5px;flex:1;min-width:160px}
.tbs-field label{font:800 12px var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbs-input,.tbs-select{height:38px;border-radius:11px;border:2px solid #e3e8f5;background:#fff;padding:0 11px;font:700 14px var(--font,system-ui);color:var(--ink,#2a3252);outline:none;min-width:0}
.tbs-input:focus,.tbs-select:focus,.tbs-paste:focus{border-color:#4d8dff}
.tbs-check{display:inline-flex;align-items:center;gap:7px;font:700 13px var(--font,system-ui);color:var(--ink2,#4a5277);cursor:pointer;user-select:none}
.tbs-check input{width:17px;height:17px;accent-color:#3d7cf0}
/* code box */
.tbs-codebox{border-radius:16px;background:#f5f7fd;padding:10px;border:2px solid #e9edf7}
.tbs-codeprev{font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#3b4366;word-break:break-all;max-height:132px;overflow:hidden;position:relative;cursor:text;padding:4px 6px;border-radius:10px;background:#fff}
.tbs-codeprev:hover{box-shadow:inset 0 0 0 2px #cfdcff}
.tbs-codegap{background:#e3eeff;color:#2f6fe0;border-radius:6px;padding:0 6px;font-family:var(--font,system-ui);font-weight:800}
.tbs-codefull{width:100%;box-sizing:border-box;height:150px;resize:vertical;border:2px solid #cfdcff;border-radius:10px;font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:6px 8px;color:#3b4366;word-break:break-all}
.tbs-coderow{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap}
.tbs-codestat{display:flex;gap:6px;flex-wrap:wrap}
.tbs-parts{margin-top:10px;display:flex;flex-direction:column;gap:6px}
.tbs-part{display:flex;align-items:center;gap:10px;background:#fff;border-radius:11px;padding:6px 8px 6px 12px}
.tbs-part b{font:900 13px var(--font,system-ui)}.tbs-part small{flex:1;font:700 12px var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbs-part.done b::after{content:' ✓';color:#23913f}
/* preview card */
.tbs-card{display:flex;gap:14px;align-items:stretch;border-radius:18px;background:linear-gradient(135deg,#f6f3ff,#eef5ff);padding:12px;border:2px solid #e8e2ff}
.tbs-card.game{background:linear-gradient(135deg,#eef5ff,#f0fbff);border-color:#dbe8ff}
.tbs-cover{width:200px;flex:none;aspect-ratio:16/9;border-radius:13px;background:#dfe6f7 center/cover no-repeat;box-shadow:0 4px 14px #2a325222;position:relative;overflow:hidden}
.tbs-cover .tbs-logo{position:absolute;inset:auto 8px 8px 8px;font:900 15px/1.1 var(--font,system-ui);color:#fff;text-shadow:0 2px 0 #0005,0 0 12px #0006;letter-spacing:.2px}
.tbs-cinfo{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.tbs-ctitle{font:900 19px/1.2 var(--font,system-ui);margin:0;overflow-wrap:anywhere}
.tbs-cby{font:700 13px var(--font,system-ui);color:var(--ink3,#7d86a8)}
.tbs-clines{font:700 13px/1.45 var(--font,system-ui);color:var(--ink2,#4a5277)}
.tbs-note{display:flex;gap:9px;align-items:flex-start;border-radius:13px;padding:10px 12px;font:700 13px/1.45 var(--font,system-ui);margin-top:10px}
.tbs-note>span:first-child{flex:none;margin-top:1px}
.tbs-note.good{background:#e9f9ed;color:#1f7a37}.tbs-note.warn{background:#fff6e3;color:#8a5600}.tbs-note.bad{background:#ffeef1;color:#b0243a}.tbs-note.info{background:#eef4ff;color:#2a56b8}
.tbs-note ul{margin:4px 0 0;padding-left:18px;font-weight:600}
.tbs-note b{font-weight:900}
.tbs-paste{width:100%;box-sizing:border-box;min-height:96px;max-height:200px;resize:vertical;border:2px dashed #cfd8ee;border-radius:14px;padding:10px 12px;font:600 12.5px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#3b4366;outline:none;background:#fbfcff}
.tbs-paste.drag,.tbs-drop.drag{border-color:#3d7cf0;background:#eef4ff}
.tbs-spin{width:16px;height:16px;border-radius:50%;border:3px solid #cfdcff;border-top-color:#3d7cf0;animation:tbsSpin .7s linear infinite;display:inline-block;vertical-align:-3px}
@keyframes tbsSpin{to{transform:rotate(360deg)}}
.tbs-choice{display:flex;flex-direction:column;gap:6px;margin-top:8px}
.tbs-radio{display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border-radius:12px;background:#f5f7fd;cursor:pointer;border:2px solid transparent;font:700 13px/1.35 var(--font,system-ui)}
.tbs-radio:has(input:checked){border-color:#3d7cf0;background:#eef4ff}
.tbs-radio input{margin-top:2px;accent-color:#3d7cf0}
.tbs-radio small{display:block;font-weight:600;color:var(--ink3,#7d86a8)}
.tbs-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:14px}
.tbs-actions .tbs-btn{height:48px;font-size:14.5px}
.tbs-split{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.tbs-box{border-radius:16px;background:#f7f9fe;padding:12px;border:2px solid #edf0f8}
.tbs-box h4{margin:0 0 6px;display:flex;align-items:center;gap:7px;font:900 14px var(--font,system-ui)}
/* toasts */
.tbs-toasts{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:120;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;font-family:var(--font,system-ui)}
.tbs-toast{pointer-events:auto;display:flex;align-items:center;gap:9px;min-height:40px;max-width:min(560px,92vw);padding:6px 8px 6px 14px;border-radius:14px;background:#262d4d;color:#fff;font:800 14px/1.3 var(--font,system-ui);box-shadow:0 10px 30px #0b102a55;animation:tbsPop .22s cubic-bezier(.3,1.4,.5,1)}
.tbs-toast.good .tbs-tico{color:#6be38a}.tbs-toast.bad{background:#7c1d2e}.tbs-toast.info .tbs-tico{color:#ffd166}
.tbs-toast.out{opacity:0;transform:translateY(6px);transition:all .25s}
.tbs-ttext{flex:1}
.tbs-tact{border:0;border-radius:10px;height:30px;padding:0 12px;background:#ffffff26;color:#fff;font:900 13px var(--font,system-ui);cursor:pointer}
.tbs-tact:hover{background:#ffffff40}
.tbs-tx{border:0;background:none;color:#ffffffa0;cursor:pointer;width:26px;height:26px;border-radius:8px;display:grid;place-items:center}
.tbs-tx:hover{background:#ffffff1f;color:#fff}
/* drop overlay */
.tbs-dropov{position:fixed;inset:0;z-index:118;pointer-events:none;display:flex;align-items:center;justify-content:center;background:#3d7cf033;opacity:0;transition:opacity .12s;font-family:var(--font,system-ui)}
.tbs-dropov.on{opacity:1}
.tbs-dropov>div{border:4px dashed #fff;border-radius:28px;padding:34px 46px;background:#2a56b8e6;color:#fff;text-align:center;font:900 24px var(--font,system-ui);box-shadow:0 20px 60px #0b102a66}
.tbs-dropov small{display:block;margin-top:6px;font:700 14px var(--font,system-ui);opacity:.85}
@media (max-width:620px){.tbs-card{flex-direction:column}.tbs-cover{width:100%}.tbs-split{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.tbs-back.anim,.tbs-back.anim .tbs-dialog,.tbs-toast{animation:none}}
`;
