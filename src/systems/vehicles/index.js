// W3-01 Vehicles: framework entry (docs/design/mech_vehicles.md section 2).
//   defineVehicle(spec) -> part def (category 'vehicles') + normalised record (getVehicle(id)); spec:
//     { id, label, class, stats:{top, acc, turn, mass, hull, ...class stats}, traits:[...], seat:[x,y,z], water:'sink'|'float'|'ford'|'dive',
//       model:{style, c, a, d, t} (procedural, models.js) or buildMesh(kit, part), weapons:[{projectile, mounts:[[x,y,z]], rate}],
//       was:[legacy ids rebuilt on this record], rail / railShape (rail carts), glide:[surface ids] (sleds), fordDepth, body:{radius, height},
//       camScale, tags, tier, description }
//   Legacy ids listed in `was` keep their own part, mesh and palette entry: systems/mounts.js and systems/flight.js return the class
//   entity from their constructors (registry.migratedFor), so saved levels load unchanged but drive on the class controller.
// Kart kit / AI reuse: createVehicle(id, part, ctx) builds the entity on any part; getClass('kart').step(v, input, env, dt, live) is the
// pure class step; the entity also speaks the race layer's duck-typed kart API (speed, topSpeed, boost, hitReact, freeze, respawnAt,
// aiControl) — see Vehicle.js.
import { registerClass, getClass, allClasses, setVehicleFactory, VEHICLES, MIGRATED, getVehicle, allVehicles, createVehicle, migratedFor } from './registry.js';
import { VehicleEntity } from './Vehicle.js';
import { BUILDERS, railModel } from './models.js';
import kart from './classes/kart.js';
import bike from './classes/bike.js';
import buggy from './classes/buggy.js';
import hover from './classes/hover.js';
import boat from './classes/boat.js';
import sub from './classes/sub.js';
import plane from './classes/plane.js';
import heli from './classes/heli.js';
import glider from './classes/glider.js';
import tank from './classes/tank.js';
import mech from './classes/mech.js';
import rail from './classes/rail.js';
import sled from './classes/sled.js';
import airship from './classes/airship.js';
import rocket from './classes/rocket.js';
import { rideBodyFields } from '../../play/bouncy.js';

export const CLASS_ORDER = [kart, bike, buggy, hover, boat, sub, plane, heli, glider, tank, mech, rail, sled, airship, rocket];
for (const c of CLASS_ORDER) registerClass(c);
rail.buildRails = (kit, part, rec) => railModel(kit, {}, part, rec).getObjectByName('rails');
setVehicleFactory((rec, part, ctx, extra) => new VehicleEntity(part, ctx, rec, extra || {}));

export { getClass, allClasses, getVehicle, allVehicles, createVehicle, migratedFor, VehicleEntity };

// one-line "how it drives" per class (editor tooltips, palette descriptions)
export const CLASS_BLURB = {
  kart: 'Drift kart: hop and hold Jump while steering to drift; mini-turbos on release',
  bike: 'Bike: lean to steer, wheelie with Crouch + throttle, hop with Jump',
  buggy: 'Buggy: four sprung wheels, handbrake (Crouch) swings the tail, rolls over on steep sides',
  hover: 'Hover: floats over ground and water, keeps drifting after you turn; hold Aim to strafe',
  boat: 'Boat: floats, planes at speed, rudder needs speed; beaches on land',
  sub: 'Submarine: Jump / Crouch = ballast up / down; Attack pings sonar; watch the crush depth',
  plane: 'Plane: Jump / Crouch = throttle, stick = pitch and roll; below stall speed the nose drops',
  heli: 'Helicopter: Jump / Crouch = collective; tilt accelerates, so tilt back to stop',
  glider: 'Glider: no engine; dive for speed, find thermals and ridge lift to climb',
  tank: 'Tank: tracks pivot on the spot; the turret follows the camera; Attack fires',
  mech: 'Walker: legs follow the stick, torso follows the camera; Jump = jets',
  rail: 'Rail cart: rides its rail; throttle pumps, back brakes, lean into curves or derail',
  sled: 'Sled / board: gravity powered; tuck (Crouch) downhill, carve clean turns to keep speed',
  airship: 'Airship: Jump = burner, Crouch = vent; steer by changing height into other wind layers',
  rocket: 'Rocket: huge thrust on a finite burn; coast when dry, refuel on the ground',
};
const TRAIT_TIP = {
  blaze: 'mini-turbos charge 15% faster', kite: 'unfolds a kite on any jump (hold Jump to float)', bumper: 'no drift: elastic bumps and spin turns', floats: 'floats on water',
  treats: 'Attack drops treats for followers', kick: 'kick-push scooter', preload: 'crouch before a bump for a big preload jump', hopper: 'big hops',
  cruiser: 'endless wheelies', spin: 'spins on the spot', tall: 'rolls over 1 m bumps; brake hard and you go over the bars', soak: 'long-travel suspension soaks huge drops',
  crush: 'crushes small enemies and breakables; Special toggles rear steer', rally: 'handbrake drifts on any surface', rocker: 'six-wheel rover climbs steps and steep slopes',
  boiler: 'boiler pressure: Attack stokes it', sweeper: 'sweeps props aside', airbrake: 'air-brake drift (Crouch)', skis: 'full grip on snow, none on rock',
  sail: 'sail: speed from the wind angle', maglev: 'mag-lev: sticks to metal', saucer: 'hover height up to 6 m; tractor beam (Attack)', wakejump: 'jumps wakes and porpoises under low obstacles',
  oars: 'row on the beat (alternate Jump taps) for long strokes', shallows: 'crosses shallows, mud and short land strips', steamer: 'big, slow paddle steamer',
  deep: 'deepest crush depth, big lamp', pipes: 'tiny: fits pipes; shallow only', claw: 'grab arm (Attack) carries props', exposed: 'you hang on outside: air still drains',
  moonpool: 'moon-pool hatch: get out under water', pulse: 'moves in jet pulses; ink cloud', stol: 'short take-off, forgiving stall', afterburner: 'afterburner (Special)',
  missiles: 'missiles on Aim', smoke: 'smoke trail on Aim (draw in the sky)', dropbay: 'drop bay: Attack drops a supply crate', assist: 'hover-hold assist on',
  winch: 'winch: Attack hooks and lifts props', standon: 'you stand on it', chingun: 'chin gun follows the camera', dart: 'dart-and-stop: instant dashes',
  pedal: 'pedal power: tap Jump in rhythm', autogyro: 'autogyro: needs forward speed', skim: 'skims waves for lift', brolly: 'parasol: rides updrafts straight up',
  wingsuit: 'wingsuit: fast, steep; Attack opens a parachute', tether: 'kite on a tether: swing in arcs, Jump / Crouch reel', paper: 'best glide; any hit folds it',
  beam: 'sustained beam (heats up)', scout: 'rapid pea shots; can hop', mortar: 'mortar: brace (stop) to lob shells at the marker', douser: 'water cannon: pushes and douses',
  dozer: 'blade pushes rows of props', fort: 'mobile checkpoint', fist: 'rocket fist (Attack) breaks walls', forklift: 'forklift arms carry a crate', giant: 'giant: wades water, stomps',
  sideways: 'fast only sideways; hold Crouch under water to walk the sea floor', sprinter: 'sprint, long jump (Special) and chin gun', spider: 'six legs',
  rocket: 'countdown launch, flings you at the rail end', pump: 'pump on the beat (Jump)', coaster: 'loops; hands-up bonus', hang: 'hangs under the rail', ram: 'rams enemies; brake sparks', loco: 'heavy locomotive',
  crew: 'carries a crew; hard to brake', banked: 'rides banked walls; push start', carve: 'carve boosts and tricks', skate: 'push on flat, ollie, grind', surf: 'surfs water and wakes',
  huskies: 'dog team: stamina and morale; Attack calls "mush"', sandbags: 'drop sandbags (Attack) to climb', bubble: 'bounces off walls, pops on sharp things', engines: 'engines give real steering',
  galleon: 'broadside cannons (Attack)', solar: 'solar: powered only in daylight', chair: 'Attack pops a balloon to descend; Special grabs one more', jetpack: 'jetpack burst hover; recharges',
  lander: 'lander: soft landings score', firework: 'one-shot: bail before the bang', sledge: 'ground-only rocket sled; parachute brake', petals: 'air-brake petals',
};

const ID_RE = /^[a-z0-9_]+$/;
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });

export const VEHICLE_EMITS = ['entered', 'exited', 'destroyed', 'landed', 'docked', 'stuntScored'];
export const VEHICLE_ACCEPTS = ['lock', 'unlock', 'refuel', 'repair', 'destroy', 'setDriver', 'honk', 'eject'];

// editor props every drivable shares (stat sliders within +/-30 %, lock + key, fuel, respawn, NPC driver, ...)
function commonProps(rec) {
  const P = {
    ...rideBodyFields(),
    hullPoints:N('Hull',rec.stats.hull??4,1,999,1,'Hits before this machine breaks down'),
    topMul: N('Top speed', 1, 0.5, 2, 0.05, 'Multiplies this machine\'s top speed (0.5 to 2)'),
    accMul: N('Acceleration', 1, 0.5, 2, 0.05, 'Multiplies how fast it gets up to speed'),
    turnMul: N('Handling', 1, 0.5, 2, 0.05, 'Multiplies how sharply it turns'),
    locked: B('Locked', false, 'Locked vehicles need the key item (below) before the hero can get in'),
    key: T('Key item', '', 'Inventory item id that unlocks it (rules: give item)'),
    startOccupied: B('Start in it', false, 'The hero starts the level already riding this'),
    fuel: S('Fuel', ['infinite', 'finite'], 'infinite', 'Finite: it runs dry (refuel with the rule action "refuel" or a Fuel Pad)'),
    respawn: S('When wrecked', ['home', 'never'], 'home', 'Home: it reappears where you placed it 4 s after being wrecked; never: it stays wrecked'),
    driver: S('NPC driver', ['none', 'path', 'patrol', 'chase', 'flee'], 'none', 'An AI drives it: follow a path_track, patrol (back and forth), chase or flee the hero'),
    track: T('Path name', '', 'Name of the path_track the NPC driver follows (path / patrol)'),
    aiSpeed: N('NPC speed', 0.8, 0.2, 1, 0.05, 'Throttle the NPC driver uses'),
    invulnerable: B('Invulnerable', false, 'Never takes hull damage'),
    allowWeapons: B('Weapons', true, 'Off: its guns / verbs are disabled (horn only)'),
  };
  if (rec.class === 'rail') {
    P.railShape = S('Rail shape', ['straight', 'downhill', 'hill', 'bend', 'wiggle', 'loop'], rec.railShape || 'straight', 'Shape of the cart\'s own rail (ignored when Path name is set: then it rides that path_track)');
    P.railLength = N('Rail length', 24, 8, 200, 1, 'Length of its own rail in metres');
    delete P.driver; delete P.aiSpeed; P.track = T('Path name', '', 'Ride a path_track instead of its own rail (rail graphs: hop between parallel paths, branch at ends)');
  }
  if (rec.class === 'heli') P.assist = B('Hover assist', rec.traits.includes('assist'), 'Auto-levels and holds a hover when you let go of the stick');
  return P;
}

function describe(rec, cls) {
  const tr = rec.traits.map((t) => TRAIT_TIP[t]).filter(Boolean);
  return rec.description || `${rec.label}. ${CLASS_BLURB[rec.class] || cls.label}${tr.length ? '. Trait: ' + tr.join('; ') : ''}. Press Interact next to it to get in`;
}

export function defineVehicle(spec) {
  if (!spec || typeof spec.id !== 'string' || !ID_RE.test(spec.id)) { console.error('[defineVehicle] bad id', spec?.id); return null; }
  const cls = getClass(spec.class); if (!cls) { console.error('[defineVehicle] ' + spec.id + ': unknown class ' + spec.class); return null; }
  const st = { ...(cls.defaults || {}), ...(spec.stats || {}) };
  for (const k of Object.keys(st)) if (typeof st[k] !== 'number' || !Number.isFinite(st[k])) delete st[k];
  const rec = {
    ...spec, label: spec.label || spec.id, class: cls.id, stats: st, traits: Array.isArray(spec.traits) ? spec.traits.slice() : [],
    model: spec.model || {}, was: Array.isArray(spec.was) ? spec.was : [], tags: Array.isArray(spec.tags) ? spec.tags : [], tier: num(spec.tier, 1),
  };
  if (VEHICLES.has(rec.id)) console.warn('[defineVehicle] duplicate id ' + rec.id);
  VEHICLES.set(rec.id, rec);
  for (const w of rec.was) MIGRATED.set(w, rec.id);
  const bd = { ...(cls.body || {}), ...(rec.body || {}) }, r = bd.radius ?? 0.9, h = bd.height ?? 1.2;
  const build = typeof spec.buildMesh === 'function' ? (part, kit) => spec.buildMesh(kit, part) : (part, kit) => BUILDERS[cls.id](kit, rec.model, part, rec);
  return {
    id: rec.id, category: 'vehicles', label: rec.label, description: describe(rec, cls), size: rec.size || [r * 2.2, Math.max(h, 1), r * 2.8], scaleMode:rec.class==='rail'?'none':'uniform',scaleLimits:[.5,3],
    tags: [...new Set(['vehicle', 'drivable', cls.id, cls.label.toLowerCase(), ...rec.traits, ...rec.tags, ...(cls.air ? ['flying'] : [])])], tier: rec.tier,
    vehicleClass: cls.id, vehicleId: rec.id, props: commonProps(rec), emits: VEHICLE_EMITS, accepts: VEHICLE_ACCEPTS,
    buildMesh: (part, kit) => { const o = build(part, kit); if (o && !o.userData.seat && rec.seat) o.userData.seat = rec.seat; return o; },
    // spec.entity: a VehicleEntity subclass for a ride with its own verbs (spec.hooks {update(v, dt, inp), hitReact(v, kind) -> true
    // when handled} run on the stock entity too, see Vehicle.js)
    create: (part, ctx) => new (typeof spec.entity === 'function' ? spec.entity : VehicleEntity)(part, ctx, rec),
  };
}
