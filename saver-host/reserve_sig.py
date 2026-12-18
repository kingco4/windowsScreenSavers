"""Grow a thin Mach-O's code-signature area to a fixed, zero-filled size.

The website writes a complete ad-hoc bundle signature (Info.plist, sealed resources,
code page hashes) into this space for every download, so it never has to move or
resize anything in the binary itself.

usage: reserve_sig.py <in> <out> <size>
"""
import struct
import sys

LC_SEGMENT_64 = 0x19
LC_CODE_SIGNATURE = 0x1D


def main(src, dst, size):
    data = bytearray(open(src, 'rb').read())
    magic, _, _, _, ncmds, _, _, _ = struct.unpack_from('<IiiIIIII', data, 0)
    assert magic == 0xFEEDFACF, 'expected a thin 64-bit Mach-O'
    off = 32
    linkedit = sig = None
    for _ in range(ncmds):
        cmd, cmdsize = struct.unpack_from('<II', data, off)
        if cmd == LC_SEGMENT_64 and data[off + 8:off + 24].rstrip(b'\0') == b'__LINKEDIT':
            linkedit = off
        elif cmd == LC_CODE_SIGNATURE:
            sig = off
        off += cmdsize
    assert linkedit is not None and sig is not None, 'need __LINKEDIT and LC_CODE_SIGNATURE (link with -adhoc_codesign)'

    dataoff, _ = struct.unpack_from('<II', data, sig + 8)
    _, _, fileoff, _ = struct.unpack_from('<QQQQ', data, linkedit + 24)
    del data[dataoff:]
    data += bytes(size)
    struct.pack_into('<II', data, sig + 8, dataoff, size)
    filesize = dataoff + size - fileoff
    vmsize = (filesize + 0x3FFF) & ~0x3FFF
    struct.pack_into('<Q', data, linkedit + 32, vmsize)    # vmsize
    struct.pack_into('<Q', data, linkedit + 48, filesize)  # filesize
    open(dst, 'wb').write(data)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]))
