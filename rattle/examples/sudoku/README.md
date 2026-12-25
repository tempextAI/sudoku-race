# Sudoku race: Rust and Rattle

Rust and Rattle race on the same Sudoku. [Start the servers](#run-locally), open <http://localhost:8080> and press **Start race**. After a shared 3–2–1 countdown, the browser sends identical clues to both servers.

[Compare the measurements](MEASUREMENTS.md) · [Download the raw data](samples.csv) · [Set up the Cloudflare demo](cloudflare/README.md)

## Compare the code

The [source parity test](tools/parity.test.mjs) compares all five source paths and their contents. It allows Rattle annotations and contracts, the port and engine label, blank lines and the brace layout required for contracts. Cargo builds the Rust sources. Bazel invokes the Rattle compiler on the `.rt` sources. Both `page` modules link to the [same static page](ui/page.rs). Preserve symbolic links when copying the example.

| Responsibility | Rust (left, port 8081) | Rattle (right, port 8080) |
|---|---|---|
| Build | [server](rust/server/Cargo.toml) and [sudoku](rust/solver/Cargo.toml) | [server](rattle/server/BUILD.bazel) and [sudoku](rattle/solver/BUILD.bazel) |
| Listener | [server/src/main.rs](rust/server/src/main.rs) | [server/src/main.rt](rattle/server/src/main.rt) |
| HTTP and timing | [server/src/http.rs](rust/server/src/http.rs) | [server/src/http.rt](rattle/server/src/http.rt) |
| Page | [server/src/page.rs](rust/server/src/page.rs) | [server/src/page.rt](rattle/server/src/page.rt) |
| Search | [solver/src/search.rs](rust/solver/src/search.rs) | [solver/src/search.rt](rattle/solver/src/search.rt) |
| Checker, API and tests | [solver/src/lib.rs](rust/solver/src/lib.rs) | [solver/src/lib.rt](rattle/solver/src/lib.rt) |

Both searches validate the givens, cache 27 occupancy masks and try digits in ascending order. They scan empty cells in row order, choosing the fewest candidates and stopping on a forced move or a dead end. Each failed branch undoes its moves. Both use one array of 27 `u16` masks and enumerate set bits with `trailing_zeros`. Both final checkers make one pass using three independent 90-byte tables. Each table records the digits seen in each unit, with slot zero unused. The [external validator](tools/reference.mjs) uses sorted strings to avoid repeating that implementation.

The [specification](rattle/solver/specs/Lib.antt), [loop invariants](rattle/solver/proofs/Invariants.antt) and [proof tactics](rattle/solver/proofs/Lib.antt) are Rattle-specific. Rattle checks that `is_solution` terminates and that every grid returned by `solve` preserves the clues and satisfies the Sudoku rules. The guarantee applies to `Some(grid)` from checked search. `None` means the solver returned no checked grid. The HTTP adapter uses Rattle's Rust dialect. See the [upstream trust assumptions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).

## Run locally

For the offline source and six-server checks, use [local CI](../../../README.md#local-ci) in the repository root. For the full Rust/Rattle demo below, [prepare the pinned workspace](../../../README.md#build-from-source). Start in `.build/upstream/rattle/`, alongside `bootstrap.sh`. Use an x86-64-v3 Linux host with [Rattle built from source](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source), Bazel, rustup, systemd user services and curl. For the Rust build, install the pinned Rust nightly and `x86_64-unknown-linux-musl` standard library.

```sh
rustup toolchain install nightly-2026-08-15 --profile minimal --target x86_64-unknown-linux-musl
bazel build --jobs=2 //examples/sudoku/rattle/solver:sudoku //examples/sudoku/rattle/server
bazel test --jobs=2 //examples/sudoku/rattle/solver:sudoku_test
(cd examples/sudoku/rust && rustup run nightly-2026-08-15 cargo test --locked --offline)
examples/sudoku/tools/build_rust.sh
examples/sudoku/tools/run_demo.sh
```

Alternatively, run `bazel-bin/examples/sudoku/rattle/server/server` and `~/sudoku-rust/server` in separate terminals. Each listener runs four workers on IPv4 loopback. Keep the ports private. Use the Cloudflare Worker to limit public requests to the displayed puzzles. To stop the user services, run `examples/sudoku/tools/run_demo.sh stop`.

## Modes and timing

The large time above each board matches the timing metric in history. Below each board, **Round trip** measures the entire request in milliseconds. **Server** measures the average time per attempt in microseconds. Benchmark highlights the server average; Race and Marathon highlight the round trip.

- **Race:** The browser dispatches both requests in one event-loop turn. Dispatch order alternates. Both replies must pass the browser checker. The lower browser time wins at 0.1 ms display resolution. Clocks include scheduling and transport through receipt of the response bodies. Grid validation and rendering wait for both timestamps.
- **Benchmark:** One concurrent batch per server. Compare average server time within this batch only. Network time is excluded. Use the [serial benchmark and raw data](MEASUREMENTS.md) for repeat measurements.
- **Marathon:** Both solvers must solve six puzzles and reject Broken on the last lap. The run stops on an unexpected result.
- **Broken:** The two highlighted 5s in row 1 contradict each other. This puzzle tests rejection in every mode. Both solvers must reject it to pass.
- **Bug hunt:** Both searches skip the 3×3 box rule. On Hard, switch one checker off to see the conflicting cells. Reverse the switches to try the other checker. The browser reports “Bug found” only for unchecked grids that preserve the clues and satisfy every row and column but violate a box.

## Verify

Run these commands in `examples/sudoku/` with both services running and Node 22 available:

```sh
node --test tools/*.test.mjs
node tools/bench.mjs > my-samples.csv
```

The tests exercise both live APIs, including 48 deterministic board transformations, invalid answers, duplicate clues and an impossible puzzle. The page tests use a minimal DOM and a controlled clock for scoring. The Worker tests route requests to the live APIs.

To inspect the backends without any page or test harness:

```sh
p=800000000003600000070090200050007000000045700000100030001000068008500010090000400
for port in 8081 8080; do
  curl -fsS "http://127.0.0.1:$port/solve?p=$p&n=1&c=1&b=0"
  echo
done
```

`p` contains 81 row-major digits; `0` or `.` denotes an empty cell. `c` enables checking (default 1), `b` injects the box bug (default 0), and `n` sets attempts (1–1000, default 1). `micros` is the total for the batch, which returns only its final answer. `/check?p=PUZZLE&g=GRID` validates a proposed answer. `/info` identifies the server.
