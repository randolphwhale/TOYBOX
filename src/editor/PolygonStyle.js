
export const polygonStyle=`
.tbAreas.tbPolygon{
 width:min(1170px,97vw);max-width:97vw;max-height:96dvh;
 background:#e7eff9;color:#1e355b;font-size:14px;
 --ps-border:#ccdaec;--ps-accent:#2b5db8;--ps-dark:#233f68;
 --ps-muted:#536986;--ps-error:#a02943
}
.tbPolygon header,.tbPolygon footer{gap:8px;padding:12px 15px;z-index:4}
.tbPolygon header h2{display:flex;align-items:center;gap:8px;font-size:20px;margin-right:6px;letter-spacing:-.4px}
.tbPolygon header h2::before{content:"";width:26px;height:29px;clip-path:polygon(50% 0,100% 24%,100% 76%,50% 100%,0 76%,0 24%);background:conic-gradient(from 61deg,#3064b7 0 33%,#45afa6 33% 67%,#ffbb54 67% 100%)}
.tbPolygon header input{width:160px;flex:1 1 100px}
.tbPolygon header .ps-name{display:flex;align-items:center;gap:8px;font-size:13px;padding:0;flex:1}
.tbPolygon header button,.tbPolygon footer button,.tbPolygon footer select{padding:8px 12px}
.tbPolygon footer small{flex:1;max-width:none}
.tbPolygon footer .selected{font-weight:800;background:#2553b1;white-space:nowrap}
.tbPolygon footer select{max-width:min(38vw,280px)}
.tbPolygon .ps-work{
 display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) clamp(264px,27vw,316px);
 grid-template-rows:minmax(0,1fr);height:clamp(320px,calc(96dvh - 125px),570px);
 gap:10px;padding:10px
}
.tbPolygon .ps-view,.tbPolygon aside{
 display:flex;flex-flow:column;align-items:stretch;min-height:0;min-width:0;
 background:#fff;border:1px solid var(--ps-border);border-radius:16px;overflow:hidden
}
.tbPolygon .ps-view .ps-title{flex:none;gap:4px;padding:7px 9px;min-height:47px}
.tbPolygon h3{margin:0;font-size:15px;flex:1}
.tbPolygon button,.tbPolygon select,.tbPolygon input{font-size:13px;border-color:var(--ps-border);padding:7px 8px;color:var(--ps-dark);line-height:1.2;border-radius:9px}
.tbPolygon button{background:#f7faff;white-space:nowrap}
.tbPolygon .selected,.tbPolygon button.selected:hover{background:var(--ps-accent);color:#fff}
.tbPolygon button:disabled{opacity:.45;cursor:default}
.tbPolygon button:hover:enabled{background:#e3efff;color:#224989;border-color:#6694d7}
.tbPolygon :focus-visible{outline:3px solid #4076cc;outline-offset:1px}
.tbPolygon .ps-view button{padding:7px 9px}
.tbPolygon .ps-title button,.tbPolygon .ps-title select{font-size:12px}
.tbPolygon .ps-title .ps-zoom{width:29px;font-size:17px;line-height:14px;padding:7px 0}
.tbPolygon .ps-canvas{
 display:block;position:relative;flex:1;min-height:0;overflow:hidden;
 border-block:1px solid #dfe9f6;background:#fcfdff
}
.tbPolygon .ps-canvas canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline-offset:-3px}
.tbPolygon .ps-scene{background:linear-gradient(160deg,#deedff 0%,#e6f3f9 53%,#d7e2f5 100%)}
.tbPolygon .ps-scene canvas:first-child{cursor:grab}
.tbPolygon .ps-scene canvas:first-child:active{cursor:grabbing}
.tbPolygon .ps-scene canvas+canvas{pointer-events:none}
.tbPolygon .ps-detail{padding:9px 10px;display:grid;align-items:start;gap:6px;grid-template-rows:32px minmax(34px,auto)}
.tbPolygon .ps-detail select{flex:1;width:0;padding:6px 4px}
.tbPolygon .ps-detail .ps-meta{height:32px;font-size:13px;letter-spacing:.1px;gap:5px}
.tbPolygon .ps-meta strong{color:#24477a}
.tbPolygon .ps-detail small{font-size:12px;line-height:1.35}
.tbPolygon small,.tbPolygon p{font-size:12px;line-height:1.4;color:var(--ps-muted)}
.tbPolygon .ps-error{color:var(--ps-error)}
.tbPolygon .ps-tabs{background:#f4f8fd;display:flex;flex-wrap:nowrap;padding:5px;gap:1px;border-bottom:1px solid #dce7f3}
.tbPolygon .ps-tabs button{padding:9px 2px;font-size:12px;flex:1;border-color:transparent;background:transparent}
.tbPolygon .ps-tabs [aria-pressed=true]{box-shadow:0 1px 4px #2c539c24;background:#fff;color:#204b9d;border-color:#c6d8f0}
.tbPolygon [hidden]{display:none!important}
.tbPolygon .ps-scroll{display:block;outline-offset:-3px;overflow:auto;min-height:0;scrollbar-width:thin;scrollbar-color:#a3bbd8 transparent}
.tbPolygon .ps-panel{display:grid;align-items:stretch;gap:10px;min-width:0;padding:11px;grid-template-columns:minmax(0,1fr)}
.tbPolygon .ps-panel>select{width:100%}
.tbPolygon .ps-row{display:flex;flex-wrap:nowrap;gap:5px}
.tbPolygon .ps-row>*{flex:1;min-width:0}
.tbPolygon .ps-row button,.tbPolygon summary{font-size:12px;padding:7px 6px}
.tbPolygon .ps-row button{flex-basis:auto}
.tbPolygon .ps-row button:first-child:nth-last-child(2){flex:1}
.tbPolygon .ps-row button:first-child:nth-last-child(2)+button{flex:1}
.tbPolygon .ps-row button,.tbPolygon .ps-panel button{white-space:normal;overflow-wrap:normal}
.tbPolygon .ps-title button[aria-pressed=true]{color:#245580;background:#e5f2fc;border-color:#bad1e7}
.tbPolygon .ps-row select+button{flex:0 0 105px}
.tbPolygon .ps-panel label{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;font-size:12px;padding:0;color:var(--ps-muted);min-width:0}
.tbPolygon .ps-panel label input,.tbPolygon .ps-panel label select{width:100%}
.tbPolygon .ps-panel label input[type=color]{height:33px;cursor:pointer;padding:2px}
.tbPolygon .ps-panel .ps-check{display:flex;align-items:center;gap:7px;color:var(--ps-dark);cursor:pointer}
.tbPolygon .ps-panel .ps-check input{width:17px;height:17px;accent-color:var(--ps-accent);margin:0}
.tbPolygon .ps-swatches{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}
.tbPolygon .ps-swatches button{padding:0;aspect-ratio:1;border-radius:50%;border:1px solid #102b581a;box-shadow:inset 0 -2px 1px #102b5817}
.tbPolygon .ps-swatches [aria-pressed=true]{outline:2px solid #254e98;outline-offset:1px}
.tbPolygon .ps-swatches button:hover{transform:scale(1.16)}
.tbPolygon .ps-sep{border:0;border-top:1px solid #e0e9f4;margin:0;width:100%}
.tbPolygon .ps-section{font-size:13px;align-self:start;letter-spacing:0}
.tbPolygon details{font-size:12px}
.tbPolygon summary{cursor:pointer;padding-left:0}
.tbPolygon details[open]{display:grid;gap:7px}
.tbPolygon details[open]>*+*{margin-top:6px}
.tbPolygon .ps-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;gap:7px}
.tbPolygon .ps-card{flex-flow:column;gap:4px;text-align:center;border:1px solid #dce6f1;padding:6px;border-radius:13px}
.tbPolygon .ps-card .tb-design-thumb{background:transparent!important}
.tbPolygon .ps-card .ps-row{justify-content:center;margin-top:auto}
.tbPolygon .ps-card:hover,.tbPolygon .ps-card:focus-within{border-color:#98b6e1;background:#f5faff}
.tbPolygon .ps-card>div{width:100%;flex:1;min-width:0;display:flex;flex-flow:column;align-items:stretch;gap:4px}
.tbPolygon .ps-card strong{font-size:12px;overflow-wrap:anywhere}
.tbPolygon .ps-card small{font-size:11px}
.tbPolygon .ps-card button{padding:5px 3px;font-size:11px}
.tbPolygon .ps-card .ps-row{flex-wrap:wrap}
.tbPolygon .ps-card .ps-remove{flex:0 0 21px}
.tbPolygon .ps-warning{padding:8px 10px;color:#8c4a13;background:#fff2cc}
@media(max-width:940px){
 .tbPolygon header,.tbPolygon footer{padding:9px;gap:6px}
 .tbPolygon header h2{font-size:17px}
 .tbPolygon header h2::before{width:19px;height:22px}
 .tbPolygon .ps-row button{padding-inline:4px}
 .tbPolygon header button,.tbPolygon footer button,.tbPolygon footer select{padding:8px}
 .tbPolygon .ps-work{padding:7px;gap:6px;grid-template-columns:repeat(2,minmax(0,1fr)) 251px;height:clamp(300px,calc(96dvh - 112px),540px)}
 .tbPolygon .ps-view .ps-title{gap:3px;padding:6px;min-height:43px}
 .tbPolygon .ps-title button,.tbPolygon .ps-title select{padding:7px 5px}
 .tbPolygon .ps-title h3{font-size:14px}
 .tbPolygon .ps-detail{padding:7px;gap:4px}
 .tbPolygon .ps-detail div{gap:4px}
 .tbPolygon .ps-detail small{font-size:11px}
 .tbPolygon .ps-panel{gap:6px;padding:8px}
 .tbPolygon .ps-panel button,.tbPolygon .ps-panel select,.tbPolygon .ps-panel input{font-size:12px}
}
@media(max-width:757px){
 .tbPolygon .ps-work{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:clamp(340px,65dvh,490px) auto;height:auto}
 .tbPolygon aside{grid-column:1/-1}
 .tbPolygon .ps-scroll{overflow:visible}
 .tbPolygon .ps-panel{grid-template-columns:repeat(2,minmax(0,1fr));align-items:end}
 .tbPolygon .ps-panel>.ps-sep,.tbPolygon .ps-panel>.ps-list,.tbPolygon .ps-panel>.ps-warning,.tbPolygon .ps-panel>details{grid-column:1/-1}
 .tbPolygon .ps-list{grid-template-columns:repeat(2,minmax(0,1fr))}
 .tbPolygon header .ps-name{min-width:100px}
 .tbPolygon header h2::before{display:none}
 .tbPolygon header .ps-name span{display:none}
 .tbPolygon footer small{flex:1 0 100%}
 .tbPolygon footer select{max-width:55vw}
}
@media(max-width:540px){
 .tbPolygon .ps-work{grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(2,350px) auto}
 .tbPolygon .ps-panel{grid-template-columns:minmax(0,1fr)}
 .tbPolygon header h2{flex:1}
 .tbPolygon header .ps-name{order:4;flex:1 1 calc(100% - 76px)}
 .tbPolygon header button:last-child{order:5}
 .tbPolygon header .ps-name span{display:block}
 .tbPolygon header{position:static}
}
`;
