// W5a-SCHOOL. Maker's Trail catalogue (V3_WAVE5 3.1 Wing B): tracks B1..B8, their lessons in order, and the Teach me map.
import B1 from './b1_basics.js';
import B2 from './b2_motion.js';
import B3 from './b3_rules.js';
import B4 from './b4_land.js';
import B5 from './b5_enemies.js';
import B6 from './b6_game.js';
import B7 from './b7_kits.js';
import B8 from './b8_tours.js';

export const LESSONS = [...B1, ...B2, ...B3, ...B4, ...B5, ...B6, ...B7, ...B8];
const BY = new Map(LESSONS.map((L) => [L.id, L]));
// sticker: finishing every lesson of the track awards it; all sticker tracks together award the Maker Diploma
export const TRACKS = [
  ['B1', 'Basics', '#4d8dff'], ['B2', 'Motion', '#16a99c'], ['B3', 'Rules', '#ff5d73'], ['B4', 'Land and Water', '#3fae35'],
  ['B5', 'Enemies and Camera', '#ff8a2a'], ['B6', 'Make a Game', '#9b6bff'], ['B7', 'Kits', '#e0a300'], ['B8', 'Take It Apart', '#2a3252'],
].map(([id, title, color]) => ({ id, short: id, title, color, sticker: true, lessons: LESSONS.filter((L) => L.track === id).map((L) => L.id) }));
const TR = new Map(TRACKS.map((t) => [t.id, t]));
export const lessonById = (id) => BY.get(id) || null;
export const trackOf = (id) => TR.get(BY.get(id)?.track) || null;

// "Teach me": a tool id, command id, panel id or Help-sheet row label -> the lesson that teaches it
const TEACH = [
  [/^(select|box select|select all|group|ungroup|lock|hide|isolate|show all|outliner|layers?)\b/i, 'b1-select-pro'],
  [/^(place|paint|line brush|path|scatter|erase|start|goal)\b/i, 'b1-first-level'],
  [/^(move|turn|rotate|size|scale|duplicate|undo|redo|nudge|raise|lower|snap|grid|mirror)\b/i, 'b1-move-turn-size'],
  [/^(find|search|palette|favou?rite|what is this|toy sets?)\b/i, 'b1-find-anything'],
  [/^(play|test|preview|test here|play from)\b/i, 'b1-test-fast'],
  [/^(motion|make it move|path track|shared track)\b/i, 'b2-make-it-move'],
  [/^(bob|orbit|stagger|spin)\b/i, 'b2-coins-dance'],
  [/^(wire|rules?|collect)\b/i, 'b3-collect-reveal'],
  [/^(switch|signal|door)\b/i, 'b3-switches-doors'],
  [/^(counter|timer|vars?|hud)\b/i, 'b3-counters-timers'],
  [/^(trigger|zone|story|say|caption)\b/i, 'b3-story-beat'],
  [/^(terrain|land|shape|style)\b/i, 'b4-shapes-styles'],
  [/^(draw land|pull|push)\b/i, 'b4-draw-pull'],
  [/^(sculpt|ribbon|hill)\b/i, 'b4-sculpt-ribbon'],
  [/^(water|pool|blob|current|tide)\b/i, 'b4-water'],
  [/^(volume)\b/i, 'b3-story-beat'],
  [/^(behaviou?r|pace|patrol|parade|enemy)\b/i, 'b5-patterns'],
  [/^(fence|territory|camp)\b/i, 'b5-fences'],
  [/^(camera|shot|look through)\b/i, 'b5-camera-rooms'],
  [/^(game|make this a game|game board)\b/i, 'b6-level-to-game'],
  [/^(dialogue|cutscene|talk)\b/i, 'b6-talk-cutscenes'],
  [/^(share|export|import|code)\b/i, 'b6-share'],
];
const TOOL_LESSON = { select: 'b1-select-pro', place: 'b1-first-level', paint: 'b1-first-level', path: 'b1-first-level', scatter: 'b1-find-anything', erase: 'b1-move-turn-size',
  motion: 'b2-make-it-move', wire: 'b3-collect-reveal', terrain: 'b4-draw-pull', water: 'b4-water', volume: 'b3-story-beat', game: 'b6-level-to-game',
  rules: 'b3-collect-reveal', behaviour: 'b5-patterns', camera: 'b5-camera-rooms', outliner: 'b1-select-pro', dialogue: 'b6-talk-cutscenes', cutscene: 'b6-talk-cutscenes' };
export function lessonFor(topic) {
  if (!topic) return null; const t = String(topic).trim();
  if (TOOL_LESSON[t] && BY.has(TOOL_LESSON[t])) return TOOL_LESSON[t];
  if (BY.has(t)) return t;
  const k = t.replace(/^(tool|panel|cmd|school)[.:]/, '').replace(/[._]/g, ' ');
  if (TOOL_LESSON[k] && BY.has(TOOL_LESSON[k])) return TOOL_LESSON[k];
  for (const [re, id] of TEACH) if (re.test(k) && BY.has(id)) return id;
  return null;
}
