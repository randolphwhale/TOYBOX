// W3-08 RPG layer: companions (cards_home_rpg 4.10). 6 roles x 2 archetypes = 12 built-in companions; makers reskin them through
// the recruit part's props (name, look franchise). The engine (engine.js companion section) runs their AI: follow with
// catch-up teleports, fight by role, a role skill on a cooldown (Pep Whistle clears its cooldown), 5 bond ranks.
// look = a townsfolk look (systems/npc.js townsfolk()).
export const ROLES = {
  bruiser: { id: 'bruiser', label: 'Bruiser', text: 'Charges into melee and slams foes near the companion.', attack: 'melee', range: 1.8, dmg: 1.4, rate: 1.1,
    skill: { label: 'Body Slam', text: 'Slams all foes within 3.5 m.', cd: 12 } },
  ranger: { id: 'ranger', label: 'Ranger', text: 'Hangs back and shoots at foes up to 12 m away.', attack: 'ranged', range: 12, dmg: 1, rate: 1.0,
    skill: { label: 'Volley', text: 'Fires at every foe within 12 m.', cd: 14 } },
  mender: { id: 'mender', label: 'Mender', text: 'Restores 5 HP plus bond rank every 6 s while you are hurt.', attack: 'ranged', range: 8, dmg: 0.6, rate: 0.7,
    skill: { label: 'Big Patch-up', text: 'Heals you for 40% of your max HP.', cd: 20 } },
  tinker: { id: 'tinker', label: 'Tinker', text: 'Lobs little bombs that hit everything in 2.5 m.', attack: 'bomb', range: 9, dmg: 1.2, rate: 0.6,
    skill: { label: 'Gizmo Blast', text: 'Hits all foes within 4 m of the target.', cd: 16 } },
  scout: { id: 'scout', label: 'Scout', text: 'Reveals the map around you and sniffs out extra loot (+3 Luck).', attack: 'melee', range: 1.6, dmg: 1, rate: 1.3,
    skill: { label: 'Recon', text: 'Reveals 50 m of the map and pins every chest.', cd: 25 } },
  bard: { id: 'bard', label: 'Bard', text: 'Plays a tune: you deal +10% damage while they are near.', attack: 'ranged', range: 10, dmg: 0.7, rate: 0.8,
    skill: { label: 'Rousing Song', text: '+30% damage and +5 defence for 12 s.', cd: 22 } },
};
export const ROLE_IDS = Object.keys(ROLES);
// the 12 archetypes live with the palette parts (src/parts/kit_rpg.js: the recruit part needs their looks without loading this kit)
export { RPG_ARCHETYPES as ARCHETYPES } from '../../../parts/kit_rpg.js';
import { RPG_ARCHETYPES } from '../../../parts/kit_rpg.js';
export const ARCHETYPE = Object.fromEntries(RPG_ARCHETYPES.map((a) => [a.id, a]));
export const BOND_RANKS = [0, 3, 8, 15, 25]; // bond points for ranks 1..5 (one point per defeat together, +3 per Bond Biscuit)
export const bondRank = (pts) => { let r = 1; for (let i = 0; i < BOND_RANKS.length; i++) if (pts >= BOND_RANKS[i]) r = i + 1; return r; };
