#!/usr/bin/env bash
# Validates CHANGELOG.md and prints a release section for GitHub release notes.
#   ./tools/check-changelog.sh          verify Unreleased, published releases and local v* tags
#   ./tools/check-changelog.sh v1.0.0   verify and print the section for v1.0.0
set -euo pipefail
cd "$(dirname "$0")/.."

file=CHANGELOG.md
[[ -s $file ]] || { echo "Missing or empty $file" >&2; exit 1; }

extract_section() {
    local tag=$1
    local bare=${tag#v}
    awk -v tag="$tag" -v bare="$bare" '
        /^## \[/ {
            if (in_sec) {
                in_sec = 0
            } else {
                rest = substr($0, 5)
                end = index(rest, "]")
                if (end > 1) {
                    ver = substr(rest, 1, end - 1)
                    date = substr(rest, end + 1)
                    if ((ver == tag || ver == bare || ver == "v" bare) &&
                        date ~ /^ - [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/) {
                        found = 1
                        in_sec = 1
                        next
                    }
                }
            }
        }
        in_sec && /^## / { in_sec = 0 }
        in_sec && /^\[[^]]+\]: / { in_sec = 0 }
        in_sec { print }
        END { if (!found) exit 2 }
    ' "$file"
}

check_tag() {
    local tag=$1
    local body
    if ! body=$(extract_section "$tag"); then
        echo "Missing CHANGELOG.md section for $tag (expected '## [$tag] - YYYY-MM-DD')" >&2
        exit 1
    fi
    if ! grep -q '[^[:space:]]' <<< "$body"; then
        echo "Empty CHANGELOG.md section for $tag" >&2
        exit 1
    fi
    printf '%s\n' "$body"
}

if [[ $# -gt 1 ]]; then
    echo "usage: $0 [tag]" >&2
    exit 2
fi

if [[ $# -eq 1 ]]; then
    check_tag "$1"
    exit 0
fi

grep -q '^## \[Unreleased\]$' "$file" || {
    echo "Missing '## [Unreleased]' section in $file" >&2
    exit 1
}

grep -qE '^## \[v?[0-9]+\.[0-9]+\.[0-9]+([+-][0-9A-Za-z.-]+)?\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$' "$file" || {
    echo "Missing dated release heading in $file (expected '## [vX.Y.Z] - YYYY-MM-DD')" >&2
    exit 1
}

# A failed Git query must not look like a successful check of zero tags.
# Keep the published baseline covered even in a checkout with partial tags.
tags=$(git tag -l 'v*')
printf '%s\n' v1.0.0 v1.1.0 "$tags" | LC_ALL=C sort -u | while IFS= read -r tag; do
    [[ -n $tag ]] || continue
    check_tag "$tag" >/dev/null
    echo "CHANGELOG.md OK: $tag"
done
