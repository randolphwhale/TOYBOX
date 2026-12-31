# Going through the game's lists

The game has many lists tucked into its corners: what a level, a stat, a skill, a weapon or clothes can give; what a rule can wait for, ask and do; when what is inside something comes out; what can be a goal. New features rarely visit all of them, so they drift apart.

**When.** After each large feature, before it is called finished. Also when the gate says an audit is due (`lists.test.mjs`: 40 entries came or went since the last one).

**What it covers.** Everything added since the last audit, not only the feature that set it off. `node dev/qa/successor/lists.test.mjs --show` prints every list, marks what is new, and names every change since the last audit's commit.

**How.** For each list, and for each thing added since:

1. **Add?** Does the new thing belong in other lists? Can a rule wait for it, ask about it and do it? Can a level, a stat, a skill, a weapon, clothes, a chest, a shop or a quest give it? Can it be a goal, give XP, show on the screen, stay or go back after dying?
2. **Remove?** Is an entry left over from the legacy game, a double of another, without effect here, or something nobody would pick?
3. **Same everywhere?** Lists that offer the same things offer all of them, in the same words and order, from one place in the code.
4. **Does it work?** Try each new entry once in the running game. An entry that does nothing is a fault.
5. **Not in the script yet?** Look for new lists, and add them to `lists.test.mjs`.

**Then.** Put the proposals to the owner as one short list: add, remove, change, each with a reason. Clear faults are fixed without asking. Nothing is removed without a yes. Afterwards run `node dev/qa/successor/lists.test.mjs --audited`, which records the lists and the commit the next audit starts from.
