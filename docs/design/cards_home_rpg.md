# Cards, Home/Cosy Life and the RPG Layer (Wave B design)

Scope: three opt-in kits a maker switches on per game (`GameProject.systems.{cards,home,rpg}`) or per level (`level.ext.{cards,home,rpg}`), and how they plug into the Game layer and the existing satchel / making / shop / objectives / npc systems. Everything named here is original. Priorities: **P1** must, **P2** should, **P3** nice.

Contents: 0 Audit - 1 Shared foundations - 2 Trading cards and Shelf Scuffle - 3 Cosy mode - 4 RPG layer - 5 Integration map - 6 Dependencies, hooks, build order, QA.

---

## 0. Audit: what exists today (read from src/systems/*)

| Area | File(s) | What is really there | Where it is thin |
|---|---|---|---|
| Bag | `systems/satchel.js` | 10 materials (`MATERIALS`), items = `brick` + 6 `trap_*`; 27 recipes over 6 tabs; drops from breakables (`BREAK_DROPS`, 9 styles) and foes (`FOE_DROPS`, 2 materials per franchise). | Lives on the play session only ("gone when you leave play mode"). No item categories, no stack rules, no selling, no equipment, no food. Recipes are flat `cost -> give`; no stations, no discovery, no quality. |
| Build-in-play | `systems/making.js` | Ghost placement engine: 0.5 m grid, 90 degree yaw steps, 3 anchors (`ground`/`level`/`step`), green/red validity with a reason, dismantle with refund. 8 pieces, 6 gadgets. | `MAX_PLACED = 48`, pieces vanish on restart, no wall/surface/ceiling anchors, no free cursor (ghost is glued in front of the hero), no persistence, no catalogue beyond 14 things. This is the seed of decorate mode but is not one. |
| Shop | `systems/shop.js` | `makeStall` vendor, stock string `give:price[xqty]`, `auto` fills from franchise gear/spells; grants gear, spells, heart, key, mana or spawns a part. | 4 slots per stall, "Per-level economy: nothing persists", buy only, no rotation, no categories, no previews, prices from a 3-entry `PRICES` table. |
| Wallet | `play/GameState.js` | `sparks` per level; hearts 3 (max 6); 100 coins = +1 heart. | No persistent wallet, no numeric HP, no stats of any kind. |
| Quests | `systems/objectives.js`, `ui/hud/questlog.js` (37 lines) | 12 objective types (reach_goal, collect, defeat, score, pins, race, survive, deliver, talk, fetch, escort, photo). "Quests" = objectives sharing a `group` name, gated by lettered channels (`activate`, `reward`). | No ordered steps, no branches, no persistence across levels, no rewards beyond sparks and a channel, quest log is a flat list. |
| Townsfolk | `systems/npc.js`, `franchises/_base/quests.js` | `defineNPC`, shared villager rig, `'|'`-separated lines with `{Label>Channel>Reply}` choices, props for one quest per NPC (`quest/busy/done/thanks/wants/escort/shop`), `wander` radius. | No dialogue graph, no conditions, no memory, no schedule (they wander a disc forever), no friendship, no gifts. Panel input is edge-read per substep (`readEdges`, PLAN3 1.9). |
| Combat numbers | `systems/combat.js`, `parts/enemies_base.js`, `systems/loadout.js` | Hits carry `damage` (default 1) against enemy `hp` (default 1) with resist/weak by hit kind; inventory = up to 4 hand items + 1 back item. | No attack/defence stats, no levels, no armour slots, no rarity, no loot tables (drops are 2 fixed materials per franchise). |
| Pals | `systems/pals.js`, `systems/hatchery.js` | Taming, 4 verbs, XP to `MAX_LV = 15`, two-branch evolution, roster of 12 persisted in `toybox.pals.v1`. | The only levelling in the game; not connected to the hero. |
| Heroes | `systems/heroes.js` | 17 heroes, one passive each (16 passives + Classic) applied through `player.tuningMods`. | One fixed passive; nothing to earn or choose. |
| Collecting | `systems/stickers.js`, `core/Collection.js`, `gfx/thumbnails.js` | Sticker Book feats (persistent), franchise tokens and Field Guide "seen" ids, 96 px part thumbnails with an LRU of 400. | No cards, no binder, no duplicates/dust, no trading. Thumbnail LRU (400) is smaller than a 600-card set. |
| Fishing, bugs, digging, garden, home | - | `gear_pal_bug_net` exists but only tames; `pal_dig_spot` exists but only a dig-verb pal can open it; "fishing" appears only as tide decor. | Entirely absent as player activities. |
| Persistence | ~15 scattered `toybox.*.v1` keys | Each system saves alone. | Nothing is per game or per save slot. GameSave (PLAN3 3.7) fixes this; every kit below writes only through `ctx.save`. |

Honest summary: the three kits are new, but each has a real seed to grow from (making.js placement, satchel bag, npc hub panels, objectives reporting, hatchery XP, thumbnails). The design below reuses those seeds instead of building parallel systems.

---

## 1. Shared foundations (build once, used by all three kits)

### 1.1 The Bag (satchel becomes the one inventory) - P1
`ctx.bag` replaces the private map inside satchel.js (satchel keeps `S.count/add/spend` as thin wrappers so nothing breaks).

| Item class | Examples | Stack | Stored in |
|---|---|---|---|
| material | the 10 existing + 8 new (section 3.10) | 999 | `save.inventory.mat` |
| consumable | food, tonics, throwables (4.5) | 20 | `save.inventory.use` |
| catch | fish, bugs, relics (individual size/quality kept for records only; bag keeps counts) | 99 | `save.inventory.catch` |
| furniture | every furniture id | 99 | `save.home.stock` |
| key item | quest items, tools, licences | 1 | `save.inventory.key` |
| card | never in the bag; lives in the binder | - | `save.cards` |
| gear | weapons/tools stay in `ctx.equipment`; spares sit in `save.inventory.gear` with their rolled affixes | 1 | `save.inventory.gear` |

API: `bag.add(id,n,{silent})`, `bag.take(id,n)->bool`, `bag.count(id)`, `bag.list(class)`, `bag.onChange(fn)`, `bag.sellValue(id)`. Item records come from one registry `defineItem({id,class,label,desc,icon,value,use?,tags})` (new, in `systems/items.js`); furniture/fish/bug/crop/card definitions register through it so shops, loot tables, quests and rules can name any of them with one id space. Without a GameSave (a plain level in the editor) the bag is session-only exactly as today.

Bag screen (Tab): tabs Materials / Use / Catches / Key / Gear; quick-use ring of 4 consumables on a hold key; all navigation through `MenuNav` (PLAN3 3.9).

### 1.2 Persistent wallet - P1
Sparks become `save.sparks` when a game is running (GameState mirrors it; per-level behaviour unchanged in sandbox). Second currency only inside the card kit (Lint, section 2.6). No other currencies: fish, bugs and crops sell for sparks.

### 1.3 The Placer (making.js generalised) - P1
Extract the ghost/validity core of making.js into `createPlacer(ctx, {catalog, grid, yawStep, anchors, bounds, costFn, onPlace, onRemove, persist})`. The Wand of Making and Trap Kit become two clients; decorate mode (3.2), garden plots (3.9) and furniture display are further clients. New anchors: `wall`, `surface` (on top of furniture tagged `top`), `ceiling`, `rug` (floor layer under everything), `water` (floats). New cursor mode: free cursor on the grid driven by move keys / mouse instead of "in front of the hero".

### 1.4 NPC roles - P1
One townsfolk actor, many optional roles set in the props panel as collapsible sections (stored in `props.$role`): `villager` (3.12), `duelist` (2.13), `trader` (2.7), `shopkeeper` (existing `shop`), `questgiver` (4.6), `companion` (4.10), `trainer` (battle kit, see battle.md), `curator` (3.11). Roles add choices to the root of that NPC's dialogue tree automatically ("Fancy a Scuffle?", "Got anything to trade?").

### 1.5 Activity result card - P2
One shared "you got it" presentation (`ui/hud/gotcha.js`): item spins up from the world, name + one-line flavour + "NEW" stamp + record line ("Biggest yet: 41 cm"), 0.9 s, skippable, never blocks movement after 0.4 s. Used for fish, bugs, relics, cards from packs (single-card variant), furniture, quest rewards. Consistent juice is what makes collecting feel generous instead of rote.

---

## 2. Trading cards and Shelf Scuffle

### 2.1 Pillars
1. Every card is a toy you have met: art is the live part thumbnail, name is the part label, so the set grows automatically with the registry.
2. Collecting is earned by playing levels, never by grinding one menu.
3. The card game is a real game with its own identity: **a shelf with four slots and two edges**. Position, shoving and falling off the shelf are the heart of it.

### 2.2 Card generation from the registry - P1

Pipeline (`src/cards/gen.js`, run at build into `cards.manifest.gen.js`, re-runnable at runtime for late defs):

1. **Select**: per franchise take 36 defs by a scored pick (unique silhouette first: enemies, bosses, characters, mounts, vehicles; then gear/spells; then contraptions; then 2 landmark land/sky pieces). A hand-kept `CARD_PICKS[franchise]` list overrides the scorer and is the source of truth once frozen. Plus the 30-card **Shelf Basics** set (2.11). Target **606 cards** (16 x 36 + 30); further sets can be added by a maker (2.13).
2. **Type** from category:

| Part category | Card type | On the shelf |
|---|---|---|
| enemies, characters, mounts, vehicles | **Toy** | Unit with Power / Health in one of 4 slots |
| gear, spells, powerups, items | **Trick** | One-shot effect |
| contraptions, obstacles | **Gadget** | Fixture attached to one of your lanes (one per lane) |
| land, water, sky, logic (2 per franchise) | **Scene** | Global rule; one Scene in play, a new one replaces it |

3. **Cost and stats** (first draft, then hand-tuned): cost 1-8 from `tier`, enemy `hp`, `size` volume and boss tags. A Toy gets a budget of `2 x cost + 1` points split between Power and Health by silhouette (tall/heavy leans Health, fast leans Power). Each keyword spends points (table 2.9). Tricks/Gadgets/Scenes pick an effect template by tag (table below) with magnitude scaled to cost.
4. **Keywords from tags** (automatic draft):

| Def tag / trait | Keyword | Def tag / trait | Keyword |
|---|---|---|---|
| flying, hover, craft | Floaty | spiky, thorn, cactus | Prickly |
| shield, armoured, knight | Armour | ice, snow | Freeze |
| fast, dash, vehicle | Zippy | fire, lava | Scorch |
| ranged, turret, cannon | Zap | water, squirt | Soak |
| boss, giant, size >= 3 m | Giant or Trample | ghost, undead | Haunt |
| spring, bouncy | Bounce | sticky, goo, web | Sticky |
| stealth, ninja, hidden | Hidden | clockwork, wind-up | Wind-up |
| charge, ram, stampede | Shove | mirror, reflect | Mirror |
| team, sports | Cheer | food, treat | Snack |

5. **Rarity**: per franchise 14 Common, 10 Uncommon, 6 Rare, 4 Epic, 2 Legendary. Rarity is **complexity and uniqueness, not raw strength**: Commons have at most one keyword; Uncommons two; Rares one bespoke line; Epics and Legendaries have hand-written rule text and may break a rule of the game. The 4 Epics + 2 Legendaries are the franchise's "6 legend cards" (PLAN3 section 5): its two bosses (Legendary), two minibosses, its hero and its signature vehicle (Epic).
6. **Flavour line**: `def.description` trimmed to 70 characters; Epic+ get a written quip.
7. **Freeze and lint**: the manifest stores `{id, def, type, cost, pow, hp, kw:[...], text, rarity, set, n}`. `dev/qa/cards.sim.mjs` plays 50k AI games; any card with win-rate contribution above 56% or below 42% when drawn is flagged. `originality.lint` runs on names.

Card face (DOM/CSS, no canvas text): franchise-coloured frame with its glyph, cost battery top-left, art window (thumbnail rendered at 192 px into a per-franchise atlas, cached in memory by set so the 400-entry thumbnail LRU is not thrashed), type line, keyword chips with hover/focus tooltips, Power (left, fist) and Health (right, stuffing heart), rarity gem, set number "tide 17/36". Foil = animated diagonal sheen + parallax tilt following the mouse; Legendary art breaks the frame.

### 2.3 Rarities and foil

| Rarity | Gem | Pack odds per ordinary slot | Deck limit | Shred to Lint | Craft from Lint |
|---|---|---|---|---|---|
| Common | grey button | 70% | 2 | 5 | 20 |
| Uncommon | green button | 22% | 2 | 10 | 50 |
| Rare | blue marble | 6.5% | 2 | 25 | 120 |
| Epic | purple jewel | 1.3% | 2 | 60 | 300 |
| Legendary | gold star | 0.2% (see pity) | 1 | 150 | 800 |

Foil: any card can be foil (1 in 12 per slot; guaranteed 1 per Deluxe pack). Foils are the same card in play, count toward the same deck limit, shred for double, and fill a separate foil socket in the binder page. Foil crafting costs triple (P2).

### 2.4 Packs earned in play - P1

A pack holds 5 cards: 3 ordinary slots, 1 slot Uncommon-or-better, 1 slot Rare-or-better. Pity: a Legendary is guaranteed within every 30 packs of the same line, an Epic within 8. Duplicate protection: the Rare+ slot prefers cards you own fewer than the deck limit of.

| Pack line | Contents | How it is earned |
|---|---|---|
| Franchise booster x16 (e.g. "Brinebeard Booster") | Only that franchise's 36 | Clearing a level whose dominant franchise matches; that franchise's vendor stalls; its duelist |
| Shelf Basics pack | The 30 basics | Tutorial, first three duel wins |
| Critter pack | Toys only, any franchise | Taming 5 pals; hatchery milestones |
| Workshop pack | Tricks + Gadgets | Crafting 10 things at a satchel bench; garage/stable milestones |
| Postcard pack | Scenes + landmark cards | Photo objectives, museum donations |
| Boss pack | Rare+ only, 3 cards | Defeating a boss the first time (per save) |
| Daily Box pack | Mixed, 1 foil chance x2 | Finishing the Daily Box (boxgen.js) once per day |
| Deluxe pack | 5 cards, 1 guaranteed foil, Rare+ slot x2 | Sticker Book page completed; level medal gold; maker reward |

Where packs come from in a level (all maker-placeable or rule-driven):
- `card_pack` pickup part (props: `line`, `count`, `$pid` so it is one-time per save).
- `card_single` pickup (a specific card or "random of rarity X"); hidden-collectible use.
- Rule action `give {item:'pack:tide'}`; quest rewards; shop stock `pack_tide:40`.
- Drops: bosses always; elites 5%; `card_capsule_machine` part (spend sparks, capsule rolls out physically and you kick it open).
- Level-clear card (Game layer `LevelClear.js`): one pack on first clear, one more for all-collectibles.

Pack opening (juice): the foil wrapper is a physical object on a table; hold to tear along the top (progress bar is the tear itself), cards fan out face-down, rarity is hinted by the back's glow before the flip, flip one by one (key/mouse) or "flip all"; NEW stamp; duplicates beyond the limit slide into the shredder with a Lint counter tick. Skippable in one press. Sounds: tear, flip pitch rising by rarity, a chord for Legendary.

### 2.5 Binder - P1

- Opens from the pause menu, a `card_binder` furniture/part, or the Toy Chest at home.
- One spread per set (16 franchises + Basics + maker sets), 9 pockets per page, cards in set-number order; unowned = grey silhouette with the set number and a "where to find" hint once seen in a duel.
- Filters: type, cost, rarity, keyword, owned/missing/foil, "can craft"; text search over name and rule text.
- Set completion meter per franchise with three rewards: 18/36 = that franchise's card sleeve (deck cosmetic); 30/36 = a play mat (duel table skin) and a furniture poster; 36/36 = the franchise's foil Legendary of choice and a Sticker Book sticker.
- Card detail: big card, 3D turntable of the actual part behind it, "Seen in: level names", record of wins with it.
- Deck builder inside the binder: 8 deck slots per save, 20 cards, up to 2 franchises + Basics, curve histogram, legality check with plain reasons, "Auto-finish" (fills to 20 from owned cards by curve), import/export deck as a short text code (text only, no network).

### 2.6 Lint (dust) and crafting - P1

- **Lint** is the fluff left when a card is shredded. Extras beyond the deck limit auto-shred on opening (toggle); any card can be shredded by hand (confirm inside the binder UI, not `confirm()`).
- **Stitch a card**: pay Lint (table 2.3) for any card you have *seen* (owned once, faced in a duel, or shown by a trader). Unseen cards cannot be crafted: you must meet the toy first. This keeps exploration relevant.
- **Trade-up Loom** (P2, `card_loom` part): feed 5 cards of one rarity from one franchise, get 1 random card of the next rarity from that franchise.
- **Restitch** (P3): pay 30 Lint to reroll one card of a just-opened pack into another of the same rarity.
- Lint is also granted directly: 10 per duel win, 25 per first win against a duelist, 5 per "Shelf Teaser" puzzle.

### 2.7 Trades - P1 (NPC), P3 (player codes)

- **Trader role** on any townsfolk: props `wants` (a card id, or a filter such as `rare tide toy`), `offers` (card id / filter / pack line), `stock` (how many times), `refresh` (never / daily / per visit), `fair` (0-2: generous, even, shrewd). The trade card shows both cards side by side and what you would have left.
- **Swap Board** part (village notice board): 3 rotating offers generated from the save's seed and the game day: "2 Commons of fern for 1 Uncommon of fern", "any Epic for a Deluxe pack", "this exact card for that exact card".
- **Wandering Collector** (P2): an NPC that appears in a hub on some game days and wants the cards you have most spares of; pays in sparks or Lint.
- **Friend trade slips** (P3): export a one-card "slip" code; importing it grants the card flagged "gifted" (not shreddable, not tradeable again). The sender's copy is removed on export. No network involved; it is a text code like level sharing.

### 2.8 Shelf Scuffle: the rules - P1

**Setup**
- Each player has a **Shelf** of 4 slots in a row. Your slot 1 faces their slot 1: four **lanes**. Slots 1 and 4 are the **edges**.
- Each player has a **Toybox** with 20 Stuffing. Reduce the other Toybox to 0 to win.
- Deck: exactly 20 cards, up to 2 copies of a card (1 if Legendary), from at most 2 franchises plus Shelf Basics.
- Opening hand 4. One mulligan: put back any number, redraw that many. The second player also gets a **Spare Battery** (a 0-cost Trick: +1 Battery this turn).

**Turn**
1. **Wind**: gain Batteries equal to the turn number (max 8). Unspent Batteries are lost. Wind-up counters tick; start-of-turn statuses resolve.
2. **Draw** 1 card (the very first turn of the game skips this). Hand limit 8; drawing from an empty deck costs 1, then 2, then 3 Stuffing.
3. **Play**: in any order, any number of times while you can pay:
   - play a Toy into an empty slot of yours (it arrives **Boxed**: it cannot attack this turn);
   - play a Trick; play a Gadget onto one of your lanes (one Gadget per lane per side; a new one replaces the old); play a Scene;
   - **Nudge**: once per turn, pay 1 Battery to slide one of your Toys into an adjacent empty slot.
4. **Scuffle**: your lanes resolve left to right (1 to 4). In each lane your un-Boxed Toy attacks: it deals its Power to the Toy opposite, or to the enemy Toybox if the lane is empty. **Only the attacker deals damage** (no automatic strike-back; that is what Prickly is for). Damage stays on Toys. A Toy at 0 Health **Topples** (goes to the discard pile).
5. **Tidy**: end-of-turn effects; "this turn" bonuses end; your Toys un-Box.

**The shelf edge**: a Toy that is Shoved past slot 1 or slot 4 **falls off the shelf**: it returns to its owner's hand **Dented** (costs 1 more for the rest of the game) and loses damage and statuses. Shoving a Toy into an occupied slot pushes that neighbour too. This is the signature of the game: where you stand matters as much as what you are.

**Statuses** (shown as chips on the Toy): Boxed, Soggy (-1 Power; takes +2 from Zap), Burning (1 damage at its owner's Wind, N turns), Frozen (skips its next attack), Stuck (cannot be Nudged, Shoved or Bounced until its owner's next Tidy), Dented, Buried.

**Length target**: 7-9 turns, 4-6 minutes against AI. All hidden information is the hand and deck order; all randomness is the draw plus cards that say "random" (seeded, so replays and `cards.sim` are deterministic).

Why these choices (sift notes): no strike-back and persistent damage make the attacker's choice of lane decisive and keep the maths readable at a glance; 4 lanes fit a laptop screen with full card faces; the Battery ramp to 8 with 20 Stuffing ends games before the hand runs dry; Dented instead of destroyed keeps Shove strong but not degenerate.

### 2.9 Keywords (42) - P1 for the first 28, P2 for the rest

Point cost = how much of a Toy's `2 x cost + 1` budget the keyword uses in the generator.

| # | Keyword | Rule | Pts | Pri |
|---|---|---|---|---|
| 1 | **Unbox** | Effect when played from hand. | by effect | P1 |
| 2 | **Topple** | Effect when this Toy is defeated. | by effect | P1 |
| 3 | **Wind-up N** | Gains a key-turn at each of your Winds; on the Nth it does its effect and resets. | by effect | P1 |
| 4 | **Encore** | Effect after this Toy attacks and is still on the shelf. | by effect | P1 |
| 5 | **Zippy** | Not Boxed when played: attacks the turn it arrives. | 2 | P1 |
| 6 | **Guard** | Enemy Toys in the two neighbouring lanes must attack this Toy instead of their own lane. | 2 | P1 |
| 7 | **Armour N** | Each hit on it is reduced by N. | 2 per N | P1 |
| 8 | **Pierce** | Ignores Armour and Bubble. | 1 | P1 |
| 9 | **Bubble** | The first damage it would take is ignored, then the bubble pops. | 2 | P1 |
| 10 | **Floaty** | Attacks fly over the opposing Toy and hit the Toybox, unless that Toy is Floaty or has Reach. | 2 | P1 |
| 11 | **Reach** | Blocks Floaty attackers; its own attacks can hit a Floaty Toy's lane neighbour instead (your choice). | 1 | P1 |
| 12 | **Trample** | Damage beyond the defender's Health carries on to the Toybox. | 1 | P1 |
| 13 | **Sweep** | Also deals its Power to enemy Toys in the neighbouring lanes. | 3 | P1 |
| 14 | **Zap N** | At the start of your Scuffle, before any attack, deals N to the opposing Toy (not the Toybox). | 1 per N | P1 |
| 15 | **Prickly N** | Deals N to any Toy that attacks it. | 1 per N | P1 |
| 16 | **Sticky** | Toys it damages become Stuck. | 1 | P1 |
| 17 | **Freeze** | Toys it damages become Frozen. | 3 | P1 |
| 18 | **Soak** | Toys it damages become Soggy until their owner's next Tidy; removes Burning. | 1 | P1 |
| 19 | **Scorch N** | Toys it damages become Burning for N turns. | 1 per N | P1 |
| 20 | **Shove N** | Push the opposing Toy N slots toward an edge you choose; neighbours are pushed along; past the edge it falls off (2.8). | 2 per N | P1 |
| 21 | **Gust** | Move any one Toy (either side) one slot into an empty slot. Never causes a fall. | 1 | P1 |
| 22 | **Anchored** | Cannot be Shoved, Gusted, Nudged or Bounced. | 1 | P1 |
| 23 | **Bounce** | Return the target Toy to its owner's hand (not Dented). | 3 | P1 |
| 24 | **Hidden** | Cannot be chosen by Tricks or hit by Zap until it has attacked once. | 1 | P1 |
| 25 | **Cheer** | Friendly Toys in neighbouring slots have +1 Power. | 2 | P1 |
| 26 | **Grow** | +1 Power at each of your Winds. | 2 | P1 |
| 27 | **Drain** | Damage it deals to the Toybox also restores that much of your Stuffing (max 20). | 2 | P1 |
| 28 | **Combo** | Bonus effect if you have already played another card this turn. | by effect | P1 |
| 29 | **Giant** | Fills 2 neighbouring slots; attacks in both lanes; is attacked from both. Cannot be Nudged. | -2 (a drawback with reach) | P2 |
| 30 | **Fuse** | May be played on top of a friendly Toy: the pair becomes one Toy with summed Power/Health and both keyword sets (once per Toy). Echoes fusion.js. | 2 | P2 |
| 31 | **Fold** | Has two faces. Once per turn pay 1 to flip it; damage stays. | 1 | P2 |
| 32 | **Bury** | May be played face-down for 2 as a 0/2 Mound. On a later turn pay the rest of its cost to Unearth it (Unbox triggers; arrives un-Boxed). | 1 | P2 |
| 33 | **Mirror** | The first enemy Trick that targets it hits a Toy of the caster's instead (caster's opponent chooses). | 2 | P2 |
| 34 | **Haunt** | The first time it Topples, a 1/1 Ghost copy with its keywords goes to your hand, cost 1. | 2 | P2 |
| 35 | **Lucky** | Once: when it would Topple, flip a coin; heads, it stays at 1 Health. | 1 | P2 |
| 36 | **Juggle** | Encore: may swap slots with a neighbouring friendly Toy for free. | 1 | P2 |
| 37 | **Rally** | +1 Power this turn each time you play another Toy. | 1 | P2 |
| 38 | **Snack N** | Add N Snack cards to your hand (0-cost Trick: heal a Toy 2, or give it +1 Power this turn). | 1 per N | P2 |
| 39 | **Scrap N** | Topple: gain N extra Batteries at your next Wind. | 1 per N | P2 |
| 40 | **Bank N** | While on your shelf, up to N unspent Batteries carry over. | 1 per N | P2 |
| 41 | **Smash** | When it attacks, destroy the enemy Gadget in its lane. | 1 | P2 |
| 42 | **Set** (Tricks only) | Play face-down onto one of your lanes as a trap; it springs when an enemy Toy attacks in that lane. | - | P2 |
| + | **Rummage N**, **Last Stand**, **Echo**, **Team-up** | Draw N then discard 1; +2 Power while your Toybox is at 8 or less; a Trick that returns to hand once at +2 cost; bonus if you control another Toy of its franchise. | small | P2 |

Franchise identities (what each of the 16 sets is *for*; two-franchise decks combine two plans):

| Franchise | Plan | Lead keywords | Signature rule-breaker (Legendary idea) |
|---|---|---|---|
| meadow | Go wide with cheap critters; replay Unbox effects | Bounce, Rally, Cheer | A hill that gives every empty slot of yours a 1/1 Sprout at Wind |
| star | Evasion and lane sniping | Floaty, Zap, Pierce | A saucer that attacks every lane with no Toy opposite |
| realm | Walls, then a siege turn | Armour, Guard, Last Stand | A keep Gadget that gives your whole shelf Armour 1 |
| tide | Flood lanes, shove things overboard | Soak, Shove, Drain | A kraken Giant: at Wind, Shove 1 every enemy Toy toward the nearer edge |
| gulch | Clockwork that pays off on a timer | Wind-up, Scrap, Bank | A locomotive that moves one lane each turn and attacks twice |
| gloom | Things that will not stay gone | Haunt, Hidden, Drain | A manor Scene: Toppled Toys cost 0 the next time they are played |
| fern | Huge bodies, overrun | Trample, Giant, Grow | A rex that attacks as soon as any Toy enters the lane opposite |
| volt | Cheap tricks, chained turns | Zippy, Combo, Echo | A courier: each Trick you play this turn costs 1 less than the last |
| champ | Formations and team buffs | Cheer, Team-up, Juggle | A trophy Gadget that wins the game if you hold all 4 slots through 2 enemy turns |
| crumb | Feed and fatten | Snack, Grow, Fuse | A cake that splits into as many 1/1 Slices as it had Health |
| frost | Stall and snowball | Freeze, Bubble, Grow | An avalanche Trick: Shove every Toy on both shelves 1 the same way |
| fold | Flexible two-faced cards and copies | Fold, Mirror, Bounce | A crane that becomes a copy of the Toy opposite |
| dune | Face-down bluffing and reflection | Bury, Mirror, Scorch | A sphinx: the opponent names a cost; if it is wrong, it Unearths free |
| stomp | Wreck fixtures, own two lanes | Giant, Smash, Sweep | A combining robot built from three cards with Fuse |
| carni | Controlled chaos, position swaps | Juggle, Lucky, Gust | A ringmaster: at Wind, rotate all your Toys one slot (the edge wraps) |
| cloud | Wind control of both shelves | Gust, Floaty, Shove | A galleon that carries a second Toy on its deck (two Toys, one slot) |

### 2.10 Gadget, Trick and Scene templates (generator vocabulary)

| Template | Effect | Typical source parts |
|---|---|---|
| Trick: Whack N | Deal N to a Toy | melee gear |
| Trick: Blast N (lane) | Deal N to the Toy and the Gadget in a lane | bombs, cannons |
| Trick: Volley N x k | N damage split k times at random enemy Toys | ranged gear |
| Trick: Patch N | Heal a Toy N / Toybox N | hearts, tonics |
| Trick: Pep +P/+H | Permanent or this-turn buff | powerups |
| Trick: Hex | Apply Frozen / Soggy / Burning / Stuck | spells by element (elements.js names) |
| Trick: Fetch | Draw / Rummage / search for a type | keys, maps, tokens |
| Trick: Move | Gust, Shove N, Bounce, swap two Toys | springs, fans, grapples |
| Gadget: Pad | The Toy in this lane gains a keyword (Zippy, Prickly, Armour, Reach) | spring pads, spike mats, shields |
| Gadget: Wall N | Absorbs N damage aimed at your Toybox through this lane while it is empty | walls, gates, crates |
| Gadget: Turret N | At your Scuffle start deals N to the Toy opposite | turrets, cannons |
| Gadget: Engine | Wind-up payoff: draw, Battery, token Toy | generators, clocks, spawners |
| Gadget: Conveyor | At Wind, moves the Toy in this lane one slot in its direction | conveyors, moving platforms |
| Scene: Weather | Global status rule (rain: Floaty off, Zap +1; snow: Toys arrive Frozen if cost >= 5; wind: after each Scuffle all Toys Gust 1 toward slot 4; night: cost <= 2 Toys are Hidden) | sky/weather parts (weather.js names) |
| Scene: Ground | Edge rules (ice: every Shove is +1; mud: no Nudges; tall grass: slot 1 and 4 Toys are Hidden) | land parts |

The Trap Kit's six gadgets (making.js `GADGETS`) are deliberately all Gadget/Set cards in Shelf Basics or meadow, so the card and the thing you place in the world teach each other.

### 2.11 Shelf Basics (30 cards, hand-authored, always available)

| # | Card | Type | Cost | P/H | Text | Rarity |
|---|---|---|---|---|---|---|
| 1 | Wind-up Mouse | Toy | 1 | 1/1 | Zippy | C |
| 2 | Paper Boat | Toy | 1 | 1/2 | - | C |
| 3 | Tin Drummer | Toy | 2 | 1/3 | Cheer | C |
| 4 | Sock Puppet | Toy | 2 | 2/3 | - | C |
| 5 | Marble Roller | Toy | 2 | 3/1 | Trample | C |
| 6 | Bath Duck | Toy | 2 | 1/3 | Unbox: the Toy opposite becomes Soggy | C |
| 7 | Block Golem | Toy | 3 | 2/3 | Guard | C |
| 8 | Kite Tail | Toy | 3 | 2/3 | Floaty | C |
| 9 | Pop-gun Sentry | Toy | 3 | 1/4 | Zap 1 | C |
| 10 | Jack-in-a-Crate | Toy | 3 | 3/2 | Unbox: Shove 1 | U |
| 11 | Yo-yo Ace | Toy | 4 | 3/4 | Juggle | U |
| 12 | Teddy Brawler | Toy | 4 | 4/5 | - | C |
| 13 | Glue Gremlin | Toy | 4 | 2/6 | Sticky | U |
| 14 | Rocking Stallion | Toy | 5 | 5/4 | Zippy | U |
| 15 | Robo Butler | Toy | 5 | 3/6 | Wind-up 2: draw a card | R |
| 16 | Dust Bunny King | Toy | 6 | 5/6 | Topple: add two 1/1 Dust Bunnies (cost 1) to your hand | R |
| 17 | Big Blocksaurus | Toy | 7 | 7/7 | Trample | E |
| 18 | Pillow Whack | Trick | 1 | - | Deal 2 to a Toy | C |
| 19 | Sticker Star | Trick | 1 | - | Give a Toy +1/+2 | C |
| 20 | Tidy Up | Trick | 2 | - | Bounce a Toy that costs 3 or less | U |
| 21 | Juice Box | Trick | 2 | - | Restore 3 Stuffing to your Toybox. Draw a card | C |
| 22 | Big Shove | Trick | 2 | - | Shove 2 a Toy | U |
| 23 | Rummage Sale | Trick | 3 | - | Rummage 3 | U |
| 24 | Tantrum | Trick | 4 | - | Deal 2 to every enemy Toy | R |
| 25 | Spring Pad | Gadget | 2 | - | Toys you play into this lane have Zippy | U |
| 26 | Brick Wall | Gadget | 2 | - | Wall 5 | C |
| 27 | Spike Mat | Gadget | 2 | - | Your Toy in this lane has Prickly 1 | C |
| 28 | Piggy Bank | Gadget | 3 | - | Bank 2 | R |
| 29 | Rainy Day | Scene | 2 | - | Floaty does nothing. Zap deals +1 | U |
| 30 | Bedtime | Scene | 3 | - | Toys that cost 2 or less are Hidden | E |

Art binds to existing base/meadow defs where one fits (spring pad, spike mat, brick wall from making.js; `quest_crate`), else a small decor def is added by the cards stream.

### 2.12 Starter decks (each 2 copies of 10 cards; the player picks one, earns the others from the first duelists)

| Deck | Plan | Cards (x2 each) |
|---|---|---|
| **Quick Paws** | Hit first; win the edges with shoves | Wind-up Mouse, Marble Roller, Sock Puppet, Kite Tail, Yo-yo Ace, Rocking Stallion, Sticker Star, Pillow Whack, Spring Pad, Big Shove |
| **Block Fort** | Wall up, chip with Zap, finish with a 7-drop | Tin Drummer, Block Golem, Pop-gun Sentry, Glue Gremlin, Robo Butler, Big Blocksaurus, Brick Wall, Juice Box, Tantrum, Pillow Whack |
| **Bath Time** | Soggy + Zap; bounce and shove for tempo | Paper Boat, Bath Duck, Pop-gun Sentry, Jack-in-a-Crate, Yo-yo Ace, Teddy Brawler, Tidy Up, Big Shove, Rainy Day, Rummage Sale |
| **Toy Parade** | Fill the shelf, bank Batteries, out-value | Wind-up Mouse, Tin Drummer, Sock Puppet, Teddy Brawler, Robo Butler, Dust Bunny King, Sticker Star, Juice Box, Piggy Bank, Bedtime |

Each franchise also ships a 20-card **theme deck recipe** (12 of its Commons/Uncommons + 8 Basics) used by its duelist's first deck and offered as "Auto-build: tide" in the deck builder.

### 2.13 NPC duelists (20) and duel content

Duelist role props: `deck` (named deck or auto from franchise + tier), `ai` (1-3), `quirk` (a house rule), `ante` (none / sparks / a named card), `rematch` (deck upgrades after a loss), `reward` (pack line, card, Lint, rule channel/flag), `challenge` (talk / sightline / table only), `lines` (intro, win, lose, taunt on Shove-off).

AI tiers: **1 Tinkerer** plays the highest-cost legal card into the lane with the best immediate trade, never Nudges. **2 Regular** evaluates one full turn (all play orders pruned by beam 24) with a board score (Toybox difference, lane control, edge danger, hand size). **3 Shark** adds a one-reply lookahead and knows lethal, holds Tricks for value, baits the edges. All tiers use the seeded RNG; think time capped at 300 ms spread over frames.

| # | Duelist | Franchise | Deck archetype | AI | Quirk (house rule at their table) |
|---|---|---|---|---|---|
| 1 | Nan Thimble | basics | Toy Parade | 1 | Tutorial: explains each phase; open hands |
| 2 | Burr the Gardener | meadow | Sprout swarm + Bounce | 1 | Both players start with a 1/1 Sprout in slot 2 |
| 3 | Ensign Quill | star | Floaty skirmish | 2 | Lane 4 has no Toybox behind it: Floaty hits there do double |
| 4 | Dame Hollis Ironpot | realm | Armour wall + siege | 2 | Both Toyboxes start with a Wall 3 in every lane |
| 5 | Scupper Jo | tide | Soak and Shove | 2 | The edges are wet: every Shove is +1 |
| 6 | Tock Maldoon | gulch | Wind-up engines | 2 | Batteries max 10; turns have a 20 s timer |
| 7 | Miss Wickery | gloom | Haunt recursion | 2 | Night Scene permanently in play |
| 8 | Old Gran Raptor | fern | Trample giants | 2 | Decks are 16 cards; everything costs 1 less |
| 9 | Zed-9 | volt | Combo tricks | 3 | Each player draws 2 per turn; hand limit 5 |
| 10 | Coach Bellweather | champ | Cheer formation | 2 | Best of 3; loser picks who goes first |
| 11 | Chef Ladle | crumb | Snack and Grow | 2 | Start of each turn: the active player gets a Snack |
| 12 | Yorrin Frostfiddle | frost | Freeze stall | 3 | Slot 1 on both shelves is icy: Toys there cannot be Nudged out |
| 13 | Crease | fold | Fold toolbox | 3 | Mirror match: you play a copy of Crease's deck |
| 14 | Keeper Anhet | dune | Bury bluffs | 3 | All Toys may be played Buried |
| 15 | Big Marla | stomp | Giant smash | 2 | Shelves are 5 slots wide |
| 16 | The Great Fandango | carni | Juggle chaos | 2 | After each Scuffle both shelves rotate one slot toward slot 4, wrapping round |
| 17 | Cadet Pilot Wren | cloud | Gust control | 3 | Windy Scene permanently in play |
| 18 | The Twins Hob and Nob | two-franchise | Two decks shuffled together (40 cards) | 3 | You face two hands that alternate turns |
| 19 | Curator Vesper | all Legendaries | Singleton "one of each" deck | 3 | Singleton rule for both players |
| 20 | The Shelf Champion (name set by the maker; default "Lady Topshelf") | adaptive | Counters your most-played franchise | 3 | Three-deck gauntlet, no healing between |

Duel content beyond a single match:
- **Scuffle table** part (`scuffle_table`): where duels happen in the world; the camera moves to a fixed over-the-table view (camera `fixed` mode), the cards are shown as the actual 3D toys standing on a shelf between the two characters, attacks are little hops and bonks, falling off the shelf is a real tumble. Props: `mat` skin, `rules` (deck size, Stuffing, shelf width 3-5, Battery cap, timer), `allowed` (franchise list), `ante`.
- **Shelf Teasers** (P2): maker-authored puzzles "win this turn" built in a board editor (place Toys, set hand, set Stuffing); 40 built in, 4 difficulty bands. A teaser is a great reward-gated door: solve it and a rule fires.
- **Lucky Dip draft** (P2): pick 1 of 3 cards 20 times, play up to 3 losses; rewards scale with wins.
- **Ladder** (P2): a `scuffle_ladder` board ranks the level's duelists; beating all fires `ladderCleared`.
- **Boss duels** (P2): a boss enemy can be set to "duel instead of fight" (`$duel` on the enemy part), with a rule-breaking Legendary on its shelf from turn 1.
- **Maker card sets** (P3): a maker picks any parts and authors a custom set with a card editor (stats, keywords from the list, text is generated from the keywords). Stored in `GameProject.systems.cards.sets`.

### 2.14 Duel UI and feel
- Whole duel playable from keys alone (lane keys 1-4, hand with left/right, confirm, Nudge key, End turn) or mouse alone (drag card to slot, drag Toy sideways to Nudge). Both go through `MenuNav`/Bindings context `menu`.
- Before confirming, a ghost arrow previews exactly what Scuffle will do in each lane (damage numbers, Topples, falls) so the player never has to do arithmetic.
- Juice: Battery cells click in one at a time at Wind; Boxed Toys sit in a little cardboard box that pops open at Tidy; Shove is a visible slide with a wobble at the edge and a slide-whistle on the fall; Toybox Stuffing puffs out as fluff when hit; last 5 Stuffing = music layer drops to heartbeat percussion; win = shelf confetti from the winner's franchise colours.
- Speed toggle (1x / 2x / skip enemy animations). Concede from pause. "Undo" for un-revealed plays in the Play phase (any play that drew a card or revealed information cannot be undone).

### 2.15 Editor props and rules for makers

| Part | Props a maker tweaks |
|---|---|
| `card_pack`, `card_single` | line / card id / rarity, count, respawn (never, per day), `$pid` |
| `card_capsule_machine` | price, pool (franchises), odds preset, stock |
| `scuffle_table` | rules block, mat, allowed franchises, linked duelist |
| `card_binder` (furniture and part) | read-only vs deck building allowed |
| `swap_board`, `card_loom` | offers seed, refresh, pool |
| Townsfolk role: duelist / trader | section 2.7 and 2.13 props |
| `systems.cards` (game-wide) | enabled, pool (which sets exist in this game), starter deck(s), wallet scope (`save` or `global` for sandbox play), pack economy multiplier, duel rules default |

Rule triggers added: `duelWon {who}`, `duelLost {who}`, `cardGot {card|rarity|set}`, `setCompleted {set}`, `packOpened {line}`, `teaserSolved {id}`. Rule actions: `give` accepts `card:<id>`, `pack:<line>`, `lint:<n>`; `startDuel {who|table}`. Dialogue condition atoms: `hasCard(id)`, `ownedInSet(set) >= n`, `beat(duelist)`.

Targets: 606 cards, 42+ keywords, 9 pack lines, 20 duelists, 4 starter + 16 theme decks, 40 teasers.

---

## 3. Maker-enabled cosy mode ("Homestead kit")

Nothing here exists unless the maker places a `home_plot` (or switches on `systems.home`). A cosy game is then a normal Toybox level or hub with plots, villagers, water, bugs and shops in it, so every platforming part still works inside a village.

### 3.1 Home plots - P1

| Part | What it is | Key props |
|---|---|---|
| `home_plot` | A named rectangle of ground (4x4 to 32x32 m, any height) the player owns. Outdoor decorating happens inside it. | `name`, `size`, `owner` (player / a villager), `price` (0 = already yours), `budget` (max items, default 200), `allow` (furniture, garden, building, fences), `starter` (a preset layout) |
| `home_house` | A house shell on a plot with a door. The interior is a generated room set (no level authoring needed): 1 to 6 rooms on a grid, sizes 6x6 / 8x8 / 10x10 m, optional upstairs and cellar. | `rooms`, `style` (16 exterior kits, one per franchise), `upgrades` (price list), `interior: 'generated' | 'level:<id>'` |
| `home_room_door` | Door between generated rooms; placed by the upgrade flow, movable in decorate mode. | - |
| `home_mailbox` | Letters from villagers (requests, thank-you gifts, shop flyers), delivered each game day. | `sender` filter |
| `home_sign` | Sets the plot/house name shown on the map; players can rename in play (text field in a DOM panel, no `prompt()`). | - |
| `plot_deed` (item) | Lets the player claim one of several `home_plot`s tagged `forSale`. | - |

Interiors: entering the door swaps to an interior scene built from `save.home[plot].rooms` (walls, floor, ceiling from finishes; windows show the outside sky/clock). Camera uses `fixed`/`topdown` blend ("dollhouse" three-quarter view, front wall cut away) with free orbit still allowed. Interiors are small, so they load instantly and are a natural place for save-and-rest.

House upgrades (default ladder; maker edits prices or removes steps): Tent (1 room 4x4, free) -> Cabin 6x6 (500 sparks) -> 8x8 (1,500) -> second room (3,000) -> 10x10 main (5,000) -> upstairs (8,000) -> cellar (12,000) -> third and fourth rooms (15,000 each). Paid to a builder NPC role or a `home_ledger` part; the build takes until the next game day and shows scaffolding.

### 3.2 Decorate mode - P1

Built on the Placer (1.3). Enter with the Decorate key while inside your plot/room, or from the Furniture tab.

| Aspect | Spec |
|---|---|
| Camera | Top-down three-quarter view, snaps to 4 yaws, zoom 3 steps; orbit still works. |
| Cursor | Grid cursor moved with move keys or mouse; grid 0.5 m indoors, 0.5 or 1 m outdoors; hold a modifier for free placement (0.1 m) and free yaw (15 degree steps). |
| Verbs | Place (from the catalogue strip at the bottom), Pick up, Move, Rotate (90 degrees), Stash (back to stock), Duplicate (if you own another), Swap variant (colour/fabric), Undo/Redo (40 steps). Multi-select box to move a group. |
| Layers | `rug` (under everything), `floor`, `surface` (on any furniture with a `top` area: tables, shelves, counters), `wall` (hung at 3 heights), `ceiling`, plus outdoor `ground` and `water` (floating items). |
| Validity | Green/red ghost with a written reason (blocked, needs a wall, door must stay reachable, over budget). A path check keeps the door and the bed reachable. |
| Budget | Items per room 120; per plot 200; triangle budget meter (the PLAN3 "limits are budgets" rule). |
| Finishes | Wallpaper and floor per room; outdoor ground paint per 1 m tile (grass, path, sand, planks, cobble, snow). |
| Storage | Unlimited stock list with search, sort by set/type/newest, favourites row. |
| Save | `save.home[plotId] = { rooms:[{size, wall, floor, items:[[furnId, x, y, z, yawStep, layer, variant, onIndex]]}], yard:[...] }` (compact arrays). |
| Photo | Decorate mode has a "tidy camera" button into the existing photo mode (ui/photo.js). |

Maker extras: `starter` layouts authored in the editor with the same catalogue; "show home" plots owned by villagers are decorated by the maker and are visitable.

**Cosy score** (why arranging matters): each room gets 0-5 hearts from: set bonus (3+ pieces of one set +1, 8+ pieces +2), colour harmony (most items share 1-2 of the 8 colour families +1), function coverage (somewhere to sleep, sit, light, store +1), favourite spot (a window or plant next to a seat +1), clutter penalty (items blocking walkways -1). Hearts matter: sleeping in a 3+ heart room gives the Well Rested buff (+10% XP and sparks next day); 4+ hearts attracts villager visits; 5 hearts in every room unlocks the golden roof and a sticker. A visiting Inspector NPC (P2) leaves a letter with the single most useful tip.

### 3.3 Functional furniture: verbs - P1

Decor that does nothing is the "token" trap. Every set has at least 6 pieces with a verb, and each verb ties into another system.

| Verb | What using it does | System it touches |
|---|---|---|
| Sit / Lounge | Hero sits (anim), camera eases back; slow heart regen; villagers use seats too. | npc schedules |
| Sleep | Saves, advances the clock to morning, heals, applies Well Rested by cosy score. | clock.js, GameSave |
| Store | Chest/wardrobe/fridge: extra bag pages shared by all your storage furniture. | bag |
| Wardrobe / Mirror | Opens the Costume Workshop / hero swap. | heroes.js |
| Workbench | A satchel bench at home; unlocks Furniture recipes tab. | satchel.js |
| Stove / Oven / Cauldron | Cooking (3.10). | consumables |
| Display | Stand, case, tank, terrarium, frame: shows a fish, bug, relic, card (foil sheen visible), trophy or sticker. Displayed catches count for cosy score. | bag, cards, stickers |
| Music | Music box, radio, jukebox, piano: picks the room's music from unlocked themes; instruments are playable (4 notes on action keys). | music.js |
| Light | Lamps switch on/off; at night they light the room and draw in Glow bugs outdoors. | clock.js night halos |
| Game | Scuffle table, arcade cabinet (plays a party micro-game), toy chest (binder), dartboard, mini hoop. | cards, party.js, sports.js |
| Pal / Mount | Pal bed (roster access; pals nap on it), feeding bowl, perch, trough, hitching post. | pals.js, stable.js |
| Garden | Planter, window box, greenhouse shelf: grows 1-3 crops indoors. | 3.9 |
| Utility | Clock (shows game time), calendar (events and birthdays), noticeboard (requests), map table (opens the map), mailbox. | RPG map, villagers |
| Toy | Things with physics or motion: rocking horse you can ride, train set that runs on a loop, bouncy sofa, trampoline, slide, swing, ball pit. | player moves |
| Signal | Furniture that emits/accepts rule channels: door bell, lever lamp, secret bookcase door, safe with a code. | rules |

### 3.4 Furniture catalogue: 400 pieces - P1 for 8 sets + base, P2 for the other 8

**The 20 slots every set fills** (so sets are complete and rooms can be themed end to end):

| # | Slot | Layer | Verb | # | Slot | Layer | Verb |
|---|---|---|---|---|---|---|---|
| 1 | Bed | floor | Sleep | 11 | Rug (2 sizes count as one) | rug | - |
| 2 | Sofa | floor | Lounge | 12 | Wall art | wall | - |
| 3 | Chair / stool | floor | Sit | 13 | Clock | wall/floor | Utility |
| 4 | Dining table | floor, top | - | 14 | Plant / greenery | floor | Garden (some) |
| 5 | Side table | floor, top | - | 15 | Stove or hearth | floor | Cook |
| 6 | Desk | floor, top | Utility | 16 | Chest | floor | Store |
| 7 | Shelf / bookcase | floor, top | Display | 17 | Music maker | floor/top | Music |
| 8 | Wardrobe | floor | Wardrobe | 18 | Window / partition | wall/floor | - |
| 9 | Floor lamp | floor | Light | 19 | **Signature A** | varies | unique |
| 10 | Table lamp | surface | Light | 20 | **Signature B** | varies | unique |

**The 16 sets and their two signature pieces** (the pieces that change how you play at home):

| Franchise | Set name | Look | Signature A | Signature B |
|---|---|---|---|---|
| meadow | Clover Cottage | Painted wood, gingham, daisies | **Springy Sofa**: a real bounce pad | **Beehive Box**: makes 1 honey a day; nearby flowers grow faster |
| star | Bunkroom Nine | Hull panels, portholes, soft blue light | **Grav-Lift Pad**: floats you to the upper layer of a tall room | **Hologlobe**: 3D map of the worlds you have visited |
| realm | Emberhold Hall | Dark oak, banners, wrought iron | **Suit of Armour stand**: displays spare gear; a second equipment preset | **Secret Bookcase**: a door that opens on a channel |
| tide | Captain's Cabin | Rope, brass, driftwood | **Aquarium Wall**: displays 6 fish swimming together | **Hammock**: naps skip 3 hours instead of the whole night |
| gulch | Brass Parlour | Copper pipes, leather, gauges | **Model Railway**: loop track with a tiny train that carries a surface item | **Player Piano**: plays any unlocked theme by itself |
| gloom | Crooked Manor | Purple velvet, candles, cobweb lace | **Portrait with moving eyes**: tells you which villager is nearest | **Cauldron**: cooks brews (tonic recipes) in place of a stove |
| fern | Canopy Lodge | Bamboo, leaves, stone idols | **Vine Hammock Swing**: a rope swing indoors | **Terrarium Wall**: displays 6 bugs alive |
| volt | Neon Loft | Glass, LED strips, chrome | **Arcade Cabinet**: plays a party micro-game; keeps a high score | **Colour-cycle Floor**: floor tiles pulse to the room's music |
| champ | Clubhouse | Lockers, pennants, turf | **Trophy Cabinet**: shows scorecards/medals | **Mini Hoop and Ball**: a working sports toy |
| crumb | Biscuit Nook | Furniture that looks like bakes and tins | **Giant Teapot Fountain**: fishable indoors (Soup fish) | **Cake Stand**: serves a daily free snack; restocks from your cooking |
| frost | Fiddler's Chalet | Pine, knitted throws, antlers of ice | **Roaring Hearth**: warmth aura; Well Rested lasts longer | **Snow Globe**: toggles snowfall inside the room |
| fold | Paper Studio | Folded card, washi tape, ink pots | **Folding Screen Bed**: folds into a wall (frees floor) | **Origami Mobile**: changes shape to forecast tomorrow's weather |
| dune | Sunscript Suite | Sandstone, gold inlay, blue glaze | **Sun Mirror**: bounces light to grow indoor crops with no window | **Sarcophagus Wardrobe**: 3 saved outfits, quick-swap |
| stomp | Tiny Town | City toys: skyscraper shelves, road rug | **City Playmat Rug**: you shrink the camera to "giant" view; knock over block towers | **Robot Butler**: stashes clutter and waters indoor plants daily |
| carni | Big Top Boudoir | Stripes, bulbs, painted horses | **Carousel Horse**: rideable, spins, plays the carnival theme | **Fortune Booth**: one hint a day about a missing collectible |
| cloud | Cadet Quarters | Canvas, brass telescopes, cloud cushions | **Cloud Bed**: sleep here to choose tomorrow's weather | **Telescope**: view/visit a friend plot or a "show home" |

**Base range (80, franchise-neutral)**

| Group (count) | Pieces |
|---|---|
| Plain essentials (16) | Pine bed, bunk bed, cot, plain sofa, armchair, bean bag, stool, bench, dining table, round table, desk, bookcase, dresser, wardrobe, chest, coat stand |
| Kitchen and bath (12) | Stove, fridge (Store: food stays fresh), sink, counter, kitchen island, kettle, toaster (pops a snack), bathtub (wash: clears statuses), shower, basin, laundry basket, towel rail |
| Lighting (8) | Ceiling lamp, fairy lights (wall), candle, lantern, desk lamp, floor lamp, night light, disco ball (Music-reactive) |
| Hobby and display (14) | Fish tank S/M/L, bug terrarium, relic plinth, glass case, card frame (1 card), card wall (9 cards), trophy shelf, sticker board, photo frame (your photo mode shots), easel (paint a 16x16 picture for wall art), mannequin (displays a costume), globe |
| Play (10) | Toy chest (binder), Scuffle table, rocking horse, trampoline, slide, swing set, ball pit, sandbox (dig once a day), dartboard, building blocks (Wand of Making practice pad) |
| Utility (10) | Workbench, storage shed, mailbox, noticeboard, calendar, wall clock, map table, save diary, doorbell (signal), safe (code lock, signal) |
| Outdoor (10) | Picket fence, hedge, gate, garden bench, picnic blanket, campfire (Cook), well (refills watering can), scarecrow (keeps crop pests off), bird bath (attracts bugs), lamp post |

**Finishes (60)**: 30 wallpapers (Plain x6 colours, Stripe, Gingham, Polka, Brick, Timber, Tile, Stone, plus one per franchise = 16) and 30 floors (Planks x4 tones, Carpet x4, Checker, Tile, Stone, Tatami-style weave, Grass, Sand, plus one per franchise = 16). All built with world-scale UVs (PLAN3 3.5) so room size never stretches a pattern.

Furniture defs: `defineFurniture({id, set, slot, label, size:[w,h,d] in half-metre cells, layer, top?:[w,d,height], verb?, variants:[...], price, craft?:{cost}, buildMesh(kit, variant)})` in `src/home/furniture/*.js`, one file per set, registered as items (1.1) and, with `asPart:true`, also as editor parts (category `home`) so a maker can dress any level with them.

### 3.5 Shops and rotation - P1

Extends shop.js instead of replacing it.

| Extension | Spec |
|---|---|
| Stock syntax | Existing `give:price[xqty]` plus item ids of any class (`furn_clover_bed`, `seed_turnip`, `pack_tide`, `bait_worm`), groups (`@set:clover`, `@class:seed`), and `rotate(n, pool)` slots. |
| Rotation | `rotate` slots reseed from `hash(save.seed + stall id + gameDay)`: same day, same stock; a new game day, new stock. Presets: Furniture store (6 rotating + 2 fixed essentials), General store (tools, seeds, bait, wrapping paper), Tailor (costume pieces), Card kiosk (2 pack lines + 1 single), Travelling cart (appears 1 day in 5 with rare/out-of-franchise items). |
| Slots | 4 shown at once becomes a scrolling list (up to 12) with a 3D turntable preview and "you own: n". |
| Sell tab | Sell fish, bugs, relics, crops, spare furniture at `value`; the day's **Hot Item** (one catch class) pays 1.5x; a `buy_box` part outside buys overnight at 0.8x. |
| Catalogue | Any furniture ever owned can be re-ordered at a `catalogue_desk` for 1.2x, delivered to the mailbox next day. |
| Opening hours | Stalls take a villager's schedule (3.12): closed sign and a peek-through window at night. |
| Events | Market day (all stalls rotate twice, 20% off), set-themed weeks (one franchise's set guaranteed). |
| Maker props | `preset`, `stock`, `rotateEvery` (day / visit / never), `sellTab`, `hours`, `discountFlag` (a game flag that unlocks a discount). |

### 3.6 Fishing - P1

Tool: `gear_fishing_rod` (kind `tool`; Bamboo / Glass / Deepwater tiers = line strength and cast distance). Works on any water volume from the new water system: pools, rivers with current, floating blobs (cast up into them), the sea, soup and ink.

Loop: (1) **See** a fish shadow (6 sizes) patrolling; shadows flee from running and splashes, so walk or crouch. (2) **Cast**: hold to charge distance, release; the float lands with a plip. Landing within 1.5 m in front of the shadow hooks its interest. (3) **Nibble**: 0-4 fake nibbles (float dips slightly, soft tick), then the **bite** (float plunges, low "glunk", controller-free visual flash). React within the window (0.45 s for commons down to 0.25 s for legends). (4) **Reel**: tension meter. Hold reel to pull, steer the rod left/right against the fish's direction; keep tension in the band. Each fish has a **fight pattern**:

| Pattern | Behaviour in the reel game | Counter |
|---|---|---|
| Tugger | Steady pull, short bursts | Just hold steady |
| Dasher | Sudden long runs sideways | Steer against it quickly, ease off reel |
| Diver | Dives: tension spikes in pulses | Release on each pulse (rhythm) |
| Leaper | Jumps: the line goes slack; a prompt to yank | Tap at the top of each leap |
| Zigzag | Flips direction every 0.6-1.2 s | Mirror it; reading the tell (tail flick) |
| Anchor | Enormous, slow; a long stamina bar with rest phases | Reel only during rests; 40-60 s epic |

(5) **Land**: the fish arcs out of the water into your hands; result card with size (cm, rolled in a range), record, and "NEW".

Modifiers: bait (Worm: commons bite faster; Shiny Lure: rare weight x2; Stinky Cheese: night fish by day; Spark Fly: Anchor fish appear; crafted at the bench), weather (rain doubles bite rate; storm enables storm-only fish), time of day, depth, current (river fish drift downstream as you fight), `fishing_spot` part (maker pins a pool's table, stock size and a guaranteed catch).

**The fish (64: 4 per franchise; size 1 tiny to 6 huge; value in sparks)**

| Franchise | Fish | Water | When | Pattern | Size | Value |
|---|---|---|---|---|---|---|
| meadow | Dapple Minnow | pond | any | Tugger | 1 | 8 |
| meadow | Clover Carp | pond | day | Tugger | 3 | 25 |
| meadow | Honey Trout | river | dawn, dusk | Dasher | 3 | 60 |
| meadow | Old Mossback | pond | rain | Anchor | 6 | 400 |
| star | Comet Guppy | water blob | any | Zigzag | 1 | 15 |
| star | Rivet Ray | coolant pool | any | Diver | 4 | 90 |
| star | Nebula Eel | water blob | night | Dasher | 4 | 120 |
| star | Void Angler | water blob | night, with a Spark Fly | Anchor | 6 | 600 |
| realm | Moat Perch | moat | day | Tugger | 2 | 15 |
| realm | Cinder Koi | pool beside lava | any | Leaper | 3 | 90 |
| realm | Knightfish | moat | dusk | Dasher | 4 | 150 |
| realm | Wyrmling Pike | cave pool | night | Anchor | 6 | 500 |
| tide | Bilge Sprat | sea | any | Tugger | 1 | 6 |
| tide | Parrot Wrasse | reef | day | Zigzag | 2 | 40 |
| tide | Doubloon Flounder | sea floor (deep cast) | any | Diver | 3 | 110 |
| tide | Krakenlet | sea | storm | Anchor | 6 | 800 |
| gulch | Rust Chub | river | any | Tugger | 2 | 12 |
| gulch | Canyon Catfish | river | dusk | Diver | 4 | 80 |
| gulch | Brass Gar | reservoir | day | Dasher | 4 | 140 |
| gulch | Steamwhistle Sturgeon | reservoir | clear noon | Anchor | 6 | 450 |
| gloom | Wisp Tetra | bog | night | Zigzag | 1 | 20 |
| gloom | Pumpkinseed | bog | dusk | Tugger | 2 | 35 |
| gloom | Lantern Loach | bog | night | Diver | 3 | 95 |
| gloom | The Pale Gulper | bog | foggy night | Anchor | 5 | 550 |
| fern | Fossil Fry | river | any | Tugger | 1 | 10 |
| fern | Vine Snapper | jungle river | day | Leaper | 3 | 70 |
| fern | Thunder Lungfish | river | storm | Dasher | 5 | 220 |
| fern | Magma Coelacanth | hot spring | any | Anchor | 6 | 700 |
| volt | Pixel Tetra | canal | night | Zigzag | 1 | 18 |
| volt | Neon Betta | canal | night | Dasher | 2 | 55 |
| volt | Cable Eel | canal | rain | Leaper | 4 | 160 |
| volt | Chrome Marlin | rooftop reservoir | night | Dasher | 6 | 650 |
| champ | Relay Roach | pool | any | Dasher | 2 | 14 |
| champ | Hoop Bass | pool | day | Leaper | 3 | 65 |
| champ | Medal Mackerel | pool | any | Zigzag | 3 | 100 |
| champ | Trophy Tuna | stadium lake | day | Anchor | 6 | 500 |
| crumb | Noodle Eel | soup lake | any | Zigzag | 2 | 22 |
| crumb | Crouton Cod | soup lake | day | Tugger | 3 | 45 |
| crumb | Jelly Jumper | jelly pond | any | Leaper | 2 | 85 |
| crumb | Stockpot Leviathan | soup lake | while it steams | Anchor | 6 | 600 |
| frost | Ice Smelt | ice hole | any | Tugger | 1 | 12 |
| frost | Fiddle Flounder | lake | day | Diver | 3 | 75 |
| frost | Aurora Char | ice hole | night | Dasher | 3 | 130 |
| frost | Glacier Grandpa | ice hole | snowfall | Anchor | 6 | 520 |
| fold | Origami Koi | ink pond | day | Tugger | 2 | 30 |
| fold | Papercut Piranha | ink river | any | Dasher | 2 | 60 |
| fold | Inkblot Squid | ink pond | night | Diver | 4 | 140 |
| fold | Foldwing Flier | ink river | dawn | Leaper | 5 | 480 |
| dune | Sand Skipper | oasis | day | Leaper | 1 | 16 |
| dune | Scarab Carp | oasis | any | Tugger | 3 | 50 |
| dune | Mirage Ray | oasis | noon | Zigzag | 4 | 170 |
| dune | Sphinx Sturgeon | tomb cistern | night | Anchor | 6 | 620 |
| stomp | Gutter Guppy | canal | rain | Tugger | 1 | 8 |
| stomp | Hydrant Trout | fountain | day | Leaper | 3 | 60 |
| stomp | Sewer Gar | sewer | any | Diver | 5 | 240 |
| stomp | Harbour Titan | harbour | any | Anchor | 6 | 750 |
| carni | Prize Goldfish | booth pond | any | Tugger | 1 | 10 |
| carni | Candyfloss Puffer | pond | dusk | Zigzag | 2 | 70 |
| carni | Clockwork Carp | moat | any | Dasher | 3 | 120 |
| carni | Ringmaster Ray | moat | dusk | Leaper | 5 | 520 |
| cloud | Mist Minnow | cloud pool | any | Tugger | 1 | 14 |
| cloud | Kite Fish | wind lane (cast into the air) | day | Leaper | 3 | 90 |
| cloud | Thunderhead Tuna | storm-cloud blob | storm | Dasher | 5 | 300 |
| cloud | Sky Whale Calf | cloud sea | dawn | Anchor | 6 | 900 |

Plus junk with a use (old boot -> cloth, tin can -> metal, driftwood -> wood, message in a bottle -> a recipe or a card).

### 3.7 Bug catching - P1

Tool: the existing Bug Net (`gear_pal_bug_net`) gains a catch verb: swing = catch a bug in the arc; hold = creep with the net raised (stealth walk; ties to stealth.js noise). Bugs are tiny instanced actors spawned by `bug_spot` parts or automatically on matching hosts (flowers, trees, rocks, lamps, crops, water edges) when the home kit is on.

| Behaviour class | How it acts | How you catch it |
|---|---|---|
| Flutter | Drifts between flowers; flees if you run within 4 m | Walk up, swing as it settles |
| Hopper | Sits, then leaps away on a beat | Swing during the crouch before the hop |
| Skitter | Darts along the ground in bursts | Cut it off; swing where it will stop |
| Lurker | Clings to trunks/walls; drops and vanishes if it hears you | Creep (held net), approach from behind |
| Burrower | Hides under rocks, in stumps, in dug holes | Hit the rock / shake the tree / dig, then swing fast |
| Glow | Night only; circles lights | Place or switch on a lamp, wait, swing |
| Swarm | A cloud that chases if you miss | One clean swing through the middle, or run to water |
| Rider | Sits on crops, pals, villagers' hats, moving platforms | Follow the host; swing without hitting the host |

**The bugs (64: 4 per franchise)**

| Franchise | Bugs (class, where/when, value) |
|---|---|
| meadow | Buttercup Flit (Flutter, flowers day, 10); Clover Hopper (Hopper, grass, 15); Bumblebob (Rider, on crops, 40); Emperor Dewwing (Flutter, after rain at dawn, 350) |
| star | Rivet Mite (Skitter, hull plates, 15); Static Moth (Glow, lamps night, 45); Orbit Beetle (Flutter, circles in low gravity, 110); Starlight Mantis (Lurker, solar panels night, 500) |
| realm | Tapestry Moth (Lurker, banners, 20); Ember Ant (Skitter, near fire, 30); Squire Beetle (Burrower, under shields/rocks, 90); Dragonfly Regent (Flutter, moat at dusk, 420) |
| tide | Deck Louse (Skitter, docks, 8); Hermit Hopper (Hopper, beach, 35); Rigging Spider (Lurker, ropes, 100); Pearl Skimmer (Flutter, over sea at dawn, 450) |
| gulch | Cog Cricket (Hopper, rails, 18); Dust Devil Gnat (Swarm, noon, 40); Copper Scarab (Burrower, ore rocks, 120); Sunset Cicada (Lurker, cacti at dusk, 380) |
| gloom | Candle Moth (Glow, candles, 22); Grave Grub (Burrower, dug soil, 30); Pumpkin Weevil (Rider, on pumpkins, 85); Ghostwing (Flutter, fog at midnight; passes through the net unless a lamp is lit, 520) |
| fern | Fern Aphid (Rider, on vines, 12); Amber Wasp (Swarm, hives, 60); Raptor Mantis (Lurker, hunts other bugs, 150); Thunder Atlas Moth (Glow, during storms, 600) |
| volt | Glitch Fly (Flutter, teleports short hops, 25); Circuit Roach (Skitter, vents at night, 30); Neon Firefly (Glow, signs, 95); Chrome Stag (Lurker, antenna masts, 480) |
| champ | Turf Hopper (Hopper, pitch, 12); Whistle Cicada (Lurker, floodlights, 50); Baton Bug (Skitter, runs laps on tracks, 110); Golden Laurel Beetle (Rider, on trophies, 400) |
| crumb | Sugar Ant (Skitter, crumbs, 8); Fruit Fly (Swarm, bowls, 20); Butter-fly (Flutter, a pat of butter with wings, kitchens by day, 90); Royal Jelly Bee (Rider, on desserts, 430) |
| frost | Snow Flea (Hopper, drifts, 14); Frost Midge (Swarm, snowfall, 35); Icicle Stick-bug (Lurker, eaves, 120); Aurora Lacewing (Glow, aurora nights, 560) |
| fold | Paper Mite (Skitter, pages, 10); Ink Skater (Skitter, on ink surface, 45); Confetti Moth (Flutter, bursts into decoys, 130); Folded Emperor (Lurker, looks like a paper crane until close, 500) |
| dune | Sand Flea (Hopper, dunes, 12); Sun Scarab (Skitter, rolls a ball; follows light beams, 70); Mirage Dragonfly (Flutter, a false twin flies beside it, 160); Tomb Jewel (Burrower, sealed urns, 540) |
| stomp | Pavement Ant (Skitter, kerbs, 8); Taxi Wasp (Swarm, bins, 30); Skyscraper Spider (Lurker, windows, 105); Kaiju Moth (Flutter, huge, lifts you briefly if caught on the wing, 620) |
| carni | Popcorn Weevil (Hopper, pops when startled, 16); Ticket Moth (Flutter, booths, 40); Clockwork Ladybird (Skitter, must be caught while its key is unwound, 140); Spotlight Beetle (Glow, big top at dusk, 460) |
| cloud | Breeze Gnat (Swarm, wind lanes, 18); Kite Hopper (Hopper, gliders, 55); Cumulus Caterpillar (Rider, on clouds, 125); Zephyr Swallowtail (Flutter, rides gusts; chase it by glider, 580) |

Bugs can be kept (terrarium), donated, sold, or used: many are bait (any bug of value <= 20 is a fishing bait with its own bonus) and pal treats.

### 3.8 Digging - P1

Tool: `gear_shovel` (new, kind `tool`). Extends the existing `pal_dig_spot` (pals can still open them). The player can dig **any soft ground tile** (grass, sand, snow, soil) inside areas flagged diggable; a hole is a real 0.5 m dent that lasts until the next day and can be planted in or filled.

Finding: each game day N star-shaped **cracks** appear (from `dig_field` parts: area, table, count/day); buried treasure hums and makes dust wisps when within 3 m; the Dowsing Twig consumable points at the nearest; a dig-verb pal sniffs them out; treasure maps (item) mark an X on the map screen.

**Dig table (30 finds)**

| Group | Finds | Use |
|---|---|---|
| Fossil sets (5 skeletons x 4 pieces = 20) | **Thunderjaw** (skull, ribs, tail, claw); **Fernback** (plates, spine, leg, skull); **Skywhisk** (wing, beak, crest, talon); **Deepfin** (jaw, flipper, vertebrae, paddle tail); **Burrowbeast** (tusk, skull, paw, shell) | Each piece needs identifying by the curator (free, instant after the first donation), then donate, display at home, or sell (120-400). A complete skeleton assembles in the museum and unlocks its card. |
| Relics (6) | Cracked Crown, Sun Dial Shard, Tin Soldier Captain, Mossy Music Box (plays a lost tune: unlocks a music theme), Painted Urn, Lost Compass (points to the nearest unfound collectible for a day) | Donate / display / quest items |
| Buried goods (4) | Spark Pouch (50-500 sparks), Gem Geode (1-3 gems), Old Card Tin (a Postcard pack), Time Capsule (a villager wrote it: starts a small quest) | Immediate reward |

Also from digging: clay, roots and worms (materials/bait), mole pests in gardens, and re-burying: bury sparks to grow a Spark Sapling (P3), bury a furniture item as a gift for a villager request.

### 3.9 Gardening - P1

Parts: `garden_bed` (maker-placed tilled plot, any size) and in-play tilling inside your own `home_plot` with the Hoe. Tools: Hoe, Watering Can (refill at any water; rain waters everything), Sickle (harvest a row). Growth advances per **game day** (clock.js day rollover, or on Sleep when the level has no running clock); a crop that was not watered pauses that day (never dies, cosy rule) unless the maker sets `harsh`.

| Crop | Days | Regrows | Sell | Special |
|---|---|---|---|---|
| Turnip | 2 | no | 20 | Starter crop |
| Carrot | 3 | no | 35 | Mount treat (stable bond) |
| Potato | 4 | no | 45 | Yields 2-4 |
| Tomato | 5 | every 2 days | 30 | Needs a trellis furniture piece |
| Pumpkin | 7 | no | 150 | 1 in 8 grows Giant (2x2, carve into a lantern) |
| Strawberry | 4 | every 2 days | 28 | Pal treat (sweet) |
| Pepper | 5 | every 3 days | 40 | Pal treat (spicy: feeds the Blaze evolution branch) |
| Wheat | 3 | no | 15 | Flour for baking |
| Corn | 6 | every 3 days | 45 | Tall: hides you and bugs |
| Sunflower | 5 | no | 60 | Faces the sun; seeds are bird bait |
| Beanstalk Bean | 8 | no | - | Grows a climbable vine (ladder collider) to reach high places |
| Bounce Melon | 6 | no | 90 | A ripe melon is a bounce pad until harvested |
| Glowcap Mushroom | 3 | every day | 25 | Only in shade/indoors; lights at night |
| Frostberry | 5 | every 3 days | 55 | Only on snow tiles; chills a drink (cold resistance food) |
| Ember Chilli | 6 | every 3 days | 70 | Only near heat; fire resistance food |
| Brine Kelp | 4 | every 2 days | 30 | Planted under water |
| Cactus Pear | 6 | every 4 days | 65 | Sand only; never needs water |
| Cotton Puff | 5 | no | 40 | Gives 2 cloth (satchel material) |
| Spark Root | 7 | no | 120 | Gives 2 spark dust; zaps pests |
| Honey Clover | 2 | no | 10 | Makes neighbouring crops grow a day faster; feeds the Beehive Box |
| Fruit trees x3 (Apple, Plum, Peach) | 10 to mature | every 3 days | 35 each | Shake to drop fruit (and sometimes a bug) |
| Moonflower | 6 | no | 200 | Opens only at night; the best gift |

Flowers (P2): 6 species x 3 base colours; neighbours cross-breed into 4 hybrid colours each; flowers raise cosy score outdoors and host Flutter bugs. Pests (P2): crows (scarecrow), moles (shovel them out), wilt (water) - each with a furniture/tool counter, none destructive by default. Sprinkler and Greenhouse furniture automate watering (late game). The table above is 24 species (the three fruit trees counted separately).

### 3.10 Cooking and new materials - P1

Stations: Stove, Campfire, Cauldron, Oven, Blender. Recipe = 1-3 ingredients by **tag** ("any fish + any root veg") so everything you catch has a use; recipes are discovered by trying, by villager gifts, and by recipe cards. Output is a consumable from 4.5. A dish made from a size 5-6 fish or a Giant crop is "Grand" (+50% effect).

New satchel materials (8): clay, root, flour, honey, wax, pearl, ink, snowmelt. They slot into `MATERIALS` and get drop sources in `BREAK_DROPS`/`FOE_DROPS`-style tables plus the cosy activities above. New satchel recipe tabs: **Furniture** (craft any base-range piece and each set's Signature pieces from materials once you hold its plan), **Bait and Tools**, **Kitchen**.

### 3.11 Museum - P1

A `museum` is not one part but four **wing parts** a maker lays out as a building (or uses the stock museum level):

| Wing part | Shows | Exhibit behaviour |
|---|---|---|
| `museum_tank` (S/M/L/tunnel) | Donated fish | Real water volume you can also swim in on the tunnel piece; fish use their shadow AI; plaque with your record size |
| `museum_vivarium` | Donated bugs | Habitat matches the bug's host; bugs do their behaviour class in miniature |
| `museum_plinth`, `museum_skeleton_bay` | Relics, fossil pieces | Skeleton assembles piece by piece; complete = it animates a little |
| `museum_gallery_wall` | Card sets, your photos, completed Sticker pages | A full franchise set shows as a framed sheet |

Curator role: accepts donations ("anything new?" = donate all new in one go), tells a two-line fact per exhibit, tracks totals. Each case can be `auto` (fills in catalogue order) or pinned to one species. Milestones (10/25/50/100/all) give a furniture replica, a Deluxe pack, the Curator's Net (wider arc), the Golden Rod (wider tension band), and a wing-complete fanfare cutscene. Makers get rule triggers `donated {id}`, `wingComplete {wing}`.

### 3.12 Villagers - P1

A villager = the existing townsfolk actor + the `villager` role.

**Schedule**: a list of blocks `{from, to, at, do}` where `at` is a named **spot** and `do` is an activity. Spots are `spot` parts (a marker with a name, a facing and an optional seat/tool anchor) or furniture with a verb. Movement between spots uses a named `path_track` if given, else straight-line steering with simple obstacle avoidance; when the player is far away the villager teleports along the schedule (no off-screen pathfinding cost). Weather overrides (`rain: at home`), day overrides (market day, birthday), and "follow the player" during requests.

Activities (`do`): idle, sit, sleep, sweep, water plants, fish (they catch real junk and gift it), net bugs, read, sing, exercise, shop (stands at a stall as a customer), keep shop (the stall is open), chat (two villagers at one spot play paired barks), eat, stargaze, play Scuffle (two villagers at a table: you can watch), nap.

**Personalities (8)** drive bark pools, schedule templates, gift tastes and request weights:

| Personality | Day shape | Loves | Typical requests |
|---|---|---|---|
| Sunny | Up at dawn, out all day | Flowers, fruit | Deliveries, garden help |
| Snoozy | Up late, naps at noon | Food, cushions | Fetch snacks, find lost things |
| Brainy | Museum and library | Relics, bugs | Catch a specific bug/fish, quiz |
| Sporty | Laps, drills | Sports toys, drinks | Races, score challenges |
| Fancy | Shops, mirrors | Furniture, flowers | Decorate challenges, tailoring |
| Grumbly | Fishing alone, porch | Fish, tools | Fishing, repairs (craft) |
| Tinker | Workshop, market | Materials, gadgets | Craft a thing, deliver parts |
| Dreamy | Nights out, stargazing | Moonflowers, music | Photos, play a tune, night bugs |

**Friendship**: 0-10 hearts per villager in `save.home.friends[id]`. Talk daily +, requests ++, loved gift +++, hit them with a sword --. Thresholds: 2 = they wave and use your name; 4 = they give a recipe/furniture plan; 6 = they sell or trade their signature card and visit your house; 8 = their personal quest chain (2-3 steps, built with the quest editor); 10 = their framed photo, a foil card, and they can be asked to move plots.

**Requests** (generated daily from templates, up to 3 active, shown on the noticeboard and in the quest log; makers can author fixed ones):

| # | Template | Example | Checks |
|---|---|---|---|
| 1 | Catch | "Bring me a night fish" | bag has a catch with tag |
| 2 | Deliver | "Take this parcel to Tock before dusk" | existing deliver/escort objective + clock |
| 3 | Craft / cook | "Could you make a stool?" "I fancy something spicy" | item with tag handed over |
| 4 | Lost item | "I dropped my spectacles near the pond" | a dig crack or a hidden pickup spawns |
| 5 | Decorate | "Put three plants in my front room" | furniture tags counted in their plot |
| 6 | Grow | "Two pumpkins by market day" | crops |
| 7 | Photo | "A picture of the kraken statue" | existing photo objective |
| 8 | Play | "Beat me at Scuffle" / "Race me to the lighthouse" / "Best of 5 hoops" | cards / racing / sports results |
| 9 | Pest | "Something is buzzing in my attic" | defeat/catch group |
| 10 | Matchmake | "Tell Wren I said sorry" | talk chain between two villagers |
| 11 | Fetch a set | "I want the whole Clover bedroom" (long) | owns furniture list |
| 12 | Surprise | A wrapped gift exchange on a birthday | gift item on the right day |

Moving in: `villager_plot` parts are empty lots; a maker fills them or leaves them `open` so the player invites villagers (from a pool the maker picks) by meeting them in other levels of the game and reaching 3 hearts. Max 12 active villagers per level (performance and attention budget).

Events calendar (P2): market day, fishing derby (biggest fish in 5 minutes vs villagers' scores), bug-off, harvest fair (judged crop), lantern night (Glow bugs everywhere), each a rule-triggerable `event` with a start/end time; makers add their own.

### 3.13 Editor props summary for cosy makers

| Thing | Props |
|---|---|
| `systems.home` | enabled, day length link (clock), starting sparks, house ladder, catalogue pool (which sets exist), harsh crops on/off, daily request count |
| `home_plot` / `home_house` | 3.1 |
| `fishing_spot` | table (franchise or custom list with weights), stock per day, guaranteed catch, min rod tier |
| `bug_spot` | species or table, host tag, count, respawn |
| `dig_field` | area, table, cracks per day |
| `garden_bed` | size, pre-planted crop, owner |
| `spot` | name, facing, anchor kind (seat, counter, rod, bed) |
| Townsfolk: villager | personality, home plot, schedule (visual timeline editor: drag blocks on a 24 h bar), likes/dislikes overrides, fixed requests |
| Shop | 3.5 |
| Museum wings | pinned species or auto |

Rule triggers: `caught {class|id}`, `harvested {crop}`, `placedFurniture {id|set}`, `cosyScore {plot, op, value}`, `friendship {who, op, value}`, `requestDone {who}`, `donated`, `newDay`, `slept`. Actions: `giveFurniture`, `setShopStock`, `startEvent`, `villagerGoTo {who, spot}`, `growAll`.

Targets: 400 furniture + 60 finishes, 64 fish, 64 bugs, 30 dig finds, 24 crops, 8 personalities, 12 request templates, 16 activities.

---

## 4. RPG layer

Opt-in (`systems.rpg.enabled`). With it off, the game is exactly today's hearts-and-one-hit platformer. With it on, numbers appear, but **platforming feel is never a stat**: no stat, skill or item may change run speed, jump height, gravity or air control beyond what hero passives already do through `player.tuningMods`, and movement skill nodes add *options* (a new move), not multipliers on the core tuning. This protects the Feel stream's replay tests.

### 4.1 Stats (6) - P1

| Stat | Governs | Per point |
|---|---|---|
| **Might** | Melee and thrown damage, break power (which breakables you can smash) | +4% melee damage |
| **Aim** | Ranged damage, crit chance, auto-aim cone, fishing bite window | +4% ranged damage, +0.5% crit |
| **Spark** | Spell power, max mana, mana regen | +4% spell power, +2 mana |
| **Grit** | Max HP, defence, status resistance, knockback resistance | +6 HP, +1 defence |
| **Zip** | Attack rate, reload, dodge-roll invulnerability frames, stamina for climbing/swimming dashes, cooldowns | +1.5% attack rate, -1% cooldowns |
| **Luck** | Loot rarity, spark gain, crit damage, card pack foil odds, rare fish/bug weight | +1% rare weight, +1% sparks |

Derived: HP = 20 + 6 x Grit + 4 x level (the heart HUD becomes a segmented bar; 1 old heart = 8 HP so legacy hazards convert cleanly: a "1 damage" contact hit deals 8 x enemy-level factor). Damage dealt = weapon damage x (1 + stat bonus) x element multiplier (elements.js) x crit; damage taken = max(1, raw - defence x 0.5). Numbers pop as small chunky digits (toggleable).

### 4.2 Levels and XP - P1

- Level cap 50 (matches the battle kit). XP to next = `40 + 22 x L + 3 x L^2` (level 10 in about an hour of mixed play; 50 is a long-game goal).
- XP sources: defeating enemies (`8 x enemyLevel x rank`, rank 1 normal / 3 elite / 10 boss, scaled down 20% per level you out-level them), quest steps, discoveries (new map region, first catch of a species, new card set page), crafting firsts, duel/battle wins. Cosy play levels you too, on purpose.
- Each level: +2 stat points to place freely and +1 skill point; every 5 levels a perk slot (4.9).
- Enemy levels: `$lvl` on an enemy part, or a `territory` volume with `level:[min,max]`, or `auto` (scales to the player within a band). HP x (1 + 0.22 x (L-1)), damage x (1 + 0.15 x (L-1)); a level badge over the head, red skull if 5+ above you.
- Level-up moment: 0.6 s slow, ring burst, jingle, full heal, a card listing what rose. Never interrupts a jump: it queues until grounded.

### 4.3 Equipment - P1

Slots: the existing 4 hand items + 1 back item (loadout.js, unchanged), plus new wearable slots **Hat, Outfit, Boots, Charm x2**. Wearables are visible: they map onto the hero look layers that heroes.js / the Costume Workshop already drive (hat/back/face/scarf), so gear changes your look, with a "show cosmetic instead" toggle per slot.

Stat blocks on existing gear: `defineWeapon` specs gain an optional `rpg:{might, aim, ... , lvl}`; if absent it is derived: base power from the weapon's own `damage`, `fireRate` and `tier`, so all current weapons work in RPG games on day one.

Rarity and affixes (items roll when they drop):

| Rarity | Colour | Affixes | Stat budget |
|---|---|---|---|
| Plain | white | 0 | 1.0x |
| Fine | green | 1 | 1.15x |
| Rare | blue | 2 | 1.3x |
| Heroic | purple | 2 + 1 trait | 1.5x |
| Mythic | gold | fixed, hand-authored uniques (2 per franchise) | 1.7x |

Affix pool (24, each changes play, not just a number): Vampiric (heal 2% of damage), Chilling/Burning/Shocking/Soaking (apply the element), Echoing (every 5th shot fires twice), Weighted (more knockback, slower), Featherlight (+1 air attack before landing), Magnetic (pulls pickups), Thrifty (25% chance to save ammo/mana), Lucky (+Luck), Thorned (melee attackers take damage), Guarded (first hit each 20 s is blocked), Swift Hands (reload/charge 30% faster), Long (melee range +25%), Ricochet (shots bounce once), Piercing (shots pass through one foe), Greedy (sparks +20%, HP -10%), Angler's, Netter's, Digger's (activity bonuses), Bard's (music buffs last longer), Tamer's (pal XP +25%), Gambler's (damage varies 50-170%), Homely (bonus from cosy score), Collector's (extra card pack odds from bosses).

Upgrading (P2): at a satchel bench, spend materials + sparks to raise an item +1 to +5 (each +6% budget); salvage unwanted gear into materials. Sets (P2): 16 three-piece wearable sets (one per franchise) with a 2-piece and a 3-piece bonus.

### 4.4 Loot tables - P1

`ext.rpg.loot[name] = { rolls, entries:[{give, w, n:[min,max], lvl:[a,b], if?}] , guaranteed:[...], pity? }` where `give` is any item id, `gear:<id>` (rolled), `sparks`, `pack:<line>`, `table:<other>` (nesting), `nothing`.

- Sources: enemy `$loot` (default = franchise table, replacing the fixed two-material `FOE_DROPS` only when RPG is on), `loot_chest` part (4 looks: wooden, iron, royal, mimic), breakables, fishing junk, dig spots, quest rewards, rule action `give {table}`.
- Built-in tables: 16 franchise common tables, 16 franchise elite tables, boss tables, "pantry", "toolbox", "treasure S/M/L".
- Luck shifts weights toward rarer entries; `pity` guarantees a Rare+ within N rolls.
- Feel: drops burst out physically and fly to you (satchel pickup behaviour, kept); rarer items get a coloured light beam and a distinct chime; a loot ticker lists them at the screen edge; chests open with a wind-up, light spill and a hop.
- Editor: a loot table editor with plain rows and a "roll 100 times" preview that shows the distribution, so makers can see what they made.

### 4.5 Consumables (60) - P1 for 36, P2 for the rest

Used from the quick ring or the bag; cooked/crafted/bought/looted.

| Group | Items and effects |
|---|---|
| Meals (cooked; one meal buff at a time, 5 min) - 20 | **Grilled Minnow** heal 15; **Fish Pie** heal 60; **Chowder** heal 40 + swim stamina x2; **Sashimi Platter** (size 5+ fish) heal full + Luck 5; **Root Stew** heal 30 + Grit 3; **Veggie Skewer** heal 25 + Zip 3; **Pumpkin Soup** heal 50 + cold resist; **Chilli Bowl** fire resist + Might 4; **Frostberry Sorbet** heat resist + Spark 4; **Honey Toast** XP +15%; **Berry Tart** mana regen x2; **Corn Chowder** HP regen 1/s; **Miner's Pasty** dig finds +1; **Angler's Sandwich** bite window +30%; **Bug-hunter's Trail Mix** quieter steps; **Kelp Wrap** breathe under water 3 min; **Cactus Juice** no thirst/heat drain + Aim 4; **Glowcap Risotto** see hidden things (reveals invisible platforms/cracks); **Giant's Feast** (Giant crop) all stats +3; **Mystery Hotpot** (any 3 leftovers) random meal buff |
| Tonics (instant) - 10 | **Heart Tonic** heal 25 (the existing recipe, renumbered); **Grand Tonic** heal full; **Mana Fizz** mana 50; **Antidote Syrup** clears poison/burn; **Thaw Tea** clears freeze/chill; **Dry Towel** clears Soggy/shock weakness; **Smelling Salts** revive a downed companion/pal; **Second Wind** refills stamina and dashes; **Lucky Clover Drop** next loot roll +1 rarity; **Nap in a Bottle** a mini Well Rested for 5 min |
| Brews (timed, stack with meals) - 10 | **Zoom Brew** (existing: boots power-up), **Wing Brew** (existing), **Stoneskin Brew** defence +10 for 60 s, **Giant Brew** bigger, more Might, more knockback 45 s, **Tiny Brew** shrink to pass small gaps 45 s, **Ghost Brew** enemies lose you 20 s, **Magnet Brew** pickups fly to you 2 min, **Spring Brew** +1 air jump 60 s, **Owl Brew** night vision until dawn, **Chatterbox Brew** understand creature barks (hint lines from enemies and pals) 5 min |
| Throwables - 8 | **Fuse Bomb** (existing), **Sticky Jam Jar** slows foes in a puddle, **Pepper Puff** stuns and makes foes sneeze out loot, **Snowball Bundle** freezes, **Bubble Flask** lifts a foe in a bubble, **Seed Bomb** plants a random flower patch (attracts bugs), **Flash Marble** blinds sentries (stealth), **Decoy Squeaker** portable Decoy Toy |
| Scrolls and tools - 6 | **Homeward Bell** warp to your house/last signpost; **Dowsing Twig** points to buried things for 3 min; **Map Scrap** reveals a map region; **Picnic Blanket** place a rest spot (save + cook) once; **Scarecrow Charm** enemies below your level avoid you 3 min; **Rewind Sand** restore position and HP from 5 s ago |
| Pal and companion - 6 | **Pal Treat**, **Treat Basket** (existing), **Growth Gummy** (existing), **Bond Biscuit** companion bond +1, **Pep Whistle** all pals/companions use their skill now, **Cosy Blanket** fully heals pals/companions |

### 4.6 Quest editor: 14 step types - P1

A quest = `{ id, name, giver?, summary, steps:[...], rewards, requires?, repeat?, tracked }` stored in `GameProject.story.quests` (cross-level) or `level.ext.quests` (single level). Steps run in order; a step can hold several parts with `all`/`any`; a Choice step branches. Each step type wraps an existing objective report where one exists, so nothing in objectives.js is thrown away.

| # | Step type | Maker fills in | Runs on |
|---|---|---|---|
| 1 | **Talk** | who (tag), optional dialogue node to play | `talk` report |
| 2 | **Go to** | zone / spot / level entrance, optional time limit | `enter` trigger, `reach_goal` |
| 3 | **Collect** | item tag or id, count | `collect` report, bag counts |
| 4 | **Defeat** | enemy tag/group, count, optional "with" (weapon/element/no damage taken) | `defeat` report + hit info |
| 5 | **Bring** | item(s) to who or to a pad; consume yes/no | `deliver` / `fetch` |
| 6 | **Escort** | who, to which flag/spot, must-survive | `escort` |
| 7 | **Use at** | item or tool at a spot ("ring the bell", "plant the seed here", "pour water") | new `useAt` report from interactables |
| 8 | **Make** | craft/cook/build an item or any item with a tag; or place N furniture with a tag | satchel craft, cooking, placer events |
| 9 | **Catch** | fish / bug / dig find by id, tag, size or time ("a night fish over 30 cm") | activity `caught` event |
| 10 | **Win** | a contest: Scuffle duel, pet battle, race, sport match, party micro-game, style rank, scorecard medal | each system's result event |
| 11 | **Photo** | subject tag, count | `photo` |
| 12 | **Survive / Beat the clock** | seconds, or finish steps N..M within T | `survive`, timers |
| 13 | **Choice** | 2-4 labelled outcomes, each with `goto` step and `set` flags (the story branch) | dialogue choice or world trigger |
| 14 | **Wait for** | a rule/flag/var/time of day/day count/friendship/level/card count condition | condition atoms (4.7) |

Rewards: sparks, XP, items, gear (fixed or table), card/pack, furniture, friendship, skill point, unlock (level, shop stock, villager), set flag, play cutscene. Quest states persist in `save.quests[id] = {step, parts, state}`.

Editor UX: a quest is a vertical list of sentence cards ("Bring **3 Honey Trout** to **Burr**"), dropdowns only, the same visual language as Rules cards; a Choice step forks the list into columns; "Test from this step" button; warnings for unreachable steps or tags that match nothing in the game. Quest log (replaces the 37-line `questlog.js`): tracked quest pinned on the HUD with a distance arrow, journal with Active/Done tabs, per-step hints, "show on map".

Starter templates (one click, then edit): Fetch errand, Monster hunt, Delivery run, Mystery (talk chain + Choice), Tournament (three Win steps), Collector (Catch x3), Rescue (Go to + Escort), Build project (Make + placed furniture).

### 4.7 Dialogue trees - P1

Format per PLAN3 3.7 (`ext.dialogues[name] = {nodes:[{id, who, say, choices, goto, do}]}`), legacy `'|'` scripts auto-convert to a linear chain. This doc fixes the vocabulary.

| Feature | Spec |
|---|---|
| Node kinds | Line, Choice, Branch (first matching condition), Random (weighted pool, optional no-repeat), Hub (returns here after sub-branches; "anything else?"), Action, End |
| Conditions (`if`) | `flag`, `var op value`, `hasItem(id,n)`, `sparks >= n`, `stat(name) >= n` (shown as a tagged choice: "[Might 8] Lift the gate"), `level >= n`, `quest(id) is state/step`, `friendship(who) >= n`, `time is phase`, `weather is x`, `hero is id`, `hasCard`, `beat(who)`, `seen(node)`, `visits >= n` |
| Effects (`do`/`set`) | set/add flag or var, give/take item or sparks, start/advance quest, open shop / trade / duel / battle, friendship +/-, play cutscene, fire rule channel, teleport, join/leave party, set NPC schedule override |
| Text | `{player}`, `{hero}`, `{var}`, `{item:id}` (coloured name + icon), `{key:action}` (glyph from glyphs.js), pauses `{.}`, shake/wave emphasis tags |
| Presentation | Speaker name plate in franchise colour, 6 emotes (happy, sad, cross, surprised, thinking, sleepy) driving the townsfolk rig's face/idle, voice blips from `voice:{pitch,rate}`, camera two-shot (existing hub framing), choice list up to 5 with greyed-out locked choices that say why |
| Memory | `seen` per node and `visits` per NPC in `save.flags`; "once" lines; greetings that change by friendship and time of day |
| Barks | Short overhead lines outside conversations keyed by context (rain, night, player holding a fish, player wearing their set) |
| Editor | Node graph with auto-layout, plus an "outline" text mode for fast writing (indented lines; `>` for choices) that round-trips with the graph; play-from-node; unreached-node and dead-end lint |

### 4.8 Skill trees - P1 (structure + 6 heroes), P2 (all 17)

Each of the 17 heroes has a 12-node tree: 3 branches x 4 tiers. Branches are always **Move** (traversal options), **Fight** (combat verbs) and **Knack** (the hero's hobby/utility, linked to another kit). Tier 1 costs 1 point, tier 2-3 cost 2, tier 4 (capstone) costs 3 and needs level 15; a full tree is 24 points, so by level 25 a hero is complete and further points go to the shared **Perk board** (4.9). Respec for sparks at any save point. The hero's existing passive (heroes.js `PASSIVES`) is the free root node, so current behaviour is unchanged at level 1.

Node kinds: new move (e.g. air dash), move upgrade that adds a property (dive breaks crates), combat verb (charged spin, parry), resource (mana on stomp), kit link (see fish shadows through reeds).

| Hero (root passive) | Move capstone | Fight capstone | Knack capstone | Notable lower nodes |
|---|---|---|---|---|
| Lad (Classic) | **Triple Flourish**: third jump of a chain can be redirected mid-air | **Bop Chain**: each stomp in a chain deals +1 and refunds the air jump | **Jack of All**: equip one tier-3 node from any other hero | Coin trail on long jumps; wall-kick resets dive |
| Meadow hero (Spring Heels) | **Sky Hop**: a third air jump that leaves a bounce cloud others can use | **Seed Scatter**: ground pound throws 6 seed shots | **Green Thumb**: crops you water grow a day faster | Bounce pads launch 20% higher; flowers heal on touch |
| Star hero (Rocket Dive) | **Afterburner**: hold dive to fly straight for 1.2 s | **Lock-on Volley**: ranged heavy hits up to 4 marked foes | **Salvager**: machines drop double metal/spark | Dive breaks metal crates; hover 0.4 s at dive apex |
| Realm hero (Stalwart) | **Shield Surf**: slide down slopes on your shield, bash at the end | **Riposte**: a perfect block stuns and guarantees a crit | **Quartermaster**: one extra Charm slot | Block while carrying; heavy attack cleaves |
| Tide hero (Sea Legs) | **Dolphin Leap**: breach jumps chain off the surface 3 times | **Tidal Slam**: pound in water sends a wave that carries foes | **Old Salt**: fish shadows show their pattern; Anchor fish rest longer | Underwater dash twice; hold breath double |
| Gulch hero (Gold Magnet) | **Rail Rider**: jump between rails/ropes without losing speed | **Fan the Hammer**: empty a clip in one burst, auto-reload on a kill | **Prospector**: dig cracks visible from 20 m; +1 gem from geodes | Magnet pulls loot beams; minecart boost |
| Gloom hero (Quick Hex) | **Bat Blink**: short teleport through thin walls/grates | **Hex Chain**: a spell's status jumps to 2 nearby foes | **Night Owl**: night bugs and fish 2x as common; better rare odds at night | Spells free while hidden; lantern reveals secrets |
| Fern hero (Vine Grip) | **Vine Whip**: grapple-swing from any ceiling within 6 m | **Stampede**: sprint 1.5 s then shoulder-charge through small foes | **Beast Friend**: taming needs one less heart; mounts never buck | Climb 30% faster; wall-jump higher off vines |
| Volt hero (Neon Stride) | **Wall Run**: run along walls for 2 s | **Overclock**: 6 s of doubled attack rate after 10 style points | **Hacker**: open locked tech doors/chests with a quick timing lock | Grind rails faster; dash through lasers |
| Champ hero (Bounce Back) | **Pole Vault**: plant a pole from a run for a huge arc | **Power Serve**: thrown/kicked props home in and pierce | **Team Captain**: companions gain your meal buffs | Stomp chains build style faster; catch thrown bombs |
| Crumb hero (Rolling-Pin Slam) | **Butter Slide**: belly-slide that keeps speed uphill | **Dough Wrap**: pound traps small foes into throwable dough balls | **Head Chef**: cooking yields two portions; Grand dishes more often | Pound makes a shockwave ring on jelly; eat faster |
| Frost hero (Snow Treads) | **Ice Path**: sprinting over water freezes a 1 m trail for 3 s | **Snowball Roll**: roll a growing snowball from snow ground | **Cosy Soul**: Well Rested lasts twice as long; hearth cooking bonus | No sliding on ice (toggle); freeze duration +50% |
| Fold hero (Paper Light) | **Paper Plane**: glide after a double jump, steerable | **Thousand Cuts**: spin attack that reflects shots | **Scribe**: craft cards for 20% less Lint; see pack rarity before opening | Slip through 0.5 m gaps; fall damage none |
| Dune hero (Sun Battery) | **Sand Swim**: dive into sand and resurface up to 8 m away | **Sunbeam**: channel mana into a piercing ray | **Tomb Reader**: buried relics always identify; mirrors puzzle hints | Mana from standing in light; heat immune |
| Stomp hero (Big Boots) | **Grow Stomp**: pound from height briefly doubles your size | **Wrecking Charge**: break through weak walls at a run | **Demolition Expert**: breakables drop double materials | Carry heavy props; knockback immunity while pounding |
| Carni hero (Tumbler) | **Trapeze**: any hanging bar/rope gives a giant swing and release flip | **Juggler**: carry and throw up to 3 small props in sequence | **Showstopper**: style ranks pay double sparks; duel coin flips favour you | Flips build style; land on enemies to bounce higher |
| Cloud hero (Wind Rider) | **Updraft**: create a gust column once per jump chain | **Gale Burst**: push all foes away, off ledges | **Navigator**: map shows wind lanes, hidden clouds and the day's weather | Glide longer; air control while carrying |

Implementation rule: a node is `{id, hero, branch, tier, label, text, apply(player, ctx) -> dispose}`; Move nodes register extra states/transitions through the player-moves module (PLAN3 Wave 1 stream 3), never by editing base tuning.

### 4.9 Perk board (shared, P2)

16 perks, one slot per 5 levels (max 10 slotted): Pack Rat (bag stacks +50%), Haggler (shops 10% off), Deep Pockets (quick ring 6 slots), Lucky Find (chests +1 roll), Light Sleeper (sleep anywhere with a blanket), Animal Whisperer (pal verbs faster), Sure Hands (wider reel band), Soft Step (bugs flee later), Keen Eye (collectible sparkle from further), Thick Skin (first hit after a checkpoint is ignored), Quick Learner (XP +10%), Big Spender (5% of spending returns as Lint), Card Shark (see the top card of your deck once per duel), Green Aura (crops near you never pause), Pathfinder (fast travel free), Heirloom (one item keeps its upgrades when salvaged).

### 4.10 Companions - P1 (pals as companions), P2 (NPC companions)

Party = hero + up to 2 companions (pals count; max 3 followers total as today).

| Aspect | Spec |
|---|---|
| Who | Any townsfolk with the `companion` role (recruit by quest, friendship 6, or hire for sparks) and any pal. NPC companions reuse the NPC `escort` follow behaviour that npc.js already has, upgraded with jump-link following (they copy your last jump arc; teleport-catch-up if left behind 3 s). |
| Roles (6) | **Bruiser** (taunts, melee), **Ranger** (ranged, marks targets), **Mender** (heals, revives), **Tinker** (places a trap from the Trap Kit set, opens tech), **Scout** (reveals map, finds secrets, steals loot), **Bard** (buff songs, calms foes). Role sets AI and one active **Skill** on a cooldown you can call. |
| Commands | Follow / Wait here / Focus my target / Use skill; a 4-way hold menu. Field verbs: boost you up a ledge, hold a switch (a second body for co-op style puzzles), carry a prop, light a torch. |
| Growth | Level with the hero (shared XP at 70%); 5 bond ranks from adventuring together and Bond Biscuits; each rank unlocks: skill upgrade, a field verb, a personal quest, a combo move with the hero (e.g. launch-throw), their card. |
| Down state | Knocked-out companions sit down and revive after 10 s out of combat (pals' rule), instantly with Smelling Salts. Never a fail state. |
| Banter | Context barks (new region, boss sighted, you fell in water, you caught a legendary fish). |
| Built-in archetypes (12, two per role, makers reskin onto any townsfolk look) | Bruisers: the Retired Knight, the Rugby Yeti; Rangers: the Slingshot Twin, the Drone Wrangler; Menders: the Herbalist, the Lighthouse Nurse; Tinkers: the Clockmaker's Apprentice, the Paper Engineer; Scouts: the Map Thief, the Cloud Cadet; Bards: the Banjo Ghost, the Carnival Caller |

### 4.11 Map screen - P1

| Layer | Spec |
|---|---|
| Level map | Generated at level load from a top-down orthographic render of static geometry (one 512 px texture; height-tinted, water blue, hazards hatched), split into up to 4 height bands for vertical levels with a band switch. Makers can override with `map_region` volumes (name + colour) and a "hide from map" tag. |
| Fog | 8 m cells revealed as you walk within 12 m; region names fade in on first entry (+XP). Stored as a bitset in `save.map[levelId]`. |
| Pins | Automatic: quest targets, quest givers (!), shops, save/rest points, villagers' current positions (once friendship >= 2), duelists, fishing spots found, signposts, home. Player pins: 8 stampable icons. Legend with per-category toggles. |
| Fast travel | `signpost` parts: activate by touching; travel between activated signposts from the map (maker can require a Homeward Bell or sparks). |
| Minimap | Optional corner disc (north-up or rotating), shows pins within 30 m and the tracked quest arrow; off by default in pure platformer games. |
| World map | The Game layer's `WorldMap.js` shows worlds and levels; the RPG kit adds per-level completion rings (quests, catches, cards, map %) and a party summary. |
| Controls | Pan with move keys/drag, zoom 3 steps, cycle pins with next/prev, "track this", all through MenuNav. Opening the map pauses in single-player. |
| Maker props | `systems.rpg.map` on/off; per-level `fog` on/off, start revealed, custom map image region labels; `map_marker` part (icon, label, show-when condition). |

### 4.12 RPG HUD and menus
Character sheet (stats with plain-word tooltips, equipment paper-doll using the live hero model on a turntable, compare-on-hover arrows), Skills (tree view per hero), Bag, Quests, Map, Party. One tabbed pause-screen book, one input model. Damage numbers, enemy level badges and loot beams can each be switched off by the maker for a cleaner look.

Targets: 6 stats, 50 levels, 5 wearable slots + existing 5, 5 rarities, 24 affixes, 60 consumables, 14 quest step types, 8 quest templates, 17 trees x 12 nodes (204), 16 perks, 6 companion roles / 12 archetypes.

---

## 5. Integration map

### 5.1 With the Game layer (PLAN3 3.7)

| Game layer piece | Cards | Home | RPG |
|---|---|---|---|
| `GameProject.systems` | `cards:{enabled, pool, starters, rules, sets}` | `home:{enabled, ladder, catalogue, dayLink}` | `rpg:{enabled, cap, map, damageNumbers, statNames?}` (makers may rename the six stats) |
| `GameSave` | `save.cards = {own:{id:[n, nFoil]}, seen:[], lint, decks:[...], pity:{}, beat:[]}` | `save.home = {plots, stock, friends, museum, garden, day, mail, records}` | `save.stats = {lvl, xp, pts, alloc, skills:{hero:[...]}, perks}`, `save.inventory`, `save.quests`, `save.map`, `save.party` |
| Level-clear card | Pack reveal row | "New in your mailbox" row | XP bar fill, loot summary |
| Title / file select | Card count on the save tile | House thumbnail on the save tile | Level and playtime on the save tile |
| World map | Duelist ladder progress | Home plot shortcut | Completion rings |
| `ctx.save` absent (sandbox level) | Global binder in `toybox.cards.v1` (one new key, memory fallback) | Session-only home (resets on exit) with a banner saying so | Session-only stats |
| Hubs (`hub.js` links) | Tables and kiosks live naturally in hubs | The home plot is usually in the hub; `registerCarrier('home')` not needed because GameSave holds it | `registerCarrier('rpg')` keeps stats across level links even without a save |
| Rules (3.2) | Triggers/actions in 2.15 | Triggers/actions in 3.13 | `levelReached`, `questStep`, `questDone`, `statCheck`; actions `giveXP`, `startQuest`, `advanceQuest`, `joinParty` |

### 5.2 With existing systems

| Existing system | Change | Kind |
|---|---|---|
| `satchel.js` | Bag storage moves behind `ctx.bag` (1.1); `MATERIALS` +8; `TABS` +Furniture, +Bait and Tools, +Kitchen; recipes may require a station tag and a known plan; `give` gains `{item:id}`; `FOE_DROPS` deferred to loot tables when RPG is on | extend in place |
| `making.js` | Core becomes `createPlacer` (1.3); Wand/Trap Kit are clients; new anchors; `MAX_PLACED` stays for the Wand only; placed furniture persists via `save.home` | refactor, same exports |
| `shop.js` | Stock grammar, rotation, list UI, sell tab, hours (3.5); `grant()` learns item classes via `bag.add`; prices from `defineItem.value` | extend in place |
| `objectives.js` | New report types `useAt`, `caught`, `made`, `won`; quests (4.6) drive objectives through the same `report()`; legacy `group/activate/reward` quests still work and appear in the new log | extend |
| `npc.js` | Roles (1.4); dialogue trees with legacy conversion; schedules replace `wander` when present; hub panel input moves to MenuNav (fixes the per-substep edge bug) ; emotes on the rig | extend |
| `stickers.js` | New page "Collector" (cards), "Homebody" (cosy), "Adventurer" (RPG); feats listen to the new events | data only |
| `pals.js` / `hatchery.js` | Pals are companions (4.10); crops are treats (spicy/sweet feed the evolution branches); Bug Net gains catch; dig pals sniff cracks; pal bed furniture opens the den | hooks |
| `heroes.js` | Passive = tree root; wearables drive the look layers; wardrobe/mirror furniture open the workshop | hooks |
| `clock.js` / `weather.js` | Day rollover event `newDay`; schedules, shop hours, fish/bug availability, crop growth read `clock.phase/hours` and weather; Sleep sets the clock | read + one event |
| `elements.js` | RPG damage multipliers; affixes apply elements; card statuses mirror element names so the vocabulary is shared | read |
| `stealth.js` | Bug and fish skittishness use the noise model | read |
| `style.js` | Style rank feeds XP bonus and two skill nodes | read |
| `party.js`, `sports.js`, `racing.js` | Results feed the Win quest step and villager Play requests; arcade cabinet furniture launches a micro-game | events |
| `stable.js` / `garage.js` | Carrots and apples as bond items; hitching post / garage door furniture as access points at home | hooks |
| `boxgen.js` | Daily Box pack and a daily cosy request | hook |
| `gfx/thumbnails.js` | Card art atlas path (192 px, per-set cache) | new export |
| `core/Collection.js` | "Seen" ids also unlock card crafting visibility | read |

### 5.3 How the three kits feed each other (the loop that makes it one game)

- Explore a level -> meet toys (cards become craftable), earn packs, find fish/bugs/relics, gain XP.
- Go home -> cook catches into meals that buff the next run, display the best ones (cosy score -> Well Rested XP bonus), plant what you found.
- Villagers want what the levels hold -> friendship -> recipes, cards, companions, quests that send you back out.
- Duel villagers with decks built from the toys you met; win furniture mats, packs and quest steps.

---

## 6. Dependencies, hooks, build order, QA

### 6.1 Dependencies on Wave 0/1 cores

| Core | Needed for |
|---|---|
| Game layer (GameProject, GameSave, GameRunner, `$pid`) | All persistence; one-time pickups; systems flags. Hard dependency for P1 of every kit. |
| Rules (`ext.rules`, free channels, `fire`, entity `onRuleAction`) | All triggers/actions listed in 2.15, 3.13, 5.1; Signal furniture. |
| Input (Bindings contexts, MenuNav, glyphs) | Every panel here: binder, duel, decorate, bag, shop, map, dialogue. |
| Camera (modes `fixed`, `topdown`, volumes) | Duel table view, decorate view, interiors, fishing framing. |
| Water (volume queries: is point in water, surface height, current, kind) | Fishing in pools/rivers/blobs/soup, kelp crops, museum tunnel. |
| Motion (`path_track`) | Villager routes, model railway, bugs riding movers. |
| Terrain (world-scale UVs, paintable ground) | Room finishes at any size, diggable/tillable tiles, plot ground paint. |
| Behaviours / `territory` | Enemy level zones, villager bounds. |
| Engine services (instancing, `ctx.rng`, `ctx.time`) | Bugs as instanced actors; deterministic duels and loot for replay tests. |
| Bundle (kit chunks) | `kit-cards.js`, `kit-home.js`, `kit-rpg.js` lazy-loaded by `registry.ensureFor(level)` only when a level/game uses them. |

### 6.2 Hook requests (for docs/HOOKS3.md)
1. `ctx.bag` service created by World before systems; satchel adopts it.
2. `clock.js` emits `newDay {day}`; `ctx.save.day` counter.
3. `defineItem` registry and `give` rule action resolving any item id.
4. `objectives.report` accepts the new types without a listed objective (quests listen).
5. `npcHub` exposes `registerRole(name, {choices(npc), props})`.
6. `thumbnails.js` exports `renderCardArt(def, size)` with a set-level atlas cache.
7. Player: `player.addMove(spec)` for skill-tree moves; `player.rpg` stat block read by combat hit maths behind `ctx.rpg?.on`.
8. Enemy base reads `$lvl` / `$loot`; `enemyDied` payload carries level and rank.
9. Water query API: `ctx.water.at(point) -> {inside, surfaceY, kind, current}`.
10. LevelClear card accepts extra rows from kits.

### 6.3 Build order

| Step | Cards stream | Home stream | RPG stream |
|---|---|---|---|
| A (P1 core) | Generator + manifest, binder, packs, Lint, rules engine with 28 keywords, Basics set, 4 starter decks, AI tiers 1-2, table part, 6 duelists | Bag, Placer, plot + generated interiors, decorate mode, base range + 8 sets, shop rotation + sell, fishing, bugs, digging | Stats, levels, enemy levels, wearables, loot tables + chests, 36 consumables, quest steps + log, dialogue trees, map screen |
| B (P1 content) | 16 franchise sets tuned by `cards.sim`, all 20 duelists, traders, swap board | Other 8 sets, museum, gardening, cooking, villagers (schedules, friendship, requests) | Skill trees for 6 heroes, pals as companions, 8 quest templates |
| C (P2) | Keywords 29-42, teasers, draft, ladder, loom, foil crafting | Events calendar, flowers/pests, inspector, catalogue desk | Remaining 11 trees, perks, NPC companions, upgrading, wearable sets |
| D (P3) | Maker card sets, friend slips, restitch | Spark Sapling, friend plots via telescope | Mythic uniques per franchise |

### 6.4 QA additions (dev/qa)
- `cards.sim.mjs`: 50k AI-vs-AI games per balance pass; flags per-card win contribution outside 42-56%, first-player win rate outside 48-54%, median game length outside 6-10 turns, any infinite loop (turn action cap 60).
- `cards.gen.mjs`: every manifest card resolves to a live def and renders art; set sizes and rarity counts exact; no two cards with identical stat/keyword lines inside a set.
- `home.place.mjs`: place/move/stash 500 random valid items, save, reload, compare; door-reachability invariant; budget meter.
- `home.day.mjs`: simulate 30 game days: every crop reaches harvest, shop rotations differ day to day and repeat for the same seed, villagers are at their scheduled spot within 1 m at each block midpoint.
- `fish.bot.mjs` / `bug.bot.mjs`: a scripted player can catch every species under its stated conditions; every fight pattern is winnable with the Bamboo rod.
- `rpg.curve.mjs`: time-to-kill and hits-to-die stay inside bands at equal level across levels 1-50; no stat allocation makes a jump impossible or changes the movement replay hashes.
- `quest.walk.mjs`: every built-in quest and template is completable by a bot; no step references a missing tag.
- Checklists in docs/qa: "collect, build a deck and beat three duelists"; "move in, furnish a room to 4 hearts, fill one museum wing"; "level 1 to 10 with a companion, finish a branching quest".

### 6.5 The five biggest ideas
1. **Shelf Scuffle is about the shelf**: four lanes, two edges, Shove toys off into a Dented return; cards are generated from the live part registry so the set grows with the game.
2. **You must meet a toy to craft its card**: collecting is driven by exploring levels, with packs earned from every other system.
3. **Furniture has verbs**: every set carries pieces that link to another system (display cases, Scuffle table, arcade cabinet, pal bed, cooking), and a cosy score turns arranging into buffs.
4. **Cosy activities are skill games tied to the new engine cores**: fish fight patterns in any water volume, bug behaviour classes using stealth, digging, crops with platforming uses (beanstalk ladders, bounce melons).
5. **One bag, one wallet, one save, NPC roles**: the RPG layer (stats that never touch movement feel, 14 quest step types, dialogue trees, hero skill trees, companions, map) is glue that makes satchel, shop, objectives and townsfolk one coherent game.
