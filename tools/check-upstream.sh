#!/usr/bin/env bash
# 0 = matches main, 1 = review a changed revision, 2 = unavailable or malformed.
set -eu
cd "$(dirname "$0")/.."
pin=$(<RATTLE_REVISION)
[[ $pin =~ ^[0-9a-f]{40}$ ]] || exit 2
ref=$(git ls-remote --exit-code https://github.com/anthropics/rattle.git refs/heads/main) || exit 2
latest=${ref%%[[:space:]]*}
[[ $latest =~ ^[0-9a-f]{40}$ ]] || exit 2
printf 'Pinned Rattle: %s\nUpstream main: %s\n' "$pin" "$latest"
[[ $pin == "$latest" ]]
