// Music Room workspace. Desktop panels in the editor's own language: white
// surfaces, navy ink, blue selection. The sheet always fills its frame and
// every row has a fixed or flexible track, so editing never moves the layout.
export const musicRoomStyles = `
#music-room{--key:58px;--edge:#d5ddf0;--row:30px;position:fixed;inset:0;z-index:100000;background:#d3dff5;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);padding:10px;font:700 12.5px/1.25 var(--font,sans-serif);color:var(--ink,#2a3252);pointer-events:auto;-webkit-font-smoothing:antialiased}
#music-room:focus{outline:0}
#music-room *{box-sizing:border-box}
#music-room .sheet{width:100%;max-width:1840px;height:100%;min-height:0;justify-self:center;display:grid;gap:8px;grid-template-columns:264px minmax(0,1fr) 256px;grid-template-rows:auto auto minmax(0,1fr) 30px;grid-template-areas:"head head head" "transport order order" "lanes desk side" "status status status"}
#music-room .sheet.drafted{grid-template-rows:auto auto auto minmax(0,1fr) 30px;grid-template-areas:"head head head" "draft draft draft" "transport order order" "lanes desk side" "status status status"}
#music-room .panel{background:#fff;border-radius:12px;box-shadow:0 1px 0 #2a32521f,0 3px 12px #2a325214;min-width:0;min-height:0}

/* controls */
#music-room button,#music-room input,#music-room select{font:inherit;color:inherit;min-width:0;max-width:100%}
#music-room button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:28px;padding:4px 10px;border:1px solid var(--edge);border-radius:7px;background:#fff;cursor:pointer}
#music-room button svg{flex:none}
#music-room button:hover:not(:disabled){background:#eef3ff;border-color:#a9bdea}
#music-room button:active:not(:disabled){background:#e0e9ff}
#music-room button:disabled{opacity:.42;cursor:default}
#music-room button.primary{background:var(--blue2,#2f6fe6);border-color:var(--blue2,#2f6fe6);color:#fff}
#music-room button.primary:hover:not(:disabled){background:#245fce;border-color:#245fce}
#music-room button.play,#music-room button.use{background:#1f8f49;border-color:#1f8f49;color:#fff}
#music-room button.play:hover:not(:disabled),#music-room button.use:hover{background:#187a3d;border-color:#187a3d}
#music-room button.play.going:not(:disabled){background:var(--ink,#2a3252);border-color:var(--ink,#2a3252)}
#music-room button.on{background:#e3ecff;border-color:var(--blue,#4d8dff);color:#1f56bd}
#music-room button.quiet{border-color:transparent;background:transparent}
#music-room button.quiet:hover:not(:disabled){background:#e9effc}
#music-room button.icon{width:30px;padding:0}
#music-room :is(button,input,select,canvas):focus-visible{outline:2px solid var(--blue,#4d8dff);outline-offset:1px}
#music-room :is(input[type=text],input[type=number],input[type=date],input[type=time],select){height:28px;padding:0 7px;border:1px solid var(--edge);border-radius:7px;background:#fff}
#music-room input[type=number]{width:62px;font-variant-numeric:tabular-nums}
#music-room input:disabled{opacity:.42}
#music-room input[type=checkbox]{width:15px;height:15px;margin:0;accent-color:var(--blue2,#2f6fe6)}
#music-room label{display:inline-flex;align-items:center;gap:6px;color:var(--ink2,#5b6488);white-space:nowrap}
#music-room input[type=range]{appearance:none;-webkit-appearance:none;height:20px;margin:0;background:transparent;cursor:pointer}
#music-room input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--fill,#4d8dff) var(--pos,50%),#d9e1f2 var(--pos,50%))}
#music-room input[type=range]::-moz-range-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--fill,#4d8dff) var(--pos,50%),#d9e1f2 var(--pos,50%))}
#music-room input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:16px;margin-top:-6px;border:1px solid #8b9ac4;border-radius:3px;background:#fff;box-shadow:0 1px 2px #2a325233}
#music-room input[type=range]::-moz-range-thumb{width:8px;height:14px;border:1px solid #8b9ac4;border-radius:3px;background:#fff}
#music-room .bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#music-room .seg{display:inline-flex;flex:none}
#music-room .seg button{border-radius:0;margin-left:-1px}
#music-room .seg button:first-child{border-radius:7px 0 0 7px;margin:0}
#music-room .seg button:last-child{border-radius:0 7px 7px 0}
#music-room .seg button.on{position:relative}
#music-room .filler{flex:1}
#music-room .rule{width:1px;height:20px;background:var(--edge);margin:0 3px}
#music-room h3{margin:0;font:800 12.5px/1.25 var(--font,sans-serif)}
#music-room h3 small{font:700 11.5px var(--font,sans-serif);color:var(--ink2,#5b6488)}
#music-room output{font-variant-numeric:tabular-nums}

/* title and song */
#music-room header{grid-area:head;position:relative;display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:8px 10px}
#music-room header .title{display:flex;align-items:center;gap:6px;margin-right:4px;font:900 16px var(--font,sans-serif);white-space:nowrap}
#music-room header .name{width:clamp(110px,14vw,230px)}
#music-room header .remix{width:138px}
#music-room header input[type=number]{width:54px}
#music-room .leave{position:absolute;right:10px;top:calc(100% - 2px);z-index:5;display:flex;align-items:center;gap:8px;padding:9px 11px;border:1px solid var(--edge);border-radius:9px;background:#fff;box-shadow:0 6px 24px #2a325238}
#music-room .danger{color:#b92c2c}
#music-room .draft{grid-area:draft;display:flex;align-items:center;gap:8px;padding:6px 10px;background:#fff6da}

/* transport and arrangement */
#music-room .transport{grid-area:transport;display:grid;grid-template-columns:1fr 1fr;gap:6px;align-content:center;padding:8px 10px}
#music-room .transport button{white-space:nowrap}
#music-room .transport output{align-self:center;font:800 15px var(--font,sans-serif);white-space:nowrap}
#music-room .transport .record.on{background:#d23a3a;border-color:#d23a3a;color:#fff}
#music-room .order{grid-area:order;display:flex;align-items:stretch;gap:10px;padding:8px 10px}
#music-room .clips{flex:1;min-width:0;display:flex;gap:4px;overflow-x:auto;overflow-y:hidden;padding:2px;scrollbar-width:thin}
#music-room .clip{position:relative;flex:0 0 auto;width:92px;height:60px;padding:3px 6px;flex-direction:column;align-items:stretch;gap:1px;overflow:hidden;border-color:var(--tone);background:color-mix(in srgb,var(--tone) 13%,white)}
#music-room .clip:hover:not(:disabled){background:color-mix(in srgb,var(--tone) 22%,white);border-color:var(--tone)}
#music-room .clip.on{color:inherit;background:color-mix(in srgb,var(--tone) 26%,white);border-color:var(--ink,#2a3252);box-shadow:inset 0 0 0 1px var(--ink,#2a3252)}
#music-room .clip b{display:flex;justify-content:space-between;font:800 12.5px/16px var(--font,sans-serif)}
#music-room .clip b small{font:700 11px/16px var(--font,sans-serif);color:var(--ink2,#5b6488)}
#music-room .clip svg{flex:1;width:100%;min-height:0;display:block}
#music-room .clip i{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#e07a00;transform:scaleX(var(--done,0));transform-origin:left;visibility:hidden}
#music-room .clip.live i{visibility:visible}
#music-room .clipops{flex:none;display:grid;grid-template-columns:repeat(3,auto);gap:4px;align-content:center}
#music-room .clipops button{justify-content:flex-start;min-width:82px}

/* instruments */
#music-room .lanes{grid-area:lanes;display:flex;flex-direction:column}
#music-room .cap{flex:none;display:flex;align-items:center;gap:6px;min-height:42px;padding:6px 10px;border-bottom:1px solid var(--line,#e3e8f5)}
#music-room .list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:4px}
#music-room .lane{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:1px 4px;padding:4px 6px 3px 14px;border-radius:7px}
#music-room .lane::before{content:'';position:absolute;left:4px;top:6px;bottom:6px;width:4px;border-radius:2px;background:var(--paint)}
#music-room .lane.hit::before{box-shadow:0 0 0 2px color-mix(in srgb,var(--paint) 45%,transparent)}
#music-room .lane:hover{background:#f3f6fd}
#music-room .lane.on{background:#e3ecff}
#music-room .lane.off .pick,#music-room .lane.off input{opacity:.5}
#music-room .lane .pick{justify-content:flex-start;border:0;background:none;padding:2px 0;min-height:24px;text-align:left}
#music-room .lane .pick span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#music-room .lane .ms{min-height:22px;width:24px;padding:0;font-size:11.5px;border-radius:5px}
#music-room .lane .ms.on.mute{background:#ffe2e2;border-color:#d23a3a;color:#a32020}
#music-room .lane .ms.on.solo{background:#ffeebb;border-color:#c98a00;color:#7a5200}
#music-room .lane input{grid-column:1/-1;width:100%;height:14px;--fill:var(--paint)}
#music-room .foot{flex:none;display:flex;gap:6px;padding:7px 10px;border-top:1px solid var(--line,#e3e8f5)}
#music-room .foot button{flex:1 0 auto;white-space:nowrap}

/* note grid */
#music-room .desk{grid-area:desk;display:flex;flex-direction:column;overflow:hidden}
#music-room .desk .cap{flex-wrap:nowrap;overflow:hidden}
#music-room .desk .cap button{white-space:nowrap}
#music-room .desk .cap .count{white-space:nowrap;color:var(--ink2,#5b6488)}
#music-room .scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
#music-room .roll{position:relative;display:grid;min-width:var(--w);touch-action:none;user-select:none;-webkit-user-select:none;grid-template-columns:var(--key) repeat(var(--n),minmax(0,1fr))}
#music-room .roll>.ruler{height:22px;font:700 11.5px/22px var(--font,sans-serif);color:var(--ink2,#5b6488);background:#f3f6fd;border-bottom:1px solid var(--edge);padding-left:5px;cursor:pointer;white-space:nowrap;position:sticky;top:0;z-index:2}
#music-room .roll>.ruler:first-child{cursor:default;left:0;z-index:4}
#music-room .roll>.ruler.beat{border-left:1px solid #b9c7e6}
#music-room .roll>.ruler.mid{border-left:2px solid #6f83b6}
#music-room .roll>.ruler:not(:first-child):hover{background:#dfe9ff}
#music-room .roll>.ruler.mark{color:#a81f5c;background:#fde4ee}
#music-room .roll>button{position:relative;display:block;min-height:0;height:var(--row);padding:0;border:0;border-radius:0;border-left:1px solid #edf1fa;border-bottom:1px solid #e4eaf6;background:#fff}
#music-room .roll>button:hover:not(:disabled){background:#eaf1ff}
#music-room .roll>button.dark{background:#f2f5fc}
#music-room .roll>button.beat{border-left-color:#c6d2ec}
#music-room .roll>button.mid{border-left:2px solid #6f83b6}
#music-room .roll>button.root{border-bottom-color:#b9c7e6}
#music-room .roll>button.top{border-top:2px solid #b9c7e6}
#music-room .roll>button:focus-visible{outline-offset:-2px;z-index:1}
#music-room .roll>button:is(.dot,.tail)::before{content:'';position:absolute;top:1px;bottom:1px;left:calc(var(--a)*100% - 1px);right:calc((1 - var(--b))*100%);background:color-mix(in srgb,var(--paint) var(--ink-level),white)}
#music-room .roll>button.dot::before{border-radius:4px 0 0 4px;border-left:3px solid color-mix(in srgb,var(--paint) 70%,black)}
#music-room .roll>button.end::before{border-top-right-radius:4px;border-bottom-right-radius:4px;margin-right:1px}
#music-room .roll>button.multi::after{content:'';position:absolute;top:1px;bottom:1px;left:50%;width:3px;background:color-mix(in srgb,var(--paint) 70%,black)}
#music-room .roll>button.chosen::before{box-shadow:inset 0 2px 0 var(--ink,#2a3252),inset 0 -2px 0 var(--ink,#2a3252)}
#music-room .roll>button.key{position:sticky;left:0;z-index:3;width:var(--key);padding:0 7px 0 0;text-align:right;font:700 11.5px/1 var(--font,sans-serif);background:#fbfcff;border-left:0;border-right:1px solid #9fb0d6}
#music-room .roll>button.key.black{background:linear-gradient(90deg,#33406b 68%,#fbfcff 68%);color:#fff;text-align:left;padding:0 0 0 7px}
#music-room .roll>button.key.drum{background:#f3f6fd}
#music-room .roll>button.key:hover{background-color:#dfe9ff}
#music-room .roll>button.key.sounding{background:#ffcf6b;color:var(--ink,#2a3252)}
#music-room .playhead{position:absolute;top:0;bottom:0;left:calc(var(--key) + (100% - var(--key))*var(--at,0));width:2px;background:#e07a00;pointer-events:none;z-index:2;display:none}
#music-room .playhead.show{display:block}

/* tool dock */
#music-room .tabs{flex:none;display:flex;gap:1px;flex-wrap:wrap;padding:4px 6px;border-top:1px solid var(--edge);background:#f3f6fd}
#music-room .tabs button{border-color:transparent;background:transparent;padding:4px 9px;white-space:nowrap}
#music-room .tabs button:hover{background:#e3ebfb}
#music-room .tabs button.on{background:#fff;border-color:var(--blue,#4d8dff)}
#music-room .grip{flex:none;height:7px;cursor:ns-resize;background:#f3f6fd;border-top:1px solid var(--edge);touch-action:none}
#music-room .grip:hover,#music-room .grip:focus-visible{background:#bcd0fb;outline:0}
#music-room .grip~.tabs{border-top:0}
#music-room .studio{flex:none;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:10px;overflow-wrap:anywhere;border-top:1px solid var(--line,#e3e8f5)}
#music-room .studio>.bar+.bar{margin-top:8px}
#music-room .hint{color:var(--ink2,#5b6488);font-size:12px;font-weight:600;line-height:1.5;margin:8px 0 0;max-width:86ch}
#music-room .curve{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));height:84px;margin:8px -10px 0 calc(var(--key) - 10px);border:1px solid var(--edge);border-width:1px 0;overflow:hidden;touch-action:none;background:linear-gradient(transparent 33.3%,#b9c7e6 33.3%,#b9c7e6 calc(33.3% + 1px),transparent calc(33.3% + 1px))}
#music-room .curve button{position:relative;display:block;height:100%;min-height:0;padding:0;border:0;border-left:1px solid #e9eef9;border-radius:0;background:transparent;font-size:11px;white-space:nowrap;overflow:hidden}
#music-room .curve button.beat{border-left-color:#b9c7e6}
#music-room .curve button::before{content:'';position:absolute;left:0;right:0;bottom:0;height:calc(var(--g)*100%);background:color-mix(in srgb,var(--paint) 34%,transparent);border-top:2px solid var(--paint)}
#music-room .curve button.set::before{background:color-mix(in srgb,var(--paint) 72%,white)}
#music-room .curve button.on{box-shadow:inset 0 0 0 2px var(--ink,#2a3252)}
#music-room .readout{display:flex;flex-direction:column;gap:3px}
#music-room .readout>button{justify-content:flex-start;text-align:left;flex-shrink:0}
#music-room .pending{margin-top:8px;border:1px solid var(--blue,#4d8dff);padding:10px;border-radius:9px;background:#f3f7ff}
#music-room .dials{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:4px 18px;margin-top:8px}
#music-room .music-map:has(canvas){display:grid;grid-template-columns:minmax(0,1.6fr) minmax(200px,1fr);gap:8px 14px;align-content:start}
#music-room .music-map canvas{grid-column:1;grid-row:1/span 5;margin:0!important;align-self:start}
#music-room .music-map>:not(canvas){grid-column:2;margin:0}

/* inspector */
#music-room .side{grid-area:side;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
#music-room .side section{padding:10px 12px 12px;border-bottom:1px solid var(--line,#e3e8f5)}
#music-room .side section:last-child{border:0}
#music-room .side h3{display:flex;align-items:center;min-height:28px;margin-bottom:3px}
#music-room .side h3 span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#music-room .dial{display:grid;grid-template-columns:62px minmax(0,1fr) 62px;align-items:center;gap:7px;height:32px}
#music-room .dial label{overflow:hidden}
#music-room .dial .unit{position:relative}
#music-room .dial .unit::after{content:attr(data-unit);position:absolute;right:7px;top:6px;color:var(--ink2,#5b6488);pointer-events:none}
#music-room .dial .unit:not([data-unit=""]) input{padding-right:22px}
#music-room .dial .unit input{width:62px;appearance:textfield;-moz-appearance:textfield}
#music-room .dial .unit input::-webkit-inner-spin-button{display:none}
#music-room .field{display:grid;grid-template-columns:72px minmax(0,1fr);align-items:center;gap:7px;height:34px}
#music-room .field select{width:100%}
#music-room .stack{display:grid;gap:7px}
#music-room .choice{align-items:flex-start;gap:8px;color:var(--ink,#2a3252);white-space:normal;cursor:pointer}
#music-room .choice input{flex:none;width:15px;height:15px;margin:1px 0 0;accent-color:var(--blue2,#2f6fe6)}
#music-room .choice small{display:block;font:600 12px/1.35 var(--font,sans-serif);color:var(--ink2,#5b6488)}
#music-room .which{white-space:nowrap}

#music-room .status{grid-area:status;display:flex;align-items:center;gap:12px;padding:0 12px;overflow:hidden;white-space:nowrap;color:var(--ink2,#5b6488);font-size:12px}
#music-room .status .keys{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
#music-room .status .keys b{color:var(--ink,#2a3252)}
#music-room .status [role=status]{color:var(--ink,#2a3252)}
#music-room .status [role=status]:empty{display:none}
#music-room .status code{font:700 12px ui-monospace,Consolas,monospace;color:var(--ink,#2a3252)}

@media (max-width:1400px){#music-room .tabs button{padding:4px 6px}}
@media (max-width:1180px){
  #music-room{--key:50px;padding:6px}
  #music-room .sheet{gap:6px;grid-template-columns:206px minmax(0,1fr) 224px}
  #music-room header .title span{display:none}
  #music-room header .remix{width:112px}
  #music-room .transport{padding:6px}
  #music-room button{padding:4px 7px}
  #music-room .clip{width:76px}
  #music-room .which{display:none}
  #music-room .transport button{padding:4px}
  #music-room .side section{padding:7px 9px 9px}
  #music-room .dial{grid-template-columns:58px minmax(0,1fr) 58px;gap:5px}
  #music-room .dial .unit input{width:58px}
}
@media (max-width:900px){#music-room .foot{gap:4px;padding:6px}#music-room .foot button{padding:4px 5px}#music-room .desk .cap{gap:3px;flex-wrap:wrap}#music-room .desk .cap button{flex:none;padding:4px 5px}#music-room .sheet{grid-template-columns:164px minmax(0,1fr) 196px}#music-room .transport{grid-template-columns:1fr}#music-room .transport label,#music-room .transport output{font-size:12px}}
@media (max-width:760px){
  #music-room .sheet,#music-room .sheet.drafted{display:flex;flex-direction:column;overflow-y:auto}
  #music-room .sheet>*{flex:none}
  #music-room .desk{height:min(560px,86vh);order:1}
  #music-room .lanes,#music-room .side,#music-room .status{order:2}
  #music-room .order{flex-wrap:wrap}
  #music-room .clips{flex:1 0 100%}
  #music-room .status{display:block;white-space:normal;padding:8px 12px}
  #music-room .music-map:has(canvas){display:block}
}
@media (max-height:760px){#music-room .clip{height:50px}#music-room .cap{min-height:36px;padding:3px 8px}#music-room .dial{height:29px}#music-room .field{height:31px}#music-room .side section{padding-top:6px;padding-bottom:7px}}
@media (prefers-reduced-motion:reduce){#music-room .playhead{transition:none!important}}
`;
