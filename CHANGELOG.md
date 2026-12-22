# Changelog

All notable changes to Sudoku Race are recorded in this file.
Every GitHub Release includes the matching version section below, and release archives bundle `CHANGELOG.md`.

## [Unreleased]

- Add `tools/check-changelog.sh` and CI validation requiring every release tag to carry a non-empty `CHANGELOG.md` entry.
- Document the release changelog requirement in `CONTRIBUTING.md` and backfill the `v1.0.0` GitHub Release notes.

## [v1.0.0] - 2026-12-21

First public binary release of the 4-engine Sudoku Race benchmark.

### Added

- Publish the `v1.0.0` static `x86_64-linux` 4-engine archive (`sudoku-race-v1.0.0-x86_64-unknown-linux-musl.tar.gz`) with `SHA256SUMS.txt` and download instructions in `README.md` (#4).
- Add native GitHub Actions builds and live HTTP solve parity checks for Rust, C++23, and Go on push and pull request (`.github/workflows/evidence.yml`, #4).
- Add matched **C++23** (`solvers/cpp/`) and **Go** (`solvers/go/`) Sudoku solvers implementing the same 27-bitmask MRV search, final `is_solution` checker, and Bug hunt toggle as Rust and Rattle (#3).
- Update `README.md` and `DEPENDENCIES.md` for the live 4-engine benchmark on <https://sudoku.tempext.ai/>, including native `x86_64` container footprint, `Hard 250×` timings, Daily UTC scorecard and Daily Puzzle, Sakana AI Sudoku-Bench citation (`arXiv:2505.16135`), and `#![dialect(Rust)]` scope notes (#3).
- Add live elapsed batch timer in Benchmark mode while keeping final display and history aligned on server average (`µs/attempt`) (#2).
- Publish live Cloudflare demo at <https://sudoku.tempext.ai/> and enable public GitHub repository visibility (#2).
- Ship initial matched Rust and Rattle Sudoku implementations with independent builds, an AnTT checked-result contract in Rattle, shared Race / Benchmark / Marathon / Bug hunt UI, source parity and differential tests, raw serial timing pairs, an independent checker, a standalone Worker, and pinned upstream workspace scripts.

### Fixed

- Retain listener workers on failed accepts, retry interrupted reads, and process the first complete HTTP head (#1).
- Interleave checked and search-only pairs, balance both ordering factors, and refresh the translated Linux measurements (#1, #2).

[Unreleased]: https://github.com/tempextAI/sudoku-race/compare/v1.0.0...HEAD
[v1.0.0]: https://github.com/tempextAI/sudoku-race/releases/tag/v1.0.0
