#!/usr/bin/env python3

import argparse
import json
import os
import re
import struct
import sys
import tempfile

MAGIC = b"PMX1"
HEADER_FORMAT = "<4sHHBBBB36s"
COLS = 16
ROWS = 16
PIXEL_COUNT = COLS * ROWS
FLAGS = 0
NAME_FIELD_LEN = 36
MAX_NAME_BYTES = 35
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def truncate_utf8(raw, max_bytes):
    if len(raw) <= max_bytes:
        return raw
    end = max_bytes
    while end > 0 and (raw[end] & 0xC0) == 0x80:
        end -= 1
    return raw[:end]


def convert_json_to_pmx(raw_bytes, filename):
    try:
        doc = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"invalid JSON ({exc})") from exc

    if not isinstance(doc, dict):
        raise ValueError("root JSON value must be an object")

    raw_id = doc.get("id")
    if raw_id is None and filename.isdigit():
        entry_id = int(filename)
    elif isinstance(raw_id, bool) or not isinstance(raw_id, int):
        raise ValueError(f"'id' must be an integer, got {raw_id!r}")
    else:
        entry_id = raw_id

    if not (1 <= entry_id <= 0xFFFF):
        raise ValueError(f"'id' must be between 1 and 65535, got {entry_id}")

    name = doc.get("name")
    if not isinstance(name, str) or not name.strip():
        raise ValueError("'name' must be a non-empty string")

    raw_timing = doc.get("timing")
    if isinstance(raw_timing, bool) or not isinstance(raw_timing, (int, str)):
        raise ValueError(f"'timing' must be an integer or numeric string, got {raw_timing!r}")
    try:
        timing = int(raw_timing)
    except ValueError as exc:
        raise ValueError(f"'timing' must be numeric, got {raw_timing!r}") from exc

    warning = None
    if 1 <= timing < 10:
        warning = f"timing clamped from {timing}ms to 10ms"
        timing = 10
    if not (10 <= timing <= 0xFFFF):
        raise ValueError(f"'timing' must be between 10 and 65535 ms, got {timing}")

    frames = doc.get("data")
    if not isinstance(frames, list) or not (1 <= len(frames) <= 255):
        raise ValueError("'data' must be a list of 1 to 255 frames")

    payload = bytearray()
    for frame_idx, frame in enumerate(frames):
        if not isinstance(frame, list) or len(frame) != PIXEL_COUNT:
            actual = len(frame) if isinstance(frame, list) else type(frame).__name__
            raise ValueError(f"frame {frame_idx} must have {PIXEL_COUNT} pixels, got {actual}")
        for px_idx, color in enumerate(frame):
            if not isinstance(color, str) or not HEX_COLOR_RE.match(color):
                raise ValueError(f"frame {frame_idx} pixel {px_idx} has invalid color {color!r}")
            payload.extend(bytes.fromhex(color[1:]))

    name_bytes = truncate_utf8(name.encode("utf-8"), MAX_NAME_BYTES)
    name_field = name_bytes.ljust(NAME_FIELD_LEN, b"\x00")
    header = struct.pack(
        HEADER_FORMAT,
        MAGIC,
        entry_id,
        timing,
        len(frames),
        COLS,
        ROWS,
        FLAGS,
        name_field,
    )

    return header + bytes(payload), len(frames), warning


def collect_inputs(paths):
    items = []
    errors = 0
    for path in paths:
        if not os.path.exists(path):
            print(f"ERROR {path}: does not exist", file=sys.stderr)
            errors += 1
            continue
        if os.path.isdir(path):
            for name in sorted(os.listdir(path)):
                if name.startswith("."):
                    continue
                full_path = os.path.join(path, name)
                if os.path.isdir(full_path):
                    continue
                items.append(full_path)
        else:
            items.append(path)
    return items, errors


def write_atomic(target_path, data):
    target_dir = os.path.dirname(os.path.abspath(target_path))
    fd, tmp_path = tempfile.mkstemp(prefix=".pmx_tmp_", dir=target_dir)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp_path, target_path)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise


def main():
    parser = argparse.ArgumentParser(
        description="Convert legacy JSON gallery files (or a whole gallery directory) to PMX1 binary format."
    )
    parser.add_argument(
        "paths",
        nargs="+",
        help="Input JSON gallery file(s) and/or directory path(s)",
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "-o",
        "--output",
        help="Output file (for a single input file) or output directory",
    )
    mode.add_argument(
        "--in-place",
        action="store_true",
        help="Replace converted files atomically in place",
    )
    mode.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and report conversions without writing any files",
    )
    args = parser.parse_args()

    files, errors = collect_inputs(args.paths)
    if not files:
        if errors == 0:
            print("No input files found.", file=sys.stderr)
            return 1
        return 1

    single_file_output = (
        args.output is not None
        and len(args.paths) == 1
        and os.path.isfile(args.paths[0])
        and not os.path.isdir(args.output)
    )

    if args.output is not None and not single_file_output:
        os.makedirs(args.output, exist_ok=True)

    for src in files:
        try:
            with open(src, "rb") as f:
                raw = f.read()

            if raw.startswith(MAGIC):
                print(f"SKIP {src} (already PMX1)")
                continue

            pmx_data, frame_count, warning = convert_json_to_pmx(raw, os.path.basename(src))
            if warning:
                print(f"WARN {src}: {warning}", file=sys.stderr)

            if args.dry_run:
                print(
                    f"DRY  {src} ({frame_count} frame(s), {len(raw)}B -> {len(pmx_data)}B)"
                )
                continue

            if args.in_place:
                dst = src
            elif single_file_output:
                dst = args.output
            else:
                dst = os.path.join(args.output, os.path.basename(src))

            write_atomic(dst, pmx_data)
            print(f"OK   {src} -> {dst} ({frame_count} frame(s), {len(raw)}B -> {len(pmx_data)}B)")
        except Exception as exc:
            print(f"FAIL {src}: {exc}", file=sys.stderr)
            errors += 1

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
