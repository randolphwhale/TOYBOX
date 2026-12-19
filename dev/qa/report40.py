"""Rebuild the encounter ledger from fresh logs. Does not touch prior evidence.

Run from toybox/ after arena33, clock35, giants36, replay36, duel37, and both
SHAPE variants of roster38. Name the last two logs roster38-moon.log and
roster38-column.log. A victory by itself does not establish that every phase,
summon, hazard or weak point was exercised.
"""
from argparse import ArgumentParser
from collections import Counter, defaultdict
import csv
from pathlib import Path


def require(ok, detail):
    if not ok:
        raise ValueError(detail)


def read_runs(folder, reference):
    cases = ('arena33', 'clock35', 'giants36', 'replay36', 'duel37', 'roster38-moon', 'roster38-column')
    pairings = defaultdict(list)
    # The Twin B and Power Node fixtures are component diagnostics. The
    # multi-actor encounter belongs to the initiating actor, as in Build 38.
    components = {'gulch_boiler_twin_b', 'volt_power_node'}
    outcomes = {'goal', 'pickup', 'pair', 'realm_token', 'gulch_token', 'volt_token', 'crumb_golden_spoon'}
    for case in cases:
        data = (folder / (case + '.log')).read_text(encoding='utf8').splitlines()
        wins, prizes = {}, {}
        for line in data:
            row = line.split()
            if not row:
                continue
            require(row[0] not in ('ERROR', 'FAIL', 'open'), (case, line))
            if row[0] == 'wins':
                require(row[-2:] == ['errors', '0'] and int(row[1]) == len(wins), (case, line))
                continue
            if len(row) < 4 or row[1] not in ('moon', 'column'):
                continue
            verb, shape, kind = row[:3]
            key = (kind, shape)
            if case.startswith('roster38-'):
                require(shape == case.split('-')[1], (case, key))
            if verb == 'win':
                require(key not in wins, ('duplicate victory record', key, case))
                if case in ('arena33', 'clock35', 'giants36'):
                    hp = float(row[3])
                    states = ' '.join(row[4:-1]).replace('undefined', '').strip()
                else:
                    hp = float(row[4])
                    require(row[6] == 'alive', (case, line))
                    states = ' '.join(row[9:])
                require(hp <= 0, (case, line))
                wins[key] = (hp, states)
            if verb in outcomes:
                require(key not in prizes, (case, line))
                if kind in components:
                    require(case=='replay36' and verb=='goal' and row[3:5]==['false','undefined'], (case,line))
                    prizes[key]='component without separate reward'
                    continue
                require(row[3] == 'true', (case, line))
                if verb == 'pair':
                    require(kind == 'star_twin_tugs' and float(row[4]) <= 0, (case, line))
                    prize = 'both defeated'
                elif verb == 'pickup':
                    prize = row[4]
                else:
                    prize = 'goal_star' if verb == 'goal' else verb
                prizes[key] = prize
        require(wins and set(wins) == set(prizes), (case, 'mismatched wins and outcomes', set(wins) ^ set(prizes)))
        for key, (hp, states) in wins.items():
            if key[0] in components:
                print('Excluded component with no standalone goal', *key)
                continue
            require(prizes[key] == reference.get(key), (case, key, prizes[key], reference.get(key)))
            pairings[key].append((case, hp, states))
        print(case, len(wins), 'victories with recorded outcomes, including repeated and component fixtures')
    missing = set(reference) - pairings.keys()
    require(not missing, ('missing outcomes', sorted(missing)))
    return pairings


def main():
    ap = ArgumentParser(description=__doc__)
    ap.add_argument('folder', type=Path)
    ap.add_argument('--out', type=Path)
    args = ap.parse_args()
    with Path('docs/qa/release/build38/encounters.csv').open(encoding='utf8') as f:
        reference = {(r['type'], r['surface']): r['verified outcome'] for r in csv.DictReader(f)}
    names = {t for t, s in reference}
    require(len(names) == 67 and set(reference) == {(k, s) for k in names for s in ('moon', 'column')}, 'reference keys')
    pairs = read_runs(args.folder, reference)
    print('Unique', len(pairs), 'across', len(names), 'identities', dict(Counter(reference.values())))
    if args.out:
        with args.out.open('w', encoding='utf8', newline='') as f:
            w = csv.writer(f, lineterminator='\n')
            w.writerow(['type', 'surface', 'verified outcome', 'test logs', 'final HP per log', 'states recorded by those scripts'])
            for key in sorted(pairs):
                runs = pairs[key]
                w.writerow([*key, reference[key], ' | '.join(r[0] for r in runs),
                            ' | '.join(str(r[1]) for r in runs),
                            ' | '.join(r[0]+' '+r[2] for r in runs if r[2])])
    print('PASS all expected outcomes. Attack-phase coverage requires separate checks.')


if __name__ == '__main__':
    main()
