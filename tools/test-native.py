"""Live HTTP parity checks. check-local.sh supplies the binaries and private loopback."""

import json
import signal
import subprocess
import sys
import time
import unittest
from contextlib import closing, contextmanager
from http.client import HTTPConnection
from pathlib import Path


HARD = "800000000003600000070090200050007000000045700000100030001000068008500010090000400"
SOLUTION = "812753649943682175675491283154237896369845721287169534521974368438526917796318452"
BROKEN = "550070000600195000098000060800060003400803001700020006060000280000419005000080079"
# Swap rows across bands: every row and column still works, but the boxes do not.
BAD_BOXES = SOLUTION[27:36] + SOLUTION[9:27] + SOLUTION[:9] + SOLUTION[36:]


def prefix_checksum(frames):
    """FNV-1a over only the complete 32-byte frames preceding a malformed frame."""
    checksum = 2166136261
    for i in range(frames):
        header = bytes((i % 3 + 1, 1, 0, 28))
        payload = bytes((31 * i + 17 * j + 7) % 256 for j in range(28))
        for byte in header + payload:
            checksum = ((checksum ^ byte) * 16777619) & 0xFFFFFFFF
    return checksum


@contextmanager
def server(binary):
    proc = subprocess.Popen([str(binary)])
    try:
        yield proc
        if proc.poll() is not None:
            raise RuntimeError(f"{binary.name} exited during the test: {proc.returncode}")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


class NativeHTTP(unittest.TestCase):
    def get(self, port, path, status=200):
        with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as conn:
            conn.request("GET", path)
            response = conn.getresponse()
            self.assertEqual(response.status, status, path)
            self.assertEqual(response.getheader("Content-Type"), "application/json")
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            data = json.loads(response.read())
            self.assertIsInstance(data, dict)
            return data

    def info(self, proc, port):
        deadline = time.monotonic() + 10
        while True:
            if proc.poll() is not None:
                self.fail(f"{proc.args[0]} exited at startup: {proc.returncode}")
            try:
                return self.get(port, "/info")
            except ConnectionRefusedError:
                if time.monotonic() >= deadline:
                    self.fail(f"{proc.args[0]} did not listen on {port}")
                time.sleep(0.05)

    def compare(self, bench, base_port, cases, invalid):
        reference = {}
        for index, engine in enumerate(("rust", "cpp", "go"), 1):
            port = base_port + index
            identity = {"engine": engine}
            error = {"error": "bad_query"}
            if bench == "tlv":
                identity["bench"] = "tlv"
            elif engine == "rust":
                error = {"status": "error", "message": "Invalid request"}
            else:
                identity["lang"] = {"cpp": "C++23", "go": "Go"}[engine]

            with self.subTest(engine=engine), server(BIN / f"{engine}-{bench}") as proc:
                self.assertEqual(self.info(proc, port), identity)
                for path, expected in cases.items():
                    with self.subTest(path=path):
                        result = self.get(port, path)
                        self.assertEqual(result.pop("engine"), engine)
                        micros = result.pop("micros")
                        self.assertIs(type(micros), int)
                        self.assertGreaterEqual(micros, 0)
                        # Python otherwise treats JSON true and 1 as equal.
                        for field, value in expected.items():
                            self.assertIs(type(result[field]), type(value), field)
                        self.assertEqual(result, expected)
                        if path in reference:
                            self.assertEqual(result, reference[path])
                        else:
                            reference[path] = result
                for path in invalid:
                    with self.subTest(path=path):
                        self.assertEqual(self.get(port, path, 400), error)

    def test_sudoku(self):
        solved = {"status": "solved", "grid": SOLUTION, "checked": True, "n": 10}
        refused = {"status": "none", "checked": True, "n": 1}
        cases = {
            f"/solve?p={HARD}&n=10&b=0&c=1": solved,
            f"/solve?p={HARD.replace('0', '.')}": dict(solved, n=1),
            f"/solve?p={BROKEN}&n=1&b=0&c=1": refused,
            f"/solve?p={BROKEN}&c=0": dict(refused, checked=False),
            f"/solve?p={BAD_BOXES}&b=0&c=0": dict(refused, checked=False),
            f"/solve?p={BAD_BOXES}&b=1&c=1": refused,
            f"/solve?p={BAD_BOXES}&b=1&c=0": dict(solved, grid=BAD_BOXES, checked=False, n=1),
        }
        invalid = ["/solve?p=123", f"/solve?p={HARD}&c=2", f"/solve?p={HARD}&n=1001"]
        self.compare("server", 8080, cases, invalid)

    def test_tlv(self):
        # Packets include the bad frame; counts, offsets and hashes exclude it.
        controls = [
            ("clean", "ok", 1024, 32, 896, 1024, 958340138),
            ("dense", "ok", 2048, 256, 1024, 2048, 2976452880),
            ("fuzz_trunc", "truncated_payload", 160, 4, 112, 128, prefix_checksum(4)),
            ("fuzz_wrap", "frame_too_large", 96, 2, 56, 64, 3507429274),
            ("fuzz_tag", "bad_tag", 128, 3, 84, 96, prefix_checksum(3)),
        ]
        cases = {}
        for preset, code, size, frames, payload, offset, checksum in controls:
            cases[f"/parse?p={preset}&n=100"] = {
                "preset": preset, "status": "ok" if code == "ok" else "err",
                "err_code": code, "bytes": size, "frames": frames, "payload_bytes": payload,
                "offset": offset, "checksum": checksum, "n": 100,
            }
        invalid = ["/parse?p=missing", "/parse?p=dense&n=0", "/parse?p=dense&n=10001"]
        self.compare("tlv", 8090, cases, invalid)


def interrupted(signum, _frame):
    # unittest propagates KeyboardInterrupt rather than continuing with the next server.
    raise KeyboardInterrupt(f"received signal {signum}")


if __name__ == "__main__":
    BIN = Path(sys.argv.pop(1))
    for sig in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, interrupted)
    unittest.main(verbosity=2)
