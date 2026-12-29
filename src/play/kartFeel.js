// How the new kart drives, in numbers. One table for every surface; the sliders of the test page change it while driving.
// It lives in play, not in the kart kit, because the controls and the camera read it before the kit is loaded.
// Speeds are metres a second, turning rates radians a second, times seconds. Changing a number here changes every kart.
export const USUAL = {
  accel: 1.05,       // push at a standstill, in top speeds a second
  turnCost: 0.09,    // share of top speed lost in a full-lock turn without a drift
  react: 0.07,       // how long the wheels take to follow the stick
  turn: 1.08,        // how fast the nose turns at top speed
  slowTurn: 0.5,     // how much faster it turns when slow
  grip: 9,           // how quickly the kart's path follows its nose
  driftGrip: 4.2,    // the same in a drift: lower slides wider
  drift: 0.62,       // turning in a drift when not steering into it at all (w, 27 December 2026: markedly gentler)
  driftIn: 0.83,     // added by steering right into it (w, 26 December 2026: a little variable, from gentle to tight)
  driftOut: 0.4,     // taken off by steering away from it: nearly straight on, still sliding and still building sparks
  // rails, walls, wings (kits/kart/drive/flow.js)
  railReach: 1.35,   // how far beside a rail he may land and still be on it
  railSpeed: 1.08,   // of top speed, along a rail
  railLeap: 7.5, railJump: 9.5, // jumping off to a side: how fast to the side, and up
  grind1: 0.45, grind2: 1.1, grind3: 2, // seconds on a rail to red, blue and violet
  wallDraw: 5,       // steering towards a wall this near in the air carries him over to it
  wallPull: 8,       // how fast (m/s)
  wallReach: 1.5,    // how near a wall must be to take him
  wallTime: 3,       // the longest he can stay on one
  wallFall: 2,       // how fast he sinks on it, more the longer he is there
  wallClimb: 4.5,    // how fast steering into it climbs, and away from it goes down
  wallLeap: 10, wallJump: 10, // leaping off: away from it, and up
  wall1: 0.3, wall2: 0.8, wall3: 1.6, // seconds on a wall to red, blue and violet
  jump1: 0.3, jump2: 1, jump3: 1.9, // the charged jump: seconds to red, blue and violet, once it is clear that he is not drifting
  jumpSlow: 0.24, jumpBoost: 0.15, jumpTime: 0.35, // charging one slows him by this share, and landing pays only this much speed for this long at the second level, twice as long at the third: it is for reaching walls and rails, never faster than driving on or drifting (w, 28 December 2026)
  jumpUp: 10.5, jumpSide: 6, // how fast up, and to the side he steers
  glideStart: 1.1,   // the speed every panel throws him at, in top speeds
  glideTurn: 0.85,   // how fast the wings turn, leaning all the way: less than on the road
  glideGuide: 0.4, glideReach: 14, // how fast the road draws him in while he does not steer, and how far beside it that still works
  glideTrick: 0.35,  // extra speed for a trick at the panel, paid at once
  glideSink: 1.8,    // how fast they come down, nose level
  glideLift: 1.6, glideDrag: 3.2, glideDive: 7, // floating: how much less it sinks and what it costs; diving: how much faster it falls
  pipeUp: 9, pipeLift: 0.75, // flying off a half-pipe's lip: how fast up, and how much of the climb adds to it
  pipeFall: 34,      // how strongly it is pulled back down, going fast; near the top of its flight about half, so it hangs there a moment
  pipeLeast: 2.5,    // climbing slower than this it stays on the lip and rides along it
  pipeTurn: 1.7,     // how much quicker it turns up a wall he steers at
  pipeTrick: 0.38, pipeTrickT: 1.5, // the boost a trick there pays
  trickTime: 0.4,    // how long the kart takes over a trick, wherever it is
  hop: 0.16,         // the little hop as a drift starts
  hopHeight: 0.28,
  charge: 1,         // how fast sparks build
  tier1: 1.1, tier2: 2.3, tier3: 3.8, // seconds of steering in to red, blue and violet
  boost1: 0.2, boost2: 0.27, boost3: 0.33, // extra speed
  time1: 0.6, time2: 1.1, time3: 1.7,
  boostPush: 45,     // how hard a boost pushes
  offroad: 1.6,      // how strongly rough ground slows (1: as each surface says)
  slope: 0.3,        // how much of gravity a hill puts on the kart
  mouse: 1,          // how far the kart turns for a movement of the mouse
  wheel: 0,          // 0: the mouse points where to go · 1: it holds a wheel, which stays where it is put
  keys: 0.25,        // seconds for the arrow keys to reach full steering: a tap is a small correction
  camDistance: 5.4, camHeight: 2.5, camLag: 7.5, camDrift: 0.3, camFov: 60, camFovSpeed: 9,
};
export const FEEL = { ...USUAL };
export const SPARKS = [0xffffff, 0xff4438, 0x3d9dff, 0xb558ff];
export const MIN_DRIFT = 8, BRAKE = 30, COAST = 5, BACK = 7;
// what the test page offers as sliders: [name, words, least, most, step]
export const SLIDERS = [
  ['mouse', 'Mouse: steering', 0.3, 3, 0.05], ['keys', 'Arrow keys: time to full steering', 0, 0.6, 0.05],
  ['accel', 'Acceleration', 0.4, 2, 0.05], ['turn', 'Turning', 0.6, 1.8, 0.02], ['turnCost', 'Speed lost turning', 0, 0.3, 0.01], ['grip', 'Grip', 3, 20, 0.5],
  ['drift', 'Drift, not pointed anywhere', 0.3, 1.6, 0.02], ['driftIn', 'Tighter by pointing into it', 0, 1.4, 0.02], ['driftOut', 'Wider by pointing away', 0, 0.8, 0.02], ['driftGrip', 'Drift grip', 1.5, 9, 0.1],
  ['charge', 'Spark speed', 0.5, 2, 0.05], ['boostPush', 'Boost kick', 15, 90, 1], ['offroad', 'Slowing on grass', 0, 2.4, 0.1], ['slope', 'Hills slow it', 0, 1, 0.05],
  ['railSpeed', 'Speed on a rail', 0.9, 1.4, 0.02], ['railJump', 'Jump off a rail', 5, 14, 0.5], ['jumpSlow', 'Charged jump: slowed while charging', 0, 0.5, 0.02], ['jumpUp', 'Charged jump: height', 6, 16, 0.5], ['wallTime', 'Longest time on a wall', 0.5, 5, 0.1], ['wallFall', 'Sinking on a wall', 0, 8, 0.2], ['wallJump', 'Leap off a wall', 5, 15, 0.5],
  ['glideTurn', 'Wings: turning', 0.4, 2, 0.05], ['glideGuide', 'Wings: drawn to the road', 0, 1.2, 0.05], ['glideSink', 'Wings: sinking', 1, 6, 0.1], ['glideLift', 'Wings: floating', 0, 6, 0.2], ['glideDive', 'Wings: diving', 3, 16, 0.5],
  ['pipeUp', 'Half-pipe: height of the jump', 0, 16, 0.5], ['pipeFall', 'Half-pipe: pull back down', 15, 60, 1], ['pipeTurn', 'Half-pipe: turning up the wall', 1, 3, 0.1], ['trickTime', 'Length of a trick', 0.2, 0.9, 0.05],
  ['hopHeight', 'Hop height', 0, 0.8, 0.02], ['camDistance', 'Camera distance', 3.5, 9, 0.1], ['camHeight', 'Camera height', 1.4, 4.5, 0.1], ['camLag', 'Camera quickness', 3, 16, 0.5], ['camDrift', 'Camera into the drift', 0, 1, 0.05],
];
