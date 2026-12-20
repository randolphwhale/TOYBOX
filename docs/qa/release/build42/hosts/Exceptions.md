# Which pieces can be borrowed?

The enemy catalogue in this checkpoint has 599 visible and 48 hidden entries. **501 visible enemies and 20 spawned-only bodies** can be controlled. The remaining 126 include group controllers that create playable members. The two CSV ledgers list every ID and its classification. A hidden entry means a runtime piece, such as a single lantern bug in a Conga Line.

## Groups and their members

Tune the group under **Part → Behaviour**. A turn belongs to one active member. The rest of the formation continues. For a new area, give long patrols some space to get back to their moving slots.

| Place in the editor | Borrow in play |
| --- | --- |
| Conga Line, Rollstone Chute, Carousel Moths, Zoom Hatch | Conga Bug, the released stone, an orbiting moth or an active Zoomer |
| Orbitkin Shell | An individual Orbitkin |
| Stampede Lane, Trilo March | An active stampeder or marching trilobite |
| Relay Four, Shuttle Rally, Pin Pack, Tag-Team Grapplers | A runner, badminton player, Pin Soldier or grappler |
| Scarab Convoy | A rolling convoy ball |
| Dove Flight | A clockwork dove |
| Lane Drifter Shoal, Kite Train, Rigging Rat Relay, Hailstone Skippers | A drifter, kite, rat or hailstone |
| Parade, Wave Spawner | A playable enemy of the chosen type |
| Squadron Spawner, Compy Swarm Nest | A hostile raider or Compy |

These 21 controllers do not have playable bodies of their own. Parent settings follow each member. If a mixed wave contains an ally, a boss or a protected part, a forced classic form will still leave that part alone.

The **Boiler Twins** are an exception among encounters. Both brothers have bodies, movement rules and separate signatures. Borrowing the elder before his first AI turn still creates the younger one. Defeat both for the shared token. The two other hidden playable bodies are a loose shell and the sheep produced by a transformation. The sheep retains its restoration data.

## The other 15 controllers and special objects

| Parts | Reason and design option |
| --- | --- |
| Territory | A volume for other enemies' movement. Put a playable enemy inside. |
| Rivet Warden | A gravity puzzle with a directional weak spot. Use a Sniper Nest for a player-controlled turret. |
| Spitpod, Rally Serve-Bot, Juggler's Arc | Timed launchers. Use Spitter, a player in Shuttle Rally or Juggle Jack for a manually aimed attack. |
| Comet Train, Herd Grazer, Rush-Hour Convoy, Lift-Bot Stack, Carousel Chargers | The controller owns linked ledges and hazards. For a controlled rolling body use Scarab Convoy, or use Parade for a group of walkers. |
| Ember Owl Familiar, Ember Patch, Wrap Tightrope | A companion, a lingering effect and a segment of a route. Borrow the hostile character nearby. |
| Queen Carnivine, Mount Thunder | These encounters run through their own scripts. The normal boss flag alone would miss them. Use an ordinary Carnivine for a plant form. |

## The other 90 entries

- **66 boss actors** own phase, damage or encounter logic. The CSV identifies them individually. A normal enemy beside a boss can still be borrowed while a boss fight is running.
- **7 projectiles** follow a firing actor. The loose shell is a playable body with its own actor logic. These are the fireball, seed, cannonball, spiky seed, boomerang, iceball and acorn shot.
- **2 allies** are Pal and Snow Golem. Friendly squad members are also ineligible at runtime.
- **5 pieces of ammunition** use the actor contact system. Spit Seed, Serve Ball, Rally Shuttle and Juggling Pin belong to their launchers. The Mud Ball belongs to the beetle. Borrow the beetle to roll it.
- **6 linked supports** are Comet Head, Comet Chunk, Grazer Calf, Convoy Vehicle, Lift-Bot Cradle and Carousel Horse. Their routes carry other actors. Moving one independently could displace a passenger or remove a required foothold.
- **4 boss components** are Chef's Oven Mitt, Cavalry Horse, Anvilhead Engine and Sister Sloop Envelope. Their parent checks them for attack timing, progression or shared health.

A currently invisible, buried, inactive, carried, defeated or returning piece may be unavailable even when it is normally playable. Come closer after it emerges or finishes rejoining its formation. The prompt needs a clear line to the body or head. A mount, pipe ride, battle, cutscene or occupied hands can also take priority.
