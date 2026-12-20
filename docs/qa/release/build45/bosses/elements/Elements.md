# How the Ember Lantern opened the wrong lock

The fire lock pilot launched 219 Ember Lantern rounds on the moon and reached
the 9,000-step limit with the boss still at full health. On a hit at frame
969 the projectile definition said fire, its kind said fire and the family
override said ice. The column attempt failed as well. Both [original
attempts](lantern-before.jsonl) are failures.

The review then followed the values from the gear definition through
Loadout and into a target. This found two causes.

- Ember Lantern and Freeze Foam supplied stock traits that changed their own
  projectiles to ice and water respectively. Their fire and ice traits now
  agree with the projectiles. At Prime tier the lantern gains Harvest and the
  foam sprayer gains Featherstep. These distinguish their roles from the
  Candle Wand and Frost Pop Blaster. Maker overrides remain available.
- When the weapon supplied no element, Loadout still passed an explicit null
  in its projectile overrides. Nine native elements could be erased. A round
  with no replacement now keeps its own element. This matters for light from
  a Wisp Wand and silver from a Ghost Net. Some other targets previously
  inferred the right element from the hit kind despite this error.

## Evidence

From the source directory run these three checks.

- `node dev/qa/boss45/elemental.mjs` composes hits on records without firing.
  The [before file](records-before.jsonl) counts 14 raw unequal pairs among
  26 explicit elements in 109 combat weapons with a projectile. Of those,
  nine nulls and two contrary stock traits were errors. Two pairs were
  Realm synonyms and one was the Net Thrower's separate Soaking trait.
  Snaring still runs on impact. The [repeat](records-after.jsonl) checks all
  26 expected defaults, all 26 maker trait replacements and all 26 timed
  imbuements.
- `node dev/qa/boss45/elementShots.mjs` fires via the first-person
  controller and stops at the first projectile hit. [The initial
  probe](impacts-before.jsonl) reported 24 mismatches across 52 contacts.
  It compared the event field literally, including the two Realm aliases
  on both surfaces. It also assigned diagnostic lock values for silver and
  bloom outside the selectable lock list. [The repeat](impacts-after.jsonl)
  keeps the observed raw field, accepts Realm's own frost and storm names,
  and checks 52 contacts including 50 actual lock openings. Briar Wand opens
  an earth lock via bloom. Silver has no corresponding maker lock, so both
  silver trials observe a normal ungated body. None of these single-hit
  checks count as a win.
- `node dev/qa/w3_combat.mjs --only=weapons` passes the [family and
  distinctness check](weapon-families.log) covering 278 records.

This does not claim full-family coverage of manual secondary actions,
fabled rules or mod combinations.
