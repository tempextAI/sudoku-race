# Rust vs Rattle: Same Algorithm. Same Puzzle. Two Compilers.

Race two independently compiled Sudoku solvers. Compare the executable source, inspect each timing boundary and try a deliberate search bug. Rattle checks a proof at build time: **every grid its checked solver returns preserves the clues and satisfies every row, column and box**.

[Live demo](https://sudoku.tempext.ai/) · [Compare the code](rattle/examples/sudoku/README.md#compare-the-code) · [Read the specification](rattle/examples/sudoku/rattle/solver/specs/Lib.antt) · [See the measurements](rattle/examples/sudoku/MEASUREMENTS.md) · [Raw CSV](rattle/examples/sudoku/samples.csv)

![Rust and Rattle start with the same Sudoku clues.](rattle/examples/sudoku/cloudflare/race.png)

## Try the experiment

- **Race:** Compare browser round trips from a common start through receipt of each response body.
- **Benchmark:** Compare the independent server timers for two concurrent batches. The [serial experiment](rattle/examples/sudoku/MEASUREMENTS.md#method) includes 168 paired batches on an Apple M3 Max using Rosetta for Linux.
- **Marathon:** Run six solvable puzzles and a contradictory board.
- **Bug hunt:** On Hard, enable just one final checker. Both searches skip the box rule. Find the two 8s in the first box, reverse the switches and run it again.

Both implementations use 27 occupancy masks and the same search order. The [source comparison](rattle/examples/sudoku/tools/parity.test.mjs) checks five file pairs. An [independent validator](rattle/examples/sudoku/tools/reference.mjs) checks completed grids. The [architecture guide](ARCHITECTURE.md) shows how the clocks and checker fit together.

## Inspect the evidence with Node 22

```sh
git clone https://github.com/tempextAI/sudoku-race.git
cd sudoku-race
node --test rattle/examples/sudoku/tools/{parity,measurements}.test.mjs
```

These two tests compare the sources and reconstruct the measurement table from the CSV. They run before either compiler is installed. Use Bash for the commands in this guide.

## Prepare the workspace

Use native x86-64-v3 Linux with 32 GiB of memory for bootstrap, Git, GCC, rustup, Bazelisk as `bazel`, curl, systemd user services and the [upstream prerequisites](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source). The first compiler bootstrap can take several hours. `prepare.sh` fetches the [pinned revision](RATTLE_REVISION), checks its identity and copies the Git index version of the example into a new workspace. It preserves both page symlinks.

```sh
./tools/prepare.sh
cd .build/upstream/rattle
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh
```

From that directory, follow [build, test and run](rattle/examples/sudoku/README.md#run-locally). Open <http://localhost:8080> and press **Start race**. Keep both native listeners on loopback. The [Worker guide](rattle/examples/sudoku/cloudflare/README.md) describes the separate hosted path.

## Project information

Published by Tempext Corporation (dba Tempext AI) on [tempext.ai](https://tempext.ai/) and built on [Anthropic’s Rattle](https://github.com/anthropics/rattle). The [dependencies and rights record](DEPENDENCIES.md) identifies the pinned upstream terms and workspace license metadata. Run `./tools/check-upstream.sh` from the project root to compare the pin with upstream `main`.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changes](CHANGELOG.md)
