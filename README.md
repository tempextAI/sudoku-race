# Sudoku race: Rattle, Rust, C++23 & Go

[![Evidence & Native Builds](https://github.com/tempextAI/sudoku-race/actions/workflows/evidence.yml/badge.svg)](https://github.com/tempextAI/sudoku-race/actions/workflows/evidence.yml)
[![GitHub Release](https://img.shields.io/github/v/release/tempextAI/sudoku-race)](https://github.com/tempextAI/sudoku-race/releases/latest)

Same deterministic backtracking algorithm. Same puzzle. Four native `x86_64-linux` compilers running side by side on the same air-gapped container CPU. Rattle also checks a machine-verified AnTT proof at build time: **every grid its checked solver returns preserves the clues and satisfies every row, column, and 3×3 box**.

[Live demo (`sudoku.tempext.ai`)](https://sudoku.tempext.ai/) · [Download `v1.0.0` binaries](https://github.com/tempextAI/sudoku-race/releases/latest) · [Compare Rust & Rattle code](rattle/examples/sudoku/README.md#compare-the-code) · [C++23 source](solvers/cpp/) · [Go source](solvers/go/) · [AnTT specification](rattle/examples/sudoku/rattle/solver/specs/Lib.antt) · [Measurements](rattle/examples/sudoku/MEASUREMENTS.md) · [Raw CSV](rattle/examples/sudoku/samples.csv)

![Matched Sudoku solvers racing side by side.](rattle/examples/sudoku/cloudflare/race.png)

## Live 4-engine footprint & benchmark (`Hard`, 250×)

All four engines run identical logic (27 `u16` occupancy bitmasks, row-order MRV scan, identical loop order, and an explicit final `is_solution` checker) as standalone static `x86_64-linux` binaries inside the same `FROM scratch` Cloudflare Container (`enableInternet: false`):

| Engine | Compiler / target | Solver SLOC | Proof SLOC | Static ELF | Live `VmRSS` (native `x86_64`) | `Hard` 250× (`µs/attempt`) | Compile-time guarantee |
|---|---|---|---|---|---|---|---|
| **Rattle** | AnTT + Rattle (`x86_64-linux`) | 170 | 56 | 278 KiB | 492 KiB | 968.0 µs | Memory safety + proved valid grid for every `Some(grid)` |
| **Rust** | `rustc` nightly musl (`x86-64-v3`, `-O3`) | 153 | 0 | 632 KiB | 552 KiB | 1,044.7 µs | Memory safety; runtime final check only |
| **C++23** | `g++ -std=c++23 -O3 -march=x86-64-v3 -flto -static` | 131 | 0 | 262 KiB | 328 KiB | 1,198.4 µs | Manual safety; runtime final check only |
| **Go** | `go1.27` (`CGO_ENABLED=0 GOAMD64=v3`) | 124 | 0 | 2.10 MiB | 3.02 MiB | 1,249.8 µs | GC memory safety; runtime final check only |

*Slot 5 on the live benchmark is reserved for [Blood](https://github.com/anomalyco/blood) once its compiler ships.*

## Try the live experiment

- **Selectable Left / Right lanes:** Pair any two of Rattle, Rust, C++23, and Go concurrently in **Race** (round trip in `ms`), **Benchmark** (server average in `µs/attempt` across `1 / 10 / 100 / 250` attempts), **Marathon** (six solvable puzzles plus a contradictory rejection test), or **Bug hunt** (both searches intentionally skip the 3×3 box rule so turning a checker off reveals the box conflict).
- **Daily UTC scorecard & Daily Puzzle:** Every checked, non-bug solve records asynchronously (`0 ms` added to solve time) into a daily UTC low / median (`p50`) / avg / high table and pure-SVG whisker plot that rolls over at `00:00 UTC`. Each day also generates a deterministic, validity-preserving Sudoku group automorphism of Arto Inkala's `Hard` puzzle.
- **Side-by-side source & AnTT proof viewer:** Inspect the search, checker, and AnTT specification/invariants directly in the browser or compare the paired files in this repository.
- **Why Sudoku (relation to Sakana AI's Sudoku-Bench):** [Sakana AI's Sudoku-Bench](https://pub.sakana.ai/sudoku-gpt5/) (Seely et al., 2025, `arXiv:2505.16135`) demonstrates that solving Sudoku constraints directly in LLM tokens remains error-prone and expensive. This benchmark demonstrates the complementary engineering approach: specify the puzzle rules once in AnTT and compile a native binary that runs in under a millisecond with a build-time correctness proof.

## Scope & limits of `#![dialect(Rust)]`

Rattle's core solver (`solver/src/lib.rt`, `solver/src/search.rt`) is written in verified `.rt` modules checked against [specs/Lib.antt](rattle/examples/sudoku/rattle/solver/specs/Lib.antt) and [proofs/Invariants.antt](rattle/examples/sudoku/rattle/solver/proofs/Invariants.antt). Its HTTP listener uses `#![dialect(Rust)]` and `#[unconfined]` rather than proving the OS socket layer. Rattle is a research preview (`x86_64-linux` native codegen) rather than a drop-in Cargo/`crates.io` compiler for proc-macro crates. See the [upstream threat model](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).

## Download pre-built `x86_64-linux` binaries

Pre-compiled static `x86_64-linux` binaries for all four matched servers (`rattle-server`, `rust-server`, `cpp-server`, `go-server`) are published in [GitHub Releases](https://github.com/tempextAI/sudoku-race/releases/latest) with a unified `SHA256SUMS.txt` manifest so you can benchmark locally without running the multi-hour Rattle compiler bootstrap. Rattle currently targets `x86_64-linux` only (on Apple Silicon Macs, run inside Lima or Docker Linux).

```sh
curl -fsSLO https://github.com/tempextAI/sudoku-race/releases/download/v1.0.0/sudoku-race-v1.0.0-x86_64-unknown-linux-musl.tar.gz
curl -fsSLO https://github.com/tempextAI/sudoku-race/releases/download/v1.0.0/SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
tar -xzf sudoku-race-v1.0.0-x86_64-unknown-linux-musl.tar.gz
cd sudoku-race-v1.0.0-x86_64-unknown-linux-musl
./rattle-server & ./rust-server & ./cpp-server & ./go-server &
# Open http://127.0.0.1:8080 (Rattle :8080, Rust :8081, C++23 :8082, Go :8083)
```

## Inspect the evidence with Node 22

```sh
git clone https://github.com/tempextAI/sudoku-race.git
cd sudoku-race
node --test rattle/examples/sudoku/tools/{parity,measurements}.test.mjs
```

These tests compare the five paired Rust and Rattle source files and reconstruct the measurement table from `samples.csv` before any compiler is installed. The [architecture guide](ARCHITECTURE.md) shows how the clocks, checker, and bug-hunt path fit together.

## Prepare the local workspace

Use native `x86-64-v3` Linux with 32 GiB of memory for bootstrap, Git, GCC, rustup, Bazelisk as `bazel`, curl, systemd user services, and the [upstream prerequisites](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source). The first Rattle compiler bootstrap takes several hours. `prepare.sh` fetches the [pinned revision](RATTLE_REVISION), verifies its identity, and copies the Git index version of the example into a new workspace while preserving both page symlinks.

```sh
./tools/prepare.sh
cd .build/upstream/rattle
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh
```

From that directory, follow [build, test and run](rattle/examples/sudoku/README.md#run-locally). Open <http://localhost:8080> and press **Start race**. To build the matched C++23 (`solvers/cpp/`) and Go (`solvers/go/`) listeners on Linux:

```sh
g++ -std=c++23 -O3 -march=x86-64-v3 -flto -static -s -Wall -Wextra -Werror solvers/cpp/server.cpp -o cpp-server
(cd solvers/go && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOAMD64=v3 go build -trimpath -ldflags='-s -w' -o ../../go-server .)
```

## Project information

Published by Tempext Corporation (dba Tempext AI) on [tempext.ai](https://tempext.ai/) and built on [Anthropic's Rattle](https://github.com/anthropics/rattle). The [dependencies and rights record](DEPENDENCIES.md) identifies the pinned upstream terms and workspace license metadata. Run `./tools/check-upstream.sh` from the project root to compare the pin with upstream `main`.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changes](CHANGELOG.md)
