"""Independent subset, contour and large-rank checks. Run with Python 3.10+."""
from collections import Counter
from copy import deepcopy
from itertools import product
import json
from pathlib import Path
import random
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SEED = 2749051


def scan(w, h):
    return list(range(w*h)) if w <= h else [x + y*w for x in range(w) for y in range(h)]


def solutions(case):
    """Enumerate every editable subset. Keep even the nonoptimal feasible masks."""
    grid = case['grid']
    h, w = len(grid), len(grid[0])
    chars = ''.join(grid)
    fixed = {i for i, c in enumerate(chars) if c == '#'}
    editable = [i for i, c in enumerate(chars) if c not in '#!']
    weights = {i: 1 if chars[i] == '.' else int(chars[i]) for i in editable}
    cells = range(w*h)
    perimeter = {i for i in cells if i % w in (0, w-1) or i // w in (0, h-1)}
    boxes = [x+y*w for y in range(h-1) for x in range(w-1)]
    adjacent = [{x+y*w for x, y in ((i%w+1, i//w), (i%w-1, i//w),
                                     (i%w, i//w+1), (i%w, i//w-1))
                 if 0 <= x < w and 0 <= y < h} for i in cells]
    for choice in product([False, True], repeat=len(editable)):
        paid = {i for i, bit in zip(editable, choice) if bit}
        solid = fixed | paid
        if any((k in solid) == (k+w+1 in solid) != (k+1 in solid) == (k+w in solid)
               for k in boxes):
            continue
        # A flood starting simultaneously at all cells touching the implicit frame.
        seen = perimeter & solid
        stack = list(seen)
        while stack:
            extra = (adjacent[stack.pop()] & solid) - seen
            seen.update(extra)
            stack.extend(extra)
        if seen == solid:
            yield [sum(weights[i] for i in paid), len(paid)], solid


def exhaustive(case):
    grid = case['grid']
    h, w = len(grid), len(grid[0])
    order = scan(w, h)
    feasible = list(solutions(case))
    best = min((score for score, _ in feasible), default=[None, None])
    winners = sorted((mask for score, mask in feasible if score == best),
                     key=lambda mask: [i in mask for i in order])
    cells = []
    for i in range(w*h):
        entry = {key: min((score for score, mask in feasible if (i in mask) == state),
                          default=None) for key, state in [('open', False), ('solid', True)]}
        entry['uses'] = str(sum(i in mask for mask in winners))
        cells.append(entry)

    def unrank(rank):
        if winners:
            mask = winners[rank-1]
            return [''.join('#' if x+y*w in mask else '.' for x in range(w)) for y in range(h)]
        return None
    return best, len(winners), cells, unrank


def corridor():
    """Independent product reference for a count exceeding exact JS Number range."""
    grid = ['!.!#!.!#' if y % 2 == 0 else '.#.#.#.#' for y in range(31)] + ['########']
    # Each lane has 15 fixed islands. Links connect consecutive islands.
    # All other allowed bridges join a single island to the frame.
    # Every 2x2 inside a lane has opposite # and !, ruling out a pinch.
    # For a minimum of 15 bridges, each linked run needs exactly one root.
    def lane(x, forced):
        roots = [[x-1+8*y, x+1+8*y] for y in range(1, 31, 2)]
        roots[0].append(x)
        roots[-1].append(x+30*8)
        prefix = [1]
        for end in range(1, 16):
            total = 0
            mandatory = options = 0
            for start in reversed(range(end)):
                if start+1 < end and forced.get(x+16*(start+1)) is False:
                    break  # Required internal link unavailable.
                for cell in roots[start]:
                    mandatory += forced.get(cell) is True
                    options += forced.get(cell) is not False
                if mandatory > 1:
                    break
                if start and forced.get(x+16*start) is True:
                    continue  # Cannot split a run at a required link.
                total += prefix[start] * (1 if mandatory else options)
            prefix.append(total)
        return prefix[-1]

    def count(forced):
        return lane(1, forced) * lane(5, forced)

    optimum = [30, 30]
    n = count({})
    assert n == 167163045568562176
    cells = []
    for i, c in enumerate(''.join(grid)):
        uses = n if c == '#' else 0 if c == '!' else count({i: True})
        if c == '.':
            assert 0 < uses < n
        cells.append(dict(uses=str(uses), open=None if c == '#' else optimum,
                          solid=None if c == '!' else optimum))

    def unrank(rank):
        forced = {}
        for i, c in enumerate(''.join(grid)):
            if c == '.':
                forced[i] = False
                before = count(forced)
                if rank > before:
                    rank -= before
                    forced[i] = True
        assert rank == count(forced) == 1
        return [''.join('#' if forced.get(x+y*8) else '.' if c == '!' else c
                        for x, c in enumerate(row)) for y, row in enumerate(grid)]
    return dict(grid=grid, pitch=3), (optimum, n, cells, unrank)


def contours(mask, loops):
    """XOR cell edges, then match unit segments and the shoelace area."""
    assert isinstance(loops, list)
    if mask is None:
        assert not loops
        return
    h, w = len(mask), len(mask[0])
    remaining = {(x, y) for y, row in enumerate(mask) for x, c in enumerate(row) if c == "."}
    components = 0
    while remaining:
        stack = [remaining.pop()]
        components += 1
        while stack:
            x, y = stack.pop()
            for p in [(x-1,y), (x+1,y), (x,y-1), (x,y+1)]:
                if p in remaining:
                    remaining.remove(p)
                    stack.append(p)
    assert len(loops) == components
    edges, painted = set(), 0
    for y, row in enumerate(mask, 1):
        for x, c in enumerate(row, 1):
            if c == '.':
                painted += 1
                for dx, dy in [(0, 1), (1, 0)]:
                    for u, v in [(x, y), (x+dy, y+dx)]:
                        edges.symmetric_difference_update([((u, v), (u+dx, v+dy))])
    twice = 0
    vertices = set()
    for ring in loops:
        assert len(ring) >= 4
        area = 0
        for index, (x, y) in enumerate(ring):
            assert type(x) is type(y) is int and 1 <= x <= w+1 and 1 <= y <= h+1
            u, v = ring[index-1]
            a, b = ring[index-2]
            assert (u == x) != (v == y)
            assert (a-u)*(y-v) != (b-v)*(x-u), 'Collinear corner'
            area += x*v-y*u
            dx, dy = (x > u)-(x < u), (y > v)-(y < v)
            while (u, v) != (x, y):
                assert (u, v) not in vertices, 'Repeated boundary point'
                vertices.add((u, v))
                nxt = u+dx, v+dy
                edge = tuple(sorted(((u, v), nxt)))
                assert edge in edges, edge
                edges.remove(edge)
                u, v = nxt
        assert area
        twice += abs(area)
    assert not edges and twice == 2*painted


def check(case, rank, reference, report):
    best, count, cells, unrank = reference
    expected = dict(input=case, rank=str(rank), count=str(count), cost=best[0], added=best[1],
                    mask=unrank(rank), cells=cells)
    for key, value in expected.items():
        assert report[key] == value, (key, report[key], value)
    contours(report['mask'], report['loops'])


def cases():
    for kind, grid in [
        ('locked', ['!#!', '#!#', '!#!']), ('floating', ['!!!', '!#!', '!!!']),
        ('blank', ['###', '###']), ('all_open', ['...']), ('single', ['!']),
        ('single', ['#']), ('single', ['9']), ('pinch', ['#.', '.#']),
        ('island', ['...', '.#.', '...']), ('tall', ['...', '.#.', '...', '.#.', '...']),
        ('wide', ['.....', '.#.#.', '.....']), ('weighted', ['.2.', '3#3', '.9.']),
        ('secondary', ['!!2!!!', '!!.!!!', '!!#...', '!!!!!!', '!!!!!!']),
        ('diagonal', ['#.#.', '.#.#', '#.#.', '.#.#']),
        ('long', ['.#!!' * 8]), ('tall_thin', ['#', '!', '!', '.'] * 8)
    ]:
        yield kind, dict(grid=grid, pitch=5)
    rng = random.Random(SEED)
    for i in range(320):
        alphabet = ['..##!', '...###', '!!##29', '..2#9#!'][i % 4]
        w, h = rng.choice([(2, 3), (3, 3), (3, 4), (4, 3), (4, 4), (2, 6), (5, 3)])
        while True:
            grid = [''.join(rng.choice(alphabet) for _ in range(w)) for _ in range(h)]
            if sum(c not in '#!' for c in ''.join(grid)) <= 12:
                break
        yield 'random', dict(grid=grid, pitch=rng.randint(1, 20))


def main():
    if not __debug__:
        raise RuntimeError('Enable Python assertions')
    counts = Counter()
    work = []
    for kind, case in cases():
        reference = exhaustive(case)
        best, n, cells, _ = reference
        if kind == 'secondary':
            assert best == [3, 2]
        counts['exhaustive_designs'] += 1
        counts['random_designs'] += kind == 'random'
        counts['infeasible'] += not n
        counts['tied'] += n > 1
        counts['cell_marginals'] += len(cells)
        for rank in range(1, max(1, n)+1):
            work.append((kind, case, rank, reference))
    case, reference = corridor()
    for rank in [1, 2**53+1, reference[1]-1, reference[1]]:
        work.append(('product', case, rank, reference))
    rejected = []
    for offset in range(0, len(work), 48):
        batch = work[offset:offset+48]
        raw = subprocess.check_output(['node', 'cli.mjs', '--batch'], cwd=ROOT, timeout=60,
            input=json.dumps([dict(input=d, rank=str(r)) for _, d, r, _ in batch]), text=True)
        for (kind, case, rank, ref), result in zip(batch, json.loads(raw), strict=True):
            try:
                check(case, rank, ref, result)
            except AssertionError as e:
                raise AssertionError((kind, case, rank, str(e))) from e
            if kind == 'island' and rank == 1:
                for key in ['loops', 'cells', 'mask']:
                    bad = deepcopy(result)
                    if key == 'loops':
                        bad[key].pop()
                    elif key == 'cells':
                        bad[key][1]['uses'] = '0'
                    else:
                        bad[key] = ref[-1](2)
                    try:
                        check(case, rank, ref, bad)
                    except AssertionError:
                        rejected.append(key)
    assert rejected == ['loops', 'cells', 'mask']
    print(json.dumps(dict(seed=SEED, **counts, rank_checks=len(work),
                          product_optima=str(reference[1]), product_ranks=4,
                          rejected_mutations=rejected), indent=2, sort_keys=True))


if __name__ == '__main__':
    main()
