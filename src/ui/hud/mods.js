// W6-04 Tinker Bench HUD (stream W6-mods). Self-mounting overlay under #ui (falls back to document.body); no Hud.js edit.
//   const hud = modsHud(ctx)  -> {frame(dt), dispose()}   (systems/mods.js creates it per play and disposes it on restart)
//   * chip strip above the weapon widget (bottom right): the active weapon's mods (glyph + label in the mod colour),
//     refreshed on ctx.events 'equip' / 'mods'; a little pop animation when a mod is fitted.
//   * floating damage numbers for ctx.events 'modDamage' {pos, amount, color, crit} (the Tinker target dummies emit it),
//     projected through ctx.camera.camera every render frame (frame(dt)).
// Safe in node (no DOM => no-op object).
import { getMod, modsOf } from '../../systems/mods.js';

const CSS = `
.w6mods{position:absolute;inset:0;pointer-events:none;z-index:31;font-family:var(--font,system-ui,sans-serif)}
.w6mods .strip{position:absolute;right:var(--hz-edge,18px);bottom:calc(var(--hz-weapon,56px) + 118px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.w6mods .chip{display:flex;align-items:center;gap:6px;background:#1c2033e6;color:#fff;border-radius:999px;padding:3px 12px 3px 4px;font-weight:900;font-size:12.5px;box-shadow:0 3px 0 #0005;border:2px solid var(--c,#fff)}
.w6mods .chip b{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--c,#fff);color:#1a1a2a;font-size:12px;box-shadow:0 0 10px var(--c,#fff)}
.w6mods .chip.new{animation:w6modpop .45s cubic-bezier(.2,1.7,.4,1)}
.w6mods .ttl{color:#fffc;font-weight:900;font-size:11px;letter-spacing:.08em;text-transform:uppercase;text-shadow:0 2px 0 #0008}
.w6mods .num{position:absolute;left:0;top:0;font-weight:900;font-size:20px;color:var(--c,#fff);text-shadow:0 2px 0 #000a,0 0 8px #0006;-webkit-text-stroke:1px #0006;white-space:nowrap;will-change:transform,opacity}
.w6mods .num.crit{font-size:30px;color:#ffd23f}
.w6mods .num.crit::after{content:' CRIT!';font-size:15px}
@keyframes w6modpop{0%{transform:scale(.2)}100%{transform:scale(1)}}
`;
const hexCss = (c) => '#' + ((+c || 0) >>> 0).toString(16).padStart(6, '0').slice(-6);

export function modsHud(ctx) {
  const doc = globalThis.document;
  if (!doc?.createElement) return { frame() {}, dispose() {} };
  if (!doc.getElementById('w6mods-style')) { const st = doc.createElement('style'); st.id = 'w6mods-style'; st.textContent = CSS; doc.head?.appendChild(st); }
  const root = doc.createElement('div'); root.className = 'w6mods';
  const strip = doc.createElement('div'); strip.className = 'strip'; root.append(strip);
  (doc.getElementById('ui') || doc.body).appendChild(root);
  const nums = []; let sig = ''; let fresh = null;
  const offs = [];
  const render = () => {
    const eq = ctx.equipment, wid = eq?.active;
    let ids = [];
    try { ids = wid ? modsOf(ctx, wid) : []; } catch (e) { ids = []; }
    const k = wid + '|' + ids.join(',');
    if (k === sig) return; sig = k;
    strip.textContent = '';
    if (!ids.length) return;
    const t = doc.createElement('div'); t.className = 'ttl'; t.textContent = 'Tinker mods'; strip.append(t);
    for (const id of ids) {
      const m = getMod(id); if (!m) continue;
      const c = doc.createElement('div'); c.className = 'chip' + (id === fresh ? ' new' : ''); c.style.setProperty('--c', hexCss(m.color));
      const b = doc.createElement('b'); b.textContent = m.glyph || '✦';
      c.append(b, doc.createTextNode(m.label)); strip.append(c);
    }
    fresh = null;
  };
  const on = (n, fn) => { try { const off = ctx.events?.on?.(n, fn); if (off) offs.push(off); } catch (e) {} };
  on('equip', () => { sig = ''; render(); });
  on('mods', (p) => { fresh = p?.added ?? null; sig = ''; render(); });
  on('modDamage', (p) => {
    if (!p?.pos) return;
    if (nums.length > 24) { const o = nums.shift(); o.el.remove(); }
    const el = doc.createElement('div'); el.className = 'num' + (p.crit ? ' crit' : '');
    el.style.setProperty('--c', hexCss(p.color ?? 0xffffff));
    const a = Math.round((+p.amount || 0) * 10) / 10; el.textContent = String(a);
    root.append(el);
    nums.push({ el, x: p.pos.x + (Math.random() - 0.5) * 0.6, y: p.pos.y, z: p.pos.z + (Math.random() - 0.5) * 0.6, t: 0 });
  });
  render();
  let v = null;
  return {
    frame(dt) {
      if (!nums.length) return;
      const cam = ctx.camera?.camera; if (!cam?.isCamera) return;
      const W = root.clientWidth || globalThis.innerWidth || 1, H = root.clientHeight || globalThis.innerHeight || 1;
      v ||= cam.position.clone();
      for (let i = nums.length - 1; i >= 0; i--) {
        const n = nums[i]; n.t += dt;
        if (n.t > 0.9) { n.el.remove(); nums.splice(i, 1); continue; }
        v.set(n.x, n.y + n.t * 1.6, n.z).project(cam);
        if (v.z > 1) { n.el.style.opacity = '0'; continue; }
        const sc = n.t < 0.12 ? 0.6 + n.t * 4 : 1.08 - (n.t - 0.12) * 0.15;
        n.el.style.opacity = String(n.t < 0.6 ? 1 : 1 - (n.t - 0.6) / 0.3);
        n.el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%,-50%) scale(${sc.toFixed(3)})`;
      }
    },
    dispose() { for (const f of offs) { try { f(); } catch (e) {} } offs.length = 0; root.remove(); nums.length = 0; },
  };
}
