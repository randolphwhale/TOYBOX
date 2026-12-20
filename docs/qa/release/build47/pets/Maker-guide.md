# Windward Club

Two short courses teach pet training, a companion and two ways of choosing a new form. The game is original Toybox content. [Import Windward Club](windward-club.game.toybox) as a game and use a new file. Your browser keeps play progress separately from the exported game. The two courses also work as editable examples.

## Play for the two pennants

1. At **First light**, go forward to **Starter Pedestals**. Pick Tumblet, Heximp or Deckcrab. Check its four moves and confirm again. If you close the picker, interact with the pedestal to reopen it.
2. Open **Pause → Pet party**. Choose **Walk with me** to keep a particular partner beside you. **Lead the party** changes who goes into battle first. **Training & evolution** includes styles, treats and missed lessons in this game. For a small experiment, compare Tumblet's **Power** and **Sprint** stats.
3. Meet Ivy near the pedestals. Recruit her through dialogue. Open the **Journal** with G in the default controls. **Character** lets you buy attributes and take the points back. In **Party**, pick **Tempo** if you prefer frequent healing or **Craft** if you want stronger healing. Ivy helps out in the world. Your pets fight the trainer battles.
4. Follow the coins across the bridge to Nix. Picking up three completes an optional quest. Speak to Nix for the trial against Cometpup. In **Fight**, read the move's type, uses and effect. **History** and Back let you review the turn without committing. Win to earn your first pennant.
5. At level 6 the starter has a fifth lesson. Compare an old move before replacing it. You can also keep all four. When offered a form, choose **Wait for now** to carry that decision forward. On the clear card, choose **Next: Two pennants**.
6. At **Two pennants**, pause and open **Pet party → Training & evolution**. Try **Review moves** before evolving, since a new form may have different lessons. For Tumblet, compare Tendril Lash to Pulled Punch. Then open **Evolution**. The new course only offers evolution here, even after a battle.
7. Visit the pool next to Pet Storage. It restores the team, including move uses. Across the headland a **Legend Ring** holds a shimmering Deckcrab. Choose **Befriend** and check the Feast Basket preview. Three hearts recruits it. A capture or a victory clears this ring for the file.
8. Follow the second coin trail across the other bridge. Rest at the second pool as needed. Challenge Captain Rue, who sends out Flitwing and Cometpup. Beat both to earn the Windward Badge. **See the ending** takes you to the credits. For a longer challenge, revisit the trainers and read their rematch plans.

With default keyboard controls, interact using E, move between choices with arrows and confirm with Enter. Escape goes back. Numbered cards accept their matching digits. Tab and Shift+Tab traverse buttons. In a forced replacement, choose a fit reserve before play can continue. Use the displayed bindings if you have changed controls.

## Try a small edit

In the game settings, open **Pet moves…**. Select **Tumblet**, set the preview level to 6 and compare its moves with **Preview saved party members**. Under **Growth for Tumblet**, lower the cap to 5. This limits new Tumblets and their future gains here. A saved level 6 Tumblet keeps its level. Use **Reset** by the cap to inherit again. **Cancel** discards the draft. **Apply changes** commits the game settings.

Open the second course in the builder. In **Level Settings → Kits → Pet growth and moves…**, select **Deckcrab**. Try moving Undertow from 6 to 5. Look at the preview for a new level 5 Deckcrab. The new list only applies here. You can undo a committed area edit in the builder. Start a fresh file to test a new capture in a ring already cleared in your original file.

### How growth is resolved

A more specific value at the current scope wins. Unset fields inherit one at a time. The order is game defaults, game species, area defaults, area species. For example, Windward sets a level cap of 10. The second course sets 9 and its Deckcrabs use 7. Changing one cap leaves the other inherited fields intact.

| Control | Original default | Effect |
| --- | --- | --- |
| Level cap | 50 | Limits newly made pets and future level gains. Visitors keep earned levels. |
| XP needed | 1× | Changes the cost of the next level. Stored XP travels with each pet. |
| Wild XP and Trainer XP | 1× and 1.5× | Scale the recipient's reward. Zero disables that source. A successful befriend gives wild XP. |
| Bench share | 0.5× | A fit reserve earns this fraction of a participant's share. Fainted pets earn no XP. |
| Evolution | Automatic | Also available as Ask after battle, In Party only and No evolution here. |
| Choose training | Off | Lets the player switch styles between battles. The chosen style travels with the pet. |
| Review moves | Off | Makes earlier lessons for the current species available in Party. |
| Raise together | Off | Adds walking and combat practice and lets the player share treats in Party. |
| Ride in karts | Off | Adds a rear carrier for the visible walking pet on supported karts. |
| No battle items | Off | Suspends the bag, befriending and held items for both teams. |
| Inverse types | Off | Reverses strengths and weaknesses. Type immunities become weaknesses. |

The last two settings affect a whole battle. They appear on game and area defaults. A trainer can also supply a field rule. Enable the battle kit or place a battle piece where play needs it. A saved team can accompany the player into an ordinary course without any battle pieces.

**Move lists**. Find a move by name or type, add it at a level or edit an existing row. The up arrow reorders moves learned at the same level. Set at least one first-level move. New pets with a custom list take the latest four eligible moves. Explicit trainer moves take priority. **Borrow another species’ move list** copies its rows once. **Restore species** removes this scope's custom list, routes, growth settings and call for the selected species. Default pets can start with varied moves, so their preview can be an example.

Changing a list leaves a saved pet's current moves and remaining PP in place. New lessons are checked at future levels. Swapping a depleted move out and back in restores its old remaining uses. Visit a Rest Spring to replenish them. The saved-party preview reads matching party members on this browser, including local parties. It does not edit a save or list pets in boxes.

**Routes**. Each existing evolution route can inherit a threshold, use level 1–50 or be set to Never. If two branches are ready, Automatic uses the pet's upbringing. A spicy treat adds two Fiery points, a sweet treat adds two Gentle points. A participating win adds one Fiery point and 50 walked metres add one Gentle point when Raise together is active. Ties use a stable choice for that pet. Party shows the leaning. Only eligible routes can be selected. In Ask after battle, postponing keeps the choice available in Party.

**Four-note call**. Use **Choose notes** to assign pitches from C1 through C8. Tumblet starts here with C4, E4, G4, C5. Inherit uses the outer setting. Automatic clears a specific call at this scope. Assigned calls travel with the pet through saves and evolution. Playback depends on the music tools in your build.

## Raising and battle choices

| Style | Gain | Tradeoff |
| --- | --- | --- |
| All-round | Natural stats | No change |
| Power | Might +12% | Guard −10% |
| Focus | Flair +12% | Will −10% |
| Sprint | Zip +12% | Guard and Will −8% |
| Shelter | Guard and Will +10% | Zip −15% |

Styles apply after upbringing. The comparison shows rounded stats so a level 1 pet still experiences a tradeoff. Changing styles leaves HP and party order alone.

With **Raise together**, your walking partner earns Zip from grounded strides, even if you hide its model for a tricky jump. A participating pet still fit after a win earns Might. Hits survived from enemy moves in a successful fight contribute Guard. A shared treat contributes Heart. Sweet adds Will and spicy adds Flair. In the wild, flavored treats retain their special effects even with Raise together off. Their influence counts if a different tool finishes the capture. Reusable nets stay in your supplies.

The summary shows the recorded amounts and percent bonuses. Each stat is capped at +12%. All six share a +24% ceiling, so gaining in one can dilute the others. Bonuses apply before rounding. A single snack may change the percentages without moving an integer stat yet. Sharing food cannot restore HP.

### Held items and rewards

Pick a species in **Pet moves…** and open **Growth for** that species. **Held item** equips new pets of this species, including starters, gifts, trainer opponents and wild encounters. Each of the 70 choices shows its effect. In **Pet growth and moves…** for one area, use **No item** to start those pets empty or **Inherit** to follow the game setting again.

Existing pets keep their equipment when they travel, evolve or load a file. Temporary swaps, theft and one-use effects last through the current battle. The original equipment returns afterwards, even when you befriend a wild pet. Look for the item under the starter’s moves, in its Party profile or in **Preview saved party** in the editor.

* **Chunky Vest** boosts Will and blocks Support moves. Check the preview before putting it on a species that relies on healing or status moves.
* **Racing Stripe**, **Bold Bandana** and **Thinking Cap** each trade a stat boost for committing to one move. Switch to reset that choice or choose again when the move runs out of PP. **Tomb Seal** and **Butterfingers Field** temporarily suspend both effects. Losing or throwing the item frees the pet. The Moves panel names the item, seal or condition blocking an action.
* A **Share Bell** gives a fit reserve one full participant’s share of XP without reducing the shares of active pets. It works even with Bench share at zero. A bell does not earn combat practice for a reserve.
* A **Lucky Coin** doubles a trainer’s coin prize if the holder took part. This includes the rematch prize. Sending out a second holder cannot double the prize again.
* **Prize Toss** scatters coins once per user. You collect the scattered coins after winning a trainer battle, winning a wild encounter or befriending a wild pet. The **Coin Nose** ability doubles what its user scatters. Lucky Coin only applies to the trainer’s prize.
* **No battle items** suspends Share Bell, Lucky Coin and Training Weights. Remaining move effects, abilities and the ordinary bench rate still apply.

### Travel, visibility and storage

* **Walk with me** pins one fit pet independently of the battle order. **Follow the lead** returns to the first fit party member. A fainted pin rests until healed. **Hide follower** hides the model. A walker cannot press switches, block doors or start a fight. In Home it can signal a nearby star crack. The player still has to dig.
* Turn on **Ride in karts** to take a visible partner along on a Racing Kart, a regular Kart or one of the six drift karts. A pet riding in the basket does not earn walking distance or change handling. Dismount to resume walking. Other mounts hide the follower.
* When a Cat Nest or Puppy Basket invites your pet to rest, a visible walking partner can hop onto the cushion. It wakes after a few seconds or when you leave. A hidden partner can be healed without reappearing.
* A tameable creature can join both the **Pal Den** and your **Pet party**. One active Pal keeps its own abilities and model. **Hide follower** leaves that Pal active. Send it to the Den to see its battle form walk beside you instead. The two training records stay separate. New battle partners use the local species level cap.
* A party holds six pets. **Pet Storage** has eight boxes of 24. A full party sends a new friend to the first box with space. The offer names the box before you spend anything. When every box is full, Befriend is disabled.
* In Party or Storage, use Page Up and Page Down to read longer pet summaries. The arrow buttons beside **Details** do the same thing. The detail view keeps the selected pet while you read.
* In storage, pick a pet, change boxes with Q or R and choose a destination. Occupied slots swap. Empty slots append to the compact list. Moving a pin into a box lets the lead take over. Press Escape to undo a selection and return to its box. Release has a separate confirmation. While it is open you can only keep or release that pet. Leave at least one pet in the party.
* Areas with their own memory can have separate teams. In a project with area maps, the default scope for pets on a map is the level. Set **Pets and battles** to game-wide memory to carry one party between separate mapped levels. A separate level or area record loads its own party, trainer progress and storage.

### Finding a species in the builder

Open the pet name on a placed **World Pet**. The catalogue opens on the current species. Type a name, role, or number such as **#23** for Heximp. You can also pick an element in **Pet type**. Names and types are selectable while the illustrations load. Press Down from the search field to reach the cards. Use arrows and Page Up or Page Down to browse. Enter chooses a card. Escape leaves the old species in place.

## Hero attributes and companions

Open game settings and choose **Quests and defaults… → RPG defaults**. For an area use the RPG editor's **Settings** tab. Enable RPG wherever the world needs hero progression. The Exploration tools and level objectives are independent. These options can be used without pet battles.

In **Hero attributes and XP sources**, choose **All heroes** or one named hero. Area values take priority over game values. Within each scope the hero-specific field wins. Reset one field to inherit it, or use **Reset hero** to remove that hero's overrides at this scope.

* Might, Aim, Spark, Grit, Zip and Luck start at 3 by default. **Base** sets starting strength, **Cost** sets the price of a purchase and **Limit** counts purchases. Blank allows unlimited purchases. Zero prevents further purchases. Already bought points remain.
* At **Journal → Character** the purchase button shows the real price. **Take back stat points** refunds what you paid, even after travel or a price edit. Old purchases without price records refund one point each.
* **Defeats**, **Quests**, **Loot and items**, and **Dialogue and rules** have separate multipliers. Each combines with the overall XP rate, Tune game and any player bonuses. Zero disables that source. The editor previews an award of 100 before gear, skills and buffs. Windward's first optional quest gives 40 × 1.5 = 60 before bonuses. Its second course gives 40 from a rule worth 80.
* **Companion training** defaults to Classic, with bond and hero level. Other modes add five ranks. At the default pace the thresholds are 0, 80, 260, 560 and 940 companion XP. Each extra rank adds 4% to regular hit strength and cuts 2% from skill recharge time. The default share is 70% of the hero award. Active training can continue at the hero's level cap.
* On a placed **Companion**, set **Training** or **XP share** to override the project for that individual. The overrides travel with the companion. A share of −1 inherits. Use 0 for none or 1 for the full award. Windward gives Ivy 1. Give returning companions the same **Companion key** wherever they appear.

With **Player chooses**, open **Journal → Party**. Steady keeps balanced attacks. Drive boosts regular hits by 18% with 20% longer skill waits. Tempo cuts waits by 20% with 13% weaker regular hits. Craft boosts the special effect by 25% with 12% weaker regular hits. The Journal shows each current skill's effect and cooldown. Fixed modes let a maker choose a practice for the player.
