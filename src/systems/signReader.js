// fx_signs: walk up to a sign -> "{action} Read" prompt -> its text opens in the dialogue box (the NPC hub's box: paged, typewriter,
// keyboard / mouse / pad, Esc closes, uiStack modal). Any part whose mesh root carries userData.signRead (gfx/signText.js readInfo)
// gets a reader when World registers its entity (World._register -> attachSignReader). The reader is an interactable of the NPC hub
// (systems/npc.js: {pos, talkRange, prompt, interact(), bubbleY}), so prompts, priorities and the "one panel at a time" rule are shared
// with townsfolk, shops and chests.
//   read 'auto'   -> only when the face cannot show the whole text (cut with "…", preview / title / blank face); in a side view always
//   read 'always' -> every sign is readable; 'off' -> face only
//   mustRead      -> a "!" bubble floats over the sign until it is read; readChannel is pulsed on the first read
// Also exported: openSignText(ctx, owner, {title, text, ...}) for parts that want to show a message without a face (holo projector).
import { npcHub } from './npc.js';
import { signPages } from '../gfx/signText.js';

export function attachSignReader(e, ctx) {
  const info = e?.object3D?.userData?.signRead;
  if (!info || !ctx || e._signReader) return null;
  // In a side view the board is far off and Lad stands in front of it: there every sign can be read, also one that shows its whole text
  const plain = info.read !== 'always' && !info.cut && !info.mustRead, view = ctx.kits?.view;
  if (info.read === 'off' || (plain && !view?.sideReach)) return null;
  if (!String(info.text || info.title || '').trim()) return null;
  const s = Math.max(Math.abs(e.scale?.x || 1), Math.abs(e.scale?.y || 1));
  const r = {
    isSign: true, entity: e, def: e.def || null, part: e.part || null, prompt: 'Read', info,
    get pos() { return e.pos; }, get alive() { return e.alive; }, get inactive() { return e.inactive; },
    talkRange: info.range ?? Math.max(2.2, 1.6 * s + 0.8), bubbleY: (info.bubbleY ?? 2.2) * Math.abs(e.scale?.y || 1) + 0.25,
    displayName: info.title || info.label || e.def?.label || 'Sign', color: info.color ?? 0xc98a4b, voice: info.voice || { pitch: 0.75, rate: 2.4 },
    read: false, emoteKind: null, bubble: null,
    canInteract() { return e.alive !== false && !e.inactive && (!plain || view.sideReach(0, 0) != null); },
    interact() { openSignText(ctx, r, info); },
  };
  e._signReader = r;
  const hub = npcHub(ctx); hub.add(r);
  readerSystem(ctx).list.add(r);
  return r;
}
// open text in the dialogue box as if `owner` (an interactable or entity with pos) were talking
export function openSignText(ctx, owner, info) {
  const hub = npcHub(ctx); if (hub.busy) return null;
  const pages = signPages(info.text || info.title || '');
  if (!pages.length) return null;
  const d = hub.openDialogue(owner, pages.map((t) => ({ text: t, choices: [] })), {
    name: owner?.displayName || info.title || 'Sign', color: owner?.color ?? info.color, voice: owner?.voice || info.voice, key: 'sign:' + (owner?.entity?.id ?? owner?.part?.id ?? info.title ?? ''),
    onEnd: () => {
      if (owner && !owner.read) {
        owner.read = true;
        if (info.channel) { try { ctx.signals?.pulse?.(info.channel); } catch (e) {} }
        try { ctx.events?.emit?.('signRead', { entity: owner.entity || owner, text: info.text }); } catch (e) {}
      }
    },
  });
  try { ctx.audio?.play?.('ui', { pitch: 0.7, volume: 0.5 }); } catch (e) {}
  return d;
}
// one per world: ticks the hub (static signs have no update()) and drives the "must read" marker
function readerSystem(ctx) {
  if (ctx._signReaders) return ctx._signReaders;
  const sys = {
    name: 'signReaders', list: new Set(),
    update(dt) {
      if (!sys.list.size) return;
      const hub = npcHub(ctx); hub.tick(dt);
      for (const r of sys.list) {
        if (r.entity.alive === false) { sys.list.delete(r); hub.remove(r); continue; }
        r.emoteKind = r.info.mustRead && !r.read && hub.near !== r && !(hub.panel && hub.panel.owner === r) ? 'alarm' : null;
      }
    },
    dispose() { sys.list.clear(); },
  };
  ctx._signReaders = sys;
  try { ctx.registerSystem?.(sys, { phase: 'post', name: 'signReaders', builtin: true }); } catch (e) {}
  return sys;
}
