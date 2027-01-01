// Stream A (v3: Collision stream V1-04). Collision world: a two-level spatial hash (4 m fine cells for ordinary parts, 64 m
// coarse cells for big scaled parts up to ~1 km, plus a list for anything larger: level-wide seas, scale-64 terrain) of collider
// handles, and a robust cylinder character mover. Pure logic (three.js Vector3 only), runs headless in node for tests.
//
// moveBody(body, dt): body = {pos:Vector3 (feet), vel:Vector3, radius, height, stepHeight?, snap?, maxSlopeDeg?, owner?, grounded, groundCollider}
// Fills: grounded, groundCollider, groundNormal (Vector3), groundY, steep (normal steeper than maxSlopeDeg, default 46),
//   wallNormal (Vector3|null), wallCollider, wallCliff (the wall is a cliff / wall inside a height field, e.g. the wall
//   behind Wall Ledge's shelf, not a steep stretch of its slope), hitCeiling (bool), ceilingCollider,
//   water ({surfaceY, depth, collider, mode, inside, frac, exitNormal, vel, current}|null; see _waterInfo),
//   overlaps[] (non-solid colliders touched: sensors, water, triggers, climb volumes, non-solid hazards), entered[] / left[]
//   (non-solid colliders that started / stopped overlapping this move), climb ({collider, kind, normal}|null: nearest climbable,
//   solid wall touched or non-solid climb volume overlapped), contacts[] ({kind:'ground'|'side'|'head', collider, normal}),
//   landed (true on the step the body touched down), landingSpeed, carryYaw (platform yaw delta this step, add to facing),
//   platformVel (Vector3, velocity of the ground point that carried us; useful to inherit momentum on jump).
// body.height may change between calls (crouch / crawl capsule); use canStand() before growing it back.
// body.cornerSlide (W7, opt-in): a body flank clipping a box corner while moving along that face is pushed sideways past it.
// moveBody modifies vel: vy is zeroed on landing/ceiling, the into-wall component is removed.
// Queries: groundAt, raycast, sweepSphere, sweepBody, overlapCylinder, overlapSphere, canStand, waterAt, volumesAt, volumesNamed.
import * as THREE from 'three';
import { Collider } from './Collider.js';
import { MASK } from '../core/constants.js';

const DEG = Math.PI / 180;
const _pd = [0, 0, 0], _pv = [0, 0, 0], _own = [], _oth = [];
const fin0 = (v) => (Number.isFinite(v) ? v : 0);
const wrapA = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const _l = [0, 0], _q = [0, 0], _w = [0, 0], _g = [0, 0], _q3 = [0, 0];
const _n = new THREE.Vector3(), _n2 = new THREE.Vector3();
const _rng = [0, 0, 0, 0], _ray = [], _rw = [0, 0];
const FINE_MAX = 256;   // a collider covering more fine cells than this goes to the coarse grid
const COARSE = 64;      // coarse cell size (m)
const COARSE_MAX = 256; // ... and more coarse cells than this (> ~1 km square) goes to the huge list
const skipFor = (c, opts) => {
  if (!opts) return false;
  const ig = opts.ignore;
  if (ig && (ig === c.owner || (ig.has && ig.has(c.owner)) || ig === c)) return true;
  if (opts.camera && (c.flags.camIgnore || c.flags.oneWay || c.flags.water)) return true;
  if (opts.filter && !opts.filter(c)) return true;
  return false;
};

const LAYER = 0.3; // metres: thicker than this is no layer (flags.layer)
export class CollisionWorld {
  constructor(opts = {}) {
    this.cell = opts.cellSize ?? 4;
    this.coarse = Math.max(this.cell * 4, opts.coarseSize ?? COARSE);
    this.cells = new Map();   // fine grid
    this.ccells = new Map();  // coarse grid (big scaled parts)
    this.big = [];            // huge colliders (scanned on every query)
    this.all = new Set();
    this._stamp = 1;
    this._cands = [];
    this.onMoveBody = null; // optional hook(body) after each moveBody (World uses it to collect player contacts)
    this.onWater = null; // optional hook(body) after each moveBody that reported body.water (src/water/index.js enriches it)
  }
  _key(ix, iz) { return (ix + 32768) * 65536 + (iz + 32768); }
  _range(c, out = _rng, s = this.cell) {
    out[0] = Math.floor(c.minX / s); out[1] = Math.floor(c.maxX / s); out[2] = Math.floor(c.minZ / s); out[3] = Math.floor(c.maxZ / s);
    return out;
  }
  // level 0 = fine, 1 = coarse, 2 = huge; NaN / infinite bounds are huge (always found, never lost)
  _levelOf(c) {
    const r = this._range(c, _rng, this.cell);
    const n = (r[1] - r[0] + 1) * (r[3] - r[2] + 1);
    if (n <= FINE_MAX) return 0;
    const q = this._range(c, _rng, this.coarse);
    const m = (q[1] - q[0] + 1) * (q[3] - q[2] + 1);
    return m <= COARSE_MAX && Math.abs(q[0]) < 30000 && Math.abs(q[1]) < 30000 && Math.abs(q[2]) < 30000 && Math.abs(q[3]) < 30000 ? 1 : 2;
  }
  _insert(c) {
    const lvl = this._levelOf(c); c._lvl = lvl;
    if (lvl === 2) { c._big = true; c._cells = null; this.big.push(c); return; }
    c._big = false;
    const map = lvl === 0 ? this.cells : this.ccells;
    const rr = this._range(c, _rng, lvl === 0 ? this.cell : this.coarse), x0 = rr[0], x1 = rr[1], z0 = rr[2], z1 = rr[3];
    c._cells = [x0, x1, z0, z1];
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this._key(ix, iz); let a = map.get(k); if (!a) { a = []; map.set(k, a); } a.push(c);
    }
  }
  _unbucket(c) {
    if (c._big) { const i = this.big.indexOf(c); if (i >= 0) { this.big[i] = this.big[this.big.length - 1]; this.big.pop(); } c._big = false; return; }
    const r = c._cells; if (!r) return;
    const map = c._lvl === 1 ? this.ccells : this.cells;
    for (let ix = r[0]; ix <= r[1]; ix++) for (let iz = r[2]; iz <= r[3]; iz++) {
      const k = this._key(ix, iz); const a = map.get(k); if (!a) continue;
      const i = a.indexOf(c); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); }
      if (!a.length) map.delete(k);
    }
    c._cells = null;
  }
  add(desc, owner = null) {
    const c = new Collider(desc, owner);
    this._insert(c); this.all.add(c);
    if (owner && Array.isArray(owner.colliders) && !owner.colliders.includes(c)) owner.colliders.push(c);
    return c;
  }
  remove(c) {
    if (!c || c.removed) return;
    this._unbucket(c); this.all.delete(c); c.removed = true; c.enabled = false;
    const o = c.owner; if (o && Array.isArray(o.colliders)) { const i = o.colliders.indexOf(c); if (i >= 0) o.colliders.splice(i, 1); }
  }
  clear() { for (const c of this.all) { c.removed = true; c.enabled = false; } this.all.clear(); this.cells.clear(); this.ccells.clear(); this.big.length = 0; }
  // re-place a collider after its owner moved (re-buckets only if the level or cell range changed)
  refresh(c) {
    if (c.removed) return;
    c.updateTransform();
    const lvl = this._levelOf(c);
    if (lvl === c._lvl) {
      if (lvl === 2) { if (c._big) return; }
      else {
        const r = this._range(c, _rng, lvl === 0 ? this.cell : this.coarse), o = c._cells;
        if (!c._big && o && o[0] === r[0] && o[1] === r[1] && o[2] === r[2] && o[3] === r[3]) return;
      }
    }
    this._unbucket(c); this._insert(c);
  }
  _scanMap(map, s, minX, minZ, maxX, maxZ, st, out) {
    if (!map.size) return;
    const x0 = Math.floor(minX / s), x1 = Math.floor(maxX / s), z0 = Math.floor(minZ / s), z1 = Math.floor(maxZ / s);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const a = map.get(this._key(ix, iz)); if (!a) continue;
      for (let i = 0; i < a.length; i++) {
        const c = a[i]; if (c._stamp === st) continue; c._stamp = st;
        if (c.enabled && c.maxX >= minX && c.minX <= maxX && c.maxZ >= minZ && c.minZ <= maxZ) out.push(c);
      }
    }
  }
  // candidates whose AABB overlaps the xz rectangle (enabled only). Returns a shared array: copy if you keep it.
  query(minX, minZ, maxX, maxZ, out = this._cands) {
    out.length = 0;
    const st = ++this._stamp; const s = this.cell;
    const nx = Math.floor(maxX / s) - Math.floor(minX / s) + 1, nz = Math.floor(maxZ / s) - Math.floor(minZ / s) + 1;
    if (!(nx * nz <= 4096)) { // enormous / unbounded / NaN query: scan everything
      const any = !(minX === minX && minZ === minZ && maxX === maxX && maxZ === maxZ); // NaN -> return all enabled
      for (const c of this.all) if (c.enabled && (any || (c.maxX >= minX && c.minX <= maxX && c.maxZ >= minZ && c.minZ <= maxZ))) out.push(c);
      return out;
    }
    this._scanMap(this.cells, s, minX, minZ, maxX, maxZ, st, out);
    this._scanMap(this.ccells, this.coarse, minX, minZ, maxX, maxZ, st, out);
    const B = this.big;
    for (let i = 0; i < B.length; i++) { const c = B[i]; if (c.enabled && c._stamp !== st && c.maxX >= minX && c.minX <= maxX && c.maxZ >= minZ && c.minZ <= maxZ) { c._stamp = st; out.push(c); } }
    return out;
  }
  // grid occupancy (debug / perf harness)
  stats() { let fine = 0, coarse = 0; for (const c of this.all) { if (c._big) continue; if (c._lvl === 1) coarse++; else fine++; } return { colliders: this.all.size, fine, coarse, huge: this.big.length, fineCells: this.cells.size, coarseCells: this.ccells.size }; }

  // ---------------------------------------------------------------- character mover
  moveBody(body, dt) {
    const p = body.pos, v = body.vel;
    if (!p || !v || !(dt > 0)) return body;
    // A rider can require more headroom than the mount alone. Keep
    // water, trigger and hazard overlaps on the original body.
    const r = Math.max(0.05, body.radius ?? 0.4), senseH = Math.max(0.1, body.height ?? 1.6);
    const H = Math.max(senseH,body.solidHeight || 0);
    const step = body.stepHeight ?? 0.35, snap = body.snap ?? 0.35;
    const cosMax = Math.cos((body.maxSlopeDeg ?? 46) * DEG);
    const owner = body.owner ?? null, ignore = body.ignore ?? null;
    if (!body.groundNormal || !body.groundNormal.isVector3) body.groundNormal = new THREE.Vector3(0, 1, 0);
    if (!Array.isArray(body.overlaps)) body.overlaps = [];
    if (!Array.isArray(body.contacts)) body.contacts = [];
    if (!Array.isArray(body.entered)) body.entered = [];
    if (!Array.isArray(body.left)) body.left = [];
    if (!Array.isArray(body._ovPrev)) body._ovPrev = [];
    if (body.climb === undefined) body.climb = null;
    if (!body.platformVel || !body.platformVel.isVector3) body.platformVel = new THREE.Vector3();
    if (!body._wn) body._wn = new THREE.Vector3();
    if (!body._kpool) { body._kpool = []; body._kn = 0; }
    body._kn = 0;
    if (!Number.isFinite(p.x + p.y + p.z)) p.set(0, 0, 0);
    if (!Number.isFinite(v.x + v.y + v.z)) v.set(0, 0, 0);
    const wasGrounded = !!body.grounded;
    const prevGround = body.groundCollider;
    // walking up a slope: the footprint's leading edge sits higher than the centre, so a ledge at the top of a ramp
    // must be measured from the slope height under the contact point, not from the feet (see _horizontal)
    body._slopeGround = wasGrounded && prevGround && prevGround.curvedTop && prevGround.enabled && !prevGround.removed ? prevGround : null; this._ramp = body._slopeGround;

    // 1. carry by moving ground collider (linear + yaw about its pivot)
    body.carryYaw = 0; body.platformVel.set(0, 0, 0); body.squeezedBy = null; body._carried = false; body.pushedBy = null; this._dt = dt; this._pg = wasGrounded ? prevGround : null;
    if (wasGrounded && prevGround && prevGround.enabled && !prevGround.removed && prevGround._prev && !prevGround.flags.noCarry) {
      // p2_moving: a tilting ground (hinge, pendulum, spin about a level axis): carried with the material under the feet
      const g = prevGround, d = g.pointDelta(p.x, p.y, p.z, dt, _pd);
      p.x += d[0]; p.y += d[1]; p.z += d[2];
      body.carryYaw = wrapA(fin0(g.owner?.yaw) - g._prev[3]); body.platformVel.set(d[0] / dt, d[1] / dt, d[2] / dt); body._carried = true;
    } else if (wasGrounded && prevGround && prevGround.enabled && !prevGround.removed && (prevGround.vel.lengthSq() > 0 || prevGround.angVel !== 0) && !prevGround.flags.noCarry) {
      const g = prevGround, a = g.angVel * dt;
      const ox = g.pivot.x - g.vel.x * dt, oz = g.pivot.z - g.vel.z * dt;
      const rx = p.x - ox, rz = p.z - oz, c = Math.cos(a), s = Math.sin(a);
      const nx = g.pivot.x + rx * c + rz * s, nz = g.pivot.z - rx * s + rz * c;
      const dx = nx - p.x, dz = nz - p.z, dy = g.vel.y * dt;
      p.x = nx; p.z = nz; p.y += dy;
      body.carryYaw = a; body.platformVel.set(dx / dt, dy / dt, dz / dt); body._carried = true;
    }

    // reset outputs
    body.grounded = false; body.groundCollider = null; body.groundY = null; body.steep = false;
    body.wallNormal = null; body.wallCollider = null; body.hitCeiling = false; body.ceilingCollider = null;
    body.landed = false; body.water = null; body.cornerNudged = 0; body.wallCliff = false;
    body.overlaps.length = 0; body.contacts.length = 0;

    // candidate colliders around the whole motion
    const tdx = v.x * dt, tdz = v.z * dt, tdy = v.y * dt;
    const m = r + 0.6;
    const raw = this.query(Math.min(p.x, p.x + tdx) - m, Math.min(p.z, p.z + tdz) - m, Math.max(p.x, p.x + tdx) + m, Math.max(p.z, p.z + tdz) + m);
    const yLo = Math.min(p.y, p.y + tdy) - snap - step - 0.5, yHi = Math.max(p.y, p.y + tdy) + H + 0.5;
    const cands = body._cands || (body._cands = []); cands.length = 0; let layers = null;
    let hasField=false;
    for (const c of raw) {
      if (c.owner && c.owner === owner) continue;
      if (ignore && (ignore === c.owner || (typeof ignore.has==='function' && ignore.has(c.owner)))) continue;
      if (c.maxY < yLo || c.minY > yHi) continue;
      if (c.flags.layer) { if (c.enabled && c.solid) (layers ||= []).push(c); continue; }
      cands.push(c);
      if(c.shape==='surface' && c.solid && !c.moving && !c.flags.oneWay)hasField=true;
    }

    const ax=p.x, ay=p.y, az=p.z;
    this._mbCands = cands;
    // 2+3. interleaved horizontal / vertical sub-moves
    const hl = Math.hypot(tdx, tdz);
    // sub-move length <= half the radius and <= 0.2 m: wide bodies (karts, mounts, big props) must not hop over a slope lip
    // or a thin part edge in one sub-move (their centre then lands past it and the push-out goes out the far side)
    const n = Math.min(40, Math.max(1, Math.ceil(hl / Math.min(0.5 * r, 0.2)), Math.ceil(Math.abs(tdy) / 0.25)));
    let grounded = wasGrounded;
    let gBest = null; this._edgeSupport = null; this._rim = null;
    for (let i = 0; i < n; i++) {
      body._sx0 = p.x; body._sz0 = p.z;
      p.x += (v.x * dt) / n; p.z += (v.z * dt) / n;
      this._horizontal(body, cands, r, H, step, cosMax);
      const prevFeet = p.y;
      p.y += (v.y * dt) / n;
      gBest = this._vertical(body, cands, r, H, step, snap, grounded, prevFeet);
      if (gBest && grounded && gBest === this._pg) this._keepFirm(body, gBest, cosMax);
      if (gBest && this._offSteep) { this._horizontal(body, cands, r, H, step, cosMax); gBest = this._vertical(body, cands, r, H, step, snap, true, p.y) || gBest; }
      grounded = !!gBest;
      // p3_motion_cam: just left a tilting solid (including a slide into open air): from now on its slope is a moving
      // face beside the body (see _fieldDisc), not the ground; resolve it in this move, not a frame late
      const pg = this._pg;
      if (pg && gBest !== pg && pg._tb && pg.moving) {
        this._pg = gBest;
        this._horizontal(body, cands, r, H, step, cosMax);
        if (gBest) gBest = this._vertical(body, cands, r, H, step, snap, true, p.y) || gBest;
      }
    }

    // p2_moving: pushed by a moving solid this move and still overlapping a solid (pushed into a wall, a pillar, a ceiling):
    // pinned with no way out = squeezed (the owner crushes it: PlayerController._crushCheck, Actor.physicsStep)
    // At seams a floor snap or a lateral push can skip a narrow lip between disc
    // samples. Reject a new penetration of a static surface from a clear axis.
    if(hasField && !body._carried && !body.pushedBy && !body.squeezedBy){
      const dx=p.x-ax,dz=p.z-az,len=Math.hypot(dx,dz);
      if(len>1e-6){
        const slices=Math.min(128,Math.max(2,Math.ceil(len/Math.min(.05,r*.2))));
        const low=step+.025, high=H-.035;
        // A strong side correction can leave the original broad-phase bounds.
        if(len>hl+m){
          for(const c of this.query(Math.min(ax,p.x)-r,Math.min(az,p.z)-r,Math.max(ax,p.x)+r,Math.max(az,p.z)+r)){
            if(c.owner && (c.owner===owner || ignore===c.owner || (typeof ignore?.has==='function'&&ignore.has(c.owner))))continue;
            if(!c.flags.layer&&!cands.includes(c))cands.push(c);
          }
        }
        for(const c of cands){
          if((c.shape!=='surface'&&c.shape!=='cyl')||!c.enabled||!c.solid||c.moving||c.flags.oneWay||
             c.maxY<=Math.min(p.y,ay)+low||c.minY>=Math.max(p.y,ay)+high||
             c.minX>Math.max(ax,p.x)||c.maxX<Math.min(ax,p.x)||c.minZ>Math.max(az,p.z)||c.maxZ<Math.min(az,p.z))continue;
          if(this._axisBlocked(c,ax,az,ay+low,ay+high))continue;
          let blocked=this._axisBlocked(c,p.x,p.z,p.y+low,p.y+high);
          const mid=Math.max(ay,p.y)+Math.max(low,H*.5);
          for(let j=1;!blocked&&j<slices;j++)blocked=c.containsPoint(ax+dx*j/slices,mid,az+dz*j/slices);
          if(!blocked)continue;
          p.x=ax;p.z=az;
          this._wall(body,c,-dx/len,-dz/len);
          p.y=ay+tdy;
          gBest=this._vertical(body,cands,r,H,step,snap,wasGrounded,ay);
          break;
        }
      }
    }

    if (!body.squeezedBy) this._moverClear(body, cands, r, H, step);

    // a thin layer on the ground (a carpet of road): never a wall, a lip or a slope. One moves over the land, only so much higher
    if (layers && v.y <= 0) {
      const top = this._layerTop(layers, p.x, p.z);
      if (gBest ? top > p.y && top < p.y + LAYER : top > p.y - 1e-4 && ay >= top - 0.02) {
        if (!gBest) { gBest = this.groundAt(p.x, p.z, top, LAYER, { ignore: owner })?.collider || null; if (gBest) { if (!wasGrounded) { body.landed = true; body.landingSpeed = Math.max(0, -v.y); } v.y = 0; } }
        if (gBest) p.y = top;
      }
    }

    // ground results
    if (gBest) {
      const c = gBest;
      body.grounded = true; body.groundCollider = c; body.groundY = p.y;
      if (c === this._edgeSupport) {
        // The centre may see the vertical side while the feet stand on the lip.
        const [x, y, z, w] = c._tq;
        const nx = 2 * (x*y - z*w), nz = 2 * (y*z + x*w);
        body.groundNormal.set(nx*c.cos + nz*c.sin, 1 - 2*(x*x + z*z), -nx*c.sin + nz*c.cos);
      } else if (this._steepOver) this._steepOver.normalAt(p.x, p.z, body.groundNormal);
      else if (c.curvedTop) c.normalAt(p.x, p.z, body.groundNormal); else body.groundNormal.set(0, 1, 0);
      if (c === this._rim && body.groundNormal.y < cosMax) body.groundNormal.set(0, 1, 0); // his weight is on the gentle spot behind the rim, not on the rim's own slope
      body.steep = body.groundNormal.y < cosMax;
      body.contacts.push(this._contact(body, 'ground', c, body.groundNormal.x, body.groundNormal.y, body.groundNormal.z));
    } else body.groundNormal.set(0, 1, 0);
    if (body.ceilingCollider) body.contacts.push(this._contact(body, 'head', body.ceilingCollider, 0, -1, 0));

    // 4. overlaps: sensors, water, triggers, climb volumes, hazards (non-solid). Prisms test the body cylinder against the
    // footprint + top/bottom; round volumes (sphere, capsule) use the exact distance from the body axis.
    const feet = p.y, head = p.y + senseH;
    for (const c of cands) {
      if (!c.enabled || c.solid) continue;
      if (p.x + r < c.minX || p.x - r > c.maxX || p.z + r < c.minZ || p.z - r > c.maxZ || c.maxY <= feet || c.minY >= head) continue;
      const l = c.toLocal(p.x, p.z, _l); const d = c.closestLocal(l[0], l[1], _q);
      if (d >= r) continue;
      if (c.round) {
        const yc = c.cy < feet ? feet : c.cy > head ? head : c.cy;
        if (c.sdf(p.x, yc, p.z) >= r) continue;
      } else {
        const top = c.topLocal(_q[0], _q[1]), bot = c.bottomLocal(_q[0], _q[1]);
        if (bot >= head || top <= feet) continue;
      }
      body.overlaps.push(c);
      if (c.flags.water && d <= r * 0.5) {
        c.toLocal(p.x, p.z, _l);
        const surf = c.topLocal(_l[0], _l[1]), bot = c.bottomLocal(_l[0], _l[1]);
        // the water column must reach the lower half of the body (a head poking into a floating pool / blob from below is not swimming)
        if (surf > feet && bot <= feet + senseH * 0.5 && (!body.water || surf > body.water.surfaceY)) body.water = this._waterInfo(c, p.x, p.z, feet, senseH, surf, bot);
      }
    }
    // enter / leave (non-solid volumes), compared with the previous move
    const ov = body.overlaps, prevOv = body._ovPrev, ent = body.entered, lft = body.left;
    ent.length = 0; lft.length = 0;
    if (ov.length || prevOv.length) {
      for (let i = 0; i < ov.length; i++) if (prevOv.indexOf(ov[i]) < 0) ent.push(ov[i]);
      for (let i = 0; i < prevOv.length; i++) if (ov.indexOf(prevOv[i]) < 0) lft.push(prevOv[i]);
      prevOv.length = 0; for (let i = 0; i < ov.length; i++) prevOv.push(ov[i]);
    }
    // climbables: a solid wall touched this move, else a non-solid climb volume overlapped
    body.climb = null;
    if (body.wallCollider) { const K = body.contacts; for (let i = 0; i < K.length; i++) { const k = K[i]; if (k.kind === 'side' && k.collider.flags.climb) { body.climb = this._climbInfo(body, k.collider, k.normal); break; } } }
    if (!body.climb) for (let i = 0; i < ov.length; i++) if (ov[i].flags.climb) { body.climb = this._climbInfo(body, ov[i], null); break; }
    if (body.water && this.onWater) { try { this.onWater(body); } catch (e) { console.error(e); } } // water system enrichment (currents, air, tube normals)
    if (this.onMoveBody) { try { this.onMoveBody(body); } catch (e) { console.error(e); } }
    return body;
  }

  // body.water record for water collider c at (x,z): surface / bottom heights of the column, mode, full submersion, how much
  // of the body is wet (frac 0..1), the outward normal to leave by, the volume's own velocity (mover + flags.vel) and its current
  _waterInfo(c, x, z, feet, H, surf, bot) {
    const head = feet + H, mode = c.flags.waterMode === 'blob' ? 'blob' : 'pool';
    const wet = Math.min(surf, head) - Math.max(bot, feet);
    const o = { surfaceY: surf, depth: surf - feet, bottomY: bot, collider: c, mode, inside: head <= surf && feet >= bot, frac: H > 0 ? Math.max(0, Math.min(1, wet / H)) : 0,
      exitNormal: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: 0 }, current: { x: 0, y: 0, z: 0 } };
    if (mode === 'blob') {
      const yc = Math.max(bot, Math.min(surf, feet + H * 0.5));
      c.outwardNormal(x, yc, z, _n2); o.exitNormal.x = _n2.x; o.exitNormal.y = _n2.y; o.exitNormal.z = _n2.z;
    }
    c.velocityAt(x, z, _n2); o.vel.x = _n2.x; o.vel.y = _n2.y; o.vel.z = _n2.z;
    c.currentWorld(_n2); o.current.x = _n2.x; o.current.y = _n2.y; o.current.z = _n2.z;
    return o;
  }
  // body.climb record: {collider, kind, normal (Vector3, horizontal, out of the climbable toward the body), vel (surface velocity)}
  _climbInfo(body, c, n) {
    const rec = body._climbRec || (body._climbRec = { collider: null, kind: '', normal: new THREE.Vector3(), vel: new THREE.Vector3() });
    rec.collider = c; rec.kind = typeof c.flags.climb === 'string' ? c.flags.climb : 'ladder';
    const p = body.pos, f = c.flags.climbDir;
    if (n) rec.normal.copy(n);
    else if (Array.isArray(f)) { c.dirToWorld(+f[0] || 0, +(f.length > 2 ? f[2] : f[1]) || 0, _g); const l = Math.hypot(_g[0], _g[1]) || 1; rec.normal.set(_g[0] / l, 0, _g[1] / l); }
    else {
      const l = c.toLocal(p.x, p.z, _l), sd = c.footprintSD(l[0], l[1], _q3);
      let ex = l[0] - _q3[0], ez = l[1] - _q3[1]; if (sd < 0) { ex = -ex; ez = -ez; }
      const el = Math.hypot(ex, ez);
      if (el > 1e-6) { c.dirToWorld(ex / el, ez / el, _g); rec.normal.set(_g[0], 0, _g[1]); }
      else { const vx = c.cx - p.x, vz = c.cz - p.z, vl = Math.hypot(vx, vz); if (vl > 1e-6) rec.normal.set(-vx / vl, 0, -vz / vl); else rec.normal.set(0, 0, 1); }
    }
    c.velocityAt(p.x, p.z, rec.vel);
    return rec;
  }

  _axisBlocked(c,x,z,lo,hi){
    if(hi<=lo||!c.contains(x,z))return false;
    const top=c.worldTop(x,z),base=c.worldBottom(x,z);
    return top>base && top>lo && base<hi;
  }
  _wall(body, c, nx, nz) {
    const v = body.vel; const vn = v.x * nx + v.z * nz;
    if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; }
    body.wallNormal = body._wn.set(nx, 0, nz); body.wallCollider = c; body.wallCliff = false;
    let found = false;
    for (const k of body.contacts) if (k.collider === c && k.kind === 'side') { k.normal.set(nx, 0, nz); found = true; break; }
    if (!found) body.contacts.push(this._contact(body, 'side', c, nx, 0, nz));
  }
  // pooled contact records (valid until the body's next moveBody; copy them if you keep them longer)
  _contact(body, kind, collider, nx, ny, nz) {
    const pool = body._kpool; let k = pool[body._kn];
    if (!k) { k = { kind, collider, normal: new THREE.Vector3() }; pool.push(k); }
    body._kn++;
    k.kind = kind; k.collider = collider; k.normal.set(nx, ny, nz);
    return k;
  }

  _horizontal(body, cands, r, H, step, cosMax) {
    const p = body.pos;
    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      for (const c of cands) {
        if (!c.enabled || !c.solid || c.flags.oneWay) continue;
        if (p.x + r < c.minX || p.x - r > c.maxX || p.z + r < c.minZ || p.z - r > c.maxZ) continue;
        const feet = p.y, head = p.y + H;
        if (c.maxY <= feet + 1e-4 || c.minY >= head - 0.02) continue;
        const l = c.toLocal(p.x, p.z, _l); const d = c.closestLocal(l[0], l[1], _q);
        if (d >= r) continue;
        // p2_moving: a solid moving INTO the body gets no step-up allowance (steps are for the body walking onto a ledge): its low
        // leading edge (a swinging wall's foot, a sliding slab) shoves the body at once instead of sliding under it until it is tall
        let st = step;
        if (c !== this._pg && c.moving) { c.pointDelta(p.x, feet + 0.05, p.z, this._dt || 0.01, _pv); if (_pv[0] * (p.x - c.cx) + _pv[2] * (p.z - c.cz) > 0) st = Math.min(step, 0.05); }
        if (this._solidPush(body, cands, c, l, d, r, H, st, cosMax)) pushed = true;
        // height fields: the solid may rise abruptly inside the footprint (wall behind a shelf, arch side, tunnel wall):
        // scan the whole body disc, not just the centre / nearest footprint point
        else if (c.isField && this._fieldDisc(body, c, r, H, st, cosMax)) pushed = true;
      }
      if (!pushed) break;
      // F4 anti-tunnelling guarantee: a sub-move the pushes could not resolve (a gap narrower than the body, pinched between
      // two faces) is not accepted: return to where this sub-move started (if that was free) and stop moving into it
      if (iter === 3 && body._sx0 !== undefined) this._unstick(body, cands, r, H, step);
    }
  }
  // is the body disc overlapping a solid (beyond a small skin)? height fields use the walkable-profile rays, prisms the
  // nearest footprint point; round shapes resolve exactly and are skipped. Returns the collider or null.
  _overlapping(body, cands, r, H, step, except = null) {
    const p = body.pos, feet = p.y, head = p.y + H, rr = r - 0.03;
    const tanM = 1.2;
    for (const c of cands) {
      if (!c.enabled || !c.solid || c.flags.oneWay || c === except) continue;
      if (p.x + rr < c.minX || p.x - rr > c.maxX || p.z + rr < c.minZ || p.z - rr > c.maxZ || c.maxY <= feet + step || c.minY >= head - 0.03) continue;
      // round shapes: the body axis (above step height) inside the solid. One sphere alone resolves exactly, but a body
      // pinched in the cusp of two overlapping spheres (Peanut Moon) is pushed back and forth and must be caught here too
      if (c.round) { const yc = Math.max(feet + step, Math.min(head - 0.05, c.cy)); if (c.sdf(p.x, yc, p.z) < 0) return c; continue; } // curved undersides hold the axis (head - 0.02), not the disc
      const l = c.toLocal(p.x, p.z, _l), d = c.closestLocal(l[0], l[1], _q);
      if (d >= rr) continue;
      const top = c.topLocal(_q[0], _q[1]), bot = c.bottomLocal(_q[0], _q[1]);
      if (top > feet + step + 0.01 && bot < head - 0.03 && top > bot) return c;
      if (c.isField) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, t = this._fieldRay(c, l[0], l[1], Math.cos(a), Math.sin(a), rr, feet, head, step, tanM); if (t >= 0) return c; }
    }
    return null;
  }
  _unstick(body, cands, r, H, step) {
    const p = body.pos, c = this._overlapping(body, cands, r, H, step); if (!c) return;
    // sliding down c itself, which still rises behind him: he is on his way off it, not pinched. Put back, he would hang there
    if (body.sliding && c === this._pg && c.isField && !this._overlapping(body, cands, r, H, step, c)) return;
    const x1 = p.x, z1 = p.z; p.x = body._sx0; p.z = body._sz0;
    if (this._overlapping(body, cands, r, H, step)) { p.x = x1; p.z = z1; return; } // started stuck too: keep resolving next time
    const mx = x1 - p.x, mz = z1 - p.z, ml = Math.hypot(mx, mz);
    if (ml > 1e-6) this._wall(body, c, -mx / ml, -mz / ml);
  }
  // one solid collider vs the body (centre local l, nearest-footprint distance d < r): push out; true when it pushed
  _solidPush(body, cands, c, l, d, r, H, step, cosMax) {
    const p = body.pos, feet = p.y, head = p.y + H;
    if (d > 1e-6) {
      const top = c.topLocal(_q[0], _q[1]), bot = c.bottomLocal(_q[0], _q[1]);
      if (bot >= head - 0.02) return false;
      const k = 1 / d; c.dirToWorld((l[0] - _q[0]) * k, (l[1] - _q[1]) * k, _w);
      let base = feet;
      const sg = body._slopeGround;
      if (sg && sg !== c && top > feet + step) { // ground height under the contact point (ramp running into a ledge)
        const gx = p.x - _w[0] * d, gz = p.z - _w[1] * d;
        if (sg.contains(gx, gz)) { const gy = sg.worldTop(gx, gz); if (gy > base && gy < feet + r * 1.25) base = gy; }
      }
      if (top <= base + step + 1e-4) {
        // walkable step: only block it when there is no headroom on top (low ceiling over the step)
        if (top <= feet + 0.02 || !this._blockedAbove(body, cands, r, H, top, c)) return false;
      }
      // W7 corner slide (opt-in, player): clipping the corner of a box with the body's flank while moving mostly along
      // that face (fence posts, crate rows, door frames) slides us sideways past it instead of resolving along the
      // diagonal corner normal, which cancelled ~85% of the forward speed on every post
      if (body.cornerSlide && !c.curvedTop && c.shape === 'box' && this._cornerSlide(body, c, l, r)) return true;
      const push = r - d + 1e-4; p.x += _w[0] * push; p.z += _w[1] * push;
      this._wall(body, c, _w[0], _w[1]); if (c.moving) body.pushedBy = c;
      return true;
    }
    if (c.curvedTop || c.curvedBot) return this._surfaceInside(body, c, l, r, H, step, cosMax);
    const top = c.topLocal(l[0], l[1]), bot = c.bottomLocal(l[0], l[1]);
    if (bot >= head - 0.02) return false;
    if (top <= feet + step + 1e-4 && (top <= feet + 0.02 || !this._blockedAbove(body, cands, r, H, top, c))) return false;
    this._pushOutInside(body, c, l, r, top - feet);
    return true;
  }
  // F4: a body disc vs the INSIDE of a height field. Walk 16 rays out from the body centre over the field's top/bottom and
  // find where a rise that cannot be stepped or walked (a jump of more than stepHeight between neighbouring samples, beyond
  // what a max-slope ramp would climb) or a solid reaching the head begins. Smooth slopes are left to _surfaceInside (centre
  // gradient), only discontinuities count here, so walkable fields, stepped height-maps and ramps behave as before.
  // The deepest wall found is resolved along the wall-face normal (fitted from two neighbouring rays) to exactly r away.
  _fieldDisc(body, c, r, H, step, cosMax) {
    const p = body.pos, feet = p.y, head = feet + H;
    const l = c.toLocal(p.x, p.z, _l), lx = l[0], lz = l[1];
    // p3_motion_cam: the slope of a TILTING solid that is not the body's ground (a slab tipping away under a machine that slid off
    // it, a trapdoor swinging back up under a parked kart) is a moving face, not a ramp or a step to climb with the rim: anything
    // inside the disc above the feet (measured from the feet, not sample to sample) is a wall that shoves the body ahead of it.
    // Airborne over a walkable top, keep the usual landing rules. A steep flank still pushes.
    let flat = !!c._tb && c.moving && c !== this._pg;
    if (flat && !this._pg && c.inFoot(lx, lz)) { const t0 = c.topLocal(lx, lz); if (t0 > feet - 1.5 && t0 <= feet + step && c.normalAt(p.x, p.z, _n).y >= cosMax) flat = false; }
    if (flat) step = Math.min(step, 0.05);
    // cheap pre-pass: anything taller than a step (or reaching the head) anywhere under the disc?
    // Match the 16 sweep rays at the full radius. A smaller test disc repeatedly loses shallow wall contacts
    // (a kart held against a tunnel rolled in 2 cm and was pushed out again, over and over).
    if (!c.fieldDiscHit(lx, lz, r, feet + step, head - 0.02, true)) return false;
    const tanM = flat ? 0 : Math.min(4, Math.sqrt(Math.max(0, 1 - cosMax * cosMax)) / Math.max(0.05, cosMax));
    const N = 16; let best = -1, bestT = Infinity, keep = r;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, t = this._fieldRay(c, lx, lz, Math.cos(a), Math.sin(a), r, feet, head, step, tanM, flat);
      if (t < 0) continue;
      const more = best < 0 ? 1 : this._keep - t - (keep - bestT); // on a leaning face every ray asks for the same few millimetres: the nearest one faces it
      if (more > 0.003 || (more > -0.003 && t < bestT)) { bestT = t; best = a; keep = this._keep; }
    }
    if (best < 0) return false;
    // wall-face normal: fit the line through the boundary points of two rays either side of the deepest one
    let nx = -Math.cos(best), nz = -Math.sin(best), fit = false;
    const da = 0.35, reach = r * 1.6;
    const t1 = this._fieldRay(c, lx, lz, Math.cos(best - da), Math.sin(best - da), reach, feet, head, step, tanM, flat);
    const t2 = this._fieldRay(c, lx, lz, Math.cos(best + da), Math.sin(best + da), reach, feet, head, step, tanM, flat);
    if (t1 >= 0 && t2 >= 0) {
      const ax = Math.cos(best - da) * t1, az = Math.sin(best - da) * t1, bx = Math.cos(best + da) * t2, bz = Math.sin(best + da) * t2;
      const ex = bx - ax, ez = bz - az, el = Math.hypot(ex, ez);
      if (el > 1e-4) {
        let fx = -ez / el, fz = ex / el; // perpendicular to the face
        if (fx * -ax + fz * -az < 0) { fx = -fx; fz = -fz; } // point from the face toward the body centre (local origin)
        const fd = -ax * fx + -az * fz;
        if (fx * nx + fz * nz > 0.7 && fd >= 0 && fd <= bestT + 1e-6) { nx = fx; nz = fz; fit = true; }
      }
    }
    if (t1 > 1e-3 && t2 > 1e-3 && ((this._pg && c !== this._pg && !flat) || !fit)) {
      // A face that curves (a cone, a boulder) has no line to fit. The ray itself is up to 11 degrees off, and which ray is the deepest
      // changes as he moves along, so his way along the face kept turning. Two rays either side give the direction it really faces, and
      // two closer ones, if that was far off, once more.
      const turn = (u, v, h) => Math.atan((1 / v - 1 / u) / (1 / v + 1 / u) / Math.tan(h)), h = 0.2;
      let off = turn(t1, t2, da);
      if (Math.abs(off) > 0.03 && Math.abs(off) <= da) {
        const a = best + off, u = this._fieldRay(c, lx, lz, Math.cos(a - h), Math.sin(a - h), reach, feet, head, step, tanM, flat), v = this._fieldRay(c, lx, lz, Math.cos(a + h), Math.sin(a + h), reach, feet, head, step, tanM, flat);
        if (u > 1e-3 && v > 1e-3) off += turn(u, v, h);
      }
      if (Math.abs(off) <= da) { nx = -Math.cos(best + off); nz = -Math.sin(best + off); } // farther: another face, keep the ray
    }
    // Out only until the ray that found the face is clear of it. The rays are 22 degrees apart, so the face itself can be up to 2% of the
    // radius nearer than any of them sees; measured to the face, a kart held against it sank in unseen and was put back 2 cm, over and over.
    const push = (keep - bestT) * Math.max(0.7, -(nx * Math.cos(best) + nz * Math.sin(best))) + 1e-4;
    if (!(push > 1e-5)) return false;
    c.dirToWorld(nx, nz, _w);
    p.x += _w[0] * push; p.z += _w[1] * push;
    this._wall(body, c, _w[0], _w[1]); body.wallCliff = true; if (c.moving) body.pushedBy = c;
    return true;
  }
  // distance along local ray (ux,uz) from (lx,lz) to the first unwalkable rise of field c within maxT, or -1.
  // _keep: how far off that rise has to stay. A wall: the whole radius. A flank too steep to roll up: only as far as it is too high for,
  // or a body leaning on it is thrown clear, rolls in again and is thrown clear again.
  _fieldRay(c, lx, lz, ux, uz, maxT, feet, head, step, tanM, flat = false) {
    // At a new face the feet can spend one step of clearance over the entire ray.
    // Re-granting that step at every sample lets smooth, tall slopes reach into the
    // torso. Keep the support surface free for sliding, and allow landings from above.
    const flank = this._pg && c !== this._pg && !flat;
    // Neither measure may hang on where the samples happen to fall: a rounded foot was a wall at one spot and none a centimetre closer, and
    // a body held against it was let in and thrown out by turns. So his own ground is judged by its rise over a window that moves along
    // the ray in half steps (whole ones for wide bodies such as karts, which cost more), and another face by all it rises beyond a walkable slope since the lowest place on the way (`low`).
    const K = Math.max(6, Math.ceil(maxT / 0.07)), W = maxT / K, half = !flank && K < 9 ? 2 : 1, dt = W / half, wide = step + W * tanM, H = _ray;
    // The slope he walks on goes on under the ray: what it leads up to is measured from there, not from his feet (as in _solidPush). Measured
    // from the feet, land cut by a pipe stopped him half a metre before the top of every ramp that runs up to it.
    const up = flank && this._ramp && this._ramp !== c ? this._ramp : null, foot = (t) => {
      if (!up) return feet; c.dirToWorld(lx + ux * t, lz + uz * t, _rw); const x = _rw[0] + c.cx, z = _rw[1] + c.cz; if (!up.contains(x, z)) return feet;
      const y = up.worldTop(x, z); return y > feet && y <= feet + t * tanM + 0.02 ? y : feet;
    };
    const at = (t) => { // height he has to get over at t along the ray: the ground's own where nothing stands in the way
      const sx = lx + ux * t, sz = lz + uz * t; if (!c.inFoot(sx, sz)) return foot(t); // the footprint's outer edge is handled by _solidPush
      const top = c.topLocal(sx, sz); if (top <= feet + 1e-4) return foot(t); // below the feet
      const bot = c.bottomLocal(sx, sz); return bot >= head - 0.02 || top <= bot ? foot(t) : top; // under it
    };
    const before = (t) => (t > 0 && !flat ? at(t) : feet);
    let low = feet; H[0] = feet;
    const over = (h, h0, t) => h > feet && (flat ? h - feet > step : flank ? h - t * tanM - low > step : h - h0 > wide);
    for (let k = 1; k <= half * K; k++) {
      const t = dt * k, h = H[k] = at(t);
      if (!over(h, flat || k < half ? feet : H[k - half], t)) { low = Math.min(low, h - t * tanM); continue; }
      let lo = t - dt, hi = t;
      for (let j = 0; j < 10; j++) { const m = (lo + hi) / 2, q = at(m); if (over(q, q > feet && !flank ? before(m - W) : feet, m)) hi = m; else { lo = m; low = Math.min(low, q - m * tanM); } }
      this._keep = maxT;
      if (flank) { // back until the place where it gets too high for him meets the rim, no farther (a sheer wall: the whole radius)
        const y = low + step + maxT * tanM;
        if (at(hi) < y) {
          if (at(maxT) >= y) { let u = hi, v = maxT; for (let j = 0; j < 9; j++) { const m = (u + v) / 2; if (at(m) >= y) v = m; else u = m; } this._keep = Math.min(maxT, hi + maxT - u); }
          else if (at(hi) - before(hi - W) <= wide) this._keep = Math.min(maxT, hi + 0.002); // it levels off before that
        }
      }
      return hi;
    }
    return -1;
  }
  // direction (world, into _w) away from the solid samples of field c under the disc (local centre l): the mean of the blocked
  // sample offsets, negated. False when no sample is blocked.
  _fieldPushDir(c, l, r, lo, hi) {
    let sx = 0, sz = 0, n = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (const f of [0.5, 0.97]) {
        const ux = Math.cos(a) * r * f, uz = Math.sin(a) * r * f, x = l[0] + ux, z = l[1] + uz;
        if (!c.inFoot(x, z)) continue; const top = c.topLocal(x, z), bot = c.bottomLocal(x, z);
        if (top > lo && bot < hi && top > bot) { sx += ux; sz += uz; n++; }
      }
    }
    if (!n) return false;
    const L = Math.hypot(sx, sz); if (L < 1e-9) { _w[0] = 0; _w[1] = 0; return true; }
    c.dirToWorld(-sx / L, -sz / L, _w); return true;
  }
  // centre deep inside a height field's solid (spawned / carried / squeezed in): the nearest free spot by a radial search,
  // preferring the way the body came from this substep (so it is never resolved out through the far side of a wall).
  // Returns true when it moved the body.
  _fieldEscape(body, c, l, r, H, step, upPen) {
    const p = body.pos, feet = p.y, head = feet + H, lx = l[0], lz = l[1];
    const free = (x, z) => { if (!c.inFoot(x, z)) return true; const top = c.topLocal(x, z), bot = c.bottomLocal(x, z); return bot >= head - 0.02 || top <= feet + step || top <= bot; };
    const span = Math.hypot(c.hx, c.hz) * 2 + r, dt = Math.max(0.05, r / 3), K = Math.min(400, Math.ceil(span / dt));
    const rayFree = (ux, uz) => {
      for (let k = 1; k <= K; k++) {
        const t = k * dt; if (!free(lx + ux * t, lz + uz * t)) continue;
        let lo = (k - 1) * dt, hi = t;
        for (let j = 0; j < 10; j++) { const m = (lo + hi) / 2; if (free(lx + ux * m, lz + uz * m)) hi = m; else lo = m; }
        return hi;
      }
      return Infinity;
    };
    let bu = 1, bv = 0, bt = Infinity;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), t = rayFree(u, v); if (t < bt) { bt = t; bu = u; bv = v; } }
    // the way back along this substep's motion (world -> local)
    if (Number.isFinite(body._sx0)) {
      c.toLocal(body._sx0, body._sz0, _g); const bx = _g[0] - lx, bz = _g[1] - lz, bl = Math.hypot(bx, bz);
      if (bl > 1e-5) { const u = bx / bl, v = bz / bl, t = rayFree(u, v); if (t < Infinity && t <= Math.max(bt + r, bl + 0.05)) { bt = t; bu = u; bv = v; } }
    }
    if (upPen < bt + r && upPen < 1.2 && !(Number.isFinite(bt) && this._wallHere(body, c))) { p.y += upPen + 1e-4; return true; }
    if (this._pushAlong(body, c, r, H, step)) return true; // p2_moving: swept into us: out ahead of it
    if (!Number.isFinite(bt)) return false;
    if (body._carried || c.moving) body.squeezedBy = c;
    c.dirToWorld(bu, bv, _w);
    const dist = bt + r + 1e-4; p.x += _w[0] * dist; p.z += _w[1] * dist;
    this._wall(body, c, _w[0], _w[1]); body.wallCliff = true;
    return true;
  }
  // p2_moving: the body's centre is inside solid c because c moved INTO it this step (the column was clear of c's previous pose at
  // some body height that is inside c now): push the body out ahead of the solid, along the material's horizontal motion, instead
  // of out of the nearest face (for a thin wall or a fast hinge / pendulum tip the nearest face can be the far side: tunnelling).
  // Mostly-downward motion (a slab coming down on it) and straight-up motion (a lift under it) keep the old resolution (squeeze /
  // pop on top). Returns true when it pushed; marks body.pushedBy (pinned against something else = squeezed, see moveBody).
  _pushAlong(body, c, r, H, step) {
    if (!c.moving) return false;
    const p = body.pos, dt = this._dt || 0.01; let dx = 0, dy = 0, dz = 0, into = false;
    for (let k = 0; k < 3; k++) {
      const y = p.y + H * (k === 0 ? 0.25 : k === 1 ? 0.5 : 0.85);
      if (!c.containsPoint(p.x, y, p.z)) continue;
      c.pointDelta(p.x, y, p.z, dt, _pv);
      if (c.containsPoint(p.x + _pv[0], y + _pv[1], p.z + _pv[2])) return false; // was inside before it moved: not swept in
      if (!into) { into = true; dx = _pv[0]; dy = _pv[1]; dz = _pv[2]; }
    }
    if (!into) return false;
    const hl = Math.hypot(dx, dz);
    if (hl < 1e-7 || (dy < 0 && -dy > hl * 1.2)) return false;
    const ux = dx / hl, uz = dz / hl, lo = p.y + step, hi = p.y + H - 0.02;
    // out of the whole moving body (every solid collider of c's owner: a wall's merlons, a compound part), not just c
    const own = _own, oth = _oth; own.length = 0; oth.length = 0; own.push(c);
    for (const o of this._mbCands || []) if (o !== c) (c.owner && o.owner === c.owner && o.enabled && o.solid && !o.flags.oneWay ? own : oth).push(o);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const o of own) { if (o.minX < x0) x0 = o.minX; if (o.maxX > x1) x1 = o.maxX; if (o.minZ < z0) z0 = o.minZ; if (o.maxZ > z1) z1 = o.maxZ; }
    const x00 = p.x, z00 = p.z, hit = (x, z, L = own) => { p.x = x; p.z = z; const h = !!this._overlapping(body, L, r, H, step); p.x = x00; p.z = z00; return h; };
    const span = Math.hypot(x1 - x0, z1 - z0) + 2 * r + 0.1, ds = Math.max(0.03, r / 4);
    let t = ds, ok = false;
    for (; t <= span; t += ds) { if (hit(p.x + ux * t, p.z + uz * t, oth)) break; if (!hit(p.x + ux * t, p.z + uz * t)) { ok = true; break; } }
    if (!ok) return false;
    let a = t - ds, b = t;
    for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (hit(p.x + ux * m, p.z + uz * m)) a = m; else b = m; }
    p.x += ux * (b + 1e-3); p.z += uz * (b + 1e-3);
    this._wall(body, c, ux, uz); body.pushedBy = c;
    return true;
  }
  // p2_moving: end of a move. Still overlapping a solid? If a MOVING solid is in it (its flank or underside came onto the body:
  // a falling wall's top, a swinging slab), shove the body clear ahead of that solid's motion when the way is free; when it is
  // not (another solid there, or the solid comes straight down onto it) the body is pinned: squeezed. Pushed earlier this move
  // and now stuck in something else: pinned too.
  _moverClear(body, cands, r, H, step) {
    const c = this._overlapping(body, cands, r, H, step); if (!c) return;
    const p = body.pos; let mv = c.moving ? c : null;
    if (!mv) { const rr = r - 0.03, feet = p.y, head = p.y + H; for (const o of cands) if (o !== c && o.moving && o.enabled && o.solid && !o.flags.oneWay && o.cylOverlap(p.x, p.z, rr, feet + step, head - 0.03)) { mv = o; break; } }
    if (!mv) { if (body.pushedBy) body.squeezedBy = body.pushedBy; return; }
    // the material's motion where it meets the body (top of the body when it comes from above, else its middle)
    const yb = mv.minY > p.y + H * 0.5 ? p.y + H - 0.05 : p.y + H * 0.5;
    mv.pointDelta(p.x, Math.min(Math.max(yb, mv.minY), mv.maxY), p.z, this._dt || 0.01, _pv);
    const hl = Math.hypot(_pv[0], _pv[2]);
    if (hl > 1e-7 && !(_pv[1] < 0 && -_pv[1] > hl * 6)) {
      const ux = _pv[0] / hl, uz = _pv[2] / hl, x0 = p.x, z0 = p.z;
      const own = _own, oth = _oth; own.length = 0; oth.length = 0; for (const o of cands) (o.owner === mv.owner && o.enabled && o.solid && !o.flags.oneWay ? own : oth).push(o);
      const hit = (x, z) => { p.x = x; p.z = z; return !!this._overlapping(body, own, r, H, step); };
      const span = Math.min(8, Math.hypot(mv.maxX - mv.minX, mv.maxZ - mv.minZ) + 2 * r), ds = Math.max(0.03, r / 4);
      for (let t = ds; t <= span; t += ds) {
        // the way ahead runs into something else (a wall, a pillar): pinned, never shoved through it
        p.x = x0 + ux * t; p.z = z0 + uz * t; if (this._overlapping(body, oth, r, H, step)) { p.x = x0; p.z = z0; break; }
        if (hit(x0 + ux * t, z0 + uz * t)) { if (t + ds > span) { p.x = x0; p.z = z0; } continue; }
        let a = t - ds, b = t; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (hit(x0 + ux * m, z0 + uz * m)) a = m; else b = m; }
        p.x = x0 + ux * (b + 1e-3); p.z = z0 + uz * (b + 1e-3);
        if (!this._overlapping(body, cands, r, H, step)) { this._wall(body, mv, ux, uz); body.pushedBy = mv; return; }
        p.x = x0; p.z = z0; break; // the way ahead is blocked by something else: pinned
      }
    }
    body.squeezedBy = mv;
  }
  // corner of a box touched by the body's flank: if the motion runs along one of the two faces meeting there (tangential
  // speed >= 2x the speed toward that face) and the body overlaps that face's line by <= 0.6 r, push out along that
  // face's normal only (sideways). Returns false to fall back to the ordinary corner-normal push.
  _cornerSlide(body, c, l, r) {
    const p = body.pos, v = body.vel;
    const qx = l[0] < -c.hx ? -c.hx : l[0] > c.hx ? c.hx : l[0], qz = l[1] < -c.hz ? -c.hz : l[1] > c.hz ? c.hz : l[1];
    const ox = l[0] - qx, oz = l[1] - qz;
    if (ox === 0 || oz === 0) return false; // not a corner region (face contact)
    // velocity in local footprint axes (same rotation as toLocal)
    const vx = v.x * c.cos - v.z * c.sin, vz = v.x * c.sin + v.z * c.cos;
    const ax = Math.abs(ox), az = Math.abs(oz);
    let nx = 0, nz = 0, push = 0;
    if (Math.abs(vz) >= 2 * Math.abs(vx) && vz * oz < 0 && r - ax <= 0.6 * r && az < r) { nx = Math.sign(ox); push = Math.sqrt(r * r - oz * oz) - ax; }
    else if (Math.abs(vx) >= 2 * Math.abs(vz) && vx * ox < 0 && r - az <= 0.6 * r && ax < r) { nz = Math.sign(oz); push = Math.sqrt(r * r - ox * ox) - az; }
    else return false;
    if (!(push > 0)) return false;
    c.dirToWorld(nx, nz, _w);
    p.x += _w[0] * (push + 1e-4); p.z += _w[1] * (push + 1e-4);
    this._wall(body, c, _w[0], _w[1]);
    return true;
  }
  // centre inside footprint of a box/cyl (or flat part of a surface): push out along least penetration
  _pushOutInside(body, c, l, r, upPen = Infinity) {
    const p = body.pos; let nx, nz, dist;
    if (c.shape === 'cyl') {
      const len = Math.hypot(l[0], l[1]);
      if (len > 1e-6) { nx = l[0] / len; nz = l[1] / len; } else { nx = 1; nz = 0; }
      dist = c.r - len + r;
    } else if (c.shape !== 'box' && c.shape !== 'surface') {
      // poly / sphere / capsule: out through the nearest footprint boundary point (poly: that edge's outward normal)
      const sd = c.footprintSD(l[0], l[1], _q3);
      if (c.shape === 'poly') { c.polyEdgeNormal(c._edge, _g); nx = _g[0]; nz = _g[1]; }
      else { const ex = _q3[0] - l[0], ez = _q3[1] - l[1], el = Math.hypot(ex, ez); if (el > 1e-6) { nx = ex / el; nz = ez / el; } else { nx = 1; nz = 0; } }
      // nearest point, then along the normal: dist = depth to the boundary + radius (poly: depth measured along the normal)
      const along = (_q3[0] - l[0]) * nx + (_q3[1] - l[1]) * nz;
      dist = Math.max(-sd, along, 0) + r;
    } else {
      const px = c.hx - Math.abs(l[0]), pz = c.hz - Math.abs(l[1]);
      if (px < pz) { nx = l[0] >= 0 ? 1 : -1; nz = 0; dist = px + r; } else { nx = 0; nz = l[1] >= 0 ? 1 : -1; dist = pz + r; }
    }
    // embedded (spawned inside / something moved into us): pop up on top when that is the shorter way out
    if (upPen < dist && upPen < 1.2) { p.y += upPen + 1e-4; return; }
    if (this._pushAlong(body, c, r, body.height ?? 1.6, body.stepHeight ?? 0.35)) return; // p2_moving: swept into us: out ahead of it
    // centre got inside a solid because it (or the ground carrying us) moved: report a squeeze (crush) to the owner
    if (body._carried || c.moving) body.squeezedBy = c;
    c.dirToWorld(nx, nz, _w);
    p.x += _w[0] * (dist + 1e-4); p.z += _w[1] * (dist + 1e-4);
    this._wall(body, c, _w[0], _w[1]);
  }
  // player only: a steep nick no higher than a step, with ground he can stand on right behind it (n: the normal here). He steps over it
  // like any low edge; as a slope it would hold him up for good, however small.
  nickAt(body, c, n, feet) {
    const l = Math.hypot(n.x, n.z); if (!body.wallDeg || !c.curvedTop || c.round || c.flags.quarterPipe || l < 1e-6) return false;
    const x = body.pos.x - n.x / l * 0.12, z = body.pos.z - n.z / l * 0.12; if (!c.contains(x, z)) return false;
    const h = c.worldTop(x, z), cosMax = Math.cos((body.maxSlopeDeg ?? 46) * DEG) - 0.012;
    return h <= feet + (body.stepHeight ?? 0.35) && h >= feet && c.normalAt(x, z, _n2).y >= cosMax;
  }
  // centre inside a height-field surface: block steep/too-high rises (push downhill) and low undersides (arches)
  _surfaceInside(body, c, l, r, H, step, cosMax) {
    const p = body.pos, feet = p.y, head = p.y + H;
    const top = c.topLocal(l[0], l[1]), bot = c.bottomLocal(l[0], l[1]);
    if (top <= bot) return false; // nothing here: a corner of the box round a bent piece (it lifted him by a step, again and again: he hung on its end for good)
    if (bot >= head - 0.02) return false; // passing underneath
    if (top <= feet + 1e-4) return false; // on / above it
    const penTop = top - feet, penBot = c.curvedBot ? head - bot : Infinity;
    const useBottom = penBot < penTop;
    if (!useBottom && penTop <= step) {
      c.normalAt(p.x, p.z, _n);
      if (_n.y >= cosMax - 0.012) return false; // walkable rise (small tolerance: finite-difference noise at exactly max slope)
      if (this.nickAt(body, c, _n, feet)) return false;
    }
    // F4: centre inside a height field's cliff / wall / low underside (more than a step of solid, or the head under its
    // bottom): following the top / bottom gradient can lead deeper in or out through the far side (a kart pushed through a
    // tube's shell toward its higher arch). Back out the nearest way, preferring the way the body came.
    if (c.isField && (useBottom || penTop > step)) return this._fieldEscape(body, c, l, r, H, step, penTop);
    const sx = p.x, sz = p.z;
    for (let k = 0; k < 6; k++) {
      const f = useBottom ? head - 0.02 - c.worldBottom(p.x, p.z) : c.worldTop(p.x, p.z) - (feet - 0.002);
      if (f <= 0) break;
      c.gradient(p.x, p.z, useBottom ? 'bottom' : 'top', _g);
      const gl = Math.hypot(_g[0], _g[1]);
      // Back at his feet, past the foot of the slope or on the level before it: he is out. (Taken for a plateau, it put him up on the slope
      // he had just been pushed off, so that he ran into the foot of a hill, was thrown back and slid down it, over and over.)
      // Only the player uses this slope rule. Patrols need the side contact below to turn away.
      if (body.wallDeg && k && gl < 1e-3 && f < 0.003) break;
      if (gl < 1e-3) { // flat plateau of solid around the centre (inside a cliff / wall of the field): no gradient to follow
        p.x = sx; p.z = sz;
        if (c.isField) return this._fieldEscape(body, c, c.toLocal(p.x, p.z, _l), r, H, step, top - feet);
        this._pushOutInside(body, c, c.toLocal(p.x, p.z, _l), r, top - feet); return true;
      }
      const sgn = useBottom ? 1 : -1; // move toward higher bottom / lower top
      const amt = Math.min(r, Math.max(0.003, f / gl));
      p.x += (sgn * _g[0] / gl) * amt; p.z += (sgn * _g[1] / gl) * amt;
    }
    // The slope can run along something long, such as a leaning wall, and would carry the body metres away in one step. If the nearest
    // side is a shorter way out, leave there.
    const went = Math.hypot(p.x - sx, p.z - sz), l2 = c.toLocal(sx, sz, _l);
    if (went > r && r - c.footprintSD(l2[0], l2[1], _q3) < went) { p.x = sx; p.z = sz; this._pushOutInside(body, c, l2, r, top - feet); return true; }
    // The slope is felt a little way to both sides, which near the piece's edge says too much or too little: only as far as it takes
    if (!useBottom) { const out = (t) => { const g = c.toLocal(sx + (p.x - sx) * t, sz + (p.z - sz) * t, _l); return !c.inFoot(g[0], g[1]) || c.topLocal(g[0], g[1]) <= feet + 1e-4; };
      if (out(1)) { let a = 0, b = 1; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (out(m)) b = m; else a = m; } p.x = sx + (p.x - sx) * b; p.z = sz + (p.z - sz) * b; } }
    const mx = p.x - sx, mz = p.z - sz, ml = Math.hypot(mx, mz);
    if (ml > 1e-6) this._wall(body, c, mx / ml, mz / ml);
    return ml > 1e-6;
  }

  // player only (body.wallDeg): is the top of c, right under the body, too steep even to slide down? The straight side of a block
  // that leans because gravity does (c.original: its untilted self) counts from leanDeg. Pipes keep their ride up and down.
  _wallHere(body, c) {
    if (!body.wallDeg || !c.curvedTop || c.round || c.flags.quarterPipe) return false;
    return c.normalAt(body.pos.x, body.pos.z, _n).y < Math.cos((c.original && !c.original.curvedTop ? body.leanDeg : body.wallDeg) * DEG);
  }
  // Beside c's footprint, the edge nearest him (_q, height top) is only something to stand on if there is a gentle spot within reach
  // of his feet: right there, or a small step up behind a rounded rim. Where it climbs away too steeply as far as his body reaches, the
  // edge is a line across a slope, and the feet pass it by.
  _risesFrom(body, c, l, d, top) {
    const e = 0.05, max = (body.maxSlopeDeg ?? 46), lim = Math.tan(max * DEG) * e + 0.0015, ux = (_q[0] - l[0]) / d * e, uz = (_q[1] - l[1]) / d * e, step = (body.stepHeight ?? 0.35) + (c.round ? 0.1 : 1e-3), from = c.round ? 0 : d; // (the rim of a small ball holds a near miss)
    const side = (a, b, h) => { if (!c.inFoot(a, b)) return Infinity; const t = c.topLocal(a, b); return c.curvedBot && t - c.bottomLocal(a, b) < 1e-6 ? Infinity : Math.abs(t - h); }; // (Infinity: nothing there)
    let x = _q[0], z = _q[1], y = top;
    for (let k = from; k < body.radius; k += e) {
      x += ux; z += uz; if (!c.inFoot(x, z)) return k > from; // (a sliver narrower than a hand: nothing but its edge)
      const h = c.topLocal(x, z); if (Math.abs(h - y) <= lim && h <= top + step) { // level the way he looks, and across it as well?
        const s1 = side(x - uz, z + ux, h), s2 = side(x + uz, z - ux, h), s = Math.min(s1, s2);
        if (Math.hypot(h - y, s === Infinity ? 0 : s) <= lim) return false;
      }
      if (h > top + step) return true;
      y = h;
    }
    return true;
  }
  // player only: does the slope under his middle run up to the edge of c beside him (_q, height top)? Then he stands on the slope. Held up
  // by that edge, he stood in the air over the last stretch of every ramp that meets a block, higher the steeper it was.
  _leadsUp(body, cands, c, l, top, cosMax) {
    const p = body.pos; c.dirToWorld(_q[0] - l[0], _q[1] - l[1], _w); const x = p.x + _w[0], z = p.z + _w[1], qx = _q[0], qz = _q[1]; let yes = false;
    for (const g of cands) {
      if (g === c || !g.enabled || !g.solid || !g.curvedTop || g.round || !g.contains(p.x, p.z)) continue;
      const here = g.worldTop(p.x, p.z); if (here > top || here < top - body.radius * 1.25 || here - g.worldBottom(p.x, p.z) < 1e-6) continue;
      const n = g.toLocal(x, z, _g); g.closestLocal(n[0], n[1], _q3);
      if (Math.hypot(n[0] - _q3[0], n[1] - _q3[1]) < 0.15 && Math.abs(g.topLocal(_q3[0], _q3[1]) - top) < 0.15 && g.normalAt(p.x, p.z, _n).y >= cosMax - 0.012) { yes = true; break; }
    }
    _q[0] = qx; _q[1] = qz; return yes;
  }
  // player only: walking across a slope that gets too steep to stand on, he keeps to the line where it does, down along it. On that line itself
  // he stood and slid by turns.
  _keepFirm(body, c, cosMax) {
    if (!body.wallDeg || body.sliding || !c.curvedTop || c.round || c.moving || c.flags.quarterPipe) return;
    const p = body.pos, v = body.vel, lim = cosMax - 0.004; if (c.normalAt(p.x, p.z, _n).y >= lim || !c.contains(body._sx0, body._sz0) || c.normalAt(body._sx0, body._sz0, _n2).y < cosMax - 0.012 || _n2.y - _n.y > 0.06) return; // (at an edge, where it is steep all at once, he is stopped as ever)
    for (const k of body.contacts) if (k.kind === 'side' && k.collider !== c) return; // between two pieces the other one has its say
    const l = Math.hypot(_n.x, _n.z), nx = _n.x / l, nz = _n.z / l; if (v.x * nx + v.z * nz > 0.5 * Math.hypot(v.x, v.z)) return; // on his way down
    for (let k = 1; k <= 12; k++) {
      const x = p.x + nx * k * 0.0125, z = p.z + nz * k * 0.0125; if (!c.contains(x, z)) return;
      const y = c.worldTop(x, z); if (y > p.y + 1e-4) return; if (c.normalAt(x, z, _n2).y < lim) continue;
      p.x = x; p.z = z; p.y = y; this._wall(body, c, nx, nz); return;
    }
  }
  // the first solid column of c from the local point l toward its middle, no farther than max: sets _q, returns how far (-1: none)
  _nearSolid(c, l, max) {
    const far = Math.hypot(l[0], l[1]); if (far < 1e-6) return -1; const ux = -l[0] / far, uz = -l[1] / far, solid = (k) => { const x = l[0] + ux * k, z = l[1] + uz * k; return c.inFoot(x, z) && c.topLocal(x, z) - c.bottomLocal(x, z) > 1e-6; };
    for (let k = 0.04, was = 0; ; was = k, k += 0.04) {
      if (was >= Math.min(max, far)) return -1; k = Math.min(k, max, far); if (!solid(k)) continue;
      for (let i = 0; i < 5; i++) { const m = (was + k) / 2; if (solid(m)) k = m; else was = m; }
      _q[0] = l[0] + ux * k; _q[1] = l[1] + uz * k; return k;
    }
  }
  _vertical(body, cands, r, H, step, snap, grounded, prevFeet) {
    const p = body.pos, v = body.vel;
    if (v.y <= 0) {
      let best = null, bestTop = -Infinity, keep = null, keepTop = -Infinity;
      let bestEdge = false, keepEdge = false, bestRim = false, keepRim = false, wall = null, wallBot = 0, wallTop = 0; this._steepOver = null; this._offSteep = false;
      const cosMax = Math.cos((body.maxSlopeDeg ?? 46) * DEG), pg = this._pg; // firm (player only): he walks, on ground he can stand on
      const firm = body.wallDeg && grounded && !body.sliding && pg && (!pg.curvedTop || pg.normalAt(p.x, p.z, _n).y >= cosMax - 0.012), steep = firm ? [] : null;
      // ledgeAssist (player): landing from a fall accepts a slightly wider footprint so near-misses on edges still land
      const supR = r * (!grounded && body.ledgeAssist ? 0.82 : 0.6);
      for (const c of cands) {
        if (!c.enabled || !c.solid) continue;
        if (p.x + supR < c.minX || p.x - supR > c.maxX || p.z + supR < c.minZ || p.z - supR > c.maxZ) continue;
        const l = c.toLocal(p.x, p.z, _l); let d = c.closestLocal(l[0], l[1], _q);
        if (d > supR) continue;
        // nothing solid in this column (the corner beside a round piece): its edge may still be under his feet, toward its middle
        if (c.curvedBot && !c.round && c.topLocal(_q[0], _q[1]) - c.bottomLocal(_q[0], _q[1]) < 1e-6) { d = this._nearSolid(c, l, supR); if (d < 0) continue; }
        const centre = c.topLocal(_q[0], _q[1]);
        let top = centre;
        if (d > 1e-4 && c.curvedTop && this._risesFrom(body, c, l, d, centre)) continue;
        if (d > 1e-4 && body.wallDeg && this._leadsUp(body, cands, c, l, top, cosMax)) continue;
        // A tilted narrow box can pass under the rim of the feet while the
        // centre column still hits its steep flank. Land on its upper edge
        // if that edge is within step range and the support disc.
        if (c._tb?.shape === 'box' && c.moving && c.maxY >= p.y && c.maxY <= prevFeet + step && top < c.maxY) {
          const [qx, qy, qz, qw] = c._tq;
          const tx = 2 * (qx*qy - qz*qw), tz = 2 * (qy*qz + qx*qw);
          const span = Math.hypot(tx, tz);
          if (span > 1e-6 && 1 - 2 * (qx*qx + qz*qz) >= Math.cos((body.maxSlopeDeg ?? 46) * DEG)) {
            const dx = tx / span, dz = tz / span;
            for (let j = -3; j <= 3; j++) {
              const dist = j * r * 0.2, x = l[0] + dx * dist, z = l[1] + dz * dist;
              if (c.inFoot(x, z)) top = Math.max(top, c.topLocal(x, z));
            }
          }
        }
        // one-way tops: a small tolerance while airborne (no pop-up when jumping through), a full step while walking
        const tol = c.flags.oneWay ? (grounded && v.y > -0.5 ? step : Math.min(step, 0.15)) : step;
        if (prevFeet < top - tol - 1e-4) continue;
        if (d > r * 0.6 && top > prevFeet + 0.02) continue; // the wider ledgeAssist footprint only lands, never steps up
        if (p.y > top + (grounded ? snap : 0) + 1e-4) continue;
        if (c === this._pg && grounded) { keep = c; keepTop = top; keepEdge = top > centre + 1e-4; keepRim = d > 1e-4 && c.curvedTop; } // (checked against the best below)
        if (top <= bestTop) continue;
        // too steep to slide down: a wall. It holds nobody up, and the horizontal pass pushes him off it as he falls
        if ((!grounded || body.sliding) && top <= centre + 1e-4 && this._wallHere(body, c)) { wall = c; wallBot = c.bottomLocal(l[0], l[1]); wallTop = centre; continue; }
        // headroom check for step-ups: don't pop up into a ceiling
        if (top > prevFeet + 0.02 && this._blockedAbove(body, cands, r, H, top, c)) continue;
        // Too steep to stand on, beside ground that isn't: it is a wall at his feet, not the ground. Taking it for the ground made him
        // slide off it, step back onto it and slide again, many times a second, all along the crease.
        if (firm && c !== this._pg && c.curvedTop && !c.flags.quarterPipe && c.normalAt(p.x, p.z, _n).y < cosMax - 0.012) { steep.push(c, top, top > centre + 1e-4, d > 1e-4); continue; }
        bestTop = top; best = c; bestEdge = top > centre + 1e-4; bestRim = d > 1e-4 && c.curvedTop;
      }
      if (steep) for (let i = 0; i < steep.length; i += 4) {
        const top = steep[i + 1]; if (best && bestTop > p.y - snap && best !== steep[i]) { if (top > bestTop) this._offSteep = true; continue; }
        if (top > bestTop) { best = steep[i]; bestTop = top; bestEdge = steep[i + 2]; bestRim = steep[i + 3]; }
      }
      // (p3_motion_cam: a near tie (1 cm) keeps the ground the body stood on -- a kart parked on the toe of a ramp sliding sideways
      // under it is carried by the ramp, not dropped onto the floor at the same height with the slope's rising half in its disc)
      if (keep && keep !== best && keepTop >= bestTop - 0.01 && !(keepTop > prevFeet + 0.02 && this._blockedAbove(body, cands, r, H, keepTop, keep))) { best = keep; bestTop = keepTop; bestEdge = keepEdge; bestRim = keepRim; }
      if (best) {
        this._edgeSupport = bestEdge ? best : null; this._rim = bestRim ? best : null;
        // a joint inside a piece, with the next part of its steep side on top of it, is no ledge: he slides off along that side
        if (wall && !bestEdge && wall.owner === best.owner && wallBot <= bestTop + 0.01 && wallTop > bestTop + 0.002) this._steepOver = wall;
        if (!grounded) { body.landed = true; body.landingSpeed = Math.max(0, -v.y); }
        // landed through the wider ledgeAssist footprint: shift onto the normal support footprint so the next
        // (grounded) sub-move keeps us standing instead of flickering between landing and falling
        if (!grounded && body.ledgeAssist) {
          const l = best.toLocal(p.x, p.z, _l), d = best.closestLocal(l[0], l[1], _q), lim = r * 0.6 - 0.01;
          if (d > lim) { const k = (d - lim) / d; best.dirToWorld((_q[0] - l[0]) * k, (_q[1] - l[1]) * k, _w); p.x += _w[0]; p.z += _w[1]; }
        }
        p.y = bestTop; if (v.y < 0) v.y = 0;
        return best;
      }
      return null;
    }
    // rising: ceilings
    const ceilR = r * 0.9;
    for (const c of cands) {
      if (!c.enabled || !c.solid || c.flags.oneWay) continue;
      if (p.x + ceilR < c.minX || p.x - ceilR > c.maxX || p.z + ceilR < c.minZ || p.z - ceilR > c.maxZ) continue;
      const l = c.toLocal(p.x, p.z, _l); const d = c.closestLocal(l[0], l[1], _q);
      if (d > ceilR) continue;
      let bot = c.bottomLocal(_q[0], _q[1]); const top = c.topLocal(_q[0], _q[1]);
      if (top <= bot) continue;
      // fx_overlap: a curved underside (arch / bridge / tunnel roof over a road) meets the head DISC, not just its centre:
      // clamp to the lowest underside point under the disc, else the head rises into the curve around the centre and the next
      // horizontal pass (whole-disc field scan) reads that sliver as a wall and shoves the body sideways under the bridge
      if (c.curvedBot && d < 1e-6) bot = this._lowestUnderside(c, l[0], l[1], r, bot, prevFeet + H - 0.05);
      if (prevFeet + H <= bot + 0.05 && p.y + H > bot) {
        // corner correction (opt-in, player): head only clips the edge of the ceiling -> slide around it instead of bonking
        if (body.cornerCorrect && d > 1e-4 && this._cornerNudge(body, cands, c, l, d, ceilR, r, H)) continue;
        p.y = Math.min(p.y, bot - H); v.y = 0;
        body.hitCeiling = true; body.ceilingCollider = c;
      }
    }
    return null;
  }
  // lowest underside of c over the disc of radius rr around local (lx, lz), starting from b0 (only where c is solid). Only
  // ceiling samples count (underside at or above `above`, the previous head height): lower ones are walls (horizontal pass)
  _lowestUnderside(c, lx, lz, rr, b0, above) {
    let b = b0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const f of [0.5, 1]) {
        const sx = lx + Math.cos(a) * rr * f, sz = lz + Math.sin(a) * rr * f;
        if (!c.inFoot(sx, sz)) continue;
        const bb = c.bottomLocal(sx, sz); if (bb < b && bb >= above && c.topLocal(sx, sz) > bb) b = bb;
      }
    }
    return b;
  }
  _cornerNudge(body, cands, c, l, d, ceilR, r, H) {
    const p = body.pos, need = ceilR - d + 0.02;
    const maxN = typeof body.cornerCorrect === 'number' ? body.cornerCorrect : 0.3;
    if (need > maxN) return false;
    const k = 1 / d; c.dirToWorld((l[0] - _q[0]) * k, (l[1] - _q[1]) * k, _w);
    const nx = p.x + _w[0] * need, nz = p.z + _w[1] * need;
    // the nudged spot must be free of solids for the whole body
    const feet = p.y, head = p.y + H;
    for (const o of cands) {
      if (!o.enabled || !o.solid || o.flags.oneWay) continue;
      const ol = o.toLocal(nx, nz, _g); const od = o.closestLocal(ol[0], ol[1], _l);
      if (od >= (o === c ? ceilR : r) - 1e-3) continue;
      const top = o.topLocal(_l[0], _l[1]), bot = o.bottomLocal(_l[0], _l[1]);
      if (top <= feet + 0.02 || bot >= head + 0.02) continue;
      return false;
    }
    p.x = nx; p.z = nz; body.cornerNudged = (body.cornerNudged || 0) + need;
    return true;
  }
  _blockedAbove(body, cands, r, H, feetY, except) {
    const p = body.pos, ceilR = r * 0.8;
    for (const c of cands) {
      if (c === except || !c.enabled || !c.solid || c.flags.oneWay) continue;
      const l = c.toLocal(p.x, p.z, _l); const d = c.closestLocal(l[0], l[1], _q);
      if (d > ceilR) continue;
      const bot = c.bottomLocal(_q[0], _q[1]), top = c.topLocal(_q[0], _q[1]);
      if (bot > feetY + 0.05 && bot < feetY + H - 0.05 && top > bot) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- queries
  // highest solid (incl. oneWay) top at (x,z) within [yFrom - maxDrop, yFrom + 0.05]
  _layerTop(list, x, z) { let y = -Infinity; for (const c of list) { const l = c.toLocal(x, z, _l); if (c.closestLocal(l[0], l[1], _q) < 1e-6) y = Math.max(y, c.topLocal(l[0], l[1])); } return y; }
  groundAt(x, z, yFrom = Infinity, maxDrop = Infinity, opts = {}) {
    const list = this.query(x - 0.01, z - 0.01, x + 0.01, z + 0.01);
    let best = null, bestY = -Infinity, layers = null;
    for (const c of list) {
      if (c.flags.layer) { if (c.solid && !(opts.ignore && (opts.ignore === c.owner || (typeof opts.ignore.has === 'function' && opts.ignore.has(c.owner))))) (layers ||= []).push(c); continue; }
      if (!c.solid) { if (!(opts.water && c.flags.water)) continue; }
      if (opts.ignore && (opts.ignore === c.owner || (typeof opts.ignore.has==='function'&&opts.ignore.has(c.owner)))) continue;
      const l = c.toLocal(x, z, _l); if (c.closestLocal(l[0], l[1], _q) > 1e-6) continue;
      const top = c.topLocal(l[0], l[1]);
      if (top > yFrom + 0.05 || top < yFrom - maxDrop) continue;
      if (top > bestY) { bestY = top; best = c; }
    }
    if (!best) return null;
    if (layers) { const top = this._layerTop(layers, x, z); if (top > bestY && top < bestY + LAYER) bestY = top; }
    return { y: bestY, normal: best.normalAt(x, z, new THREE.Vector3()), collider: best };
  }
  // first hit along a ray. opts: {ignore (owner | Set | collider), skipOneWay, camera (skip camIgnore / oneWay / water), filter(c)}
  raycast(o, dir, max = 100, mask = MASK.SOLID, opts = {}) {
    let dx = dir.x, dy = dir.y, dz = dir.z; const len = Math.hypot(dx, dy, dz); if (len < 1e-9 || !(max > 0)) return null;
    dx /= len; dy /= len; dz /= len;
    const ex = o.x + dx * max, ez = o.z + dz * max;
    const list = this.query(Math.min(o.x, ex) - 0.01, Math.min(o.z, ez) - 0.01, Math.max(o.x, ex) + 0.01, Math.max(o.z, ez) + 0.01);
    let best = max, hit = null; const nrm = new THREE.Vector3();
    const y0 = Math.min(o.y, o.y + dy * max), y1 = Math.max(o.y, o.y + dy * max);
    for (const c of list) {
      if (!(c.mask & mask)) continue;
      if (c.maxY < y0 || c.minY > y1) continue;
      if (opts.skipOneWay && c.flags.oneWay) continue;
      if (skipFor(c, opts)) continue;
      const t = c.raycast(o.x, o.y, o.z, dx, dy, dz, best, _n);
      if (t >= 0 && t <= best) { best = t; hit = c; nrm.copy(_n); }
    }
    if (!hit) return null;
    return { dist: best, point: new THREE.Vector3(o.x + dx * best, o.y + dy * best, o.z + dz * best), normal: nrm, collider: hit };
  }
  // Swept sphere (camera probe, projectiles, roll/dash look-ahead). Sphere centre travels from `from` along `dir` up to `max`.
  // Returns {dist, point (centre at contact), contact (touch point), normal (out of the hit surface), collider, startOverlap} or null.
  // Colliders the start sphere already overlaps only stop it when it would go deeper (so a probe starting against a wall can still
  // slide out); a centre that starts INSIDE a collider ignores it. Default mask SOLID; one-way platforms are skipped unless
  // opts.oneWay. opts: {ignore, camera (skip camIgnore / oneWay / water), filter(c), oneWay}. Sphere-traced on exact distances.
  sweepSphere(from, dir, max = 10, r = 0.3, mask = MASK.SOLID, opts = {}) {
    let dx = dir.x, dy = dir.y, dz = dir.z; const len = Math.hypot(dx, dy, dz);
    if (len < 1e-9 || !(max > 0) || !Number.isFinite(from.x + from.y + from.z)) return null;
    dx /= len; dy /= len; dz /= len; r = Math.max(0, +r || 0);
    const ox = from.x, oy = from.y, oz = from.z, exX = ox + dx * max, exZ = oz + dz * max, m = r + 0.02;
    const raw = this.query(Math.min(ox, exX) - m, Math.min(oz, exZ) - m, Math.max(ox, exX) + m, Math.max(oz, exZ) + m);
    const yA = Math.min(oy, oy + dy * max) - m, yB = Math.max(oy, oy + dy * max) + m;
    const C = this._sweepC || (this._sweepC = []), R = this._sweepR || (this._sweepR = []); C.length = 0; R.length = 0;
    let startOverlap = false;
    for (const c of raw) {
      if (!(c.mask & mask)) continue;
      if (c.maxY < yA || c.minY > yB) continue;
      if (c.flags.oneWay && !opts.oneWay) continue;
      if (skipFor(c, opts)) continue;
      // segment-vs-AABB reject (cheap) before paying for distances
      if (!segBox(ox, oy, oz, dx, dy, dz, max, c, m)) continue;
      const d0 = c.sdf(ox, oy, oz);
      if (d0 <= 0) continue;
      let rc = r; if (d0 < r + 1e-3) { rc = Math.max(d0 * 0.5, d0 - 1e-3); startOverlap = d0 < r; }
      C.push(c); R.push(rc);
    }
    if (!C.length) return null;
    const gap = (t) => { // min over candidates of (distance - radius); remembers the argmin
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t; let g = Infinity;
      for (let i = 0; i < C.length; i++) { const v = C[i].sdf(x, y, z) - R[i]; if (v < g) { g = v; this._sweepArg = i; } }
      return g;
    };
    const tol = 1e-4, minStep = Math.min(0.05, Math.max(0.005, r * 0.5));
    let t = 0, g = gap(0), hitT = -1;
    for (let it = 0; it < 256; it++) {
      if (g < tol) { hitT = t; break; }
      const tn = Math.min(max, t + Math.max(g * 0.95, minStep));
      const gn = gap(tn);
      if (gn < -tol) { // overshot into something (min step / estimated distance): bisect back to the surface
        let lo = t, hi = tn;
        for (let j = 0; j < 14; j++) { const mid = (lo + hi) / 2; if (gap(mid) < 0) hi = mid; else lo = mid; }
        hitT = lo; gap(hi); break;
      }
      t = tn; g = gn;
      if (g < tol) { hitT = t; break; }
      if (t >= max) break;
    }
    if (hitT < 0) return null;
    const ci = this._sweepArg, c = C[ci];
    const px = ox + dx * hitT, py = oy + dy * hitT, pz = oz + dz * hitT;
    const normal = c.outwardNormal(px, py, pz, new THREE.Vector3());
    const rc = R[ci];
    return { dist: hitT, point: new THREE.Vector3(px, py, pz), contact: new THREE.Vector3(px - normal.x * rc, py - normal.y * rc, pz - normal.z * rc), normal, collider: c, startOverlap };
  }
  // Horizontal sweep of a standing body (vertical cylinder) along (dirX, dirZ) up to dist: the first solid it would bonk into.
  // Walkable steps (top <= feet + stepHeight) and one-way platforms do not count. A wall already touched counts only when the
  // move goes into it. body = {pos, radius, height, stepHeight?, owner?, ignore?}. Returns {dist, point (feet), normal, collider} | null.
  sweepBody(body, dirX, dirZ, dist, opts = {}) {
    const len = Math.hypot(dirX, dirZ); if (len < 1e-9 || !(dist > 0) || !body?.pos) return null;
    const ux = dirX / len, uz = dirZ / len, p = body.pos;
    const r = Math.max(0.05, body.radius ?? 0.4), H = Math.max(0.1, body.height ?? 1.6), step = opts.stepHeight ?? body.stepHeight ?? 0.35;
    const ig = { ignore: opts.ignore ?? body.ignore ?? null, filter: opts.filter };
    const own = body.owner ?? null, m = r + 0.05;
    const raw = this.query(Math.min(p.x, p.x + ux * dist) - m, Math.min(p.z, p.z + uz * dist) - m, Math.max(p.x, p.x + ux * dist) + m, Math.max(p.z, p.z + uz * dist) + m);
    const C = []; const feet = p.y, head = p.y + H;
    for (const c of raw) {
      if (!c.solid || c.flags.oneWay || c.flags.layer || (own && c.owner === own) || skipFor(c, ig)) continue;
      if (c.maxY <= feet + step || c.minY >= head - 0.02) continue;
      C.push(c);
    }
    if (!C.length) return null;
    // blocking test at feet position (x,z): returns the collider or null; sets _w to the push-out direction
    const block = (x, z, skip) => {
      for (const c of C) {
        if (skip && skip.includes(c)) continue;
        const l = c.toLocal(x, z, _l), d = c.closestLocal(l[0], l[1], _q);
        if (d >= r - 1e-4) continue;
        const top = c.topLocal(_q[0], _q[1]), bot = c.bottomLocal(_q[0], _q[1]);
        if (top <= feet + step || bot >= head - 0.02) {
          // height field: a wall inside the footprint (behind a shelf, an arch side) blocks too; normal = away from the deepest sample
          if (!c.isField || !c.fieldDiscHit(l[0], l[1], r - 1e-4, feet + step, head - 0.02)) continue;
          if (!this._fieldPushDir(c, l, r - 1e-4, feet + step, head - 0.02)) continue;
          return c;
        }
        if (d > 1e-6) c.dirToWorld((l[0] - _q[0]) / d, (l[1] - _q[1]) / d, _w);
        else { c.footprintSD(l[0], l[1], _q3); const ex = _q3[0] - l[0], ez = _q3[1] - l[1], el = Math.hypot(ex, ez) || 1; c.dirToWorld(ex / el, ez / el, _w); }
        return c;
      }
      return null;
    };
    const skip = [];
    for (let k = 0; k < 8; k++) { // already touching: ignore what we are moving away from / along
      const c0 = block(p.x, p.z, skip); if (!c0) break;
      if (_w[0] * ux + _w[1] * uz < -0.1) return { dist: 0, point: new THREE.Vector3(p.x, p.y, p.z), normal: new THREE.Vector3(_w[0], 0, _w[1]), collider: c0 };
      skip.push(c0);
    }
    const stepL = Math.min(0.25, r * 0.5);
    let t = 0;
    while (t < dist) {
      const tn = Math.min(dist, t + stepL);
      if (block(p.x + ux * tn, p.z + uz * tn, skip)) {
        let lo = t, hi = tn;
        for (let j = 0; j < 12; j++) { const mid = (lo + hi) / 2; if (block(p.x + ux * mid, p.z + uz * mid, skip)) hi = mid; else lo = mid; }
        const c = block(p.x + ux * hi, p.z + uz * hi, skip);
        return { dist: lo, point: new THREE.Vector3(p.x + ux * lo, p.y, p.z + uz * lo), normal: new THREE.Vector3(_w[0], 0, _w[1]), collider: c };
      }
      t = tn;
    }
    return null;
  }
  // Would a standing body of this radius / height fit at pos (feet)? Ignores the ground under it (anything whose top is at or
  // below feet + stepClear) and one-way platforms. Use before growing a crouched / crawling body back to full height.
  canStand(pos, r = 0.4, h = 1.6, opts = {}) { return !this.standBlocker(pos, r, h, opts); }
  standBlocker(pos, r = 0.4, h = 1.6, opts = {}) {
    const skin = opts.skin ?? 0.02, clear = opts.stepClear ?? 0.05, rr = Math.max(0.01, r - skin);
    const list = this.query(pos.x - r, pos.z - r, pos.x + r, pos.z + r);
    const feet = pos.y, head = pos.y + h;
    for (const c of list) {
      if (!c.solid || c.flags.oneWay || c.flags.layer || skipFor(c, opts) || (opts.owner && c.owner === opts.owner)) continue;
      if (c.maxY <= feet + clear || c.minY >= head - skin) continue;
      if (!c.cylOverlap(pos.x, pos.z, rr, feet + clear, head - skin)) continue;
      return c;
    }
    return null;
  }
  overlapCylinder(pos, r, h, mask = MASK.ALL, opts = {}) {
    const out = opts.out || []; out.length = 0;
    const list = this.query(pos.x - r, pos.z - r, pos.x + r, pos.z + r);
    for (const c of list) {
      if (!(c.mask & mask)) continue;
      if (skipFor(c, opts)) continue;
      if (c.maxY <= pos.y || c.minY >= pos.y + h) continue;
      if (!c.cylOverlap(pos.x, pos.z, r, pos.y, pos.y + h)) continue; // height fields: the whole disc, not just the centre
      out.push(c);
    }
    return out;
  }
  // colliders within r of a point (exact distances). opts: {ignore, camera, filter, out}
  overlapSphere(pos, r, mask = MASK.ALL, opts = {}) {
    const out = opts.out || []; out.length = 0;
    const list = this.query(pos.x - r, pos.z - r, pos.x + r, pos.z + r);
    for (const c of list) {
      if (!(c.mask & mask) || skipFor(c, opts)) continue;
      if (c.maxY < pos.y - r || c.minY > pos.y + r) continue;
      if (c.sdf(pos.x, pos.y, pos.z) < r) out.push(c);
    }
    return out;
  }
  // non-solid volumes containing the point, optionally only those with a truthy flags[flag] (e.g. 'trigger', 'territory',
  // 'cam', 'water', 'climb'). Returns a new array (or fills opts.out).
  volumesAt(pos, flag = null, opts = {}) {
    const out = opts.out || []; out.length = 0;
    const list = this.query(pos.x - 0.01, pos.z - 0.01, pos.x + 0.01, pos.z + 0.01);
    for (const c of list) {
      if (flag ? !c.flags[flag] : c.solid) continue;
      if (skipFor(c, opts)) continue;
      if (c.containsPoint(pos.x, pos.y, pos.z)) out.push(c);
    }
    return out;
  }
  // every collider (enabled or not unless opts.enabledOnly) whose flags[flag] equals name (or includes it, for arrays):
  // the territory / trigger / cam volume called `name`. Scans all colliders: cache the result.
  volumesNamed(flag, name, opts = {}) {
    const out = []; const en = !!opts.enabledOnly;
    for (const c of this.all) {
      const v = c.flags[flag]; if (v == null || v === false) continue;
      if (en && !c.enabled) continue;
      if (v === name || (Array.isArray(v) && v.includes(name)) || (typeof v === 'object' && v && v.name === name)) out.push(c);
    }
    return out;
  }
  // water volume containing the point (tolerance: up to `above` m over the surface counts, for floaters). Same record as
  // body.water (see _waterInfo; depth is measured from the point, frac/inside treat the point as a zero-height body).
  waterAt(pos, above = 1.0) {
    const list = this.query(pos.x - 0.01, pos.z - 0.01, pos.x + 0.01, pos.z + 0.01);
    let best = null, bc = null, bs = 0, bb = 0;
    for (const c of list) {
      if (!c.flags.water) continue;
      if (pos.y > c.maxY + above || pos.y < c.minY - 0.5) continue;
      const l = c.toLocal(pos.x, pos.z, _l); if (c.closestLocal(l[0], l[1], _q) > 1e-6) continue;
      const surf = c.topLocal(l[0], l[1]), bot = c.bottomLocal(l[0], l[1]);
      if (pos.y > surf + above || pos.y < bot - 0.5) continue;
      if (!bc || surf > bs) { bc = c; bs = surf; bb = bot; }
    }
    if (bc) best = this._waterInfo(bc, pos.x, pos.z, pos.y, 0, bs, bb);
    if (best) { best.inside = pos.y <= bs && pos.y >= bb; best.frac = best.inside ? 1 : 0; }
    return best;
  }
}

// segment (o + d t, t in [0,max]) vs collider AABB grown by m
function segBox(ox, oy, oz, dx, dy, dz, max, c, m) {
  let t0 = 0, t1 = max;
  const lo = [c.minX - m, c.minY - m, c.minZ - m], hi = [c.maxX + m, c.maxY + m, c.maxZ + m], o = [ox, oy, oz], d = [dx, dy, dz];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < lo[k] || o[k] > hi[k]) return false; continue; }
    let a = (lo[k] - o[k]) / d[k], b = (hi[k] - o[k]) / d[k]; if (a > b) { const tmp = a; a = b; b = tmp; }
    if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false;
  }
  return true;
}
