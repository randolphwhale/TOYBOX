// W3-08 RPG UI styles (HUD widgets + the RPG book). Injected once by ensureRpgCss().
export const CSS = `
.rpg-hud{position:fixed;inset:0;pointer-events:none;z-index:12;font-family:var(--font,system-ui,sans-serif);color:#fff;--rk:#20263a}
.rpg-card{position:fixed;left:var(--hz-edge,16px);top:var(--hz-rpg,78px);display:flex;gap:8px;align-items:center;background:#1c2236d9;border:3px solid #39415e;border-radius:16px;padding:6px 10px 7px 6px;box-shadow:0 4px 0 #0006;min-width:228px;transition:top .25s ease}
.rpg-lv{width:44px;height:44px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe27a,#f0a020 70%);border:3px solid #7a4a00;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#3a2200;font-weight:900;line-height:1;box-shadow:inset 0 -3px 0 #c07800;flex:none;position:relative}
.rpg-lv small{font-size:9px;letter-spacing:.08em}.rpg-lv b{font-size:19px}
.rpg-lv.pop{animation:rpgpop .6s cubic-bezier(.2,1.8,.4,1)}
.rpg-lv i{position:absolute;right:-6px;top:-6px;min-width:18px;height:18px;border-radius:9px;background:#ff4d6a;border:2px solid #fff;color:#fff;font-size:11px;font-style:normal;font-weight:900;display:none;align-items:center;justify-content:center;padding:0 3px;animation:rpgpulse 1.2s infinite}
.rpg-lv i.on{display:flex}
.rpg-bars{flex:1;display:flex;flex-direction:column;gap:4px;min-width:150px}
.rpg-hp{position:relative;height:16px;border-radius:8px;background:#0b0f1a;overflow:hidden;border:2px solid #0b0f1a}
.rpg-hp .f{position:absolute;inset:0;background:linear-gradient(180deg,#ff7a7a,#e83a4a);transform-origin:left;transition:transform .15s}
.rpg-hp .t{position:absolute;inset:0;background:#ffe0a0;transform-origin:left;transition:transform .5s .25s}
.rpg-hp.low .f{animation:rpglow .6s infinite alternate}
.rpg-hp span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;text-shadow:0 1px 0 #000a;letter-spacing:.03em}
.rpg-xp{position:relative;height:7px;border-radius:4px;background:#0b0f1a;overflow:hidden}
.rpg-xp .f{position:absolute;inset:0;background:linear-gradient(90deg,#4dc8ff,#8f7bff);transform-origin:left;transition:transform .35s}
.rpg-row{display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:800;color:#c8d0ea;min-height:14px}
.rpg-row .kh{margin-left:auto;display:flex;align-items:center;gap:3px;opacity:.9}
.rpg-row .kh kbd,.rpg-book kbd{font-family:inherit}
.rpg-buffs{display:flex;gap:3px}
.rpg-buffs span{display:flex;align-items:center;gap:1px;background:#ffffff18;border-radius:6px;padding:0 3px 0 1px;font-size:9.5px}
.rpg-quest{position:fixed;right:var(--hz-edge,16px);top:var(--hz-rpgq,210px);width:250px;background:#1c2236d9;border:3px solid #39415e;border-radius:14px;padding:7px 10px 8px;box-shadow:0 4px 0 #0006;transition:top .25s ease,opacity .3s}
.rpg-quest.hide{opacity:0}
.rpg-quest h4{margin:0;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#ffd23f;display:flex;align-items:center;gap:5px}
.rpg-quest p{margin:3px 0 0;font-size:13px;font-weight:800;line-height:1.25}
.rpg-quest p b{color:#9fe6ff}
.rpg-quest .pr{display:flex;align-items:center;gap:6px;margin-top:4px;font-size:11px;color:#c8d0ea;font-weight:800}
.rpg-quest .pr .bar{flex:1;height:6px;border-radius:3px;background:#0b0f1a;overflow:hidden}.rpg-quest .pr .bar i{display:block;height:100%;background:#5fd35f}
.rpg-quest .arr{width:22px;height:22px;transition:transform .1s linear}
.rpg-quest.flash{animation:rpgflash .7s}
.rpg-feed{position:fixed;left:var(--hz-edge,16px);bottom:var(--hz-rpgfeed,150px);display:flex;flex-direction:column-reverse;gap:3px;align-items:flex-start}
.rpg-feed div{background:#1c2236cc;border-radius:9px;padding:3px 9px;font-size:12.5px;font-weight:900;text-shadow:0 1px 0 #000a;animation:rpgin .3s cubic-bezier(.2,1.5,.4,1);transition:opacity .4s,transform .4s}
.rpg-feed div.out{opacity:0;transform:translateX(-20px)}
.rpg-banner{position:fixed;left:50%;top:20%;transform:translateX(-50%);text-align:center;pointer-events:none;opacity:0}
.rpg-banner.on{animation:rpgban 2.8s cubic-bezier(.2,1.2,.4,1) forwards}
.rpg-banner b{display:block;font-size:44px;font-weight:900;letter-spacing:.02em;color:#ffd23f;-webkit-text-stroke:2px #5a3a00;text-shadow:0 5px 0 #5a3a00,0 8px 18px #0008}
.rpg-banner.k-done b,.rpg-banner.k-quest b{color:#7dff9a;-webkit-text-stroke-color:#0a4a1a;text-shadow:0 5px 0 #0a4a1a,0 8px 18px #0008}
.rpg-banner.k-party b{color:#ff9ad8;-webkit-text-stroke-color:#5a0a3a;text-shadow:0 5px 0 #5a0a3a,0 8px 18px #0008}
.rpg-banner.k-loot b{color:#c89bff;-webkit-text-stroke-color:#3a0a6a;text-shadow:0 5px 0 #3a0a6a,0 8px 18px #0008;font-size:34px}
.rpg-banner span{display:inline-block;margin-top:6px;background:#1c2236e6;border-radius:12px;padding:5px 14px;font-size:14px;font-weight:800;max-width:640px}
.rpg-nums{position:fixed;inset:0;overflow:hidden}
.rpg-num{position:absolute;left:0;top:0;font-weight:900;font-size:22px;white-space:nowrap;color:#fff;-webkit-text-stroke:1.5px #2a1a10;text-shadow:0 3px 0 #2a1a10;will-change:transform,opacity}
.rpg-num.crit{color:#ffd23f;font-size:30px}.rpg-num.crit::after{content:'!';}
.rpg-num.hurt{color:#ff6a6a;font-size:24px}.rpg-num.heal{color:#7dff9a}.rpg-num.comp{color:#ffb0e0;font-size:18px}
.rpg-num.dodge,.rpg-num.guard,.rpg-num.resist{color:#9fe6ff;font-size:17px}
.rpg-badges{position:fixed;inset:0;overflow:hidden}
.rpg-badge{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;transform-origin:50% 100%}
.rpg-badge .lv{font-size:11px;font-weight:900;background:#1c2236e0;border:2px solid #39415e;border-radius:8px;padding:0 5px;display:flex;align-items:center;gap:2px;white-space:nowrap}
.rpg-badge.elite .lv{border-color:#ffc61a;color:#ffe27a}.rpg-badge.boss .lv{border-color:#ff5a5a;color:#ffb0b0}
.rpg-badge.danger .lv{background:#7a1020e6;border-color:#ff5a5a}
.rpg-badge .hb{width:44px;height:5px;border-radius:3px;background:#0b0f1acc;overflow:hidden}.rpg-badge .hb i{display:block;height:100%;background:#ff5a5a}
.rpg-badge .hb.full{display:none}
.rpg-mini{position:fixed;right:var(--hz-edge,16px);bottom:var(--hz-rpgmini,140px);width:150px;height:150px;border-radius:50%;overflow:hidden;border:4px solid #39415e;box-shadow:0 4px 0 #0006;background:#1c2236}
@keyframes rpgpop{0%{transform:scale(1)}40%{transform:scale(1.45)}100%{transform:scale(1)}}
@keyframes rpgpulse{50%{transform:scale(1.18)}}
@keyframes rpglow{to{filter:brightness(1.6)}}
@keyframes rpgin{from{opacity:0;transform:translateX(-24px)}}
@keyframes rpgflash{30%{border-color:#7dff9a;transform:scale(1.04)}}
@keyframes rpgban{0%{opacity:0;transform:translate(-50%,20px) scale(.7)}12%{opacity:1;transform:translate(-50%,0) scale(1.06)}20%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
/* ---------------- the book */
.rpg-book-back{position:fixed;inset:0;background:#0b1020a8;display:flex;align-items:center;justify-content:center;z-index:60;pointer-events:auto;font-family:var(--font,system-ui,sans-serif);animation:rpgfade .18s}
.rpg-book{width:min(980px,96vw);height:min(640px,92vh);background:#fdf8ec;border-radius:24px;border:4px solid #2a2f45;box-shadow:0 10px 0 #0007,0 20px 60px #0008;display:flex;flex-direction:column;color:#2a2f45;overflow:hidden;animation:rpgbook .28s cubic-bezier(.2,1.4,.4,1)}
.rpg-book header{display:flex;align-items:center;gap:6px;padding:10px 12px 8px;background:#2a2f45;color:#fff}
.rpg-book header .tabs{display:flex;gap:5px;flex:1;flex-wrap:wrap}
.rpg-book header .tabs button{border:0;border-radius:12px;background:#3d4462;color:#dfe4f5;font:inherit;font-weight:900;font-size:13.5px;padding:7px 12px 6px;display:flex;align-items:center;gap:6px;cursor:pointer;box-shadow:0 3px 0 #161a28}
.rpg-book header .tabs button.on{background:#ffd23f;color:#3a2a00;box-shadow:0 3px 0 #a87a10}
.rpg-book header .tabs button .n{background:#b43442;color:#fff;border-radius:8px;font-size:10.5px;padding:0 5px}
.rpg-book header .x{border:0;background:#3d4462;color:#fff;width:34px;height:34px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center}
.rpg-book .pane{flex:1;overflow:auto;padding:14px 16px;display:flex;gap:14px;min-height:0}
.rpg-book .col{display:flex;flex-direction:column;gap:8px;min-width:0}
.rpg-book .grow{flex:1}
.rpg-book h3{margin:0 0 2px;font-size:13px;text-transform:uppercase;letter-spacing:.09em;color:#7a6a4a;display:flex;align-items:center;gap:6px}
.rpg-book .card{background:#fff;border-radius:16px;padding:10px 12px;box-shadow:0 3px 0 #e6dcc4}
.rpg-book footer{display:flex;align-items:center;gap:10px;padding:7px 14px;background:#f2ead6;font-size:12px;font-weight:800;color:#6a5a3a}
.rpg-book footer .tb-hintbar{display:flex;gap:10px;flex-wrap:wrap}
.rpg-book button.b{border:0;border-radius:11px;background:#295bc4;color:#fff;font:inherit;font-weight:900;font-size:13px;padding:7px 12px;cursor:pointer;box-shadow:0 3px 0 #2a5ab0;display:inline-flex;align-items:center;gap:5px}
.rpg-book button.b.g{background:#197443;box-shadow:0 3px 0 #1f7a3a}.rpg-book button.b.r{background:#b43442;box-shadow:0 3px 0 #a02a34}.rpg-book button.b.s{background:#e6dcc4;color:#4a3a1a;box-shadow:0 3px 0 #c4b48e}
.rpg-book button.b:disabled{opacity:.45;cursor:default}
.rpg-book .who{display:flex;align-items:center;gap:12px}
.rpg-book .who .lvbig{width:64px;height:64px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe27a,#f0a020 70%);border:4px solid #7a4a00;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#3a2200;font-weight:900;line-height:1}
.rpg-book .who .lvbig b{font-size:26px}.rpg-book .who .lvbig small{font-size:10px}
.rpg-book .who h2{margin:0;font-size:22px}
.rpg-book .xpbar{height:10px;border-radius:5px;background:#e6dcc4;overflow:hidden;margin-top:4px}.rpg-book .xpbar i{display:block;height:100%;background:linear-gradient(90deg,#4dc8ff,#8f7bff)}
.rpg-book .stat{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:12px}
.rpg-book .stat:hover,.rpg-book .stat:has(.tb-navfocus){background:#f6efdc}
.rpg-book .stat .nm{font-weight:900;width:58px;overflow-wrap:anywhere}
.rpg-book .stat .v{font-weight:900;font-size:18px;width:34px;text-align:right}
.rpg-book .stat .tip{flex:1;font-size:12px;color:#6a6a7a;line-height:1.2}
.rpg-book .stat button{border:0;background:none;padding:0;cursor:pointer;line-height:0;border-radius:50%}
.rpg-book .stat button:disabled{opacity:.25;cursor:default}
.rpg-book .derived{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px 10px;font-size:12.5px}
.rpg-book .derived div{display:flex;justify-content:space-between;border-bottom:1px dashed #e6dcc4;padding:2px 0}.rpg-book .derived b{font-weight:900}
.rpg-book .slots{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.rpg-book .slot{border:0;border-radius:14px;background:#f6efdc;text-align:left;padding:7px 9px;font:inherit;cursor:pointer;display:flex;gap:8px;align-items:center;min-height:52px;box-shadow:0 3px 0 #e6dcc4;color:inherit}
.rpg-book .slot.sel{outline:3px solid #ffd23f}
.rpg-book .slot small{display:block;font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:#8a7a5a;font-weight:900}
.rpg-book .slot b{display:block;font-size:13px;line-height:1.15}
.rpg-book .slot em{display:block;font-style:normal;font-size:11px;color:#5a6a7a}
.rpg-book .list{display:flex;flex-direction:column;gap:5px}
.rpg-book .item{border:0;border-radius:12px;background:#fff;text-align:left;padding:6px 9px;font:inherit;cursor:pointer;display:flex;gap:8px;align-items:center;box-shadow:0 2px 0 #e6dcc4;color:inherit;width:100%}
.rpg-book .item.sel{background:#fff3c4;box-shadow:0 2px 0 #e8c860}
.rpg-book .item .c{margin-left:auto;font-weight:900;font-size:13px;color:#6a5a3a}
.rpg-book .item b{font-size:13.5px}.rpg-book .item em{font-style:normal;font-size:11px;color:#6a6a7a;display:block}
.rpg-book .rar{display:inline-block;width:9px;height:9px;border-radius:50%;border:1.5px solid #0003;flex:none}
.rpg-book .detail{font-size:13px;line-height:1.35}
.rpg-book .detail h4{margin:0 0 4px;font-size:17px;display:flex;align-items:center;gap:6px}
.rpg-book .chips{display:flex;gap:4px;flex-wrap:wrap}.rpg-book .chips button{border:0;border-radius:10px;background:#efe6d0;font:inherit;font-weight:800;font-size:12px;padding:4px 9px;cursor:pointer;color:#4a3a1a}.rpg-book .chips button.on{background:#2a2f45;color:#fff}
.rpg-book .tree{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;flex:1}
.rpg-book .branch{display:flex;flex-direction:column-reverse;gap:7px;background:#f6efdc;border-radius:16px;padding:9px}
.rpg-book .branch h5{margin:0;text-align:center;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#7a6a4a}
.rpg-book .node{border:0;border-radius:14px;background:#fff;padding:7px 9px;text-align:left;font:inherit;cursor:pointer;box-shadow:0 3px 0 #e0d4b8;color:inherit;position:relative;min-height:64px}
.rpg-book .node b{display:flex;align-items:center;gap:5px;font-size:13px}.rpg-book .node p{margin:2px 0 0;font-size:11.5px;line-height:1.25;color:#5a5a6a}
.rpg-book .node .cost{position:absolute;right:7px;top:6px;font-size:10.5px;font-weight:900;background:#2a2f45;color:#fff;border-radius:8px;padding:0 6px}
.rpg-book .node.have{background:#d8f8de;box-shadow:0 3px 0 #8ad89a}.rpg-book .node.have .cost{background:#197443}
.rpg-book .node.can{outline:3px dashed #ffb020}
.rpg-book .node.locked{opacity:.62}
.rpg-book .node.cap{background:linear-gradient(160deg,#fff,#fff3c4)}
.rpg-book .qstep{display:flex;gap:7px;align-items:flex-start;font-size:13.5px;padding:4px 0}
.rpg-book .qstep.answered{color:#13633f;font-weight:800}.rpg-book .qstep.done{color:#48624e;text-decoration:line-through}.rpg-book .qstep.cur{font-weight:900}
.rpg-book .qstep b{color:#1e55bc}.rpg-book .detail,.rpg-book .item{overflow-wrap:anywhere}.rpg-book .qstep span{min-width:0}
.rpg-book .mapwrap{position:relative;flex:1;border-radius:16px;overflow:hidden;background:#1c2236;min-height:300px;cursor:grab}
.rpg-book .mapwrap canvas{position:absolute;inset:0;width:100%;height:100%}
.rpg-book .legend{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800}
.rpg-book .legend span{display:flex;align-items:center;gap:6px}
.rpg-book .party{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(315px,100%),1fr));gap:10px}
.rpg-book .pal .grow{min-width:0;overflow-wrap:anywhere}
.rpg-book .xpRates{color:#575e79;font-weight:650;font-size:12px;margin:4px 0;line-height:1.45}
.rpg-book .practice{background:#eef5fb;border-radius:14px;padding:9px;margin:8px 0;font-size:13px}
.rpg-book .practice button{display:block;width:100%;background:white;color:#314568;border:1px solid #b9cfe8;text-align:left;border-radius:9px;padding:6px 8px;font:600 12px/1.35 var(--font,system-ui);margin-top:6px;cursor:pointer}
.rpg-book .practice button[aria-pressed=true]{background:#305db7;border-color:#223882;color:#fff}
.rpg-book .practice button[aria-pressed=true] b:before{content:'✓ '}
.rpg-book .practice button:hover{border-color:#305db7}
@media(max-width:740px){.rpg-book .pal .av{display:none!important}.rpg-book .pane:has(.who){flex-direction:column}.rpg-book .pane:has(.who)>.col{width:100%!important;flex:none}}
.rpg-book .pal{display:flex;gap:10px;align-items:flex-start}
.rpg-book .pal .av{width:56px;height:56px;border-radius:16px;display:flex;align-items:center;justify-content:center;flex:none}
.rpg-book .hearts{color:#ff5a8a;letter-spacing:2px}
.rpg-book .empty{color:#8a7a5a;font-weight:800;text-align:center;padding:30px 10px;line-height:1.5}
.rpg-book .bad{color:#c0303a;font-weight:800;font-size:12px}
@keyframes rpgfade{from{opacity:0}}
@keyframes rpgbook{from{transform:scale(.9) translateY(20px);opacity:0}}
@media (max-height:700px){.rpg-banner b{font-size:34px}.rpg-book .node{min-height:54px}}
`;
export function ensureRpgCss(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.head || doc.getElementById('rpg-css')) return;
  const s = doc.createElement('style'); s.id = 'rpg-css'; s.textContent = CSS; doc.head.appendChild(s);
}
