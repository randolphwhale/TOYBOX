// W6-04 Tinker Bench HUD (stream W6-mods). Self-mounting overlay under #ui (falls back to document.body); no Hud.js edit.
//   const hud = modsHud(ctx)  -> {frame(dt), dispose()}   (systems/mods.js creates it per play and disposes it on restart)
//   * chip strip above the weapon widget (bottom right): the active weapon's mods (glyph + label in the mod colour),
//     refreshed on ctx.events 'equip' / 'mods'; a little pop animation when a mod is fitted.
//   * floating damage numbers for ctx.events 'modDamage' {pos, amount, color, crit} (the Tinker target dummies emit it),
//     projected through ctx.camera.camera every render frame (frame(dt)).
// Safe in node (no DOM => no-op object).
import { mirror, units } from '../handheld/mirror.js';
import { getMod, modsOf } from '../../systems/mods.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w6mods{position:absolute;inset:0;pointer-events:none;z-index:31;color:#fff} .w6mods .strip{position:absolute;right:10u;bottom:calc(var(--hz-weapon,56px) + 62u);display:flex;flex-direction:column;align-items:flex-end;gap:4u}
.w6mods .chip{display:flex;align-items:center;gap:5u;font-size:16u;--hh-text:bare} .w6mods .chip b{display:grid;place-items:center;width:20u;height:20u;font-size:13u;--hh:badge var(--c);--hh-text:rim var(--c)} .w6mods .chip.new{animation:w6modpop .3s ease-out} .w6mods .ttl{display:none}
.w6mods .num{position:absolute;left:0;top:0;font-weight:800;font-size:19u;color:var(--c,#fff);white-space:nowrap;--hh-text:bare} .w6mods .num.crit{font-size:28u;color:#ffd84a}
@keyframes w6modpop{0%{transform:translateX(20u)}100%{transform:none}}
`;
const hexCss = (c) => '#' + ((+c || 0) >>> 0).toString(16).padStart(6, '0').slice(-6);

export function modsHud(ctx) {
  const doc = globalThis.document;
  if (!doc?.createElement) return { frame() {}, dispose() {} };
  if (!doc.getElementById('w6mods-style')) { const st = doc.createElement('style'); st.id = 'w6mods-style'; st.textContent = units(CSS); doc.head?.appendChild(st); }
  const root = doc.createElement('div'); root.className = 'w6mods';
  const strip = doc.createElement('div'); strip.className = 'strip'; root.append(strip);
  (doc.getElementById('ui') || doc.body).appendChild(root); const drawn = mirror(root, { hud: true });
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
    dispose() { for (const f of offs) { try { f(); } catch (e) {} } offs.length = 0; drawn.stop(); root.remove(); nums.length = 0; },
  };
}
