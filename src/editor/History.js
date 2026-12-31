// Stream F. Undo/redo command pattern: {label, do(store), undo(store)}. 200 deep.
// v3 (V2-01): SetExt (level.ext edits: groups, layers, rules), Batch (several commands = one undo step), History.top.
const snap = (p) => structuredClone({ id: p.id, type: p.type, pos: p.pos, rot: p.rot, yaw: p.yaw, scale: p.scale, props: p.props });
export const xform = (p) => structuredClone({ pos: p.pos, rot: p.rot, yaw: p.yaw, scale: p.scale, props: p.props });

export class AddParts {
  constructor(parts, label = 'Place') { this.parts = parts.map(snap); this.label = label; }
  do(store) { const added = store.addParts(this.parts); this.parts = added.map(snap); return added; }
  undo(store) { store.removeParts(this.parts.map((p) => p.id)); }
}
// Undo puts the parts back at their old places in level.parts (not appended), so delete + undo leaves the level byte-identical
// (saves, share codes and the editor -> play round trip compare levels as JSON; draw / update order follows parts order).
// seqAt: for parts already removed one by one (the Erase brush), the index each had at the moment it was removed.
export class RemoveParts {
  constructor(parts, label = 'Delete', seqAt = null) { this.parts = parts.map(snap); this.label = label; this.at = null; this.seqAt = Array.isArray(seqAt) && seqAt.length === parts.length ? [...seqAt] : null; }
  do(store) {
    const ids = new Set(this.parts.map((p) => p.id)); const all = store.level?.parts || [];
    this.at = new Map(); all.forEach((p, i) => { if (ids.has(p.id)) this.at.set(p.id, i); }); this.seqAt = null;
    store.removeParts([...ids]);
  }
  undo(store) {
    const added = store.addParts(this.parts); const all = store.level?.parts; if (!all || !added.length) return added;
    const set = new Set(added); const rest = all.filter((p) => !set.has(p));
    if (this.seqAt) { for (let k = added.length - 1; k >= 0; k--) rest.splice(Math.min(this.seqAt[k], rest.length), 0, added[k]); }
    else if (this.at) {
      const back = added.map((p, k) => [p, this.at.get(this.parts[k].id)]).sort((a, b) => (a[1] ?? 1e9) - (b[1] ?? 1e9));
      for (const [p, i] of back) rest.splice(Number.isInteger(i) ? Math.min(i, rest.length) : rest.length, 0, p);
    } else return added;
    all.length = 0; all.push(...rest);
    return added;
  }
}
// before/after: [{id, patch}] with full {pos,rot,yaw,scale,props}
// LevelStore.patchParts merges props shallowly, so keys that did not exist on the other side are sent as undefined
// and then removed, which makes undo of "added a prop key" exact.
function applyPatches(store, list) {
  const out = list.map(({ id, patch }) => {
    const p = store.get(id); if (!p || !patch.props) return { id, patch };
    const props = { ...patch.props }; for (const k of Object.keys(p.props || {})) if (!(k in props)) props[k] = undefined;
    return { id, patch: { ...patch, props } };
  });
  store.patchParts(out);
  for (const { id } of out) { const p = store.get(id); if (p?.props) for (const k of Object.keys(p.props)) if (p.props[k] === undefined) delete p.props[k]; }
}
export class PatchParts {
  constructor(before, after, label = 'Edit') { this.before = structuredClone(before); this.after = structuredClone(after); this.label = label; }
  do(store) { applyPatches(store, this.after); }
  undo(store) { applyPatches(store, this.before); }
}
export class ReplaceLevel {
  constructor(before, after, label = 'Replace level') { this.before = structuredClone(before); this.after = structuredClone(after); this.label = label; }
  do(store) { store.load(structuredClone(this.after)); }
  undo(store) { store.load(structuredClone(this.before)); }
}
export class SetSettings {
  constructor(before, after, label = 'Settings') { this.before = { ...before }; this.after = { ...after }; this.label = label; }
  do(store) { if (this.after.name !== undefined) store.setName(this.after.name); const { name, ...s } = this.after; if (Object.keys(s).length) store.setSettings(s); }
  undo(store) { if (this.before.name !== undefined) store.setName(this.before.name); const { name, ...s } = this.before; if (Object.keys(s).length) store.setSettings(s); }
}

// v3 (V2-01): one top-level level.ext key (e.g. 'editor', 'rules'), before/after deep-copied; undefined = key absent.
// store.setExt emits 'ext' (the Rules panel and the editor's groups / layers listen to it).
export class SetExt {
  constructor(key, before, after, label = 'Edit') { this.key = key; this.before = before === undefined ? undefined : structuredClone(before); this.after = after === undefined ? undefined : structuredClone(after); this.label = label; }
  // a level that had no ext block at all gets one (normalised defaults) from setExt: undo removes it again so undo is exact
  do(store) { if (this._hadExt === undefined) this._hadExt = !!store.level?.ext; store.setExt({ [this.key]: this.after === undefined ? undefined : structuredClone(this.after) }); }
  undo(store) { store.setExt({ [this.key]: this.before === undefined ? undefined : structuredClone(this.before) }); if (this._hadExt === false && store.level) delete store.level.ext; }
}
// v3 (V2-01): several commands as ONE undo step (group = parts' $group + ext.editor.groups + rules). do() runs them in order and
// returns the first non-undefined result (AddParts' added parts); undo() runs them backwards.
export class Batch {
  constructor(cmds, label = 'Edit') { this.cmds = cmds.filter(Boolean); this.label = label; }
  do(store) { let r; for (const c of this.cmds) { const v = c.do(store); if (r === undefined && v !== undefined) r = v; } return r; }
  undo(store) { for (let i = this.cmds.length - 1; i >= 0; i--) this.cmds[i].undo(store); }
  // parts this step touched (for re-selecting after undo / redo)
  partIds(wasUndo) {
    const ids = [];
    for (const c of this.cmds) {
      if (c instanceof AddParts && !wasUndo) ids.push(...c.parts.map((p) => p.id));
      else if (c instanceof RemoveParts && wasUndo) ids.push(...c.parts.map((p) => p.id));
      else if (c instanceof PatchParts) ids.push(...(wasUndo ? c.before : c.after).map((p) => p.id));
    }
    return ids;
  }
}

export class History {
  constructor(store, onChange = () => {}) { this.store = store; this.undoStack = []; this.redoStack = []; this.limit = 200; this.onChange = onChange; }
  // run=false when the change was already applied live (drags)
  push(cmd, run = true) {
    let r;
    try { if (run) r = cmd.do(this.store); } catch (e) { console.error(e); }
    this.undoStack.push(cmd); if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0; this.onChange(); return r;
  }
  undo() { const c = this.undoStack.pop(); if (!c) return null; try { c.undo(this.store); } catch (e) { console.error(e); } this.redoStack.push(c); this.onChange(); return c; }
  redo() { const c = this.redoStack.pop(); if (!c) return null; try { c.do(this.store); } catch (e) { console.error(e); } this.undoStack.push(c); this.onChange(); return c; }
  // the last command, when it is still on top (merging repeated edits, e.g. a group rename typed letter by letter)
  get top() { return this.undoStack[this.undoStack.length - 1] || null; }
  clear() { this.undoStack.length = 0; this.redoStack.length = 0; this.onChange(); }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
}
// several changes made one after another, as one undo step
export function asOneStep(H, label, fn) { const n = H.undoStack.length; fn(); const did = H.undoStack.splice(n); if (did.length) H.push(did.length > 1 ? new Batch(did, label) : did[0], false); }
