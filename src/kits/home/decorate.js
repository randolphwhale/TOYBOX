// W3-07 Home kit: zones (home_plot, home_room), placed furniture with working verbs, and the in-play DECORATE mode.
//
// Zones. A plot (outdoor, optional picket fence: wall items hang on it) or a room (indoor, wall + floor finishes, ceiling items).
//   Each zone keeps its layout in the save: home.plots[key] = { items: [[fid, x, y, z, yawDeg, layer, variant]], wall, floor }
//   (zone-local metres; then the song, and the id of the piece in the level it came from, whose settings and books it keeps). Furniture a maker put inside a zone in the editor is ADOPTED on the first run (it becomes the starting
//   layout and can be moved); after that the saved layout wins. Placed pieces are real entities (ctx.spawn('home_f_<id>')).
// Decorate mode (interact inside a zone, or the plot sign): a top-down camera over the zone, the world keeps running, the hero waits.
//   Hand = the piece you are placing (from Storage, or picked up from the room). Grid snap 0.5 m and 90 degree turns; hold
//   tiptoe for free placement (5 cm, 15 degrees). Layers: rug (under everything), floor, surface (stacks on tables / desks /
//   counters, anything with a top), wall (room walls or the plot fence), ceiling (rooms). Finishes (w:*) repaint walls / floors.
//   Undo / redo (40 steps, whole-zone snapshots incl. storage). Keyboard: menu directions move the cursor, confirm places /
//   picks up, tab keys turn, page keys pick from Storage, alt1 undo, alt2 picks up / puts away, back leaves. Mouse: point,
//   left-click place / pick up, right-click pick up / put away, wheel turns.
import * as THREE from 'three';
import { FURNITURE, furn } from '../../parts/kit_home.js';
import { buildFurniture } from './models/furniture.js';
import { liftPage } from '../../successor/models/world/_page.js';
import { finishMat, finishInfo, metreUV } from './finishes.js';
import { roomDims, ROOM_T } from './meshes.js';
import { FISH, BUGS, itemInfo, timeMatches, weatherMatches, HABITAT_LABEL } from './data/nature.js';
import { fishMesh, bugMesh } from './models/critters.js';
import { createDecorUi } from '../../ui/home/decorui.js';
import { consumePress } from '../../play/Input.js';
import { sitOn, sleepOn, readBooks, readLabel } from '../../systems/fixtures.js';
import { isReadable } from '../../systems/books.js';
import { isAutoLight, lightState, playBox, stopBox, tickBox } from '../../systems/plainFurniture.js';

const P = (ent) => ent?.part?.props || {};
const num = (ent, k, d, lo = -Infinity, hi = Infinity) => { const v = Number(P(ent)[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (ent, k, d) => (typeof P(ent)[k] === 'string' && P(ent)[k] ? P(ent)[k] : d);
const DEG = Math.PI / 180;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const UNDO_MAX = 40;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const snap = (v, s) => Math.round(v / s) * s;
const wrapDeg = (a) => ((Math.round(a) % 360) + 360) % 360;

// starter layouts (zone-local, plot origin centre): [fid, x, z, yawDeg]
const LAYOUTS = {
  bakery:[['village_pie',-1.65,-.1,0],['village_loaf',-.3,-.1,0],['base_stove',-2.9,-2.1,0],['village_flour',-1.7,-2.1,0],['village_rack',0,-2.1,0],['base_round_table',2.3,0,0],['base_stool',2.3,1,180],['base_stool',2.3,-1,0],['clover_plant',3.1,2,0]],
  lounge:[['clover_rug',0,0,0],['clover_sofa',0,-1.6,0],['clover_table',0,-.2,0],['clover_music',0,-.2,0,'surface'],['clover_plant',3,-2,0],['clover_lamp',-2,-2,0],['base_armchair',2.3,.3,-90]],
  workshop:[['base_plain_desk',-2,-2,0],['base_stool',-2,-1,0],['base_bookcase',1,-2,0],['base_chest',2.6,-2,0],['base_counter',2.6,.5,-90]],
  starter: [['base_pine_bed', -3.5, -3, 0], ['base_round_table', 0, -2.5, 0], ['base_stool', 0.8, -2.5, -90], ['base_lantern', 0, -2.5, 0, 'surface'], ['base_chest', 3.2, -3.5, 0], ['base_picnic', 0, 0.5, 0], ['base_campfire', 3, 1.5, 0]],
  cosy: [['clover_bed', -3.5, -3, 0], ['clover_side', -2.3, -3.6, 0], ['clover_tlamp', -2.3, -3.6, 0, 'surface'], ['clover_rug', 0, -1, 0], ['clover_sofa', 0, -3.5, 0], ['clover_table', 0, -1, 0],
    ['clover_music', 0.4, -1, 0, 'surface'], ['clover_chair', -1.2, -1, 90], ['clover_chair', 1.2, -1, -90], ['clover_plant', 3.5, -3.6, 0], ['clover_chest', 3, -1.8, -90], ['base_well', 3.8, 2.5, 0], ['base_garden_bench', -3.5, 2.5, 0]],
};
const STARTER_BAG = ['base_pine_bed', 'base_round_table', 'base_stool', 'base_lantern', 'base_chest', 'base_plain_sofa', 'base_floor_lamp', 'clover_rug'];

export function attachDecor(H) {
  const ctx = H.ctx, kit = ctx.kit, home = H.home;
  const D = { active: false, zone: null, hand: null, sel: 0, tab: 'storage', msg: '', undo: [], redo: [], cursor: { x: 0, z: 0 }, yaw: 0, fine: false, view: 0 };
  const scene = (o) => { if (o && ctx.root) ctx.root.add(o); return o; };
  const unscene = (o) => o?.parent?.remove(o);
  const player = () => { const p = ctx.player; return p && !p.dead ? p : null; };

  // ================================================================== zones
  const zones = new Map(); // key -> zone
  const uniqueKey = (name) => { let k = name, i = 2; while (zones.has(k)) k = name + ' #' + i++; return k; };
  function makeZone(kind, ent, c) {
    const isRoom = kind === 'room';
    const dims = isRoom ? roomDims(ent.part) : null;
    const z = {
      kind, ent, c, key: uniqueKey(str(ent, 'name', isRoom ? 'Room' : 'My Plot')), live: [],
      W: isRoom ? dims.W - 2 * ROOM_T : num(ent, 'w', 12, 4, 32), D: isRoom ? dims.D - 2 * ROOM_T : num(ent, 'd', 10, 4, 32),
      H: isRoom ? dims.H : 0, floorY: isRoom ? 0.2 : 0.02, fence: !isRoom && P(ent).fence !== false, cut: isRoom ? dims.cut : true, door: isRoom ? dims.door : 'front',
      get yaw() { return ent.yaw || 0; },
      data() { return home.plots[z.key] || (home.plots[z.key] = { items: [], wall: null, floor: null }); },
      toLocal(v, out = { x: 0, z: 0 }) { const dx = v.x - ent.pos.x, dz = v.z - ent.pos.z, c0 = Math.cos(-z.yaw), s0 = Math.sin(-z.yaw); out.x = dx * c0 + dz * s0; out.z = -dx * s0 + dz * c0; return out; },
      toWorld(x, y, zz, out = new THREE.Vector3()) { const c0 = Math.cos(z.yaw), s0 = Math.sin(z.yaw); return out.set(ent.pos.x + x * c0 + zz * s0, ent.pos.y + y, ent.pos.z - x * s0 + zz * c0); },
      contains(v, pad = 0) { const l = z.toLocal(v); return Math.abs(l.x) <= z.W / 2 + pad && Math.abs(l.z) <= z.D / 2 + pad && v.y > ent.pos.y - 1.5 && v.y < ent.pos.y + Math.max(4, z.H + 1); },
      area() { return z.W * z.D; },
    };
    if(ent.part.type.startsWith('home_house_') && P(ent).independent!==false){
      const storageKey = '@house/'+(ctx.gameInfo?.levelId||ctx.level?.name||'')+'/'+ent.part.id;
      z.data=()=>home.plots[storageKey] ||= {items:[],wall:null,floor:null};
      z.storageKey=storageKey;
    }
    zones.set(z.key, z);
    return z;
  }
  D.zones = () => [...zones.values()];
  D.zoneAt = (pos) => { let best = null; for (const z of zones.values()) if (z.contains(pos) && (!best || z.area() < best.area())) best = z; return best; };
  D.placedCount = () => { let n = 0; for (const z of zones.values()) n += z.data().items.length; return n; };
  D.isPlaced = (fid) => { for (const z of zones.values()) if (z.data().items.some((r) => r[0] === fid)) return true; return false; };
  D.catalogue = () => { const plot = H.first('plot'); const sets = plot ? str(plot.ent, 'sets', 'all') : 'all'; if (sets === 'all') return FURNITURE; const ok = new Set(sets.split(',').map((s) => s.trim()).concat('base')); return FURNITURE.filter((f) => ok.has(f.set)); };
  D.freeMode = () => { if(D.zone?.ent.part.type.startsWith('home_house_')) return str(D.zone.ent,'furniture','free')==='free'; const plot = H.first('plot'); return !!plot && str(plot.ent, 'furniture', 'owned') === 'free'; };
  D.maxItems = () => { const plot = H.first('plot'); return plot ? num(plot.ent, 'maxItems', 80, 5, 200) : 80; };

  // ---- spawning a zone's layout
  function spawnRec(z, rec) {
    const [fid, x, y, zz, yawD, , variant] = rec; const f = furn(fid); if (!f) return null;
    const pos = z.toWorld(x, y, zz);
    // a piece the maker put in the level keeps what they set on it: its books, its lamp mode, whether it is solid
    const from = rec[8] ? ctx.level?.parts?.find((p) => p.id === rec[8] && p.type === f.part) : null, own = {};
    for (const [k, v] of Object.entries(from?.props || {})) if (!['homeUse', '$hidden', '$motion', '$pid'].includes(k)) own[k] = v;
    const e = ctx.spawn?.(f.part, { pos: [pos.x, pos.y, pos.z], yaw: (z.yaw / DEG) + (yawD || 0), ...(Array.isArray(from?.scale) ? { scale: from.scale } : {}), props: { ...own, variant: variant | 0, placed: z.key, song:rec[7] || '' } });
    if (e) z.live.push({ rec, ent: e });
    return e;
  }
  function clearLive(z) { for (const l of z.live) { try { ctx.despawn?.(l.ent); } catch (e) {} } z.live.length = 0; }
  function rebuild(z) { clearLive(z); for (const rec of z.data().items) spawnRec(z, rec); applyFinish(z); }
  D.rebuild = rebuild;
  // adopt editor-placed furniture inside the zone (first run) or hide it (the saved layout wins)
  function adopt(z, first) {
    const out = [];
    // both kinds: pieces that already work as home furniture and plain ones
    const found = [...H.list('furniture').map((c) => [c.ent, c.f]), ...[...(ctx._plainFurniture || [])].map((e) => [e, e.plain?.f])];
    for (const [e, f] of found) {
      if (!e || e.part?.props?.placed || e.alive === false || !e.part || e.part.spawned) continue;
      if (D.zoneAt(e.pos) !== z) continue;
      if (!f) continue;
      if (first) { const l = z.toLocal(e.pos); out.push([f.id, round2(l.x), round2(e.pos.y - z.ent.pos.y), round2(l.z), wrapDeg(((e.yaw || 0) - z.yaw) / DEG), f.layer, num(e, 'variant', 0, 0, 2) | 0, str(e,'song',''), e.part.id || '']); }
      ctx.despawn?.(e);
    }
    return out;
  }
  const round2 = (v) => Math.round(v * 100) / 100;
  function begin(z) {
    const first = !home.plots[z.storageKey || z.key];
    const d = z.data();
    const adopted = P(z.ent).adopt === false ? [] : adopt(z, first);
    if (first) {
      d.items = adopted;
      const lay = LAYOUTS[str(z.ent,'layout',z.ent.part.type==='home_house_bakery'?'bakery':'none')];
      if (lay && !adopted.length) for (const [fid, x, zz, yawD, onTop] of lay) { const f = furn(fid); if (!f || Math.abs(x) > z.W / 2 - 0.3 || Math.abs(zz) > z.D / 2 - 0.3) continue; let y = z.floorY; if (onTop) { const under = d.items.find((r) => furn(r[0])?.top > 0 && Math.abs(r[1] - x) < 0.5 && Math.abs(r[3] - zz) < 0.5); if (under) y = under[2] + furn(under[0]).top; } d.items.push([fid, x, y, zz, yawD, f.layer, 0]); }
    }
    rebuild(z);
  }

  // ---- finishes (rooms: walls + floor; plots: a ground patch)
  function applyFinish(z) {
    const d = z.data();
    if (z.kind === 'room') {
      const wall = d.wall || str(z.ent, 'wall', 'wall_cream'), floor = d.floor || str(z.ent, 'floor', 'floor_oak');
      z.ent.object3D?.traverse?.((m) => { if (m.isMesh && m.userData.fin) { const face=P(z.ent)['wall_'+m.userData.side]; const want = finishMat(m.userData.fin === 'wall' ? (!d.wall && face && face!=='inherit' ? face : wall) : floor); if (m.material !== want) m.material = want; } });
    } else {
      if (z.ground) { unscene(z.ground); z.ground.geometry.dispose(); z.ground = null; }
      if (!d.floor) return;
      const geo = new THREE.BoxGeometry(z.W - 0.1, 0.04, z.D - 0.1); geo.translate(0, 0.02, 0); const m = finishMat(d.floor); metreUV(geo, m.userData?.metres || 1);
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.userData.noBatch = true;
      z.toWorld(0, -0.015, 0, mesh.position); mesh.rotation.y = z.yaw; z.ground = scene(mesh);
    }
  }

  // ================================================================== zone factories
  H.factories.plot = (ent) => {
    const z = makeZone('plot', ent, null);
    const c = {
      zone: z, climate: str(ent, 'climate', 'mild'), weatherMode: str(ent, 'weather', 'daily'),
      begin() {
        // the clock: dayMinutes real minutes per in-game day (0 = clock off, time stands still at startHour)
        const mins = num(ent, 'dayMinutes', 24, 0, 240), start = num(ent, 'startHour', 8, 0, 23.9); const gk = 'plot:' + z.key;
        const resume = H.persistent && home.given[gk] && Number.isFinite(home.hour) ? home.hour : start; // a saved game goes on where it stopped
        try { if (ctx.clock?.configure && !ctx.sky?.owns) { if (mins > 0) ctx.clock.configure({ start: resume, dayLength: mins * 60 }); else ctx.clock.configure({ start: resume, speed: 0 }); } } catch (e) {}
        // the four tools and the starting purse (once per save)
        const tools = str(ent, 'tools', 'all');
        if (tools !== 'none') for (const t of ['home_rod', 'home_net', 'home_shovel', 'home_can']) if (tools === 'all' || tools.includes(t.slice(5))) { try { if (!ctx.equipment?.has?.(t)) ctx.equipment?.give?.(t); } catch (e) {} }
        if (!home.given[gk]) {
          home.given[gk] = true;
          const sp = num(ent, 'sparks', 500, 0, 99999); if (sp) H.addSparks(sp, 'start');
          if (str(ent, 'storage', 'starter') === 'starter') for (const fid of STARTER_BAG) H.bag.add('f:' + fid, 1);
          for (const s of ['seed_turnip', 'seed_turnip', 'seed_sunflower', 'seed_strawberry']) if (H.factories.garden && H.list('garden').length) H.bag.add(s, 1);
        }
        H.applyWeather();
        begin(z);
      },
      interact: {
        range: 99, priority: 1.6, ambient: true,
        pos: () => player()?.pos || ent.pos,
        when: () => { const p = player(); return !!p && P(ent).decorate !== false && D.zoneAt(p.pos) === z; },
        label: () => 'Decorate ' + z.key,
        act: () => D.open(z),
      },
      dispose() { clearLive(z); if (z.ground) unscene(z.ground); zones.delete(z.key); },
    };
    z.c = c;
    return c;
  };
  H.factories.room = (ent) => {
    const z = makeZone('room', ent, null);
    const roof=ent.object3D?.getObjectByName('house:roof');
    const front=ent.object3D?.getObjectByName('house:front');
    const c = {
      zone: z,
      tick: !roof ? null : () => {
        const pl=player();
        const cut=(D.active && D.zone===z) || (P(ent).cutRoof!==false && pl && z.contains(pl.pos,.3) && pl.pos.y < ent.pos.y+3.2);
        roof.visible=!cut;
        if(front)front.visible=!cut;
      },
      interact: { range: 99, priority: 1.7, ambient: true, pos: () => player()?.pos || ent.pos, when: () => { const p = player(); return !!p && P(ent).decorate !== false && D.zoneAt(p.pos) === z; }, label: () => 'Decorate ' + z.key, act: () => D.open(z) },
      dispose() { clearLive(z); zones.delete(z.key); },
    };
    z.c = c;
    H.onStart.push(() => begin(z));
    return c;
  };

  // ================================================================== furniture (verbs)
  const daily = (key) => { if (home.daily[key] === H.day) return false; home.daily[key] = H.day; return true; };
  const rareNow = () => { const now = [...FISH, ...BUGS].filter((x) => timeMatches(x.when, H.phase) && weatherMatches(x.wx, H.weatherKind) && (x.rarity === 'rare' || x.rarity === 'legend') && !home.rec[x.id]); return now[Math.floor(Math.random() * now.length)] || null; };
  H.factories.furniture = (ent) => {
    const f = furn(ent.part?.type); if (!f) return null;
    const o3 = ent.object3D; const page = o3?.getObjectByName?.('page'); const glows = []; const anims = [];
    o3?.traverse?.((m) => { if (/^glow/.test(m.name || '')) glows.push(m); if (/^anim/.test(m.name || '')) anims.push(m); });
    const autoLight=f.verb==='light' && isAutoLight(ent);
    const lit=()=>lightState(ent,ctx,H.phase==='dusk'||H.phase==='night');
    const key = 'f|' + f.id + '|' + Math.round(ent.pos.x * 2) + ',' + Math.round(ent.pos.z * 2);
    const c = {
      f, verb: f.verb, on: true, t: 0, spin: 0, tank: null,
      label() { return lab(c); },
      tick(dt) {
        c.t += dt; if (page) liftPage(page, c.t);
        if(autoLight){
          const on=lit();
          if(on!==c.on){c.on=on;for(const g of glows)g.visible=on}
        }
        if (c.spin > 0) { c.spin = Math.max(0, c.spin - dt); for (const a of anims) a.rotation.y += dt * 3; }
        else if (f.verb === 'clock') { for (const a of anims) a.rotation.z = -((H.hour % 12) / 12) * Math.PI * 2; }
        else if (/disco|carousel|railway|mobile|globe/.test(f.id)) { for (const a of anims) a.rotation.y += dt * 0.6; }
        tickBox(ctx, c, ent, f, dt);
        if (c.tank) c.tank.tick(dt);
      },
      interact: f.verb && !autoLight && !(f.verb === 'read' && !isReadable(ent.part)) && !(f.verb === 'sit' && P(ent).canSit === false) ? { range: Math.max(1.6, Math.max(f.size[0], f.size[2]) * (ent.scale?.x||1) * 0.6 + 1.1), label: () => lab(c), act: () => verb(c, ent) } : null,
      dispose() { if(c.music)stopBox(ctx,c); if (c.tank) c.tank.dispose(); },
    };
    if (f.verb === 'light') { c.on = autoLight?lit():P(ent).lit !== false; for (const g of glows) g.visible = c.on; }
    if (f.verb === 'aquarium' || f.verb === 'terrarium') c.tank = tankFill(c, ent, f.verb === 'aquarium' ? 'fish' : 'bug');
    return c;
  };
  function lab(c) {
    const f = c.f; const V = f.verb;
    if (c.ent.def?.books && isReadable(c.ent.part)) return readLabel(c.ent);
    switch (V) {
      case 'petcare': return 'Rest your lead pet';
      case 'sleep': if(ctx.clock?.calendar?.source==='computer')return 'Rest and recover'; return H.phase === 'night' || H.phase === 'dusk' ? 'Sleep till morning' : 'Sleep (skip to tomorrow)';
      case 'nap': return 'Nap (3 hours)';
      case 'light': return c.on ? 'Switch off' : 'Switch on';
      case 'music': return c.music ? 'Stop the music' : 'Play music';
      case 'daily': return home.daily['f|' + f.id + '|' + Math.round(c.ent.pos.x * 2) + ',' + Math.round(c.ent.pos.z * 2)] === H.day ? 'Come back tomorrow' : 'Collect';
      case 'fish': return 'Fish here with the rod';
      default: return (VERB[V] || 'Use') + ' ' + f.label;
    }
  }
  const VERB = { sit: 'Sit on', store: 'Open', display: 'Look at', cook: 'Cook at', clock: 'Check', desk: 'Use', wardrobe: 'Dress up at', bounce: 'Bounce on', aquarium: 'Look at', terrarium: 'Look at', hint: 'Ask the', weather: 'Sleep in', ride: 'Ride', toy: 'Play with', arcade: 'Play', hoop: 'Shoot at', snow: 'Shake', forecast: 'Look at', grow: 'Shine', butler: 'Talk to', bath: 'Wash in', mail: 'Check', save: 'Write in', read: 'Read at' };
  function verb(c, ent) {
    const f = c.f; const p = player(); const key = 'f|' + f.id + '|' + Math.round(ent.pos.x * 2) + ',' + Math.round(ent.pos.z * 2);
    if (ent.def?.books && isReadable(ent.part)) { readBooks(ent, ctx); return; }
    switch (f.verb) {
      case 'petcare': {
        const B=ctx.kits?.battle, pet=B?.store?.party?.[0];
        if(!pet){ H.toast('Bring a battle pet here to help it recover');return; }
        B.engine.healRec(pet); B.save(); H.sfx('star'); H.toast('Your lead pet feels refreshed!');return;
      }
      case 'sleep': lieDown(ent, () => H.sleep()); return;
      case 'nap': lieDown(ent, () => H.sleep({ hours: 3 })); return;
      case 'weather': H.panels?.choose?.('Tomorrow\'s weather', [['clear', 'Sunny'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog'], ['storm', 'Storm']], (k) => { H.chooseWeather(k); lieDown(ent, () => H.sleep()); }); return;
      case 'sit': sitOn(ent, ctx, { onSit: () => H.toast(daily(key + 'sit') && H.heal(1) ? 'Ahh, comfy. +1 heart' : 'Ahh, comfy') }); return;
      case 'light': if(c.interact===null)return; c.on = !c.on; o3vis(ent, c.on); if(P(ent).lightOutput)ctx.signals?.set(P(ent).lightOutput,c.on); H.sfx('ui', { pitch: c.on ? 1.4 : 0.9 }); return;
      case 'music': playBox(ctx,c,ent,H.toast); return;
      case 'store': H.panels?.storage?.(); return;
      case 'desk': case 'display': H.panels?.log?.(); return;
      case 'clock': H.toast(`${ctx.clock?.calendar ? ctx.clock.calendar.date + ' · ' + ctx.clock.calendar.season : 'Day '+H.day}, ${hhmm(H.hour)}. ${H.forecastLine()}`); return;
      case 'forecast': H.toast(H.forecastLine()); c.spin = 1.5; return;
      case 'cook': cook(f); return;
      case 'wardrobe': import('../../ui/hud/workshop.js').then((m) => { if (H.panelOpen) return; H.panelOpen = 'workshop'; m.openWorkshop({ inPlay: true, onClose: () => { H.panelOpen = null; } }); }).catch(() => H.toast('The wardrobe is stuck')); return;
      case 'bounce': if (p) { if (p.bounce) p.bounce(f.id.includes('grav') ? 24 : 18); else if (p.vel) p.vel.y = 18; H.sfx('spring'); H.fx('star', _v.copy(ent.pos).setY(ent.pos.y + f.size[1]), { count: 6 }); } return;
      case 'daily': {
        if (!daily(key)) { H.toast('Nothing yet. Come back tomorrow'); return; }
        const g = f.model==='pie'?'good_cake':/beehive/.test(f.id) ? 'good_honey' : /cakestand/.test(f.id) ? 'good_cake' : /toaster/.test(f.id) ? 'good_toast' : /well/.test(f.id) ? null : /sandbox/.test(f.id) ? 'good_clay' : 'good_toast';
        if (g) { H.bag.add(g, 1); H.toast(`You got ${H.nameOf(g)}!`); if (g === 'good_cake' && H.heal(1)) H.toast('A slice of cake: +1 heart'); }
        else { const sp = 50 + Math.floor(Math.random() * 6) * 50; H.addSparks(sp, 'well'); H.toast(`The wishing well gives ${sp} sparks`); }
        H.sfx('coin'); H.commit(); return;
      }
      case 'aquarium': case 'terrarium': H.toast(c.tank?.names() || (f.verb === 'aquarium' ? 'Catch fish to fill it' : 'Catch bugs to fill it')); return;
      case 'hint': { if (/portrait/.test(f.id)) { const vs = H.list('villager'); H.toast(vs.length ? vs.map((v) => `${v.name}: ${v.act}`).slice(0, 4).join(', ') : 'The portrait sees no one about'); return; } const x = rareNow(); H.toast(x ? `Psst... ${x.name} ${x.kind === 'fish' ? `bites in the ${HABITAT_LABEL[x.hab].toLowerCase()}` : 'is about'} right now` : 'Nothing rare about right now. Try at another time or weather'); return; }
      case 'ride': case 'toy': c.spin = 4; H.sfx('star', { volume: 0.4 }); H.fx('confetti', _v.copy(ent.pos).setY(ent.pos.y + f.size[1]), { count: 12 }); return;
      case 'arcade': case 'hoop': H.hud?.timingGame?.({ title: f.verb === 'hoop' ? 'Mini Hoop' : 'Spark Stack', rounds: 5, onDone: (score) => { const k = f.verb; const best = home.highs[k] || 0; if (score > best) { home.highs[k] = score; H.toast(`New high score: ${score}!`); H.commit(); } else H.toast(`Score ${score} (best ${best})`); if (score >= 4 && daily(key + 'prize')) H.addSparks(score * 20, 'arcade'); } }); return;
      case 'fish': H.toast(ctx.equipment?.has?.('home_rod') ? 'Hold your rod and cast into the basin' : 'You need a fishing rod'); return;
      case 'snow': { const w = ctx.weather; if (!w?.set) { H.toast('Shake shake!'); return; } const on = w.kind !== 'snow'; c.prevWx = on ? w.kind : c.prevWx; try { w.set(on ? 'snow' : c.prevWx || 'clear', { intensity: 0.8 }); } catch (e) {} return; }
      case 'grow': if (!daily(key)) { H.toast('The mirror needs to recharge. Tomorrow!'); return; } for (const g of H.list('garden')) g.grow?.(false, true); H.fx('sparkle', _v.copy(ent.pos).setY(ent.pos.y + 1.6), { count: 20 }); H.toast('Sunbeams! Your crops grew a day'); H.commit(); return;
      case 'butler': H.toast('Robot Butler: I water every crop at dawn. Beep.'); return;
      case 'bath': if (H.heal(99)) H.toast('Squeaky clean! Hearts full'); else H.toast('Squeaky clean!'); H.fx('splash', _v.copy(ent.pos).setY(ent.pos.y + 0.8), { count: 14 }); return;
      case 'mail': H.panels?.mail?.(); return;
      case 'save': H.commit(); try { ctx.save?.commit?.(); } catch (e) {} H.toast(H.persistent ? 'Dear diary... (your home is saved)' : 'Dear diary... (saved while this test runs)'); return;
      default: H.toast(f.desc);
    }
  }
  function lieDown(ent, asleep) { if (!sleepOn(ent, ctx, { asleep, ownFade: true })) asleep(); } // the home system has its own fade and morning
  function o3vis(ent, on) { ent.object3D?.traverse?.((m) => { if (/^glow/.test(m.name || '')) m.visible = on; }); }
  const hhmm = (h) => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return `${hh}:${String(mm).padStart(2, '0')}`; };
  function cook(f) {
    const fish = H.bag.list((i) => i.startsWith('fish_')).sort((a, b) => (a.info?.value || 0) - (b.info?.value || 0))[0];
    const crop = H.bag.list((i) => i.startsWith('crop_')).sort((a, b) => (a.info?.sell || 0) - (b.info?.sell || 0))[0];
    const bug = H.bag.list((i) => i.startsWith('bug_')).sort((a, b) => (a.info?.value || 0) - (b.info?.value || 0))[0];
    const brew = /cauldron/.test(f.id);
    if (brew && crop && (bug || fish)) { H.bag.take(crop.id); H.bag.take((bug || fish).id); H.bag.add('good_tonic', 1); H.stat('crafted'); H.toast(`Bubble bubble: a Tonic (${crop.info?.name} + ${(bug || fish).info?.name})`); H.sfx('star'); H.fx('steam', ctx.player?.pos, { count: 10 }); H.commit(); return; }
    if (fish && crop) { H.bag.take(fish.id); H.bag.take(crop.id); H.bag.add('good_meal', 1); H.stat('crafted'); H.toast(`You cooked a Cosy Meal (${fish.info?.name} + ${crop.info?.name})`); H.sfx('star'); H.fx('steam', ctx.player?.pos, { count: 10 }); H.commit(); return; }
    if (H.bag.count('good_meal') && H.heal(2)) { H.bag.take('good_meal'); H.toast('You ate a Cosy Meal: +2 hearts'); return; }
    H.toast(brew ? 'A tonic needs a crop and a bug or fish' : 'Cooking needs a fish and a crop');
  }
  // aquariums / terrariums: the newest catches swim inside
  function tankFill(c, ent, kind) {
    const f = c.f; const [w, h, d] = f.size; const hold = kit.group(); hold.position.y = h * 0.45; ent.object3D?.add(hold);
    const n = Math.max(1, Math.min(6, Math.round(w * 3)));
    const T = { items: [], key: '', t: 0,
      refresh() { const ids = Object.keys(home.rec).filter((k) => k.startsWith(kind + '_')).slice(-n); const k = ids.join(','); if (k === T.key) return; T.key = k; for (const it of T.items) hold.remove(it.m); T.items.length = 0; ids.forEach((idd, i) => { const info = itemInfo(idd); if (!info) return; const m = kind === 'fish' ? fishMesh(kit, info) : bugMesh(kit, info); const sc = Math.min(1, (w * 0.35) / Math.max(0.2, (info.size || 2) * 0.18)); m.scale.setScalar(kind === 'bug' ? 1.4 : sc); hold.add(m); T.items.push({ m, ph: i * 1.3, name: info.name }); }); },
      tick(dt) { T.t += dt; if (Math.floor(T.t) !== Math.floor(T.t - dt)) T.refresh(); for (const it of T.items) { const a = T.t * 0.6 + it.ph; it.m.position.set(Math.sin(a) * w * 0.32, Math.sin(a * 1.7) * h * 0.12, Math.cos(a * 0.7) * d * 0.2); it.m.rotation.y = Math.cos(a) > 0 ? Math.PI / 2 : -Math.PI / 2; } },
      names() { return T.items.length ? 'Swimming here: ' + T.items.map((i) => i.name).join(', ') : ''; },
      dispose() { ent.object3D?.remove(hold); },
    };
    T.refresh(); return T;
  }
  // daily passives: robot butler waters gardens, beehives cheer crops
  H.onDay.push(() => {
    if (H.list('furniture').some((c) => c.verb === 'butler')) for (const g of H.list('garden')) { const T = g.tiles?.(); if (T) { for (let k = 0; k < T.length; k++) if (T[k]?.[0]) T[k][2] = 1; g.refresh?.(); } }
  });

  // ================================================================== decorate mode
  const free = () => D.freeMode();
  D.stripList = () => {
    const out = [];
    if (D.tab === 'finishes') { for (const x of H.bag.list((i) => i.startsWith('w:'))) out.push({ id: x.id, n: x.n, fi: finishInfo(x.id.slice(2)), name: x.info?.name || finishInfo(x.id.slice(2))?.name }); return out; }
    if (free()) { for (const f of D.catalogue()) if (D.tab === 'storage' || f.set === D.tab) out.push({ id: 'f:' + f.id, n: Infinity, f, name: f.label }); return out; }
    for (const x of H.bag.list((i) => i.startsWith('f:'))) { const f = furn(x.id.slice(2)); if (f) out.push({ id: x.id, n: x.n, f, name: f.label }); }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  function snapshot(z) { const d = z.data(); const bag = {}; for (const [k, v] of Object.entries(home.bag)) if (k.startsWith('f:') || k.startsWith('w:')) bag[k] = v; return JSON.stringify({ items: d.items, wall: d.wall, floor: d.floor, bag, kept: home.kept, hand: D.hand?.src === 'world' ? { id: D.hand.f.id, variant: D.hand.variant, song: D.hand.song, from: D.hand.from } : null }); }
  function restore(z, s) {
    const o = JSON.parse(s); const d = z.data(); d.items = o.items; d.wall = o.wall; d.floor = o.floor;
    for (const k of Object.keys(home.bag)) if (k.startsWith('f:') || k.startsWith('w:')) delete home.bag[k];
    Object.assign(home.bag, o.bag); home.kept = o.kept || {};
    D.hand = o.hand ? { f: furn(o.hand.id), variant: o.hand.variant | 0, song: o.hand.song || '', from: o.hand.from || '', src: 'world', id: 'f:' + o.hand.id } : null; // a piece being moved is back in the hand
    rebuild(z); H.hud?.dirty(); setGhost();
  }
  const push = () => { if (!D.zone) return; D.undo.push(snapshot(D.zone)); if (D.undo.length > UNDO_MAX) D.undo.shift(); D.redo.length = 0; };
  D.doUndo = () => { const z = D.zone; if (!z || !D.undo.length) { say('Nothing to undo'); return; } putAwayHand(true); D.redo.push(snapshot(z)); restore(z, D.undo.pop()); say('Undone'); H.sfx('ui', { pitch: 0.8 }); D.ui?.render(); };
  D.doRedo = () => { const z = D.zone; if (!z || !D.redo.length) { say('Nothing to redo'); return; } putAwayHand(true); D.undo.push(snapshot(z)); restore(z, D.redo.pop()); say('Redone'); H.sfx('ui', { pitch: 1.2 }); D.ui?.render(); };
  const say = (m) => { D.msg = m; D.msgT = 2.5; D.ui?.render(); };

  // hand: { f, variant, src: 'bag' | 'free' | 'world', fin?: finishInfo }
  D.pick = (i) => {
    const list = D.stripList(); if (!list.length) { D.sel = 0; if (D.hand?.src !== 'world') D.hand = null; setGhost(); D.ui?.render(); return; }
    putAwayHand(false);
    D.sel = ((i % list.length) + list.length) % list.length; const it = list[D.sel];
    D.hand = it.fi ? { fin: it.fi, id: it.id, src: 'bag' } : { f: it.f, variant: 0, src: free() ? 'free' : 'bag', id: it.id };
    if (it.f && (it.f.layer === 'wall')) D.yaw = 0;
    setGhost(); D.ui?.render();
  };
  D.setTab = (t) => { D.tab = t; D.sel = 0; if (D.hand?.src !== 'world') { D.hand = null; setGhost(); } D.ui?.render(); };
  // a stored piece keeps its song and the maker's books: the next one of its kind to be placed gets them back
  const keep = (fid, song, from) => { if (song || (from && ctx.level?.parts?.find((p) => p.id === from)?.props?.readable)) (home.kept[fid] ||= []).push([song || '', from || '']); };
  function putAwayHand(silent) { // a piece picked up from the room goes back to storage
    const h = D.hand; if (!h || h.src !== 'world') return;
    if (!free()) H.bag.add('f:' + h.f.id, 1);
    keep(h.f.id, h.song, h.from);
    D.hand = null; setGhost(); if (!silent) say(`${h.f.label} put away`);
  }

  // ---- placement maths
  const fp = (f, yawD) => { const r = yawD * DEG; const c0 = Math.abs(Math.cos(r)), s0 = Math.abs(Math.sin(r)); return { w: f.size[0] * c0 + f.size[2] * s0, d: f.size[0] * s0 + f.size[2] * c0 }; };
  const recBox = (r) => { const f = furn(r[0]); if (!f) return null; const s = fp(f, r[4] || 0); return { x0: r[1] - s.w / 2, x1: r[1] + s.w / 2, z0: r[3] - s.d / 2, z1: r[3] + s.d / 2, y0: r[2], y1: r[2] + f.size[1], f, r }; };
  const hit = (a, b, m = 0.02) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.z0 < b.z1 - m && a.z1 > b.z0 + m;
  function roomsInPlot(z) { if (z.kind !== 'plot') return []; const out = []; for (const o of zones.values()) { if (o.kind !== 'room' || !z.contains(o.ent.pos, 1)) continue; const l = z.toLocal(o.ent.pos); const W = o.W + 2 * ROOM_T, Dd = o.D + 2 * ROOM_T; const r = (o.yaw - z.yaw); const c0 = Math.abs(Math.cos(r)), s0 = Math.abs(Math.sin(r)); const w = W * c0 + Dd * s0, d = W * s0 + Dd * c0; out.push({ x0: l.x - w / 2, x1: l.x + w / 2, z0: l.z - d / 2, z1: l.z + d / 2 }); } return out; }
  // -> { ok, why, x, y, z, yaw, layer, wall? }
  D.solve = (z, f, cx, cz, yawD, under) => {
    const items = z.data().items; const L = f.layer; const W2 = z.W / 2, D2 = z.D / 2;
    if (L === 'wall') {
      if (z.kind === 'plot' && !z.fence) return { ok: false, why: 'Hang wall items in a room (or on a fence)', x: cx, y: z.floorY, z: cz, yaw: 0, layer: L };
      // nearest wall (rooms: back / left / right, front too when it is not cut away)
      const sides = [['back', D2 + cz], ['left', W2 + cx], ['right', W2 - cx]]; if (z.kind === 'room' && !z.cut) sides.push(['front', D2 - cz]);
      sides.sort((a, b) => a[1] - b[1]); const side = sides[0][0];
      const w = f.size[0], d = f.size[2], h = f.size[1];
      const top = z.kind === 'room' ? z.H - 0.15 : 0.95; const y = z.floorY + (z.kind === 'room' ? clamp(1.55 - h / 2, 0.6, top - h) : clamp(0.75 - h / 2, 0.05, top));
      let x = cx, zz = cz, yaw = 0, len = z.kind === 'room' ? 0 : 0;
      if (side === 'back') { zz = -D2 + d / 2 + (z.kind === 'plot' ? -0.1 : 0); x = clamp(cx, -W2 + w / 2, W2 - w / 2); yaw = 0; len = W2; }
      else if (side === 'front') { zz = D2 - d / 2; x = clamp(cx, -W2 + w / 2, W2 - w / 2); yaw = 180; len = W2; }
      else if (side === 'left') { x = -W2 + d / 2 + (z.kind === 'plot' ? -0.1 : 0); zz = clamp(cz, -D2 + w / 2, D2 - w / 2); yaw = 90; len = D2; }
      else { x = W2 - d / 2 + (z.kind === 'plot' ? 0.1 : 0); zz = clamp(cz, -D2 + w / 2, D2 - w / 2); yaw = -90; len = D2; }
      if (z.kind === 'room' && side === z.door) { const along = side === 'back' || side === 'front' ? x : zz; if (Math.abs(along) < 0.7 + w / 2) return { ok: false, why: 'That is the doorway', x, y, z: zz, yaw, layer: L, side }; }
      const me = { x0: x - (yaw % 180 ? d : w) / 2, x1: x + (yaw % 180 ? d : w) / 2, z0: zz - (yaw % 180 ? w : d) / 2, z1: zz + (yaw % 180 ? w : d) / 2 };
      for (const r of items) { const fr = furn(r[0]); if (!fr || fr.layer !== 'wall' || r === under) continue; const b = recBox(r); if (hit(me, b) && y < b.y1 && y + h > b.y0) return { ok: false, why: 'Something hangs there', x, y, z: zz, yaw, layer: L, side }; }
      return { ok: true, x, y, z: zz, yaw, layer: L, side };
    }
    if (L === 'ceiling' && z.kind !== 'room') return { ok: false, why: 'Ceiling lights need a room', x: cx, y: z.floorY, z: cz, yaw: yawD, layer: L };
    const s = fp(f, yawD);
    const x = clamp(cx, -W2 + s.w / 2, W2 - s.w / 2), zz = clamp(cz, -D2 + s.d / 2, D2 - s.d / 2);
    const me = { x0: x - s.w / 2, x1: x + s.w / 2, z0: zz - s.d / 2, z1: zz + s.d / 2 };
    if (L!=='ceiling' && L!=='rug' && z.kind==='room' && z.door!=='none') {
      const block={front:me.z1>D2-1.2,back:me.z0< -D2+1.2,left:me.x0< -W2+1.2,right:me.x1>W2-1.2}[z.door];
      const inPath=z.door==='left'||z.door==='right'?me.z0<.92&&me.z1>-.92:me.x0<.92&&me.x1>-.92;
      if(block && inPath)return {ok:false,why:'Leave a path to the door',x,y:z.floorY,z:zz,yaw:yawD,layer:L};
    }
    if (s.w > z.W + 0.01 || s.d > z.D + 0.01) return { ok: false, why: 'Too big for this space', x, y: z.floorY, z: zz, yaw: yawD, layer: L };
    if (L === 'ceiling') { const y = z.floorY + z.H - f.size[1]; for (const r of items) { if (r === under || furn(r[0])?.layer !== 'ceiling') continue; if (hit(me, recBox(r))) return { ok: false, why: 'Too close to another light', x, y, z: zz, yaw: yawD, layer: L }; } return { ok: true, x, y, z: zz, yaw: yawD, layer: L }; }
    if (L === 'rug') { let n = 0; for (const r of items) { if (r !== under && furn(r[0])?.layer === 'rug' && hit(me, recBox(r))) n++; } for (const rb of roomsInPlot(z)) if (hit(me, rb)) return { ok: false, why: 'A room is in the way', x, y: z.floorY, z: zz, yaw: yawD, layer: L }; return { ok: true, x, y: z.floorY + 0.004 * (n + 1), z: zz, yaw: yawD, layer: L }; }
    // surface items stack on a top (table, desk, counter...) under their middle
    if (L === 'surface') {
      let host = null;
      for (const r of items) { if (r === under) continue; const fr = furn(r[0]); if (!fr || !(fr.top > 0) || fr.layer === 'wall') continue; const b = recBox(r); if (x > b.x0 && x < b.x1 && zz > b.z0 && zz < b.z1 && (!host || r[2] + fr.top > host[2] + furn(host[0]).top)) host = r; }
      if (host) {
        const hb = recBox(host); const y = host[2] + furn(host[0]).top;
        const xi = clamp(x, hb.x0 + s.w / 2, hb.x1 - s.w / 2), zi = clamp(zz, hb.z0 + s.d / 2, hb.z1 - s.d / 2); const m2 = { x0: xi - s.w / 2, x1: xi + s.w / 2, z0: zi - s.d / 2, z1: zi + s.d / 2 };
        for (const r of items) { if (r === under || r === host) continue; const b = recBox(r); if (!b || b.f.layer === 'rug' || b.f.layer === 'wall' || b.f.layer === 'ceiling') continue; if (hit(m2, b) && Math.abs(b.y0 - y) < 0.05) return { ok: false, why: 'No room on top', x: xi, y, z: zi, yaw: yawD, layer: L, host }; if (hit(m2, b) && b.y0 > y - 0.01 && b.y0 < y + f.size[1]) return { ok: false, why: 'No room on top', x: xi, y, z: zi, yaw: yawD, layer: L, host }; }
        return { ok: true, x: xi, y, z: zi, yaw: yawD, layer: L, host };
      }
    }
    for (const rb of roomsInPlot(z)) if (hit(me, rb)) return { ok: false, why: 'A room is in the way', x, y: z.floorY, z: zz, yaw: yawD, layer: L };
    for (const r of items) {
      if (r === under) continue; const b = recBox(r); if (!b) continue; const lr = b.f.layer;
      if (lr === 'rug' || lr === 'wall' || lr === 'ceiling') continue;
      if (b.y0 > z.floorY + 0.05) continue; // things on tops do not block the floor
      if (hit(me, b)) return { ok: false, why: `${b.f.label} is in the way`, x, y: z.floorY, z: zz, yaw: yawD, layer: L };
    }
    return { ok: true, x, y: z.floorY, z: zz, yaw: yawD, layer: L };
  };
  // put the hand down at the cursor
  D.place = () => {
    const z = D.zone, h = D.hand; if (!z || !h) return false;
    if (h.fin) return D.applyFinish(h);
    const s = D.solve(z, h.f, D.cursor.x, D.cursor.z, D.yaw);
    if (!s.ok) { say(s.why); H.sfx('ui', { pitch: 0.6 }); return false; }
    const d = z.data();
    if (h.src !== 'world' && d.items.length >= D.maxItems()) { say(`This home holds ${D.maxItems()} pieces`); return false; }
    if (h.src === 'bag' && H.bag.count('f:' + h.f.id) < 1) { say('None left in storage'); return false; }
    push();
    if (h.src === 'bag') H.bag.take('f:' + h.f.id, 1);
    const kept = h.src !== 'world' ? home.kept[h.f.id]?.pop() : null; if (kept) { if (!home.kept[h.f.id].length) delete home.kept[h.f.id]; }
    const rec = [h.f.id, round2(s.x), round2(s.y), round2(s.z), wrapDeg(s.yaw), s.layer, h.variant | 0, h.song || kept?.[0] || '', h.from || kept?.[1] || '']; d.items.push(rec); spawnRec(z, rec);
    H.sfx('pickup', { pitch: 1.2 }); H.fx('dust', z.toWorld(s.x, s.y, s.z), { count: 5 });
    H.stat('placed'); H.emit('homePlace', { id: h.f.id }); H.rule('placedFurniture', { id: h.f.id, count: D.placedCount() }); H.village?.checkRequests?.();
    if (h.src === 'world') { D.hand = null; setGhost(); }
    else if (h.src === 'bag' && H.bag.count('f:' + h.f.id) < 1) { D.hand = null; setGhost(); const list = D.stripList(); if (list.length) D.pick(Math.min(D.sel, list.length - 1)); }
    H.commit(); D.ui?.render(); return true;
  };
  // pick up the piece under the cursor (things on top come with... no: things on top fall to storage)
  D.pickUp = (rec) => {
    const z = D.zone; if (!z || !rec) return false;
    putAwayHand(true); push();
    const d = z.data(); const i = d.items.indexOf(rec); if (i < 0) return false; d.items.splice(i, 1);
    const f = furn(rec[0]); const top = f?.top > 0 ? rec[2] + f.top : -1;
    // anything standing on it goes to storage
    if (top > 0) { const b = recBox(rec); for (const r of [...d.items]) { const fr = furn(r[0]); if (fr?.layer === 'surface' && Math.abs(r[2] - top) < 0.05 && r[1] > b.x0 && r[1] < b.x1 && r[3] > b.z0 && r[3] < b.z1) { d.items.splice(d.items.indexOf(r), 1); if (!free()) H.bag.add('f:' + r[0], 1); keep(r[0], r[7], r[8]); dropLive(z, r); } } }
    dropLive(z, rec);
    D.hand = { f, variant: rec[6] | 0, song: rec[7] || '', from: rec[8] || '', src: 'world', id: 'f:' + f.id }; D.yaw = f.layer === 'wall' ? 0 : rec[4] || 0; D.cursor.x = rec[1]; D.cursor.z = rec[3];
    setGhost(); H.sfx('pickup'); D.ui?.render(); return true;
  };
  function dropLive(z, rec) { const i = z.live.findIndex((l) => l.rec === rec); if (i >= 0) { ctx.despawn?.(z.live[i].ent); z.live.splice(i, 1); } }
  D.store = () => { // alt2: put the hand away, or pick up and store what is under the cursor
    if (D.hand?.src === 'world') { putAwayHand(false); D.ui?.render(); return; }
    const rec = D.hover; if (rec) { D.pickUp(rec); putAwayHand(false); H.commit(); D.ui?.render(); return; }
    if (D.hand) { D.hand = null; setGhost(); D.ui?.render(); }
  };
  D.applyFinish = (h) => {
    const z = D.zone; const fi = h.fin; if (!fi) return false;
    const isWall = fi.kind === 'wall';
    if (isWall && z.kind !== 'room') { say('Wallpaper needs a room'); return false; }
    if (H.bag.count(h.id) < 1) { say('None left'); return false; }
    push();
    const d = z.data(); const prev = isWall ? d.wall : d.floor;
    H.bag.take(h.id, 1); if (prev) H.bag.add('w:' + prev, 1);
    if (isWall) d.wall = fi.id; else d.floor = fi.id;
    applyFinish(z); H.sfx('star', { volume: 0.4 }); say(`${fi.name} applied`); H.commit();
    if (H.bag.count(h.id) < 1) { D.hand = null; setGhost(); }
    D.ui?.render(); return true;
  };
  D.clearFinish = (which) => { const z = D.zone; if (!z) return; const d = z.data(); const prev = d[which]; if (!prev) return; push(); H.bag.add('w:' + prev, 1); d[which] = null; applyFinish(z); H.commit(); D.ui?.render(); };
  D.rotate = (dir) => { const st = D.fine ? 15 : 90; D.yaw = wrapDeg(D.yaw + dir * st); H.sfx('ui', { pitch: 1.5, volume: 0.3 }); };

  // ---- the visuals: ghost, grid, hover box, camera
  let ghost = null, ghostKey = '', grid = null, hoverBox = null, camHint = null;
  const ghostMats = new Map();
  const gmat = (m, ok) => { const k = m.uuid + (ok ? 1 : 0); let g = ghostMats.get(k); if (!g) { g = m.clone(); g.transparent = true; g.opacity = ok ? 0.72 : 0.5; g.depthWrite = false; if (!ok && g.color) g.color.lerp(new THREE.Color(0xff3030), 0.65); if (g.emissive) g.emissive.set(ok ? 0x000000 : 0x5a0000); g.userData = { ...g.userData, noBatch: true }; ghostMats.set(k, g); } return g; };
  function setGhost() {
    const h = D.hand; const key = h?.f ? h.f.id + '|' + (h.variant | 0) : '';
    if (key === ghostKey) return; ghostKey = key;
    if (ghost) { unscene(ghost); ghost = null; }
    if (!h?.f) return;
    try { ghost = buildFurniture(kit, h.f, h.variant | 0, { merge: false }); } catch (e) { ghost = kit.box(h.f.size[0], h.f.size[1], h.f.size[2], 0xffffff); }
    ghost.traverse((m) => { if (m.isMesh) { m.userData.base = m.material; m.castShadow = false; m.userData.noBatch = true; m.raycast = () => {}; } });
    ghost.userData.noBatch = true; ghost.renderOrder = 5; scene(ghost); ghost.userData.ok = null;
  }
  function paintGhost(ok) { if (!ghost || ghost.userData.ok === ok) return; ghost.userData.ok = ok; ghost.traverse((m) => { if (m.isMesh && m.userData.base) m.material = Array.isArray(m.userData.base) ? m.userData.base.map((x) => gmat(x, ok)) : gmat(m.userData.base, ok); }); }
  function makeGrid(z) {
    const pts = []; const W2 = z.W / 2, D2 = z.D / 2; const st = 0.5;
    for (let x = -W2; x <= W2 + 1e-6; x += st) pts.push(x, 0, -D2, x, 0, D2);
    for (let q = -D2; q <= D2 + 1e-6; q += st) pts.push(-W2, 0, q, W2, 0, q);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }));
    l.userData.noBatch = true; l.raycast = () => {}; l.renderOrder = 4; z.toWorld(0, z.floorY + 0.03, 0, l.position); l.rotation.y = z.yaw; return l;
  }
  function camFor(z) {
    const span = Math.max(z.W, z.D); const a = z.yaw + D.view * Math.PI / 2; const dist = span * 0.62 + 3, hgt = span * 0.75 + 3.5;
    const c0 = z.toWorld(0, z.floorY, 0);
    return { mode: 'fixed', priority: 95, blend: 0.5, pos: [c0.x + Math.sin(a) * dist, c0.y + hgt, c0.z + Math.cos(a) * dist], target: [c0.x + Math.sin(a) * span * 0.16, c0.y + 0.4, c0.z + Math.cos(a) * span * 0.16], /* aim a little in front: the zone sits above the bar */ allowManual: 'none', guard: false, source: 'home-decorate' }; // guard: false = frame the zone, not the hero (CameraRig)
  }
  function setCam() { try { if (camHint) ctx.camera?.clearHint?.(camHint, 0.3); camHint = ctx.camera?.hint?.(camFor(D.zone)) || null; } catch (e) { camHint = null; } }
  D.turnView = (dir = 1) => { D.view = (D.view + dir + 4) % 4; setCam(); };

  // ---- open / close
  D.open = (z) => {
    if (D.active || !z || H.panelOpen) return false;
    H.act?.cancel?.();
    D.active = true; D.zone = z; D.undo.length = 0; D.redo.length = 0; D.hand = null; D.view = 0; D.tab = 'storage'; D.msg = '';
    const p = player();
    // the camera rig always keeps the hero in frame, so the hero steps inside the zone (by its door) before the overhead view
    if (p && !z.contains(p.pos)) { try { const w = z.toWorld(0, z.floorY + 0.1, z.D / 2 - 1); p.teleport?.([w.x, w.y, w.z], z.yaw + Math.PI); } catch (e) {} }
    if (p) { const l = z.toLocal(p.pos); D.cursor.x = clamp(snap(l.x, 0.5), -z.W / 2, z.W / 2); D.cursor.z = clamp(snap(l.z, 0.5), -z.D / 2, z.D / 2); }
    grid = scene(makeGrid(z));
    setCam();
    try { D.ui = createDecorUi(D, H); } catch (e) { console.error('[home decor ui]', e); D.ui = null; }
    if (D.stripList().length) D.pick(0);
    H.sfx('ui', { pitch: 1.2 }); H.emit('homeDecorate', { zone: z.key, open: true });
    return true;
  };
  D.close = () => {
    if (!D.active) return; putAwayHand(true);
    D.active = false; ghostKey = ''; if (ghost) { unscene(ghost); ghost = null; }
    if (grid) { unscene(grid); grid.geometry.dispose(); grid = null; } if (hoverBox) { unscene(hoverBox); hoverBox = null; }
    try { if (camHint) ctx.camera?.clearHint?.(camHint, 0.5); } catch (e) {} camHint = null;
    try { D.ui?.dispose(); } catch (e) {} D.ui = null;
    H.commit(); H.emit('homeDecorate', { zone: D.zone?.key, open: false }); D.zone = null; D.hover = null;
  };

  // ---- pointer (the decor UI forwards canvas events here): ray -> zone-local point
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); const plane = new THREE.Plane();
  D.pointer = { has: false, x: 0, y: 0 };
  function pointerLocal(z, h) {
    const cam = ctx.camera?.camera; if (!cam || !D.pointer.has) return null;
    ndc.set(D.pointer.x, D.pointer.y); ray.setFromCamera(ndc, cam);
    // hovered piece (any layer)
    const objs = z.live.map((l) => l.ent.object3D).filter(Boolean);
    const hits = ray.intersectObjects(objs, true); let hov = null;
    if (hits.length) { const o = hits[0].object; for (const l of z.live) { let q = o; while (q && q !== l.ent.object3D) q = q.parent; if (q) { hov = l.rec; break; } } }
    let y = z.floorY;
    if (h?.f?.layer === 'surface' && hov && furn(hov[0])?.top > 0) y = hov[2] + furn(hov[0]).top;
    const wy = z.ent.pos.y + y; plane.set(_w.set(0, 1, 0), -wy);
    const pt = ray.ray.intersectPlane(plane, _v); if (!pt) return { hov, l: null };
    return { hov, l: z.toLocal(pt, {}) };
  }
  D.hoverAt = () => D.hover;
  D.click = (button) => {
    if (!D.active) return;
    if (button === 2) { D.store(); return; }
    if (D.hand) D.place(); else if (D.hover) D.pickUp(D.hover);
  };

  // ---- per-frame: keys (MenuNav through the UI), pointer, ghost
  D.frame = (dt) => {
    if (!D.active) return;
    const z = D.zone; if (!z || z.ent.alive === false) { D.close(); return; }
    if (D.msgT > 0) { D.msgT -= dt; if (D.msgT <= 0) { D.msg = ''; D.ui?.render(); } }
    const k = D.ui?.keys?.(dt) || {};
    D.fine = !!k.fine;
    if (k.back) { D.close(); return; }
    if (k.undo) D.doUndo(); if (k.redo) D.doRedo();
    if (k.tabPrev) D.rotate(-1); if (k.tabNext) D.rotate(1);
    if (k.pagePrev) D.pick(D.sel - 1); if (k.pageNext) D.pick(D.sel + 1);
    if (k.store) D.store();
    if (k.dx || k.dy) { // camera-relative cursor steps
      D.pointer.has = false; const st = D.fine ? 0.1 : 0.5; const a = D.view * Math.PI / 2; const rx = k.dx, rz = k.dy;
      D.cursor.x = clamp(D.cursor.x + (rx * Math.cos(a) + rz * Math.sin(a)) * st, -z.W / 2, z.W / 2); D.cursor.z = clamp(D.cursor.z + (-rx * Math.sin(a) + rz * Math.cos(a)) * st, -z.D / 2, z.D / 2);
    }
    let hov = null;
    if (D.pointer.has) { const r = pointerLocal(z, D.hand); if (r) { hov = r.hov; if (r.l) { const st = D.fine ? 0.05 : 0.5; D.cursor.x = clamp(D.fine ? snap(r.l.x, st) : snapFor(D.hand, r.l.x, st, 'x'), -z.W / 2, z.W / 2); D.cursor.z = clamp(D.fine ? snap(r.l.z, st) : snapFor(D.hand, r.l.z, st, 'z'), -z.D / 2, z.D / 2); } } }
    else { // keyboard: whatever stands under the cursor
      for (const r of z.data().items) { const b = recBox(r); if (b && D.cursor.x > b.x0 && D.cursor.x < b.x1 && D.cursor.z > b.z0 && D.cursor.z < b.z1 && (!hov || b.y0 > hov[2])) hov = r; }
    }
    if (hov !== D.hover) { D.hover = hov; showHover(z, hov); D.ui?.render(); }
    if (k.confirm) { if (D.hand) D.place(); else if (D.hover) D.pickUp(D.hover); }
    // ghost
    const h = D.hand;
    if (ghost && h?.f) {
      const s = D.solve(z, h.f, D.cursor.x, D.cursor.z, D.yaw);
      z.toWorld(s.x, s.y + 0.01, s.z, ghost.position); ghost.rotation.y = z.yaw + s.yaw * DEG; paintGhost(s.ok);
      ghost.position.y += Math.sin(H.time * 6) * 0.02;
      if (s.why !== D.why) { D.why = s.ok ? '' : s.why; D.ui?.render(); }
    } else if (D.why) { D.why = ''; D.ui?.render(); }
  };
  // grid snap keeps odd-sized pieces aligned to their edges (a 1.5 m bed snaps its sides to the grid, not its middle)
  function snapFor(h, v, st, axis) { if (!h?.f) return snap(v, st); const s = fp(h.f, D.yaw); const ext = axis === 'x' ? s.w : s.d; const half = ext / 2; const off = half - Math.floor(half / st) * st; return snap(v - off, st) + off; }
  function showHover(z, rec) {
    if (hoverBox) { unscene(hoverBox); hoverBox = null; }
    if (!rec) return; const l = z.live.find((q) => q.rec === rec); if (!l?.ent.object3D) return;
    const b = new THREE.Box3().setFromObject(l.ent.object3D); hoverBox = new THREE.Box3Helper(b, 0xffc61a); hoverBox.userData.noBatch = true; hoverBox.raycast = () => {}; scene(hoverBox);
  }
  // the Decorate key (Bindings 'decorate', default B) opens decorate mode for the zone the hero stands in, like the Interact prompt
  D.update = () => {
    if (D.active || ctx.paused || !consumePress(ctx.input, 'decorate')) return;
    const p = player(); const z = p && D.zoneAt(p.pos); if (z && P(z.ent).decorate !== false) D.open(z);
  };
  D.dispose = () => { D.close(); for (const z of zones.values()) { if (z.ground) unscene(z.ground); } zones.clear(); };
  return D;
}
