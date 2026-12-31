# Bridgefoil technical note

A 7 × 13 drawing in the editor has eight isolated sheet cells. On **Multiple islands**, an exact repair spends 12 loss units on 10 squares. The greedy repair spends 16 on 12. In the BOOK design the same methods tie. This is a planning tool for a fixed binary drawing and one sheet.

## Scope and test contract

[Practical stencil design](https://marcin.website/blog/stencils/) explains why islands need bridges. [OVERPAINT](https://jdily.github.io/resource/stencil_art/Stencil_Generation_siga2022_tcom.pdf) explores layered stencil generation. Here the artist has one sheet, supplies the pixels and sets their importance. The need for comparing every equal-cost bridge placement is a design hypothesis. No user study, industrial speed claim or physical fabrication trial was conducted.

| Acceptance condition | Recorded evidence |
|---|---|
| Four-neighbour attachment, no diagonal pinch, immutable marks, exact costs, multiplicities, rank and cell choices on ≥250 small cases | [336 cases](evidence/oracle.json), 3,913 cell records, 22 infeasible, 54 with ties. All checks matched. |
| Every outline closes without overlapping segments and recovers aperture area | XOR of unit edges, vertex uniqueness, connected-component count and shoelace area in [oracle](tests/oracle.py). [XML check](tests/outline.py) validates millimetres, four paths and frame offsets on the actual BOOK export. |
| Invalid input, inconsistent reports, change of orientation | [43 rejections, 24 quarter turns, 310 additional half turns](evidence/core.json). Cost, area, number of winners and cell data transform together. The selected winner can change. |
| ≥200 matched designs, same rules and budget | [240 cases and failure inputs](evidence/baseline.json) |
| 30 full 8 × 32 solves including serialisation on CPU, p95 below 1 s, peak RSS below 400 MiB | [57.25 ms, 79.05 MiB](evidence/bench.json) |
| Editor works under /bridgefoil/ at 1280, 390 and 320 CSS pixels | [Chromium](evidence/browser.txt), 30 axe scans and 24 downloaded JSON reports replayed. CSV and SVG matched CLI bytes. No console warnings, errors or failed requests. |

## Exact search

1. Scan the short dimension first, transposing a wide design. Keep the most recent cell of each column plus the solid bit of the north-west corner. A zero slot is open. A one denotes sheet already reaching the frame. Other labels encode connected components, renumbered by first appearance. An initial row of ones represents the top frame. A side cell of sheet touches the frame automatically.
2. Each transition decides one pixel, checks the new 2 × 2 square, joins solid neighbours and retires the slot above. Reject the loss of the last slot of any detached component. No future edge could reach it. At the end every surviving component touches the bottom frame. A square crossing the exterior always has at least two adjacent solid frame cells and cannot alternate. These facts give necessity and sufficiency. No two decision sequences describe the same sheet.
3. At most five runs of sheet intersect the two parts of a stepped frontier of width eight. Each part of length k has at most ceil(k/2) runs. Three bits per slot suffice, reserving 7 for a newly born component. The width-specific transition graph is compiled to a fixed point and reused. With N cells the score is cost × (N + 1) + added, so any one-unit cost advantage dominates area. The greatest possible score is 592384. Integer arrays hold distances.
4. Backward minima give the best remaining score. Count all equally best suffixes with BigInt, visiting only optimal paths from the start. At each step the open branch precedes the solid branch. Skip an entire block by subtracting its count. No list of all layouts is materialised.
5. For each choice, minimise forward distance + transition + backward distance over every reachable state, including suboptimal prefixes. On a globally best solid transition multiply the number of best prefixes by the number of best suffixes. Their sum is the number of winners retaining that pixel.
6. Trace exposed edges of each opening, collapsing straight runs. The checkerboard rule removes all four-way boundary vertices. Since retained material connects to the exterior, no enclosed sheet island needs a nested cut path. The SVG has a 0.15 mm nominal stroke and no outer cut.

For S maximum states at one scan position, solving takes O(NS) transitions and O(NS) storage after compilation, plus integer arithmetic on counts of up to N+1 bits. Compilation takes O(w²S) work for short side w. The state count grows rapidly with width. The width cap matters.

## Controls and measurements

The independent Python oracle enumerates editable subsets, flood-fills from the border, sorts feasible masks and recomputes both conditional optima for every cell. There are 16 hand cases and 320 generated cases with at most 12 editable cells each (seed 2749051). A separate 32-row design contains two independent lanes of 15 islands. A linked run needs exactly one root attachment at minimum cost. A recurrence over run endpoints gives **167163045568562176** optimal layouts. Four ranks including 9007199254740993 were checked. Together these produced 438 report checks. Removing a contour, corrupting a usage count and swapping in another tied mask all failed the oracle. The CLI also rejects a changed usage count and a tiny fractional token that would round to zero. Run Python with assertions enabled.

[Benchmark](tests/bench.mjs) uses one process, one synchronous call per method per drawing and no time cutoffs. It checks every returned mask separately. The seeded 7 × 10 inputs are synthetic, sampled from a fixed alphabet of locks, sheet and differently priced openings. Eleven of 240 were infeasible. On the other 229 the comparison was as follows.

| Method | Ties with optimum | Higher cost | No plan | Excess cost summed over returned plans | Lower median ms on all 240 |
|---|---:|---:|---:|---:|---:|
| Weighted exact | 229 | 0 | 0 | 0 | 1.22 |
| Nearest island then patch | 101 | 127 | 1 | 214 | 0.42 |
| Exact with costs flattened | 87 | 142 | 0 | 798 | 1.31 |

Greedy runs Dijkstra from the frame, repeatedly attaches the cheapest detached island, then fixes the first checkerboard with the cheapest permitted fill. Ties follow row order. It can make a later repair impossible. It is faster in this test and returns just one mask. Flattening changes all optional prices to one, retains locks and rescores the first winner at the original prices. A different tie choice could reduce the penalty. No area-only losses occurred in this sample. A separate hand case requires choosing two squares over three at equal cost.

Stress alternates a full opening, a mixed drawing and the lane product ten times. The first solve included compilation (98.86 ms). p95 is sample 29 of 30 in ascending order. Peak RSS spans the entire benchmark process. Node 24.22.3 on Linux x64, AMD EPYC 9V74. Timings depend on the machine, JIT, call order and concurrent load. No speedup over existing illustration software is inferred.

## Interfaces and boundaries

- [engine.mjs](engine.mjs) exposes solve(input, rank), csv(report), svg(report) and parse(text). Rank defaults to "1". The scan is row-major for square or tall designs and column-major otherwise. Both the mask and the flat row-major cell list use the original orientation. Open and solid pairs are absolute [cost, added] or null. Uses, count and rank are decimal strings.
- Infeasible designs have count "0", null mask, cost and added, and rank "1" as a request placeholder. SVG export fails. An all-solid design has one valid blank layout. The CLI can emit an SVG with zero paths and the editor disables the download.
- UTF-8 JSON files up to 16 MiB, no duplicate keys or fractional numbers. Use plain integer numbers for pitch. Batch stdin takes an array of up to 100 objects with input and optional rank. CSV positions are one-based. Reports include the original drawing. Share them only when appropriate.
- Test dependencies are Playwright and its core (Apache-2.0), axe-core (MPL-2.0) and optional fsevents (MIT). None are shipped with the static editor. The tests use Python 3.12.14 standard libraries and an installed Chromium. Automated checks cannot establish screen-reader usability, legibility for every design or material durability.
