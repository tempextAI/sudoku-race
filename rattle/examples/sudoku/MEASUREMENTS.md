# Sudoku measurements

The [raw CSV](samples.csv) contains 168 pairs from two separately compiled servers. The [parity test](tools/parity.test.mjs) checks their five source pairs. Both binaries ran under Rosetta for Linux on an Apple M3 Max.

## Method

1. Run the [serial harness](tools/bench.mjs) on the six solvable boards in page order. The seventh board tests rejection of contradictory clues.
2. Each round contains one checked pair and one search-only pair. Rotate which setting leads using a four-round pattern: checked, search-only, search-only, checked. Offset the pattern by puzzle index. Both programs time mask construction, search and the selected final check with `Instant`. Each iteration passes its input and output through `black_box`.
3. For each puzzle, run two warm-up rounds and 12 measured rounds. Alternate the first server within each setting and reverse the server order for the other setting. Each of the four combinations of first setting and first server leads three measured rounds per puzzle.
4. Check the final answer from every batch with the [independent validator](tools/reference.mjs). Require the same grid throughout all batches for a given puzzle.
5. Divide total microseconds by attempts in each batch. Each batch contributes one observation. Report the median and full observed range of the 12 measured observations.

## Results

Microseconds per attempt: **median [minimum–maximum]**. Checked includes final validation. Search measures the search alone. The browser sends concurrent requests; the table below uses serial requests.

| Puzzle | Attempts per batch | Rust checked | Rattle checked | Rust search | Rattle search |
|---|---:|---:|---:|---:|---:|
| Easy | 1000 | 2.3135 [2.283–2.509] | 2.2545 [2.203–2.299] | 2.1005 [2.069–2.148] | 2.11 [2.067–2.135] |
| Medium | 1000 | 5.498 [5.437–5.575] | 5.3285 [5.022–5.866] | 5.259 [5.027–5.481] | 5.1795 [5.099–5.227] |
| Hard (Arto Inkala) | 20 | 780.425 [758.5–834.9] | 821.45 [771.55–954.95] | 794.725 [740–838.25] | 813.325 [771.85–853.65] |
| AI Escargot | 1000 | 9.2895 [9.188–9.521] | 9.0815 [8.578–9.247] | 9.0695 [8.888–9.266] | 9.0285 [8.71–9.326] |
| 17 clues | 50 | 318.94 [308.86–332.34] | 333.62 [319.96–343.22] | 320.73 [312.42–336.96] | 331.49 [327.14–348.98] |
| Against brute force | 10 | 3602.7 [3535–3762.2] | 3517.05 [3474.1–4095.1] | 3605.4 [3569.3–4107.7] | 3486.45 [3439.5–3778.9] |

Each median uses the middle two batch averages. Decimal places reflect division of integer microseconds. The checked ranges overlap on all six puzzles in this run.

## Reproduce

Follow the [build instructions](README.md#run-locally). In `rattle/examples/sudoku`, run `node tools/bench.mjs > my-samples.csv`. Record the toolchains, hardware, translation layer, system load and binary hashes with each run.

- Base: `anthropics/rattle` at `3237c1496bb7566637d2bacf51c67d8c984d4e56` plus the Sudoku example.
- Host: Apple M3 Max, macOS 26.6 (25G72), Lima 2.2.0, Node 22.23.1. Guest: Ubuntu 24.04.4, arm64 Linux 6.8.0-134-generic, 14 virtual CPUs, 96 GiB. The OS managed scheduling and frequency. The browser test guest was offline during collection.
- Rust: `rustc 1.99.0-nightly (d453bdd8f 2026-08-14)`, LLVM 23.1.0, `x86_64-unknown-linux-musl`, `-C target-cpu=x86-64-v3`, release optimization level 3, thin LTO and one codegen unit.
- Rattle: Bazel 9.3.1, `o3 = True`, default x86-64-v3, solver theorem and server verdict enabled. The [Rosetta helper](tools/rosetta_phdrs.py) adjusted the compiler's ELF program headers. Bootstrap stages 4 and 5 matched. See the [upstream trust assumptions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).
- The launch paths matched Cargo's release binary and Bazel's `server.verdict` byte for byte. SHA-256:

```text
26429e5651311111529a3e36cb9c67ed34cbfb9eba117bcba2ee8d99f463cbe6  build/rattle
268b090fa4ae1b253ac31472120c732754aac666c698a21f7245623ff9a41edf  bazel-bin/examples/sudoku/rattle/server/server
ec102006d55ba1947c5c56aa1c3e6241dbf5a8d8050f78fc1b09b1b3982ffe23  sudoku-rust/server
```

[Historical run with different checker implementations](measurements/earlier/README.md)
