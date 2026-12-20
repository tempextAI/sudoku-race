# Dependencies and rights

First-party Tempext code uses `LicenseRef-Tempext-Commercial` (`publish = false`) in the [workspace manifest](rattle/examples/sudoku/rust/Cargo.toml), Copyright 2026 Tempext Corporation. Upstream Rattle terms remain governed by their Apache-2.0 license and NOTICE below.

| Input | Source and role |
|---|---|
| Rattle compiler, AnTT, standard library and x86 model | [Anthropic Rattle at the pinned commit](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56), fetched by the preparation script. Copyright 2026 Anthropic PBC. Keep the upstream [Apache-2.0 license](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/LICENSE), [NOTICE and third-party terms](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/NOTICE) with that tree. |
| Rust solver and server | Two local crates, [Cargo.lock](rattle/examples/sudoku/rust/Cargo.lock). Rust nightly 2026-08-15, musl target, level 3 and x86-64-v3. |
| Rattle build | Bazel 9.3.1, target and standard library from the pinned upstream checkout. |
| Browser and tools | Browser platform APIs and Node 22 built-ins. The standalone Worker uses Cloudflare bindings. Wrangler 4.176.0 handles optional dry runs. |
| Data and artwork | [Page puzzles](rattle/examples/sudoku/ui/page.rs), [serial samples](rattle/examples/sudoku/samples.csv) and [project card](rattle/examples/sudoku/cloudflare/race.png). Release review covers puzzle provenance and the Instrument Sans and Geist Mono lettering. |
