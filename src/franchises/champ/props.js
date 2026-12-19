// champ balls & sports props (defineProp). Every ball is kickable / carryable / throwable (PLAN2 3a).
// onImpact feeds the Hype meter (long throws; Golden balls ignite).
import * as THREE from 'three';
import { defineProp } from '../../systems/api.js';
import { ballMesh, C } from './models.js';
import { hypeOf } from './hype.js';

const impact = (prop, hit, ctx) => { try { hypeOf(ctx)?.propImpact?.(prop, hit?.speed ?? 0); } catch (e) {} };
const ball = (id, label, type, o) => defineProp({
  id: 'champ_' + id, franchise: 'champ', label, shape: 'ball', carry: 'overhead', kickable: true, tags: ['ball', 'sports', ...(o.tags || [])],
  ...o, onImpact: (p, h, ctx) => { impact(p, h, ctx); o.onImpact?.(p, h, ctx); },
  buildMesh: o.buildMesh || ((kit) => ballMesh(kit, type, o.radius)),
});

export const soccer = ball('soccer_ball', 'Soccer Ball', 'soccer', { radius: 0.35, mass: 0.6, bounce: 0.6, throwSpeed: 15, tier: 0, description: 'Run into it to dribble, dive to power-kick. Score in a Soccer Goal.', tags: ['football', 'futbol'] });
export const basket = ball('basketball', 'Basketball', 'basket', { radius: 0.38, mass: 0.7, bounce: 0.78, throwSpeed: 15, tier: 0, description: 'Bouncy! Carry it and throw it through a Hoop.', tags: ['hoop', 'dunk'] });
export const football = ball('football', 'Football', 'football', { shape: 'oval', radius: 0.32, mass: 0.5, bounce: 0.45, throwSpeed: 20, roll: false, tier: 0, description: 'Long spirals: throw it far, or carry it into an End Zone.', tags: ['gridiron', 'touchdown'] });
export const rugby = ball('rugby_ball', 'Rugby Ball', 'rugby', { shape: 'oval', radius: 0.34, mass: 0.6, bounce: 0.5, throwSpeed: 16, roll: false, tier: 1, description: 'Oval ball for try-scoring dashes into an End Zone.', tags: ['try'] });
export const baseball = ball('baseball', 'Baseball', 'baseball', { radius: 0.16, mass: 0.3, bounce: 0.5, throwSpeed: 24, tier: 0, description: 'Small and fast. Whack it with a Baseball Bat!', tags: ['bat', 'homerun'] });
export const cricket = ball('cricket_ball', 'Cricket Ball', 'cricket', { radius: 0.16, mass: 0.35, bounce: 0.45, throwSpeed: 24, tier: 1, description: 'Hard red ball with a proud seam. Bowl it at the wickets.', tags: ['wicket'] });
export const tennis = ball('tennis_ball', 'Tennis Ball', 'tennis', { radius: 0.15, mass: 0.2, bounce: 0.82, throwSpeed: 22, tier: 0, description: 'Super bouncy fuzz ball. Smash it with a Tennis Racket.', tags: ['racket'] });
export const bowling = ball('bowling_ball', 'Pro Bowling Ball', 'bowling', { radius: 0.3, mass: 5, bounce: 0.1, throwSpeed: 11, carry: 'hand', tier: 0, description: 'Heavy! Roll it down a Bowling Lane into the Pin Rack.', tags: ['pins', 'strike'], hit: { kind: 'blunt', damage: 2 } });
export const golf = ball('golf_ball', 'Golf Ball', 'golf', { radius: 0.1, mass: 0.2, bounce: 0.55, throwSpeed: 18, tier: 0, description: 'Tiny dimpled ball. Putt it into a Golf Hole with a Golf Club.', tags: ['putt', 'hole'] });
export const volley = ball('volleyball', 'Volleyball', 'volley', { radius: 0.34, mass: 0.35, bounce: 0.7, throwSpeed: 16, gravityScale: 0.75, tier: 0, description: 'Floaty! Keep it up over the Volleyball Net.', tags: ['spike', 'net'] });
export const beach = ball('beach_ball', 'Big Beach Ball', 'beach', { radius: 0.5, mass: 0.2, bounce: 0.8, throwSpeed: 12, gravityScale: 0.45, tier: 0, description: 'Big, light and drifty. Bop it around!', tags: ['beach', 'inflatable'] });
export const dodge = ball('dodgeball', 'Dodgeball', 'dodge', { radius: 0.3, mass: 0.4, bounce: 0.6, throwSpeed: 20, tier: 0, description: 'Squishy red foam. Throw it at baddies (they hate that).', tags: ['foam'], hit: { kind: 'ball', damage: 1 } });
export const kick = ball('kickball', 'Kickball', 'kick', { radius: 0.4, mass: 0.4, bounce: 0.7, throwSpeed: 14, tier: 0, description: 'Rubbery playground ball. Kick it into the Bases!', tags: ['playground'] });
export const medicine = ball('medicine_ball', 'Medicine Ball', 'medicine', { radius: 0.36, mass: 6, bounce: 0.05, throwSpeed: 9, carry: 'overhead', tier: 1, description: 'Very heavy: slows you down but flattens anything it lands on.', tags: ['heavy', 'gym'], hit: { kind: 'crush', damage: 3 } });
export const mega = ball('mega_ball', 'Mega Foam Ball', 'mega', { radius: 1.1, mass: 2, bounce: 0.75, throwSpeed: 8, carry: 'none', gravityScale: 0.7, tier: 2, description: 'A giant foam ball to push around (cage-ball style).', tags: ['giant', 'push'], hit: { kind: 'blunt', damage: 1 } });
export const goldenBall = ball('golden_ball', 'Golden Ball', 'golden', { radius: 0.35, mass: 0.6, bounce: 0.7, throwSpeed: 18, tier: 3, description: 'The legendary Golden Ball. Every goal scored with it counts double.', tags: ['gold', 'legend'], hit: { kind: 'star', damage: 3 } });

export const puck = defineProp({
  id: 'champ_hockey_puck', franchise: 'champ', label: 'Hockey Puck', shape: 'box', radius: 0.2, height: 0.12, mass: 0.5, bounce: 0.3, roll: false, throwSpeed: 18, carry: 'hand', tier: 0,
  description: 'Slides along the ice. Slap it into a Hockey Net with the Hockey Stick.', tags: ['hockey', 'ice', 'sports'], onImpact: impact,
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.06; const d = kit.cyl(0.2, 0.2, 0.12, C.black, 20); d.position.y = -0.06; spin.add(d); const s = kit.cyl(0.205, 0.205, 0.03, 0x4a4d58, 20); s.position.y = -0.015; spin.add(s); return kit.group(spin); },
});
export const frisbee = defineProp({
  id: 'champ_frisbee', franchise: 'champ', label: 'Flying Disc', shape: 'box', radius: 0.3, height: 0.1, mass: 0.2, bounce: 0.2, roll: false, throwSpeed: 18, gravityScale: 0.25, carry: 'hand', tier: 0,
  description: 'Floats a long way when thrown. Great for long-throw Hype.', tags: ['disc', 'sports'], onImpact: impact,
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.05; const d = kit.cyl(0.3, 0.27, 0.08, C.track, 24); d.position.y = -0.05; spin.add(d); const r = kit.cyl(0.18, 0.18, 0.02, C.chalk, 20); r.position.y = 0.03; spin.add(r); return kit.group(spin); },
});
export const shuttle = defineProp({
  id: 'champ_shuttlecock', franchise: 'champ', label: 'Shuttlecock', shape: 'ball', radius: 0.15, mass: 0.2, bounce: 0.15, throwSpeed: 16, gravityScale: 0.35, roll: false, carry: 'hand', tier: 1,
  description: 'Feathery birdie that drifts down slowly.', tags: ['badminton', 'birdie', 'sports'], onImpact: impact,
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.15; const c = kit.sphere(0.07, C.chalk); c.position.y = -0.15; spin.add(c); const s = kit.cone(0.15, 0.22, C.net, 10); s.rotation.x = Math.PI; s.position.y = 0.14; spin.add(s); return kit.group(spin); },
});
export const curling = defineProp({
  id: 'champ_curling_stone', franchise: 'champ', label: 'Curling Stone', shape: 'box', radius: 0.35, height: 0.32, mass: 6, bounce: 0.1, roll: false, throwSpeed: 9, carry: 'hand', tier: 1,
  description: 'Heavy granite stone: slide it down the ice to the house.', tags: ['ice', 'sports'], onImpact: impact, hit: { kind: 'blunt', damage: 2 },
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.16; const b = kit.roundedBox(0.66, 0.26, 0.66, 0.12, 0x8d93a0); b.position.y = -0.16; spin.add(b); const band = kit.cyl(0.33, 0.33, 0.06, C.track, 20); band.position.y = -0.06; spin.add(band); const h = kit.box(0.1, 0.14, 0.36, C.yellow); h.position.set(0, 0.1, 0); spin.add(h); return kit.group(spin); },
});
export const pin = defineProp({
  id: 'champ_bowling_pin', franchise: 'champ', label: 'Bowling Pin', shape: 'oval', radius: 0.16, height: 0.7, mass: 0.6, bounce: 0.2, roll: false, throwSpeed: 12, carry: 'hand', tier: 0,
  description: 'Knock it over! The Pin Rack counts pins that fall.', tags: ['bowling', 'pins', 'sports'], onImpact: impact, hit: { kind: 'blunt', damage: 1 },
  buildMesh: (kit) => {
    const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.05; // pivot near the base so a knocked pin tips over
    const lower = kit.blob(0.16, C.chalk, undefined, 1, 1.4, 1); lower.position.y = -0.05; spin.add(lower);
    const neck = kit.cyl(0.07, 0.1, 0.18, C.chalk, 12); neck.position.y = 0.36; spin.add(neck);
    const head = kit.sphere(0.09, C.chalk); head.position.y = 0.5; spin.add(head);
    for (const y of [0.4, 0.46]) { const s = kit.cyl(0.078, 0.078, 0.025, C.track, 12); s.position.y = y; spin.add(s); }
    return kit.group(spin);
  },
});
export const cone = defineProp({
  id: 'champ_training_cone', franchise: 'champ', label: 'Training Cone', shape: 'box', radius: 0.25, height: 0.5, mass: 0.3, bounce: 0.2, roll: false, carry: 'hand', tier: 0,
  description: 'Orange cone for dribbling drills. Knock it, carry it, stack it.', tags: ['drill', 'sports'], category: 'sports',
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.25; const b = kit.box(0.5, 0.05, 0.5, C.orange); b.position.y = -0.25; spin.add(b); const c = kit.cone(0.2, 0.45, C.orange, 14); c.position.y = -0.2; spin.add(c); const s = kit.cyl(0.11, 0.14, 0.08, C.chalk, 14); s.position.y = -0.02; spin.add(s); return kit.group(spin); },
});
export const shotput = defineProp({
  id: 'champ_shot_put', franchise: 'champ', label: 'Shot Put', shape: 'ball', radius: 0.2, mass: 7, bounce: 0.02, throwSpeed: 10, carry: 'hand', tier: 1,
  description: 'Iron ball for the shot-put circle. Thuds and stays put.', tags: ['athletics', 'heavy', 'sports'], onImpact: impact, hit: { kind: 'crush', damage: 2 },
  buildMesh: (kit) => ballMesh(kit, 'shot', 0.2),
});
export const PROPS = [soccer, basket, football, rugby, baseball, cricket, tennis, bowling, golf, volley, beach, dodge, kick, medicine, mega, goldenBall, puck, frisbee, shuttle, curling, pin, cone, shotput];
