// The Party Member: someone built like Lad or Lass who stands in the level until they join. From then on the player can play as them
// (play/crew.js) and they are no longer standing here. What a member is made of: core/party.js.
import * as THREE from 'three';
import { NPC } from '../systems/npc.js';
import { PlayerModel } from '../play/PlayerModel.js';
import { residentView } from '../play/player/resident.js';
import { standingLad } from '../play/player/ladStand.js';
import { featureProps } from '../core/features.js';
import { JOINS, memberOf } from '../core/party.js';

const HELLO = 'Hello! Can I come with you?';
// solid like a ride, as the townsfolk are: Lad walks round them and bounces off their head
const box = (r, y0, y1) => ({ x0: -r, x1: r, z0: -r, z1: r, y0, y1 }), BODY = [box(0.3, 0, 0.9), box(0.46, 0.9, 2.05)];
class DressedPerson extends NPC {
  constructor(part, ctx) {
    const P = part.props || {}, m = memberOf(part, ctx.level?.settings?.wardrobe?.outfits);
    const town = part.type === 'townsperson';
    super(part, ctx, { id: part.type, label: m.name, height: 2, wander: town ? 2 : 0, lines: town ? P.lines || 'Hello there!' : P.hello || HELLO, voice: { pitch: m.who === 'lass' ? 1.1 : 1 }, ouch: ['Hey!', 'Careful!'] });
    this.displayName = m.name;
    if (!town) { this.member = m; this.isMember = true; this.tags.push('party_member', m.id); } this.noDistanceCull = false; this.solidBody = true; this.rideBoxes = BODY; this.duckT = 9;
    // the model stands in for the still figure of the editor, so that they breathe, look and walk as the hero does
    this.doll = null; if (typeof document !== 'undefined') try { const d = new PlayerModel(ctx.kit, { resident: town }, m.who, m); d.setWear(Object.keys(m.wear).length ? m.wear : null); for (const c of [...this.object3D.children]) this.object3D.remove(c); if (town) this.view = residentView(d.root); this.object3D.add(this.view?.root || d.root); this.doll = d; } catch (e) { console.error('[person]', e); }
    this.puppet = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null }; this.gone = false;
  }
  get asks() { return this.isMember && (this.part.props?.joins || 'asked') === 'asked'; }
  get isPlayer() { return this.gone; } // the map marks those who can still be found
  canInteract() { return !this.gone && super.canInteract(); }
  interact() {
    if (!this.asks || this.dialogueName) return super.interact();
    this._talkTree({ nodes: [{ id: 'a', say: String(this.part.props?.hello || HELLO), emote: 'happy', choices: [{ label: 'Join me!', do: [{ do: 'memberJoin' }], goto: '$end' }, { label: 'Not now', goto: 'n' }] }, { id: 'n', say: 'I will be here.', goto: '$end' }] });
  }
  // what a hit, a bounce or a pound does to them is what it does to any of the townsfolk (systems/npc.js)
  onHit(hit, ctx) { return this.gone ? false : super.onHit(hit, ctx); }
  onPlayerContact(player, contact) { if (this.gone) return; super.onPlayerContact(player, contact); if (contact?.kind === 'stomp') { this.duckT = 0; this.visScale.set(1.06, 0.9, 1.06); } }
  // here as long as the save does not have them in the party, so a rewind and a rule that sends them away put them back
  think(dt, ctx) {
    if (!this.isMember) return super.think(dt, ctx);
    const away = !!ctx.crew?.has(this.member.id); if (away !== this.gone) { this.gone = away; this.object3D.visible = !away; if (away) { this.bubble = null; this.emoteKind = null; this.hub.remove(this); } else { this.hub.add(this); this.pos.copy(this.home); } }
    if (this.gone) { this.body.vel.set(0, 0, 0); return; }
    // they run from a hit like any of the townsfolk, and then walk back to where the maker put them
    this.wanderR = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 0.6 ? 0.3 : 0; super.think(dt, ctx);
  }
  _animate(dt) {
    const d = this.doll; if (!d) return; const p = this.puppet, b = this.body, sp = Math.hypot(b.vel.x, b.vel.z), to = !b.grounded && Math.abs(b.vel.y) > 2 ? (b.vel.y > 0 ? 'jump' : 'fall') : sp > 0.3 ? 'run' : (this.duckT += dt) < 0.35 ? 'crouch' : 'idle';
    if (to !== p.state) { p.state = to; p.stateTime = 0; } p.stateTime += dt; p.grounded = to !== 'jump' && to !== 'fall'; p.vel.set(0, b.vel.y, sp); try { d.update(dt, p); if (this.fleeT > 0 || this.emoteKind === 'alarm' && to === 'idle') for (const [i, side] of [[0, -1], [1, 1]]) d.arms[i]?.rotation.set(-0.1, 0, side * (2.15 + 0.2 * Math.sin(this.t * 20 + side))); /* arms in the air */ this.view?.pose(); } catch (e) { console.error('[person]', e); this.doll = null; }
  }
  dispose() { this.doll?.dispose(); super.dispose(); }
}
export const partyMember = {
  id: 'party_member', category: 'characters', tier: 0, label: 'Party Member', size: [1, 2.1, 1], scaleMode: 'uniform', npc: true, inside: { when: ['talked', 'hit'] },
  tags: ['party', 'member', 'friend', 'lad', 'lass', 'hero', 'character', 'recruit', 'join', 'switch', 'rpg', 'people'],
  description: 'Someone who can join the hero. The player can play as them from then on, and switch at any time. Each has their own level, health and clothes',
  props: {
    name: { type: 'text', label: 'Name', default: 'Robin', tip: 'The same name in another level of the game is the same person' },
    who: { type: 'select', label: 'Built like', options: [{ value: 'lass', label: 'Lass' }, { value: 'lad', label: 'Lad' }], default: 'lass' },
    ...featureProps,
    joins: { type: 'select', label: 'Joins', options: JOINS, default: 'asked' },
    hello: { type: 'text', label: 'Asks', default: HELLO, tip: 'What they say when talked to, before the player answers', showIf: (p) => (p.props?.joins || 'asked') === 'asked' && !p.props?.dialogue },
    lines: { type: 'text', label: 'Lines ( | between)', default: 'Hello there!', showIf: (p) => (p.props?.joins || 'asked') !== 'asked' && !p.props?.dialogue },
    dialogue: { type: 'text', label: 'Conversation (Story)', default: '', tip: 'A conversation from the Talk editor instead. An answer in it can let them join' },
    level: { type: 'number', label: 'Joins at level', default: 1, min: 1, max: 99, step: 1, tip: 'Their own level when they join. They get XP of their own from then on' },
  },
  buildMesh: (part, kit) => { const m = memberOf(part); return standingLad(kit, Object.keys(m.wear).length ? m.wear : null, m.who, m); },
  create: (part, ctx) => new DressedPerson(part, ctx),
};

// A resident has the same body and cloth simulation, but never joins the party.
export const townsperson = {
  ...partyMember, id: 'townsperson', label: 'Townsperson',
  buildMesh(part, kit) {
    const m = memberOf(part);
    const source = standingLad(kit, Object.keys(m.wear).length ? m.wear : null, m.who, { ...m, resident: true });
    return residentView(source).root;
  },
  tags: ['npc', 'townsfolk', 'person', 'villager', 'human', 'man', 'woman', 'talk', 'people'],
  description: 'A neighbour who walks around and talks. Choose their face, hair and clothes or give them a story conversation.',
  props: {
    name: { type: 'text', label: 'Name', default: 'Robin' },
    who: { type: 'select', label: 'Build', default: 'lass', options: [{ value: 'lad', label: 'Man' }, { value: 'lass', label: 'Woman' }] },
    ...featureProps,
    faceStyle: { ...featureProps.faceStyle, default: 'button' },
    wander: { type: 'number', label: 'Wander distance (m)', default: 2, min: 0, max: 30, step: 0.5 },
    lines: { type: 'text', label: 'Lines ( | between)', default: 'Hello there!' },
    dialogue: partyMember.props.dialogue,
  },
};
