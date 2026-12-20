// W3-fun (W3-14). Eight original mini-games for the arcade cabinets (160x144, see engine.js for the game contract).
// brick_bopper (paddle + musical bricks + capsules), hop_lane (endless lane hopper: roads, rivers, trains),
// star_shoo (shoo the Puff swarm: formation + divers + double shot), wiggle (growing worm, golden berries, rocks),
// beat_tapper (3-lane rhythm game that plays the melody you tap), sky_stacker (drop sliding blocks, trim overhangs).
import { kite, courier } from './bonus.js';
import { GW, GH } from './engine.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BG = '#140c2e';

// =====================================================================================================  BRICK BOPPER
const BRICK_COLS = ['#ff5a6a', '#ff9a2e', '#ffd23f', '#52d06a', '#39c6ff', '#9b6bff', '#ff7ab8'];
function bbLevel(s, api) {
  s.bricks = []; const L = s.level, pat = L % 4;
  for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) {
    let on = true;
    if (pat === 1) on = (r + c) % 2 === 0;
    else if (pat === 2) on = Math.abs(c - 4.5) + Math.abs(r - 2.5) < 5;
    else if (pat === 3) on = api.rnd() < 0.75;
    if (!on) continue;
    const tough = L > 0 && (r === 0 || (pat === 3 && api.rnd() < 0.2));
    s.bricks.push({ x: 1 + c * 16, y: 18 + r * 8, hp: tough ? 2 : 1, row: r, c: BRICK_COLS[(r + L) % BRICK_COLS.length] });
  }
  s.balls = [{ x: s.px, y: 126, vx: 0, vy: 0, stuck: true }];
}
export const brickBopper = {
  id: 'brick_bopper', title: 'BRICK BOPPER', blurb: 'BOP EVERY BRICK. CATCH THE CAPSULES', color: '#ff9a2e',
  init(api) { const s = { px: 80, pw: 26, lives: 3, level: 0, caps: [], wideT: 0, slowT: 0, speed: 92, flash: 0 }; bbLevel(s, api); return s; },
  update(s, dt, pad, api) {
    const pw = s.wideT > 0 ? 40 : 26; s.pw += (pw - s.pw) * Math.min(1, dt * 10);
    s.wideT -= dt; s.slowT -= dt; s.flash -= dt;
    let mx = pad.x;
    if (pad.demo) { const b = s.balls.reduce((a, b) => (!a || b.y > a.y ? b : a), null); const tx = b ? b.x + Math.sin(api.t * 2) * 6 : 80; mx = clamp((tx - s.px) / 10, -1, 1); }
    s.px = clamp(s.px + mx * 150 * dt, s.pw / 2, GW - s.pw / 2);
    const sp = s.speed * (s.slowT > 0 ? 0.65 : 1);
    for (const b of s.balls) {
      if (b.stuck) { b.x = s.px; b.y = 126; if (pad.a || (pad.demo && api.rnd() < dt * 2)) { b.stuck = false; const a = -Math.PI / 2 + (api.rnd() - 0.5) * 0.8; b.vx = Math.cos(a); b.vy = Math.sin(a); api.sfx('blip', 1.2); } continue; }
      const steps = 3;
      for (let k = 0; k < steps; k++) {
        b.x += b.vx * sp * dt / steps; b.y += b.vy * sp * dt / steps;
        if (b.x < 2) { b.x = 2; b.vx = Math.abs(b.vx); api.sfx('blip', 0.8, 0.3); } if (b.x > GW - 2) { b.x = GW - 2; b.vx = -Math.abs(b.vx); api.sfx('blip', 0.8, 0.3); }
        if (b.y < 12) { b.y = 12; b.vy = Math.abs(b.vy); api.sfx('blip', 0.8, 0.3); }
        // paddle
        if (b.vy > 0 && b.y >= 128 && b.y <= 133 && Math.abs(b.x - s.px) <= s.pw / 2 + 2) {
          const off = clamp((b.x - s.px) / (s.pw / 2), -1, 1), a = -Math.PI / 2 + off * 1.05;
          b.vx = Math.cos(a); b.vy = Math.sin(a); b.y = 127; api.sfx('kick', 1.4, 0.4);
        }
        // bricks
        for (let i = s.bricks.length - 1; i >= 0; i--) {
          const br = s.bricks[i];
          if (b.x < br.x - 1 || b.x > br.x + 15 || b.y < br.y - 1 || b.y > br.y + 7) continue;
          const ox = Math.min(b.x - (br.x - 1), br.x + 15 - b.x), oy = Math.min(b.y - (br.y - 1), br.y + 7 - b.y);
          if (ox < oy) b.vx = -b.vx; else b.vy = -b.vy;
          br.hp--;
          api.note(12 + api.penta(5 - br.row + (s.combo = (s.combo || 0) + 1) % 5), 'chip', 0.5, 0.12);
          if (br.hp <= 0) {
            s.bricks.splice(i, 1); api.score(br.row === 0 && s.level > 0 ? 25 : 10);
            s.speed = Math.min(150, s.speed + 0.7);
            if (api.rnd() < 0.13) s.caps.push({ x: br.x + 8, y: br.y + 4, k: ['W', 'M', 'S', '*'][Math.floor(api.rnd() * (api.rnd() < 0.15 ? 4 : 3))] });
          }
          break;
        }
      }
    }
    s.balls = s.balls.filter((b) => b.y < GH + 4);
    if (!s.balls.length) { s.lives--; s.combo = 0; api.sfx('hurt', 1, 0.4); s.flash = 0.4; if (s.lives <= 0) { api.lose(); return; } s.balls = [{ x: s.px, y: 126, vx: 0, vy: 0, stuck: true }]; s.speed = Math.max(92, s.speed - 10); }
    for (const c of s.caps) {
      c.y += 40 * dt;
      if (c.y > 126 && c.y < 134 && Math.abs(c.x - s.px) < s.pw / 2 + 4) {
        c.y = 999; api.sfx('powerup', 1.4, 0.4); api.score(30);
        if (c.k === 'W') s.wideT = 12; else if (c.k === 'S') s.slowT = 10; else if (c.k === '*') s.lives = Math.min(5, s.lives + 1);
        else { const src = s.balls.find((b) => !b.stuck) || s.balls[0]; if (src) for (const a of [-0.5, 0.5]) { const ang = Math.atan2(src.vy || -1, src.vx || 0) + a; s.balls.push({ x: src.x, y: Math.min(src.y, 120), vx: Math.cos(ang), vy: -Math.abs(Math.sin(ang)) || -0.7, stuck: false }); } }
      }
    }
    s.caps = s.caps.filter((c) => c.y < GH);
    if (!s.bricks.length) { s.level++; api.score(100); api.sfx('star', 1, 0.4); s.caps.length = 0; bbLevel(s, api); s.speed = 92 + s.level * 6; }
  },
  draw(s, g, api) {
    const { rect, text, circ } = api;
    rect(g, 0, 0, GW, GH, s.flash > 0 ? '#3a1030' : BG);
    for (let i = 0; i < 12; i++) rect(g, (i * 37 + 11) % GW, (i * 53 + 30) % GH, 1, 1, '#3c3470');
    rect(g, 0, 10, GW, 1, '#4a3f8a');
    for (const b of s.bricks) { rect(g, b.x, b.y, 14, 6, b.hp > 1 ? '#c9d2e8' : b.c); rect(g, b.x, b.y, 14, 1, 'rgba(255,255,255,.45)'); rect(g, b.x, b.y + 5, 14, 1, 'rgba(0,0,0,.3)'); if (b.hp > 1) rect(g, b.x + 6, b.y + 2, 2, 2, '#7a84a0'); }
    for (const c of s.caps) { rect(g, c.x - 5, c.y - 3, 10, 7, c.k === 'W' ? '#39c6ff' : c.k === 'M' ? '#ff7ab8' : c.k === 'S' ? '#52d06a' : '#ffd23f'); text(g, c.k, c.x - 1, c.y - 2, '#140c2e'); }
    rect(g, s.px - s.pw / 2, 128, s.pw, 4, '#ffd23f'); rect(g, s.px - s.pw / 2, 128, s.pw, 1, '#fff6a0'); rect(g, s.px - s.pw / 2, 131, s.pw, 1, '#c98a1f');
    for (const b of s.balls) { circ(g, b.x, b.y, 2.2, '#ffffff'); }
    for (let i = 0; i < s.lives; i++) text(g, '*', GW - 6 - i * 5, 2, '#ff5a6a');
    if (s.wideT > 0 || s.slowT > 0) text(g, s.wideT > 0 ? 'WIDE' : 'SLOW', GW - 40, 2, '#39c6ff');
  },
};

// =====================================================================================================  HOP LANE
const HC = 16, HCOLS = 10;
function hlLane(s, row, api) {
  if (row < 2) return { type: 'grass', trees: [] };
  const prev = s.lanes.get(row - 1)?.type, r = api.rnd(), lvl = Math.min(1, row / 120);
  let type = r < 0.28 ? 'grass' : r < 0.62 ? 'road' : r < 0.9 ? 'water' : 'rail';
  if (type === 'rail' && prev === 'rail') type = 'grass';
  const dir = api.rnd() < 0.5 ? -1 : 1;
  if (type === 'grass') { const trees = []; for (let c = 0; c < HCOLS; c++) if (api.rnd() < 0.18 && c !== 4 && c !== 5) trees.push(c); const berry = api.rnd() < 0.25 ? Math.floor(api.rnd() * HCOLS) : -1; return { type, trees: trees.filter((c) => c !== berry), berry }; }
  if (type === 'road') { const n = 1 + Math.floor(api.rnd() * 3), items = []; const sp = (22 + api.rnd() * 30 + lvl * 30) * dir; const len = api.rnd() < 0.3 ? 2 : 1; for (let i = 0; i < n; i++) items.push({ x: i * (GW + 40) / n + api.rnd() * 20, len }); return { type, dir, speed: sp, items, col: ['#ff5a6a', '#39c6ff', '#ffd23f', '#ff7ab8', '#52d06a'][Math.floor(api.rnd() * 5)] }; }
  if (type === 'water') { const n = 2 + Math.floor(api.rnd() * 2), items = []; const sp = (16 + api.rnd() * 18 + lvl * 16) * dir; for (let i = 0; i < n; i++) items.push({ x: i * (GW + 50) / n, len: 2 + Math.floor(api.rnd() * 2) }); return { type, dir, speed: sp, items, pads: api.rnd() < 0.2 }; }
  return { type: 'rail', dir, speed: 260 * dir, items: [], wait: 1.5 + api.rnd() * 3, warn: 0 };
}
export const hopLane = {
  id: 'hop_lane', title: 'HOP LANE', blurb: 'HOP UP. MIND THE TRAFFIC AND THE RIVER', color: '#52d06a',
  init(api) { const s = { lanes: new Map(), px: 4.5 * HC, row: 0, cam: -1, best: 0, hopT: 0, fromX: 0, fromRow: 0, dead: 0, idle: 0, face: 1 }; for (let r = -2; r < 14; r++) s.lanes.set(r, hlLane(s, r, api)); return s; },
  lane(s, r, api) { let l = s.lanes.get(r); if (!l) { l = hlLane(s, r, api); s.lanes.set(r, l); } return l; },
  blocked(s, row, x, api) { const l = this.lane(s, row, api); return l.type === 'grass' && l.trees.includes(Math.floor(x / HC)); },
  update(s, dt, pad, api) {
    if (s.dead > 0) { s.dead -= dt; if (s.dead <= 0) api.lose(); return; }
    for (let r = Math.floor(s.cam) - 1; r < s.cam + 11; r++) {
      const l = this.lane(s, r, api);
      if (l.type === 'road' || l.type === 'water') for (const it of l.items) { it.x += l.speed * dt; const span = GW + 50; if (it.x > GW + 25) it.x -= span + it.len * HC; if (it.x < -25 - it.len * HC) it.x += span + it.len * HC; }
      if (l.type === 'rail') { l.wait -= dt; if (l.wait < 1 && l.wait > 0) l.warn = 1; if (l.wait <= 0 && !l.items.length) { l.items.push({ x: l.dir > 0 ? -120 : GW + 10, len: 7 }); l.warn = 0; } for (const it of l.items) it.x += l.speed * dt; if (l.items.length && (l.items[0].x > GW + 140 || l.items[0].x < -260)) { l.items.length = 0; l.wait = 2 + api.rnd() * 4; } }
    }
    // hopping
    if (s.hopT > 0) { s.hopT -= dt; }
    else {
      let dc = 0, dr = 0;
      if (pad.demo) {
        s.idle += dt;
        if (s.idle > 0.35) { s.idle = 0; const ahead = this.lane(s, s.row + 1, api); const safe = this._safe(s, s.row + 1, s.px, 0.35, api); if (safe && !this.blocked(s, s.row + 1, s.px, api)) dr = 1; else if (api.rnd() < 0.3) dc = api.rnd() < 0.5 ? -1 : 1; void ahead; }
      } else { if (pad.up || pad.a) dr = 1; else if (pad.down) dr = -1; else if (pad.left) dc = -1; else if (pad.right) dc = 1; }
      if (dr || dc) {
        const nx = clamp((Math.floor(s.px / HC) + dc) * HC + HC / 2, HC / 2, GW - HC / 2), nr = Math.max(Math.floor(s.cam) + 0, s.row + dr);
        if (!this.blocked(s, nr, nx, api)) { s.fromX = s.px; s.fromRow = s.row; s.px = dr ? (this.lane(s, nr, api).type === 'water' ? s.px : Math.floor(s.px / HC) * HC + HC / 2) : nx; s.row = nr; s.hopT = 0.11; if (dc) s.face = dc; api.note(12 + api.penta(s.row % 7), 'chip', 0.25, 0.06); if (s.row > s.best) { api.score(s.row - s.best); s.best = s.row; } }
      }
    }
    // riding logs / hazards (only when landed)
    const l = this.lane(s, s.row, api);
    if (s.hopT <= 0) {
      if (l.type === 'water') {
        const on = l.items.find((it) => s.px >= it.x - 2 && s.px <= it.x + it.len * HC + 2);
        if (on) s.px += l.speed * dt; else { s.dead = 0.6; s.how = 'splash'; api.sfx('splash', 1.3, 0.4); return; }
        if (s.px < 2 || s.px > GW - 2) { s.dead = 0.6; s.how = 'splash'; api.sfx('splash', 1.3, 0.4); return; }
      } else if (l.type === 'grass' && l.berry >= 0 && Math.floor(s.px / HC) === l.berry) { l.berry = -1; api.score(5); api.note(24, 'bell', 0.5); }
      if (!this._safe(s, s.row, s.px, 0, api)) { s.dead = 0.7; s.how = 'splat'; api.sfx('stomp', 0.8, 0.5); return; }
    }
    // camera + creeping pressure
    const want = s.row - 2.2; s.cam += (Math.max(s.cam, want) - s.cam) * Math.min(1, dt * 5);
    if (s.best > 4) s.cam += dt * (0.12 + Math.min(0.5, s.best / 200));
    if (s.row < s.cam - 0.6) { s.dead = 0.6; s.how = 'swoop'; api.sfx('whoosh', 1, 0.5); }
    for (const k of s.lanes.keys()) if (k < s.cam - 4) s.lanes.delete(k);
  },
  _safe(s, row, px, look, api) {
    const l = this.lane(s, row, api);
    if (l.type === 'water' && look > 0) return l.items.some((it) => px >= it.x + l.speed * 0.12 + 3 && px <= it.x + l.speed * 0.12 + it.len * HC - 3);
    if (l.type !== 'road' && l.type !== 'rail') return true;
    for (const it of l.items) { const x0 = it.x + l.speed * look, x1 = x0 + it.len * HC; if (px > x0 - 5 && px < x1 + 5) return false; }
    if (l.type === 'rail' && look > 0 && l.warn) return false;
    return true;
  },
  draw(s, g, api) {
    const { rect, text } = api;
    rect(g, 0, 0, GW, GH, '#2d6a2f');
    const y0 = (r) => GH - (r - s.cam + 1) * HC;
    for (let r = Math.floor(s.cam) - 1; r < s.cam + 10; r++) {
      const l = this.lane(s, r, api), y = y0(r);
      if (l.type === 'grass') { rect(g, 0, y, GW, HC, r % 2 ? '#5fc84a' : '#55bb42'); for (const c of l.trees) { rect(g, c * HC + 3, y + 2, 10, 10, '#2f8a3a'); rect(g, c * HC + 5, y + 3, 4, 3, '#58c860'); rect(g, c * HC + 7, y + 12, 2, 3, '#7a4a2a'); } if (l.berry >= 0) { rect(g, l.berry * HC + 6, y + 6, 5, 5, '#ff4d6d'); rect(g, l.berry * HC + 8, y + 4, 2, 2, '#52d06a'); } }
      else if (l.type === 'road') { rect(g, 0, y, GW, HC, '#4a4a5a'); for (let x = 0; x < GW; x += 16) rect(g, x + 3, y + 7, 8, 1, '#d8d8e0'); for (const it of l.items) { const w = it.len * HC - 2; rect(g, it.x, y + 3, w, 10, l.col); rect(g, it.x + 2, y + 4, w - 4, 3, '#cfe8ff'); rect(g, it.x + 2, y + 12, 4, 2, '#111'); rect(g, it.x + w - 6, y + 12, 4, 2, '#111'); rect(g, l.dir > 0 ? it.x + w - 1 : it.x, y + 8, 1, 2, '#fff6a0'); } }
      else if (l.type === 'water') { rect(g, 0, y, GW, HC, '#2f7fd8'); for (let x = (api.t * 10 + r * 7) % 12; x < GW; x += 12) rect(g, x, y + 5 + (r % 2) * 4, 4, 1, '#7fc8ff'); for (const it of l.items) { const w = it.len * HC - 2; rect(g, it.x, y + 3, w, 10, l.pads ? '#3aa64a' : '#9a5a2e'); rect(g, it.x, y + 3, w, 2, l.pads ? '#6ad870' : '#c07a40'); } }
      else { rect(g, 0, y, GW, HC, '#7a6a5a'); for (let x = 0; x < GW; x += 6) rect(g, x, y + 2, 3, 12, '#5a4030'); rect(g, 0, y + 4, GW, 1, '#c0c8d4'); rect(g, 0, y + 11, GW, 1, '#c0c8d4'); if (l.warn && Math.floor(api.t * 8) % 2) rect(g, l.dir > 0 ? 1 : GW - 7, y + 4, 6, 8, '#ff3a3a'); for (const it of l.items) { rect(g, it.x, y + 1, it.len * HC, 14, '#e8434b'); for (let k = 0; k < it.len; k++) rect(g, it.x + k * HC + 3, y + 3, 9, 5, '#ffe9a0'); } }
    }
    // hero (a round chick)
    const k = s.hopT > 0 ? s.hopT / 0.11 : 0, hx = s.hopT > 0 ? s.px + (s.fromX - s.px) * k : s.px, hr = s.hopT > 0 ? s.row + (s.fromRow - s.row) * k : s.row;
    const hy = y0(hr) + 8 - Math.sin(k * Math.PI) * 5;
    if (s.dead > 0 && s.how === 'splash') { rect(g, hx - 5, hy - 1, 10, 3, '#cfeaff'); }
    else if (s.dead > 0 && s.how === 'splat') { rect(g, hx - 7, hy - 2, 14, 4, '#ffe066'); }
    else { rect(g, hx - 5, hy - 5, 10, 10, '#ffe066'); rect(g, hx - 5, hy - 5, 10, 2, '#fff6a0'); rect(g, hx + (s.face > 0 ? 1 : -3), hy - 3, 2, 2, '#111'); rect(g, hx + (s.face > 0 ? 4 : -7), hy - 1, 3, 2, '#ff8a1f'); rect(g, hx - 1, hy - 7, 2, 2, '#ff5a6a'); }
    text(g, 'ROW ' + s.best, GW - 2, 2, '#fff', 1, 'right');
  },
};

// =====================================================================================================  STAR SHOO
function ssWave(s, api) {
  s.wave++; s.foes = [];
  const rows = Math.min(4, 2 + Math.floor(s.wave / 2)), cols = 7;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const tx = 20 + c * 20, ty = 20 + r * 13;
    s.foes.push({ tx, ty, x: c % 2 ? -20 : GW + 20, y: -10 - r * 14, enter: 1 + (r * cols + c) * 0.08, k: r === 0 && s.wave > 1 ? 1 : 0, hp: r === 0 && s.wave > 1 ? 2 : 1, dive: 0, dx: 0, phase: api.rnd() * 6 });
  }
}
export const starShoo = {
  id: 'star_shoo', title: 'STAR SHOO', blurb: 'SHOO THE PUFF SWARM BACK TO SPACE', color: '#39c6ff',
  init(api) { const s = { x: 80, shots: [], bombs: [], foes: [], wave: 0, lives: 3, cd: 0, inv: 1.5, dbl: 0, caps: [], sway: 0, diveT: 2, stars: [] }; for (let i = 0; i < 30; i++) s.stars.push({ x: api.rnd() * GW, y: api.rnd() * GH, v: 10 + api.rnd() * 30 }); ssWave(s, api); return s; },
  update(s, dt, pad, api) {
    s.sway += dt; s.cd -= dt; s.inv -= dt; s.dbl -= dt;
    for (const st of s.stars) { st.y += st.v * dt; if (st.y > GH) { st.y = 0; st.x = api.rnd() * GW; } }
    let mx = pad.x, fire = pad.aHeld || pad.a;
    if (pad.demo) { const t = s.foes.reduce((a, f) => (!a || Math.abs(f.x - s.x) < Math.abs(a.x - s.x) ? f : a), null); const danger = s.bombs.find((b) => b.y > 90 && Math.abs(b.x - s.x) < 8); mx = danger ? (danger.x > s.x ? -1 : 1) : t ? clamp((t.x - s.x) / 8, -1, 1) : 0; fire = true; }
    s.x = clamp(s.x + mx * 110 * dt, 8, GW - 8);
    if (fire && s.cd <= 0 && s.shots.length < (s.dbl > 0 ? 8 : 4)) { s.cd = 0.16; if (s.dbl > 0) { s.shots.push({ x: s.x - 4, y: 124 }, { x: s.x + 4, y: 124 }); } else s.shots.push({ x: s.x, y: 122 }); api.sfx('laser', 1.6, 0.25); }
    for (const sh of s.shots) sh.y -= 190 * dt;
    s.shots = s.shots.filter((sh) => sh.y > 8);
    // foes
    s.diveT -= dt;
    if (s.diveT <= 0) { s.diveT = Math.max(0.6, 2.2 - s.wave * 0.15); const idle = s.foes.filter((f) => f.enter <= 0 && !f.dive); if (idle.length) { const f = idle[Math.floor(api.rnd() * idle.length)]; f.dive = 1; f.dx = s.x; api.sfx('whoosh', 1.6, 0.25); } }
    for (const f of s.foes) {
      const fx = f.tx + Math.sin(s.sway * 1.2) * 10, fy = f.ty + Math.sin(s.sway * 2 + f.phase) * 2;
      if (f.enter > 0) { f.enter -= dt; if (f.enter < 1) { const k = Math.min(1, dt * 3.5); f.x += (fx - f.x) * k; f.y += (fy - f.y) * k; } continue; }
      if (f.dive) {
        f.y += (60 + s.wave * 6) * dt; f.x += clamp(f.dx - f.x, -1, 1) * 40 * dt + Math.sin(f.y * 0.08) * 40 * dt;
        if (api.rnd() < dt * 1.2) s.bombs.push({ x: f.x, y: f.y + 4 });
        if (f.y > GH + 8) { f.y = -10; f.dive = 0; f.enter = 0.9; }
      } else { f.x += (fx - f.x) * Math.min(1, dt * 6); f.y += (fy - f.y) * Math.min(1, dt * 6); if (api.rnd() < dt * (0.03 + s.wave * 0.01)) s.bombs.push({ x: f.x, y: f.y + 4 }); }
    }
    for (const b of s.bombs) b.y += (55 + s.wave * 4) * dt;
    s.bombs = s.bombs.filter((b) => b.y < GH);
    for (const c of s.caps) c.y += 35 * dt;
    // collisions
    for (const sh of s.shots) for (const f of s.foes) if (!sh.dead && f.hp > 0 && Math.abs(sh.x - f.x) < 6 && Math.abs(sh.y - f.y) < 6) {
      sh.dead = true; f.hp--; if (f.hp <= 0) { api.score(f.dive ? 40 : 20); api.note(12 + api.penta(Math.floor(f.ty / 13) + (s.wave % 3)), 'chip', 0.4, 0.1); f.boom = 0.25; if (api.rnd() < 0.06) s.caps.push({ x: f.x, y: f.y }); } else api.sfx('clang', 1.8, 0.3);
    }
    s.shots = s.shots.filter((sh) => !sh.dead);
    for (const f of s.foes) if (f.boom > 0) f.boom -= dt;
    s.foes = s.foes.filter((f) => f.hp > 0 || f.boom > 0);
    const hitMe = (x, y, r) => Math.abs(x - s.x) < r && Math.abs(y - 128) < 6;
    if (s.inv <= 0) {
      let hit = false;
      for (const b of s.bombs) if (hitMe(b.x, b.y, 5)) { hit = true; b.y = 999; }
      for (const f of s.foes) if (f.hp > 0 && f.dive && hitMe(f.x, f.y, 8)) { hit = true; f.hp = 0; f.boom = 0.25; }
      if (hit) { s.lives--; s.inv = 2; s.dbl = 0; api.sfx('hurt', 1, 0.5); if (s.lives <= 0) { api.lose(); return; } }
    }
    for (const c of s.caps) if (hitMe(c.x, c.y, 8)) { c.y = 999; s.dbl = 12; api.sfx('powerup', 1.3, 0.4); api.score(50); }
    s.caps = s.caps.filter((c) => c.y < GH);
    if (!s.foes.some((f) => f.hp > 0)) { api.score(100); api.sfx('star', 1.2, 0.35); ssWave(s, api); }
  },
  draw(s, g, api) {
    const { rect, text } = api;
    rect(g, 0, 0, GW, GH, '#07071c');
    for (const st of s.stars) rect(g, st.x, st.y, 1, st.v > 28 ? 2 : 1, st.v > 28 ? '#ffffff' : '#5a5a9a');
    for (const f of s.foes) {
      if (f.boom > 0) { const r = (0.25 - f.boom) * 30; rect(g, f.x - r, f.y, r * 2, 1, '#ffd23f'); rect(g, f.x, f.y - r, 1, r * 2, '#ff9a2e'); continue; }
      const c = f.k ? '#ff7ab8' : '#c9b8ff', w = Math.sin(api.t * 8 + f.phase) > 0 ? 1 : 0;
      rect(g, f.x - 5, f.y - 3, 10, 7, c); rect(g, f.x - 6 - w, f.y - 1, 2, 3, c); rect(g, f.x + 4 + w, f.y - 1, 2, 3, c); rect(g, f.x - 3, f.y - 5, 6, 2, c);
      rect(g, f.x - 3, f.y - 1, 2, 2, '#140c2e'); rect(g, f.x + 1, f.y - 1, 2, 2, '#140c2e'); if (f.hp > 1) rect(g, f.x - 4, f.y - 6, 8, 1, '#ffd23f');
    }
    for (const b of s.bombs) { rect(g, b.x - 1, b.y - 2, 3, 4, '#ff5a6a'); rect(g, b.x, b.y - 1, 1, 2, '#ffd0d0'); }
    for (const c of s.caps) { rect(g, c.x - 4, c.y - 4, 8, 8, '#ffd23f'); text(g, '2', c.x - 1, c.y - 2, '#140c2e'); }
    for (const sh of s.shots) rect(g, sh.x - 1, sh.y - 3, 2, 5, '#7dff6a');
    if (s.inv <= 0 || Math.floor(api.t * 12) % 2) {
      const x = s.x; rect(g, x - 1, 120, 2, 4, '#fff'); rect(g, x - 4, 124, 8, 5, '#39c6ff'); rect(g, x - 7, 127, 3, 4, '#ff8a1f'); rect(g, x + 4, 127, 3, 4, '#ff8a1f'); rect(g, x - 1, 125, 2, 2, '#ffe066');
      if (Math.floor(api.t * 20) % 2) rect(g, x - 1, 130, 2, 2, '#ffd23f');
    }
    for (let i = 0; i < s.lives; i++) text(g, '*', GW - 6 - i * 5, 2, '#ff5a6a');
    text(g, 'W' + s.wave, GW - 26, 2, '#9b8bff', 1, 'right');
  },
};

// =====================================================================================================  WIGGLE
const WC = 8, WCOLS = 20, WROWS = 16, WY = 12;
function wgFood(s, api) {
  for (let tries = 0; tries < 200; tries++) {
    const x = Math.floor(api.rnd() * WCOLS), y = Math.floor(api.rnd() * WROWS);
    if (s.body.some((b) => b.x === x && b.y === y) || s.rocks.some((r) => r.x === x && r.y === y) || (s.gold && s.gold.x === x && s.gold.y === y)) continue;
    return { x, y };
  }
  return { x: 0, y: 0 };
}
export const wiggle = {
  id: 'wiggle', title: 'WIGGLE', blurb: 'EAT BERRIES. GROW LONG. DONT BONK', color: '#ff7ab8',
  init(api) { const s = { body: [{ x: 6, y: 8 }, { x: 5, y: 8 }, { x: 4, y: 8 }, { x: 3, y: 8 }], dir: { x: 1, y: 0 }, q: [], stepT: 0, rate: 0.13, grow: 0, rocks: [], gold: null, goldT: 0, eaten: 0, chain: 0, dead: 0 }; s.food = wgFood(s, api); return s; },
  update(s, dt, pad, api) {
    if (s.dead > 0) { s.dead -= dt; if (s.dead <= 0) api.lose(); return; }
    const push = (x, y) => { const last = s.q.length ? s.q[s.q.length - 1] : s.dir; if (last.x === -x && last.y === -y) return; if (last.x === x && last.y === y) return; if (s.q.length < 3) s.q.push({ x, y }); };
    if (pad.demo) {
      if (!s.q.length) {
        const h = s.body[0], tgt = s.gold || s.food;
        const opts = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].filter((d) => !(d.x === -s.dir.x && d.y === -s.dir.y)).filter((d) => this._free(s, h.x + d.x, h.y + d.y));
        opts.sort((a, b) => Math.abs(h.x + a.x - tgt.x) + Math.abs(h.y + a.y - tgt.y) - (Math.abs(h.x + b.x - tgt.x) + Math.abs(h.y + b.y - tgt.y)));
        if (opts[0] && (opts[0].x !== s.dir.x || opts[0].y !== s.dir.y)) push(opts[0].x, opts[0].y);
      }
    } else { if (pad.left) push(-1, 0); else if (pad.right) push(1, 0); else if (pad.up) push(0, -1); else if (pad.down) push(0, 1); }
    if (s.gold) { s.goldT -= dt; if (s.goldT <= 0) s.gold = null; }
    s.stepT += dt * (pad.aHeld && !pad.demo ? 1.7 : 1);
    while (s.stepT >= s.rate) {
      s.stepT -= s.rate;
      if (s.q.length) s.dir = s.q.shift();
      const h = s.body[0], nx = h.x + s.dir.x, ny = h.y + s.dir.y;
      if (!this._free(s, nx, ny, true)) { s.dead = 0.8; api.sfx('hurt', 1.2, 0.5); return; }
      s.body.unshift({ x: nx, y: ny });
      if (s.grow > 0) s.grow--; else s.body.pop();
      if (nx === s.food.x && ny === s.food.y) {
        s.eaten++; s.grow += 1; s.chain++; api.score(10 + Math.min(40, s.chain * 2)); api.note(12 + api.penta(s.chain % 10), 'marimba', 0.5, 0.15);
        s.rate = Math.max(0.055, 0.13 - s.eaten * 0.003);
        if (s.eaten % 5 === 0) { s.rocks.push(wgFood(s, api)); s.gold = wgFood(s, api); s.goldT = 6; api.sfx('coin', 1.3, 0.3); }
        s.food = wgFood(s, api);
      } else if (s.gold && nx === s.gold.x && ny === s.gold.y) { s.grow += 3; api.score(60); api.sfx('oneup', 1, 0.4); s.gold = null; }
    }
  },
  _free(s, x, y, tailMoves) {
    if (x < 0 || y < 0 || x >= WCOLS || y >= WROWS) return false;
    const n = s.body.length - (tailMoves && s.grow <= 0 ? 1 : 0);
    for (let i = 0; i < n; i++) if (s.body[i].x === x && s.body[i].y === y) return false;
    return !s.rocks.some((r) => r.x === x && r.y === y);
  },
  draw(s, g, api) {
    const { rect, text } = api;
    rect(g, 0, 0, GW, GH, '#1c1430');
    for (let y = 0; y < WROWS; y++) for (let x = 0; x < WCOLS; x++) rect(g, x * WC, WY + y * WC, WC, WC, (x + y) % 2 ? '#2a5a2a' : '#2f652f');
    for (const r of s.rocks) { rect(g, r.x * WC + 1, WY + r.y * WC + 2, 6, 5, '#8a8f99'); rect(g, r.x * WC + 2, WY + r.y * WC + 2, 3, 2, '#b8bcc4'); }
    const f = s.food; rect(g, f.x * WC + 2, WY + f.y * WC + 2, 5, 5, '#ff4d6d'); rect(g, f.x * WC + 4, WY + f.y * WC + 1, 2, 2, '#52d06a');
    if (s.gold && (s.goldT > 1.5 || Math.floor(api.t * 8) % 2)) { const x = s.gold.x * WC, y = WY + s.gold.y * WC; rect(g, x + 1, y + 1, 6, 6, '#ffd23f'); rect(g, x + 2, y + 2, 2, 2, '#fff6a0'); }
    for (let i = s.body.length - 1; i >= 0; i--) {
      const b = s.body[i], x = b.x * WC, y = WY + b.y * WC;
      const col = s.dead > 0 && Math.floor(api.t * 10) % 2 ? '#ffffff' : i === 0 ? '#ff7ab8' : i % 2 ? '#ffa0cc' : '#ff86c0';
      rect(g, x + 1, y + 1, 6, 6, col);
    }
    const h = s.body[0], hx = h.x * WC, hy = WY + h.y * WC;
    const ex = s.dir.x, ey = s.dir.y;
    rect(g, hx + 2 + ex * 1 + (ey ? -1 : 0), hy + 2 + ey, 2, 2, '#fff'); rect(g, hx + 4 + ex * 1 + (ey ? 1 : 0), hy + 2 + ey + (ex ? 2 : 0) * 0, 2, 2, '#fff');
    rect(g, hx + 3 + ex, hy + 3 + ey, 1, 1, '#111'); rect(g, hx + 5 + ex, hy + 3 + ey, 1, 1, '#111');
    text(g, 'LEN ' + s.body.length, GW - 2, 2, '#fff', 1, 'right');
  },
};

// =====================================================================================================  BEAT TAPPER
const LANE_X = [44, 80, 116], LANE_COL = ['#ff5a6a', '#ffd23f', '#39c6ff'], HIT_Y = 118;
const SONGS = [[0, 2, 4, 2, 0, 4, 7, 4], [5, 4, 2, 0, 2, 4, 5, 7], [7, 5, 4, 5, 7, 9, 7, 4], [0, 4, 7, 9, 7, 4, 2, 0]];
function btSong(s, api) {
  if(api.chart){
    const c=api.chart;
    Object.assign(s,{song:1,notes:c.notes.map(n=>({...n,hit:0})),end:c.end,
      time:0,sig:c.sig,beat:c.beat,bpm:c.bpm,lastBeat:-1,chart:true});
    return;
  }
  s.sig=4;
  s.song++; s.notes = []; s.bpm = Math.min(185, 100 + s.song * 10); const beat = 60 / s.bpm; const mel = SONGS[(s.song - 1) % SONGS.length];
  let t = 4 * beat; s.lastBeat = -1;
  for (let i = 0; i < 48; i++) {
    const deg = mel[i % 8] + (Math.floor(i / 16) % 2 ? 5 : 0);
    const lane = deg % 3;
    s.notes.push({ t, lane, deg, hit: 0 });
    if (s.song > 1 && api.rnd() < 0.2 + s.song * 0.05) s.notes.push({ t: t + beat / 2, lane: (lane + 1 + Math.floor(api.rnd() * 2)) % 3, deg: deg + 2, hit: 0 });
    t += beat * (api.rnd() < 0.15 ? 2 : 1);
  }
  s.end = t + 1.5; s.time = 0; s.beat = beat;
}
export const beatTapper = {
  id: 'beat_tapper', title: 'BEAT TAPPER', blurb: 'LEFT. JUMP. RIGHT. TAP THE TUNE', color: '#ffd23f',
  init(api) { api.resetTune?.(); const s = { song: 0, notes: [], time: 0, combo: 0, hp: 60, judge: '', judgeT: 0, flash: [0, 0, 0], speed: 70 }; btSong(s, api); return s; },
  update(s, dt, pad, api) {
    s.time += dt; s.judgeT -= dt; for (let i = 0; i < 3; i++) s.flash[i] -= dt;
    // backing beat
    const bi = Math.floor(s.time / s.beat); if (bi !== s.lastBeat && s.time > 0) { s.lastBeat = bi; if (s.time < s.end - .4) api.note(bi % s.sig === 0 ? -12 : -5, 'drum', bi % s.sig === 0 ? 0.5 : 0.25, 0.1); }
    const judged = s.time - (api.offset || 0);
    const press = pad.demo ? [false, false, false] : [pad.left, pad.a || pad.down || pad.up || pad.b, pad.right];
    if (pad.demo) for (const n of s.notes) if (!n.hit && Math.abs(n.t - s.time) <= Math.max(.02,dt)) press[n.lane] = true;
    for (let l = 0; l < 3; l++) {
      if (!press[l]) continue;
      s.flash[l] = 0.12;
      let best = null, bd = 0.2;
      for (const n of s.notes) if (!n.hit && n.lane === l) { const d = Math.abs(n.t - judged); if (d < bd) { bd = d; best = n; } }
      if (best) {
        best.hit = 1; s.combo++; const mult = 1 + Math.min(3, Math.floor(s.combo / 8));
        const perfect = bd < 0.07; api.score((perfect ? 100 : 50) * mult); s.judge = perfect ? 'PERFECT' : judged < best.t ? 'EARLY' : 'LATE'; s.judgeT = 0.5; s.hp = Math.min(100, s.hp + 3);
        if(s.chart)api.tap(best);
        else api.note(12 + api.penta(best.deg), 'bell', 0.6, 0.3);
      } else if (judged >= s.sig*s.beat-.2) { s.combo = 0; s.hp -= 4; s.judge = 'OOPS'; s.judgeT = 0.4; api.sfx('empty', 1, 0.3); }
    }
    for (const n of s.notes) if (!n.hit && judged - n.t > 0.2) { n.hit = -1; s.combo = 0; s.hp -= 9; s.judge = 'MISS'; s.judgeT = 0.5; }
    if (s.hp <= 0) { if (pad.demo) s.hp = 60; else { api.lose(); return; } }
    if(s.chart&&s.time>s.end){
      if(s.notes.some(n=>n.hit===1)||pad.demo)api.complete();
      else api.lose();
      return;
    }
    if (s.time > s.end) { api.score(500 * s.song); api.sfx('win', 1, 0.4); btSong(s, api); }
  },
  draw(s, g, api) {
    const { rect, text } = api;
    rect(g, 0, 0, GW, GH, '#1a0f33');
    const pulse = 1 - ((s.time / s.beat) % 1);
    for (let i = 0; i < 3; i++) { rect(g, LANE_X[i] - 13, 12, 26, GH - 12, i === 1 ? '#22163f' : '#1f1440'); rect(g, LANE_X[i] - 13, 12, 1, GH, '#352a60'); }
    rect(g, 26, HIT_Y - 1, 108, 3, `rgba(255,255,255,${0.25 + pulse * 0.35})`);
    for (let i = 0; i < 3; i++) { const f = s.flash[i] > 0; rect(g, LANE_X[i] - 10, HIT_Y - 5, 20, 10, f ? '#ffffff' : LANE_COL[i]); rect(g, LANE_X[i] - 8, HIT_Y - 3, 16, 6, f ? LANE_COL[i] : '#1a0f33'); }
    text(g, '<', LANE_X[0] - 1, 132, LANE_COL[0]); text(g, 'JUMP', LANE_X[1], 132, LANE_COL[1], 1, 'center'); text(g, '>', LANE_X[2] - 1, 132, LANE_COL[2]);
    for (const n of s.notes) {
      if (n.hit === 1) continue;
      const y = HIT_Y - (n.t - s.time) * s.speed * (1 + Math.min(9,s.song) * 0.1); if (y < 4 || y > GH) continue;
      const c = n.hit < 0 ? '#555' : LANE_COL[n.lane];
      rect(g, LANE_X[n.lane] - 7, y - 3, 14, 6, c); rect(g, LANE_X[n.lane] - 5, y - 3, 10, 2, '#ffffffaa');
    }
    for(let i=0;i<s.sig;i++){
      const on=i===s.lastBeat%s.sig;
      rect(g,143,28+10*i,7,6,on?'#ffd23f':'#584974');
      if(on)rect(g,143,28+10*i,7*pulse,2,'#fff4d4');
    }
    if (s.time < s.sig*s.beat) api.textO(g, String(s.sig-Math.floor(s.time/s.beat)), 80, 46, '#fff', 2, 'center');
    if (s.judgeT > 0) api.textO(g, s.judge, GW / 2, 70 - (0.5 - s.judgeT) * 20, s.judge === 'PERFECT' ? '#7dff6a' : (s.judge === 'EARLY' || s.judge === 'LATE') ? '#ffd23f' : '#ff5a6a', 1, 'center');
    if (s.combo > 3) text(g, s.combo + ' COMBO', GW / 2, 82, '#fff', 1, 'center');
    rect(g, 4, 20, 4, 100, '#333'); rect(g, 4, 20 + 100 - s.hp, 4, s.hp, s.hp > 30 ? '#52d06a' : '#ff5a6a');
    text(g, s.chart?s.bpm+' BPM':'SONG '+s.song, GW - 2, 2, '#fff', 1, 'right');
    if(s.chart)rect(g,2,10,156*Math.min(1,s.time/s.end),1,'#8ffced');
  },
};

// =====================================================================================================  SKY STACKER
const SK_COLS = ['#ff5a6a', '#ff9a2e', '#ffd23f', '#52d06a', '#2ec4b6', '#39c6ff', '#9b6bff', '#ff7ab8'];
export const skyStacker = {
  id: 'sky_stacker', title: 'SKY STACKER', blurb: 'DROP BLOCKS. STACK TO THE CLOUDS', color: '#2ec4b6',
  init() { return { stack: [{ x: 50, w: 60 }], cur: { x: 0, w: 60, dir: 1 }, speed: 55, cam: 0, chips: [], perfect: 0, wait: 0, demoT: 0 }; },
  update(s, dt, pad, api) {
    const n = s.stack.length, top = s.stack[n - 1];
    s.cam += (Math.max(0, n - 8) * 8 - s.cam) * Math.min(1, dt * 4);
    for (const c of s.chips) { c.vy += 200 * dt; c.y += c.vy * dt; }
    s.chips = s.chips.filter((c) => c.y < 400);
    if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) api.lose(); return; }
    const c = s.cur; c.x += c.dir * s.speed * dt;
    if (c.x < -c.w * 0.4) { c.x = -c.w * 0.4; c.dir = 1; } if (c.x + c.w > GW + c.w * 0.4) { c.x = GW + c.w * 0.4 - c.w; c.dir = -1; }
    let drop = pad.a || pad.b;
    if (pad.demo) { s.demoT += dt; drop = Math.abs(c.x - top.x) < (Math.sin(s.demoT * 3) > 0.7 ? 3 : 1.4) && s.demoT > 0.4; if (drop) s.demoT = 0; }
    if (!drop) return;
    const l = Math.max(c.x, top.x), r = Math.min(c.x + c.w, top.x + top.w), w = r - l;
    const y = this._y(s, n);
    if (w <= 0) { s.chips.push({ x: c.x, y, w: c.w, vy: 0, col: SK_COLS[n % 8] }); s.wait = 0.8; api.sfx('hurt', 1, 0.4); return; }
    if (Math.abs(c.x - top.x) <= 1.5) { s.perfect++; c.x = top.x; const nw = Math.min(70, top.w + (s.perfect >= 3 ? 4 : 0)); s.stack.push({ x: top.x - (nw - top.w) / 2, w: nw }); api.note(12 + api.penta(s.perfect + 2), 'bell', 0.6, 0.3); api.score(3 + s.perfect); }
    else { s.perfect = 0; if (c.x < top.x) s.chips.push({ x: c.x, y, w: top.x - c.x, vy: 0, col: SK_COLS[n % 8] }); else s.chips.push({ x: r, y, w: c.x + c.w - r, vy: 0, col: SK_COLS[n % 8] }); s.stack.push({ x: l, w }); api.note(api.penta(n % 10), 'marimba', 0.5, 0.15); api.score(1); }
    const nt = s.stack[s.stack.length - 1];
    s.cur = { x: c.dir > 0 ? GW : -nt.w, w: nt.w, dir: c.dir > 0 ? -1 : 1 };
    s.speed = Math.min(150, 55 + s.stack.length * 2.5);
  },
  _y(s, i) { return GH - 12 - i * 8 + s.cam; },
  draw(s, g, api) {
    const { rect, text } = api;
    const n = s.stack.length, sky = Math.min(1, n / 40);
    rect(g, 0, 0, GW, GH, sky > 0.6 ? '#140c3e' : sky > 0.3 ? '#3a4a9a' : '#6ab8ff');
    for (let i = 0; i < 6; i++) { const cy = ((i * 47 + s.cam * 0.5) % (GH + 30)) - 15; rect(g, (i * 61) % GW, cy, 22, 6, 'rgba(255,255,255,.5)'); }
    if (s.cam < 4) rect(g, 0, GH - 4 + s.cam, GW, 8, '#3aa64a');
    for (let i = 0; i < n; i++) { const b = s.stack[i], y = this._y(s, i); if (y > GH + 8 || y < -8) continue; rect(g, b.x, y, b.w, 8, SK_COLS[i % 8]); rect(g, b.x, y, b.w, 2, 'rgba(255,255,255,.4)'); rect(g, b.x, y + 7, b.w, 1, 'rgba(0,0,0,.25)'); }
    for (const c of s.chips) rect(g, c.x, c.y, c.w, 8, c.col);
    if (s.wait <= 0) { const c = s.cur, y = this._y(s, n); rect(g, c.x, y, c.w, 8, SK_COLS[n % 8]); rect(g, c.x, y, c.w, 2, 'rgba(255,255,255,.6)'); }
    if (s.perfect >= 2) api.textO(g, 'PERFECT X' + s.perfect, GW / 2, 16, '#fff6a0', 1, 'center');
    text(g, 'H ' + (n - 1), GW - 2, 2, '#fff', 1, 'right');
  },
};

export const GAMES = [brickBopper, hopLane, starShoo, wiggle, beatTapper, skyStacker, kite, courier];
export const getGame = (id) => GAMES.find((g) => g.id === id) || GAMES[0];
