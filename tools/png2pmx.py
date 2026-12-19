#!/usr/bin/env python3

import argparse
import struct
import sys
from PIL import Image

MAGIC = b"PMX1"
HEADER_FORMAT = "<4sHHBBBB36s"
COLS = 16
ROWS = 16
FLAGS = 0
NAME_FIELD_LEN = 36
MAX_NAME_BYTES = 35


def truncate_utf8(raw, max_bytes):
    if len(raw) <= max_bytes:
        return raw
    end = max_bytes
    while end > 0 and (raw[end] & 0xC0) == 0x80:
        end -= 1
    return raw[:end]


def image_to_frame_bytes(image_path):
    with Image.open(image_path) as img:
        rgb = img.convert("RGB")
        if rgb.size != (COLS, ROWS):
            rgb = rgb.resize((COLS, ROWS), Image.Resampling.LANCZOS)
        raw = rgb.tobytes()
        expected = COLS * ROWS * 3
        if len(raw) != expected:
            raise ValueError(f"{image_path}: expected {expected} RGB bytes, got {len(raw)}")
        return raw


def build_pmx(entry_id, name, timing, image_paths):
    if not (1 <= entry_id <= 0xFFFF):
        raise ValueError(f"id must be between 1 and 65535, got {entry_id}")
    if not (10 <= timing <= 0xFFFF):
        raise ValueError(f"timing must be between 10 and 65535 ms, got {timing}")
    if not (1 <= len(image_paths) <= 255):
        raise ValueError(f"must provide between 1 and 255 images, got {len(image_paths)}")
    if not name.strip():
        raise ValueError("name must be non-empty")

    name_bytes = truncate_utf8(name.encode("utf-8"), MAX_NAME_BYTES)
    name_field = name_bytes.ljust(NAME_FIELD_LEN, b"\x00")
    header = struct.pack(
        HEADER_FORMAT,
        MAGIC,
        entry_id,
        timing,
        len(image_paths),
        COLS,
        ROWS,
        FLAGS,
        name_field,
    )

    payload = bytearray()
    for path in image_paths:
        payload.extend(image_to_frame_bytes(path))

    return header + bytes(payload)


def main():
    parser = argparse.ArgumentParser(description="Convert PNG/image frames into a PMX1 binary file.")
    parser.add_argument("--id", type=int, required=True, help="Gallery ID (1-65535)")
    parser.add_argument("--name", type=str, required=True, help="Animation name (UTF-8, max 35 bytes)")
    parser.add_argument("--timing", type=int, default=500, help="Frame duration in ms (default: 500, min: 10)")
    parser.add_argument("-o", "--output", type=str, default=None, help="Output filename (default: <id>)")
    parser.add_argument("images", nargs="+", help="Input image files (1-255 frames)")
    args = parser.parse_args()

    try:
        data = build_pmx(args.id, args.name, args.timing, args.images)
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    output_path = args.output if args.output is not None else str(args.id)
    with open(output_path, "wb") as f:
        f.write(data)

    print(
        f"Created PMX1 file '{output_path}' "
        f"(id={args.id}, name={args.name!r}, frames={len(args.images)}, "
        f"timing={args.timing}ms, {len(data)} bytes)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
