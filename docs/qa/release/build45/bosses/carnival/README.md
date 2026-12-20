# Signs and timing in Cogwork Carnival

The [first instrumented pass](early.jsonl) revealed that winning a fight could still conceal a broken attack. Both early Auguri wins placed some warnings on the wrong side of the world. A third successive dash in Overwind's final phase exposed a permanent loop. Early pilots also died. The [intermediate boundary tests](intermediate.jsonl) ran after the card and tempo changes and before the final fixes to winding, minions and the clock. The pilot and assertions evolved alongside the repairs. These files record observations at those stages.

## Input replays

```sh
node dev/qa/boss45/run.mjs carni_
node dev/qa/boss45/run.mjs --case=metronome,oldbrass,oracle,brass
node dev/qa/boss45/brassChecks.mjs
node dev/qa/arena33.mjs carni_
node dev/qa/clock35.mjs
node dev/qa/w4_carni.mjs
```

[Eight complete fights](full.jsonl) used the sphere and the side of the cylinder. Each continued to the goal star. [Eight alternate fights](variants.jsonl) repeat these surfaces with maker settings or an earlier course. The pilots send movement, camera and button inputs at 60 updates per second. Phase observations and event listeners are passive. They hold back damage to let the next move play out where necessary. No friendly actor, boss or player health is set during a replay.

| Encounter | What the replays covered |
|---|---|
| Madame Auguri | Three hands, all five cards and a final shuffle. The player jumps the moving fan or marked strike and fires between hands. Both basic courses award exactly one goal star. The longer variation uses 10 HP. |
| Carousel Cavalry | Four real horses leave on multiples of three beats. Up to two are loose at a time. Every horse warns, charges and becomes dizzy. Players shoot the hub three times after the first bomb. The 11 HP variation instead defeats four two-hit horses and winds the key by hand. |
| Maestro Metronome | Every pilot deliberately breaks a streak once, then earns three stuns across 96, 132 and 168 BPM. The custom setting requires four good strikes per stun. The old-course pilot removes the built-in cylinder's explicit reach to repeat the original 8 m field. Its moon control is unchanged. |
| Ringmaster Overwind | Whip, hat, confetti and performers all play in each of three rings. The troupes include drummers, hounds and jugglers. The final ring chains a dash after each act. Following all acts, managing supplies and claiming the goal took 7,481 and 5,904 updates respectively. |

## Repairs and controls

- Auguri now places the dealt cards, animated flip, ground sector, moving orbs, brass hands and star warnings in the same frame as the hit. Before correction the height outside the expected card band reached 21.919 m, the orb travel residual reached 22.076 m and the cylindrical floor marks missed the shell by up to 14.701 m. The corresponding maxima in the two main runs are below 0.1 m. These are bounds on height, movement and shell distance. They do not measure every pixel. Opening budgets include star, crush, shell, explosion and ground pound.
- Carousel poles warn which horse is next. Static editor silhouettes use the runtime steed model. Each active horse shows a launch lane and dizzy stars. A release gives 6 m/s along the horse's own up axis and a later hop gives 7 m/s. The key interaction uses the same frame as the hand or bonk. At low HP the four horses and three key turns remain, with a proportional health bar. Extra health above seven strengthens the horses.
- A correct gong strike gives green cover. The area expands through the outward sweep at Presto. Time the return jump on the third beat. Only the gong uses the accepted press, so a runner no longer dives from that same input. A new tempo gets a complete count-in even if the stun ended halfway through a bar. The earlier tempo returns on pause, removal or defeat and an external music change keeps its priority. Only the built-in Brass Orbit cylinder gains 12 m reach for running triple jumps. Existing shares retain their authored or default reach.
- Overwind shows a floor arc before cracking his whip and a lane before dashing. Confetti shots have landing warnings. The clock shaft and tip follow the middle ring even during a transfer or platform rotation. A 2.876 m turn of the middle ring previously left the centre behind by the entire distance. Both rotation controls now round to zero drift. Pausing or despawning the owner hides warnings and retires its attacking troupe. A projectile returned to the player stays alive.

[78 direct controls](controls.jsonl) order attacks, move the hero or interrupt the actors. These include both correct and wrong sides of the card sectors, jumping over marks, coverage expiration, simultaneous conductors, repeated input, HP limits, moving the support and owner cleanup. They do not count toward victories. The [earlier showcase suite](showcases.log) also passed.

## Shorter routes and compatibility

The [revised Arena 33 choices](arena33.log) and [Clock 35 choices](clock35.log) won all six encounters and picked up the stars. They approach the carousel after pursuing a distant horse, clear marked ground, manage performers and supplies, and time jumps to the current conductor. They retain natural input and normal damage rules.

For comparison, append `--legacy` to each of those two commands. The [prior Arena 33 route](arena33-legacy.log) wins both cylinder tests and loses on the sphere. An instrumented rerun found that the earlier carousel pilot kept firing at the exposed hub from 13.957 m, with terrain between muzzle and target, then stood in two marked blasts. The [prior Clock 35 route](clock35-legacy.log) does not aim at performers or sidestep red warnings and dies at 13 HP remaining on the moon and 3 on the cylinder. These two optional comparisons return a nonzero status. They replay earlier **inputs** against current mechanics. The separate 8 m course check above tests the older level setting.

## Landing controls

`node dev/qa/boss45/marked.mjs` tests the [shared marked throws](landing.jsonl). From deliberately selected launch sites 4 m and 11 m away, all 16 shots made real terrain impacts within 0.181 m of the mark. These include confetti bombs, shot put, cannonballs and ink. Two further checks interrupted the attack before World had even published its projectile, and left neither a shot nor a live marker. The separate bomb-warning controls still retained a shot given to the player.
