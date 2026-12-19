// W3-03 Kart race: time-trial ghosts (kart.md 6.1). Recorded at 20 Hz as quantised (x, y, z in decimetres relative to the
// first sample: int16 x3, heading: uint8, flags: uint8 (drift, boost, air)) = 8 bytes a sample (~29 KB for 3 minutes before base64).
// Stored per track: best ghost in memory + localStorage 'toybox.kart.ghosts.v1' (try/catch; sandbox-safe), shareable as a text code
// ("TBG1:" + base64). A maker can paste a staff ghost code into the race controller (staffGhost prop).
//   new GhostRecorder(race) .tick(dt) .finish(time, laps, sectors) -> {time, laps, sectors, n, code}
//   new GhostPlayer(ctx, ghost, race) .start() .tick(dt) .gapAt(s) .dispose()
//   loadGhost(key, code?) / saveGhost(key, ghost) / ghostKey(ctx, race) / encodeGhost / decodeGhost
import * as THREE from 'three';

const HZ = 20, LS = 'toybox.kart.ghosts.v1';
const mem = new Map();
let lsCache = null;
function ls() {
  if (lsCache) return lsCache;
  try { lsCache = JSON.parse(globalThis.localStorage?.getItem(LS) || '{}') || {}; } catch (e) { lsCache = {}; }
  return lsCache;
}
function lsSave() { try { globalThis.localStorage?.setItem(LS, JSON.stringify(lsCache || {})); } catch (e) {} }
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); try { return btoa(s); } catch (e) { return typeof Buffer !== 'undefined' ? Buffer.from(u8).toString('base64') : ''; } };
const unb64 = (s) => { try { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; } catch (e) { return typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : null; } };

export function encodeGhost(g) {
  const n = g.n, buf = new Uint8Array(32 + n * 8); const dv = new DataView(buf.buffer);
  dv.setFloat32(0, g.time); dv.setFloat32(4, g.ox); dv.setFloat32(8, g.oy); dv.setFloat32(12, g.oz); dv.setUint32(16, n);
  for (let k = 0; k < 3; k++) dv.setFloat32(20 + k * 4, g.sectors?.[k] ?? 0);
  buf.set(g.data.subarray(0, n * 8), 32);
  return 'TBG1:' + b64(buf);
}
export function decodeGhost(code) {
  if (typeof code !== 'string' || !code.startsWith('TBG1:')) return null;
  const buf = unb64(code.slice(5)); if (!buf || buf.length < 32) return null; const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const n = dv.getUint32(16); if (buf.length < 32 + n * 8) return null;
  return { time: dv.getFloat32(0), ox: dv.getFloat32(4), oy: dv.getFloat32(8), oz: dv.getFloat32(12), n, sectors: [0, 1, 2].map((k) => dv.getFloat32(20 + k * 4)), data: buf.slice(32, 32 + n * 8), code };
}
export function ghostKey(ctx, race) {
  const T = race.track; const nm = String(ctx.level?.name || 'level'); const C = race.ctrl;
  return `${nm}|${C?.part?.id || ''}|${T ? Math.round(T.L) : 0}|${race.opts.cls}`;
}
export function loadGhost(key, code, save) {
  if (save?.active && !code) return decodeGhost(save.data?.kartGhosts?.[key]);
  if (code) return decodeGhost(code);
  if (!key) return null; if (mem.has(key)) return mem.get(key);
  const c = ls()[key]; const g = c ? decodeGhost(c) : null; if (g) mem.set(key, g); return g;
}
export function saveGhost(key, g, save) {
  if (!key || !g) return;
  if (save?.active && save.data) {
    const ghosts = save.data.kartGhosts ??= {};
    delete ghosts[key]; ghosts[key] = g.code || encodeGhost(g);
    // Bound optional recordings so they cannot crowd out the rest of the save.
    let total = 0;
    for (const k of Object.keys(ghosts).reverse()) if ((total += ghosts[k].length) > 480000) delete ghosts[k];
    save.commit?.(); return;
  }
  mem.set(key, g); const store = ls(); store[key] = g.code || encodeGhost(g); const keys = Object.keys(store); if (keys.length > 24) delete store[keys[0]]; lsSave(); }

export class GhostRecorder {
  constructor(race) { this.race = race; this.acc = 0; this.n = 0; this.cap = HZ * 600; this.data = new Uint8Array(4096 * 8); this.o = null; }
  tick(dt) {
    // sample k is the pose at race time k / HZ (taken before this step's dt is counted, the player reads the same edge)
    const due = this.acc <= 1e-9; this.acc -= dt; if (!due) return; this.acc += 1 / HZ;
    const h = this.race.playerRec.handle; if (!h?.pos) return;
    if (!this.o) this.o = h.pos.clone();
    if (this.n >= this.cap) return;
    if ((this.n + 1) * 8 > this.data.length) { const nd = new Uint8Array(this.data.length * 2); nd.set(this.data); this.data = nd; }
    const dv = new DataView(this.data.buffer); const o = this.n * 8;
    const q = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 10)));
    dv.setInt16(o, q(h.pos.x - this.o.x)); dv.setInt16(o + 2, q(h.pos.y - this.o.y)); dv.setInt16(o + 4, q(h.pos.z - this.o.z));
    const yaw = ((h.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); dv.setUint8(o + 6, Math.round((yaw / (Math.PI * 2)) * 255));
    dv.setUint8(o + 7, (h.driftTier ? 1 : 0) | (h.airborne ? 4 : 0));
    this.n++;
  }
  finish(time, laps, sectors) {
    if (!this.o || this.n < 4) return null;
    const g = { time, laps: laps?.slice() || [], sectors: (sectors || []).slice(0, 3), ox: this.o.x, oy: this.o.y, oz: this.o.z, n: this.n, data: this.data.slice(0, this.n * 8) };
    g.code = encodeGhost(g); return g;
  }
}

export class GhostPlayer {
  constructor(ctx, g, race) {
    this.ctx = ctx; this.g = g; this.race = race; this.t = 0; this.on = false; this.pos = new THREE.Vector3(); this.yaw = 0;
    this.dv = new DataView(g.data.buffer, g.data.byteOffset, g.data.byteLength);
    // translucent copy of the rival kart mesh (the part def builds it, so it matches the editor)
    try {
      const def = ctx.registry?.getDef?.('kart_rival'); const kit = ctx.kit;
      if (def?.buildMesh && kit) {
        const m = def.buildMesh({ type: 'kart_rival', props: { personality: 'pacer', color: '#9ff3ff', ghost: true } }, kit);
        m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.38; o.material.depthWrite = false; o.castShadow = false; } });
        this.mesh = m; m.visible = false; (ctx.root || ctx.scene)?.add(m);
      }
    } catch (e) { this.mesh = null; }
  }
  start() { this.on = true; this.t = 0; if (this.mesh) this.mesh.visible = true; }
  sample(i, out) {
    const n = this.g.n; i = Math.max(0, Math.min(n - 1, i)); const o = i * 8, dv = this.dv;
    out.set(this.g.ox + dv.getInt16(o) / 10, this.g.oy + dv.getInt16(o + 2) / 10, this.g.oz + dv.getInt16(o + 4) / 10);
    return (dv.getUint8(o + 6) / 255) * Math.PI * 2;
  }
  tick(dt) {
    if (!this.on) return; const f = this.t * HZ, i = Math.floor(f), k = f - i; this.t += dt;
    const a = new THREE.Vector3(), b = new THREE.Vector3(); const ya = this.sample(i, a), yb = this.sample(i + 1, b);
    this.pos.copy(a).lerp(b, k); let d = yb - ya; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.yaw = ya + d * k;
    if (this.mesh) { this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw; this.mesh.visible = i < this.g.n; }
  }
  get done() { return this.t * HZ >= this.g.n; }
  dispose() { if (this.mesh) { this.mesh.parent?.remove(this.mesh); this.mesh.traverse((o) => { if (o.isMesh) o.material?.dispose?.(); }); this.mesh = null; } }
}

// Staff runs use recorded longitudinal and lateral samples. Reprojecting onto
// the current track keeps playback on the correct side in Mirror class.
export function staffPlayers(race, runs) {
  if(!Array.isArray(runs)||!race.track)return [];
  const out=[];
  for(const [i,run] of runs.slice(0,3).entries()) {
    if(!Array.isArray(run)||!(run[0]>0&&run[0]<600)||typeof run[1]!=='string'||run[1].length>12000)continue;
    const bytes=unb64(run[1]);
    if(!bytes||bytes.length<6||bytes.length%3)continue;
    const g={time:run[0]/race.cls.speed,n:bytes.length/3,data:bytes};
    const p=new GhostPlayer(race.ctx,g,race);
    p.medal=['Bronze','Silver','Gold'][i];
    p.color=[0xed9054,0xcddcf8,0xffdc27][i];
    p.mesh?.traverse(o=>{if(o.isMesh){o.material.color?.setHex(p.color);o.material.opacity=.28;}});
    p.tick=dt=>{
      if(!p.on)return;
      const f=Math.min(1,p.t/g.time)*(g.n-1), k=Math.min(g.n-2,Math.floor(f))*3;
      const lerp=(a,b)=>a+(b-a)*(f-k/3);
      const s=lerp(p.dv.getInt16(k,true),p.dv.getInt16(k+3,true))/4;
      const u=lerp(p.dv.getInt8(k+2),p.dv.getInt8(k+5))/10;
      const T=race.track;
      T.world(s,u,p.pos);
      if(p.mesh) {
        p.mesh.position.copy(p.pos);
        p.mesh.rotation.y=T.heading(s);
        p.mesh.visible=p.t<g.time;
      }
      p.t+=dt;
    };
    out.push(p);
  }
  return out;
}
