# Historical data: before source parity

The [matched run](../../MEASUREMENTS.md) supersedes this experiment. The earlier build used different mask layouts, digit iteration and final checkers. Rattle compared pairs of cells and Rust checked occupied digits with masks.

The [raw CSV](samples.csv) includes every warm-up and measured pair from the [runner](../../tools/bench.mjs).

## Protocol

- Use all six solvable puzzles in the original page order. The contradictory seventh puzzle is a correctness test, not a solve-time sample. The six examples are not a random sample of Sudoku puzzles.
- For each puzzle, measure checked search first and search without the final checker second. Never inject the box bug. Each server builds its initial masks **inside** every timed solve. Both use `Instant` and `black_box` on the input and output of every attempt. Parsing and serialization are outside the timer.
- For each case, send two warm-up pairs and 12 measured pairs. Run the servers serially. Alternate order so each goes first six times in measured pairs. Use the same fixed number of attempts on both sides. Treat a batch, not its individual iterations, as one observation.
- Require the same final grid across every batch for a puzzle. The [independent validator](../../tools/reference.mjs) checks every returned grid by sorting rows, columns and boxes and comparing clues. Intermediate attempts do not leave the server.
- Divide integer batch microseconds by the number of attempts. Report the median of 12 batch averages, with the full observed range. No outlier removal. Ranges are not confidence intervals. The order of the two checker conditions is fixed, so their difference is not an isolated checker benchmark.

## Recorded results

Median µs per attempt [minimum–maximum]. Columns labeled **search** omit the final check. All values exclude HTTP and rendering.

| Puzzle | Attempts per batch | Rust checked | Rattle checked | Rust search | Rattle search |
|---|---:|---:|---:|---:|---:|
| Easy | 1000 | 2.78 [2.56–2.85] | 5.38 [5.25–5.62] | 2.54 [2.50–2.59] | 1.97 [1.89–2.04] |
| Medium | 1000 | 6.47 [6.36–6.58] | 8.38 [8.16–8.64] | 6.25 [6.17–6.31] | 4.91 [4.70–5.06] |
| Hard | 20 | 914.10 [865.50–922.80] | 718.35 [697.50–809.90] | 891.08 [843.35–900.30] | 680.63 [640.95–703.75] |
| AI Escargot | 1000 | 11.04 [10.73–14.05] | 11.94 [11.79–12.48] | 10.79 [10.67–10.94] | 8.62 [8.48–8.93] |
| 17 clues | 50 | 416.53 [408.86–454.86] | 266.57 [258.44–291.56] | 414.64 [408.50–418.90] | 261.49 [256.48–267.70] |
| Against brute force | 10 | 4117.50 [4038.50–4186.20] | 3172.85 [3092.20–3266.30] | 4100.70 [4039.70–4160.70] | 3168.65 [3094.90–3414.00] |

The checked AI Escargot ranges overlap.

## Build and environment

- Upstream base: `anthropics/rattle` at `3237c1496bb7566637d2bacf51c67d8c984d4e56`, plus the earlier Sudoku example.
- Host: Apple M3 Max, macOS 26.6 (25G72), Lima 2.2.0. Guest: Ubuntu 24.04.4, arm64 Linux 6.8.0-134-generic, 14 virtual CPUs and 96 GiB. Both x86-64 binaries ran under Rosetta for Linux. No CPU pinning or frequency control. The runner used Node 22.23.1 on the host.
- Rust: `rustc 1.99.0-nightly (d453bdd8f 2026-08-14)`, LLVM 23.1.0, `x86_64-unknown-linux-musl`, `-C target-cpu=x86-64-v3`, release opt-level 3, thin LTO and one codegen unit. No third-party Rust dependencies.
- Rattle: Bazel 9.3.1, `o3 = True`, default x86-64-v3, with the solver theorem and server verdict enabled. No proof opt-outs in either rule. The compiler's ELF program headers were adjusted for Rosetta, not the solver's executable. Stages 4 and 5 matched. The installed compiler also retains the build ID note. Reapplying the [header helper](../../tools/rosetta_phdrs.py) to a copy of stage 5 with its original table produced the installed compiler byte for byte.
- The launch paths matched Cargo's release binary and Bazel's `server.verdict` byte for byte. SHA-256 fingerprints of these local files:

```text
26429e5651311111529a3e36cb9c67ed34cbfb9eba117bcba2ee8d99f463cbe6  build/rattle
02b5fe78713175aa66f532baa6e92f79031de3e86809756c3be0f386afe21ed5  bazel-bin/examples/sudoku/server/server
c5991ca64581024af6e6e6a576ba5b0d2558fd43eb309b204b1d9e16cadb320d  sudoku-rust/server
```

The current [build instructions](../../README.md) build the matched sources. The translated guest and its kernel differ from Rattle's [trust assumptions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).
