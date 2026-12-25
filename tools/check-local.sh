#!/usr/bin/env bash
# Run the local evidence checks without downloading tools or dependencies.
set -euo pipefail
cd "$(dirname "$0")/.."

mode=${1-all}
if [[ $# -gt 1 || ! $mode =~ ^(source|native|all)$ ]]; then
    echo "usage: $0 [source|native|all]" >&2
    exit 2
fi

# Resolve symlinks first: Node compares the CLI path to its module URL on macOS.
tmp=$(cd "${TMPDIR:-/tmp}" && pwd -P)
work=$(mktemp -d "$tmp/sudoku-race.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
export TMPDIR="$work"
sudoku=rattle/examples/sudoku

check_source() {
    ./tools/check-changelog.sh
    cd "$sudoku"
    for page in rust/server/src/page.rs rattle/server/src/page.rt; do
        if [[ ! -L $page || ! -f $page || $(readlink "$page") != ../../../ui/page.rs ]]; then
            echo "Expected $page to link to ../../../ui/page.rs" >&2
            exit 1
        fi
    done
    node --test --test-concurrency=2 tools/parity.test.mjs tools/measurements.test.mjs

    # Run the preview CLI without overwriting a developer's dist/.
    mkdir -p "$work/site/cloudflare" "$work/site/ui"
    cp cloudflare/{build.mjs,worker.mjs,race.png} "$work/site/cloudflare/"
    cp ui/page.rs "$work/site/ui/"
    cp samples.csv "$work/site/"
    node "$work/site/cloudflare/build.mjs" --preview
    cmp samples.csv "$work/site/dist/assets/samples.csv"
    cmp cloudflare/worker.mjs "$work/site/dist/worker.mjs"
}

check_native() {
    if [[ $(uname -s) != Linux ]]; then
        echo 'Native checks need Linux with x86-64-v3 execution support.' >&2
        exit 1
    fi
    local target=${CARGO_BUILD_TARGET:-x86_64-unknown-linux-gnu}
    local cxx=${CXX:-g++}
    case "$target" in
        x86_64-unknown-linux-gnu|x86_64-unknown-linux-musl) ;;
        *) echo "Expected an x86-64 Linux target, got $target" >&2; exit 2 ;;
    esac
    export CARGO_TARGET_DIR="$work/target" CARGO_NET_OFFLINE=true RUSTUP_AUTO_INSTALL=0
    export RUST_TEST_THREADS=2
    unset CARGO_ENCODED_RUSTFLAGS
    export RUSTFLAGS='-C target-cpu=x86-64-v3'
    if [[ -n ${CC:-} ]]; then RUSTFLAGS+=" -C linker=$CC"; fi
    rustc --version
    (
        cd "$sudoku/rust"
        cargo test --target "$target" --locked --offline -j 2
        RUSTFLAGS="$RUSTFLAGS -C panic=abort -C strip=symbols" \
            cargo build --target "$target" --release --locked --offline -j 2
    )
    cp "$CARGO_TARGET_DIR/$target/release/server" "$work/rust-server"
    rustc --edition 2024 --target "$target" -C linker="${CC:-cc}" -C target-cpu=x86-64-v3 \
        -C opt-level=3 -C lto=thin -C codegen-units=1 -C panic=abort -C strip=symbols \
        solvers/tlv/rust/main.rs -o "$work/rust-tlv"

    "$cxx" --version
    local flags=(-std=c++23 -O3 -march=x86-64-v3 -Wall -Wextra -Werror -pthread)
    "$cxx" "${flags[@]}" solvers/cpp/server.cpp -o "$work/cpp-server"
    "$cxx" "${flags[@]}" solvers/tlv/cpp/server.cpp -o "$work/cpp-tlv"

    export GOENV=off GOTOOLCHAIN=local GOWORK=off GOPROXY=off GOSUMDB=off GOFLAGS=''
    export GOCACHE="$work/go-cache" GOPATH="$work/go" XDG_CONFIG_HOME="$work/config"
    export CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOAMD64=v3 GOMAXPROCS=2
    go version
    local go_flags=(-p 2 -mod=readonly -buildvcs=false -trimpath -ldflags='-s -w')
    (cd solvers/go && go build "${go_flags[@]}" -o "$work/go-server" .)
    (cd solvers/tlv/go && go build "${go_flags[@]}" -o "$work/go-tlv" .)

    # A network-disabled container already owns an isolated loopback.
    if [[ -f /.dockerenv || -f /run/.containerenv ]] &&
        python3 -c 'import socket, sys; sys.exit([name for _, name in socket.if_nameindex()] != ["lo"])'; then
        python3 tools/test-native.py "$work"
    else
        # The inner shell receives the temporary path as its first argument.
        # shellcheck disable=SC2016
        unshare --user --map-root-user --net sh -ec '
            ip link set lo up
            exec python3 tools/test-native.py "$1"
        ' sh "$work"
    fi
}

if [[ $mode != native ]]; then (check_source); fi
if [[ $mode != source ]]; then check_native; fi
