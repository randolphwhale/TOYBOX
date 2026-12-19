// S4 owns; V2-03 (v3). "Toy Sets" modal (editor_ux.md 19.7: "World" now means a world of the maker's game, so the franchise
// browser is called Toy Sets in all editor copy; method names stay openWorlds / worldsView for callers): Toy Set cards, Toy box
// (every part, set by set), showcase levels, Field Guide. Mixed into EditorUI.prototype. Opened from the globe button in the palette header.
import { CATEGORIES, FRANCHISES, getFranchise } from '../core/constants.js';
import { icon } from './icons.js';
import { h } from './dom.js';
import { LevelStore } from '../core/LevelStore.js';
import { getShowcases, getSpecialShowcases } from '../franchises/index.js';
import { col, isLocked, lockInfo, unlockAllOn, tierTokens, hex, glyph } from './Palette.js';

const SKY_LABEL = { day: 'Day', sunset: 'Sunset', night: 'Night', space: 'Space', nebula: 'Nebula', neon: 'Neon', storm: 'Storm', undersea: 'Undersea' };

export const worldsMethods = {
  openWorlds(tab = this.worldsTab || 'worlds', fr) {
    if (fr !== undefined) this.toyFr = fr;
    this.worldsTab = tab; this.worldsOpen = true;
    const body = h('div', { class: 'tb-worlds-body' });
    const tabs = h('div', { class: 'tb-tabs' },
      h('button', { class: tab === 'worlds' ? 'on' : '', html: icon('globe', 17) + 'Toy Sets', onclick: () => this.openWorlds('worlds') }),
      h('button', { class: tab === 'toybox' ? 'on' : '', html: icon('toybox', 17) + 'Toy box', onclick: () => this.openWorlds('toybox') }),
      h('button', { class: tab === 'showcase' ? 'on' : '', html: icon('flag', 17) + 'Showcase levels', onclick: () => this.openWorlds('showcase') }),
      h('button', { class: tab === 'guide' ? 'on' : '', html: icon('map', 17) + 'Field Guide', onclick: () => this.openWorlds('guide') }));
    const c = col(); const ua = unlockAllOn();
    const lockT = c ? h('button', { class: 'tb-act tb-unlockall' + (ua ? ' on' : ''), 'data-tip': 'Unlock everything', 'data-sub': 'Build with every part, even ones you have not found tokens for',
      onclick: () => this.toggleUnlockAll() }, h('span', { html: icon(ua ? 'unlock' : 'lock', 18) }), ua ? 'Everything unlocked' : 'Unlock everything') : null;
    body.append(h('div', { class: 'tb-worlds-top' }, tabs, h('div', { style: { flex: 1 } }), lockT));
    body.append(tab === 'toybox' ? this.toyboxView() : tab === 'showcase' ? this.showcaseView() : tab === 'guide' ? this.fieldGuideView() : this.worldsView());
    const TT = { toybox: ['Toy box', 'toybox'], showcase: ['Showcase levels', 'flag'], guide: ['Field Guide', 'map'], worlds: ['Toy Sets', 'globe'] }[tab] || ['Toy Sets', 'globe'];
    this.modal.show({ title: TT[0], iconName: TT[1], color: '#2ec4b6', size: 'wide tb-worlds', body, onClose: () => { this.worldsOpen = false; } });
  },
  worldsView() {
    const ed = this.ed; const frs = ed.registry.franchises?.() || FRANCHISES.map((f) => ({ ...f, count: 0, byCategory: {} }));
    const c = col(); const TT = tierTokens();
    const total = frs.reduce((a, f) => a + f.count, 0);
    const cards = frs.map((f) => {
      const only = this.frFilter.size === 1 && this.frFilter.has(f.id);
      const cats = CATEGORIES.filter((k) => f.byCategory?.[k.id]).map((k) => { const cs = this.catStyle(k.id); return h('span', { class: 'tb-wc-cat', style: { color: cs.color, background: cs.bg }, 'data-tip': k.label, html: icon(cs.icon, 14) + `<b>${f.byCategory[k.id]}</b>` }); });
      let unlock = null;
      if (c && f.id !== 'meadow') {
        let tokens = 0, tier = 0; try { tokens = c.tokens(f.id) | 0; tier = c.tierOf(f.id) | 0; } catch (e) {}
        const next = TT[tier + 1]; const pct = next ? Math.min(100, (tokens / next) * 100) : 100;
        unlock = h('div', { class: 'tb-wc-unlock' }, h('div', { class: 'tb-wc-bar' }, h('i', { style: { width: pct + '%' } })),
          h('small', {}, next ? `${tokens}/${next} tokens to tier ${tier + 1}` : `${tokens} tokens • all tiers open`));
      }
      return h('div', { class: 'tb-wcard' + (only ? ' on' : ''), style: { '--fr': hex(f.color), '--fr2': hex(f.accent) } },
        h('div', { class: 'tb-wc-head' }, h('span', { class: 'tb-wc-glyph' }, glyph(f)), h('div', {}, h('b', {}, f.label), h('small', {}, `${f.count} part${f.count === 1 ? '' : 's'} • ${SKY_LABEL[f.sky] || f.sky} sky`))),
        h('p', { class: 'tb-wc-blurb' }, f.blurb || ''),
        h('div', { class: 'tb-wc-cats' }, cats.length ? cats : h('small', {}, 'Parts coming soon')),
        unlock,
        h('div', { class: 'tb-wc-acts' },
          h('button', { class: 'tb-act primary', onclick: () => { this.modal.close(); this.cat = this.firstCatFor(f.id); this.setFrFilter([f.id], 'Showing only ' + f.label); this.flashPalette(); } }, h('span', { html: icon('select', 16) }), only ? 'Showing only this' : 'Show only this'),
          h('button', { class: 'tb-act', 'data-tip': 'Every part in ' + f.label, onclick: () => this.openWorlds('toybox', f.id) }, h('span', { html: icon('toybox', 16) }), 'Toy box'),
          this.showcasesFor(f.id).length ? h('button', { class: 'tb-act tb-wc-sky', 'data-tip': 'Showcase levels for ' + f.label, html: icon('flag', 16), onclick: () => this.openWorlds('showcase', f.id) }) : null,
          h('button', { class: 'tb-act tb-wc-sky', 'data-tip': `Use the ${SKY_LABEL[f.sky] || f.sky} sky`, html: icon('sun', 16), onclick: () => { ed.setSettings({ sky: f.sky }, 'Sky'); this.toast('Sky: ' + (SKY_LABEL[f.sky] || f.sky), 'good', 1200); } })));
    });
    return h('div', {}, h('p', { class: 'tb-worlds-intro' }, `${total} parts in ${frs.length} Toy Sets. Mix them freely: every part works in every level and every game. Pick sets to show in the palette, or browse the Toy box.`),
      h('div', { class: 'tb-wcards' }, cards),
      this.frFilter.size ? h('div', { style: { display: 'flex', justifyContent: 'center', marginTop: '12px' } }, h('button', { class: 'tb-act', onclick: () => { this.setFrFilter([]); this.openWorlds('worlds'); } }, 'Show every Toy Set in the palette')) : null);
  },
  firstCatFor(fr) {
    const f = (this.ed.registry.franchises?.() || []).find((x) => x.id === fr);
    if (f?.byCategory?.[this.cat]) return this.cat;
    return CATEGORIES.find((k) => f?.byCategory?.[k.id])?.id || this.cat;
  },
  toyboxView() {
    const ed = this.ed; const frs = ed.registry.franchises?.() || [];
    const cur = this.toyFr && getFranchise(this.toyFr) ? this.toyFr : [...this.frFilter][0] || 'meadow'; this.toyFr = cur;
    const f = frs.find((x) => x.id === cur) || getFranchise(cur);
    const pick = h('div', { class: 'tb-toy-frs' }, frs.map((x) => h('button', { class: 'tb-toy-fr' + (x.id === cur ? ' on' : ''), style: { '--fr': hex(x.color) }, onclick: () => this.openWorlds('toybox', x.id) },
      h('i', {}, glyph(x)), h('span', {}, x.label), h('small', {}, String(x.count)))));
    const groups = (ed.registry.byCategory?.({ franchise: cur }) || []).filter((g) => g.defs.length);
    let locked = 0;
    const secs = groups.map((g) => {
      const cs = this.catStyle(g.id);
      return h('div', { class: 'tb-toy-sec' }, h('div', { class: 'tb-toy-h', style: { color: cs.color } }, h('span', { html: icon(cs.icon, 18) }), g.label, h('small', {}, String(g.defs.length))),
        h('div', { class: 'tb-toy-grid' }, g.defs.map((d) => {
          const lk = isLocked(d); if (lk) locked++;
          const li = lk ? lockInfo(d) : null;
          return h('button', { class: 'tb-toy-item' + (lk ? ' locked' : ''), 'data-tip': d.label || d.id, 'data-sub': lk ? `Locked: ${li.left || li.need} more tokens` : d.description || 'Click to build with it',
            onclick: () => { if (lk) { this.toast(`Locked: find ${li.left || li.need} more ${f?.label ?? ''} tokens (or Unlock everything)`, 'info', 2200); return; } this.modal.close(); ed.pickType(d.id); } },
          this.thumbEl(d, 48), h('span', {}, d.label || d.id), lk ? h('span', { class: 'tb-toy-lock', html: icon('lock', 13) }) : null);
        })));
    });
    return h('div', {}, pick,
      h('div', { class: 'tb-toy-head', style: { '--fr': hex(f?.color) } }, h('span', { class: 'tb-wc-glyph' }, glyph(f)),
        h('div', {}, h('b', {}, f?.label || cur), h('small', {}, `${f?.count ?? 0} part${f?.count === 1 ? '' : 's'}${locked ? ` • ${locked} still locked` : ''} • ${f?.blurb || ''}`)),
        h('button', { class: 'tb-act primary', onclick: () => { this.modal.close(); this.cat = this.firstCatFor(cur); this.setFrFilter([cur], 'Showing only ' + (f?.label || cur)); } }, 'Show only this')),
      secs.length ? secs : h('div', { class: 'tb-empty' }, 'No parts in this Toy Set yet.'));
  },
  // ---- Field Guide (W4): parts you have spotted while playing (Collection.seen, filled by ui/hud/fieldscan.js)
  fieldGuideView() {
    const ed = this.ed; const c = col(); const frs = ed.registry.franchises?.() || [];
    const isSeen = (id) => { try { return !!c?.isSeen?.(id); } catch (e) { return false; } };
    const per = new Map(); let seenAll = 0, totalAll = 0;
    for (const d of ed.registry.allDefs?.() || []) {
      if (d.hidden || !d.franchise) continue;
      const k = per.get(d.franchise) || { seen: 0, total: 0 }; k.total++; if (isSeen(d.id)) { k.seen++; seenAll++; } totalAll++; per.set(d.franchise, k);
    }
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const cur = this.guideFr && getFranchise(this.guideFr) ? this.guideFr : (frs.find((f) => per.get(f.id)?.seen) || frs[0] || { id: 'meadow' }).id; this.guideFr = cur;
    const f = frs.find((x) => x.id === cur) || getFranchise(cur); const P = per.get(cur) || { seen: 0, total: 0 };
    const strip = h('div', { class: 'tb-fg-frs' }, frs.map((x) => { const k = per.get(x.id) || { seen: 0, total: 0 };
      return h('button', { class: 'tb-fg-fr' + (x.id === cur ? ' on' : '') + (k.total && k.seen === k.total ? ' done' : ''), style: { '--fr': hex(x.color), '--p': pct(k.seen, k.total) + '%' }, 'data-tip': x.label, 'data-sub': `${k.seen} of ${k.total} spotted`, onclick: () => { this.guideFr = x.id; this.openWorlds('guide'); } },
        h('i', {}, glyph(x)), h('span', {}, x.label), h('small', {}, `${k.seen}/${k.total}`), h('em', {}, h('b')));
    }));
    const onlySeen = !!this.guideOnlySeen;
    const groups = (ed.registry.byCategory?.({ franchise: cur }) || []).filter((g) => g.defs.length);
    const secs = groups.map((g) => {
      const cs = this.catStyle(g.id); const seenN = g.defs.filter((d) => isSeen(d.id)).length;
      const defs = [...g.defs].sort((a, b) => isSeen(b.id) - isSeen(a.id)).filter((d) => !onlySeen || isSeen(d.id));
      if (!defs.length) return null;
      return h('div', { class: 'tb-toy-sec' }, h('div', { class: 'tb-toy-h', style: { color: cs.color } }, h('span', { html: icon(cs.icon, 18) }), g.label, h('small', {}, `${seenN} / ${g.defs.length}`)),
        h('div', { class: 'tb-fg-grid' }, defs.map((d) => {
          const s = isSeen(d.id); const when = s ? c?.seenAt?.(d.id) : 0;
          return h('button', { class: 'tb-fg-card' + (s ? ' seen' : ''), 'data-tip': s ? d.label || d.id : 'Not spotted yet', 'data-sub': s ? (when ? 'Spotted ' + new Date(when).toLocaleDateString() + ' • click to build with it' : 'Click to build with it') : 'Get within 20 m of one while playing',
            onclick: () => { if (!s) { this.toast('Not spotted yet: find one while playing (within 20 m, on screen)', 'info', 2200); return; } if (isLocked(d)) { this.toast('Spotted, but still locked: collect more tokens', 'info', 2000); return; } this.modal.close(); ed.pickType(d.id); } },
            this.thumbEl(d, 56), h('div', { class: 'tb-fg-txt' }, h('b', {}, s ? d.label || d.id : '???'), h('small', {}, s ? d.description || (d.tags || []).slice(0, 4).join(' • ') : (cs ? g.label.replace(/s$/, '') : '') + ' • not spotted yet')));
        })));
    }).filter(Boolean);
    return h('div', { class: 'tb-fg' },
      h('div', { class: 'tb-fg-top' },
        h('div', { class: 'tb-fg-total' }, h('b', {}, `${seenAll}`), h('span', {}, ` / ${totalAll} parts spotted`), h('div', { class: 'tb-fg-bar' }, h('i', { style: { width: pct(seenAll, totalAll) + '%' } })), h('small', {}, `${pct(seenAll, totalAll)}% of the Toybox • parts count as spotted when they are on screen within 20 m while you play`))),
      strip,
      h('div', { class: 'tb-toy-head', style: { '--fr': hex(f?.color) } }, h('span', { class: 'tb-wc-glyph' }, glyph(f)),
        h('div', {}, h('b', {}, f?.label || cur), h('small', {}, `${P.seen} of ${P.total} spotted (${pct(P.seen, P.total)}%) • ${f?.blurb || ''}`)),
        h('button', { class: 'tb-act' + (onlySeen ? ' on' : ''), onclick: () => { this.guideOnlySeen = !onlySeen; this.openWorlds('guide'); } }, onlySeen ? 'Showing spotted only' : 'Hide unspotted'),
        this.showcasesFor(cur).length ? h('button', { class: 'tb-act go', 'data-tip': 'Play a showcase level to spot more', html: icon('play', 16) + 'Go spotting', onclick: () => { const sc = this.showcasesFor(cur)[0]; if (sc && this.loadShowcase(sc)) setTimeout(() => this.ed.play(), 60); } }) : null),
      secs.length ? secs : h('div', { class: 'tb-empty' }, onlySeen ? 'Nothing spotted in this Toy Set yet. Play one of its showcase levels!' : 'No parts in this Toy Set yet.'));
  },
  // ---- showcase levels: each franchise module may export `showcase` (see franchises/index.js getShowcases())
  showcases() { try { return getShowcases(); } catch (e) { console.warn('[editor] showcases failed', e); return []; } },
  showcasesFor(fr) { return this.showcases().filter((s) => s.franchise === fr); },
  specialShowcases() { try { return getSpecialShowcases(); } catch (e) { console.warn('[editor] game-mode showcases failed', e); return []; } },
  loadShowcase(sc) {
    const ed = this.ed; const v = LevelStore.validate(structuredClone(sc.level));
    if (!v.level.parts.length) { this.toast('That showcase has no parts that exist in this build', 'info', 2200); return false; }
    ed.replaceLevel(v.level, 'Load showcase'); this.modal.close();
    const skipped = v.errors.filter((e) => /Unknown part/.test(e)).length;
    this.toast(`Loaded showcase “${sc.level.name || 'Showcase'}” (Ctrl+Z to undo)${skipped ? ` • ${skipped} unknown part${skipped === 1 ? '' : 's'} skipped` : ''}`, 'good', 2600);
    return true;
  },
  showcaseView() {
    const all = this.showcases(); const reg = this.ed.registry;
    const byFr = FRANCHISES.map((f) => ({ f, list: all.filter((s) => s.franchise === f.id) }));
    const focus = this.toyFr && getFranchise(this.toyFr) ? this.toyFr : null;
    const card = (sc, f) => {
      const L = sc.level; const n = L.parts.length;
      const known = L.parts.reduce((a, p) => a + (reg.getDef?.(p.type) ? 1 : 0), 0);
      const goals = Array.isArray(L.settings?.objectives) ? L.settings.objectives.length : 0;
      const sky = L.settings?.sky || 'day';
      return h('div', { class: 'tb-slot tb-showcase', style: { '--fr': hex(f.color) } },
        h('div', { class: 'tb-slot-ico', style: { background: hex(f.color), color: '#fff' } }, glyph(f)),
        h('div', { class: 'tb-slot-name' }, h('b', {}, L.name || 'Showcase'),
          h('small', {}, `${n} part${n === 1 ? '' : 's'}${known < n ? ` (${n - known} unavailable)` : ''} • ${SKY_LABEL[sky] || sky} sky${goals ? ` • ${goals} goal${goals === 1 ? '' : 's'}` : ''}`)),
        h('button', { class: 'tb-act primary', onclick: () => this.loadShowcase(sc) }, 'Open'),
        h('button', { class: 'tb-act go', 'data-tip': 'Open and play right away', html: icon('play', 16), onclick: () => { if (this.loadShowcase(sc)) setTimeout(() => this.ed.play(), 60); } }));
    };
    const secs = byFr.filter((x) => x.list.length).sort((a, b) => (b.f.id === focus) - (a.f.id === focus)).map(({ f, list }) =>
      h('div', { class: 'tb-toy-sec' }, h('div', { class: 'tb-toy-h', style: { color: hex(f.color) } }, h('span', {}, glyph(f)), f.label, h('small', {}, String(list.length))),
        h('div', { class: 'tb-slots' }, list.map((sc) => card(sc, f)))));
    const none = byFr.filter((x) => !x.list.length).map((x) => x.f);
    // game modes (town / race / match / boss rush) from the Wave 3 content files
    const MODE_ICON = { townShowcase: 'map', raceShowcase: 'flag', matchShowcase: 'sports', bossRush: 'enemies' };
    const MODE_COLOR = { townShowcase: '#2ec4b6', raceShowcase: '#ff9a2e', matchShowcase: '#3fb950', bossRush: '#ef4b4b' };
    const sp = this.specialShowcases();
    const modes = sp.length ? h('div', { class: 'tb-toy-sec tb-modes' }, h('div', { class: 'tb-toy-h', style: { color: '#9b6bff' } }, h('span', { html: icon('sparkle', 18) }), 'Game modes', h('small', {}, String(sp.length))),
      h('div', { class: 'tb-modecards' }, sp.map((sc) => { const L = sc.level; const c = MODE_COLOR[sc.mode] || '#4d8dff';
        return h('div', { class: 'tb-modecard', style: { '--mc': c } }, h('div', { class: 'tb-mc-ico', html: icon(MODE_ICON[sc.mode] || 'flag', 26) }),
          h('div', { class: 'tb-mc-txt', 'data-tip': L.name || sc.modeLabel }, h('small', {}, sc.modeLabel), h('b', {}, String(L.name || sc.modeLabel).replace(/^[^:]{2,16}:\s+/, '')), h('span', {}, `${L.parts.length} parts`)),
          h('div', { class: 'tb-mc-acts' }, h('button', { class: 'tb-act', onclick: () => this.loadShowcase(sc) }, 'Open'),
            h('button', { class: 'tb-act go', 'data-tip': 'Open and play right away', html: icon('play', 16), onclick: () => { if (this.loadShowcase(sc)) setTimeout(() => this.ed.play(), 60); } }))); }))) : null;
    return h('div', {}, h('p', { class: 'tb-worlds-intro' }, `${all.length + sp.length} built-in showcase level${all.length + sp.length === 1 ? '' : 's'}: open one to play it or take it apart and remix it. Loading replaces your current level (Ctrl+Z undoes it).`),
      modes,
      secs.length ? secs : h('div', { class: 'tb-empty' }, 'No showcase levels yet.'),
      none.length ? h('p', { class: 'tb-row-note' }, 'Coming soon: ' + none.map((f) => f.label).join(', ')) : null);
  },
};
