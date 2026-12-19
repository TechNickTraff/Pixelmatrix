#!/usr/bin/env python3

import os
import struct
import sys

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "sd", "gallery")
MAGIC = b"PMX1"
HEADER_FORMAT = "<4sHHBBBB36s"
HEADER_SIZE = struct.calcsize(HEADER_FORMAT)
EXPECTED_COLS = 16
EXPECTED_ROWS = 16


def validate_entry(fn):
    errors = []
    path = os.path.join(DATA_DIR, fn)

    if fn.startswith("."):
        return [f"{fn}: hidden file is not allowed in {DATA_DIR}"], None
    if os.path.isdir(path):
        return [f"{fn}: subdirectory is not allowed in {DATA_DIR}"], None
    if not fn.isdigit():
        return [f"{fn}: filename must be numeric"], None

    expected_id = int(fn)

    with open(path, "rb") as f:
        raw = f.read()

    if len(raw) < HEADER_SIZE:
        return [f"{fn}: file too short ({len(raw)} bytes, need at least {HEADER_SIZE})"], None

    magic, entry_id, timing, frame_amount, cols, rows, flags, name_field = struct.unpack(
        HEADER_FORMAT, raw[:HEADER_SIZE]
    )

    if magic != MAGIC:
        errors.append(f"{fn}: invalid magic {magic!r}, expected {MAGIC!r}")
    if entry_id != expected_id:
        errors.append(f"{fn}: header id ({entry_id}) does not match filename ({expected_id})")
    if timing < 10:
        errors.append(f"{fn}: timing must be >= 10ms, got {timing}")
    if frame_amount < 1:
        errors.append(f"{fn}: frame_amount must be >= 1, got {frame_amount}")
    if cols != EXPECTED_COLS or rows != EXPECTED_ROWS:
        errors.append(
            f"{fn}: dimensions must be {EXPECTED_COLS}x{EXPECTED_ROWS}, got {cols}x{rows}"
        )
    if flags != 0:
        errors.append(f"{fn}: flags must be 0, got {flags}")

    if b"\x00" not in name_field:
        errors.append(f"{fn}: name field must be null-terminated")
        name = ""
    else:
        name_bytes = name_field.split(b"\x00", 1)[0]
        try:
            name = name_bytes.decode("utf-8")
        except UnicodeDecodeError as exc:
            errors.append(f"{fn}: name is not valid UTF-8 ({exc})")
            name = ""
        else:
            if not name.strip():
                errors.append(f"{fn}: name must be non-empty")

    expected_size = HEADER_SIZE + frame_amount * cols * rows * 3
    if len(raw) != expected_size:
        errors.append(
            f"{fn}: file size {len(raw)} bytes does not match expected {expected_size} bytes"
        )

    summary = (
        f"OK   {fn}: {name!r} ({frame_amount} frame(s), timing={timing}ms, {len(raw)}B)"
        if not errors
        else None
    )
    return errors, summary


def main():
    if not os.path.isdir(DATA_DIR):
        print(f"ERROR: directory '{DATA_DIR}' does not exist", file=sys.stderr)
        return 1

    files = sorted(os.listdir(DATA_DIR))
    if not files:
        print(f"ERROR: directory '{DATA_DIR}' must contain at least one gallery file", file=sys.stderr)
        return 1

    all_errors = []
    for fn in files:
        errors, summary = validate_entry(fn)
        if errors:
            print(f"FAIL {fn}")
            for err in errors:
                print(f"  - {err}")
            all_errors.extend(errors)
        else:
            print(summary)

    if all_errors:
        print(f"\nGallery check failed with {len(all_errors)} error(s).", file=sys.stderr)
        return 1

    print(f"\nGallery check passed ({len(files)} file(s)).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
