// volt Wave 4 townsfolk + RPG layer + cards + home. Six townsfolk of Voltage City (defineNPC) with branching Story conversations
// (level.ext.dialogues), the six-quest chain "Lights Out" (level.ext.rpg; each quest requires the one before), volt loot tables
// (registered for every level by the index), six Legendary cards (defineLegendCard) and four signature "Neon Loft" furniture pieces
// that join the home kit's 20-piece Neon Loft set (the home kit already carries the volt fish and bugs).
import { defineNPC } from '../../systems/npc.js';
import { defineLegendCard, defineFurniture } from '../../systems/kitdata.js';
import { C, glowM, ghostM } from './models.js';

const NP = (o) => defineNPC({ franchise: 'volt', ...o, tags: ['volt', 'neon', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_volt_nyx', label: 'Hacker Nyx', height: 1.5, idle: 'tap', voice: { pitch: 1.15, rate: 1.2 }, bark: 'Your firewall is adorable.', tags: ['hacker', 'tech'],
    look: { shape: 'tall', body: C.dark, legs: C.asphalt, sleeves: C.dark, accent: C.cyan, hat: 'hood', hatC: C.dark, hair: C.magenta, extras: ['goggles', 'glow'], prop: 'clipboard', skin: 0xe8c0a0 },
    description: 'Hacker Nyx can talk to any machine in the city. Most of them talk back.', lines: 'Every lock is a puzzle.|The Mainframe is listening.' }),
  NP({ id: 'npc_volt_dash', label: 'Courier Dash', height: 1.45, idle: 'bob', voice: { pitch: 1.25, rate: 1.35 }, bark: 'On your left! Sorry, your right!', tags: ['courier', 'delivery'],
    look: { shape: 'round', body: C.acid, legs: C.asphalt, sleeves: C.acid, accent: C.magenta, hat: 'helmet', hatC: C.magenta, hair: 0x2a1a1a, extras: ['pack', 'scarf'], scarfC: C.cyan, prop: 'flag', skin: 0x9a6a48 },
    description: 'Courier Dash delivers anything anywhere in under ten minutes, usually along a rail.', lines: 'Rails are just roads for heroes.|Signed, sealed, zoomed.' }),
  NP({ id: 'npc_volt_brothwell', label: 'Mr. Brothwell', height: 1.55, idle: 'sway', voice: { pitch: 0.85, rate: 0.9 }, bark: 'Noodles! Hot noodles!', tags: ['chef', 'shop', 'food'],
    look: { shape: 'stout', body: C.light, legs: C.asphalt, sleeves: C.light, accent: C.red, hat: 'chef', hatC: C.white, hair: 0x8a8a8a, extras: ['apron', 'mustache'], apron: C.red, prop: 'mug', skin: 0xf0c8a0 },
    description: 'Mr. Brothwell has run the noodle stand under the monorail for forty years, through every blackout.', lines: 'Broth heals all.|Slurp loudly, it is polite.' }),
  NP({ id: 'npc_volt_juno', label: 'Juno the Shaper', height: 1.6, idle: 'tap', voice: { pitch: 1.05, rate: 1.1 }, bark: 'Grip, pop, flow. Again.', tags: ['skater', 'shop', 'boards'],
    look: { shape: 'tall', body: C.violet, legs: C.dark, sleeves: C.violet, accent: C.acid, hat: 'beanie', hatC: C.acid, hair: 0x2ff3ff, extras: ['belt'], prop: 'wrench', skin: 0xd8a070 },
    description: 'Juno shapes skateboards by hand in a garage full of neon. She only sells to skaters who can hold a line.', lines: 'Your board is an extension of your soul.|Lean into it.' }),
  NP({ id: 'npc_volt_bolt', label: 'Officer Bolt', height: 1.9, idle: 'sway', voice: { pitch: 0.7, rate: 0.85 }, bark: 'Move along, citizen. Politely.', tags: ['police', 'robot', 'guard'],
    look: { shape: 'box', body: 0x2a3a6a, legs: C.dark, sleeves: 0x2a3a6a, accent: C.cyan, hat: 'cap', hatC: 0x2a3a6a, hatC2: C.cyan, hair: C.mid, extras: ['antenna', 'metal', 'light'], prop: 'whistle', skin: C.light },
    description: 'Officer Bolt is the friendliest robot on the force, and the only one the Mainframe has not rewired. Yet.', lines: 'Have a lawful day.|Beep. That was a greeting.' }),
  NP({ id: 'npc_volt_lark', label: 'DJ Lark', height: 1.5, idle: 'bob', voice: { pitch: 1.2, rate: 1.1 }, bark: 'Feel that bass? That is the city breathing.', tags: ['dj', 'music', 'club'],
    look: { shape: 'round', body: C.magenta, legs: C.dark, sleeves: C.magenta, accent: C.acid, hat: 'headband', hatC: C.cyan, hair: 0xe8ff3a, extras: ['collar', 'glow'], prop: 'book', skin: 0xffd9b3 },
    description: 'DJ Lark spins the rooftop sets that keep Voltage City dancing, until DJ Overdrive stole the club.', lines: 'Drop the beat, not the hero.|One more song!' }),
].filter(Boolean);
export const NPC_DIALOGUE = { npc_volt_nyx: 'nyx_talk', npc_volt_dash: 'dash_talk', npc_volt_brothwell: 'brothwell_talk', npc_volt_juno: 'juno_talk', npc_volt_bolt: 'bolt_talk', npc_volt_lark: 'lark_talk' };

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  nyx_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Psst. The Mainframe is cutting power block by block. I can stop it, but I need hands. Fast ones.', if: Q('lo_last_train', 'done'), else: 'b' },
    { id: 'done', say: 'The Express is derailed and the Mainframe is offline. Lights on, city. You did that.', emote: 'happy', do: [{ do: 'give', value: 'volt_flow_capsule' }], goto: '$end' },
    { id: 'b', say: 'What do you need?', choices: [
      { label: 'Why is the power going out?', goto: 'why' }, { label: 'How do I hack things?', goto: 'hack' }, { label: 'Later, Nyx', goto: 'bye' }] },
    { id: 'why', say: 'Overlord Mainframe is pulling every watt into its tower. Its train, the Midnight Express, carries the power cores.', emote: 'worried', goto: '$end' },
    { id: 'hack', say: 'Root Access. There is a terminal on the roof of the substation. With it, Firewall Gates just let you through.', goto: '$end' },
    { id: 'bye', say: 'Stay off the grid.', goto: '$end' }] },
  dash_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Three parcels, three rooftops, one minute each. You in?', emote: 'happy', choices: [
      { label: 'How do I get around so fast?', goto: 'how' }, { label: 'Where are the parcels going?', goto: 'where' }, { label: 'Not now', goto: '$end' }] },
    { id: 'how', say: 'Grind the ribbons. They hand you from one to the next if you stay on. Lean at a fork to pick a branch!', goto: '$end' },
    { id: 'where', say: 'Noodle stand, Juno\'s garage, and the club roof. The rails go everywhere.', goto: '$end' }] },
  brothwell_talk: { start: 'a', nodes: [
    { id: 'a', say: 'My block is dark again! Forty years and never a blackout this bad.', if: Q('lo_dark_block', 'done'), else: 'b' },
    { id: 'lit', say: 'The lights are back! Here, a bowl on the house. Extra spicy for a hero.', emote: 'love', do: [{ do: 'heal' }], goto: '$end' },
    { id: 'b', say: 'Hungry?', choices: [{ label: 'A bowl, please', goto: 'eat', do: [{ do: 'heal' }] }, { label: 'What happened to the power?', goto: 'pow' }] },
    { id: 'eat', say: 'Slurp it loud! Hearts mended.', emote: 'happy', goto: '$end' },
    { id: 'pow', say: 'The firewall at the substation went red. Nyx says only Root Access gets past it.', emote: 'worried', goto: '$end' }] },
  juno_talk: { start: 'a', nodes: [
    { id: 'a', say: 'You want my Skater Rig? Prove you can keep your Flow. Ride my line of Chain Tokens without stopping.', if: { flag: 'ability:volt_skater' }, else: 'b' },
    { id: 'have', say: 'Look at you rolling! Kickflip with {action}. The Speed Shutters lift for you now.', emote: 'love', goto: '$end' },
    { id: 'b', say: 'The rig is in my locker past the Flow Gate. Fast hands, fast feet.', choices: [{ label: 'What is Flow?', goto: 'flow' }, { label: 'I am on it', goto: 'ok' }] },
    { id: 'flow', say: 'Momentum! Grind, wall-run, keep moving and the meter fills. Stop and it drains. Flow Gates only open for full pips.', goto: '$end' },
    { id: 'ok', say: 'Do not stop moving. Ever.', emote: 'happy', goto: '$end' }] },
  bolt_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Citizen. Have you seen a Metro Card? I misplaced mine on a monorail beam. Do not tell the sergeant.', if: { item: 'volt_metro_card', n: 1 }, else: 'b' },
    { id: 'card', say: 'You found one! The turnstiles to the subway will spin for you. Lawfully.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'How may I assist?', choices: [{ label: 'Any trouble lately?', goto: 'trouble' }, { label: 'Carry on, officer', goto: '$end' }] },
    { id: 'trouble', say: 'Speed cameras zap pedestrians who dawdle. I recommend sprinting. Lawfully.', goto: '$end' }] },
  lark_talk: { start: 'a', nodes: [
    { id: 'a', say: 'DJ Overdrive took my club and my master tape. His beats are literal weapons now.', if: Q('lo_drop', 'done'), else: 'b' },
    { id: 'won', say: 'You beat him on his own beat! The club is ours again. Tonight we dance.', emote: 'love', set: [{ flag: 'lark_club' }], goto: '$end' },
    { id: 'b', say: 'Need a tip?', choices: [{ label: 'How do I fight to the beat?', goto: 'beat' }, { label: 'Where is the club?', goto: 'club' }] },
    { id: 'beat', say: 'Listen. Everything in this city moves on the beat: the bouncers, the lasers, the bass drops. Count four and move on one.', goto: '$end' },
    { id: 'club', say: 'Rooftop, east block. The door wants the Master Mixtape. I think it fell down a vent.', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + loot
export const LOOT = {
  volt_crate: { label: 'Neon crate', rolls: 2, guaranteed: [{ give: 'heart_tonic', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [6, 14] }, { give: 'fuse_bomb', w: 15, n: [1, 2] }, { give: 'gear:@volt', w: 20 }, { give: 'table:pantry', w: 25 }] },
  volt_server: { label: 'Server vault', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@volt', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [20, 40] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'gear:@volt', w: 20 }, { give: 'table:potions', w: 15 }] },
  volt_vending: { label: 'Vending machine', rolls: 1, entries: [{ give: 'heart_tonic', w: 50, n: [1, 1] }, { give: 'sparks', w: 40, n: [3, 8] }, { give: 'table:potions', w: 10 }] },
};
export const CHAIN = [
  { id: 'lo_rush_hour', name: 'Rush Hour', giver: 'Hacker Nyx', summary: 'Courier Dash needs a hand. Learn the rails.',
    offer: 'Dash knows every rail in the city. Go and see what the courier needs.', steps: [{ type: 'talk', who: 'Courier Dash' }, { type: 'goto', where: 'rail_hub', radius: 6 }], rewards: { xp: 50, sparks: 15 } },
  { id: 'lo_hold_the_line', name: 'Hold the Line', giver: 'Hacker Nyx', requires: 'lo_rush_hour', summary: 'Earn Juno\'s Skater Rig: keep your Flow up through her line.',
    offer: 'Juno has a rig that makes you fast enough to outrun the blackouts. She wants to see you keep your Flow.', steps: [{ type: 'talk', who: 'Juno the Shaper' }, { type: 'goto', where: 'juno_locker', radius: 5 }], rewards: { xp: 120, sparks: 30 } },
  { id: 'lo_dark_block', name: 'The Dark Block', giver: 'Hacker Nyx', requires: 'lo_hold_the_line', summary: 'Get Root Access on the substation roof and bring the lights back to Brothwell\'s block.',
    offer: 'Brothwell\'s block is dark. The substation firewall is red. Root Access is on its roof: grab it and drop that firewall.', steps: [{ type: 'goto', where: 'substation', radius: 6 }, { type: 'talk', who: 'Mr. Brothwell' }], rewards: { xp: 150, sparks: 40, table: 'volt_crate' } },
  { id: 'lo_impound', name: 'Clear the Streets', giver: 'Hacker Nyx', requires: 'lo_dark_block', summary: 'Security bots patrol the plaza. Stand down three of them and find Officer Bolt\'s Metro Card.',
    offer: 'The Mainframe\'s bots are in the plaza now. Knock three of them out, then help Bolt find his Metro Card.', steps: [{ type: 'defeat', enemy: 'plaza', n: 3 }, { type: 'talk', who: 'Officer Bolt' }], rewards: { xp: 180, sparks: 45 } },
  { id: 'lo_drop', name: 'The Drop', giver: 'Hacker Nyx', requires: 'lo_impound', summary: 'Win Lark\'s club back from DJ Overdrive.',
    offer: 'Lark needs her club. DJ Overdrive is on the roof stage: beat him on his own beat.', steps: [{ type: 'defeat', enemy: 'volt_dj_overdrive', n: 1 }, { type: 'talk', who: 'DJ Lark' }], rewards: { xp: 220, sparks: 60, table: 'volt_server' } },
  { id: 'lo_last_train', name: 'The Last Train', giver: 'Hacker Nyx', requires: 'lo_drop', summary: 'Derail the Midnight Express and switch the city back on.',
    offer: 'The Midnight Express carries the power cores to the Mainframe. Break its couplings, stop the engine. Level 4 at least, please.', steps: [{ type: 'defeat', enemy: 'volt_midnight_express', n: 1 }, { type: 'talk', who: 'Hacker Nyx' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
];
export const VOLT_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the Voltage set)
export const LEGENDS = [
  defineLegendCard('volt', { id: 'volt_legend_mainframe', name: 'Overlord Mainframe', cost: 9, power: 8, hp: 12, keyword: 'Blackout', text: 'When played, enemy toys lose their keywords until your next turn.', art: 'volt_overlord_mainframe', flavour: 'It does not sleep. It reboots.' }),
  defineLegendCard('volt', { id: 'volt_legend_express', name: 'The Midnight Express', cost: 8, power: 9, hp: 10, keyword: 'Last Stop', text: 'Attacks every enemy toy in its lane, front to back.', art: 'volt_midnight_express', flavour: 'Departing on time, every time, forever.' }),
  defineLegendCard('volt', { id: 'volt_legend_dj_overdrive', name: 'DJ Overdrive', cost: 6, power: 5, hp: 7, keyword: 'Drop', text: 'Every third turn, deals 2 damage to every enemy toy.', art: 'volt_dj_overdrive', flavour: 'Wait for it... wait for it...' }),
  defineLegendCard('volt', { id: 'volt_legend_mecha_bouncer', name: 'Mecha Bouncer', cost: 5, power: 4, hp: 9, keyword: 'Velvet Rope', text: 'Enemy toys with cost 3 or less cannot attack your other toys.', art: 'volt_mecha_bouncer', flavour: 'Not on the list.' }),
  defineLegendCard('volt', { id: 'volt_legend_vigilante', name: 'The Vigilante', cost: 4, power: 4, hp: 5, keyword: 'Rooftop', text: 'Cannot be targeted on the turn it is played. Gains +1 power each turn it is not hit.', art: 'volt_vigilante', flavour: 'Seen only on the billboards.' }),
  defineLegendCard('volt', { id: 'volt_legend_zero_day', name: 'Zero-Day', cost: 2, power: 1, hp: 3, keyword: 'Exploit', text: 'When played, take control of an enemy toy with cost 2 or less until end of turn.', art: 'volt_data_shard', flavour: 'The first hack chip. Nobody patched it.' }),
].filter(Boolean);

// ------------------------------------------------------------------ "Neon Loft" signature furniture (joins the home kit's Neon Loft set)
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const F = (o) => defineFurniture('volt', { set: 'neon', accent: 0xff2fa8, ...o, tags: ['volt', 'neon loft', ...(o.tags || [])] });
export const FURNITURE = [
  F({ id: 'volt_capsule_bed', label: 'Capsule Bed', size: [1.2, 1.2, 2.2], layer: 'floor', verb: 'sleep', price: 2400, desc: 'A glowing sleep pod with a glass hood. Sleep in the city\'s smallest, coziest room',
    build: (kit) => { const g = kit.group(); g.add(kit.roundedBox(1.2, 0.5, 2.2, 0.12, C.dark)); g.add(at(kit.roundedBox(1.1, 0.12, 2.0, 0.05, C.light), 0, 0.5, 0)); const hood = kit.roundedBox(1.15, 0.6, 1.4, 0.25, ghostM(kit, 'cyan', 0.25)); hood.position.set(0, 0.6, 0.35); hood.castShadow = false; g.add(hood);
      g.add(at(kit.box(1.22, 0.05, 2.22, glowM(kit, 'magenta', 0.8)), 0, 0.45, 0)); return g; } }),
  F({ id: 'volt_turntable_deck', label: 'Turntable Deck', size: [1.4, 1.0, 0.7], layer: 'floor', verb: 'music', price: 2800, top: 0.95, desc: 'Play a saved song or collect up to three Mixtapes for new mixes',
    build: (kit) => { const g = kit.group(); g.add(kit.box(1.4, 0.9, 0.7, C.asphalt)); for(const x of [-.38,.38]){
        const platter=kit.group();platter.name='animDeck';platter.position.set(x,.9,0);
        platter.add(kit.cyl(.26,.26,.038,C.dark,20));
        platter.add(at(kit.cyl(.06,.06,.009,glowM(kit,'cyan'),12),0,.038,0));
        platter.add(at(kit.box(.079,.006,.028,C.magenta),.173,.039,0));
        g.add(platter);
      } g.add(at(kit.box(0.2, 0.05, 0.4, glowM(kit, 'magenta', 0.8)), 0, 0.9, 0)); return g; } }),
  F({ id: 'volt_skate_rack', label: 'Skate Rack', size: [1.6, 1.4, 0.3], layer: 'wall', verb: 'display', price: 1500, desc: 'A rack of neon city skateboards with trucks, wheels and accent paint',
    build: (kit) => { const g = kit.group(); g.add(kit.box(1.6, 0.06, 0.1, C.dark)); g.add(at(kit.box(1.6, 0.06, 0.1, C.dark), 0, 1.3, 0)); ['magenta', 'cyan', 'acid', 'violet'].forEach((c, i) => { const d = kit.roundedBox(0.28, 1.2, 0.05, 0.12, glowM(kit, c, 0.5)); const x=-.6+i*.4;d.position.set(x,.071,.066);g.add(d);
      for(const y of [.241,1.04]){
        g.add(at(kit.box(.247,.022,.027,C.dark),x,y,.103));
        for(const a of [-1,1])g.add(at(kit.cyl(.044,.044,.04,C.light,10),x+a*.111+.02,y,.114,0,0,Math.PI/2));
      } }); return g; } }),
  F({ id: 'volt_vending_buddy', label: 'Vending Buddy', size: [0.9, 1.9, 0.8], layer: 'floor', verb: 'shop', price: 3200, desc: 'A friendly little vending machine with a screen face: it dispenses one free snack a day',
    build: (kit) => { const g = kit.group(); g.add(kit.roundedBox(0.9, 1.9, 0.8, 0.08, C.red)); g.add(at(kit.box(0.6, 1.0, 0.05, ghostM(kit, 'cyan', 0.4)), -0.08, 0.7, 0.41)); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.add(at(kit.box(0.12, 0.12, 0.06, [C.acid, C.magenta, C.orange][(r + c) % 3]), -0.26 + c * 0.18, 0.85 + r * 0.28, 0.36));
      g.add(at(kit.box(0.14, 0.4, 0.05, C.dark), 0.33, 1.1, 0.41)); g.add(at(kit.box(0.5, 0.14, 0.05, C.dark), -0.08, 0.3, 0.41));
      for(const a of [-1,1])g.add(at(kit.box(.076,.084,.019,C.dark),-.081+a*.113,1.517,.437));
      g.add(at(kit.box(.129,.025,.019,C.dark),-.081,1.464,.438));
      const gift=kit.group();gift.name='animSnack';gift.position.set(-.08,.228,.44);g.add(gift);
      gift.add(kit.roundedBox(.196,.088,.068,.026,C.orange)); return g; } }),
].filter(Boolean);
