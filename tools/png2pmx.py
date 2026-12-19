#!/usr/bin/env python3

import argparse
import struct
import sys
from PIL import Image, ImageSequence

MAGIC = b"PMX1"
HEADER_FORMAT = "<4sHHBBBB36s"
COLS = 16
ROWS = 16
FLAGS = 0
NAME_FIELD_LEN = 36
MAX_NAME_BYTES = 35
MAX_FRAMES = 255


def truncate_utf8(raw, max_bytes):
    if len(raw) <= max_bytes:
        return raw
    end = max_bytes
    while end > 0 and (raw[end] & 0xC0) == 0x80:
        end -= 1
    return raw[:end]


def pick_resampling(width, height, sampling="auto"):
    if sampling == "nearest":
        return Image.Resampling.NEAREST
    if sampling == "smooth":
        return Image.Resampling.LANCZOS
    if width <= COLS and height <= ROWS:
        return Image.Resampling.NEAREST
    return Image.Resampling.LANCZOS


def frame_to_rgb_bytes(img, fit="contain", sampling="auto"):
    rgba = img.convert("RGBA")
    src_w, src_h = rgba.size
    if src_w <= 0 or src_h <= 0:
        raise ValueError(f"invalid image dimensions: {src_w}x{src_h}")

    resampling = pick_resampling(src_w, src_h, sampling)
    scale = (
        max(COLS / src_w, ROWS / src_h)
        if fit == "cover"
        else min(COLS / src_w, ROWS / src_h)
    )
    draw_w = max(1, round(src_w * scale))
    draw_h = max(1, round(src_h * scale))

    resized = rgba if (draw_w == src_w and draw_h == src_h) else rgba.resize((draw_w, draw_h), resampling)

    canvas = Image.new("RGBA", (COLS, ROWS), (0, 0, 0, 255))
    offset_x = (COLS - draw_w) // 2
    offset_y = (ROWS - draw_h) // 2
    if offset_x < 0 or offset_y < 0:
        crop_left = max(0, -offset_x)
        crop_top = max(0, -offset_y)
        resized = resized.crop((
            crop_left,
            crop_top,
            crop_left + min(COLS, draw_w),
            crop_top + min(ROWS, draw_h),
        ))
        offset_x = max(0, offset_x)
        offset_y = max(0, offset_y)
    canvas.alpha_composite(resized, (offset_x, offset_y))

    raw = canvas.convert("RGB").tobytes()
    expected = COLS * ROWS * 3
    if len(raw) != expected:
        raise ValueError(f"expected {expected} RGB bytes, got {len(raw)}")
    return raw


def load_frames(image_paths, fit="contain", sampling="auto", max_frames=MAX_FRAMES):
    limit = max(1, min(MAX_FRAMES, int(max_frames)))
    raw_frames = []
    durations = []

    for path in image_paths:
        with Image.open(path) as img:
            for frame in ImageSequence.Iterator(img):
                raw_frames.append(frame_to_rgb_bytes(frame, fit=fit, sampling=sampling))
                duration = frame.info.get("duration", img.info.get("duration"))
                if isinstance(duration, (int, float)) and duration > 0:
                    durations.append(float(duration))

    if not raw_frames:
        raise ValueError("no frames found in input files")

    total = len(raw_frames)
    if total > limit:
        sampled = [raw_frames[(i * total) // limit] for i in range(limit)]
        scale = total / limit
    else:
        sampled = raw_frames
        scale = 1.0

    avg_duration = (sum(durations) / len(durations)) if durations else None
    return sampled, avg_duration, scale, total


def build_pmx(entry_id, name, timing, image_paths, fit="contain", sampling="auto", max_frames=MAX_FRAMES):
    if not (1 <= entry_id <= 0xFFFF):
        raise ValueError(f"id must be between 1 and 65535, got {entry_id}")
    if not name.strip():
        raise ValueError("name must be non-empty")

    frames, avg_duration, scale, total_frames = load_frames(
        image_paths, fit=fit, sampling=sampling, max_frames=max_frames
    )

    if timing is None:
        detected = round(avg_duration * scale) if avg_duration is not None else 500
        resolved_timing = max(10, min(0xFFFF, detected))
    else:
        resolved_timing = int(timing)
        if not (10 <= resolved_timing <= 0xFFFF):
            raise ValueError(f"timing must be between 10 and 65535 ms, got {resolved_timing}")

    name_bytes = truncate_utf8(name.encode("utf-8"), MAX_NAME_BYTES)
    name_field = name_bytes.ljust(NAME_FIELD_LEN, b"\x00")
    header = struct.pack(
        HEADER_FORMAT,
        MAGIC,
        entry_id,
        resolved_timing,
        len(frames),
        COLS,
        ROWS,
        FLAGS,
        name_field,
    )

    payload = b"".join(frames)
    return header + payload, {
        "frames": len(frames),
        "total_frames": total_frames,
        "timing": resolved_timing,
    }


def main():
    parser = argparse.ArgumentParser(
        description="Convert PNG/image sequences or animated GIFs into a PMX1 binary file."
    )
    parser.add_argument("--id", type=int, required=True, help="Gallery ID (1-65535)")
    parser.add_argument("--name", type=str, required=True, help="Animation name (UTF-8, max 35 bytes)")
    parser.add_argument(
        "--timing",
        type=int,
        default=None,
        help="Frame duration in ms (10-65535; auto-detected from GIF or defaults to 500)",
    )
    parser.add_argument(
        "--fit",
        choices=("contain", "cover"),
        default="contain",
        help="Aspect fit mode: contain (letterbox) or cover (center-crop fill)",
    )
    parser.add_argument(
        "--sampling",
        choices=("auto", "nearest", "smooth"),
        default="auto",
        help="Resampling filter: auto (nearest for <=16x16), nearest, or smooth",
    )
    parser.add_argument(
        "--max-frames",
        type=int,
        default=MAX_FRAMES,
        help=f"Maximum number of frames to emit via even sampling (1-{MAX_FRAMES})",
    )
    parser.add_argument("-o", "--output", type=str, default=None, help="Output filename (default: <id>)")
    parser.add_argument("images", nargs="+", help="Input image or animated GIF file(s)")
    args = parser.parse_args()

    try:
        data, meta = build_pmx(
            args.id,
            args.name,
            args.timing,
            args.images,
            fit=args.fit,
            sampling=args.sampling,
            max_frames=args.max_frames,
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    output_path = args.output if args.output is not None else str(args.id)
    with open(output_path, "wb") as f:
        f.write(data)

    sampled_note = (
        f" (sampled from {meta['total_frames']})" if meta["total_frames"] > meta["frames"] else ""
    )
    print(
        f"Created PMX1 file '{output_path}' "
        f"(id={args.id}, name={args.name!r}, frames={meta['frames']}{sampled_note}, "
        f"timing={meta['timing']}ms, {len(data)} bytes)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
