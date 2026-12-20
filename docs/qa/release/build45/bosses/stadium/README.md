# Champions’ Playground

## What changed on court

Coach Klaxon holds a clipboard and megaphone, raises a medicine ball between pitches and catches his breath after the drill. The red wave follows the floor and matches the contact test. Medicine balls mark their landings. Each coach keeps a separate team and projectile history. Switching off or removing a coach cancels their own threats, including balls thrown by retired pitchers. Player returns survive. A second coach and unrelated Dodge Ballers keep playing.

The Grand Champion carries each event’s equipment and lifts the trophy at the opening. Chevrons commit the sprint, javelin and discus lanes before release. A runner can move after the lock, jump or return the throw. Only a genuine javelin or discus released by this Champion and returned by the player earns damage outside the pose. A player’s own javelin, the same throw a second time and an untouched incoming shot do not earn a return. Ordinary explosions and star attacks retain their separate exceptions.

The inspector lets makers change starting HP, the number of players on Coach’s team and the duration of the Champion’s victory pose. Old placements keep six and eight HP respectively, a three-player team limit and a 2.4 s pose. The second round shortens the pose by a quarter. HP spans 1–60, team size spans 1–8 and the timing slider spans 0.8–8 s with typed values from 0.4–60 s.

## Playthroughs

[The earlier roster](roster-before.log) and a [repeat](roster.log) each completed both short routes on both surfaces. They missed the overtime medicine balls, javelins and discuses. The [first longer pass](early.jsonl) exposed the absent wave mesh and showed where rapid damage skipped events. The [prism pilot](early-prism.jsonl) held fire between poses. After the changes the [first rerun](intermediate.jsonl) skipped an event in one fight and lost another after the last shot. Those attempts are excluded from the current totals.

[Four primary runs](full.jsonl) and [six variants](variants.jsonl) now complete on the sphere and cylinder. The controller only uses ordinary input. It waits for all events in each round and claims the appropriate trophy or goal star after battle.

| Route | What to look for |
|---|---|
| Coach, six HP | Two athletes in the first drill and three in overtime. Three medicine balls, then four. The trophy adds one star. |
| Champion, eight HP | Three hurdles, three or four shot puts, one or three javelins, then five or seven discuses. The player shoots each event’s victory pose. |
| Clinic | Nine HP. One teammate even in overtime. |
| Stadium | Ten HP. The pose lasts 3.2 s at first and 2.4 s after half health. |
| Rally | A tennis racket returns six real throws per victory. No melee or pose attacks supply the damage. |

Recorded distances to moving projectiles are sampled from their origin to the player’s torso. They help diagnose trajectories. The damage event and score determine whether an attack connected.

## Controls and compatibility

The [first 28 checks](before.jsonl) and [16 pitch checks](pitch-before.jsonl) are direct fixtures. The javelin overshot all 12 stationary tests. At a 15 m placement and at 1.8× gravity, dodgeballs missed on both surfaces. The revised solver uses the registered speed and the changing gravity direction.

[56 direct controls](controls.jsonl) check positive and negative contacts, jumps over the siren, late sidesteps, racket returns, caps, pauses, simultaneous teams, cancellation and ownership after a pitch. [Four rig checks](poses.jsonl) measure equipment against each hand’s actual geometry and check face clearance across eight poses. [Earlier wrist measurements](poses-before.jsonl) identified the horn and raised cup too close to the eyes. These direct commands never count toward victories.

An isolated Build 52 overlay based on 19f679f used these two Champ source files, the marked lob and path helpers, plus the same QA drivers. It passed [eight return and sidestep controls](returns52.jsonl) and [both complete racket runs](full52.jsonl) before the later Dodge Baller and hand-placement follow-ups. Those repetitions are separate from the ten runs above.

```sh
node dev/qa/boss45/run.mjs champ_coach champ_grand
node dev/qa/boss45/run.mjs --case=clinic,stadium,rally
node dev/qa/boss45/stadium.mjs
node dev/qa/boss45/wrists.mjs
SHAPE=moon node dev/qa/roster38.mjs champ_coach_klaxon champ_grand_champion
SHAPE=column node dev/qa/roster38.mjs champ_coach_klaxon champ_grand_champion
node dev/qa/boss45/maker.mjs /path/to/offline.html /tmp/champ-inspector
```
