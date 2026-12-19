#!/usr/bin/env python3
"""Moves an ELF64 program header table back into the first page, for Rosetta's loader.

Rattle's linker appends segments to the Rust image and moves the table to the end of the file.
Linux and QEMU load that; Rosetta for Linux faults at startup. This rewrites the table at offset
64, where the image's own table was, with the entries a static PIE needs:

  - always: every LOAD, DYNAMIC, TLS, and NOTE (antt reads its build id through it; without it
    each process stamps its files with a one-off id and refuses those of other processes);
  - while room is left, in this order: GNU_EH_FRAME, GNU_STACK.

The table at the end stays in the file, so a patched file can be patched again from it.

    rosetta_phdrs.py BINARY                    patches BINARY in place
    rosetta_phdrs.py BINARY OFFSET COUNT       the same, from the table at OFFSET (a patched file)
"""
import struct
import sys

PT_LOAD, PT_DYNAMIC, PT_NOTE, PT_PHDR, PT_TLS = 1, 2, 4, 6, 7
PT_GNU_EH_FRAME, PT_GNU_STACK = 0x6474E550, 0x6474E551
REQUIRED = {PT_LOAD, PT_DYNAMIC, PT_NOTE, PT_TLS}
OPTIONAL = [PT_GNU_EH_FRAME, PT_GNU_STACK]


def main(path, table_at=None, count=None):
    data = bytearray(open(path, "rb").read())
    if data[:4] != b"\x7fELF" or data[4] != 2 or data[5] != 1:
        sys.exit(f"{path}: not a little-endian ELF64 file")
    phoff, = struct.unpack_from("<Q", data, 0x20)
    shoff, = struct.unpack_from("<Q", data, 0x28)
    phentsize, phnum = struct.unpack_from("<HH", data, 0x36)
    shentsize, shnum = struct.unpack_from("<HH", data, 0x3A)
    if table_at is not None:
        phoff, phnum = table_at, count
    elif phoff == 64:
        sys.exit(f"{path}: table already at 64; give the old table's OFFSET and COUNT to patch again")
    entries = [bytes(data[phoff + i * phentsize: phoff + (i + 1) * phentsize]) for i in range(phnum)]

    def kind(entry):
        return struct.unpack_from("<I", entry, 0)[0]

    def holds_only_table(entry):
        offset, = struct.unpack_from("<Q", entry, 8)
        size, = struct.unpack_from("<Q", entry, 32)
        return kind(entry) == PT_LOAD and offset == phoff and size == phnum * phentsize

    first = min(
        struct.unpack_from("<Q", data, shoff + i * shentsize + 0x18)[0]
        for i in range(1, shnum)
        if struct.unpack_from("<Q", data, shoff + i * shentsize + 0x18)[0] > 0
    )
    room = (first - 64) // phentsize
    wanted = {e for e in entries if kind(e) in REQUIRED and not holds_only_table(e)}
    if len(wanted) > room:
        sys.exit(f"{path}: {len(wanted)} required entries, only {room} fit before offset {first:#x}")
    dropped = []
    for optional in OPTIONAL:
        for e in entries:
            if kind(e) == optional:
                if len(wanted) < room:
                    wanted.add(e)
                else:
                    dropped.append(hex(optional))
    kept = [e for e in entries if e in wanted]  # in the file's order, so LOADs stay ascending
    table = b"".join(kept)
    data[64: 64 + room * phentsize] = table + bytes(room * phentsize - len(table))
    struct.pack_into("<Q", data, 0x20, 64)
    struct.pack_into("<H", data, 0x38, len(kept))
    open(path, "wb").write(data)
    print(f"{path}: {phnum} entries at {phoff:#x} -> {len(kept)} at 0x40; dropped {dropped or 'none'}")


if __name__ == "__main__":
    if len(sys.argv) == 4:
        main(sys.argv[1], int(sys.argv[2], 0), int(sys.argv[3], 0))
    else:
        main(sys.argv[1])
