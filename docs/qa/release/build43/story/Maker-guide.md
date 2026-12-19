# Building a journey in Build 43

Start with the [two Lantern Pier examples](Mission-tools.md). A level checklist, an Exploration gate, a conversation in Story and an RPG quest each have their own job. A level can use any combination. The Build 35 decision about merging tools remains open.

To try the question immediately, drop [Lantern Pier](lantern-pier.game.toybox) into the builder and choose **Add & open the Game Board**. Keep your existing game if prompted about a duplicate. Play the whole game in a free file and select **Lantern Pier** from World 1. Answer **Night crossing**, then open **Pause → Story** for Nell's ferry. This small practice room contains one quest, seven scenes and a Goal Star. It starts at level 6 with loot and the Journal map off. The optional townsfolk, gate and party examples below are exercises to add yourself.

## Make one question and follow both answers

1. In **Game Board → Settings → Game settings**, open **Campaign RPG → Quests and defaults…**. To use RPG continuously, check **Use RPG throughout this game**. In a single level, open the **RPG** panel and use its **Quests** tab.
2. Pick **+ Blank quest** and name it **Night crossing**. Check **Starts by itself**. Add a **Choice** step, then remove the original Talk step. Leave both destinations on **Next step** to finish this one-step quest after the decision.
3. Write a question. Give the first reply the text **Light the beacon** and enter `beacon` in **Set flags**. Give the second reply the text **Ring the bell** and set `bell`. Under the second reply's **Requirements and effects**, set **Score to change** to `Courage` and **Change score** to 3. Use **Clear flags** for any previous decision this one should reverse.
4. Open **Trace replies and rewards**. The first answer should set `beacon`. The second should set `bell` and add 3 Courage. Each row shows a transition. It does not predict whether the player meets its requirements.
5. For a longer route, add steps and give each a **Step name**. Select the next step under **Go to** on each reply. Branches can skip a step, rejoin later or finish early. Named destinations retain their step IDs when reordered. **Next step** follows list order. Avoid deleting an in-use destination without updating its links.
6. Click **Apply changes** in the campaign window. In level tools the normal editor history records changes. Play a fresh file for each branch. The editor preview is temporary. Use the game itself for durable saves, cross-level tests and New Game Plus.

The game offers a decision once a reply is available and any previous conversation or blocking activity has ended. Hidden replies keep their original destinations. Always offer a fallback or explain what opens the next answer in the quest hint. A player can wait until later and resume from **Journal → Quests → Answer now**. An unanswered question can appear again on re-entry. A completed decision does not grant its rewards again just because the file was loaded.

## Connect a conversation, a rule and an exit

- For an ordinary character's dialogue use the **Level goals** or **RPG** quest target that matches the progression you mean. An existing unqualified name still tries a matching RPG ID first.
- In **Story paths…**, a reply can point to another scene, set a flag, change a score, start an RPG quest by ID, move an active quest to a step or change a level channel. Starting and moving a quest obey its prerequisites and valid branches. A repeating scene can send signals and unlock further dialogue on revisits. Its rewards, quest operations and score changes apply on the first choice.
- In rules, choose the **Story** trigger family for a scene reply or ending. Use the **RPG** triggers for a quest step, reply or completion. Pick the scene or quest by ID. Leave the reply field blank to match any answer or pick the exact wording for one answer. If you rename a reply, review any rule that matches its text. For a link that survives text edits, use a flag.
- To unlock another level from **Night crossing**, choose **A story flag** on the Game Board and select `bell` or `beacon`. These names come from the quest's own replies. The Rules picker also lists flags set by Story scenes, campaign quests and quests in the current area. A suggestion tells you a flag can be set. Use game-wide **Story flags** memory when the flag must reach the Game Board.
- An **Ability Gate** can use `flag:bell`. A level still needs its own completion condition. A story ending records an ending and allows credits. It does not silently complete the remaining levels.
- **Check story paths** reports missing links, unusable groups, conflicting requirements and questionable keys. **Trace paths from this scene** shows one path per reachable destination, assuming no earlier locks outside the chosen start. A trace stops exploring after 4,096 different combinations of scene and locks. It cannot infer every area switch, rule, calendar condition or choice a player makes. Check these in play.

## Companions, friendship and scores

Give each **Companion** a distinct **Companion key**, such as `bram`. Reuse a key only for the same companion encountered later. A name or archetype can still identify an older recruit. Keys make two recruits from one archetype distinguishable. A dismissed recruit can be invited back with the same bond and experience.

A **Party member** and **Minimum bond** refer to one active companion. **First companion** and **Second companion** require two distinct active members. The pair's friendship is the same in either order and starts at zero. A missing member never qualifies, even with a zero or negative threshold. A party has room for two. A score simply named *Bram and Nell* is independent of the pair's friendship. This lets a story work in a game without RPG.

Story scores and pair friendships range from −100 to 100. Avoid `cycle` as a score and `read.`, `open.` and `memory.` as flag prefixes. Those names track journeys, choices and endings.

To let ordinary rules react to a changing story score, declare a saved counter with the same name, leave its range compatible with the score and use game-wide Story flags memory. A local counter can intentionally have a different value. When testing a counter in a quest, zero still counts as a local value.

## Choose what survives

| Progress | Where it belongs |
| --- | --- |
| Level goals | Current level run and its completion rules |
| Named flags | The **Story flags** choice in travel memory. Use game-wide sharing for gates and replies that cross levels. |
| RPG quests and companions | RPG travel memory. Use a campaign quest and game-wide RPG memory across levels. A local quest with the same ID takes precedence in that room. |
| Story history, endings, scores and friendships | Current game file, even while other systems use local travel memory |
| Editor preview, arcade or a game with no save slots | Temporary progress, isolated from standalone collections |

For **New Game Plus**, allow at least two save slots and enable the option in **Story paths**. Choose separately whether to carry story scores, game inventory, pets and battle data, home, pair friendships, hero and companions, and the RPG bag. An older project that bundled supplies with the hero keeps that behavior until edited. Hero carry includes level, skills and equipment. Carrying friendship alone leaves the player to meet the pair again.

After an ending open **Pause → Story**, choose an empty file, review the items and confirm. The first file stays in place. Ending memories and the journey count transfer. Quests, scene reads, ordinary flags, level clears and completion restart. A player who has no unused file or whose browser cannot store data cannot create another journey. Keep the original file and use a fresh slot when available.

## Tune one game

**Game settings → Tune game…** groups movement, RPG growth and difficulty, ranged equipment, shops and magic. The game stores only changed values. A level's explicit setting takes priority. RPG growth rates and loot rates multiply the RPG defaults. Setting the loot rate or the game drop multiplier to zero disables the normal enemy drop roll. A zero fusion window disables spell pairing. Multipliers do not create a magazine or ammunition pool on an unlimited weapon.

**Campaign RPG → RPG defaults** sets the level cap, enemy band, starting level and points, rates and display options. A level can override a value and later choose **Use game default**. A fresh hero starts no higher than the cap. A lower cap in a later area does not erase levels already earned. Turning off the game-wide RPG switch retains the defaults for levels with local RPG content. The saved defaults alone do not activate RPG in an empty room. A travelling hero can still bring RPG into a new area when travel memory is enabled.

Turn **Map screen** off to hide the Journal map and its fast travel destinations. **Minimap** controls the small in-play map separately. Turning **Rarity beams** off removes the beams without changing the loot rate.

A game switch applies across the project. Local kit parts, settings, dialogue and rules can still require a kit in a particular level. A standalone level's kit switches stay with that level file. Converting a level to a new game copies the switches once. Later project switches control the project.

## Play controls

Use arrow keys and Enter to choose a reply. Escape defers an RPG question. Open the Journal with **G** under default bindings. Select **Quests**, pick the quest and activate **Answer now**. You can also press **F** when the Journal shows the answer shortcut. Tab and Shift+Tab move among replies or the controls in an open Journal or Story page. Click a reply to choose it directly.

A standard-layout controller uses the D-pad or left stick to move, **A** to accept and **B** to back out. The Journal also uses **LB / RB** to change tabs. Release a held button after opening a menu or connecting a controller. This prevents a single press from accepting two choices.
