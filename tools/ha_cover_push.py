#!/usr/bin/env python3
"""Fetch a cover image (e.g. from Home Assistant / Music Assistant),
scale it to 16x16 RGB, and push it to the Pixelmatrix RAM-only /live endpoint.

Uses only the Python standard library and Pillow (pre-installed in Home Assistant OS).
"""

import argparse
import io
import sys
import urllib.error
import urllib.parse
import urllib.request
from PIL import Image, ImageEnhance

COLS = 16
ROWS = 16
EXPECTED_BYTES = COLS * ROWS * 3


def resolve_picture_source(picture, ha_url):
    raw = str(picture or "").strip()
    if not raw:
        raise ValueError("picture must be non-empty")
    if raw.startswith("http://") or raw.startswith("https://"):
        return raw
    if raw.startswith("/"):
        return urllib.parse.urljoin(ha_url.rstrip("/") + "/", raw.lstrip("/"))
    return raw


def fetch_picture_bytes(source, ha_token=None, timeout=8.0):
    if source.startswith("http://") or source.startswith("https://"):
        headers = {}
        if ha_token:
            headers["Authorization"] = f"Bearer {ha_token}"
        req = urllib.request.Request(source, headers=headers)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    with open(source, "rb") as f:
        return f.read()


def image_bytes_to_rgb16(raw_bytes, saturation=1.25, contrast=1.1):
    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgba = img.convert("RGBA")
        width, height = rgba.size
        if width <= 0 or height <= 0:
            raise ValueError(f"invalid image dimensions: {width}x{height}")

        # Composite transparency onto black (LED off).
        bg = Image.new("RGBA", (width, height), (0, 0, 0, 255))
        bg.alpha_composite(rgba)
        rgb = bg.convert("RGB")

        # Center-crop to square so non-square covers never distort.
        side = min(width, height)
        left = (width - side) // 2
        top = (height - side) // 2
        if width != height:
            rgb = rgb.crop((left, top, left + side, top + side))

        if rgb.size != (COLS, ROWS):
            rgb = rgb.resize((COLS, ROWS), Image.Resampling.LANCZOS)

        if saturation != 1.0:
            rgb = ImageEnhance.Color(rgb).enhance(saturation)
        if contrast != 1.0:
            rgb = ImageEnhance.Contrast(rgb).enhance(contrast)

        payload = rgb.tobytes()
        if len(payload) != EXPECTED_BYTES:
            raise ValueError(f"expected {EXPECTED_BYTES} RGB bytes, got {len(payload)}")
        return payload


def post_live_frame(matrix_url, rgb_bytes, ttl=0, timeout=8.0):
    base = matrix_url.rstrip("/")
    url = f"{base}/live"
    if ttl and ttl > 0:
        url = f"{url}?ttl={int(ttl)}"
    req = urllib.request.Request(
        url,
        data=rgb_bytes,
        method="POST",
        headers={"Content-Type": "application/octet-stream"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def post_live_stop(matrix_url, timeout=8.0):
    base = matrix_url.rstrip("/")
    req = urllib.request.Request(f"{base}/live/stop", data=b"", method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def main():
    parser = argparse.ArgumentParser(
        description="Push a Music Assistant / Home Assistant cover image to Pixelmatrix /live."
    )
    parser.add_argument(
        "--matrix",
        required=True,
        help="Pixelmatrix base URL (e.g. http://192.168.1.41)",
    )
    parser.add_argument(
        "--picture",
        default=None,
        help="Relative HA /api/... path, full http(s):// URL, or local image file path",
    )
    parser.add_argument(
        "--ha-url",
        default="http://127.0.0.1:8123",
        help="Home Assistant base URL for relative entity_picture paths (default: http://127.0.0.1:8123)",
    )
    parser.add_argument(
        "--ha-token",
        default=None,
        help="Optional Home Assistant long-lived access token (if required)",
    )
    parser.add_argument(
        "--saturation",
        type=float,
        default=1.25,
        help="Color saturation factor for LED visibility (default: 1.25)",
    )
    parser.add_argument(
        "--contrast",
        type=float,
        default=1.1,
        help="Contrast factor for LED visibility (default: 1.1)",
    )
    parser.add_argument(
        "--ttl",
        type=int,
        default=0,
        help="Optional live timeout in seconds (0 = until /live/stop, max: 86400)",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=8.0,
        help="HTTP timeout in seconds (default: 8.0)",
    )
    parser.add_argument(
        "--stop",
        action="store_true",
        help="Exit live mode (POST /live/stop) and resume the gallery animation",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Decode and scale the cover image without sending it to the matrix",
    )
    args = parser.parse_args()

    if args.ttl < 0 or args.ttl > 86400:
        print("ERROR: --ttl must be between 0 and 86400 seconds", file=sys.stderr)
        return 1

    try:
        if args.stop:
            if args.dry_run:
                print(f"[dry-run] Would POST {args.matrix.rstrip('/')}/live/stop")
                return 0
            reply = post_live_stop(args.matrix, timeout=args.timeout)
            print(reply)
            return 0

        if not args.picture:
            print("ERROR: --picture is required unless --stop is passed", file=sys.stderr)
            return 1

        source = resolve_picture_source(args.picture, args.ha_url)
        raw_bytes = fetch_picture_bytes(source, ha_token=args.ha_token, timeout=args.timeout)
        rgb_bytes = image_bytes_to_rgb16(
            raw_bytes,
            saturation=args.saturation,
            contrast=args.contrast,
        )

        if args.dry_run:
            print(f"[dry-run] Prepared {len(rgb_bytes)} RGB bytes from {source}")
            return 0

        reply = post_live_frame(args.matrix, rgb_bytes, ttl=args.ttl, timeout=args.timeout)
        print(reply)
        return 0
    except urllib.error.HTTPError as exc:
        print(f"ERROR: HTTP {exc.code} ({exc.reason})", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
