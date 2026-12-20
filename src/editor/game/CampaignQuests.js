import { allLevelIds, getLevel, setProjectKit } from '../../game/GameProject.js';
import { storyCatalog } from './StoryAudit.js';
import { areaParts } from '../../game/Areas.js';
import { rpgDefaults } from '../../game/PlaySettings.js';
import { node, button } from '../AreaStudio.js';

// A game-wide RPG definition can follow the player through different levels.
// Use the same quest editor and defaults as a level. Its draft is disposable.
export async function editCampaign(game, save) {
  const { ensureKits, getKit } = await import('../../kits/load.js');
  await ensureKits(['rpg']);
  const kit = getKit('rpg');
  if (!kit) throw Error('Could not open the RPG tools.');
  const catalog = storyCatalog(game);
  const external = [];
  for (const rows of catalog.quests.values()) {
    for (const { q, where } of rows) if (where !== 'Campaign') external.push({...q, where});
  }
  const data = {
    external, catalog, balance:game.options.balance,
    draft: { ...structuredClone(rpgDefaults(game)), quests: structuredClone(game.story.quests || []) },
    level: { parts: allLevelIds(game).flatMap(id => areaParts(getLevel(game, id) || {parts:[]})) }
  };
  const dlg = node('dialog', null, 'tbCampaign');
  dlg.setAttribute('aria-label', 'Campaign RPG');
  dlg.innerHTML = '<style>' +
    '.tbCampaign{box-sizing:border-box;width:min(900px,95vw);max-height:94vh;overflow:auto;padding:14px;border:none;border-radius:20px;background:#141927;color:#e8ecf6;font:600 14px/1.4 var(--font,sans-serif)}' +
    '.tbCampaign::backdrop{background:#15234499}.tbCampaign header,.tbCampaign footer{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:8px;margin:0 10px}' +
    '.tbCampaign h2,.tbCampaign p{margin:0}.tbCampaign p{padding:6px 10px;color:#c1d2ef}' +
    '.tbCampaign header button,.tbCampaign footer button{font:inherit;cursor:pointer;color:inherit;border:1px solid #556384;background:#2a3146;border-radius:10px;padding:8px 14px}' +
    '.tbCampaign footer button{color:white;border-color:#6685ed;background:#3259c4}.tbCampaign input[type=checkbox]{accent-color:#6786fd}' +
    '</style>';
  const head = node('header'), body = node('section'), foot = node('footer');
  head.append(node('h2', 'Campaign RPG'), button('Cancel', () => dlg.close()));
  const keep = node('label'), enabled = node('input');
  enabled.type = 'checkbox';
  enabled.checked = !!game.systems.rpg;
  keep.append(enabled, ' Use RPG throughout this game');
  foot.append(keep, button('Apply changes', () => {
    const { quests, ...settings } = data.draft;
    if (Object.keys(quests || {}).length) game.story.quests = quests;
    else delete game.story.quests;
    game.systems.rpg = Object.keys(settings).length ? settings : true;
    if (game.options.kitDefaults) delete game.options.kitDefaults.rpg;
    setProjectKit(game, 'rpg', enabled.checked);
    save();
    dlg.close();
  }));
  dlg.append(head, node('p', 'Quests follow the hero in levels with RPG. Turn it on throughout the game for continuous progress, stats and combat. Level settings and area memory still apply.'), body, foot);
  kit.buildEditor(body, null, data);
  dlg.onkeydown = e => e.stopPropagation();
  dlg.onclose = () => dlg.remove();
  document.body.append(dlg);
  dlg.showModal();
}
