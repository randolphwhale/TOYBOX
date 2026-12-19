// w4_quest UI styles (HUD, map screen, warp menu, editor panel). Injected once by ensureQuestCss().
export const CSS = `
.mvq-hud{position:fixed;inset:0;pointer-events:none;z-index:12;font-family:var(--font,system-ui,sans-serif);color:#fff}
.mvq-bar{position:fixed;left:var(--hz-edge,16px);top:var(--hz-mvbar,86px);display:flex;flex-direction:column;gap:5px;align-items:flex-start}
.mvq-row{display:flex;gap:4px;align-items:center;background:#161c2ed9;border:3px solid #34405e;border-radius:14px;padding:4px 7px;box-shadow:0 3px 0 #0006}
.mvq-ab{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #0007;box-shadow:inset 0 -3px 0 #0003}
.mvq-ab.new{animation:mvqpop .8s cubic-bezier(.2,1.8,.4,1)}
.mvq-en{display:flex;gap:3px;margin-left:4px}.mvq-en i{width:9px;height:16px;border-radius:3px;background:#0b1020;border:2px solid #5ad8ff55;overflow:hidden;position:relative}
.mvq-en i b{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#a8f0ff,#2ab8ff);transition:height .1s}
.mvq-en.empty{animation:mvqshake .35s}
.mvq-mapk{display:flex;align-items:center;gap:4px;font-size:11px;font-weight:900;color:#f3c86b;letter-spacing:.03em}
.mvq-mapk kbd{font-family:inherit}
.mvq-hint{position:fixed;left:50%;bottom:var(--hz-mvhint,150px);transform:translateX(-50%);display:flex;align-items:center;gap:7px;background:#161c2ee6;border:3px solid var(--c,#8b95a8);border-radius:999px;padding:5px 14px 5px 6px;font-size:14px;font-weight:900;white-space:nowrap;box-shadow:0 3px 0 #0006;transition:opacity .2s,transform .2s;opacity:0}
.mvq-hint.on{opacity:1}
.mvq-hint .ic{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c,#8b95a8)}
.mvq-hint .pr{position:absolute;left:10px;right:10px;bottom:-6px;height:4px;border-radius:2px;background:#0008;overflow:hidden}.mvq-hint .pr b{display:block;height:100%;background:var(--c)}
.mvq-flash{position:fixed;left:50%;top:var(--hz-tc-end,96px);transform:translateX(-50%);display:flex;flex-direction:column;gap:4px;align-items:center}
.mvq-flash div{display:flex;align-items:center;gap:6px;background:#161c2ee6;border-radius:10px;padding:4px 11px 4px 5px;font-size:13.5px;font-weight:900;border-left:5px solid var(--c,#fff);animation:mvqin .3s cubic-bezier(.2,1.5,.4,1);transition:opacity .4s}
.mvq-flash div.out{opacity:0}
.mvq-banner{position:fixed;left:50%;top:16%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;opacity:0;pointer-events:none;max-width:min(680px,90vw)}
.mvq-banner.on{animation:mvqban var(--dur,4.6s) cubic-bezier(.2,1.2,.4,1) forwards}
.mvq-banner .ring{width:84px;height:84px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c);border:5px solid #fff;box-shadow:0 0 0 6px var(--c),0 10px 30px #000a}
.mvq-banner small{font-size:13px;font-weight:900;letter-spacing:.2em;color:#fff;text-transform:uppercase;text-shadow:0 2px 0 #000a}
.mvq-banner b{font-size:42px;font-weight:900;color:#fff;-webkit-text-stroke:2px #0008;text-shadow:0 4px 0 var(--c),0 8px 20px #000a;line-height:1.05}
.mvq-banner p{margin:0;font-size:16px;font-weight:800;background:#161c2ee6;border-radius:12px;padding:6px 14px;line-height:1.35}
.mvq-banner p kbd{font-family:inherit}
.mvq-area{position:fixed;left:50%;top:21%;transform:translateX(-50%);text-align:center;opacity:0;pointer-events:none}
.mvq-area.on{animation:mvqarea 3.4s ease forwards}
.mvq-area b{display:block;font-size:34px;font-weight:900;letter-spacing:.06em;color:#fff;text-shadow:0 3px 0 var(--c),0 6px 16px #000a}
.mvq-area span{font-size:13px;font-weight:800;color:#dfe6ff;background:#161c2ecc;border-radius:8px;padding:2px 10px}
.mvq-mini{position:fixed;right:var(--hz-edge,16px);bottom:var(--hz-mvmini,16px);width:150px;height:118px;border-radius:14px;border:3px solid #34405e;background:#0d1322d9;box-shadow:0 3px 0 #0006}
@keyframes mvqpop{0%{transform:scale(.2)}60%{transform:scale(1.35)}100%{transform:scale(1)}}
@keyframes mvqshake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
@keyframes mvqin{from{transform:translateY(-10px);opacity:0}to{transform:none;opacity:1}}
@keyframes mvqban{0%{opacity:0;transform:translate(-50%,20px) scale(.7)}8%{opacity:1;transform:translate(-50%,0) scale(1.06)}12%{transform:translate(-50%,0) scale(1)}86%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
@keyframes mvqarea{0%{opacity:0;letter-spacing:.3em}15%{opacity:1;letter-spacing:.06em}80%{opacity:1}100%{opacity:0}}
.mvq-back{position:fixed;inset:0;z-index:40;background:#05081acc;display:flex;align-items:center;justify-content:center;pointer-events:auto;font-family:var(--font,system-ui,sans-serif);color:#fff}
.mvq-map{width:min(1180px,96vw);height:min(720px,92vh);display:grid;grid-template-columns:1fr 300px;grid-template-rows:auto 1fr auto;gap:10px;background:#141a2c;border:4px solid #34405e;border-radius:20px;padding:12px 14px;box-shadow:0 12px 40px #000c}
.mvq-map header{grid-column:1/3;display:flex;align-items:center;gap:12px}
.mvq-map header h2{margin:0;font-size:22px;font-weight:900;display:flex;align-items:center;gap:8px}
.mvq-map header .pct{margin-left:auto;font-size:15px;font-weight:900;color:#ffd23f;display:flex;align-items:center;gap:8px}
.mvq-map header .pct i{display:block;width:160px;height:10px;border-radius:5px;background:#0b1020;overflow:hidden}.mvq-map header .pct i b{display:block;height:100%;background:linear-gradient(90deg,#ffd23f,#ff8a2a)}
.mvq-map .cv{position:relative;border-radius:14px;overflow:hidden;background:#0b1020;border:3px solid #232c44;cursor:grab}
.mvq-map .cv canvas{position:absolute;inset:0;width:100%;height:100%}
.mvq-map .cv .zoom{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:4px}
.mvq-map aside{display:flex;flex-direction:column;gap:8px;overflow:auto;padding-right:2px}
.mvq-map aside h3{margin:2px 0 0;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#8fa0c8}
.mvq-map button{font-family:inherit;font-weight:900;color:#fff;background:#232c44;border:2px solid #3a4666;border-radius:10px;padding:5px 9px;cursor:pointer;display:flex;align-items:center;gap:6px;font-size:13px;text-align:left}
.mvq-map button:hover{background:#2c3756}
.mvq-map .area{flex-direction:column;align-items:stretch;gap:3px;border-left:6px solid var(--c)}
.mvq-map .area .t{display:flex;justify-content:space-between;gap:6px}.mvq-map .area small{color:#b8c4e6;font-weight:800;font-size:11.5px}
.mvq-map .area.here{background:#2f3a5e}
.mvq-map .grid{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}
.mvq-map .grid span{aspect-ratio:1;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #0006;position:relative}
.mvq-map .grid span.off{background:#232c44 !important;opacity:.55}
.mvq-map .grid span.off::after{content:'?';position:absolute;font-weight:900;font-size:15px;color:#8fa0c8}
.mvq-map .grid span.off svg{display:none}
.mvq-map .tally{display:grid;grid-template-columns:1fr 1fr;gap:5px;font-size:12.5px;font-weight:900}
.mvq-map .tally div{display:flex;align-items:center;gap:5px;background:#1b2238;border-radius:8px;padding:4px 6px}
.mvq-map .info{font-size:12.5px;font-weight:700;color:#dfe6ff;background:#1b2238;border-radius:10px;padding:7px 9px;min-height:40px;line-height:1.35}
.mvq-map footer{grid-column:1/3;display:flex;align-items:center;gap:12px;font-size:12px;color:#b8c4e6;font-weight:800;flex-wrap:wrap}
.mvq-map footer .danger{margin-left:auto;background:#3a2030;border-color:#6a3048}
.mvq-warp{width:min(460px,92vw);background:#141a2c;border:4px solid #4a3a7a;border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:7px;box-shadow:0 12px 40px #000c}
.mvq-warp h2{margin:0 0 4px;font-size:20px;display:flex;align-items:center;gap:8px}
.mvq-warp button{font-family:inherit;font-weight:900;color:#fff;background:#232c44;border:2px solid #3a4666;border-radius:12px;padding:8px 10px;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:15px;text-align:left}
.mvq-warp button small{margin-left:auto;color:#b8c4e6;font-size:12px}
.mvq-warp button[disabled]{opacity:.5}
.mvq-warp footer{font-size:12px;color:#b8c4e6;font-weight:800;margin-top:4px}
`;
let done = false;
export function ensureQuestCss() {
  if (done || typeof document === 'undefined' || !document.head || document.__qaStub) return; done = true;
  const s = document.createElement('style'); s.id = 'mvq-css'; s.textContent = CSS; document.head.appendChild(s);
}
