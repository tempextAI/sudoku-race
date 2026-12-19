#!/bin/bash
# Resumes ./bootstrap.sh at stage 3, for Rosetta for Linux. Stages 0 to 2 must have finished.
# Each compiler is patched after it is linked: Rosetta's loader faults on the program header
# table that Rattle's linker moves to the end of the file. See rosetta_phdrs.py.
set -euo pipefail

here=$(dirname "$(realpath "$0")")
cd "$here/../../.."
# shellcheck source=../../../bootstrap/steps.sh
source bootstrap/steps.sh
export ANTT_CACHE_DIR=$PWD/build/stage1/antt-cache

patch_phdrs() {
	python3 "$here/rosetta_phdrs.py" "$1"
}

[ -x build/stage2/rattle ] || {
	echo "error: build/stage2/rattle is missing; run ./bootstrap.sh first" >&2
	exit 1
}
for stage in 3 4 5; do
	if [[ -e build/stage$stage ]]; then
		echo "error: preserve or move build/stage$stage before resuming" >&2
		exit 1
	fi
done
# Preserve the original stage 2 compiler for retries.
mkdir -p build/stage{3..5}
install build/stage2/rattle build/stage2/rattle-rosetta
patch_phdrs build/stage2/rattle-rosetta

echo "Stage 3"
optimize build/stage2/rattle-rosetta build/stage3
link build/stage2/rattle-rosetta build/stage3 rattle --image "$image"
patch_phdrs build/stage3/rattle

for stage in 4 5; do
	echo "Stage $stage"
	optimize build/stage$((stage - 1))/rattle build/stage$stage -O3 --profile compiler/cli/rattle/profile.txt
	link build/stage$((stage - 1))/rattle build/stage$stage rattle --image "$image"
	patch_phdrs build/stage$stage/rattle
done

diff --recursive --brief build/stage4 build/stage5
install build/stage5/rattle build/rattle
echo "Stages 4 and 5 are equal. The compiler is build/rattle, and no theorem covers it."
sha256sum build/rattle
