# Where should makers build a mission?

**The Build 35 decision is still open.** Keep Level Settings → Goals, Exploration and RPG → Quests separate until the maker chooses a direction. Build 43 adds explicit links between these tools, dialogue, Story paths and rules. It keeps the three kinds of progress distinct.

## A tiny level at Lantern Pier

Give two townsfolk the tags `east` and `west`. In **Level Settings → Goals**, add **Talk to someone** twice. Enter each tag in **Who (tag)** and use **Pier rounds** as the quest name for both goals. Choose **All goals**, **At level start** and **All at once**. Add **Take a photo** with **Optional side quest** if you like.

Both conversations count in either order. Talking to the same person again leaves the other box empty. Finishing both clears the level after a short pause. To require a final walk to the exit, also add **Reach the goal** and place a Goal Star. This checklist works without RPG, combat or a campaign.

## A branching campaign at the same pier

1. Open **Game Board → Settings → Game settings → Story paths…** in a game with no existing scenes. Select **Use The last ferry**, then **Apply changes**. The example supplies seven scenes.
2. Open **Pause → Story** while playing the game. Nell has one ferry seat. **Send the medicine** sets `keeper_saved` and adds 15 Mercy. **Stay until dawn** sets `beacon_lit` and adds 10 to the score named *Bram and Nell*. **Watch the sunrise** records the ending *A light across the water*. On another file, **Let Bram sail** and **Wait for calmer water** lead to *A quiet shore*.
3. Place an **Exploration → Ability Gate** with **Needs** set to `flag:beacon_lit`. The gate opens when that flag turns on. Its **Stays open** option remembers the opening across retries. Clearing a flag leaves a door that has already opened in its current position. Use a Close or Lock rule if the design requires an immediate reversal.
4. For an optional character quest, open **Game settings → Campaign RPG → Quests and defaults…**. Build a **Choice** step, name its destinations, and set or clear flags on each reply. A scene can start a quest by ID, or advance an active one to a chosen step. Use the same companion keys, score and location requirements on either kind of reply. For continuous RPG progress, enable RPG throughout and use game-wide RPG travel memory.
5. The example's *Bram and Nell* score works even in a game with no party. To require both actual companions, give the two recruits distinct **Companion key** values and use **First companion** and **Second companion** under **Requirements**. Their friendship starts at zero. A requirement for one person's bond is separate.

A story ending records a choice. A gate changes access. A level goal clears the level. The maker decides how they connect.

## Four possible directions

Read the [pros and cons with both examples](Pros-and-cons.md). An editor is the screen used to build a mission. Tracking is how the game remembers what happened during play.

| While you play ↓ / While you build → | Separate screens with shortcuts | One mission editor |
| --- | --- | --- |
| **Each system keeps its own records** | **A** · Separate screens, separate tracking | **C** · One screen, separate tracking |
| **One system keeps all the records** | **B** · Separate screens, shared tracking | **D** · One screen, shared tracking |

The decision is open. This checkpoint keeps the existing screens, save fields and rules for level goals, gates and character quests.

## Compatibility examples

| Exercise | Expected result | Evidence in Build 43 |
| --- | --- | --- |
| Meet the two townsfolk in both orders, repeating the first talk | One level clear after the second person, optional photo untouched | Real World and NPC panels in `story43.mjs` |
| Start a grouped goal and a same-named RPG quest from dialogue | Each qualified action and condition hits its intended target. An older unqualified action retains RPG-first lookup | Real dialogue tree and picker data in `story43.mjs` |
| Open a flag gate, clear its flag and retry | Flag readers agree immediately. Only the remembered gate stays open after retry | Two Ability Gates in `story43.mjs` |
| Dismiss a companion, recruit them again, travel and reopen the file | Pair requires both people. The saved bond and pair score survive | Two placed recruits, two levels and a session save in `story43.mjs` |
| Save at a choice with no nearby vendor, reload, defer and reopen it | The player still decides. Rewards fire once for a completed quest | Node branch checks and offline Chromium |
| Carry seven different progress categories into New Game Plus | Only selected progress and ending memories transfer. The original file remains complete | All 128 switch combinations with constructed records in Node, plus a narrower browser flow |

See [the audit](audit.md) for migration boundaries and the difference between scripted cases, browser input and outstanding human checks.
