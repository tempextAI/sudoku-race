# Dependencies and rights

First-party Tempext code uses `LicenseRef-Tempext-Commercial` (`publish = false`) in the [workspace manifest](rattle/examples/sudoku/rust/Cargo.toml), Copyright 2026 Tempext Corporation. Upstream Rattle terms remain governed by their Apache-2.0 license and NOTICE below.

| Input | Source and role |
|---|---|
| Rattle compiler, AnTT, standard library and x86 model | [Anthropic Rattle at the pinned commit](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56), fetched by the preparation script. Copyright 2026 Anthropic PBC. Keep the upstream [Apache-2.0 license](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/LICENSE), [NOTICE and third-party terms](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/NOTICE) with that tree. |
| Rust solver and server | Two local crates, [Cargo.lock](rattle/examples/sudoku/rust/Cargo.lock), plus standalone [solvers/tlv/rust/](solvers/tlv/rust/). Rust nightly 2026-08-15, musl target, `-C target-cpu=x86-64-v3 -C opt-level=3 -C lto=thin -C panic=abort -C strip=symbols`. |
| C++23 solver and server | [solvers/cpp/](solvers/cpp/) and [solvers/tlv/cpp/](solvers/tlv/cpp/), standard library only, compiled with `g++ -std=c++23 -O3 -march=x86-64-v3 -flto -static -s` on Alpine musl. |
| Go solver and server | [solvers/go/](solvers/go/) and [solvers/tlv/go/](solvers/tlv/go/), standard library only (`go.mod` zero external dependencies), compiled with `CGO_ENABLED=0 GOAMD64=v3`. |
| Blood solver and server | [solvers/blood/](solvers/blood/) and [solvers/tlv/blood/](solvers/tlv/blood/), built with [Anomaly Blood `v0.0.20`](https://github.com/anomalyco/blood/releases/tag/v0.0.20) (MIT license), `--release --opt 3 --lto thin --target x86_64-unknown-linux-musl`. |
| Rattle build | Bazel 9.3.1, target and standard library from the pinned upstream checkout. |
| [Local CI](README.md#local-ci) | Bash, Git and Node 22 built-ins for source checks. Native checks use the Rust, C++23 and Go toolchains, Python 3 standard library, and either a network-disabled container or `unshare` (util-linux) with `ip` (iproute2). |
| Browser and tools | Browser platform APIs and Node 22 built-ins. The standalone Worker uses Cloudflare bindings. Wrangler 4.176.0 handles optional dry runs. |
| Data and artwork | [Page puzzles](rattle/examples/sudoku/ui/page.rs), [serial samples](rattle/examples/sudoku/samples.csv) and [project card](rattle/examples/sudoku/cloudflare/race.png). Release review covers puzzle provenance and the Instrument Sans and Geist Mono lettering. |
