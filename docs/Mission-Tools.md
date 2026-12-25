# Toybox Builder · What would combining the mission tools change?

**The number of systems inside the game makes no difference by itself.** If the controls, available rules and results in play stay the same, there is no design choice for a maker to make. The choice worth making is what you want to be able to do.

## One example

Nell wants Lad to light two beacons. Lad lights the east beacon **before meeting Nell**. When they finally talk, should her request start at **1 of 2** or **0 of 2**?

- **1 of 2** makes sense if Nell cares whether the harbour is lit. The goal, her request and the gate can all use the **same record of which beacons are lit**. A player who explored early gets credit. Lighting the same beacon twice never counts as two.
- **0 of 2** makes sense if Nell is timing a new challenge. The harbour gate might already be open, but her challenge counts **only new actions since accepting it**. The player needs a way to repeat those actions, or the challenge could become impossible.

A single editor could offer both behaviours. Separate editors could too. The important control is **what counts and since when**. The game should preserve how an existing level works. New levels can offer genuinely different experiences.

## What you can build today

| Where to look | What you control |
| --- | --- |
| Level Settings → Goals | What counts towards clearing this level. An optional photo can sit alongside the required goals. |
| Exploration | Where Lad can go. A gate can check an ability, item or saved fact and can remember opening. |
| RPG → Quests | The steps in a character’s request, choices, prerequisites and rewards. |
| Story paths and dialogue | What a character says, which decisions change the world and which ending is recorded. |

For example, you can have a reply set a saved fact named `beacon_lit` and have an Ability Gate require `flag:beacon_lit`. The reply and gate are **already connected during play**. A shortcut from the gate to the reply would only save you time when editing. A shortcut would neither create that connection nor decide whether the gate stays open on a retry.

The following are design proposals. The early-credit control, unified editing view and cross-tool playtest explanations described below are examples of what could be added.

## Three improvements you could use independently

| Change | What you gain | What you give up or have to manage |
| --- | --- | --- |
| **Easier navigation** | Stay in the door inspector and open the reply that sets its requirement. The current simple checklist stays quick. | A long story still sends you between screens. You still have to choose and maintain the connections yourself. |
| **One mission editor** | See the speakers, goals, routes, rewards and consequences together. Find every use of a mission without knowing where to look first. | A small level can get buried in campaign controls. A checklist needs a short path. A change spanning several pieces needs one reliable Undo. |
| **Reusable objectives** | Define “light both beacons” once. Let Nell, the gate and the level checklist refer to that objective. Choose whether to count earlier actions, whether progress survives a retry and whether a reward can repeat. | Editing a reused objective affects every place that uses it. Makers need to see those places, make a separate copy easily and avoid accidentally making a side quest mandatory. |

**My recommendation** is to prioritise reusable objectives and a clear view of what uses them. Keep a short checklist available. A large mission view would be useful for a branching campaign, but it should be possible to build one gate or finish condition without ever opening it. No consolidation has been chosen.

## Two ways to judge a design

### Build a small level in a few steps

Place two lighthouse keepers. Give each a different tag. Add two **Talk to someone** goals using those tags. Choose **All goals** and mark a photo optional. Neither combat nor an RPG campaign is needed.

A good design lets you do this quickly, explains that the second conversation clears the level and lets you require a separate exit if you prefer. Talking to the first keeper twice must leave the second box empty. If you later add Nell’s quest with the same name as a level goal, the dialogue picker should make the destination unmistakable.

### Trace a branching campaign through a retry

Send medicine on the last ferry or stay to light the beacon. Only the second choice opens the upper pier. Nell offers a reward on the next island. Completing her request does not have to clear the stage or end the story.

A useful playtest view would show why the gate is closed and let you inspect the responsible choice. It would distinguish “This run has one beacon lit”, “The gate was unlocked on a previous visit” and “Nell already paid you on this save”. It should be possible to replay the chapter without paying twice or overwriting the completed file. This explanation can be built with either internal design.

## Where A, B, C and D fit

These letters described implementation combinations. They did not identify four sets of gameplay features.

| How progress is stored ↓ / Where you edit → | Separate screens with shortcuts | One mission editor |
| --- | --- | --- |
| Each tool continues to track its own progress | **A** | **C** |
| One system tracks all three kinds of progress | **B** | **D** |

**A and B can feel identical. So can C and D.** A shared system could reduce repeated code for checking prerequisites, saves and rewards. It would also need to preserve old level counters, permanent unlocks, repeated quests and ambiguous dialogue references. A bug in one new rule could affect all three. Keeping the older systems avoids converting existing progress, at the cost of maintaining connections and checking that they agree. Neither approach automatically supplies early credit, a better editor or a playtest explanation.

The Build 43 tests cover the existing types of progress, dialogue targets with matching names, separate save files, repeated conversations and remembered gates. No old projects or saves need converting for this comparison.
