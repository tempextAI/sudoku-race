# Sudoku measurements

The [raw CSV](samples.csv) contains 168 pairs from two separately compiled servers. The [parity test](tools/parity.test.mjs) checks their five source pairs. Both binaries ran under Rosetta for Linux on an Apple M3 Max.

## Method

1. Run the [serial harness](tools/bench.mjs) on the six solvable boards in page order. The seventh board tests rejection of contradictory clues.
2. Measure checked search first and search alone second. Both programs time mask construction, search and the selected final check with `Instant`. Each iteration passes its input and output through `black_box`.
3. For each puzzle and setting, run two warm-up pairs and 12 measured pairs. Alternate the first server. Each server goes first six times in the measured pairs.
4. Check the final answer from every batch with the [independent validator](tools/reference.mjs). Require the same grid throughout all batches for a given puzzle.
5. Divide total microseconds by attempts in each batch. Each batch contributes one observation. Report the median and full observed range of the 12 measured observations.

## Results

Microseconds per attempt: **median [minimum–maximum]**. Checked includes final validation. Search measures the search alone. The browser sends concurrent requests; the table below uses serial requests.

| Puzzle | Attempts per batch | Rust checked | Rattle checked | Rust search | Rattle search |
|---|---:|---:|---:|---:|---:|
| Easy | 1000 | 2.3395 [2.307–2.431] | 2.2645 [2.231–2.371] | 2.1305 [2.039–2.21] | 2.139 [2.09–2.184] |
| Medium | 1000 | 5.3725 [5.104–5.447] | 5.286 [5.202–5.912] | 5.1705 [5.075–5.204] | 5.108 [4.992–5.157] |
| Hard (Arto Inkala) | 20 | 759.6 [728–820.4] | 800.15 [768.65–839.05] | 777.975 [753.6–868.65] | 813.975 [783.65–922.2] |
| AI Escargot | 1000 | 9.3875 [9.267–9.491] | 9.1775 [9.068–9.581] | 9.155 [8.81–9.509] | 9.006 [8.656–9.243] |
| 17 clues | 50 | 315.53 [308.84–330.84] | 326.69 [322.12–337.46] | 333.78 [305.74–524] | 338.02 [320.22–384.78] |
| Against brute force | 10 | 3598.5 [3487.1–3647.2] | 3507.35 [3457.5–3639.2] | 3522.95 [3467.5–3751.8] | 3467.8 [3413.9–3499.9] |

Each median uses the middle two batch averages. Decimal places reflect division of integer microseconds. All six checked ranges overlap.

## Reproduce

Follow the [build instructions](README.md#run-locally). In `rattle/examples/sudoku`, run `node tools/bench.mjs > my-samples.csv`. Record the toolchains, hardware, translation layer, system load and binary hashes with each run.

- Base: `anthropics/rattle` at `3237c1496bb7566637d2bacf51c67d8c984d4e56` plus the Sudoku example.
- Host: Apple M3 Max, macOS 26.6 (25G72), Lima 2.2.0, Node 22.23.1. Guest: Ubuntu 24.04.4, arm64 Linux 6.8.0-134-generic, 14 virtual CPUs, 96 GiB. The OS managed scheduling and frequency. The browser test guest shut down before collection.
- Rust: `rustc 1.99.0-nightly (d453bdd8f 2026-08-14)`, LLVM 23.1.0, `x86_64-unknown-linux-musl`, `-C target-cpu=x86-64-v3`, release optimization level 3, thin LTO and one codegen unit.
- Rattle: Bazel 9.3.1, `o3 = True`, default x86-64-v3, solver theorem and server verdict enabled. The [Rosetta helper](tools/rosetta_phdrs.py) adjusted the compiler's ELF program headers. Bootstrap stages 4 and 5 matched. See the [upstream trust assumptions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).
- The launch paths matched Cargo's release binary and Bazel's `server.verdict` byte for byte. SHA-256:

```text
26429e5651311111529a3e36cb9c67ed34cbfb9eba117bcba2ee8d99f463cbe6  build/rattle
aa67f58de35c7d55308e308e6d09141e587dac11773355b943a3ed3208de06de  bazel-bin/examples/sudoku/rattle/server/server
81927b11d967dc1d3ce501dbe7a5822a9fbf1ff1296151f13e4eb18f82b13530  sudoku-rust/server
```

[Historical run with different checker implementations](measurements/earlier/README.md)
