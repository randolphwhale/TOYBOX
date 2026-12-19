// frost Wave 4 land: the universal shapes pack in four Frostfiddle styles (registered soils) + signature land / decor.
// Soils (kit.registerSoil, registered lazily the first time any frost shape builds; idempotent):
//   frost_powder  packed powder snow top, blue-shadowed snow sides          (default of every frost_shape_*)
//   frost_glacier blue glacier ice, banded sides                            (slippery look; pair with Graded Ice Sheet for grip)
//   frost_granite grey granite with a snow-capped top                       (cliffs, ridges)
//   frost_timber  pine planks                                               (village decks, chalets)
// Signature pieces (sig): Crevasse (wall-kick shaft), Serac Tower, Snow Cornice (overhang that collapses), Log Bridge, Rope Bridge,
// Ice Sculpture (4 looks), Yeti Totem, Ski Fence, Ice-Fishing Hut, Lantern String, Snow-Laden Pine (shakes snow when bumped),
// Summit Cairn, Knife-Edge Ridge.
import * as THREE from 'three';
import { box, cyl, ellipsoid, oneWay, surface } from '../../collision/shapes.js';
import { Entity } from '../../play/Entity.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { T, C, ball, glowM, iceM, pine, rockLump, crystalCluster, snowPile, icicleRow, lanternBall, flag } from './models.js';

let soils = false;
export function frostSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('frost_powder', { label: 'Frost powder', top: ['checker', 0xf7fbff], lip: 0xffffff, body: 0xb9cde4 });
  kit.registerSoil('frost_glacier', { label: 'Glacier ice', top: ['ice', 0xcff0ff], side: ['strata', 0x8cc8ec], sideTile: 2, vTile: 2 });
  kit.registerSoil('frost_granite', { label: 'Snowcapped granite', top: ['checker', 0xf2f7fd], side: ['strata', 0x8d97a6], sideTile: 2, vTile: 2 });
  kit.registerSoil('frost_timber', { label: 'Pine timber', top: ['planks', 0xb88452], side: ['planks', 0x8a5a36] });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { frostSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['frost_powder', 'frost_glacier', 'frost_granite', 'frost_timber', 'snow', 'ice', 'rock', 'wood', 'stone'];
export const SHAPES = makeShapeDefs({ prefix: 'frost_shape_', style: 'frost_powder', styles: STYLES, franchise: 'frost' }).map((d) => { d.tags = [...d.tags, 'frost', 'snow']; return withSoils(d); });

// ------------------------------------------------------------------ signature land / decor
const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, tags: ['scenery', 'frost', 'signature', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders, create: extra.create, sizeFor: extra.sizeFor,
});
const S = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);
const P = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };
const ICE = { ice: true };
const atP = (o, x, y, z) => { o.position.set(x, y, z); return o; };

// Crevasse: two facing glacier walls with a gap: a wall-kick shaft
const crevasse = sc('frost_crevasse', 'Glacier Crevasse', 'Two sheer glacier walls facing each other across a narrow gap: wall-kick your way up the shaft', [5, 8, 4],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const w = kit.landBlock(1.5, 8, 4, 'frost_glacier', { scale: S(part) }); w.position.x = sx * 1.75; g.add(w); const cap = kit.blob(0.9, C.snow, undefined, 1, 0.3, 2.3); cap.position.set(sx * 1.75, 8, 0); g.add(cap); }
    const ir = icicleRow(kit, 3.2, 8, 2.05, 6); g.add(ir); return g; },
  () => [box(1.5, 8, 4, [-1.75, 0, 0]), box(1.5, 8, 4, [1.75, 0, 0])], { scaleMode: 'xyz', tags: ['wall kick', 'shaft', 'climb', 'ice', 'glacier'] });
// Serac Tower: a jagged ice tower with a flat summit
const serac = sc('frost_serac_tower', 'Serac Tower', 'A tall jagged ice tower with a flat, snowy summit to stand on', [3, 7, 3],
  (part, kit) => { const g = kit.group(); const b = kit.tiledCyl(1.2, 1.5, 7, kit.soilInfo('frost_glacier').side, { scale: S(part), seg: 7 }); g.add(b);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; const sp = kit.cone(0.4, 1.6 + (i % 2), iceM(kit, C.ice, 0.9), 5); sp.position.set(Math.cos(a) * 1.1, 4 + (i % 3), Math.sin(a) * 1.1); sp.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(sp); }
    const top = kit.blob(1.3, C.snow, undefined, 1, 0.25, 1); top.position.y = 7; g.add(top); return g; },
  () => [cyl(1.3, 7.1)], { tags: ['tower', 'pillar', 'ice', 'platform'] });
// Snow Cornice: overhanging snow lip; collapses a moment after you land on the overhang
class CorniceEnt extends Entity {
  constructor(part, ctx) { super(part, ctx); this.lip = this.object3D.getObjectByName('lip'); this.t = 0; this.load = 0; this.down = 0; }
  update(dt) {
    const p = this.ctx.player; this.t += dt;
    if (this.down > 0) { this.down -= dt; if (this.down <= 0) { this.lip.visible = true; this.lip.position.set(0, 0, 0); this.lip.rotation.x = 0; this.lip.scale.setScalar(1); for (const h of this.colliders.slice(1)) h.enabled = true; } else if (this.lip.visible) { this.lip.position.y -= dt * 9; this.lip.rotation.x += dt * 0.6; if (this.lip.position.y < -12) this.lip.visible = false; } return; }
    const on = p && p.grounded && p.groundCollider?.owner === this && p.groundCollider !== this.colliders[0];
    if (on) { this.load += dt; this.lip.position.x = Math.sin(this.t * 60) * 0.03; if (this.load > 0.25 && !this._cr) { this._cr = true; try { this.ctx.audio?.play?.('break', { pos: this.pos, pitch: 0.7 }); } catch (e) {} } }
    if (this.load > P(this.part, 'hold', 0.8)) { this.load = 0; this._cr = false; this.down = P(this.part, 'regrow', 6); for (const h of this.colliders.slice(1)) h.enabled = false; try { this.ctx.particles?.burst?.('poof', this.pos.clone().setY(this.pos.y + 2.4), { count: 26, color: 0xffffff }); this.ctx.camera?.shake?.(0.2, 200); } catch (e) {} }
  }
}
const cornice = sc('frost_snow_cornice', 'Snow Cornice', 'A granite ledge with a curling snow overhang. The overhang holds you for a moment, then breaks off (it builds up again)', [4, 3, 5],
  (part, kit) => { const g = kit.group(); const r = kit.landBlock(4, 2.4, 2.5, 'frost_granite', { scale: S(part) }); r.position.z = -1.25; g.add(r);
    const lip = kit.group(); lip.name = 'lip'; g.add(lip); const l = kit.blob(1.6, C.snow, undefined, 1.25, 0.16, 1.1); l.position.set(0, 2.04, 0.6); lip.add(l); const cr = kit.blob(1.1, C.snowShade, undefined, 1.7, 0.2, 0.9); cr.position.set(0, 1.99, 2.0); lip.add(cr);
    return g; },
  (part) => [box(4, 2.4, 2.5, [0, 0, -1.25]), ellipsoid(2, 0.256, 1.76, [0, 2.04, 0.6]), ellipsoid(1.87, 0.22, 0.99, [0, 1.99, 2])], { create: (part, ctx) => new CorniceEnt(part, ctx), props: { hold: { type: 'number', label: 'Holds you for (s)', default: 0.8, min: 0.1, max: 10, step: 0.1 }, regrow: { type: 'number', label: 'Builds up again (s)', default: 6, min: 1, max: 60, step: 1 } }, tags: ['ledge', 'overhang', 'collapse', 'trap'] });
// Log bridge
const logBridge = sc('frost_log_bridge', 'Log Bridge', 'A fallen pine split flat on top: a narrow bridge over a gap', [1.4, 0.8, 8],
  (part, kit) => { const g = kit.group(); const lg = kit.tiledCyl(0.45, 0.45, 8, kit.soilInfo('frost_timber').side, { scale: [S(part)[0], S(part)[2], S(part)[1]], seg: 10 }); lg.geometry.userData.worldUV = true; lg.rotation.x = Math.PI / 2; lg.position.set(0, 0.35, -4); g.add(lg);
    const top = kit.tiledBox(0.7, 0.06, 7.9, kit.soilInfo('frost_timber').top, { scale: S(part) }); top.position.y = 0.74; g.add(top); const sn = kit.blob(0.4, C.snow, undefined, 1, 0.3, 4.5); sn.position.set(0.1, 0.78, 0.6); g.add(sn);
    for (const z of [-4.02, 3.98]) { const st = kit.cyl(0.5, 0.48, 0.12, 0xc99a66, 12); st.rotation.x = Math.PI / 2; st.position.set(0, 0.35, z); g.add(st); } g.userData.fitSolids = 'replace'; return g; },
  () => [box(0.9, 0.8, 8)], { scaleMode: 'xyz', tags: ['bridge', 'log', 'wood', 'balance'] });
// Rope-and-plank bridge (jump-through planks)
const ropeBridge = sc('frost_rope_bridge', 'Rope Bridge', 'A sagging rope-and-plank bridge between two posts (you can jump up through the planks)', [2.4, 1.6, 10],
  (part, kit) => { const g = kit.group(); const n = Math.max(4, Math.round(10 * (S(part)[2] || 1) / 0.6)); const L = 10;
    for (let i = 0; i < n; i++) { const z = -L / 2 + ((i + 0.5) * L) / n; const sag = -0.35 * (1 - (2 * z / L) ** 2); const pl = kit.box(2, 0.08, (L / n) * 0.8 / (S(part)[2] || 1) * (S(part)[2] || 1), i % 3 ? C.wood : C.woodDark); pl.position.set(0, 0.5 + sag, z); g.add(pl); }
    for (const sx of [-1, 1]) { for (const z of [-L / 2, L / 2]) { const p = kit.cyl(0.08, 0.1, 1.6, C.woodDark, 6); p.position.set(sx * 1.1, 0, z); g.add(p); }
      const pts = []; for (let i = 0; i <= 16; i++) { const z = -L / 2 + (i * L) / 16; pts.push(new THREE.Vector3(sx * 1.1, 1.45 - 0.35 * (1 - (2 * z / L) ** 2), z)); } const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.03, 5), kit.mat(0xcfa86a)); g.add(tube); }
    return g; },
  () => [surface(2, 0.58, 10, (u, v) => (0.58 - 0.35 * (1 - v * v)) / 0.58, [0, 0, 0], { oneWay: true }, (u, v) => Math.max(0, (0.48 - 0.35 * (1 - v * v)) / 0.58))], { scaleMode: 'xyz', tags: ['bridge', 'rope', 'plank', 'one way'] });
// Ice sculpture (decor, 4 looks)
const SCULPT = ['swan', 'fiddle', 'yeti', 'star'];
const sculpture = sc('frost_ice_sculpture', 'Ice Sculpture', 'A festival ice sculpture on a snow plinth: swan, fiddle, yeti or star', [1.4, 2.4, 1.4],
  (part, kit) => { const g = kit.group(); const look = SCULPT.includes(part?.props?.look) ? part.props.look : 'swan'; const m = iceM(kit, 0xd8f4ff, 0.78);
    const pl = kit.roundedBox(1.3, 0.5, 1.3, 0.1, C.snowShade); g.add(pl); const s = kit.group(); s.position.y = 0.5; g.add(s);
    if (look === 'swan') { s.add(atP(kit.blob(0.45, m, undefined, 1, 0.7, 1.4), 0, 0.35, 0)); const nk = kit.torus(0.3, 0.08, m); nk.rotation.y = Math.PI / 2; nk.position.set(0, 0.6, 0.35); s.add(nk); }
    else if (look === 'fiddle') { s.add(atP(kit.blob(0.4, m, undefined, 1, 1.3, 0.35), 0, 0.5, 0)); const n = kit.box(0.1, 0.9, 0.08, m); n.position.y = 1.0; s.add(n); }
    else if (look === 'yeti') { s.add(atP(kit.blob(0.5, m, undefined, 1, 1.2, 0.9), 0, 0.6, 0)); s.add(atP(kit.blob(0.3, m), 0, 1.35, 0.05)); }
    else { for (let i = 0; i < 5; i++) { const c = kit.cone(0.16, 0.6, m, 4); const a = (i / 5) * Math.PI * 2; c.position.set(Math.sin(a) * 0.3, 0.9 + Math.cos(a) * 0.3, 0); c.rotation.z = -a; s.add(c); } s.add(atP(ball(kit, 0.22, m), 0, 0.9, 0)); }
    g.userData.fitSolids = 'replace'; return g; },
  (part) => { const look = SCULPT.includes(part?.props?.look) ? part.props.look : 'swan'; const [r, h] = { swan: [0.45, 0.65], fiddle: [0.32, 1.4], yeti: [0.45, 1.6], star: [0.4, 1.4] }[look]; return [box(1.3, 0.5, 1.3), cyl(r, h, [0, 0.5, 0])]; }, { props: { look: { type: 'select', label: 'Look', options: SCULPT, default: 'swan' } }, tags: ['decor', 'sculpture', 'ice', 'festival'] });
// Yeti totem
const totem = sc('frost_yeti_totem', 'Yeti Totem', 'A carved pine totem of stacked yeti faces with a woolly scarf', [1.2, 4, 1.2],
  (part, kit) => { const g = kit.group(); const F = T(kit); for (let i = 0; i < 3; i++) { const b = kit.cyl(0.5, 0.55, 1.2, i % 2 ? C.woodDark : C.wood, 10); b.position.y = i * 1.2; g.add(b); const e = F.eyes(i === 2 ? 'angry' : 'button'); e.position.set(0, i * 1.2 + 0.75, 0.5); g.add(e); const m = kit.box(0.4, 0.08, 0.06, C.ink); m.position.set(0, i * 1.2 + 0.35, 0.52); g.add(m); }
    for (const sx of [-1, 1]) { const w = kit.roundedBox(0.7, 0.18, 0.3, 0.06, C.wood); w.position.set(sx * 0.75, 3.1, 0); g.add(w); }
    const cap = kit.blob(0.6, C.snow, undefined, 1, 0.35, 1); cap.position.y = 3.6; g.add(cap); const sc2 = kit.torus(0.52, 0.09, C.wool); sc2.rotation.x = Math.PI / 2; sc2.position.y = 2.35; g.add(sc2); return g; },
  () => [cyl(0.55, 3.7)], { tags: ['decor', 'totem', 'yeti', 'wood'] });
// Ski fence: repeats posts along its length (more pickets when stretched, never fatter ones)
const skiFence = sc('frost_ski_fence', 'Ski Fence', 'Red-and-white ski-run fence (stretch it: more panels, never wider ones). Blocks wind and walkers', [6, 1.2, 0.3],
  (part, kit) => kit.repeatAlong((i) => { const g = kit.group(); g.add(kit.cyl(0.05, 0.05, 1.2, C.woodDark, 6)); const p = kit.box(1.4, 0.5, 0.04, i % 2 ? C.wool : C.snow); p.position.set(0.75, 0.55, 0); g.add(p); return g; }, 6, 1.5, { axis: 'x', scale: S(part), from: -3 }),
  () => [box(6, 1.05, 0.1)], { scaleMode: 'xyz', tags: ['fence', 'wall', 'decor', 'ski'] });
// Ice-fishing hut
const fishHut = sc('frost_ice_fishing_hut', 'Ice-Fishing Hut', 'A tiny red hut with a stovepipe and a fishing hole beside it', [3, 3, 3],
  (part, kit) => { const g = kit.group(); const h = kit.roundedBox(2.2, 1.8, 2.2, 0.08, C.wool); g.add(h); const roof = kit.box(2.6, 0.18, 2.6, C.snow); roof.position.y = 1.85; roof.rotation.z = 0.12; g.add(roof);
    const door = kit.box(0.7, 1.2, 0.06, C.woodDark); door.position.set(0, 0, 1.11); g.add(door); const pipe = kit.cyl(0.1, 0.1, 0.9, C.metal, 8); pipe.position.set(0.6, 1.9, -0.4); g.add(pipe);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.4, 18).rotateX(-Math.PI / 2), kit.mat(0x1a4a6a)); hole.position.set(1.2, 0.02, 1.4); g.add(hole); const rim = kit.torus(0.42, 0.06, C.snow); rim.rotation.x = Math.PI / 2; rim.position.set(1.2, -0.04, 1.4); g.add(rim);
    const rod = kit.cyl(0.02, 0.02, 1.2, C.wood, 4); rod.position.set(1.0, 0.1, 1.2); rod.rotation.z = 0.6; g.add(rod); g.userData.fitSolids = 'replace'; return g; },
  () => [box(2.2, 1.95, 2.2)], { tags: ['building', 'hut', 'fishing', 'decor', 'village'] });
// Lantern string between two poles
const lanternString = sc('frost_lantern_string', 'Lantern String', 'Festival lanterns strung between two posts (glow at night)', [6, 3, 0.4],
  (part, kit) => { const g = kit.group(); for (const x of [-3, 3]) { const p = kit.cyl(0.07, 0.09, 3, C.woodDark, 6); p.position.x = x; g.add(p); }
    const pts = []; for (let i = 0; i <= 12; i++) { const x = -3 + i / 2; pts.push(new THREE.Vector3(x, 2.9 - 0.5 * (1 - (x / 3) ** 2), 0)); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.02, 4), kit.mat(C.ink)));
    for (let i = 1; i < 6; i++) { const x = -3 + i; const l = lanternBall(kit, [C.gold, C.wool, C.aurora][i % 3], 0.14); l.position.set(x, 2.55 - 0.5 * (1 - (x / 3) ** 2), 0); g.add(l); } g.userData.fitSolids = 'replace'; return g; },
  () => [cyl(0.1, 3, [-3, 0, 0]), cyl(0.1, 3, [3, 0, 0])], { tags: ['decor', 'lantern', 'light', 'festival'] });
// Snow-laden pine: bump it (or hit it) and it shakes its snow down in a puff
class ShakePine extends Entity {
  constructor(part, ctx) { super(part, ctx); this.crown = this.object3D.getObjectByName('crown'); this.wob = 0; this.t = 0; this.cool = 0; }
  update(dt) { this.t += dt; this.wob *= Math.exp(-dt * 4); this.cool -= dt; if (this.crown) this.crown.rotation.z = Math.sin(this.t * 18) * 0.06 * this.wob; }
  shakeIt() { if (this.cool > 0) return; this.cool = 1.5; this.wob = 1; try { this.ctx.particles?.burst?.('poof', this.pos.clone().setY(this.pos.y + 3), { count: 22, color: 0xffffff }); this.ctx.audio?.play?.('poof', { pos: this.pos, volume: 0.4 }); this.ctx.events?.emit?.('frostPineShaken', { entity: this }); } catch (e) {} }
  onPlayerContact(p, c) { if (c?.kind !== 'ground') this.shakeIt(); }
  onHit() { this.shakeIt(); return true; }
}
const ladenPine = sc('frost_laden_pine', 'Snow-Laden Pine', 'A big pine heavy with snow: bump or hit it and the snow tumbles off in a puff (can hide a secret on its branches)', [3, 6, 3],
  (part, kit) => { const g = kit.group(); const cr = kit.group(); cr.name = 'crown'; g.add(cr); cr.add(pine(kit, 6, true)); for (let i = 0; i < 3; i++) { const s = kit.blob(0.8 - i * 0.18, C.snow, undefined, 1.5, 0.35, 1.5); s.position.y = 2.2 + i * 1.3; cr.add(s); } return g; },
  () => [cyl(0.4, 6)], { create: (part, ctx) => new ShakePine(part, ctx), tags: ['tree', 'pine', 'snow', 'decor', 'shake'] });
// Summit cairn (a peak marker; flag on top)
const cairn = sc('frost_summit_cairn', 'Summit Cairn', 'A stacked-stone cairn with a summit pennant: mark a peak', [1.8, 2.6, 1.8],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 5; i++) { const r = rockLump(kit, 0.75 - i * 0.12, C.rock, 1, 0.55, 1, i === 4); r.position.y = i * 0.38; g.add(r); } const f = flag(kit, C.wool, 1.6); f.position.y = 1.7; g.add(f); return g; },
  () => [cyl(0.7, 1.8)], { tags: ['peak', 'summit', 'rock', 'marker', 'decor'] });
// Knife-edge ridge: a long narrow granite crest (balance walk)
const ridge = sc('frost_knife_ridge', 'Knife-Edge Ridge', 'A long, narrow snowy granite crest: a balance walk with steep sides', [3, 3, 10],
  (part, kit) => { const geo = new THREE.BoxGeometry(3, 1, 10, 16, 1, 4); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) > 0 ? Math.max(0.05, 3 * (1 - Math.min(1, Math.abs(x) / 1.5)) ** 0.7) : 0); } geo.computeVertexNormals();
    const m = kit.soilInfo('frost_granite'); return kit.terrain(geo, { top: 3, scale: S(part), topMat: m.top, sideMat: m.side, topThreshold: 0.35 }); },
  () => [surface(3, 3, 10, (u) => Math.max(0.02, (1 - Math.abs(u)) ** 0.7))], { scaleMode: 'xyz', tags: ['ridge', 'crest', 'balance', 'mountain'] });

export const LAND2 = [crevasse, serac, cornice, logBridge, ropeBridge, sculpture, totem, skiFence, fishHut, lanternString, ladenPine, cairn, ridge];
