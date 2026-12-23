// Move Zone: Pip's own moves (jump, roll, climb...) are allowed or blocked in here. One idea: a paper puppet show about moving.
// A card Pip runs along a slotted rail; what the rail and he do is what the zone does.
//
// Options: size [w, h, d]; moves = the part's own `$moves`, { jump: false, climb: true, ... } (true = allowed, false = blocked, absent = as the level).
// Nodes: `puppet` (slides along x of `track`; rotation.y turns him round at the ends), `stick` (scale.y = metres), `actor` (the card figure), `emblem`.
import { THREE, Model, M, mats, C, TAU, V3, clamp, mix, sstep, spread, rbox, lathe, ball, tube, extrude, circlePts, tint } from '../worldkit.js';
import { zone, zoneHitbox, cookie, relief, ZDONE, ZONE } from './_zones.js';
import { block, poles, topRails, bunting, rig, flyBar, cord, lighten, paperPip, glyph, paintGlyph, GLYPH, growth, toyMat, CREAM } from './_papertheatre.js';

const SIZE = [16, 10, 16], PLUM = 0x6a5ae0, RED = 0xf0364a, GREEN = 0x3fc653, SUN = 0xffd23f;
const SYMBOL = { jump: 'jump', doubleJump: 'double', tripleJump: 'double', airJump: 'double', longJump: 'long', flips: 'long', rollJump: 'long', spin: 'spin', airSpin: 'spin', twirl: 'spin', roll: 'spin', dive: 'down', groundPound: 'down', wallKick: 'wall', ledgeGrab: 'climb', climb: 'climb', climbLeap: 'climb', swimDash: 'water', waterJump: 'water' };
const PAINT = Object.fromEntries(Object.keys(GLYPH).map((k) => [k, paintGlyph(k)])), FLOOR = {};
const floorOf = (cards) => { // what he can do in here: the allowed symbols, else plain walking. Painters are kept, because textures are cached per painter
  const n = cards.filter((c) => c.on).slice(0, 2).map((c) => c.sym); if (!n.length) n.push('walk'); return FLOOR[n.join()] ||= (g, i, j) => PAINT[n[(i + j) % n.length]](g);
};

function cardsOf(moves = {}) { // one card per symbol, blocked ones first, three at most
  const out = []; for (const [k, v] of Object.entries(moves)) if (typeof v === 'boolean' && SYMBOL[k] && !out.some((c) => c.sym === SYMBOL[k] && c.on === v)) out.push({ sym: SYMBOL[k], on: v });
  return out.sort((a, b) => a.on - b.on).slice(0, 3);
}
function plan(opts = {}) {
  const size = opts.size || SIZE, [w, h, d] = size, alongZ = d > w * 1.3, len = Math.max(1.2, Math.max(w, alongZ ? d : w) - (Math.max(w, d) > 5 ? 2.2 : 0.9)), cards = cardsOf(opts.moves), low = opts.moves?.jump === false;
  const S = Math.min(clamp(growth(size), 0.7, 1.5) * 1.02, (h - 0.95) / 2.4), K = clamp(growth(size), 0.72, 1.5), stick = 0.36 * S, hop = Math.min(1.5, h - 2.4 * S - 0.9), hops = !low && hop > 0.35 && cards.some((c) => c.on && (c.sym === 'jump' || c.sym === 'double' || c.sym === 'long')) ? Math.max(1, Math.round(len / 3.4)) : 0;
  return { size, w, h, d, alongZ, len, cards, low, S, K, stick, hop, hops, lid: stick + 1.96 * S + 0.42 * K, travel: len - 0.7 - 1.1 * S, spin: cards.some((c) => c.on && c.sym === 'spin') };
}
const topY = (P, x) => { if (!P.hops) return 0; const u = ((x / P.travel + 0.5) * P.hops) % 1; return P.hop * 4 * u * (1 - u); };

const rigOf = (P) => rig(P.size, P.cards.length > 1 ? 1.2 : 1.5, 1.2, P.cards.length > 1 ? 0.72 : 0.55);
function emblem(cards, hung) {
  return (m, node, P) => {
    const list = cards.length ? cards : [{ sym: 'walk', on: null }], n = list.length, step = 1.16;
    list.forEach((c, i) => {
      const X = (i - (n - 1) / 2) * step, Y = n > 1 ? 0.36 : 0, y = Y + (n > 1 ? -0.52 : 0), ring = c.on == null ? P.color : c.on ? GREEN : RED, o = { in: node, p: [X, y, 0], shade: 1.12 };
      m.add(cookie(circlePts(0.47, 18), { grow: 0.05, depth: 0.14, steps: 0, round: 0 }), P.toy, { ...o, tone: CREAM });
      m.add(extrude(circlePts(0.49, 20), 0.22, { holes: [circlePts(0.4, 20).reverse()], bevel: 0.03, bseg: 1, round: 0, steps: 0 }), P.toy, { ...o, tone: ring });
      glyph(m, node, c.sym, P.toy, { depth: 0.2, ...o, s: [0.82, 0.82, 1], tone: c.on === false ? 0x9488ee : PLUM });
      if (c.on === false) m.add(extrude([[-0.41, -0.065], [0.41, -0.065], [0.41, 0.065], [-0.41, 0.065]], 0.29, { bevel: 0.03, bseg: 1, steps: 1 }), P.toy, { ...o, r: [0, 0, -Math.PI / 4], tone: RED });
      if (n > 1) m.add(tube([[X, Y + 0.2, 0], [X, Y, 0]], 0.025, 0.025, { seg: 5, rings: 1, caps: false }), P.toy, { in: node, tone: CREAM });
      if (n === 1 && hung) cord(m, node, [0, 0.55, 0], [0, 1.2, 0], 0.025);
      m.add(ball(0.055, 8, 5), P.toy, { in: node, p: [X, n > 1 ? Y : 0.55, 0], tone: SUN });
    });
    if (n > 1) { const L = (n - 1) * step + 0.5, g = rbox(0.13, L, 0.13, 0.045, { seg: 1 }); g.translate(0, -L / 2, 0); g.rotateZ(Math.PI / 2); m.add(g, P.toy, { in: node, p: [0, 0.6, 0], tone: P.color, shade: 1.15 }); if (hung) for (const s of [-1, 1]) cord(m, node, [s * L * 0.3, 0.62, 0], [0, 1.2, 0], 0.025); // the puppeteer's bar
      for (const s of [-1, 1]) m.add(ball(0.11, 9, 6), P.toy, { in: node, p: [s * L / 2, 0.6, 0], tone: SUN }); }
  };
}

function rail(m, P) {
  const K = P.K, T = m.node('track', [0, 0, 0], undefined, [0, P.alongZ ? Math.PI / 2 : 0, 0]), toy = toyMat(), wood = mats.wood(0xffd592), I = (o) => ({ in: T, ...o }), L = P.len;
  const bar = (len, w, h, r) => { const g = rbox(w, len, h, r, { seg: 1 }); g.translate(0, -len / 2, 0); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2); return g; }; // lies along x, w across, centred
  for (const s of [-1, 1]) m.add(bar(L, 0.17 * K, 0.13 * K, 0.04), wood, I({ p: [0, 0.12 * K, s * 0.17 * K], shade: 1.12 }));
  m.add(bar(L - 0.1, 0.2 * K, 0.05, 0.01), toy, I({ p: [0, 0.08 * K, 0], tone: 0x5a49b8, ao: false }));
  for (const q of spread(L - 0.5, 1.4)) m.add(block(0.3 * K, 0.09 * K, 0.86 * K, 0.035), toy, I({ p: [q.x, 0.0, 0], tone: ZONE.move, shade: 1.12 }));
  for (const s of [-1, 1]) { // end stops with a soft buffer
    m.add(rbox(0.36 * K, 0.36 * K, 0.86 * K, 0.1), toy, I({ p: [s * L / 2, 0, 0], tone: PLUM, shade: 1.14 }));
    m.add(ball(0.12 * K, 9, 6, 0.8, 1, 1), toy, I({ p: [s * (L / 2 - 0.2 * K), 0.21 * K, 0], tone: SUN }));
  }
  if (P.low) { // no jumping: a second rail runs over his head, so he can only go along the line
    const y = P.lid; m.add(bar(L, 0.36 * K, 0.14 * K, 0.05), wood, I({ p: [0, y, 0], shade: 1.12, shadow: false }));
    for (const q of spread(L - 0.5, 1.4)) m.add(block(0.26 * K, 0.21 * K, 0.48 * K, 0.055, true), toy, I({ p: [q.x, y - 0.105 * K, 0], tone: RED, shade: 1.14, shadow: false }));
    for (const s of [-1, 1]) m.add(lathe([[0.13 * K, 0.34 * K], [0.09 * K, 0.5 * K], [0.09 * K, y - 0.14], [0.16 * K, y - 0.08 * K], [0.16 * K, y + 0.09 * K], [0, y + 0.13 * K]], { seg: 10, fillet: 0.02, steps: 1 }), toy, I({ p: [s * L / 2, 0, 0], tone: PLUM, shade: 1.14 }));
  }
  if (P.hops) { // jumping: paper dots draw each hop in the air
    const N = 7, dot = ball(0.12 * Math.min(K, 1.3), 7, 4, 1, 1, 0.45), y0 = P.stick + 0.95 * P.S;
    for (let i = 0; i < P.hops; i++) for (let j = 0; j <= N; j++) { if (j === N && i < P.hops - 1) continue; const u = j / N, x = ((i + u) / P.hops - 0.5) * P.travel; m.add(dot, toy, I({ p: [x, y0 + P.hop * 4 * u * (1 - u), -0.16], tone: SUN, s: 0.75 + 0.5 * Math.sin(u * Math.PI), ao: false, shadow: false })); }
  }
  const y0 = 0.13 * K, pp = m.node('puppet', [0, y0, 0], T), st = m.node('stick', [0, 0.04, 0], pp), ac = m.node('actor', [0, P.stick, 0], pp);
  m.add(rbox(0.62 * K, 0.16 * K, 0.42 * K, 0.06, { seg: 1 }), toy, { in: pp, p: [0, 0.01, 0], tone: SUN, shade: 1.1 });
  m.add(lathe([[0.042 * K, 0], [0.042 * K, 1]], { seg: 6, fillet: 0 }), toy, { in: st, tone: 0xf0b468, ao: false }); st.scale.y = P.stick + 0.15 * P.S;
  paperPip(m, ac, { s: P.S });
}

function pose(group, t, opts = {}) {
  const P = plan(opts), g = (n) => group.getObjectByName(n), pp = g('puppet'), ac = g('actor'), st = g('stick'); if (!pp) return;
  const run = Math.max(2.4, P.travel / 2.1), turn = 0.5, T = (run + turn) * 2, u = ((t + run * 0.32) % T), back = u >= run + turn, q = back ? u - run - turn : u, k = clamp(q / run), e = mix(k, sstep(0, 1, k), 0.35), s = back ? -1 : 1, x = s * (e - 0.5) * P.travel;
  const flip = q > run ? sstep(0, 1, (q - run) / turn) : 0; pp.position.x = x; pp.rotation.y = (back ? Math.PI : 0) + flip * Math.PI;
  const y = q > run ? 0 : topY(P, clamp(x, -P.travel / 2, P.travel / 2 - 1e-4)), bob = q > run ? 0 : 0.035 * Math.abs(Math.sin(t * 8)) * (y > 0 ? 0 : 1); // hurried little steps
  ac.position.y = P.stick + y + bob; st.scale.y = P.stick + 0.15 * P.S + y + bob; ac.rotation.z = q > run ? 0 : -0.05 + 0.05 * Math.sin(t * 8) * (y > 0 ? 0 : 1);
  ac.rotation.y = P.spin && q < run ? sstep(0.42, 0.62, k) * TAU * 2 : 0;
  const em = g('emblem'); if (em) { em.rotation.y = 0.3 * Math.sin(t * TAU / 6); em.rotation.z = 0.035 * Math.sin(t * TAU / 4); }
}

export default {
  id: 'vw_move_zone', label: 'Move Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), P = plan(opts), R = rigOf(P);
    const z = zone(m, { size: P.size, color: ZONE.move, accent: PLUM, motif: floorOf(P.cards), pitch: Math.min(P.w, P.d) > 8 ? 2 : 1, emblem: emblem(P.cards, R.hung), emblemScale: R.scale }); lighten(m);
    poles(m, P.size, [CREAM, ZONE.move]); topRails(m, P.size, toyMat(), { tone: ZONE.move, shade: 1.14, wide: 0.11, high: 0.11 }); bunting(m, P.size, [ZONE.move, CREAM, PLUM]); flyBar(m, R, z.emblem, PLUM); rail(m, P);
    return m.done(ZDONE);
  },
  animate: pose,
  variants: [
    { label: 'Just placed, no moves chosen, 16 x 10 x 16 m', opts: {} },
    { label: 'Jump blocked: along the line only', opts: { moves: { jump: false } } },
    { label: 'Jump allowed', opts: { moves: { jump: true } } },
    { label: 'Mixed: climb and roll blocked, jump allowed', opts: { moves: { climb: false, roll: false, jump: true } } },
    { label: 'Spin allowed, wall kick blocked', opts: { moves: { spin: true, wallKick: false } } },
    { label: 'Small, 3 x 3 x 3 m', opts: { size: [3, 3, 3], moves: { jump: false } } },
    { label: 'Long, 12 x 4 x 3 m', opts: { size: [12, 4, 3], moves: { doubleJump: true } } },
    { label: 'Big, 24 x 8 x 14 m', opts: { size: [24, 8, 14], moves: { groundPound: false } } },
  ],
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, "touch only: changes which moves Pip may use inside"),
  notes: "A paper puppet show about moving. A card Pip runs along a rail on the floor, turns round at each end and runs back. The round signs hanging from the puppet bar show which moves are allowed (green ring) or blocked (red bar) inside. When jumping is blocked a second rail runs over his head, so he can only go along the line; when it is allowed he hops along dotted arcs. Striped poles and bunting tie the box together. Nothing is solid.",
};
