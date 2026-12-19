import { Vector3 } from 'three';
import { glyphHTML, onGlyphChange } from '../../input/glyphs.js';
import { HudLayout } from '../../ui/hud/layout.js';

const css = `
.glass-guide{position:absolute;inset:0;pointer-events:none;z-index:6;color:white;overflow:hidden;font:inherit}
.glass-guide [hidden],.glass-guide[hidden]{display:none}
.glass-guide .gp-badge,.glass-guide .gp-tip{position:absolute;box-sizing:border-box;font-weight:800;
 background:rgba(19,43,74,.95);border:2px solid #a5f4ff;border-radius:16px;box-shadow:0 3px 0 #1c305374,0 5px 18px #132a5040}
.glass-guide .gp-badge{left:0;top:0;min-width:102px;padding:6px 10px 7px;text-align:center;font-size:13px;line-height:1.15;white-space:nowrap}
.glass-guide .gp-badge[data-emphasis="auto"]{border-color:#ffc956;background:#fff4c5;color:#533b19}
.glass-guide .gp-badge[data-emphasis="chosen"]{border-color:white;background:#14645e;color:white}
.glass-guide .gp-key{display:flex;align-items:center;justify-content:center;gap:6px;line-height:1;margin-bottom:3px}
.glass-guide .gp-arrow{font-size:21px;line-height:1}
.glass-guide .gp-state{font-size:10px;text-transform:uppercase;letter-spacing:.06em}
.glass-guide .gp-tip{left:50%;bottom:var(--hz-pipeGuide,20px);transform:translateX(-50%);max-width:calc(100% - 24px);
 min-width:180px;text-align:center;padding:8px 16px 10px;font-size:15px;border-color:#fff8}
.glass-guide .gp-extra{font-size:13px;font-weight:700;margin-top:4px;color:#c6f7ff}
.glass-guide .gp-bar{height:4px;border-radius:4px;overflow:hidden;background:#082143;margin-top:6px}
.glass-guide .gp-bar i{display:block;width:100%;height:100%;background:#ffd261;transform-origin:0 50%}
.glass-guide .gp-lead{position:absolute;left:0;top:0;height:3px;transform-origin:0 50%;border-radius:4px;box-shadow:0 0 0 1px #1735597a}
.glass-guide .gp-lead:before{content:'';position:absolute;left:-5px;top:-4px;width:8px;height:8px;border-radius:50%;background:inherit;border:2px solid #163650}
@media (max-width:650px),(max-height:490px){
 .glass-guide .gp-badge{min-width:72px;font-size:11px;padding:4px 6px}
 .glass-guide .gp-tip{font-size:12px;padding:6px 8px;width:230px}
 .glass-guide .gp-extra{font-size:11px}
}
`;
const names = {mouth:'Dock', tube:'Straight', bend:'Elbow', rise:'Climb', shaft:'Shaft', drop:'Crest',
  fork:'Fork', cross:'Crossroads', boost:'Jet', coin:'Treasure', gate:'Shutter', snap:'Puffer', patrol:'Courier'};
const arrows = {left:'←', right:'→', up:'↑', down:'↓'};
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const point = new Vector3();

function title(s) {
  const n = s.next?.n;
  if (!n) return 'Open end';
  if (n.k === 'mouth' && n.t.mode === 'entrance') return 'Bounces back';
  if (n.k === 'coin' && !n.taken) return '+' + (n.t.value ?? 3) + ' coins';
  if (n.k === 'coin') return 'Straight';
  if (n.k === 'gate' && n.shut) return n.t.response === 'wait' ? 'Shut · Wait' : 'Shut · Bounce';
  if (n.k === 'snap') return n.shut ? '⚠ Puffer' : 'Puffer';
  return names[n.k];
}

function renderBadge(slot, b, g, centre, cam, width, height) {
  const {badge, lead, key, state, caption} = slot;
  const picked = b.socket === g.choice;
  const auto = !g.choice && b.socket === g.def;
  const status = picked ? 'chosen' : auto ? 'auto' : '';
  if (slot.keyName !== b.key) {
    key.innerHTML = '<span class="gp-arrow">' + arrows[b.key] + '</span>' + glyphHTML(b.key);
    slot.keyName = b.key;
  }
  if (badge.dataset.emphasis !== status) {
    badge.dataset.emphasis = status;
    state.textContent = picked ? 'Picked' : auto ? 'Auto' : '';
    lead.style.background = picked ? '#55ffca' : auto ? '#ffcd54' : '#bcf3ff';
  }
  const label = title(b.socket);
  if (caption.textContent !== label) caption.textContent = label;

  // Leave the junction and the approaching hazard visible. Leader dots stay
  // fixed on the true outlets even if two appear aligned in this camera.
  point.copy(b.socket.at).project(cam);
  const px = clamp((point.x + 1) * width / 2, 4, width - 4);
  const py = clamp((1 - point.y) * height / 2, 4, height - 4);
  const cx = clamp((centre.x + 1) * width / 2, width * .32, width * .68);
  const cy = clamp((1 - centre.y) * height / 2, height * .34, height * .62);
  const dx = clamp(Math.abs(px - cx) + 72, 138, width * .34);
  const dy = clamp(Math.abs(py - cy) + 49, 93, height * .28);
  const x = clamp(cx + b.x * dx, 68, width - 68);
  const y = clamp(cy - b.y * dy - (b.x ? 64 : 0), 76, height - 128);
  badge.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
  lead.style.width = Math.hypot(x - px, y - py) + 'px';
  lead.style.transform = 'translate(' + px + 'px,' + py + 'px) rotate(' + Math.atan2(y - py, x - px) + 'rad)';
}

export function makePipeGuide() {
  if (typeof document === 'undefined' || !document.body || document.__qaStub) return {hide(){},update(){},dispose(){}};
  const root = document.createElement('div');
  root.className = 'glass-guide';
  root.innerHTML = '<style>' + css + '</style><div class="gp-tip"><div class="gp-title"></div><div class="gp-extra"></div><div class="gp-bar"><i></i></div></div>';
  const text = root.querySelector('.gp-title'), extra = root.querySelector('.gp-extra');
  const bar = root.querySelector('.gp-bar'), fill = bar.firstChild;
  const slots = [];
  for (let i = 0; i < 3; i++) {
    const badge = document.createElement('div'), lead = document.createElement('div');
    badge.className = 'gp-badge'; lead.className = 'gp-lead';
    badge.innerHTML = '<div class="gp-key"></div><div class="gp-name"></div><div class="gp-state"></div>';
    root.prepend(lead); root.append(badge);
    slots.push({badge, lead, key:badge.children[0], caption:badge.children[1], state:badge.children[2]});
  }
  (document.getElementById('ui') || document.body).append(root);
  const unregister = HudLayout.register('bc', 'pipeGuide', '.glass-guide:not([hidden]) .gp-tip');
  let prevHint;
  const unsub = onGlyphChange(() => { for (const s of slots) s.keyName = null; prevHint = null; });
  const centre = new Vector3();
  return {
    hide() { root.hidden = true; },
    update(r, cam) {
      root.hidden = false;
      const g = r.guide;
      if (g) centre.copy(g.n.center).project(cam);
      for (const [i, slot] of slots.entries()) {
        const b = g?.buttons?.[i];
        slot.badge.hidden = slot.lead.hidden = !b;
        if (b) renderBadge(slot, b, g, centre, cam, innerWidth, innerHeight);
      }
      let msg, hint = '', fraction = null;
      if (r.n.rate === 0) {
        const delay = r.n.e.makerClock?.delay;
        msg = delay > 0 ? 'Starts in ' + delay.toFixed(1) + ' s' : 'Waiting for the pipe';
      } else if (g) {
        msg = !g.exits.length ? 'No exits · Turning back' : r.parked ? 'Sheltered in the bell' :
          g.choice ? 'Route selected' : 'Choose a route';
        if (g.n.t.pocket) hint = r.traffic ? 'Waiting for the courier' : r.parked ? 'Release to travel' : 'Hold ' + glyphHTML('jump') + ' to shelter';
        const wait = g.n.t.wait ?? .55;
        if (!g.choice && !r.parked && wait && g.n === r.n) fraction = 1 - r.wait / wait;
      } else if (r.gateWait) {
        msg = 'Shutter opens in ' + (Math.ceil(r.n.until * 10) / 10).toFixed(1) + ' s';
        fraction = r.n.until * r.n.rate / ((r.n.t.period || 3) * (r.n.t.active ?? .45));
      } else msg = 'Revisiting a section';
      if (r.returnable) hint += (hint ? ' · ' : '') + glyphHTML('action') + ' Return to dock';
      if (text.textContent !== msg) text.textContent = msg;
      if (hint !== prevHint) { extra.innerHTML = hint; extra.hidden = !hint; prevHint = hint; }
      bar.hidden = fraction === null;
      if (fraction !== null) fill.style.transform = 'scaleX(' + clamp(fraction, 0, 1) + ')';
    },
    dispose() { unregister(); unsub(); root.remove(); },
  };
}
