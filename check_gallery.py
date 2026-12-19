#!/usr/bin/env python3

import json
import os
import re
import sys

DATA_DIR = "sd/gallery"
FRAME_SIZE = 256
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def validate_entry(fn):
    errors = []
    path = os.path.join(DATA_DIR, fn)

    if fn.startswith("."):
        return [f"{fn}: hidden file is not allowed in {DATA_DIR}"]
    if os.path.isdir(path):
        return [f"{fn}: subdirectory is not allowed in {DATA_DIR}"]
    if not fn.isdigit():
        return [f"{fn}: filename must be numeric"]

    expected_id = int(fn)

    try:
        with open(path, "r", encoding="utf-8") as f:
            content = json.load(f)
    except Exception as exc:
        return [f"{fn}: invalid JSON ({exc})"]

    if not isinstance(content, dict):
        return [f"{fn}: root JSON value must be an object"]

    entry_id = content.get("id")
    if isinstance(entry_id, bool) or not isinstance(entry_id, int) or entry_id != expected_id:
        errors.append(f"{fn}: 'id' must be integer {expected_id}, got {entry_id!r}")

    name = content.get("name")
    if not isinstance(name, str) or not name.strip():
        errors.append(f"{fn}: 'name' must be a non-empty string")

    timing_raw = content.get("timing")
    timing_ok = False
    if not isinstance(timing_raw, bool) and isinstance(timing_raw, (int, str)):
        try:
            timing_val = int(timing_raw)
            timing_ok = timing_val > 0
        except ValueError:
            timing_ok = False
    if not timing_ok:
        errors.append(f"{fn}: 'timing' must be a positive integer (or numeric string), got {timing_raw!r}")

    data = content.get("data")
    if not isinstance(data, list) or len(data) == 0:
        errors.append(f"{fn}: 'data' must be a non-empty list of frames")
        return errors

    frame_amount = content.get("frame_amount")
    if isinstance(frame_amount, bool) or not isinstance(frame_amount, int) or frame_amount != len(data):
        errors.append(
            f"{fn}: 'frame_amount' ({frame_amount!r}) does not match len(data) ({len(data)})"
        )

    for frame_idx, frame in enumerate(data):
        if not isinstance(frame, list) or len(frame) != FRAME_SIZE:
            actual_len = len(frame) if isinstance(frame, list) else type(frame).__name__
            errors.append(f"{fn}: frame {frame_idx} must have {FRAME_SIZE} pixels, got {actual_len}")
            continue
        for px_idx, color in enumerate(frame):
            if not isinstance(color, str) or not HEX_COLOR_RE.match(color):
                errors.append(
                    f"{fn}: frame {frame_idx} pixel {px_idx} has invalid color {color!r}"
                )

    return errors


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
        errors = validate_entry(fn)
        if errors:
            print(f"FAIL {fn}")
            for err in errors:
                print(f"  - {err}")
            all_errors.extend(errors)
        else:
            with open(os.path.join(DATA_DIR, fn), "r", encoding="utf-8") as f:
                content = json.load(f)
            print(
                f"OK   {fn}: {content['name']!r} "
                f"({content['frame_amount']} frame(s), timing={content['timing']}ms)"
            )

    if all_errors:
        print(f"\nGallery check failed with {len(all_errors)} error(s).", file=sys.stderr)
        return 1

    print(f"\nGallery check passed ({len(files)} file(s)).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
