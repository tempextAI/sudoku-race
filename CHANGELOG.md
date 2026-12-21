# Changelog

## 2026-12-21

- Add matched **C++23** (`solvers/cpp/`) and **Go** (`solvers/go/`) Sudoku solvers implementing the same 27-bitmask MRV search, final `is_solution` checker, and Bug hunt toggle as Rust and Rattle.
- Update `README.md` and `DEPENDENCIES.md` for the live 4-engine benchmark on <https://sudoku.tempext.ai/>, including native `x86_64` container footprint, `Hard 250×` timings, Daily UTC scorecard and Daily Puzzle, Sakana AI Sudoku-Bench citation (`arXiv:2505.16135`), and `#![dialect(Rust)]` scope notes.

## 2026-12-20

- Add live elapsed batch timer in Benchmark mode while keeping final display and history aligned on server average (`µs/attempt`).
- Publish live Cloudflare demo at <https://sudoku.tempext.ai/> and enable public GitHub repository visibility.
- Retain listener workers on failed accepts, retry interrupted reads and process the first complete HTTP head.
- Interleave checked and search-only pairs, balance both ordering factors and refresh the translated Linux measurements.
- Matched Rust and Rattle Sudoku implementations with independent builds and a checked-result contract in Rattle.
- Shared Race, Benchmark, Marathon and Bug hunt interface.
- Source parity and differential tests, raw serial timing pairs, an independent checker and a standalone Worker.
- Pinned upstream workspace preparation and a read-only freshness check.
