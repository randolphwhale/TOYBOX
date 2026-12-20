# Building a possession course

Start with **Borrowed Wings** for a flight route or **Crossfire Courtyard** for a lookout puzzle. In another level, go to **Level Settings → View** and enable **Enemy possession**. First person works as the level view or inside a View Zone.

## Borrowing a body

Get within 5 m and hold Crouch. The prompt names the nearest available enemy you can see. Tap Interact to take control, then release Crouch before trying to dive or brace. On exit, Interact gives the hero an upward hop. If the card says **Find headroom**, move out from under the obstacle and try again.

| Control | Mouse and keys | Two hands on keys | Standard pad |
| --- | --- | --- | --- |
| Borrow | Shift + E | Shift + Enter | LB + B |
| Ability | Left click | / | RT |
| Signature | Right click | . | LT |
| Jump or rise | Space | Space | A |
| Brace or dive | Shift | Shift | LB |
| Hop out | E | Enter | B or X |

Bindings can change. Read the glyphs on the card. Aim starts a single sequence even if weapon aiming normally toggles. Each lit word shows the current step. The two bars show when Attack and Aim will be ready again. Your weapon stays put while you drive the host. Let go of held triggers and press again to use them after hopping out.

The hero can still take damage. Armour and guard windows belong to the borrowed ability. The health rules remain those of the level. In two-hit recovery, **Take cover** counts down even at zero tint. A second hit during the injury window is fatal once brief invulnerability has passed. A heart clears the warning.

## Five short designs

| Place | Let the player discover |
| --- | --- |
| Wobbler, a floor plate set to player, a low step and a nearby goal | Wobbler can stand on the plate and shoulder an enemy out of the way. It needs the hop out to climb the step. |
| Diggle, a low roof and a second stretch with room above | Hold Attack to tunnel. Release to rise. A low ceiling delays the upward strike until there is clearance. Leave a walkable way out even when the signature is disabled. |
| Flit above a pool and Snapper in the water | Flit can climb in open air. Snapper rides the current and dives underwater. On dry land it can only wriggle and flop. |
| Sir Clank facing an incoming shot, then Shellby in a narrow lane | Press Crouch just before impact to reflect the shot. A held shield loses its reflecting window. Shellby can bank into another attack by rolling into a wall. |
| Sniper Nest, a distant target, cover, a channel and a second enemy in line | Hold Attack to sight. Release early for a tracer or at full focus for a piercing round. Wire the output to a gate. Try the disable channel and linger time while the player occupies the sentry. |

For a light puzzle, place two Candle Stands near a Night Owl and a Snuffer. The owl can darken a whole patch during a dive. The Snuffer binds enemies and puts out one nearby source. A Lantern Warden carries its own beam. A borrowed Gallery Gazer or Warden can pulse its alarm channel without spotting itself.

For a repeatable jet, choose Huffkin. **Breath** and **Pause** govern the active and recovery windows. Aim across a row while firing. Each target can be tagged once per breath. Fire and frost damage, while wind and water push.

## Per-piece controls

Select an enemy and expand **Part → Behaviour**. **By species** chooses its natural controls. **Never** prevents capture. A named classic form replaces movement and the primary ability. The creature keeps its own signature unless you disable it. Existing explicit forms retain their speed and jump rules.

Open **While borrowed** to change one part or a selection. A Parade, enemy Squadron, wave spawner, Compy nest or supported clockwork group passes the settings to playable members. Both Boiler Twins inherit the settings on their shared piece.

| Setting | Range | Effect |
| --- | --- | --- |
| Pace | 0.25–2× | Scales movement and primary rushes. A fixed piece keeps its base. |
| Reach | 0.25–3× | Scales close attacks, pulses, jet length and lookout sight distance. |
| Damage | 0.25–4× | Scales attack and signature damage before enemy defences and other combat rules. Pure shoves still do no direct damage. |
| Recovery | 0.25–3× | Scales reuse delays. A smaller number is quicker. It leaves the performed animation and the active part of a jet intact. |
| Signature | On or off | Removes Aim and the sequence row when off. |

**Reset borrowed settings** clears these five changes. The chosen classic form and native AI choices remain. The saved fields are `props.$form` and `props.$borrow`. Older pieces need no conversion.

## Exit and encounter rules

Keep some exits large enough for the hero. A forced interruption with no usable exit returns the hero to spawn or checkpoint. The host resumes its own AI after release. Moving formations rejoin their current slot on the original patrol clock. A short grace period prevents an immediate stomp or grab. Detonation ends the turn and consumes the bomb.

Use the [exception register](Exceptions.md) for protected components and the [test record](README.md) for coverage.
