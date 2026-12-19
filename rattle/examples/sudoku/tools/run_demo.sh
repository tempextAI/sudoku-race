#!/bin/bash
# Starts both Sudoku servers in the VM as systemd user services: Rattle on 8080, Rust on 8081.
# Lima forwards both ports, so the page opens on the Mac at http://localhost:8080.
#
#   run_demo.sh          (re)start both
#   run_demo.sh stop     stop both
set -euo pipefail

root=$(realpath "$(dirname "$0")/../../..")
rattle_server=$root/bazel-bin/examples/sudoku/rattle/server/server
rust_server=${OUT:-$HOME/sudoku-rust}/server

stop_servers() {
	for unit in sudoku-rattle sudoku-rust; do
		systemctl --user stop "$unit" 2>/dev/null || true
		systemctl --user reset-failed "$unit" 2>/dev/null || true
	done
}

case ${1:-start} in
stop)
	stop_servers
	exit 0
	;;
start) ;;
*)
	echo 'usage: run_demo.sh [start|stop]' >&2
	exit 2
	;;
esac

[ -x "$rattle_server" ] || {
	echo "error: build it first: bazel build //examples/sudoku/rattle/server" >&2
	exit 1
}
[ -x "$rust_server" ] || {
	echo "error: build it first: examples/sudoku/tools/build_rust.sh" >&2
	exit 1
}

stop_servers
trap stop_servers ERR
systemd-run --user --unit=sudoku-rattle "$rattle_server"
systemd-run --user --unit=sudoku-rust "$rust_server"
for unit in rattle rust; do
	port=8080
	if [[ $unit == rust ]]; then port=8081; fi
	curl --retry 4 --retry-connrefused --retry-delay 1 --max-time 3 -fsS "http://127.0.0.1:$port/info" |
		grep -Fq "\"engine\":\"$unit\""
	systemctl --user is-active --quiet "sudoku-$unit"
done
trap - ERR
echo "open http://localhost:8080"
