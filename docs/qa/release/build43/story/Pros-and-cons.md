# Toybox Builder · Should the mission tools be combined?

20 December 2026 • Design decision for the maker

There are two independent questions.

1. **Where do you build it?** An editor is a screen you use to make a game. You could keep using three screens, with shortcuts between them, or put the controls together on one screen.
2. **Who keeps track while you play?** The game needs to remember which tasks you have done, which routes are open and which rewards you have claimed. Each part can keep its own records, or one shared system can manage all three kinds of progress.

| While you play ↓ / While you build → | Separate screens with shortcuts | One mission editor |
| --- | --- | --- |
| **Each system keeps its own records** | **A** · Separate screens, separate tracking | **C** · One screen, separate tracking |
| **One system keeps all the records** | **B** · Separate screens, shared tracking | **D** · One screen, shared tracking |

Imagine a lighthouse keeper asks you to light the beacon. Lighting it opens a gate and earns you a prize. In **A** and **B**, you edit the task, the gate and the prize in their own screens. In **C** and **D**, you can edit them together. In **A** and **C**, the quest and the gate communicate through a saved fact such as `beacon_lit`. In **B** and **D**, you can have the gate check the same task record that the quest uses.

**The player should get the same result in all four designs.** The maker could choose to reset a task on retry, leave the gate open permanently and pay the prize just once. A shared system would still need separate rules for those three outcomes.

## What the three tools do today

| Tool | Question it answers | Lighthouse example |
| --- | --- | --- |
| Level Settings → Goals | What must the player do to finish this stage? | Speak to two keepers. Taking a photo is optional. |
| Exploration, formerly Quest | Where can Pip travel, and which abilities or events allow access? | Lighting the beacon opens a gate to the upper pier. |
| RPG → Quests | What has a character asked for, which choice did the player make and what do they receive? | Choose who takes the ferry, then claim a reward on the next island. |

A dialogue reply can advance a task, change access or do both. An ending can record what the player chose while the level is still open. Makers need to be able to express these differences whichever interface they use.

## A · Separate screens, separate tracking

### Pros

- Quick to use for a single goal or an ability gate. A level with no combat can stay that way.
- Familiar control locations for people who have already made games.
- Low migration risk. Existing goal counters, door memory and RPG quest steps keep their lifetimes.
- The dialogue picker can identify a target as **Level goals · Lighthouse** or **RPG · Lighthouse**, even if their names match.

### Cons

- A new maker may look for a character quest under Exploration, or make an optional task into a win condition by mistake.
- A single story can require trips between dialogue, doors, level settings and the campaign editor.
- Similar conditions, previews and validation may need implementing more than once.
- Checking why an ending is unreachable can require tracing several different rules by hand.

**Most useful improvement under A.** Give each link a destination label, a way to open that target and an explanation of what progress survives a retry or a trip.

## B · Separate screens, shared tracking

### Pros

- One system can evaluate prerequisites, explain why a reply or door is unavailable, and show the order in which events occurred.
- A shared reward history can prevent a prize from being paid twice after a retry.
- Makers can reuse the same conditions for a conversation, a quest and a route.
- Existing simple editors can stay small. Shared progress can work without combat if it is independent of the RPG kit.

### Cons

- People still have to find each editor. A shared implementation offers little help with discovery on its own.
- Significant risk to saved progress. A stage counter may reset, an unlocked route may persist and an optional reward may pay once per file. A single generic “complete” flag would lose those distinctions.
- Old dialogue may name a task without specifying the system. Automatically choosing by name can redirect an existing conversation.
- A fault in the shared evaluator could affect many more games. The conversion would need independent checks for ordered and parallel objectives, retries, travel, permanent unlocks, repeated quests and New Game Plus.

**Most useful improvement under B.** A player or maker could ask why a door is closed and see the exact missing prerequisite, where to meet it and whether it has already been met in another area.

## C · One screen, separate tracking

### Pros

- The clearest entry point for a new maker. Start with a checklist and open advanced conditions only when needed.
- One view can trace the speaker, reply, gate, reward and ending of a campaign branch.
- A maker could choose a dialogue target directly from the mission and see every place that references it.
- Shared search, validation and previews reduce duplicated editing work. Each existing game system can continue reading and writing its own data.

### Cons

- Substantial interface design effort. A graph of every door and conversation can become harder to use than a short list.
- The interface must show which actions are optional, which clear the stage, which consume an item and which persist across travel.
- Some duplication remains underneath. Changes that touch several systems need one coherent Undo operation.
- Older projects can keep their format if edits go back to the original fields. A combined editor that also rewrites every mission would inherit the migration risks of B.

**Most useful improvement under C.** Select a locked door, see the two conversations that can unlock it, and jump directly to either reply without guessing which panel contains it.

## D · One screen, shared tracking

### Pros

- Build and test a whole sequence in one place. Select the gate to see the task that opens it, the exact choice the player made and why the gate remains locked.
- A door, a line of dialogue and a reward could refer directly to the same task. Renaming it once could update all three references.
- A maker could test a retry or trip from the same screen and see which progress will be kept. A shared record makes inconsistencies easier to investigate.
- Future features that span several parts of a mission could use the same editing controls and progress history.

### Cons

- This changes the editor and the way older games run. If a quest breaks, it can be harder to tell whether a control saved the wrong setting or the game interpreted it incorrectly.
- It combines B’s risks to existing saves with C’s risk of overwhelming a maker who just wants one checklist. It needs the most design, testing and maintenance during the change.
- A single rule applied too broadly can break unrelated games. A door may have been opened by a switch, an item or a quest. Changing the quest must respect how the door was actually opened.
- A shared system must remain small enough for a simple standalone level to work offline without loading the whole RPG toolkit.

**Most useful improvement under D.** Play up to a locked gate, reopen that gate in the editor and see “You lit the beacon, but you gave away the keeper’s key.” Change the requirement and try that exact situation again.

## Two practical comparisons

### A small level

The maker wants the player to talk to both lighthouse keepers in either order. Taking a photo is optional. The stage must work in a standalone file with no RPG system.

| Choice | What the maker does | What happens after a retry |
| --- | --- | --- |
| A | In Level Goals, add two **Talk to someone** goals with different tags. Require both. Mark the photo optional. | Existing level rules govern the checklist. |
| B | Use the same controls. The shared evaluator records progress for each tagged speaker. | Progress uses the stage's retry policy. No permanent RPG record is needed. |
| C | Choose **Checklist** in the mission editor, select both speakers, then add an optional photo. | The editor shows the stage's retry policy beside the list. |
| D | Build the same short checklist as C. | The shared system handles the retry and can show why each tick was kept or cleared. |

Talking twice to one person must never satisfy both entries. If the maker also wants Pip to reach an exit, **Reach the goal** needs a separate required entry.

### A branching campaign

Nell has one ferry seat. Sending medicine can save the keeper. Staying until dawn can light a beacon, open a shortcut and change a relationship. Another route leads to a different ending. An optional reward waits on another island.

| Choice | How the maker builds and tests the story |
| --- | --- |
| A | Link the reply to a saved flag. Set the gate to read that flag. Add the optional quest and its reward in RPG. Set the ending in Story paths. Inspect each link separately. |
| B | Author with the same tools. Inspect a common history to see whether the reply ran, the beacon condition passed, the gate remembered opening and the reward was paid. |
| C | Put the ferry decision in the centre of the view. Follow each branch to its flags, doors, rewards and ending. Inspect the required stage exit independently. |
| D | In the same view as C, select a playtest save. Follow the actual route taken through the decision, see who received medicine and check whether the prize has already been paid. |

A player should be able to save with the decision unanswered, reload it, choose either way and return to a previous room. Entering the next room must not grant a second reward or erase the other save file.

## Which change solves which problem?

- If the separate tools work well and finding the next screen is the main annoyance, **A** is the smallest change.
- If the screens work well but keeping track of the same event in different parts of a game is error prone, **B** addresses that directly.
- If the hardest part is finding and editing everything that belongs to one mission, **C** offers the most immediate benefit for makers while keeping old progress intact.
- If both problems are serious, **D** is a coherent long-term design. It can be built in stages. Try the shared editor on existing games first, then compare both ways of tracking progress on copies of the same saves before switching.

**My recommendation** is to keep the existing tools available and try C first if a redesign is wanted. That would let a maker judge the benefit of one screen before taking on a change to existing saves. It would also leave D open.

## What should survive any change

- Old dialogue with an ambiguous name keeps its existing lookup order. New dialogue can specify which kind of task it means.
- Opening an old game or completed save never silently rewrites it. Any future migration should be reversible and tested on a copy.
- A level can use a gate, conversation, checklist or ending without requiring combat.
- Clearing the stage, changing access, completing an optional character quest and recording an ending remain independent actions.
- An irreversible choice, a repeating task and a once-per-file reward need distinct rules.

The Build 43 work tests connections between existing tools, including same-name dialogue targets, an optional photo, repeated speakers, remembered gates, saved choices and separate campaign files. The proposed shortcuts and playtest views above are design examples. No consolidation has been selected or implemented.
