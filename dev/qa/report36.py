"""Rebuild the cumulative table after collecting the four simulation logs."""
from pathlib import Path
out=Path('docs/qa/release/build36')
rows={}
for suite in ('arena33','clock35','giants36','replay36'):
 for line in (out/(suite+'.log')).read_text().splitlines():
  s=line.split()
  if len(s)<4 or s[0] not in ('goal','realm_token','volt_token','gulch_token','crumb_golden_spoon'):continue
  drop,shape,kind,passed=s[:4]
  key=kind,'Sphere' if shape=='moon' else 'Cylinder'
  assert key not in rows
  if kind in ('volt_power_node','gulch_boiler_twin_b'):
   rows[key]='Hidden component'
   continue
  assert passed=='true',line
  rows[key]={'goal':'Star collected','crumb_golden_spoon':'Golden Spoon collected'}.get(drop,'Token collected')
assert len(rows)==82 and list(rows.values()).count('Star collected')==70
text="""# Gravity combat • Build 36

Lad collected 70 Goal Stars, six tokens and two Golden Spoons in simulated play. The matrix keeps the original 98 rows for comparison. Four rows represent two internal pieces tested separately on both surfaces. Neither the younger Boiler Twin nor a Power Node constitutes a full encounter. The remaining 16 rows still lack a win. A dash in a test column means no run.

## How to reproduce

Run the Node scripts in dev/qa from the source root. Redirect each script's standard output to docs/qa/release/build36 using its base name and .log extension. Run python3 dev/qa/report36.py to enforce the pickup checks. The controls read positions, camera angles and combat state. Human readability and balance need separate playtests.

- arena33, clock35 and giants36 use editable Orbit Trials setups and alternate surface variants. The five new courses use a revolver, healing supplies and loose hearts. The scripts verify victory through collection. The new set checks every numbered phase. Mega Mungo uses a two-second strafe cycle. Other new fights use 190 frames at 60 Hz. Several other timings lost.
- replay36 repeats the first winning Build 31 weapon per row. Frostmaul uses the Goal Star drop option. The Emberjaw sphere test shifts jumps ten frames after a run in which Lad died immediately after victory. The Boiler Twins test defeats both brothers before checking their token. Only a pickup's collected flag or completion with the spawned star counts.
- SKIP_FIRST=1 node dev/qa/giants36.mjs stomp_boss_gridlock deliberately waits out the first opening. platform36 checks six landings and then directly changes the support translation and yaw. drops36 checks 18 launched tokens at three update rates. These are targeted fixtures.
- browser36 loads the standalone file offline in headless Chromium and visits all eleven openings. It checks the boss, first-person mode, initial health, HUD clearance and page errors. It does not play through the fights.

"""
for line in (out.parent/'build35/boss-matrix.md').read_text().splitlines():
 if not line.startswith('|'):continue
 k,v=[x.strip() for x in line.split('|')[1:3]]
 label='Build 36 reward' if k=='Boss ID' else '---' if k.startswith('--') else rows.pop((k,v),'—')
 text+=line+' '+label+' |\n'
assert not rows
(out/'boss-matrix.md').write_text(text)
