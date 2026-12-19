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
| Easy | 1000 | 2.2795 [2.238–2.319] | 2.2265 [2.151–2.29] | 2.065 [2.012–2.105] | 2.0665 [2.04–2.161] |
| Medium | 1000 | 5.4075 [5.26–8.768] | 5.1925 [5.12–5.508] | 5.1575 [5.119–5.23] | 5.056 [4.942–5.111] |
| Hard (Arto Inkala) | 20 | 748.6 [708.9–758.9] | 777.35 [754.75–787.9] | 737.75 [705.4–763.15] | 772.75 [747.85–793.6] |
| AI Escargot | 1000 | 9.2055 [9.078–9.445] | 9.0205 [8.914–9.187] | 9.0095 [8.928–9.223] | 8.842 [8.746–9.001] |
| 17 clues | 50 | 312.31 [301.22–330.18] | 322.21 [313.52–345.96] | 311.7 [302.34–318.08] | 319.87 [313.22–327.6] |
| Against brute force | 10 | 3467 [3417.9–3535.2] | 3406.7 [3377.9–3652.4] | 3459.8 [3402.8–3665.8] | 3393.1 [3362.6–3495.8] |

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
87c3dc0170a8cde983b3a5af1d68e69d7332504ef297b1dd788794f24bbcb8ba  bazel-bin/examples/sudoku/rattle/server/server
beece64bd7a33d6749545cd529b90f969bc186b01269fbf68ed3ea4434d642d3  sudoku-rust/server
```

[Historical run with different checker implementations](measurements/earlier/README.md)
