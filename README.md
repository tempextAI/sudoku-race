# Sudoku race & Binary TLV: Rattle, Rust, C++23, Go & Blood

[![GitHub Release](https://img.shields.io/github/v/release/tempextAI/sudoku-race)](https://github.com/tempextAI/sudoku-race/releases/latest)

Same algorithms. Same inputs. Five native `x86-64-v3` Linux compilers running side by side inside the same air-gapped `FROM scratch` Cloudflare Container CPU (`10` static binaries total across two benchmarks). Rattle also checks machine-verified AnTT proofs at build time: **every checked Sudoku grid solves the puzzle, and the `#[total]` Binary TLV parser terminates with zero out-of-bounds reads and exact byte accounting**.

[Live demo (`sudoku.tempext.ai`)](https://sudoku.tempext.ai/) · [Download `v1.1.0` binaries](https://github.com/tempextAI/sudoku-race/releases/latest) · [Rust & Rattle Sudoku](rattle/examples/sudoku/README.md#compare-the-code) · [C++23](solvers/cpp/) · [Go](solvers/go/) · [Blood](solvers/blood/) · [Binary TLV (all 5)](solvers/tlv/) · [AnTT specs](rattle/examples/sudoku/rattle/solver/specs/Lib.antt) · [Measurements](rattle/examples/sudoku/MEASUREMENTS.md)

![Matched Sudoku solvers racing side by side.](rattle/examples/sudoku/cloudflare/race.png)

## Benchmark #1 — Sudoku (`Hard`, 250×) on native `x86_64` container

All five engines run identical logic (27 `u16` occupancy bitmasks, row-order MRV scan, identical loop order, explicit final `is_solution` checker) compiled for **`x86-64-v3` (AVX2/BMI2)**:

| Engine | Compiler / build flags | Solver SLOC | Proof SLOC | Static ELF | Native `x86_64` `VmRSS` | `Hard` 250× (`µs/attempt`) | Compile-time guarantee |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Rattle** | AnTT + Rattle (`x86_64-linux`) | 170 | 56 | 278 KiB | 508 KiB | 989.9 µs | Memory safety + proved valid grid for every `Some(grid)` |
| **Blood** | `blood 0.0.20` (`--opt 3 --lto thin`, musl, stripped) | 139 | 0 | 417 KiB | 972 KiB | 1,129.4 µs | Compile-time ownership + typed effects; release overflow checks ON |
| **Rust** | `rustc` nightly musl (`x86-64-v3`, `lto=thin`, `panic=abort`, stripped) | 153 | 0 | 495 KiB | 568 KiB | 1,208.7 µs | Memory safety; runtime final check only |
| **C++23** | `g++ -std=c++23 -O3 -march=x86-64-v3 -flto -static -s` | 131 | 0 | 262 KiB | 328 KiB | 1,304.2 µs | Manual safety; runtime final check only |
| **Go** | `go1.27` (`CGO_ENABLED=0 GOAMD64=v3`, stripped) | 124 | 0 | 2.10 MiB | 2.98 MiB | 1,332.2 µs | GC memory safety; runtime final check only |

## Benchmark #2 — Binary TLV wire parser & fuzz challenge (`dense`, 5,000×)

Zero-copy byte-slice wire frame parser + 32-bit FNV-1a checksum across five streams (`clean`, `dense`, `fuzz_trunc`, `fuzz_wrap`, `fuzz_tag`) with 100% checksum and error-offset parity across all five compilers:

| Engine | Parser SLOC | Proof SLOC | Static ELF | Native `x86_64` `VmRSS` | `dense` 5,000× (`µs/parse`) | Compile-time guarantee |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Rattle** (`solvers/tlv/rattle/`) | 98 | 24 | 242 KiB | 488 KiB | 2.32 µs (`884 MB/s`) | Proved `#[total]` termination, zero OOB, `frames * 4 + payload_bytes == buf.len()` |
| **C++23** (`solvers/tlv/cpp/`) | 57 | 0 | 270 KiB | 332 KiB | 2.34 µs (`877 MB/s`) | Manual bounds checks |
| **Blood** (`solvers/tlv/blood/`) | 90 | 0 | 454 KiB | 1,008 KiB | 2.44 µs (`839 MB/s`) | Ownership + typed effects; release overflow & bounds checks ON |
| **Go** (`solvers/tlv/go/`) | 52 | 0 | 2.10 MiB | 2.89 MiB | 2.45 µs (`835 MB/s`) | GC memory safety + runtime slice bounds checks |
| **Rust** (`solvers/tlv/rust/`) | 91 | 0 | 467 KiB | 488 KiB | 2.46 µs (`833 MB/s`) | Memory safety + runtime slice bounds checks |

## Compiler parity controls

- **CPU target (`x86-64-v3`):** All five engines target `x86-64-v3` (AVX2/BMI2) so Rust is never handicapped at its SSE2 default against Blood or Rattle.
- **No allocator / hash / SSO confounds:** Neither Sudoku nor Binary TLV uses `HashMap`, short-string heap allocations, or dynamic heap allocation inside the timed loops.
- **Overflow checks & binary stripping:** Blood runs with its default release integer overflow checks enabled (`@overflow(trap)`); Rattle proves overflow and bounds away at compile time; Rust ships stripped with `opt-level=3`, `lto=thin`, `codegen-units=1`, `panic=abort`, and release-default overflow semantics (benchmarked within `<1%` of `overflow-checks=yes` on these bounded loops).

## Download pre-built `x86_64-linux` binaries (`v1.1.0`)

Pre-compiled static `x86_64-linux` binaries for all **10 servers** (5 Sudoku on ports `8080`–`8084` + 5 Binary TLV on ports `8090`–`8094`) are published in [GitHub Releases](https://github.com/tempextAI/sudoku-race/releases/latest) with a unified `SHA256SUMS.txt` manifest so you can benchmark locally without running the multi-hour Rattle bootstrap. Rattle currently targets `x86_64-linux` only (on Apple Silicon Macs, run inside Lima or Docker Linux).

```sh
curl -fsSLO https://github.com/tempextAI/sudoku-race/releases/download/v1.1.0/sudoku-race-v1.1.0-x86_64-unknown-linux-musl.tar.gz
curl -fsSLO https://github.com/tempextAI/sudoku-race/releases/download/v1.1.0/SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
tar -xzf sudoku-race-v1.1.0-x86_64-unknown-linux-musl.tar.gz
cd sudoku-race-v1.1.0-x86_64-unknown-linux-musl
# Sudoku (ports 8080 rattle, 8081 rust, 8082 cpp, 8083 go, 8084 blood)
./rattle-server & ./rust-server & ./cpp-server & ./go-server & ./blood-server &
# Binary TLV (ports 8090 rattle, 8091 rust, 8092 cpp, 8093 go, 8094 blood)
./rattle-tlv & ./rust-tlv & ./cpp-tlv & ./go-tlv & ./blood-tlv &
```

## Try the live experiment

- **Selectable Left / Right lanes:** Pair any two of Rattle, Rust, C++23, Go, and Blood concurrently in **Race**, **Benchmark** (`1 / 10 / 100 / 250` attempts), **Marathon**, **Bug hunt**, or **Binary TLV** (`1 / 100 / 1,000 / 5,000` parses across clean, dense, and three fuzz packets).
- **Daily UTC scorecard & Daily Puzzle:** Every checked, non-bug solve records asynchronously (`0 ms` added to solve time) into a daily UTC low / median (`p50`) / avg / high table and pure-SVG whisker plot resetting at `00:00 UTC`. Each day also generates a deterministic, validity-preserving Sudoku group automorphism of Arto Inkala's `Hard` puzzle.
- **Side-by-side source & AnTT proof viewer:** Inspect the search, checker, TLV parser, and AnTT specifications directly in the browser or compare the files in this repository.
- **Relation to Sakana AI's Sudoku-Bench:** [Sakana AI's Sudoku-Bench](https://pub.sakana.ai/sudoku-gpt5/) (Seely et al., 2025, `arXiv:2505.16135`) demonstrates that solving Sudoku constraints directly in LLM tokens remains error-prone and costly. This benchmark demonstrates the complementary path: encode the rules once in AnTT and compile a sub-millisecond native binary with a build-time correctness proof.

## Scope & limits of `#![dialect(Rust)]` and Blood pre-alpha

- Rattle's core Sudoku solver and TLV parser are written in verified `.rt` modules checked against AnTT specs/invariants; their HTTP listeners use `#![dialect(Rust)]` and `#[unconfined]` rather than proving the OS socket layer. Rattle is a research preview (`x86_64-linux` only) rather than a drop-in Cargo/`crates.io` compiler. See the [upstream threat model](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).
- Blood (`v0.0.20`, MIT, [anomalyco/blood](https://github.com/anomalyco/blood)) is early pre-alpha with no backward-compatibility guarantees before `1.0`.

## Local CI

Run [the checks](tools/check-local.sh) from the repository root. CI runs locally only. Both stages work offline with preinstalled tools, use at most two build or test jobs and clean up their temporary files. Run both stages on the same revision, together or on separate machines.

```sh
./tools/check-local.sh source  # macOS or Linux
./tools/check-local.sh native  # Linux with x86-64-v3 execution support
./tools/check-local.sh all     # both, in order; same as ./tools/check-local.sh
```

**Source** requires Bash, Git and Node 22. Use a checkout with symlinks and release tags intact. The check validates `CHANGELOG.md` against every local `v*` tag and the published `v1.0.0` and `v1.1.0` releases. It does not fetch missing tags. It checks both shared-page links, compares five Rust/Rattle source pairs, reconstructs the measurement table from `samples.csv` and builds the Cloudflare preview outside the checkout. No compiler, live service or Cloudflare account is needed.

**Native** requires Bash, Rust/Cargo 1.88+ with the Linux target, a C linker, `g++` with C++23, Go 1.24+, Python 3 and an executable temporary directory (`TMPDIR`, default `/tmp`). It runs the locked Rust tests and builds the six Rust, C++ and Go servers. The [HTTP tests](tools/test-native.py) start one server at a time and compare decoded responses against known answers and across engines. They cover Hard, Broken, the box-checker toggle, all five TLV presets, checksums, error offsets and malformed queries. They validate timing fields but do not compare elapsed times.

Use a disposable Linux container with `--network none` to isolate ports `8081`–`8083` and `8091`–`8093`. The runner checks for a container marker and a loopback-only network. In other environments it creates a private network namespace with `unshare` (util-linux) and `ip` (iproute2). Check support as the same unprivileged user with `unshare --user --map-root-user --net sh -ec 'ip link set lo up'`.

For a Linux cross-build, install the Rust target and matching cross toolchain first. For example, run `CC=x86_64-linux-gnu-gcc CXX=x86_64-linux-gnu-g++ ./tools/check-local.sh native` with the default `x86_64-unknown-linux-gnu` target. Set `CARGO_BUILD_TARGET=x86_64-unknown-linux-musl` for a matching musl toolchain. The machine must still execute the target binaries directly or via configured emulation with the target libraries and `x86-64-v3` support. A build alone does not pass.

The separate [Rattle build, proof and live demo checks](rattle/examples/sudoku/README.md#run-locally) need the upstream workspace. The [architecture guide](ARCHITECTURE.md) explains the clocks, checker and Bug hunt.

## Build from source

For Rattle (`x86-64-v3` Linux, 32 GiB RAM for first bootstrap), run `./tools/prepare.sh` and follow [build, test and run](rattle/examples/sudoku/README.md#run-locally). To build C++23, Go, Rust TLV, and Blood (`v0.0.20`) on Linux:

```sh
# C++23 (Sudoku & TLV)
g++ -std=c++23 -O3 -march=x86-64-v3 -flto -static -s -Wall -Wextra -Werror solvers/cpp/server.cpp -o cpp-server
g++ -std=c++23 -O3 -march=x86-64-v3 -flto -static -s -Wall -Wextra -Werror solvers/tlv/cpp/server.cpp -o cpp-tlv

# Go (Sudoku & TLV)
(cd solvers/go && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOAMD64=v3 go build -trimpath -ldflags='-s -w' -o ../../go-server .)
(cd solvers/tlv/go && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOAMD64=v3 go build -trimpath -ldflags='-s -w' -o ../../../go-tlv .)

# Rust TLV (Sudoku uses rattle/examples/sudoku/tools/build_rust.sh with -C panic=abort -C strip=symbols)
rustc --edition 2024 --target x86_64-unknown-linux-musl -C linker=rust-lld -C target-cpu=x86-64-v3 -C opt-level=3 -C lto=thin -C codegen-units=1 -C panic=abort -C strip=symbols solvers/tlv/rust/main.rs -o rust-tlv

# Blood 0.0.20 (Sudoku & TLV)
(cd solvers/blood && blood build --release --opt 3 --lto thin --target x86_64-unknown-linux-musl -o ../../blood-server)
(cd solvers/tlv/blood && blood build --release --opt 3 --lto thin --target x86_64-unknown-linux-musl -o ../../../blood-tlv)
```

## Project information

Published by Tempext Corporation (dba Tempext AI) on [tempext.ai](https://tempext.ai/) and built on [Anthropic's Rattle](https://github.com/anthropics/rattle) and [Anomaly's Blood](https://github.com/anomalyco/blood). The [dependencies and rights record](DEPENDENCIES.md) identifies upstream terms and workspace license metadata. Run `./tools/check-upstream.sh` from the project root to compare the Rattle pin with upstream `main`.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changes](CHANGELOG.md)
