// champ Wave 4 showcases (built lazily):
//   qualifierHeat()    "Qualifier Heat 7": a TIGHT linear course run by the champ clockwork foes: race the Photo-Finish Sprinter down the
//                      hurdle lane, slip under the Free-Kick Wall, hop the Rally Serve-Bot's balls over a pit (or bank air jumps with an
//                      Energy Gel), stomp the Pin Pack and the Relay baton carrier for Hype, pass the Hype Turnstile, ride the Crowd
//                      Wave up to the lifting deck, take the Barbell Titan's bar up a storey, vault the gap off the Vault Horse, dodge
//                      the Hammer Spinner (its thrown hammer is a step), get shoved by the Scrum Pack, catch the Shuttle Rally over the
//                      moat and ride the Mascot Balloon up to the podium star.
//   olympiadVillage()  "Olympiad Village": an ability-gated EXPLORATION hub on the quest kit (map rooms, save lantern, map lectern):
//                      Pole-Vaulter Kit at the Velodrome -> High Bar -> Locker Key on the high stand -> Locker Door (medal 1);
//                      Goalkeeper Gloves in the Dugout -> Shot Alley of ball machines -> the Unbeaten Mascot -> Season Pass -> Members'
//                      Gate (medal 2); the Hype Turnstile behind the plaza (come back with the crowd behind you: medal 3) ->
//                      Hall of Fame (3 medals) -> Maestro Riposte -> star. Townsfolk with dialogue trees.
//   championsLeague()  "The Champions' Cup": the SIGNATURE GENRE level: a sports league with a bracket (mode kit card: 3 wins, 2 lives).
//                      Bracket Board in the concourse; the Quarter-final at the Air Puck table, the Semi-final on the Spot Kick pitch
//                      behind a Bracket Gate (1 win), the Final on the Stone Slide sheet behind another (2 wins). Practice courts too.
//   (championsCircuit() in kart.js is the stadium kart track.)
import { DIALOGUES, CHAMP_RPG } from './town.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
function builder(prefix) {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: prefix + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  // ground block (ground_slab is 8 x 1 x 8, origin at its base) spanning x0..x1, z0..z1 with its TOP at y = top, h metres thick
  const slab = (x0, x1, z0, z1, top = 1, h = 1) => add('ground_slab', [(x0 + x1) / 2, top - h, (z0 + z1) / 2], { scale: [r3((x1 - x0) / 8), h, r3((z1 - z0) / 8)] });
  const sign = (x, y, z, text, yaw = 0) => add('signpost', [x, y, z], { yaw, props: { text } });
  return { P, add, slab, sign };
}

// ================================================================== Qualifier Heat 7 (runs toward +Z)
export function qualifierHeat() {
  const { P, add, slab, sign } = builder('qh');
  const G = 1, U = 5.6; // ground top, upper deck top
  // 1. sprint lane (z -6..34): race the Photo-Finish Sprinter to the tape; hurdles; the Free-Kick Wall at the end
  slab(-8, 8, -6, 34, G);
  add('start', [-2, G, -3]);
  sign(-5, G, -2, 'Qualifier Heat 7! Every foe here runs like clockwork: watch one cycle, then go. Beat the sprinter to the tape for a Hype bonus.');
  add('champ_photo_sprinter', [2, G, 0], { props: { length: 28, speed: 7.2, laneWidth: 8 } });
  for (const z of [9, 15, 21]) add('champ_hurdle', [-2, G, z]);
  add('champ_free_kick_wall', [0, G, 29], { props: { count: 4, react: 0.25, jumpHeight: 1.9, range: 9, tire: 3 } });
  add('champ_bleachers', [-11, G - 1, 14], { yaw: 90 });
  add('champ_energy_gel', [5, G, 31]);
  // 2. the serve pit (z 34..46): the Rally Serve-Bot's foam balls are the stepping stones
  add('champ_rally_serve_bot', [0, G, 32.5], { props: { pattern: 'xxx.', every: 0.9, range: 14, flight: 2.6, apex: 2.4 } });
  sign(5.5, G, 30, 'The serve-bot\'s balls are springy: hop across on the volley. (Or run to bank air jumps with the gel.)');
  // 3. pins and relay (z 46..80)
  slab(-8, 8, 46, 80, G);
  add('checkpoint', [0, G, 48]);
  add('champ_pin_pack', [-4, G, 56], { yaw: 90, props: { step: 1.2, steps: 6, beat: 0.6 } });
  add('champ_relay_four', [0, G, 66], { props: { shape: 'loop', width: 10, depth: 8, speed: 4 } });
  add('champ_heckler', [7, G, 60]); add('champ_heckler', [-7, G, 72]);
  add('champ_chalk_pouch', [-6, G, 50]);
  add('champ_hype_turnstile', [0, G, 78.5], { props: { stars: 1 } });
  add('champ_field_fence', [-5, G, 78.5]); add('champ_field_fence', [5, G, 78.5]);
  sign(4, G, 75, 'Members only: the turnstile turns for 1 Hype star. Stomp the pins and the baton carrier to earn it.');
  // 4. the wave and the lifting deck (z 80..104): the Crowd Wave climbs to a 2.6 m stand; the Barbell Titan lifts you to the deck
  slab(-8, 8, 80, 104, G);
  add('champ_crowd_wave', [0, G, 85], { props: { count: 8, spacing: 1.2, rise: 1.1, waveSpeed: 4 } });
  slab(-8, 8, 87, 104, 2.6, 1.6);
  add('champ_barbell_titan', [0, 2.6, 96], { props: { liftTime: 2.4, hold: 2.5, rest: 2, height: 3.6 } });
  slab(-8, 8, 100, 122, U, 4.6);
  sign(-5, 2.6, 90, 'Ride the bar up while it is overhead. Step off before the slam!');
  // 5. the vault (z 100..122 deck, gap 122..132): run the deck, hit the springboard at full speed
  add('checkpoint', [5, U, 103]);
  add('champ_vault_horse', [0, U, 116]);
  add('champ_stopwatch', [-5, U, 108]);
  // 6. hammer and scrum (z 132..170, deck top U)
  slab(-8, 8, 132, 170, U, 4.6);
  add('champ_hammer_spinner', [-3, U, 142], { props: { reach: 3.2, spins: 3, spinRate: 1.1, distance: 8, stay: 3 } });
  add('champ_scrum_pack', [0, U, 152], { props: { range: 12, speed: 1.2, pause: 1.5, force: 7 } });
  add('champ_yellow_card', [5, U, 136]);
  add('checkpoint', [5, U, 166]);
  // 7. the moat (z 170..186): the Shuttle Rally ferries you over on its shuttlecock
  add('champ_shuttle_rally', [0, U, 168], { props: { distance: 18, apex: 5, flight: 2.6, hold: 1.2 } });
  slab(-8, 8, 184, 212, U, 4.6);
  // 8. podium: the Mascot Balloon lifts you to the star
  add('champ_mascot_balloon', [0, U, 196], { props: { shape: 'line', length: 8, speed: 1.5, altitude: 4, drop: 3, lowTime: 3 } });
  slab(-4, 4, 204, 212, U + 5, 5);
  add('champ_podium', [0, U + 5, 208]);
  add('goal_star', [0, U + 7.5, 208]);
  for (const [x, z] of [[-10, 40], [10, 40], [-10, 126], [10, 126], [-10, 178], [10, 178]]) add('champ_floodlight_mast', [x, -2, z], { yaw: x > 0 ? -90 : 90 });
  return {
    version: 1, name: "Champions' Playground: Qualifier Heat 7", franchise: 'champ',
    settings: { sky: 'day', killY: -14, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Run Qualifier Heat 7 and take the podium star' }], objectiveMode: 'all' },
    parts: P,
  };
}

// ================================================================== Olympiad Village (open hub, quest kit)
export function olympiadVillage() {
  const { P, add, slab, sign } = builder('ov');
  const room = (x, y, z, w, h, d, name, area, extra = {}) => add('mv_room', [x, y, z], { scale: [r3(w / 16), r3(h / 8), r3(d / 16)], props: { name, area, ...extra } });
  const G = 1;
  // ---- PLAZA (hub, 0,0)
  slab(-24, 24, -24, 24, G);
  add('start', [0, G, -16]);
  sign(-3, G, -14, 'Olympiad Village. Three Village Medals open the Hall of Fame (north). The Velodrome is east, the Dugout west.');
  add('mv_save_station', [6, G, -14], { props: { style: 'champ', name: 'Team Bench' } });
  add('mv_map_station', [-7, G, -12], { props: { area: 'all' } });
  add('champ_trophy_statue', [0, G, 0]);
  add('npc_champ_marshal', [4, G, -6], { yaw: 180, props: { name: 'Marshal Tibbet', dialogue: 'tibbet_talk', wander: 1 } });
  add('npc_champ_twins', [-8, G, 4], { yaw: 90, props: { name: 'Pom & Pip', dialogue: 'twins_talk', wander: 2 } });
  add('npc_champ_bench', [14, G, -4], { yaw: -90, props: { name: 'Bench Crewe', dialogue: 'bench_talk', wander: 1 } });
  add('npc_champ_lindqvist', [-14, G, -8], { yaw: 90, props: { name: 'Dr. Lindqvist', dialogue: 'lindqvist_talk', wander: 1 } });
  add('champ_snack_stand', [12, G, 10], { yaw: -90 }); add('champ_lockers', [-12, G, 12], { yaw: 90 });
  for (const [x, z] of [[-20, -20], [20, -20], [-20, 18], [20, 18]]) add('champ_floodlight_mast', [x, G, z], { yaw: x > 0 ? -90 : 90 });
  // the plaza's own medal: behind the Hype Turnstile (stomp foes, win a slalom: come back with 2 stars)
  add('champ_hype_turnstile', [0, G, 21], { props: { stars: 2 } });
  add('champ_field_fence', [-5, G, 21]); add('champ_field_fence', [5, G, 21]);
  slab(-6, 6, 24, 32, G); add('mv_champ_village_medal', [0, G, 28], { props: { area: 'village' } });
  add('champ_slalom_course', [-18, G, -22], { props: { gates: 4, spacing: 8, sway: 3, time: 12 } });
  add('champ_pin_pack', [10, G, 2], { props: { steps: 4 } }); add('champ_relay_four', [-6, G, 8], { props: { shape: 'circle', radius: 5, speed: 3.5 } });
  room(0, G, 0, 48, 12, 48, 'Village Plaza', 'village');
  // ---- VELODROME (east, 48,0): the Pole-Vaulter Kit; the High Bar guards the stand with the Locker Key
  slab(24, 72, -16, 16, G);
  add('mv_champ_vault_shrine', [34, G, 0]);
  add('champ_suit_vaulter', [30, G, 6]);
  add('champ_velodrome_bank', [64, G, -6], { yaw: 0 }); add('champ_velodrome_bank', [64, G, 6], { yaw: 0 });
  sign(36, G, -4, 'The Pole-Vaulter needs a run-up: sprint the straight, then {action}.', -90);
  slab(52, 72, -16, -8, G + 7, 7); // the high stand: 7 m up, only a vault reaches it
  add('mv_champ_high_bar', [56, G, -7.5], { props: { width: 6, height: 5 } });
  add('mv_champ_locker_key', [62, G + 7, -12]);
  add('champ_photo_sprinter', [40, G, -12], { yaw: 90, props: { length: 24, speed: 7 } });
  room(48, G, 0, 48, 14, 32, 'Velodrome', 'village');
  // ---- LOCKER ROOM (south-east): the Locker Door hides medal 2... the first medal
  slab(24, 40, -36, -16, G);
  add('mv_champ_locker_door', [32, G, -17], { props: { width: 2.4, height: 3.4 } });
  add('champ_lockers', [28, G, -30], { yaw: 90 }); add('mv_champ_village_medal', [34, G, -30], { props: { area: 'village' } });
  room(32, G, -26, 16, 8, 20, 'Locker Room', 'village', { needs: 'item:locker_key' });
  // ---- DUGOUT & SHOT ALLEY (west, -48,0): Goalkeeper Gloves; the alley of ball machines leads to the Unbeaten Mascot and the pass
  slab(-72, -24, -16, 16, G);
  add('champ_dugout', [-32, G, 8], { yaw: 180 });
  add('mv_champ_keeper_shrine', [-32, G, 4]);
  add('mv_champ_shot_alley', [-40, G, 0], { yaw: 90, props: { width: 4, height: 4 } });
  sign(-36, G, -4, 'Shot Alley: set your feet (hold {action}) and catch what they throw.', 90);
  for (const z of [-5, 5]) add('champ_pitching_machine', [-50, G, z], { yaw: z > 0 ? 180 : 0 });
  add('champ_rally_serve_bot', [-58, G, -8], { props: { pattern: 'x.x.', every: 1, range: 10 } });
  add('champ_unbeaten_mascot', [-62, G, 0], { yaw: 90 });
  add('mv_champ_season_pass', [-68, G, 0]);
  room(-48, G, 0, 48, 12, 32, 'Dugout & Shot Alley', 'village');
  // ---- MEMBERS' ENCLOSURE (south-west): Members' Gate -> medal
  slab(-40, -24, -36, -16, G);
  add('mv_champ_members_gate', [-32, G, -17], { props: { width: 4, height: 4.5 } });
  add('champ_grandstand', [-32, G, -32]); add('mv_champ_village_medal', [-36, G + 3.6, -34.5], { props: { area: 'village' } });
  room(-32, G, -26, 16, 10, 20, 'Members\' Enclosure', 'village', { needs: 'item:season_pass' });
  // ---- HALL OF FAME (north): 3 medals -> Maestro Riposte -> star
  slab(-16, 16, 32, 72, G);
  add('mv_champ_hall_of_fame', [0, G, 33], { props: { width: 4, height: 5 } });
  add('champ_field_fence', [-10, G, 33]); add('champ_field_fence', [10, G, 33]); add('champ_field_fence', [-5, G, 33], { scale: [0.3, 1, 1] }); add('champ_field_fence', [5, G, 33], { scale: [0.3, 1, 1] });
  add('champ_maestro_riposte', [0, G, 54], { yaw: 180 });
  add('champ_podium', [0, G, 66]); add('goal_star', [0, G + 3.5, 66]);
  add('npc_champ_rollo', [10, G, 40], { yaw: -90, props: { name: 'Rollo Vox', dialogue: 'rollo_talk', wander: 1 } });
  add('champ_press_box', [12, G, 60], { yaw: -90 });
  room(0, G, 52, 32, 16, 40, 'Hall of Fame', 'hall', { needs: 'shards:village:3' });
  return {
    version: 1, name: "Champions' Playground: Olympiad Village", franchise: 'champ',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Find three Village Medals, open the Hall of Fame and beat Maestro Riposte' }], objectiveMode: 'all' },
    ext: { v: 3, quest: { start: 'all', abilities: [], energy: 3, map: true, areaNames: { village: 'Olympiad Village', hall: 'Hall of Fame' } }, dialogues: DIALOGUES },
    parts: P,
  };
}

// ================================================================== The Champions' Cup (signature genre: league + bracket)
export function championsLeague() {
  const { P, add, slab, sign } = builder('cl');
  const G = 1;
  // concourse (z -20..12) with the Bracket Board
  slab(-30, 30, -24, 12, G);
  add('start', [0, G, -16]);
  add('champ_league_board', [0, G, -4], { yaw: 180, props: { cup: 'club', seed: 7 } });
  sign(-4, G, -12, 'The Champions\' Cup: three rounds, three sports, one rival each. Win 3 matches; lose twice and you are out. Read the Bracket Board, then head to the lit arena.');
  add('npc_champ_rollo', [6, G, -10], { yaw: -90, props: { name: 'Rollo Vox', dialogue: 'rollo_talk', wander: 1 } });
  add('npc_champ_juno', [-8, G, -8], { yaw: 90, props: { name: 'Juno Splitsecond', dialogue: 'juno_talk', wander: 1 } });
  add('npc_champ_lindqvist', [14, G, 4], { yaw: -90, props: { name: 'Dr. Lindqvist', dialogue: 'lindqvist_talk', wander: 1 } });
  add('champ_snack_stand', [-22, G, -16], { yaw: 90 }); add('champ_trophy_statue', [22, G, -16]);
  for (const [x, z] of [[-28, -22], [28, -22], [-28, 10], [28, 10]]) add('champ_floodlight_mast', [x, G, z], { yaw: x > 0 ? -90 : 90 });
  // QUARTER-FINAL: Air Puck (west, open from the start)
  slab(-46, -30, -16, 8, G);
  add('champ_arena_airpuck', [-38, G, -2], { yaw: 0 });
  add('champ_grandstand', [-38, G, 9], { yaw: 180, scale: [0.8, 1, 1] });
  sign(-34, G, -9, 'Quarter-final: Air Puck. Walk to your end of the table and press {action}.');
  // SEMI-FINAL: Spot Kick (north), behind a Bracket Gate (1 win)
  slab(-12, 12, 12, 46, G);
  add('champ_bracket_gate', [0, G, 13], { props: { wins: 1, channel: 'semi' } });
  add('champ_field_fence', [-8.5, G, 13], { scale: [1.2, 1, 1] }); add('champ_field_fence', [8.5, G, 13], { scale: [1.2, 1, 1] });
  add('champ_arena_spotkick', [0, G, 20], { yaw: 0 });
  add('champ_grandstand', [-11, G, 30], { yaw: 90, scale: [1, 1, 0.8] });
  // FINAL: Stone Slide (east), behind a Bracket Gate (2 wins)
  slab(30, 50, -12, 8, G); slab(36, 46, 8, 36, G);
  add('champ_bracket_gate', [31, G, -2], { yaw: 90, props: { wins: 2, channel: 'final' } });
  add('champ_arena_curling', [41, G, 6], { yaw: 0 });
  add('champ_press_box', [48, G, -8], { yaw: -90 });
  // practice courts (south): practise any sport, any level, plus the Shot Clock challenge
  slab(-20, 20, -48, -24, G);
  add('champ_arena_airpuck', [-10, G, -32], { yaw: 0, props: { tier: 'auto', rival: 'Sparring Partner' } });
  add('champ_shot_clock', [8, G, -28], { props: { seconds: 20 } });
  add('champ_basketball_hoop', [8, G, -38], { props: { channel: 'S' } });
  add('champ_basketball', [6, G + 0.5, -30]); add('champ_goal_frame', [-10, G, -46]);
  sign(2, G, -26, 'Practice courts: play any rival level. Pass under the shot clock and sink a basket before it buzzes.');
  return {
    version: 1, name: "Champions' Playground: The Champions' Cup", franchise: 'champ',
    settings: { sky: 'dusk', killY: -20, timeLimit: 0, gravity: 1 },
    ext: { v: 3, mode: { win: 'score', target: 3, scoreVar: 'Wins', lives: 2, title: "The Champions' Cup", countIn: false }, dialogues: DIALOGUES },
    parts: P,
  };
}
void CHAMP_RPG;
