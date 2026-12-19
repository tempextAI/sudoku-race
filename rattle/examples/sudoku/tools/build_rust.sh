#!/bin/bash
# Build the standalone Rust backend for the same x86-64 Linux VM as Rattle.
set -euo pipefail
cd "$(dirname "$0")/../rust"
out=${OUT:-$HOME/sudoku-rust}
toolchain=${TOOLCHAIN:-nightly-2026-08-15}
export CARGO_TARGET_DIR="$out/target"
export CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER=rust-lld
# Rattle targets x86-64-v3. Match it even on an arm64 cross-build host.
export RUSTFLAGS='-C target-cpu=x86-64-v3'
rustup run "$toolchain" cargo build --locked --offline --release --target x86_64-unknown-linux-musl
install -m 755 "$CARGO_TARGET_DIR/x86_64-unknown-linux-musl/release/server" "$out/server"
