// V2-05 Rules and wires (owns). The Wire tool (key C): drag from the cause to the effect and a finished rule card pops up at the
// drop point with the default sentence of rules_vocab 6 and two or three alternative sentences as chips (click one to swap,
// click away to accept). Two actions for the default; one undo step.
//
//   C, then drag part -> part      cause: one part, the selection (if you start on a selected part), or the part's group
//   drag on empty ground           box-select causes without leaving the tool
//   Shift on release               "any of" instead of "all of"
//   drop on empty ground           world actions (caption, win, music, weather, give a star, spawn here)
//   drop on a card's THEN area     adds the action to that rule
//   drop back on the cause         self wires (crumbling tiles, lift return, blob ferry)
//   hold C while dragging          spring-loaded: releasing C goes back to the previous tool
// Far or hidden effects (> 25 m, or behind something) get "show it" ticked automatically (the look-at micro-cutscene).
// Also hosts the eyedropper for the Rules tab's group blanks (rulesBus 'pick').
import * as THREE from 'three';
import { registerTool, registerSelectionAction } from './registry.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import {
  rulesBus, viewState, ensureAttached, proposeWire, commitRules, popIfTop, levelRules, clone, pickColour, ruleColour, partsOfRef, levelGroups,
  groupNoun, defLabel, partInfo, openRuleCard, setHoverRule, nextRuleId, forDisplay,
} from '../rulesView.js';
import { renderCard, closePop, testFire } from '../panels/rulesPanel.js';
import { describeAction, describeTrigger } from '../../logic/vocab.js';

const T = { ed: null, g: null, prevTool: 'select', heldC: false, cDownAt: 0, wiredWhileHeld: false, pick: null, pop: null };
const _v = new THREE.Vector3();

function overlayGroup(ed) {
  if (T.g && T.g.parent) return T.g;
  T.g = new THREE.Group(); T.g.name = 'wire-tool'; T.g.renderOrder = 995; (ed.scene3d?.overlay || ed.root).add(T.g); return T.g;
}
function clearGfx() { if (!T.g) return; for (const c of [...T.g.children]) { T.g.remove(c); c.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); } }
function hubOf(ed, ids) {
  const sc = ed.scene3d; const b = new THREE.Box3();
  for (const id of ids) { const e = sc.entries.get(id); if (e) b.union(sc.boxFor(e)); }
  if (b.isEmpty()) return null; const c = new THREE.Vector3(); b.getCenter(c); c.y = b.max.y + (ids.length > 1 ? 1.1 : 0.2); return c;
}
function frames(ed, ids, color) {
  const g = overlayGroup(ed);
  for (const id of ids.slice(0, 120)) { const p = ed.store.get(id); if (!p) continue; const f = ed.scene3d.frameFor(p, color, 0.07, 0.95); f.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.depthTest = false; o.material.transparent = true; } o.renderOrder = 994; }); g.add(f); }
}
function rubber(ed, a, b, color, ok) {
  const d = a.distanceTo(b); const mid = a.clone().lerp(b, 0.5); mid.y += Math.min(10, 0.22 * d + 0.8);
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const geo = new THREE.TubeGeometry(curve, 28, ok ? 0.09 : 0.06, 6, false);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: ok ? 0.95 : 0.6, depthTest: false, depthWrite: false })); m.renderOrder = 996;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(ok ? 0.28 : 0.2, 14, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })); tip.position.copy(b); tip.renderOrder = 997;
  overlayGroup(ed).add(m, tip);
}

// ------------------------------------------------------------------ gesture
function causeFor(ed, id) {
  // a mixed selection (coins + the door next to them): the cause is the selected parts of the same kind as the one grabbed
  if (ed.selection.has(id) && ed.selection.size > 1) {
    const kind = partInfo(ed.registry, ed.store.get(id)).kind;
    const same = [...ed.selection].filter((s) => { const q = ed.store.get(s); return q && partInfo(ed.registry, q).kind === kind; });
    return same.length ? same : [id];
  }
  const p = ed.store.get(id); const groups = levelGroups(ed.store.parts, ed.registry);
  for (const name of [].concat(p?.props?.$group || [])) { const g = groups.get(name); if (g && g.parts.length > 1 && g.parts.length <= 400) return g.parts.map((q) => q.id); }
  return [id];
}
function causeLabel(ed, ids) {
  const parts = ids.map((i) => ed.store.get(i)).filter(Boolean);
  const groups = levelGroups(ed.store.parts, ed.registry); const set = new Set(ids);
  for (const g of groups.values()) if (g.parts.length === parts.length && g.parts.every((p) => set.has(p.id))) return `${g.name} (${groupNoun(parts, ed.registry)})`;
  return parts.length === 1 ? defLabel(ed.registry, parts[0].type) : groupNoun(parts, ed.registry);
}
function previewText(ed, ptr, hit, shift) {
  const parts = ed.store.parts;
  const prop = proposeWire({ parts, registry: ed.registry, rules: levelRules(ed.store), causeIds: ptr.cause, effectIds: hit ? [hit] : [], any: shift, drop: null });
  if (prop.error) return '';
  const w = describeTrigger(forDisplay(prop.rule.when)).replace(/^When /, '');
  return `${w} → ${describeAction(forDisplay(prop.rule.then[0]))}`;
}
function thenTarget(e) {
  const el = typeof document !== 'undefined' ? document.elementFromPoint(e.clientX, e.clientY) : null;
  return el?.closest?.('[data-rule-then]')?.dataset.ruleThen || null;
}
function screenOf(ed, p) { _v.copy(p).project(ed.camera); const r = ed.canvas.getBoundingClientRect(); return { x: r.left + ((_v.x + 1) / 2) * r.width, y: r.top + ((1 - _v.y) / 2) * r.height }; }
function occludedBetween(ed, a, b, skip) {
  const dir = b.clone().sub(a); const len = dir.length(); if (len < 1) return false; dir.normalize();
  const ray = new THREE.Raycaster(a, dir, 0.3, len - 0.3); ray.camera = ed.camera; // Sprite.raycast needs it
  ed.scene3d.partsGroup.updateMatrixWorld();
  const objs = ed.scene3d.cullForRay ? ed.scene3d.cullForRay(ray.ray, ed.scene3d.getPickables(), len) : ed.scene3d.getPickables();
  for (const hit of ray.intersectObjects(objs, true)) { let o = hit.object; while (o && o.userData.partId === undefined) o = o.parent; if (o && !skip.has(o.userData.partId) && (o.visible !== false || o.userData.inJoin)) { const p = ed.store.get(o.userData.partId); const k = p && partInfo(ed.registry, p).kind; if (k === 'platform' || k === 'door' || k === 'other') return true; } }
  return false;
}

function onDown(e, ed) {
  closeWirePop(true);
  const hp = ed.hitPart();
  if (T.pick) {
    if (hp) { T.ptr = { kind: 'pickpart', id: hp.id, x: e.clientX, y: e.clientY }; return; }
    T.ptr = { kind: 'box', x: e.clientX, y: e.clientY, started: false, pick: true }; return;
  }
  if (hp) {
    const cause = causeFor(ed, hp.id);
    T.ptr = { kind: 'wire', cause, x: e.clientX, y: e.clientY, started: false, start: hubOf(ed, cause), color: pickColour(levelRules(ed.store)), awayFar: false };
  } else T.ptr = { kind: 'box', x: e.clientX, y: e.clientY, started: false, additive: e.shiftKey || e.ctrlKey || e.metaKey };
}
function onMove(e, ed) {
  const p = T.ptr; if (!p) return;
  const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y);
  if (p.kind === 'box' || (p.kind === 'pickpart' && dist > 6)) {
    if (p.kind === 'pickpart') { T.ptr = { kind: 'box', x: p.x, y: p.y, started: false, pick: true }; return onMove(e, ed); }
    if (!p.started && dist > 5) { p.started = true; ed.ui.marquee?.(true); }
    if (p.started) ed.ui.marquee?.(true, p.x, p.y, e.clientX, e.clientY);
    return;
  }
  if (p.kind !== 'wire') return;
  if (!p.started && dist > 6) { p.started = true; ed.canvas.style.cursor = 'crosshair'; }
  if (!p.started) return;
  if (dist > 40) p.awayFar = true;
  clearGfx(); frames(ed, p.cause, new THREE.Color(p.color));
  const hp = ed.hitPart();
  const onCause = hp && p.cause.includes(hp.id);
  const self = onCause && p.awayFar;
  const target = hp && (!onCause || self) ? hp : null;
  let end; if (target) { end = hubOf(ed, [target.id]) || hp.hit.point.clone(); frames(ed, [target.id], new THREE.Color(0xffffff)); }
  else end = hp?.hit?.point?.clone() || ed.planeHit(ed.layerY) || p.start.clone();
  if (p.start) rubber(ed, p.start.clone(), end, new THREE.Color(p.color), !!target);
  const card = thenTarget(e);
  let text;
  if (card) text = 'Drop: add an action to this rule';
  else if (target) text = (self ? 'Wire it to itself: ' : '') + previewText(ed, p, target.id, e.shiftKey);
  else text = `From ${causeLabel(ed, p.cause)}: drop on a part, or on empty ground for a world action`;
  ed.ui.hoverTag(text, e.clientX, e.clientY, 'place');
  p.last = { target: target?.id || null, end, self };
}
function onUp(e, ed) {
  const p = T.ptr; T.ptr = null; if (!p) return;
  if (p.kind === 'pickpart') { finishPick(ed, [p.id]); return; }
  if (p.kind === 'box') {
    ed.ui.marquee?.(false);
    if (!p.started) { if (p.pick) return; ed.clearSelection(); return; }
    const ids = boxIds(ed, p.x, p.y, e.clientX, e.clientY);
    if (p.pick) { finishPick(ed, ids); return; }
    ed.setSelection(ids, p.additive);
    if (ids.length) ed.ui.toast(`${groupNoun(ids.map((i) => ed.store.get(i)), ed.registry)} selected: now drag from one of them to the thing they control`, 'info', 2600);
    return;
  }
  clearGfx(); ed.ui.hoverTag(null); ed.canvas.style.cursor = 'crosshair';
  if (!p.started) { // a click: select what was clicked (its wires show)
    const hp = ed.hitPart(); if (hp) { if (e.shiftKey) ed.toggleSelect(hp.id); else if (!ed.selection.has(hp.id)) ed.setSelection([hp.id]); }
    return;
  }
  const ruleThen = thenTarget(e);
  if (ruleThen) { addToRule(ed, ruleThen, p); return; }
  const last = p.last || {};
  const effectIds = last.target ? [last.target] : [];
  const drop = !effectIds.length && last.end ? [last.end.x, last.end.y, last.end.z] : null;
  const end = last.end || p.start;
  const occl = effectIds.length && p.start && end ? occludedBetween(ed, p.start, end, new Set([...p.cause, ...effectIds])) : false;
  const prop = proposeWire({ parts: ed.store.parts, registry: ed.registry, rules: levelRules(ed.store), causeIds: p.cause, effectIds, any: e.shiftKey, drop, occluded: occl, color: p.color });
  if (prop.error) { ed.ui.toast(prop.error, 'info'); return; }
  const cmd = applyProposal(ed, prop, null);
  try { ed.sound?.('place'); } catch (err) {}
  viewState.view?.pulse(prop.rule.id, 1.6);
  if (T.heldC) T.wiredWhileHeld = true;
  openWirePop(ed, prop, cmd, screenOf(ed, end || new THREE.Vector3()));
}
function boxIds(ed, ax, ay, bx, by) {
  const r = ed.canvas.getBoundingClientRect(); const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
  const ids = []; const v = new THREE.Vector3();
  for (const part of ed.store.parts) {
    const s = ed.scene3d.sizeOf(part); v.set(part.pos[0], part.pos[1] + s[1] / 2, part.pos[2]).project(ed.camera);
    if (v.z > 1) continue; const sx = r.left + ((v.x + 1) / 2) * r.width, sy = r.top + ((1 - v.y) / 2) * r.height;
    if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && part.type !== 'start') ids.push(part.id);
  }
  return ids;
}
// one undo step: the rule (+ its "when off" pair) and the part patches ($group, $hidden, own signal)
function applyProposal(ed, prop, replaceCmd) {
  if (replaceCmd) popIfTop(ed, replaceCmd);
  const rules = clone(levelRules(ed.store)).filter((r) => r.id !== prop.rule.id && r.pairOf !== prop.rule.id);
  rules.push(clone(prop.rule)); if (prop.pair) rules.push(clone(prop.pair));
  const parts = [...prop.parts].map(([id, props]) => ({ id, props }));
  return commitRules(ed, { rules, parts }, 'Wire: ' + (prop.rule.name || describeAction(forDisplay(prop.rule.then[0]))));
}
function addToRule(ed, ruleId, p) {
  const rules = clone(levelRules(ed.store)); const r = rules.find((x) => x.id === ruleId); if (!r) return;
  const last = p.last || {};
  // reuse the defaults table for the action: what would wiring the existing trigger's cause to this effect do?
  const prop = proposeWire({ parts: ed.store.parts, registry: ed.registry, rules, causeIds: p.cause, effectIds: last.target ? [last.target] : [], drop: last.end ? [last.end.x, last.end.y, last.end.z] : null, ruleId: r.id, color: r.color });
  if (prop.error) return;
  const a = clone(prop.rule.then[0]);
  r.then = Array.isArray(r.then) ? r.then : []; r.then.push(a);
  const parts = [...prop.parts].filter(([id]) => id === last.target).map(([id, props]) => ({ id, props }));
  commitRules(ed, { rules, parts }, 'Add action');
  viewState.view?.pulse(r.id); openRuleCard(r.id, { flash: true });
  ed.ui.toast('Added: ' + describeAction(forDisplay(a)), 'good', 1800);
}

// ------------------------------------------------------------------ the pop-up card
function closeWirePop(accept = true) { const P = T.pop; if (!P) return; T.pop = null; P.off.forEach((f) => f()); P.el.remove(); closePop(); setHoverRule(null); void accept; }
function openWirePop(ed, prop, cmd, at) {
  closeWirePop();
  const P = { prop, cmd, cur: -1, off: [], el: h('div', { class: 'tbr-wirepop', onpointerdown: (e) => e.stopPropagation() }) };
  T.pop = P;
  const render = () => {
    const rule = levelRules(ed.store).find((r) => r.id === P.prop.rule.id);
    if (!rule) { closeWirePop(); return; }
    const notes = (P.prop.notes || []).map((n) => {
      if (n.kind === 'hidden') {
        const still = n.ids.some((id) => ed.store.get(id)?.props?.$hidden);
        if (!still) return null;
        return h('div', { class: 'tbr-warn note' }, h('span', { html: icon('sparkle', 14) }), h('span', { style: { flex: 1 } }, n.text + ' (it poofs in when this happens)'),
          h('button', { onclick: () => { const parts = n.ids.map((id) => ed.store.get(id)).filter(Boolean).map((q) => { const pr = clone(q.props || {}); delete pr.$hidden; return { id: q.id, props: pr }; }); commitRules(ed, { parts }, 'Show at start'); } }, 'Undo that'));
      }
      return h('div', { class: 'tbr-warn ' + (n.kind === 'tip' ? 'tip' : 'note') }, h('span', {}, n.text));
    }).filter(Boolean);
    const card = renderCard(ed, rule, { compact: true, notes, onCommit: (c) => { P.cmd = c; } });
    const alts = P.prop.alts || [];
    const altRow = alts.length ? h('div', { class: 'tbr-alts', style: { '--c': ruleColour(rule) } }, h('span', {}, 'Or'),
      h('button', { class: 'tbr-alt' + (P.cur < 0 ? ' cur' : ''), title: 'The default', onclick: () => swap(-1) }, shortSentence(P.base || P.prop)),
      ...alts.map((a, i) => h('button', { class: 'tbr-alt' + (P.cur === i ? ' cur' : ''), title: describeTrigger(forDisplay(a.rule.when)) + ', ' + describeAction(forDisplay(a.rule.then[0])), onclick: () => swap(i) }, a.label))) : null;
    const foot = h('div', { class: 'tbr-wirefoot' },
      h('button', { class: 'tbr-ib', title: 'Run it now in the editor', onclick: () => testFire(ed, rule), html: icon('play', 13) + 'Test' }),
      h('button', { class: 'tbr-ib', onclick: () => { closeWirePop(); openRuleCard(rule.id, { flash: true }); }, html: icon('logic', 13) + 'Open in Rules' }),
      h('button', { class: 'tbr-ib primary', onclick: () => closeWirePop(true), html: icon('check', 13) + 'Done' }));
    P.el.replaceChildren(card, ...(altRow ? [altRow] : []), foot);
    place();
  };
  const swap = (i) => {
    if (i === P.cur) return;
    P.base ||= P.prop;
    const src = i < 0 ? P.base : { ...P.base, rule: P.base.alts[i].rule, pair: P.base.alts[i].pair, parts: P.base.alts[i].parts };
    P.cmd = applyProposal(ed, { ...src, rule: { ...clone(src.rule), id: P.base.rule.id } }, P.cmd);
    P.cur = i; P.prop = { ...P.base, rule: src.rule, pair: src.pair, parts: src.parts, notes: notesFor(ed, P.base, src) };
    viewState.view?.pulse(P.base.rule.id, 1.2);
    render();
  };
  const place = () => {
    const w = P.el.offsetWidth || 318, hh = P.el.offsetHeight || 200;
    const cr = ed.canvas.getBoundingClientRect();
    const clampXY = (x, y) => [Math.max(cr.left + 8, Math.min(cr.right - w - 8, x)), Math.max(cr.top + 8, Math.min(cr.bottom - hh - 8, y))];
    // keep clear of the docked panels / palette: a spot is free when the 3D view is what lies under its corners and centre
    const vis = P.el.style.visibility; P.el.style.visibility = 'hidden';
    const free = (x, y) => { let n = 0; for (const [px, py] of [[x + 4, y + 4], [x + w - 4, y + 4], [x + 4, y + hh - 4], [x + w - 4, y + hh - 4], [x + w / 2, y + hh / 2], [x + w / 2, y + 4], [x + w / 2, y + hh - 4]]) { const el = document.elementFromPoint(px, py); if (el && el !== ed.canvas && !el.closest?.('.tbw-tag,.tbw-layer')) n++; } return n; };
    const cands = [[at.x + 24, at.y - hh / 2], [at.x - w - 24, at.y - hh / 2], [at.x - w / 2, at.y + 28], [at.x - w / 2, at.y - hh - 28]].map(([x, y]) => clampXY(x, y));
    let best = cands[0], bn = Infinity;
    for (const c of cands) { const n = free(c[0], c[1]); if (n < bn) { bn = n; best = c; } if (!n) break; }
    if (bn > 0) { // slide left / right in steps until clear
      for (let dx = 40; dx < cr.width && bn > 0; dx += 40) for (const sx of [-dx, dx]) { const c = clampXY(best[0] + sx, best[1]); const n = free(c[0], c[1]); if (n < bn) { bn = n; best = c; } }
    }
    P.el.style.visibility = vis;
    P.el.style.left = Math.round(best[0]) + 'px'; P.el.style.top = Math.round(best[1]) + 'px';
  };
  (ed.ui.root || document.body).appendChild(P.el);
  render();
  const rr = () => { if (T.pop === P) requestAnimationFrame(() => { if (T.pop === P) render(); }); };
  P.off.push(rulesBus.on('store', rr));
  const away = (e) => { if (T.pop !== P) return; if (P.el.contains(e.target) || e.target.closest?.('.tbr-pop')) return; closeWirePop(true); };
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  P.off.push(() => document.removeEventListener('pointerdown', away, true));
  const key = (e) => { if (e.key === 'Escape' && T.pop === P && !document.querySelector('.tbr-pop')) { e.stopPropagation(); closeWirePop(true); } };
  document.addEventListener('keydown', key, true); P.off.push(() => document.removeEventListener('keydown', key, true));
  if (prop.focusText) setTimeout(() => { const chips = [...P.el.querySelectorAll('.tbr-line.then .tbr-chip')]; const t = chips.find((c) => c.textContent.startsWith('“')); t?.click(); }, 60);
}
function notesFor(ed, base, src) {
  const out = (base.notes || []).filter((n) => n.kind !== 'hidden');
  const effect = base.effectName; const ids = [...src.parts].filter(([id, pr]) => pr.$hidden && !ed.store.get(id)?.props?.$hidden).map(([id]) => id);
  const hid = [...src.parts].filter(([, pr]) => pr.$hidden).map(([id]) => id);
  if (hid.length) out.unshift({ kind: 'hidden', text: `${effect} now starts hidden`, ids: hid });
  void ids; return out;
}
const shortSentence = (prop) => { const w = describeTrigger(forDisplay(prop.rule.when)).replace(/^When the hero /, '').replace(/^When /, ''); const a = describeAction(forDisplay(prop.rule.then[0])); return (w.length + a.length > 46 ? a : `${w} → ${a}`).replace(/^./, (c) => c.toLowerCase()); };

// ------------------------------------------------------------------ eyedropper for the Rules tab
function startPick(o) {
  const ed = T.ed || globalThis.app?.editor; if (!ed) return;
  T.pick = o; T.pickPrev = ed.tool === 'wire' ? T.prevTool : ed.tool;
  if (ed.tool !== 'wire') ed.setTool('wire'); else ed.ui.refreshStatus?.();
  ed.ui.toast(o.label || 'Click a part, or drag a box around several (Esc cancels)', 'info', 3000);
}
function finishPick(ed, ids) {
  const o = T.pick; T.pick = null; const back = T.pickPrev || 'select';
  if (ids.length) { try { o?.onPick?.(ids); } catch (e) { console.warn(e); } ed.setSelection(ids); }
  ed.setTool(back); try { ed.ui.openPanel?.('rules'); } catch (e) {}
}
rulesBus.on('pick', startPick);

// ------------------------------------------------------------------ registration
const onKeyUp = (e) => {
  if (e.code !== 'KeyC' || !T.heldC) return; T.heldC = false;
  const ed = T.ed; if (!ed || ed.tool !== 'wire') return;
  if (T.wiredWhileHeld && performance.now() - T.cDownAt > 300 && !T.ptr) { T.wiredWhileHeld = false; ed.setTool(T.prevTool || 'select'); }
};
// floating bar: start a wire from the selection without knowing the key (editor_ux)
registerSelectionAction({ id: 'wire', icon: 'link', tip: 'Wire it', sub: 'Drag from this to what it should control: makes a rule', key: 'C', color: '#ff5d73', order: 30, run: (ed) => ed.setTool('wire') });
registerTool({
  id: 'wire', label: 'Wire', icon: 'link', key: 'C', order: 30, color: '#ff5d73',
  tip: 'Wire: drag from a cause to an effect to make a rule (C)',
  hint: () => (T.pick ? `<b>${T.pick.label || 'Pick parts'}</b> · click a part or drag a box` : '<b>Drag</b> from a part to the thing it should control · drag on empty ground to box-select · hold <kbd>Shift</kbd> for “any of them”'),
  activate(ed) {
    T.ed = ed; ensureAttached(); T.prevTool = ed.__lastTool && ed.__lastTool !== 'wire' ? ed.__lastTool : 'select';
    T.heldC = !!ed.keys?.has?.('KeyC') || (performance.now() - (T.keyAt || 0) < 80); T.cDownAt = performance.now(); T.wiredWhileHeld = false;
    globalThis.addEventListener('keyup', onKeyUp); ed.canvas.style.cursor = 'crosshair';
    viewState.view?.dirty();
  },
  deactivate(ed) {
    globalThis.removeEventListener('keyup', onKeyUp); T.ptr = null; clearGfx(); closeWirePop(true); ed.ui.marquee?.(false); ed.ui.hoverTag(null); ed.canvas.style.cursor = '';
    if (T.pick) { T.pick = null; }
    viewState.view?.dirty();
  },
  onPointerDown: (e, ed) => onDown(e, ed),
  onPointerMove: (e, ed) => onMove(e, ed),
  onPointerUp: (e, ed) => onUp(e, ed),
  onHover(ed) {
    if (T.ptr) return;
    const hp = ed.hitPart(); const p = hp ? ed.store.get(hp.id) : null;
    ed.scene3d.setHover(p, T.pick ? 0x4d8dff : 0xff5d73);
    ed.canvas.style.cursor = 'crosshair';
    if (!p) { ed.ui.hoverTag(null); return; }
    const ids = causeFor(ed, p.id);
    ed.ui.hoverTag(T.pick ? 'Pick ' + defLabel(ed.registry, p.type) : ids.length > 1 ? `Drag to wire ${causeLabel(ed, ids)}` : `Drag from ${defLabel(ed.registry, p.type)} to wire it`, ed.mouse.x, ed.mouse.y, 'place');
  },
  onKey(e, ed) {
    if (e.code === 'Escape') {
      if (T.ptr) { T.ptr = null; clearGfx(); ed.ui.marquee?.(false); ed.ui.hoverTag(null); return true; }
      if (T.pop) { closeWirePop(true); return true; }
      if (T.pick) { T.pick = null; ed.setTool(T.pickPrev || 'select'); return true; }
    }
    return false;
  },
});
// remember the tool that was active before Wire (spring-loaded C goes back to it), and when C went down
if (typeof window !== 'undefined') {
  globalThis.addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey) { T.keyAt = performance.now(); const ed = globalThis.app?.editor; if (ed && ed.tool !== 'wire') { ed.__lastTool = ed.tool; T.heldC = true; T.cDownAt = performance.now(); } } }, true);
  ensureAttached();
}
export const wireToolState = T;
export { nextRuleId as _nextRuleId };
