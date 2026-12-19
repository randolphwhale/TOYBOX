// W4-editor title, retired by W5a-FRONT (V3_WAVE5 2.2) to a shim. The title / home screen is now the play-first front end
// (src/front/**, chunk assets/front.js; App.showFront / hideFront). Mixed into EditorUI.prototype (see EditorUI.js), same names:
//   titleWillShow()  true while the front end is up (the editor was built behind it): EditorUI then shows its first-visit help
//                    after the front end hands over (titleClosed), not under it. The skip rules (#lvl= share link, ?notitle,
//                    toybox.skipTitle, headless unless toybox.forceTitle / ?title) live in src/main.js frontWanted().
//   showTitle()      Browse > Title screen, Help > Title screen: app.showFront('menu') (no-op while the front end is already up)
//   closeTitle(then) kept for callers: runs `then` (the front end closes itself through App.hideFront)
//   titleClosed()    App / Front call it when the front end hands the screen to the editor
//   playMyGame(id), gameFromLevel()   unchanged (command palette, Game Board fallbacks)
import { loadGame, saveGame, makeGame } from '../game/GameProject.js';

const shell = () => { try { return window.__toyboxShell || window.app || null; } catch (e) { return null; } };

export const titleMethods = {
  titleWillShow() { return !!shell()?.frontEnd?.visible; },
  showTitle() {
    const app = shell(); if (!app?.showFront) return;
    if (app.frontEnd?.visible) return;
    this.closeCmdk?.(); this.modal?.close();
    app.showFront('menu');
  },
  closeTitle(then) { then?.(); },
  titleClosed() {
    if (this.coachAfterTitle) { this.coachAfterTitle = false; setTimeout(() => { try { this.showCoach?.(); } catch (e) {} }, 340); }
    requestAnimationFrame(() => this.layoutTopbar?.());
  },
  // play one of the maker's saved games (GameProject) from the command palette
  playMyGame(id) {
    const g = (() => { try { return loadGame(id); } catch (e) { return null; } })();
    if (!g) { this.toast('That game could not be opened (it may be damaged)', 'bad', 2600); return; }
    try { const app = window.app; if (!app?.playGame) throw new Error('no app'); app.frontEnd?.hide?.(); app.playGame(g); } catch (e) { console.error('[title] playGame', e); this.toast('That game could not start: ' + (e.message || e), 'bad', 3000); }
  },
  // make a one-level game from the level in the editor (used when no game editor is registered); returns the game
  gameFromLevel() {
    const lvl = this.ed.store.toJSON();
    const g = makeGame({ title: (lvl.name || 'My Level') + ' Adventure', levels: { l1: lvl } });
    if (!saveGame(g)) { this.toast('Browser storage is full: the game could not be saved', 'bad', 3200); return null; }
    this.toast(`Made the game “${g.title}”: press Play to try it`, 'good', 2600);
    return g;
  },
};
