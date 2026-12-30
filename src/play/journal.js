// ctx.journal: the player's own book. It has a page for each part this level uses, and is not there while there is none (the pages: ui/hud/journal.js).
//   page(id, { label, when(), badge() })   a part adds its page     pages() -> those in use now     open(id)     close()
// It opens with the journal key and from the pause menu. The RPG kit has a book of its own, which goes first.
import { anyOpen } from '../input/uiStack.js';
import { getBindings } from '../input/Bindings.js';

const mapKeys = () => { try { return getBindings()?.codesFor?.('map', 'foot') || []; } catch (e) { return []; } };
const codes = () => { try { const c = getBindings()?.codesFor?.('journal', 'foot'); if (c?.length) return c; } catch (e) { /* no bindings: the usual key */ } return ['KeyG']; };
export function createJournal(ctx) {
  const all = new Map(); let shown = null, last = null;
  const J = {
    rewindSkip: true, get at() { return shown ? shown.page?.() || last : null; }, has: (id) => !!all.get(id)?.when(), update() {}, page(id, p) { all.set(id, { id, ...p }); return () => all.delete(id); }, pages: () => [...all.values()].filter((p) => p.when()), get any() { return !ctx.kits?.rpg && J.pages().length > 0; },
    open(id) {
      if (shown || !J.any || typeof document === 'undefined' || !document.body || document.__qaStub) return shown; const was = ctx.paused, pages = J.pages(), at = pages.find((p) => p.id === id) || pages.find((p) => p.badge?.() > 0) || pages.find((p) => p.id === last) || pages[0];
      ctx.paused = true; const done = () => { shown = null; ctx.paused = was; }, mine = shown = { close: done };
      import('../ui/hud/journal.js').then((m) => { if (shown === mine) shown = m.openJournal({ ctx, journal: J, page: at.id, onPage: (p) => { last = p; }, onClose: done }) || (done(), null); }).catch((e) => { console.error('[journal]', e); done(); }); return shown;
    },
    close() { shown?.close(true); shown = null; },
    dispose() { if (typeof removeEventListener === 'function') globalThis.removeEventListener('keydown', key); try { J.close(); } catch (e) { /* gone */ } },
  };
  const key = (e) => { if (e.repeat || shown || !J.any || anyOpen()) return; const map = J.has('map') && mapKeys().includes(e.code); if (!map && !codes().includes(e.code)) return; const t = e.target; if (t && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable)) return; if (!ctx.player || ctx.player.dead || ctx.paused) return; e.preventDefault(); J.open(map ? 'map' : undefined); };
  if (typeof document !== 'undefined' && typeof globalThis.addEventListener === 'function') globalThis.addEventListener('keydown', key);
  const G = () => ctx.growth;
  J.page('stats', { label: 'Stats', when: () => !!G()?.stats || !!G()?.hasLevels, badge: () => (G()?.stats?.some((s) => G().own(s.id) < s.top) ? G().points('stat') : 0) });
  J.page('skills', { label: 'Skills', when: () => !!G()?.skills, badge: () => (G().skills.some((s) => s.price.of === 'points' && !G().knows(s.id) && !G().whyNot(s.id)) ? G().points('skill') : 0) });
  J.page('quests', { label: 'Quests', when: () => !!ctx.quests?.log().some((q) => q.state !== 'none') });
  J.page('bag', { label: 'Bag', when: () => !!ctx.bag && (ctx.bag.any || ctx.bag.named().length > 0) });
  J.page('map', { label: 'Map', when: () => !!ctx.map?.on });
  return J;
}
