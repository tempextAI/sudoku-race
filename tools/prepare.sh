#!/usr/bin/env bash
# Construct a separate upstream workspace from the pinned revision and tracked example.
set -euo pipefail
cd "$(dirname "$0")/.."
pin=$(<RATTLE_REVISION)
[[ $pin =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid RATTLE_REVISION' >&2; exit 2; }
workspace=$PWD/.build/upstream
example=rattle/examples/sudoku
if [[ -e $workspace || -L $workspace ]]; then
    echo "Workspace exists: $workspace. Preserve it and use a fresh checkout." >&2
    exit 1
fi
mkdir -p .build
git init --quiet "$workspace"
git -C "$workspace" remote add origin https://github.com/anthropics/rattle.git
git -C "$workspace" fetch --depth=1 origin "$pin"
git -C "$workspace" checkout --quiet --detach "$pin"
[[ $(git -C "$workspace" rev-parse HEAD) == "$pin" ]]
[[ ! -e $workspace/$example && ! -L $workspace/$example ]]
git ls-files -z -- "$example" | git checkout-index -z --stdin --prefix="$workspace/"
cd "$workspace"
[[ -x rattle/bootstrap.sh ]]
for page in "$example/rust/server/src/page.rs" "$example/rattle/server/src/page.rt"; do
    [[ -L $page && $(readlink "$page") == ../../../ui/page.rs && -f $page ]]
done
printf 'Prepared %s at %s\n' "$PWD/rattle" "$pin"
