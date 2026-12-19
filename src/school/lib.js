// W5a-SCHOOL. Editor modules the school uses, reached by dynamic import() only. school.js is a child of editor.js: a STATIC import of
// an editor-only module from here would make that module "shared by two lazy chunks" and move it into meadow.js (dev/build/kitchunks.mjs
// planChunks), dragging half the editor along and making an editor <-> meadow cycle. loadLib() runs once before anything else in the
// school (installSchool / startLesson / tests await it); afterwards LIB.<name> is the module namespace.
export const LIB = {};
let P = null;
export function loadLib() {
  if (!P) P = Promise.all([
    import('../editor/History.js'), import('../editor/dom.js'), import('../editor/icons.js'), import('../editor/tools/registry.js'),
    import('../editor/tools/volumeTool.js'), import('../editor/panels/behaviorPanel.js'), import('../editor/rulesView.js'),
    import('../editor/tools/motionTool.js'), import('../editor/game/GameBoard.js'), import('../editor/EditorUI.js'), import('../editor/panels/terrainPanel.js'), import('../terrain/heightfield.js'),
    import('../game/GameProject.js'), import('../editor/game/UnlockRules.js'), import('../editor/game/DialogueEditor.js'), import('../editor/game/CutsceneEditor.js'), import('../editor/game/templates.js'),
  ]).then(([History, dom, icons, registry, volume, behaviour, rules, motion, board, editorUI, terrain, heightfield, gameProject, unlocks, dialogue, cutscene, templates]) => {
    Object.assign(LIB, { History, dom, icons, registry, volume, behaviour, rules, motion, board, editorUI, terrain, heightfield, gameProject, unlocks, dialogue, cutscene, templates });
    return LIB;
  });
  return P;
}
