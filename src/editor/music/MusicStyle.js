const pip=encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<g stroke="#1b3157" stroke-width="2" stroke-linejoin="round">
<path fill="#ffc56b" d="M5 15a11 11 0 1 0 22 0Z"/>
<path fill="#13b8aa" d="M4 16q1-12 12-12t12 12Z"/>
<rect x="3" y="12" width="26" height="6" rx="3" fill="#60e2cd"/>
<circle fill="#ffe171" cx="17" cy="4" r="3"/>
<path fill="none" stroke-linecap="round" d="M12 21v2m8-2v2"/>
</g></svg>`);
export const styles = `
#music-room {position:fixed; inset:0; z-index:100000; background:linear-gradient(180deg,#1427402b,#1e194280); display:grid; place-items:end center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr); padding:12px; font:700 13px var(--font,sans-serif); color:#202c4c; pointer-events:auto}
#music-room * {box-sizing:border-box}
#music-room .sheet {width:min(1190px,100%); min-width:0; max-height:100%; display:flex; flex-direction:column; overflow:hidden; background:#f6f7fc; border:3px solid #fff; border-radius:22px; box-shadow:0 12px 50px #0a183a60}
#music-room .bar {display:flex; gap:7px; flex-wrap:wrap; align-items:center}
#music-room header {background:linear-gradient(105deg,#1d3157,#334383 68%,#325174); color:white; padding:10px 14px}
#music-room strong {font-size:18px; margin-right:4px}
#music-room button,#music-room input,#music-room select {font:inherit; color:#263961; background:white; border:1px solid #cfd8f0; padding:6px 10px; border-radius:9px; max-width:100%; min-width:0}
#music-room button {cursor:pointer; box-shadow:0 2px 0 #0d1b4621}
#music-room button:disabled {opacity:.55;cursor:default}
#music-room button:hover:not(:disabled),#music-room :focus-visible {outline:2px solid #6b92ff; outline-offset:1px}
#music-room button.primary {background:#9af3cc;border-color:#9af3cc;color:#094f49}
#music-room button.on {background:#4358c5;color:white;border-color:#4358c5}
#music-room .body {overflow:auto; overscroll-behavior:contain; padding:12px 15px; min-height:0}
#music-room label {display:inline-flex; align-items:center;gap:5px; color:#516186;font-size:12px}
#music-room .filler {flex:1}
#music-room .order {margin-top:10px}
#music-room .order .clip {min-width:38px}
#music-room .order .clip.live {outline:3px solid #ffb626}
#music-room .lanes {margin:12px 0; padding:10px; background:#e5eafb; border-radius:14px}
#music-room .lanes button.lane-label {border-left:6px solid var(--paint)}
#music-room .scroll {overflow:auto; overscroll-behavior:contain; margin:10px 0; padding:4px; border-radius:14px; background:#d9e2f6}
#music-room .roll {display:grid; gap:3px;touch-action:none;user-select:none;grid-template-columns:72px repeat(var(--n),minmax(0,1fr));min-width:var(--w)}
#music-room .roll button {padding:0;min-height:var(--height);border:0;box-shadow:none;border-radius:6px;font-size:11px;background:#f7faff}
#music-room .roll button.beat {background:#eaf0ff;box-shadow:inset 2px 0 0 #bacbef}
#music-room .roll button.mid {box-shadow:inset 3px 0 0 #768ad3}
#music-room .roll button.tail {background:color-mix(in srgb,var(--paint) 45%,white)}
#music-room .roll button.dot {background:var(--paint);color:white;box-shadow:inset 0 -3px 0 #1b1b6833; font-size:14px}
#music-room .roll button.live {outline:2px solid #ffb626;outline-offset:-1px}
#music-room .roll button.cursor {box-shadow:inset 0 0 0 2px #132045}
#music-room .roll button.key {background:#243963;color:white;position:sticky;left:0;z-index:1}
#music-room .roll button.black {background:#101936}
#music-room .ruler {text-align:center;font-size:11px;line-height:19px;color:#43578b}
#music-room .ruler.live {background:#ffc557;border-radius:6px}
#music-room .mix {border-top:1px solid #d0d9ed; margin-top:11px; padding-top:10px}
#music-room .studio{padding:10px;background:#e5eafb;border-radius:13px;margin:7px 0}
#music-room .studio .bar+.bar{margin-top:6px}
#music-room .curve{display:flex;align-items:end;gap:2px;padding:8px 0;overflow:auto}
#music-room .curve button{padding:0;flex:1;min-width:19px;font-size:10px}
#music-room .mix {margin-bottom:8px}
#music-room .hint {color:#485a80;font-size:12px;line-height:1.5;margin:9px 0 0}
#music-room .studio{overflow-wrap:anywhere}
#music-room .studio .readout{max-height:175px;overflow:auto;display:flex;flex-direction:column;gap:6px;padding:4px}
#music-room .studio .readout button{text-align:left;white-space:normal;overflow-wrap:anywhere;flex-shrink:0}
#music-room .sheet>header{flex:none}
#music-room .clip{flex-shrink:0}
#music-room .bar button{white-space:normal;overflow-wrap:anywhere}
#music-room .bar label{max-width:100%}
#music-room .bar select{max-width:min(100%,360px)}
#music-room .studio input[type=text]{width:min(320px,90%)}
#music-room .pending{margin-top:8px;border:1px solid #adbae6;padding:8px;background:#fff;border-radius:10px}
#music-room output {font-variant-numeric:tabular-nums}
@media (max-height:660px){#music-room {padding:4px} #music-room .body{padding:8px} #music-room .lanes{margin:6px 0;padding:5px} #music-room .roll button{min-height:21px}}
#music-room .sheet{border-width:2px}
#music-room header{min-height:52px;gap:6px}
#music-room header button{border:none}
#music-room header output{display:inline-flex;min-width:78px;justify-content:center;color:#ffeca9}
#music-room header .position{display:flex;align-items:center;gap:6px}
#music-room .transport{display:flex;gap:5px;align-items:center}
#music-room .transport button{padding:7px 10px}
#music-room .primary{font-weight:850}
#music-room .record.on{background:#b5234e;border-color:#b5234e}
#music-room .transport .running{background:#ffda65;color:#222e50}
#music-room .meter{width:46px;min-width:18px;height:8px;border-radius:4px;background:#0d1e3e;overflow:hidden}
#music-room .meter i{display:block;width:0%;height:100%;background:#8ff4c4}
#music-room .meter i.hot{background:#ffac7d}
#music-room .bar code{font-size:11px;color:#526284}
#music-room .order{margin-top:7px}
#music-room .order .clip{min-width:34px}
#music-room .order .clip.repeating{border-bottom:3px solid #20b59a}
#music-room .order .clip.live{outline-offset:1px}
#music-room .lanes{gap:6px;background:#e3e8f7;padding:7px;margin:8px 0;border-radius:12px}
#music-room .lanes .lane-label{display:flex;gap:7px;align-items:center;max-width:100%}
#music-room .lane-label span{display:block;text-align:left}
#music-room .lane-label small{display:block;font-size:10px;opacity:.85;margin-top:2px}
#music-room .lanes button.lane-label.on{background:var(--paint);border-color:var(--paint)}
#music-room .lane-label svg{width:26px;height:20px;flex:none}
#music-room .scroll{margin:8px 0;border:1px solid #cbd6eb;background:#dce4f4}
#music-room .roll{gap:2px}
#music-room .roll button{position:relative;overflow:visible;line-height:1.1}
#music-room .roll .ruler{background:transparent;line-height:22px;color:#475b83;min-height:23px;white-space:nowrap;font-size:10px}
#music-room .roll .ruler.cue{color:#aa2f5d}
#music-room .roll .ruler.solid{background:#87e8c5;color:#163951}
#music-room .roll .ruler.ghost{outline:1px dashed #778fbb;outline-offset:-1px}
#music-room .roll .ruler.live{background:#ffd662;color:#142343}
#music-room .roll .ruler.live::before{content:'';position:absolute;bottom:0;left:50%;width:23px;height:23px;transform:translateX(-50%);background:url("data:image/svg+xml,${pip}") center/contain no-repeat}
#music-room .roll .ruler.live{color:transparent}
#music-room .roll button.accidental:not(.dot):not(.tail){background:#cad2e4}
#music-room .roll button.dot::before{content:'';position:absolute;bottom:3px;left:8%;height:2px;width:min(84%,var(--velocity));background:#ffffffa3;border-radius:6px}
#music-room .roll button.stamp{background:radial-gradient(circle at 50% 47%,white 0 4px,transparent 4.8px),var(--paint)}
#music-room .roll button.delayed{background:radial-gradient(circle at 50% 47%,transparent 0 3.6px,white 4px 5px,transparent 5.6px),linear-gradient(90deg,transparent 50%,white 50%) center 47%/9px 9px no-repeat,var(--paint)}
#music-room .roll button.tie::after{content:'›';position:absolute;right:2px;top:0;color:white}
#music-room .roll button.live{outline-offset:-2px;outline-width:2px}
#music-room .roll button.cursor{outline:2px solid #12234d;outline-offset:-2px;box-shadow:inset 0 0 0 3px #fff8db}
#music-room .roll button:focus-visible{outline:3px solid #fa9704;outline-offset:-2px;z-index:2}
#music-room .roll .pattern{font-size:10px;letter-spacing:.3px}
#music-room .roll button.key{position:sticky;top:auto;left:0;z-index:3}
#music-room .roll button.key:focus-visible{outline-color:#ffe18c}
#music-room .mix{margin:7px 0;padding-top:7px}
#music-room .fader{display:flex;align-items:center;gap:3px;max-width:100%}
#music-room .fader input[type=range]{width:90px;padding:0;margin:0;accent-color:#4b60bb;cursor:ew-resize}
#music-room .meter.lane-meter{background:#243963;min-width:66px}
#music-room .summary{min-height:22px;font-size:12px;color:#35496e}
#music-room .summary .layer-status{font-weight:800;color:#11634c}
#music-room .summary .layer-status.busy{color:#9f2e40}
#music-room .summary .layer-status:empty{display:none}
#music-room .summary .read-position{color:#9c3b5d}
#music-room .summary .summary-notes{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#music-room .summary .summary-notes button{padding:3px 8px}
#music-room .panels{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin:8px 0;padding-top:8px;border-top:1px solid #ced7ed}
#music-room .panels button{font-size:12px;padding:6px 8px}
#music-room .studio{background:#e8ecf8;border:1px solid #d1dcf1}
#music-room .studio h3{font-size:14px;margin:4px 0 8px}
#music-room .studio h4{margin:10px 0 5px;color:#344a78}
#music-room .studio .readout button{line-height:1.3}
#music-room .studio .bar input[type=range]{width:min(135px,100%);padding:0}
#music-room .studio .bar label{flex-wrap:wrap}
#music-room .error{padding:6px 12px;background:#fff3cc;color:#7a3d13;white-space:normal;overflow-wrap:anywhere;font-weight:800}
#music-room .error:empty{display:none}
#music-room .sheet>.error{max-height:76px;overflow:auto;flex-shrink:0}
#music-room .clock-choice{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:9px}
#music-room .clock-choice .impact{color:#873955;line-height:1.4}
#music-room .guide-steps{display:flex;gap:2px;margin:8px 0;overflow:auto}
#music-room .guide-steps span{display:block;flex:1;background:white;color:#627292;border-radius:4px;text-align:center;line-height:24px}
#music-room .guide-steps .bell{color:#663f1d;background:#ffe592}
#music-room .roll .ruler.bell{box-shadow:inset 0 -4px #ffa916}
#music-room .guide-steps .on{background:#87e8c5;color:#12425a}
#music-room .watch{padding:6px 10px;border-radius:8px;background:#fff3ce;color:#644414}
#music-room .answers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:9px}
#music-room .answer{background:white;border-radius:10px;padding:9px;min-width:0;box-shadow:0 1px 3px #18396217}
#music-room .phrase{position:relative;height:52px;border-radius:6px;margin:7px 0;background:repeating-linear-gradient(to right,#f0f5fb 0 23%,#dae3f2 23% 25%)}
#music-room .phrase i{position:absolute;display:block;height:5px;border-radius:4px;background:var(--paint,#5367d6)}
#music-room .phrase i.guide{border:1px dashed #2a4e9b;background:#c6d2ff}
#music-room .link-count{font-size:11px;color:#3e537c}
#music-room .roomy{padding:8px 0}
#music-room .hint code{font-size:11px}
#music-room .sheet.full{height:100%}
#music-room .count-in{font-size:11px}
#music-room .help{font-size:11px;line-height:1.55}
#music-room .music-map output{display:block;background:#f8fbff;color:#324769;padding:9px;border-radius:8px;line-height:1.45}
#music-room .music-map .map-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(210px,24%);gap:10px;align-items:start}
#music-room .music-map .map-report{min-width:0;margin-top:10px;overflow-wrap:anywhere}
#music-room .music-map .map-source{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
#music-room .music-map canvas:focus-visible{outline-color:#2141a2;outline-offset:2px}
@media(max-width:970px){
  #music-room .music-map .map-layout{grid-template-columns:minmax(0,1fr);gap:0}
  #music-room .music-map .map-report{margin-top:0}
}
@media(prefers-reduced-motion:no-preference){
  @keyframes toy-note{0%{transform:translateY(0)}36%{transform:translateY(-2px)}100%{transform:translateY(0)}}
  #music-room .motion .roll button.dot.live{animation:toy-note .17s ease-out}
}
@media(max-height:690px){
  #music-room .bar{gap:5px}
  #music-room .body{padding:8px 10px}
  #music-room .roll button:not(.ruler){min-height:23px}
  #music-room .roll .ruler{min-height:19px;line-height:18px}
  #music-room .order{margin-top:6px}
  #music-room header{padding:8px 10px}
}
@media(max-width:885px){
  #music-room .bar select{max-width:min(240px,100%)}
  #music-room strong{font-size:16px}
  #music-room .meter{display:none}
  #music-room button,#music-room input,#music-room select{padding:6px 7px}
  #music-room header .filler{display:none}
  #music-room header{justify-content:space-between;gap:4px}
  #music-room header .position{font-size:12px}
}
@media(max-width:650px){
  #music-room{padding:3px}
  #music-room .body{padding:8px}
  #music-room .sheet{border-radius:15px}
  #music-room .answers{grid-template-columns:1fr}
  #music-room header{padding:6px;gap:4px}
  #music-room header strong{display:none}
  #music-room header button{font-size:12px}
  #music-room .transport button{padding:6px}
  #music-room header .transport{width:100%;justify-content:space-between}
  #music-room label{flex-wrap:wrap;font-size:12px}
  #music-room .bar select{max-width:min(200px,100%)}
  #music-room .lanes .lane-label svg{display:none}
  #music-room .bar code{display:none}
}
@media(max-width:360px){
  #music-room header .position{font-size:10px;min-width:56px}
  #music-room header output{min-width:54px}
}
`;
