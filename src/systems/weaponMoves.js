// What the Attacks page of the pause menu lists while Lad holds a weapon: that weapon's moves, and none of his own punches and kicks (w).
//   weaponAttacks(loadout) -> null (empty hands: the page lists his own) or { label, combos: [row], singles: [row] }
//   row = [picture (ui/handheld/movePictures.js), steps, words, verb?]; a step is the actions pressed together. combos are full-width lines
// One page for every weapon (w): the moves it shares with others are read from what systems/loadout.js does with the record, branch by branch, in
// the same words and pictures everywhere, and `verb` names the family verb behind a line. Moves that only this weapon has go on its record,
// `attacks: { combos, singles }`, and stand among the shared ones without any mark; a line with a `verb` takes the place of the shared one.
// A weapon that runs its own buttons (`control`) shares only the spin and has to list the rest (the Discus: DISCUS_ATTACKS in systems/discus.js,
// for other discs to take lines from). dev/qa/successor/weaponAttacks.test.mjs does every shared verb in the real World.
import { weaponInfo } from './weapons.js';

const R = ['attack'], TAP = ['aim'], AIR = [['jump'], R];
// the family verbs in a few words: held, a tap of aim, in the air, out of a roll. '' = this family has none on that button
const WORDS = {
  blades: ['Rising cut', 'Knock shots back', 'Cut in the air', 'Run-through cut'], greats: ['Heavy slam', 'Shoulder charge', 'Plunging slam', 'Upward swing'],
  twins: ['Dash through', 'Sidestep', 'Dive kick', 'Slide cut'], polearms: ['Sweep round', 'Brace', 'Pogo thrust', 'Pole vault'],
  flails: ['Throw the head', 'Grab and whirl', 'Swing from a hook', 'Swing round'], bats: ['Launching swing', 'Bunt', 'Spike down', 'Sliding swing'],
  shields: ['', 'Quick guard', 'Drop on foes', 'Ram'], bows: ['', 'Change arrows', '', 'Shot from a roll'],
  returners: ['Mark, then throw', 'Call it back', 'Hop off a disc', 'Low throw'], blasters: ['Overcharge', 'Reload', 'Shoot down, hop', 'Three at once'],
  streams: ['', 'Change nozzle', '', 'Leave a trail'], lobbers: ['Bigger blast', 'Sticky shells', 'Drop one', 'Roll one'],
  trappers: ['Long throw', 'Set them off', 'Trap below', 'Lay three'], staves: ['', 'Free next spell', '', 'Blink step'],
  fists: ['Uppercut', 'Grab', 'Slam down', 'Rocket punch'], instruments: ['Long note', 'Answer', 'Note in the air', 'Marching step'],
};
const HOLDS = new Set(['blades', 'greats', 'twins', 'polearms', 'flails', 'bats', 'fists', 'instruments']); // loadout.js HOLD_FAMS
const THROWN = new Set(['returners', 'lobbers', 'trappers']), SHOOTS = new Set(['bows', 'blasters', 'returners', 'lobbers']);

function readMoves(lo, rec, can) {
  const info = weaponInfo(rec), fam = info?.combat ? info.family : null, [hold, special, air, dash] = WORDS[fam] || ['', '', '', ''];
  const combos = [], singles = [], add = (...row) => singles.push(row), own = typeof rec.onUse === 'function', tool = rec.tool, shot = rec.kind === 'ranged', melee = !shot && (rec.kind === 'melee' || tool === 'pickaxe' || tool === 'shield');
  const verbs = !!fam && tool !== 'lasso', moves = verbs && !(own && rec.kind !== 'melee' && !shot); // a tool with a use of its own keeps it in the air and out of a roll
  const kind = ['blades', 'twins', 'polearms'].includes(fam) || !fam && melee && rec.combo?.[0]?.hit !== 'blunt' ? '' : fam === 'fists' ? 'Fist' : 'Club', swung = (s) => s + kind; // drawn as a blade, a fist or something blunt
  const extra = lo._fx?.(rec) || {}, A = info?.arch?.p || {};
  if (own) {
    add(melee ? swung('swing') : shot ? 'shoot' : 'useIt', [R], melee ? 'Swing' : shot ? 'Shoot' : 'Use it');
    if (rec.auto) add(shot ? 'shoot' : 'useIt', [R], 'Hold: keep going'); else if (hold && HOLDS.has(fam) && tool !== 'shield' && tool !== 'grapple') add(swung('bigSwing'), [R], 'Hold: ' + hold.toLowerCase(), 'hold');
    if (tool === 'shield') add('guard', [TAP], 'Hold: guard');
  } else if (tool === 'lasso') { add('hook', [R], 'Throw the lasso'); } else if (tool === 'grapple') { add('hook', [R], 'Hook a wall or foe'); add('jump', [['jump']], 'Let go with a leap'); }
  else if (tool === 'shield') { add(swung('swing'), [R], 'Bash'); add('guard', [R], 'Hold: guard'); }
  else if (shot) {
    const draw = rec.charge > 0 || fam === 'bows', word = THROWN.has(fam) ? 'Throw' : fam === 'staves' ? 'Bolt' : 'Shoot';
    add('shoot', [R], word);
    if (draw) add('bigShot', [R], 'Hold: full power'); else if (rec.auto) add('shoot', [R], 'Hold: keep shooting'); else if (hold) add('bigShot', [R], 'Hold: ' + hold.toLowerCase(), fam === 'blasters' ? 'overcharge' : null);
    add('aimShot', [['aim'], R], word === 'Shoot' ? 'Aimed shot' : 'Aimed ' + word.toLowerCase());
  } else {
    const n = ['blades', 'twins', 'fists'].includes(fam) && (A.steps || extra.steps) ? (A.steps || rec.combo.length) + (extra.steps || 0) : rec.combo.length;
    if (n > 1) combos.push([swung('swing'), Array(n).fill(R), `${n} swings in a row`]); else add(swung('swing'), [R], 'Swing');
    if (rec.heavy) add(swung('bigSwing'), [R], rec.heavy.anim === 'spin' ? 'Hold: swing round' : 'Hold: big swing'); else if (hold) add(swung('bigSwing'), [R], 'Hold: ' + hold.toLowerCase(), 'hold');
  }
  const flies = !SHOOTS.has(fam) || !!rec.projectile;
  if (moves && air && flies) add(shot ? 'downShot' : tool === 'grapple' ? 'hook' : swung('airSwing'), AIR, air, 'air');
  const low = can('roll') ? ['crouch', 'dive'] : can('dive') ? ['dive'] : null; if (moves && dash && flies && low) add(shot ? 'lowShot' : swung('dashSwing'), [low, R], dash, 'dash');
  if (verbs && special && !(fam === 'blasters' && !(rec.clip > 0))) add(fam === 'blades' || fam === 'shields' || fam === 'polearms' ? 'guard' : 'trick', [TAP], (lo._gearAims?.(rec) || lo._spellAim?.() ? 'Tap: ' : '') + (lo._gearAims?.(rec) || lo._spellAim?.() ? special.toLowerCase() : special), 'special');
  if (can('spin') && can('weaponSpin')) add(melee && !kind ? 'weaponSpin' : 'spin', [['spin']], 'Spin');
  return { combos, singles };
}

export function weaponAttacks(lo) {
  const rec = lo?.activeRec; if (!rec) return null;
  const can = (id) => lo.player?.moveEnabled?.(id) !== false, spin = (r) => r[0] === 'spin' || r[0] === 'weaponSpin', own = rec.attacks || {}, mine = [...(own.combos || []), ...(own.singles || [])];
  const all = readMoves(lo, rec, can), shared = (rows) => rows.filter((r) => (spin(r) || !rec.control) && !mine.some((m) => m[2] === r[2] || m[3] && m[3] === r[3]));
  const singles = shared(all.singles), last = singles.filter(spin);
  return { combos: [...shared(all.combos), ...(own.combos || [])], singles: [...singles.filter((r) => !spin(r)), ...(own.singles || []), ...last] };
}
