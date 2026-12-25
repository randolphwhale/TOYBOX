// HUD layout (V2-10 HUD shell; first written W4-editor). One place decides where every play-mode widget sits, so widgets from
// many streams (core HUD, rules, spells, weapon, race2, match, cutscene/wave, quest log, dialogue, and system overlays such
// as the tide/weather meters, the champ hype bar or sticker toasts) never overlap.
//
// Regions (px from the viewport edge; laptop target 1024x640 .. 1920x1080):
//   tl  top-left status       hearts + counters (+ lives, rule counters), token progress, mount card, race item + standings
//   tc  top-centre stack      level timer, rule countdowns, race / match / scorecard panels, boss bar, wave / party pills,
//                             knack badge, then toasts (toasts never push the stack)
//   tr  top-right column      powerups, objective tracker, style meter, quest log, sticker toasts
//   c   centre                reticle, callouts (Time's up!), countdowns, unlock card, fusion / satchel pills (CSS only)
//   bc  bottom-centre stack   spell bar, sports scoreboards, meters, air meter fallback, tide meter, prompts, dialogue box
//   bl  bottom-left           controls card, context strip, mutator chips, O2 ring
//   br  bottom-right          editor hint, weapon widget, garage chip, weapon mods, whistle cooldown
//
// HudLayout measures the visible members of each region (on a 0.12 s wall-clock tick, and on the next animation frame after
// any class / child change under .hud) and publishes the stacking offsets as CSS custom properties on <html>
// (--hz-<slot>, --hz-<region>-end), plus mode classes (hz-race / hz-match / hz-cine) on the .hud root. Positions themselves
// live in hud2.css (`top: var(--hz-r2top, 6px)` etc.), so overlays created by other systems are placed with CSS only.
//
// API (V2-10):
//   new HudLayout(hudEl); start(); stop(); update(dt) (cheap; the wall clock decides); relayout() (measure now)
//   HudLayout.register(region, slot, selector, { test?, always?, before? }) -> unregister()   add a member from any widget
//     (stream-owned widgets call this instead of editing ZONES); `before` inserts ahead of an existing slot
//   HudLayout.regions() -> { tl: [slot...], ... }   HudLayout.REGION_INFO   human description of each region
//   layout.rects() -> [{ region, slot, el, rect }] visible members;  layout.overlaps(pad = 2) -> [{ a, b, area }] (QA)
//   HudLayout.reserved(W = 1280, H = 720) -> [{ region, l, t, w, h, label }]  (W4K) the screen areas the core HUD holds, in a W x H
//     screen: measured from the live layout while play runs (each corner / edge region's visible members), else the typical
//     footprint (RESERVED_DEFAULT, 1280 x 720 reference). Kit HUDs (mode kit widgets, the editor's HUD layout preview) keep out.
// A member is visible when it is displayed, not visibility:hidden, larger than 2x2 px and either opaque (>= 0.05) or still
// animating in (a fading-in widget pushes the stack from its first frame, so nothing slides under it).
import { grid, settle, hudScale } from '../handheld/pane.js';
const HYPE = '.sm-hype .bx';
const TIDE = '.sm-meters>div';

export const REGION_INFO = {
  tl: 'top-left: hearts, counters, lives, rule counters, token / mount cards, race standings',
  tc: 'top-centre: timers, mode scoreboards, boss bar, knack badge, toasts',
  tr: 'top-right: powerups, goals, style meter, quest log, sticker toasts',
  bc: 'bottom-centre: spell bar, meters, prompts, dialogue',
  bl: 'bottom-left: controls card, context strip, mutator chips',
  br: 'bottom-right: editor hint, weapon, vehicle chips',
};

// [slot, selector, test?, always?] in stacking order. `always` members get a slot var but do not push the stack (toasts).
const ZONES = {
  tl: { edge: 'top', start: 16, gap: 10, items: [['top', '.hud .hud-top'], ['token', '.hud .hx-token:not(.hide)'], ['stcard', '#ui .w6st .card'], ['sthold', '#ui .w6st .held'], ['dfcnt', '#ui .w7df .cnt'], ['r2item', '.r2-item', (e) => e.childElementCount > 0], ['r2list', '.r2-list', (e) => e.childElementCount > 0]] },
  tc: { edge: 'top', start: 12, gap: 8, items: [['timer', '.hud .hud-timer:not(.tb-hidden)'], ['rtimers', '.hud .hz-rtimers', (e) => e.childElementCount > 0], ['m2top', '.m2-top'], ['sc', '#ui .w6sc', (e) => !!e.querySelector('.card.on')], ['boss', '.hud .hx-boss'], ['wave', '.w3cs .wave.on'], ['strace', '#ui .w6st .race'], ['dfsl', '#ui .w7df .sl'], ['pptop', '#ui .w6pp.on .top'], ['hype', HYPE], ['hrbn', '#ui .w7hr .bn.on'], ['knack', '.hud .hz-knack'], ['toasts', '.hud .hud-toasts', () => true, true]] },
  tr: { edge: 'top', start: 16, gap: 10, items: [['eye-host', '.hud .hx-host.hb-eye:not([hidden])'], ['pu', '.hud .hud-pu', (e) => e.childElementCount > 0], ['trip', '#ui .w7hub .trip'], ['right', '.hud .hx-right', (e) => [...e.children].some((c) => !c.classList.contains('tb-hidden'))], ['r2top', '.r2-top'], ['style', '#ui .w6sty.on'], ['quests', '.hud .hn-quests:not(.tb-hidden)'], ['stkt', '.stkt', () => true, true]] },
  bc: { edge: 'bottom', start: 16, gap: 10, items: [['spells', '.hud .hx-spells:not(.empty)'], ['vb', '#ui .vb:not(.off) .vb-top'], ['athsb', '#ui .ath .ath-sb'], ['athcard', '#ui .ath .ath-card'], ['meters', '.hud .hx-meters', (e) => e.childElementCount > 0], ['air', '.hud .hz-air.on.dock'], ['tide', TIDE], ['r2hint', '.r2-hint'], ['scpow', '#ui .w6scpow'], ['hubpr', '#ui .w7hub .pr.on'], ['dfhint', '#ui .w7df .hint'], ['dfdk', '#ui .w7df .dk'], ['hrpr', '#ui .w7hr .pr.on'], ['pppr', '#ui .w6pp .pr'], ['homeTool','.hm-tool'], ['homeAction','.hm-prompt'], ['dlg', '.hud .hn-dlg:not(.tb-hidden)'], ['homeMessages','.hm-toasts',e=>e.childElementCount>0]] },
  bl: { edge: 'bottom', start: 16, gap: 10, items: [['host', '.hud .hx-host:not(.hb-eye):not([hidden])'], ['controls', '.hud .hud-controls:not(.fade)'], ['hints', '.hud .hx-hints', (e) => e.childElementCount > 0], ['chips', '.w3cs .chips', (e) => e.childElementCount > 0], ['o2', '.sm-o2 .g']] },
  br: { edge: 'bottom', start: 16, gap: 10, items: [['vhud', '.w3vh.on'], ['tab', '.hud .hud-tabhint:not(.tb-hidden)'], ['weapon', '.hud .hx-weapon:not(.empty)'], ['wardrobe', '.hud .hx-wardrobe:not(.empty)'], ['gach', '#ui .w7ga .ch'], ['gahl', '#ui .w7ga .hl'], ['mods', '#ui .w6mods .strip', (e) => e.childElementCount > 0], ['stwh', '#ui .w6st .wh']] },
};
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const animating = (el) => { try { return (el.getAnimations?.() || []).some((a) => a.playState === 'running'); } catch (e) { return false; } };
export const visible = (el) => {
  if (!el || !el.isConnected) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  if (+cs.opacity < 0.05 && !animating(el)) return false;
  const r = el.getBoundingClientRect(); return r.height > 2 && r.width > 2;
};

// the core HUD's typical footprint at 1280 x 720 (hearts / counters, hints / prompts, menu key / weapon) when no play layout is live
export const RESERVED_DEFAULT = [
  { region: 'tl', l: 8, t: 8, w: 220, h: 96, label: 'Hearts, coins' },
  { region: 'bc', l: 440, t: 666, w: 400, h: 46, label: 'Hints' },
  { region: 'br', l: 1110, t: 668, w: 162, h: 44, label: 'Menu key' },
];
const REGION_LABEL = { tl: 'Hearts, coins', tc: 'Timers, boss bar', tr: 'Goals, powerups', bc: 'Hints, prompts', bl: 'Controls', br: 'Weapon, menu key' };
let LIVE = null;
export class HudLayout {
  constructor(hudEl) { this.hud = hudEl; this.last = 0; this.vars = new Map(); this.on = false; this.mo = null; this.raf = 0; this.boxes = {}; }
  static reserved(W = 1280, H = 720) {
    const L = LIVE;
    if (L?.on && typeof innerWidth !== 'undefined' && innerWidth > 0 && innerHeight > 0) {
      const kx = W / innerWidth, ky = H / innerHeight; const out = [];
      for (const [region, b] of Object.entries(L.boxes)) if (b && b.r > b.l && b.b > b.t) out.push({ region, l: b.l * kx, t: b.t * ky, w: (b.r - b.l) * kx, h: (b.b - b.t) * ky, label: REGION_LABEL[region] || region });
      return out;
    }
    const kx = W / 1280, ky = H / 720;
    return RESERVED_DEFAULT.map((r) => ({ ...r, l: r.l * kx, t: r.t * ky, w: r.w * kx, h: r.h * ky }));
  }
  static register(region, slot, selector, o = {}) {
    const Z = ZONES[region]; if (!Z || !slot || !selector) return () => {};
    HudLayout.unregister(slot);
    const item = [slot, selector, o.test || null, !!o.always];
    let at = o.before ? Z.items.findIndex((it) => it[0] === o.before) : -1;
    if (at < 0 && !o.always) at = Z.items.findIndex((it) => it[3]); // ahead of the overlay members (toasts, dialogue)
    if (at >= 0) Z.items.splice(at, 0, item); else Z.items.push(item);
    return () => HudLayout.unregister(slot);
  }
  static unregister(slot) { for (const Z of Object.values(ZONES)) { const i = Z.items.findIndex((it) => it[0] === slot); if (i >= 0) Z.items.splice(i, 1); } }
  static regions() { const o = {}; for (const [k, Z] of Object.entries(ZONES)) o[k] = Z.items.map((it) => it[0]); return o; }
  start() {
    this.on = true; this.last = 0; LIVE = this; document.documentElement.classList.add('hz-play');
    // any widget showing / hiding (class or child change) re-stacks on the next frame, not up to a tick later
    if (!this.mo && typeof MutationObserver !== 'undefined' && this.hud) {
      this.mo = new MutationObserver(() => this.soon());
      try { this.mo.observe(this.hud, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    }
    // Observe dimensions, including a new glyph row or a font/viewport
    // change. A MutationObserver + rAF alone leaves a frame at the old
    // position. Writing bottom never changes these containers' dimensions.
    if (!this.ro && typeof ResizeObserver !== 'undefined' && this.hud) {
      this.ro = new ResizeObserver(() => this.relayout());
      this.ro.observe(this.hud);
      for (const el of this.hud.querySelectorAll('.hx-hints,.hx-meters')) this.ro.observe(el);
    }
    this.relayout();
  }
  stop() {
    this.on = false; if (LIVE === this) LIVE = null; this.boxes = {}; const st = document.documentElement.style;
    this.ro?.disconnect(); this.ro = null;
    try { this.mo?.disconnect(); } catch (e) {} this.mo = null; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0;
    for (const k of this.vars.keys()) { st.removeProperty(k); this.hud?.style?.removeProperty?.(k); }
    this.vars.clear(); this.hud?.classList.remove('hz-race', 'hz-match', 'hz-cine'); document.documentElement.classList.remove('hz-play', 'hz-cine');
  }
  soon() { if (!this.on || this.raf || typeof requestAnimationFrame !== 'function') return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.relayout(); }); }
  setVar(k, v) { if (this.vars.get(k) === v) return; this.vars.set(k, v); document.documentElement.style.setProperty(k, v); this.zoomed(k, v); }
  // Settings > HUD size enlarges everything inside .hud, lengths too. These are measured on the screen, so in there they are divided by it
  zoomed(k, v) { const st = this.hud?.style, z = this.zoom || 1; if (!st?.setProperty) return; if (z === 1) st.removeProperty(k); else st.setProperty(k, parseFloat(v) / z + 'px'); }
  update() { if (!this.on || typeof document === 'undefined') return; if (now() - this.last < 120) return; this.relayout(); }
  relayout() {
    if (!this.on || typeof document === 'undefined') return;
    this.last = now();
    const H = this.hud, de = document.documentElement, z = hudScale();
    if (z !== (this.zoom || 1)) { this.zoom = z; for (const [k, v] of this.vars) this.zoomed(k, v); }
    const race = !!document.querySelector('#ui :is(.r2,.kh)'), match = !!document.querySelector('#ui .m2');
    H.classList.toggle('hz-race', race); H.classList.toggle('hz-match', match);
    const cine = !!document.querySelector('#ui .w3cs.lb');
    H.classList.toggle('hz-cine', cine); document.documentElement.classList.toggle('hz-cine', cine); // body-level widgets (hype) hide too
    const vh = innerHeight, vw = innerWidth;
    const ends = {}, side = []; // side: final rects of the top-left / top-right members (the top-centre stack steers around them)
    const order = ['tl', 'tr', 'bc', 'bl', 'br', 'tc'];
    const boxes = {};
    // the counters, clocks and bars a maker placed on the screen (ui/mode/hud.js): messages and the top strips stand under them
    const own = [...H.querySelectorAll('.md-w')].filter(visible).map((e) => e.getBoundingClientRect()).filter((q) => q.top < vh * 0.4);
    const under = (l, r, h) => { let to = 0; for (let k = 0; k < 4; k++) { const hit = own.filter((q) => q.left < r + 6 && q.right > l - 6 && q.top < Math.max(y, to) + h + 4 && q.bottom > Math.max(y, to) - 4); if (!hit.length) break; to = Math.ceil(Math.max(...hit.map((q) => q.bottom))) + 8; } return Math.max(y, to); };
    let y = 0;
    // Keep the actual horizontal extents. A long vehicle hint can reach
    // the centred stamina meter at laptop widths. There is no reason to
    // move a short one which fits beside it.
    const bottom = [];
    for (const zone of order) {
      const Z = ZONES[zone];
      y = Z.start; let bx = null;
      // A right-hand widget can hit a left-hand one and then the next
      // centred one. Resolve in rising order so no earlier gap is skipped.
      if (zone==='br' && bottom.length>1) bottom.sort((a,b)=>a.lo-b.lo);
      if (zone === 'tc') {
        // the centre column may only be as wide as the space between the corner stacks (boss bar, toasts shrink to it)
        let l = 0, r = vw; for (const s of side) { if (s.top > 200) continue; if (s.cx < vw / 2) l = Math.max(l, s.right); else r = Math.min(r, s.left); }
        this.setVar('--hz-tc-w', Math.max(300, Math.floor(Math.min(r - vw / 2, vw / 2 - l) * 2 - 24)) + 'px');
      }
      for (const [slot, sel, test, always] of Z.items) {
        // Don't reset a raised strip to the baseline to measure it on
        // every tick. Its width and height are independent of bottom.
        const avoid = zone === 'bl' || zone === 'br';
        const key = '--hz-' + slot;
        if (!avoid || !this.vars.has(key)) this.setVar(key, y + 'px');
        const el = document.querySelector(sel);
        // the room between the corner pieces that reach down to a strip at y: as near the middle as it goes, x is its centre
        const room = (deep, want, least) => {
          const near = side.filter((q) => q.bottom > y && q.top < y + deep), left = Math.max(0, ...near.filter((q) => q.cx < vw / 2).map((q) => q.right)), right = Math.min(vw, ...near.filter((q) => q.cx >= vw / 2).map((q) => q.left));
          const gap = right - left - 32, fits = gap >= least, width = Math.min(want, Math.max(least, gap));
          return { fits, width, x: fits ? Math.min(right - 16 - width / 2, Math.max(left + 16 + width / 2, vw / 2)) : vw / 2, below: Math.max(0, ...near.map((q) => q.bottom + 8)) };
        };
        if (slot === 'toasts') { // messages float over play
          const want = Math.min(Math.max(520, 340 * grid(true).u * z), vw * 0.56), y0 = y; y = under(vw / 2 - want / 2, vw / 2 + want / 2, 60); if (y !== y0) this.setVar(key, y + 'px');
          const r = room(160, want, 120);
          this.setVar('--hz-toast-x', Math.round(r.x) + 'px'); this.setVar('--hz-toast-w', Math.floor(r.width) + 'px'); this.setVar('--hz-toast-min', Math.ceil(r.fits ? 0 : r.below) + 'px');
        }
        if (slot === 'stkt' && own.length) { y = under(vw - 230 * z, vw, 60); this.setVar(key, y + 'px'); }
        if (slot === 'stkt' && el && visible(el)) { const q = el.getBoundingClientRect(); side.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom, cx: (q.left + q.right) / 2 }); } // messages keep clear of a new sticker
        if (always || !el || (test && !test(el)) || !visible(el)) {
          if (avoid) this.setVar(key, y + 'px');
          continue;
        }
        let rc = el.getBoundingClientRect();
        if (slot === 'boss' || slot === 'hype') { // it steps aside a little rather than sink into the middle of the picture
          const near = side.filter((q) => q.bottom > y && q.top < y + rc.height), left = Math.max(0, ...near.filter((q) => q.cx < vw / 2).map((q) => q.right)) + 8, right = Math.min(vw, ...near.filter((q) => q.cx >= vw / 2).map((q) => q.left)) - 8;
          const x = right - left >= rc.width ? Math.max(left + rc.width / 2, Math.min(right - rc.width / 2, vw / 2)) : vw / 2; this.setVar(`--hz-${slot}-x`, Math.round(x) + 'px'); rc = el.getBoundingClientRect();
        }
        if (zone === 'tc') {
          // still too wide for the gap: drop below whatever corner member it would touch
          for (let k = 0; k < 4; k++) {
            const hit = [...side, ...own].filter((s) => s.left < rc.right + 6 && s.right > rc.left - 6 && s.top < y + rc.height + 4 && s.bottom > y - 4);
            if (!hit.length) break;
            y = Math.max(...hit.map((s) => s.bottom)) + Z.gap; this.setVar(`--hz-${slot}`, y + 'px'); rc = el.getBoundingClientRect();
          }
        } else if (slot === 'top') for (const e of el.querySelectorAll('.hud-hearts,.hud-count')) { const q = e.getBoundingClientRect(); if (q.width) side.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom, cx: (q.left + q.right) / 2 }); } // the counters as they stand, not the room they may take
        else if (zone === 'tl' || zone === 'tr') side.push({ left: rc.left, right: rc.right, top: y, bottom: y + rc.height, cx: (rc.left + rc.right) / 2 }); // target, not the mid-transition box
        if (Z.edge==='bottom') {
          if (zone!=='bc') {
            const width = Math.max(rc.width,el.offsetWidth||0);
            const left = zone==='bl' ? rc.left : rc.right-width;
            for (const b of bottom) {
              if (b.zone===zone || b.left>=left+width+6 || b.right<=left-6) continue;
              if (y+rc.height+4>b.lo && y<b.hi+4) y=Math.ceil(b.hi)+Z.gap;
            }
            this.setVar('--hz-'+slot, y+'px');
          }
          bottom.push({zone,left:rc.left,right:rc.right,lo:y,hi:y+rc.height});
        }
        // reserved box of the region (target position: top-edge stacks from y down, bottom-edge stacks from y up)
        const t0 = Z.edge === 'top' ? y : vh - y - rc.height, b0 = t0 + rc.height;
        bx = bx ? { l: Math.min(bx.l, rc.left), r: Math.max(bx.r, rc.right), t: Math.min(bx.t, t0), b: Math.max(bx.b, b0) } : { l: rc.left, r: rc.right, t: t0, b: b0 };
        // The badge scales from 85%. Reserve its final height even on the
        // first animation frame and allow the next toast to slide up by 10px.
        y += slot==='knack' ? Math.ceil(Math.max(rc.height,el.offsetHeight))+Z.gap+12 : Math.ceil(rc.height)+Z.gap;
      }
      ends[zone] = y; boxes[zone] = bx;
    }
    this.boxes = boxes;
    let tipTop = vh; { const el = document.querySelector('#ui .kh .kh-hint'), rc = el && visible(el) && el.getBoundingClientRect(); // a kart's hint floats over the bottom edge, and over a long list of keys in its corner
      this.setVar('--hz-khhint', Math.ceil(Math.max(ends.bc + 8, ...(rc ? bottom.filter((b) => b.zone !== 'bc' && b.left < rc.right && b.right > rc.left).map((b) => b.hi + 10) : []))) + 'px');
      if (rc) tipTop = vh - parseFloat(this.vars.get('--hz-khhint')) - rc.height - 6; }
    { const el = document.querySelector('#ui .kh .kh-list'), rows = el ? [...el.children] : []; // more racers than fit above the bottom-left corner: those nearest to you
      if (rows.length) {
        const row = Math.max(...rows.map((r) => r.offsetHeight)), step = row * 1.1, n = Math.max(1, Math.floor((vh - (parseFloat(this.vars.get('--hz-khlist')) || 200) - Math.max(ends.bl, vh - tipTop) - 4) / step)), me = rows.findIndex((r) => r.classList.contains('me')), from = Math.max(0, Math.min(rows.length - n, me - (n >> 1)));
        rows.forEach((r, i) => { const off = i < from || i >= from + n; if (r.hidden !== off) r.hidden = off; });
      } }
    { const q = document.querySelector('.hud .hn-quests'); if (q) q.classList.toggle('clip', q.scrollHeight > q.clientHeight + 2); }
    // quest log: clip to the space above the bottom-right stack (weapon / editor hint)
    const qTop = parseFloat(this.vars.get('--hz-quests')) || 120;
    this.setVar('--hz-quests-max', Math.max(90, vh - qTop - ends.br - 8) + 'px');
    // left standings / item slot never run into the bottom-left stack
    this.setVar('--hz-tl-max', Math.max(80, vh - (parseFloat(this.vars.get('--hz-r2list')) || 200) - ends.bl - 8) + 'px');
    // the goals panel never runs into the bottom-right stack either
    this.setVar('--hz-right-max', Math.max(80, vh - (parseFloat(this.vars.get('--hz-right')) || 84) - ends.br - 8) + 'px');
    this.setVar('--hz-tc-end', ends.tc + 'px');
    this.setVar('--hz-bc-end', ends.bc + 'px');
    this.setVar('--hz-tl-end', ends.tl + 'px');
    this.setVar('--hz-tr-end', ends.tr + 'px');
    this.setVar('--hz-bl-end', ends.bl + 'px');
    this.setVar('--hz-br-end', ends.br + 'px');
    settle(H); settle(document.querySelector('#ui .stkt'), false);
  }
  // QA: every visible member with its region and rect
  rects() {
    const out = [];
    for (const [region, Z] of Object.entries(ZONES)) {
      for (const [slot, sel, test] of Z.items) {
        for (const el of document.querySelectorAll(sel)) {
          if ((test && !test(el)) || !visible(el)) continue;
          if (slot === 'top') { for (const e of el.querySelectorAll('.hud-hearts,.hud-count')) if (visible(e)) out.push({ region, slot, el: e, rect: e.getBoundingClientRect() }); continue; }
          out.push({ region, slot, el, rect: el.getBoundingClientRect() });
        }
      }
    }
    return out;
  }
  // QA: pairs of visible members whose boxes intersect by more than `pad` px each way (toasts / dialogue are overlays on purpose)
  overlaps(pad = 2, skip = ['toasts', 'dlg', 'stkt']) {
    const R = this.rects().filter((r) => !skip.includes(r.slot)); const out = [];
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i].rect, b = R[j].rect; if (R[i].slot === 'top' && R[j].slot === 'top') continue;
      if (R[i].el.contains(R[j].el) || R[j].el.contains(R[i].el)) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), hh = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > pad && hh > pad) out.push({ a: R[i].slot, b: R[j].slot, area: Math.round(w * hh) });
    }
    return out;
  }
}
