// Keep the placement controls shallow so even a low screen has a clear
// view of the doorway. Only the catalogue uses the extra vertical space.
export const HOME_UI_CSS = `
.hm-dec{
 --ink:#3e2c28; --green:#176256; --light:#f5e7cf; --rule:#dbc7a6; --paper:#fffaee;
 position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:40;width:min(928px,97vw);
 max-height:94vh;overflow:auto;user-select:none;pointer-events:auto;
 border:2px solid #674736;border-radius:18px;box-shadow:0 6px 0 #58362d45,0 9px 24px #29150844;
 background:var(--paper);color:var(--ink);font:600 14px/1.25 system-ui,sans-serif;
 text-shadow:none;letter-spacing:normal;box-sizing:border-box}
.hm-dec *{box-sizing:border-box}
.hm-dec .hd,.hm-dec .ft,.hm-dec .tabs,.hm-dec .sub,.hm-dec .pager{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:8px 12px}
.hm-dec .hd{background:var(--ink);color:#fff2d9;gap:6px 13px}
.hm-dec .hd b{font:800 18px/1.2 system-ui;color:#ffdf99;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:45vw}
.hm-dec .hd .coin{color:#ffdd8f}
.hm-dec .right{margin-left:auto}
.hm-dec .tb-key{font-size:.86em;vertical-align:middle}
.hm-dec button,.hm-dec input{appearance:none;border-radius:9px;border:1px solid transparent;font:700 13px/1.2 system-ui,sans-serif;padding:7px 10px;box-shadow:none;background:var(--light);color:var(--ink);margin:0;cursor:pointer}
.hm-dec button:hover,.hm-dec button:focus-visible{border-color:var(--green);outline:2px solid #71c7a5;outline-offset:1px}
.hm-dec button.main,.hm-dec button.on{background:var(--green);color:white}
.hm-dec button.warm{background:#ffd38d}
.hm-dec button:disabled{opacity:.45;cursor:default;outline:none;border-color:transparent}
.hm-dec .tabs{padding:8px 10px;border-bottom:1px solid var(--rule)}
.hm-dec .tabs button{padding:6px 9px}
.hm-dec .sub{color:#694438;gap:12px}
.hm-dec .sub strong{color:var(--green);font-size:15px}
.hm-dec .msg{color:#a13828;font-size:13px}
.hm-dec .hd .msg{color:#ffd38d}
.hm-dec .ft{padding-top:3px;padding-bottom:9px}
.hm-dec .keys{color:#704b40;font-size:12px;padding:4px 10px 6px;border-top:1px dashed var(--rule);display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.hm-dec .keys .tb-hintbar{color:inherit;background:none;padding:0;font-size:inherit;gap:10px}
.hm-dec .grid{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:7px;padding:3px 12px 9px}
.hm-dec .it{border:1px solid var(--rule);border-radius:10px;background:#fff;padding:3px;position:relative;min-width:0;font-size:12px;line-height:1.15;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px}
.hm-dec .it.lamp{background:#584856;color:#fff8e7}
.hm-dec .it.sel,.hm-dec .ft .sel,.hm-dec .field.sel{outline:3px solid var(--green);outline-offset:0}
.hm-dec .it.sel{background:#e5f5e0}.hm-dec .it.lamp.sel{background:#3d3250}
.hm-dec .it img,.hm-dec .it .sw{width:92%;height:clamp(54px,10.2vh,92px);object-fit:contain;border-radius:6px}
.hm-dec .it .nm{min-height:2.3em;display:flex;align-items:center}
.hm-dec .it .n{position:absolute;right:4px;top:4px;background:var(--ink);color:white;border-radius:7px;padding:2px 5px;font-size:11px}
.hm-dec .it .cost{background:#ffe0a0;color:var(--ink)}
.hm-dec .info{background:#f4ead7;padding:7px 13px;font-size:13px;line-height:1.45}
.hm-dec .info strong,.hm-dec .field strong{color:var(--green);font-weight:850}
.hm-dec .info .name{font-weight:900}
.hm-dec .empty{padding:36px 15px;color:#825544;text-align:center}
.hm-dec .field{background:white;border:1px solid var(--rule);border-radius:10px;display:flex;align-items:center;padding:5px;gap:6px;font-size:12px}
.hm-dec .field span{flex:1;text-align:center;display:flex;flex-direction:column;gap:2px}
.hm-dec .field strong{font-size:14px}
.hm-dec input{background:white;border:1px solid var(--rule);width:min(55vw,320px);cursor:text}
.hm-dec .command{display:flex;gap:8px;padding:12px 15px;align-items:center;justify-content:space-between;border:1px solid var(--rule);text-align:left;min-height:50px}
.hm-dec .command:not(.on){background:white}
.hm-dec .command span{font-size:12px;font-weight:600;text-align:right}
.hm-dec .text{padding:9px 12px;line-height:1.4}
@media(max-width:825px),(max-height:650px){
 .hm-dec{bottom:6px;font-size:12px}
 .hm-dec .hd,.hm-dec .sub,.hm-dec .tabs,.hm-dec .ft{padding:6px 8px;gap:6px}
 .hm-dec .hd b{font-size:15px}
 .hm-dec button,.hm-dec .tabs button,.hm-dec input{padding:5px 7px;font-size:12px}
 .hm-dec .command{min-height:40px}
 .hm-dec .it{font-size:11px}
 .hm-dec .info,.hm-dec .sub strong{font-size:12px}
 .hm-dec .keys{font-size:11px;gap:5px}
}
@media(max-width:560px){
 .hm-dec .keys{display:none}
 .hm-dec .field strong{font-size:12px}
 .hm-dec .field{gap:2px;padding:3px}
 .hm-dec .grid{gap:5px}
 .hm-dec .command{display:block;text-align:left}
 .hm-dec .command span{display:block;text-align:left;padding-top:3px}
}
`;
