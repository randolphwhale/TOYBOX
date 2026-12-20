# The winter and midnight fights

## Controller campaign

[12 of 12 controller runs](fights.jsonl) won and collected their reward in a real World. Each played once on a 16 m spherical moon and once on a wrapped cylinder with the same radius. The observations include projectile impacts, the duration and location of attack cues, actual phase changes, spawned enemies and the distinct defeat and pickup times. The observer reads enemy state to choose what to test and waits to shoot until that behaviour has occurred. This measures opportunities and attack coverage. It cannot establish that an unaided player will recognise those opportunities.

Run with Node from the source directory.

```sh
node dev/qa/boss45/run.mjs frost_ gloom_headless gloom_countess
node dev/qa/boss45/interruptions.mjs
```

| Encounter | What played through |
|---|---|
| Headless Coachman | Three pumpkin marks before launch, a charge into an actual placed wall, a dazed pause lasting 91 frames and recovery. Six measured ground impacts landed within 0.052 m of their centres. |
| Countess Vesper | Three bats at 10 HP and four at 4 HP, the invisible transfer and warning on reappearance, two low bows and four heart casts spaced by 0.35 s of active casting time. No hit during invisibility. |
| Grandmother Glacier | Slam, rain, breath and summons, followed by slam, rain, breath and rolling snowballs. The Ember Lantern removed all four heated joints. All 30 recorded rain impacts reached their marks. |
| Chief Yodelmop | Two then three horn echoes, rising flops in both halves, imps, rollers and four falling icicles in the second half. |
| Cornice King | Three then four advancing waves including openings, a thrown crown and the slump after its return in both halves. The controller seeks the physical gaps. |
| Aurora Stag | Armour deflections, two real charges on each course, persistent trails, six falling stars per course and the antler beam in the second half. |

The Coachman token and two Frost shards are collected as loot. Vesper, Glacier and Stag require the goal star. The Coachman course includes a placed wall for the charge. The observed timings precede integration of any changes to possession or boss naming.

## Findings and corrections

- [Earlier snow fights](frost-before.jsonl) showed Glacier warning geometry up to 13.968 m off the wrapped surface and an Aurora trail up to 15.886 m off. A curved warning needs its own ground point and local up throughout its life. Markers now bind to the surface. Icicles originate just inside the local field, falling along the marked normal. The sky object tracks its own summons and active shots. The initial rain-accuracy flag marked missing associations between shots and marks. It did not measure a numerical miss.
- The Stag's trail is fixed to each planted location. Both fields kept it 0.081 m or less above the surface. The beam and the avalanche travel along the ground with their contacts, preserving the option to jump over them. The first Cornice pilots died before playing both halves. The later controller reads each gap and deliberately avoids the next crest.
- [Intermediate pumpkin trials](pumpkins-before.jsonl) intercepted one projectile on the player per course. The remaining ground impacts missed by 0.6 to 1.003 m after a shared projectile change. The corrected cast accounts for the projectile centre in its local field. A visible guide precedes the separate wall charge.
- A delayed Vesper fan could previously fire its remaining hearts in rapid succession after a stun. Elapsed casting time now pauses with the cast. Disabling, defeating or quietly removing the Countess clears her own court without deleting another author's bat.

## Isolated controls

[28 deliberate trials](controls.jsonl) directly set attack state, positioning, interruptions or hits. These do not count as victories. They include the interrupted pumpkin cast, a delayed four-heart fan, three ways to dismiss a court, owned and unrelated imps, heat interruption and recasting, a recalled crown, wave contact against a gap and a jump, and antler warning against live contact and a jump. A single controlled miss during a warning does not establish the entire safety envelope.
