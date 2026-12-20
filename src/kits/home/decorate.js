// W3-07 Home kit: zones (home_plot, home_room), placed furniture with working verbs, and the in-play DECORATE mode.
//
// Zones. A plot (outdoor, optional picket fence: wall items hang on it) or a room (indoor, wall + floor finishes, ceiling items).
//   Each zone keeps its layout in the save: home.plots[key] = { items: [[fid, x, y, z, yawDeg, layer, variant]], wall, floor }
//   (zone-local metres). Furniture a maker put inside a zone in the editor is ADOPTED on the first run (it becomes the starting
//   layout and can be moved); after that the saved layout wins. Placed pieces are real entities (ctx.spawn('home_f_<id>')).
// Decorate mode (interact inside a zone, or the plot sign): a top-down camera over the zone, the world keeps running, the hero waits.
//   Hand = the piece you are placing (from Storage, or picked up from the room). Grid snap 0.5 m and 90 degree turns; hold
//   tiptoe for fine placement (10 cm steps, 15 degrees). Layers: rug (under everything), floor, surface (stacks on tables / desks /
//   counters, anything with a top), wall (room walls or the plot fence), ceiling (rooms). Finishes (w:*) repaint walls / floors.
//   Undo / redo (40 steps, whole-zone snapshots incl. storage). Keyboard: menu directions move the cursor, confirm places /
//   picks up, tab keys turn, page keys pick from Storage, alt1 undo, alt2 picks up / puts away, back leaves. Mouse: point,
//   left-click place / pick up, right-click pick up / put away, wheel turns.
import * as THREE from 'three';
import { FURNITURE, furn } from '../../parts/kit_home.js';
import {mechanism} from './mechanisms.js';
import {roomRide,ridePrompt} from './rides.js';
import {landing} from './landing.js';
import {planLayout} from './arrangements.js';
import {furnitureMotion} from './furnitureMotion.js';
import { buildFurniture } from './models/furniture.js';
import { finishMat, metreUV } from './finishes.js';
import { roomDims, ROOM_T } from './meshes.js';
import { FISH, BUGS, itemInfo, timeMatches, weatherMatches, HABITAT_LABEL } from './data/nature.js';
import { fishMesh, bugMesh } from './models/critters.js';
import { createDecorUi } from '../../ui/home/decorui.js';
import { stations } from './stations.js';
import { attachFair } from './fair.js';
import { roomLight } from './lighting.js';
import { attachMusic } from './roomMusic.js';
import { attachComfort } from './comfort.js';
import { attachEditing } from './editRoom.js';
import { contains, currentBounds, displaced, fp, measure, recBox, supports } from './layout.js';
import { makeStorage, prepareRecord, recordFromEntity } from './storage.js';
import { attachStructures } from './structure.js';
import { attachRoomData, decorBusy } from './roomState.js';
import { consumePress } from '../../play/Input.js';

const P = (ent) => ent?.part?.props || {};
const num = (ent, k, d, lo = -Infinity, hi = Infinity) => { const v = Number(P(ent)[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (ent, k, d) => (typeof P(ent)[k] === 'string' && P(ent)[k] ? P(ent)[k] : d);
const DEG = Math.PI / 180;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const snap = (v, s) => Math.round(v / s) * s;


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
  const views=attachStructures(H,D);
  const bag=makeStorage(H,D);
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
      toLocal(v, out = { x: 0, z: 0 }) { const dx = v.x - ent.pos.x, dz = v.z - ent.pos.z, c0 = Math.cos(-z.yaw), s0 = Math.sin(-z.yaw); out.x = dx * c0 + dz * s0; out.z = -dx * s0 + dz * c0; return out; },
      toWorld(x, y, zz, out = new THREE.Vector3()) { const c0 = Math.cos(z.yaw), s0 = Math.sin(z.yaw); return out.set(ent.pos.x + x * c0 + zz * s0, ent.pos.y + y, ent.pos.z - x * s0 + zz * c0); },
      contains(v, pad = 0) { const l = z.toLocal(v); return Math.abs(l.x) <= z.W / 2 + pad && Math.abs(l.z) <= z.D / 2 + pad && v.y > ent.pos.y - 1.5 && v.y < ent.pos.y + Math.max(4, z.H + 1); },
      area() { return z.W * z.D; },
    };
    attachRoomData(ctx,home,z,str(ent,'name',isRoom?'Room':'My Plot'));
    zones.set(z.key, z);
    return z;
  }
  D.zones = () => [...zones.values()];
  D.zoneAt = (pos) => { let best = null; for (const z of zones.values()) if (!z.ent.inactive && z.ent.alive!==false && z.contains(pos) && (z.kind!=='room'||pos.y<z.ent.pos.y+z.floorY+z.H) && (!best || (z.kind==='room'&&best.kind!=='room') || (z.kind===best.kind&&z.area()<best.area()))) best = z; return best; };
  D.placedCount=()=>{
    let n=0;const seen=new Set();
    for(const z of zones.values()){
      if(!z.started||z.asleep||seen.has(z.storageKey))continue;
      n+=z.live.length;seen.add(z.storageKey);
    }
    return n;
  };
  D.isPlaced = (fid) => { for (const z of zones.values()) if (z.live.some(({rec})=>rec[0]===fid)) return true; return false; };
  D.catalogue=()=>{
    const plot=D.zone?.kind==='plot'?D.zone.c:H.first('plot');
    const room=D.zone?.kind==='room'?str(D.zone.ent,'sets','plot'):'plot';
    const sets=(room==='plot'?str(plot?.ent,'sets','all'):room).toLowerCase();
    if(sets==='all')return FURNITURE;
    const ok=new Set(sets.split(',').map(s=>s.trim()).concat('base'));
    return FURNITURE.filter(f=>ok.has(f.set));
  };
  D.freeMode=()=>{
    const z=D.zone;
    if(z?.ent.part.type.startsWith('home_house_'))return str(z.ent,'furniture','free')==='free';
    if(z?.kind==='room'&&['free','owned'].includes(P(z.ent).furniture))return P(z.ent).furniture==='free';
    const plot=z?.kind==='plot'?z.c:H.first('plot');
    return !!plot&&str(plot.ent,'furniture','owned')==='free';
  };
  D.maxItems=(z=D.zone)=>{
    const local=z&&num(z.ent,'maxItems',0,0,200);
    return Math.floor(local||num(H.first('plot')?.ent,'maxItems',80,5,200));
  };

  // ---- spawning a zone's layout
  function spawnRec(z, rec) {
    const [fid, x, y, zz, yawD, , variant] = rec; const f = furn(fid); if (!f) return null;
    const pos = z.toWorld(x, y, zz);
    const old=!rec[8]?.uid;
    const meta=prepareRecord(home,rec);
    const e=ctx.spawn?.(f.part,{pos:pos.toArray(),yaw:z.yaw/DEG+(yawD||0),scale:meta.scale,
      props:{...meta.props,variant:variant|0,placed:z.key,song:rec[7]||''}});
    if(e){
      if(e.c){
        e.c.record=rec;e.c.zone=z;
        // Carry forward a daily gift already claimed in a legacy layout.
        if(old)for(const suffix of ['','sit','prize']){
          const legacy=spotKey(e.c)+suffix;
          if(home.daily[legacy]===H.day)home.daily[itemKey(e.c)+suffix]=H.day;
        }
      }
      // An arrangement can be accepted or undone between two draws. Raycast
      // the new furniture at its room position even before the next render.
      e.object3D?.updateWorldMatrix(true,true);
      z.live.push({rec,ent:e});
    }
    return e;
  }
  function clearLive(z) { for (const l of z.live) { try { ctx.despawn?.(l.ent); } catch (e) {} } z.live.length = 0; }
  function rebuild(z){
    clearLive(z);
    const skip=new Set(displaced(z));
    for(const r of z.data().items)if(!skip.has(r))spawnRec(z,r);
    applyFinish(z);
  }
  function dropLive(z,rec){
    const i=z.live.findIndex(l=>l.rec===rec);
    if(i>=0){ctx.despawn?.(z.live[i].ent);z.live.splice(i,1);}
  }
  D.rebuild = rebuild;
  function zoneTick(z){
    if(!z.started&&H.started)begin(z);
    if(!z.started)return;
    if(z.ent.inactive&&!z.asleep){clearLive(z);z.asleep=true;if(z.ground)z.ground.visible=false;}
    if(!z.ent.inactive&&z.asleep){rebuild(z);z.asleep=false;}
  }
  // adopt editor-placed furniture inside the zone (first run) or hide it (the saved layout wins)
  function adopt(z, first) {
    const out = [];
    for (const c of H.list('furniture')) {
      const e = c.ent; if (!e || e.part?.props?.placed || e.alive === false || !e.part || e.part.spawned) continue;
      if (D.zoneAt(e.pos) !== z) continue;
      const f = c.f; if (!f) continue;
      // Hidden pieces and movers belong to the level's event system.
      if(e.inactive||P(e).$motion||P(e).$hidden||e._motion)continue;
      if(first)out.push(recordFromEntity(home,f,e,z));
      ctx.despawn?.(e);
    }
    return out;
  }
  function begin(z) {
    if(z.started||z.ent.alive===false||z.ent.inactive)return;
    z.started=true;views.refresh();
    const first = !Object.hasOwn(home.plots,z.storageKey);
    const d = z.data();
    const adopted = P(z.ent).adopt === false ? [] : adopt(z, first);
    if (first) {
      d.items = adopted;
      const name=str(z.ent,'layout',z.ent.part.type==='home_house_bakery'?'bakery':'none');
      if(Object.hasOwn(LAYOUTS,name)&&!adopted.length){
        const plan=planLayout(z,name,LAYOUTS[name],{zones:D.zones(),limit:D.maxItems(z)});
        if(plan.records)d.items=plan.records;
        if(plan.storage?.length){
          d.storage=plan.storage;
          for(const r of d.storage)prepareRecord(home,r);
          d.firstStored=d.storage.length;
        }
      }
    }
    if(Array.isArray(d.held)&&D.zone?.storageKey!==z.storageKey){d.items.push(...d.held);delete d.held;}
    if(!d.bounds)d.bounds=currentBounds(z);
    if(!displaced(z).length)d.bounds=currentBounds(z);
    rebuild(z);
  }

  // ---- finishes (rooms: walls + floor; plots: a ground patch)
  function applyFinish(z) {
    const d = z.data();
    if (z.kind === 'room') {
      const wall = d.wall || str(z.ent, 'wall', 'wall_cream'), floor = d.floor || str(z.ent, 'floor', 'floor_oak');
      for(const e of z.structures||[z.ent])e.object3D?.traverse(m=>{
        if(!m.isMesh||!m.userData.fin)return;
        const side=m.userData.side;
        const face=P(z.ent)['wall_'+side];
        const module=P(e).inside;
        const fallback=module&&module!=='none'?module:face&&face!=='inherit'?face:wall;
        const paper=d.faces?.[side]||d.wall||fallback;
        const bare=m.userData.plaster!=null&&!d.faces?.[side]&&!d.wall;
        const want=bare?kit.mat(m.userData.plaster):finishMat(m.userData.fin==='wall'?paper:floor);
        if(m.material!==want)m.material=want;
      });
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
        try { if (ctx.clock?.configure) { if (mins > 0) ctx.clock.configure({ start: resume, dayLength: mins * 60 }); else ctx.clock.configure({ start: resume, speed: 0 }); } } catch (e) {}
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
    z.c=c;
    // Every plot owns furniture. Only the lead plot sets the clock, tools
    // and starting wallet.
    c.tick=()=>zoneTick(z);
    H.onStart.push(()=>{if(H.first('plot')!==c)begin(z);});
    return c;
  };
  H.factories.room = (ent) => {
    const z=makeZone('room',ent,null);
    const view=views.add(z);
    const c={
      zone:z,
      tick(dt){
        zoneTick(z);
        view.tick(dt);
      },
      interact:{range:99,priority:1.7,ambient:true,pos:()=>player()?.pos||ent.pos,
        when:()=>{const p=player();return !!p&&P(ent).decorate!==false&&D.zoneAt(p.pos)===z;},
        label:()=>'Decorate '+z.key,act:()=>D.open(z)},
      dispose(){view.dispose();clearLive(z);zones.delete(z.key);},
    };
    z.c=c;
    H.onStart.push(()=>begin(z));
    return c;
  };

  // ================================================================== furniture (verbs)
  function spotKey(c){
    return 'f|'+c.f.id+'|'+Math.round(c.ent.pos.x*2)+','+Math.round(c.ent.pos.z*2);
  }
  function itemKey(c){
    const meta=c.record?.[8];
    if(meta?.free)return 'catalogue|'+c.zone.storageKey+'|'+c.f.id;
    return meta?.uid?'placed|'+meta.uid:(c.directKey||spotKey(c));
  }
  const daily = (key) => { if (home.daily[key] === H.day) return false; home.daily[key] = H.day; return true; };
  const comfort=attachComfort(H,D,{itemKey,daily});
  const station=stations(H,{daily,itemKey,primary:verb});
  const rareNow = () => { const now = [...FISH, ...BUGS].filter((x) => timeMatches(x.when, H.phase) && weatherMatches(x.wx, H.weatherKind) && (x.rarity === 'rare' || x.rarity === 'legend') && !home.rec[x.id]); return now[Math.floor(Math.random() * now.length)] || null; };
  const music=attachMusic(H,D);
  const lighting=roomLight(H,D);
  H.factories.furniture = (ent) => {
    const f = furn(ent.part?.type); if (!f) return null;
    const o3 = ent.object3D; const glows = []; const anims = [];
    o3?.traverse?.((m) => { if (/^glow/.test(m.name || '')) glows.push(m); if (/^anim/.test(m.name || '')) anims.push(m); });
    const motion=furnitureMotion(H,ctx,ent,f,anims);
    const lightMode=f.verb==='light'?P(ent).lightMode:null;
    const autoLight=['after sunset','daytime','nearby','channel'].includes(lightMode);
    function lightState(){
      if(lightMode==='channel')return !!ctx.signals?.get(P(ent).lightChannel||'A');
      if(lightMode==='nearby'){
        const r=Math.min(40,Math.max(1,+P(ent).lightRange||5));
        return !!ctx.player?.pos && ent.pos.distanceToSquared(ctx.player.pos)<r*r;
      }
      const night=H.phase==='dusk'||H.phase==='night';
      return lightMode==='after sunset'?night:!night;
    }
    const c = {
      f, verb: f.verb, on: true, t: 0, spin: 0, tank: null,
      label() { return lab(c); },
      tick(dt) {
        c.t += dt;
        if(autoLight){
          const on=lightState();
          if(on!==c.on){c.on=on;for(const g of glows)g.visible=on}
        }
        moving?.tick(dt);
        motion?.(c,dt);
        if(D.seat?.c===c)D.followRide(c);
        if(f.verb==='music'){
          music.tick(c,dt);
          if(c.piano){
            const keys=music.keyState(c);
            for(const a of anims)if(a.name.startsWith('animKey:')){
              const travel=keys.has(+a.name.slice(8))? .105:0;
              a.rotation.x+=(travel-a.rotation.x)*Math.min(1,dt*36);
            }
          }
        }
        if (c.music && Math.floor(c.t * 1.5) !== Math.floor((c.t - dt) * 1.5)) H.fx('sparkle', _v.set(ent.pos.x, ent.pos.y + f.size[1] + 0.2, ent.pos.z), { count: 2, color: 0xffd23f });
        if (c.tank) c.tank.tick(dt);
      },
      interact:f.verb&&!autoLight?{
        range:Math.max(1.6,Math.max(f.size[0]*(ent.scale?.x||1),f.size[2]*(ent.scale?.z||1))*.6+1.1),
        label:()=>lab(c),act:()=>station.use(c,ent)
      }:null,
      dispose() { moving?.dispose?.();c.endCabinet?.();c.endWardrobe?.();lighting.lamps.delete(c);if(D.seat?.c===c)D.stand(); if(c.music)music.stop(c); if (c.tank) c.tank.dispose(); },
    };
    const moving=mechanism(H,D,c,ent);
    if(!P(ent).placed&&!ent.part.spawned&&ent.part.id){
      // Position keys follow a mover and collide across levels. Keep any
      // outstanding Build 39 receipt on the first load of an authored piece.
      c.directKey='direct|'+JSON.stringify([ctx.gameInfo?.levelId||ctx.level?.name||'',ent.part.id,f.id]);
      const old=spotKey({ent,f});
      for(const suffix of ['','sit','prize'])if(home.daily[old+suffix]===H.day)home.daily[c.directKey+suffix]=H.day;
    }
    if(f.verb==='music')music.init(c,ent);
    if (f.verb === 'light') { lighting.lamps.add(c);c.on = autoLight?lightState():P(ent).lit !== false; for (const g of glows) g.visible = c.on; }
    if (f.verb === 'aquarium' || f.verb === 'terrarium') c.tank = tankFill(c, ent, f.verb === 'aquarium' ? 'fish' : 'bug');
    return c;
  };
  function lab(c) {
    const f=c.f,V=f.verb;
    const special=ridePrompt(c,D.seat?.c===c)||station.prompt(c);
    if(special)return special;
    if(f.id==='club_trophycase'){
      const {earned,tiers}=H.village.awards();
      return 'Collection log • '+earned+'/'+tiers.length+' trophies';
    }
    if(f.id==='clover_beehive'){
      const range=num(c.ent,'pollinationRadius',4,0,20);
      const honey=home.daily[itemKey(c)]===H.day?'Honey tomorrow':'Collect honey';
      return range?honey+' • +1 crop per bed within '+range+' m':honey;
    }
    if(ctx.clock?.calendar?.source==='computer'&&['weather','nap'].includes(V))return 'Rest and recover';
    switch (V) {
      case 'sit': if(D.seat?.c===c)return 'Stand up';return 'Sit on '+f.label;
      case 'petcare': return 'Rest your pet';
      case 'sleep': if(ctx.clock?.calendar?.source==='computer')return 'Rest and recover'; return H.phase === 'night' || H.phase === 'dusk' ? 'Sleep till morning' : 'Sleep (skip to tomorrow)';
      case 'nap': return 'Nap (3 hours)';
      case 'light': return c.on ? 'Switch off' : 'Switch on';
      case 'music': return c.piano&&P(c.ent).keyboard!==false&&H.panels?.piano?'Play the piano':c.music?'Stop the music':'Play music';
      case 'daily': return home.daily[itemKey(c)] === H.day ? 'Come back tomorrow' : 'Collect';
      case 'fish': return 'Fish here with the rod';
      default: return (VERB[V] || 'Use') + ' ' + f.label;
    }
  }
  const VERB = { sit: 'Sit on', store: 'Open', display: 'Look at', cook: 'Cook at', clock: 'Check', desk: 'Use', wardrobe: 'Dress up at', bounce: 'Bounce on', aquarium: 'Look at', terrarium: 'Look at', hint: 'Ask the', weather: 'Sleep in', ride: 'Ride', toy: 'Play with', arcade: 'Play', hoop: 'Shoot at', snow: 'Shake', forecast: 'Look at', grow: 'Shine', butler: 'Talk to', bath: 'Wash in', mail: 'Check', save: 'Write in' };
  function verb(c, ent) {
    const f = c.f; const p = player(); const key=itemKey(c);
    if(D.seat?.c===c){D.stand();return;}
    if(f.verb==='ride'||f.id==='base_slide'){
      const ride=roomRide(c,H);
      if(ride){D.sit(c,ride);return;}
    }
    switch (f.verb) {
      case 'petcare': {
        const B=ctx.kits?.battle,pet=B?.walker?.(true)||B?.store?.party?.[0];
        c.spin=1.4;
        H.fx('dust',ent.pos,{count:3});
        if(!pet||!B?.engine?.healRec){
          H.sfx('ui',{pitch:1.35});
          H.toast('Pillow fluffed. Bring a party pet here for a rest.');return;
        }
        B.engine.healRec(pet);B.save?.();H.sfx('star');
        const cushion=f.id==='everyday_dog_pet'?{x:0,y:.325,z:.018}:{x:0,y:.347,z:0};
        B.restAtBed?.(pet,ent,cushion);
        H.toast((pet.nickname||B.speciesFor?.(pet.species)?.name||pet.name||'Your pet')+' feels refreshed!');return;
      }
      case 'sleep': H.sleep(); return;
      case 'nap': H.sleep({ hours: 3 }); return;
      case 'weather': if(ctx.clock?.calendar?.source==='computer'){H.sleep();return;} H.panels?.choose?.('Tomorrow\'s weather', [['clear', 'Sunny'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog'], ['storm', 'Storm']], (k) => { home.wxNext = k; H.sleep(); }); return;
      case 'sit': D.sit(c);return;
      case 'light': {
        if(c.interact===null)return;
        c.on=!c.on;o3vis(ent,c.on);
        if(c.record){
          const meta=prepareRecord(home,c.record);
          (meta.props||={}).lit=c.on;
          for(const z of D.zones())if(z.storageKey===c.zone.storageKey){
            for(const l of z.live)if(l.rec===c.record&&l.ent.c!==c){
              l.ent.c.on=c.on;o3vis(l.ent,c.on);
            }
          }
          H.commit();
        }
        if(P(ent).lightOutput)ctx.signals?.set(P(ent).lightOutput,c.on);
        H.sfx('ui',{pitch:c.on?1.4:.9});return;
      }
      case 'music': c.perform();return;
      case 'store':
        // Keep the lid under any contents stacked on the case.
        if(c.record&&c.zone&&!supports(c.zone,c.record).length)c.openT=1;
        H.panels?.storage?.();return;
      case 'desk': case 'display': H.panels?.log?.(); return;
      case 'clock': H.toast(`${ctx.clock?.calendar ? ctx.clock.calendar.date + ' · ' + ctx.clock.calendar.season : 'Day '+H.day}, ${hhmm(H.hour)}. ${H.forecastLine()}`); return;
      case 'forecast':
        if(H.forecast&&H.panels?.forecast)H.panels.forecast();else H.toast(H.forecastLine());
        c.spin=1.5;return;
      case 'cook': cook(f); return;
      case 'wardrobe':{
        if(H.panelOpen||ctx.paused||c.endWardrobe)return;
        H.panelOpen='workshop';
        let session;
        const stop=()=>{session?.cancel();release();};
        function release(){
          if(c.endWardrobe!==stop)return;
          c.endWardrobe=null;
          if(H.panelOpen==='workshop')H.panelOpen=null;
        }
        c.endWardrobe=stop;
        session=ctx.heroes?.openWorkshop?.({onClose:release});
        if(!session){
          release();
          H.toast('The Costume Workshop is unavailable here');
        }
        return;
      }
      case 'bounce': c.spring?.use();return;
      case 'daily': {
        if (!daily(key)) { H.toast('Nothing yet. Come back tomorrow'); return; }
        c.openT=1;
        if(f.form==='stand'&&(f.model==='pie'||f.model==='loaf')){
          serve(c);return;
        }
        const g = /beehive/.test(f.id) ? 'good_honey' : /cakestand/.test(f.id) ? 'good_cake' : /toaster/.test(f.id) ? 'good_toast' : /well/.test(f.id) ? null : /sandbox/.test(f.id) ? 'good_clay' : 'good_toast';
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
      case 'grow': {
        const beds=H.list('garden').filter(g=>!g.ent.inactive&&g.ent.alive!==false&&
          g.tiles().some(t=>t[0]&&g.stage(t)>=0&&g.stage(t)<3));
        if(!beds.length){H.toast('Plant a seed in a garden bed to catch the sun');return;}
        if(!daily(key)){H.toast('Out of sunshine. Try again tomorrow.');return;}
        for(const g of beds)g.grow(false,true);
        H.fx('sparkle',_v.copy(ent.pos).setY(ent.pos.y+1.6),{count:20});
        H.toast('Sunbeams! Your crops grew a day');H.commit();return;
      }
      case 'butler': H.toast('Robot Butler: I water every crop at dawn. Beep.'); return;
      case 'bath': if (H.heal(99)) H.toast('Squeaky clean! Hearts full'); else H.toast('Squeaky clean!'); H.fx('splash', _v.copy(ent.pos).setY(ent.pos.y + 0.8), { count: 14 }); return;
      case 'mail': H.panels?.mail?.(); return;
      case 'save': H.commit(); try { ctx.save?.commit?.(); } catch (e) {} H.toast(H.persistent ? 'Dear diary... (your home is saved)' : 'Dear diary... (saved while this test runs)'); return;
      default: H.toast(f.desc);
    }
  }
  function o3vis(ent, on) { ent.object3D?.traverse?.((m) => { if (/^glow/.test(m.name || '')) m.visible = on; }); }
  const hhmm = (h) => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return `${hh}:${String(mm).padStart(2, '0')}`; };
  function serve(c){
    const raw=String(P(c.ent).recipe||'').trim().toLowerCase().replace(/^good_/,'');
    const fallback=c.f.model==='pie'?'cake':'toast';
    const known=['cake','toast','meal','honey'].includes(raw);
    const id='good_'+(known?raw:fallback);
    const old=ctx.game?.hearts;
    H.bag.add(id);H.sfx('coin');
    if(id==='good_cake')H.heal(1);
    const benefit=ctx.game?.hearts>old?'  +1 heart':'';
    const prefix=raw&&!known?'Recipe unavailable. Today’s special is ':'Fresh from the kitchen • ';
    H.toast(prefix+H.nameOf(id)+benefit);
    H.emit('homeServe',{id,stand:c.f.id});H.commit();
  }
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
  // Robot butlers water gardens at dawn. Harvest checks live hive reach.
  H.onDay.push(() => {
    if (H.list('furniture').some((c) => c.verb === 'butler'&&c.ent.alive&&!c.ent.inactive)) for (const g of H.list('garden')) { const T = g.tiles?.(); if (T) { for (let k = 0; k < T.length; k++) if (T[k]?.[0]) T[k][2] = 1; g.refresh?.(); } }
  });

  // ================================================================== decorate mode
  attachFair(H,D);
  attachEditing(H,D,{bag,layouts:LAYOUTS,rebuild,spawnRec,dropLive,applyFinish,setGhost,showOrder,disposeHover});

  // ---- the visuals: ghost, grid, hover box, camera
  let ghost = null, ghostKey = '', grid = null, hoverBox = null, camHint = null;
  const ghostMats = new Map();
  const gmat = (m, ok) => { const k = m.uuid + (ok ? 1 : 0); let g = ghostMats.get(k); if (!g) { g = m.clone(); g.transparent = true; g.opacity = ok ? 0.72 : 0.5; g.depthWrite = false; if (!ok && g.color) g.color.lerp(new THREE.Color(0xff3030), 0.65); if (g.emissive) g.emissive.set(ok ? 0x000000 : 0x5a0000); g.userData = { ...g.userData, noBatch: true }; ghostMats.set(k, g); } return g; };
  let preview=null,cursor=null,guide=null;
  function makeCursor(){
    const group=new THREE.Group();
    for(const [inner,outer,color] of [[.115,.255,0x264039],[.15,.215,0xffcd48]]){
      const ring=new THREE.Mesh(new THREE.RingGeometry(inner,outer,24),new THREE.MeshBasicMaterial({color,
        transparent:true,depthTest:false,depthWrite:false}));
      ring.rotation.x=-Math.PI/2;ring.renderOrder=inner===.115?12:13;ring.raycast=()=>{};group.add(ring);
    }
    group.userData.noBatch=true;return group;
  }
  function drawCursor(z){
    if(!cursor)return;
    cursor.visible=!!z&&!D.order&&!D.hand?.f;
    if(cursor.visible)z.toWorld(D.cursor.x,z.floorY+.06,D.cursor.z,cursor.position);
  }
  function drawGuide(z,h,s,valid){
    // Always legible, even over the taller piece blocking placement.
    if(!guide){
      const g=new THREE.BoxGeometry();
      const m=new THREE.LineBasicMaterial({color:0xff5c51,depthWrite:false,depthTest:false,transparent:true,opacity:.94});
      guide=scene(new THREE.LineSegments(new THREE.EdgesGeometry(g),m));
      g.dispose();guide.renderOrder=9;guide.userData.noBatch=true;guide.raycast=()=>{};
    }
    const size=measure(h.f,h.meta);
    guide.visible=true;guide.material.color.set(valid?0x45d9ac:0xff5c51);
    z.toWorld(s.x,s.y+size.h/2+.018,s.z,guide.position);
    guide.scale.set(size.w+.022,size.h+.022,size.d+.022);guide.rotation.y=z.yaw+s.yaw*DEG;
  }
  function removeModel(group){
    if(!group)return;
    unscene(group);
    const shapes=new Set();
    group.traverse(m=>{if(m.geometry?.userData?.homePreview)shapes.add(m.geometry);});
    for(const shape of shapes)shape.dispose();
  }
  function displayModel(f,variant,meta){
    // Use the same factory as the placed entity. Includes franchise art,
    // part-specific options and the maker's supplemental palette wash.
    const part={type:f.part,pos:[0,0,0],rot:0,yaw:0,
      props:{...meta?.props,variant},scale:meta?.scale||[1,1,1]};
    const model=ctx.registry?.getDef?.(f.part)?.buildMesh?.(part,kit);
    const object=model&&!model.userData?.homeStub?model:buildFurniture(kit,f,variant,{part});
    if(meta?.scale)object.scale.fromArray(meta.scale);
    object.traverse(m=>{
      m.userData.noBatch=true;m.raycast=()=>{};
      if(m.isMesh&&m.geometry&&!m.geometry.userData?.shared&&!m.userData.sharedGeo){
        // The preview owns its merged meshes, including moving subgroups.
        m.geometry.userData.homePreview=true;
      }
    });
    return object;
  }
  function setGhost(){
    const h=D.order?null:D.hand;
    const key=h?.f?[h.f.id,h.variant|0,h.meta?.uid||'',(h.records||[]).map(r=>r[8]?.uid).join('.')].join('|'):'';
    if(key===ghostKey)return;
    ghostKey=key;removeModel(ghost);ghost=null;if(guide)guide.visible=false;
    if(!h?.f)return;
    ghost=kit.group();
    ghost.add(displayModel(h.f,h.variant|0,h.meta));
    for(const r of (h.records||[]).slice(1))ghost.add(displayModel(furn(r[0]),r[6]|0,r[8]));
    ghost.traverse(m=>{if(m.isMesh){m.userData.base=m.material;m.castShadow=false;}});
    ghost.userData.noBatch=true;ghost.renderOrder=5;scene(ghost);ghost.userData.ok=null;
  }
  function showOrder(order){
    if(preview){
      for(const [obj,visible] of preview.hidden)obj.visible=visible;
      removeModel(preview.group);preview.lines?.dispose();preview=null;
    }
    if(!order)return;
    setGhost();disposeHover();
    const z=D.zone,group=kit.group(),hidden=[];
    if(order.kind==='resize'){
      const lines=new THREE.LineBasicMaterial({color:0xd54128,transparent:true,opacity:.95,depthTest:false,depthWrite:false});
      const cube=new THREE.BoxGeometry(1,1,1);
      const edges=new THREE.EdgesGeometry(cube);cube.dispose();edges.userData.homePreview=true;
      for(const rec of order.records){
        const f=furn(rec[0]);if(!f)continue;
        const {w,h,d}=measure(f,rec[8]);
        const box=new THREE.LineSegments(edges,lines);
        box.scale.set(w,h,d);box.rotation.y=z.yaw+rec[4]*DEG;
        z.toWorld(rec[1],rec[2]+h/2,rec[3],box.position);box.renderOrder=8;
        group.add(box);
      }
      if(!group.children.length)edges.dispose();
      preview={group:scene(group),hidden,lines};return;
    }
    if(order.kind!=='layout')return;
    for(const {ent} of z.live){
      const o=ent.object3D;if(o){hidden.push([o,o.visible]);o.visible=false;}
    }
    for(const r of order.records){
      const o=displayModel(furn(r[0]),r[6]|0,r[8]);
      z.toWorld(r[1],r[2],r[3],o.position);o.rotation.y=z.yaw+r[4]*DEG;
      group.add(o);
    }
    preview={group:scene(group),hidden};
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
    if (D.active || !z || P(z.ent).decorate===false || H.panelOpen || decorBusy(ctx) || z.ent.inactive || z.ent.alive===false) return false;
    H.act?.cancel?.();
    D.active = true; D.zone = z; D.undo.length = 0; D.redo.length = 0; D.hand = null; D.view = 0; D.tab = 'storage'; D.msg = '';
    D.sel=0;D.finishSide='all';D.wallHeight=1.55;D.slot='auto';D.yaw=0;D.why='';D.filters={};D.groupMove=true;
    const p = player();
    // The fixed camera frames the room without moving the hero. Keep
    // other systems from capturing the player while their input is here.
    p?.hold?.('homeDecor',{hide:true});
    H.near=null;D.pointer.has=false;
    if (p) { const l = z.toLocal(p.pos); D.cursor.x = clamp(snap(l.x, 0.5), -z.W / 2, z.W / 2); D.cursor.z = clamp(snap(l.z, 0.5), -z.D / 2, z.D / 2); }
    grid = scene(makeGrid(z));cursor=scene(makeCursor());drawCursor(z);
    setCam();
    try { D.ui = createDecorUi(D, H); } catch (e) { console.error('[home decor ui]', e); D.ui = null; }
    if(D.unplaced().length)D.reviewResize();
    else if(z.data().firstStored){
      const n=z.data().firstStored;delete z.data().firstStored;
      D.say(n+(n===1?' starting piece is':' starting pieces are')+' in Storage to leave enough space here.');
      D.msgT=6;
    }
    H.sfx('ui', { pitch: 1.2 }); H.emit('homeDecorate', { zone: z.key, open: true });
    return true;
  };
  D.close = (restore=true) => {
    if (!D.active) return;
    D.endEdit();
    if(restore)restoreLanding(D.zone);
    ctx.player?.release?.('homeDecor');
    D.active=false;ghostKey='';removeModel(ghost);ghost=null;
    for(const mat of ghostMats.values())mat.dispose();ghostMats.clear();
    if(guide){unscene(guide);guide.geometry.dispose();guide.material.dispose();guide=null;}
    if(cursor){unscene(cursor);for(const m of cursor.children){m.geometry.dispose();m.material.dispose();}cursor=null;}
    if(grid){unscene(grid);grid.geometry.dispose();grid.material.dispose();grid=null;}disposeHover();
    try { if (camHint) ctx.camera?.clearHint?.(camHint, 0.5); } catch (e) {} camHint = null;
    try { D.ui?.dispose(); } catch (e) {} D.ui = null;
    H.commit(); H.emit('homeDecorate', { zone: D.zone?.key, open: false }); D.zone = null; D.hover = null;
  };

  function restoreLanding(z){
    if(H.disposed)return;
    const spot=landing(ctx,z);
    const p=player();
    if(spot?.isVector3&&p&&spot!==p.pos){
      p.pos.copy(spot);p.vel.set(0,0,0);p.grounded=false;
      if(p.body){p.body.grounded=false;p.body.groundCollider=null;}
    }
  }

  // ---- pointer (the decor UI forwards canvas events here): ray -> zone-local point
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); const plane = new THREE.Plane();
  D.pointer = { has: false, x: 0, y: 0 };
  function pointerLocal(z, h) {
    const cam = ctx.camera?.camera; if (!cam || !D.pointer.has) return null;
    cam.updateWorldMatrix(true,false);ndc.set(D.pointer.x,D.pointer.y);ray.setFromCamera(ndc,cam);
    // hovered piece (any layer)
    const objs = z.live.map((l) => l.ent.object3D).filter(Boolean);
    const hits = ray.intersectObjects(objs, true); let hov = null;
    if (hits.length) { const o = hits[0].object; for (const l of z.live) { let q = o; while (q && q !== l.ent.object3D) q = q.parent; if (q) { hov = l.rec; break; } } }
    let y = z.floorY;
    if(h?.f?.layer==='surface'&&hov){const b=recBox(hov);if(b?.top)y=hov[2]+b.top;}
    const wy = z.ent.pos.y + y; plane.set(_w.set(0, 1, 0), -wy);
    const pt = ray.ray.intersectPlane(plane, _v); if (!pt) return { hov, l: null };
    return { hov, l: z.toLocal(pt, {}) };
  }
  D.hoverAt = () => D.hover;
  D.click=button=>{
    if(!D.active||D.order)return;
    refreshCursor(D.zone);
    if(button===2){if(D.hand&&D.hand.src!=='world')D.clearHand();else D.store();}
    else if(D.hand)D.place();
    else D.lift();
  };
  function refreshCursor(z){
    let hover=null;
    if(D.pointer.has){
      const r=pointerLocal(z,D.hand);
      if(r){
        hover=r.hov;
        if(r.l){
          const x=r.l.x,d=r.l.z;
          D.cursor.x=clamp(D.fine?snap(x,.05):snapFor(D.hand,x,.5,'x'),-z.W/2,z.W/2);
          D.cursor.z=clamp(D.fine?snap(d,.05):snapFor(D.hand,d,.5,'z'),-z.D/2,z.D/2);
        }
      }
    }else{
      for(const {rec} of z.live){
        const b=recBox(rec);
        if(!b||!contains(b,D.cursor.x,D.cursor.z,.035))continue;
        if(!hover||b.y0>hover[2])hover=rec;
      }
    }
    if(hover!==D.hover){D.hover=hover;showHover(z,hover);D.ui?.render();}
  }
  // ---- per-frame: keys (MenuNav through the UI), pointer, ghost
  D.frame = (dt) => {
    if (!D.active) return;
    const z = D.zone; if (!z || z.ent.alive === false || z.ent.inactive || !player() || ctx.player.mounted || (ctx.player._holds?.size||0)>1) { D.close(); return; }
    if (D.msgT > 0) { D.msgT -= dt; if (D.msgT <= 0) { D.msg = ''; D.ui?.render(); } }
    const k = D.ui?.keys?.(dt) || {};
    if(!D.active)return;drawCursor(z);
    if(k.handled)return;
    D.fine = !!k.fine;
    if(D.order){
      if(k.back)D.cancelOrder();else if(k.confirm)D.acceptOrder();
      return;
    }
    if (k.back) { D.close(); return; }
    if (k.undo) D.doUndo(); if (k.redo) D.doRedo();
    if (k.tabPrev) D.rotate(-1); if (k.tabNext) D.rotate(1);
    if (k.pagePrev) D.pick(D.sel - 1); if (k.pageNext) D.pick(D.sel + 1);
    if (k.store) D.store();
    if (k.dx || k.dy) { // camera-relative cursor steps
      D.pointer.has = false; const st = D.fine ? 0.1 : 0.5; const a = D.view * Math.PI / 2; const rx = k.dx, rz = k.dy;
      D.cursor.x = clamp(D.cursor.x + (rx * Math.cos(a) + rz * Math.sin(a)) * st, -z.W / 2, z.W / 2); D.cursor.z = clamp(D.cursor.z + (-rx * Math.sin(a) + rz * Math.cos(a)) * st, -z.D / 2, z.D / 2);
    }
    refreshCursor(z);drawCursor(z);
    if(k.confirm){if(D.hand)D.place();else D.lift();}
    // ghost
    const h = D.hand;
    if (ghost && h?.f) {
      const s = D.solve(z, h.f, D.cursor.x, D.cursor.z, D.yaw);
      const rise=Math.sin(H.time*6)*.012;
      ghost.children.forEach((object,i)=>{
        const r=s.records[i];
        object.visible=!!r||i===0;
        if(!object.visible)return;
        z.toWorld(r?r[1]:s.x,(r?r[2]:s.y)+.01+rise,r?r[3]:s.z,object.position);
        object.rotation.y=z.yaw+(r?r[4]:s.yaw)*DEG;
      });
      const valid=s.ok&&!D.finishLocked(h);
      paintGhost(valid);drawGuide(z,h,s,valid);
      const reason=D.finishLocked(h)?D.lockReason(h):s.why||s.slot||'';
      if(reason!==D.why){D.why=reason;D.ui?.render();}
    } else if (D.why) { D.why = ''; D.ui?.render(); }
  };
  // grid snap keeps odd-sized pieces aligned to their edges (a 1.5 m bed snaps its sides to the grid, not its middle)
  function snapFor(h, v, st, axis) { if (!h?.f) return snap(v, st); const s = fp(h.f, D.yaw,h.meta); const ext = axis === 'x' ? s.w : s.d; const half = ext / 2; const off = half - Math.floor(half / st) * st; return snap(v - off, st) + off; }
  function disposeHover(){
    if(!hoverBox)return;
    unscene(hoverBox);hoverBox.geometry.dispose();hoverBox.material.dispose();hoverBox=null;
  }
  function showHover(z, rec) {
    disposeHover();
    if (!rec) return; const l = z.live.find((q) => q.rec === rec); if (!l?.ent.object3D) return;
    const b = new THREE.Box3().setFromObject(l.ent.object3D); hoverBox = new THREE.Box3Helper(b, 0xffc61a); hoverBox.userData.noBatch = true; hoverBox.raycast = () => {}; scene(hoverBox);
  }
  // the Decorate key (Bindings 'decorate', default B) opens decorate mode for the zone the hero stands in, like the Interact prompt
  D.update = (dt) => {
    lighting.tick(dt);
    if(comfort.tick(dt))return;
    if (D.active || ctx.paused || !consumePress(ctx.input, 'decorate')) return;
    const p = player(); const z = p && D.zoneAt(p.pos); if (z && P(z.ent).decorate !== false) D.open(z);
  };
  D.dispose = () => { lighting.clear();comfort.dispose();D.close(false); views.dispose(); for (const z of zones.values()) { if (z.ground) unscene(z.ground); } zones.clear(); };
  return D;
}
