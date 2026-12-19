#!/usr/bin/env python3

import colorsys
import os
import struct
import sys

MAGIC = b"PMX1"
HEADER_FORMAT = "<4sHHBBBB36s"
COLS = 16
ROWS = 16
FLAGS = 0
NAME_FIELD_LEN = 36
MAX_NAME_BYTES = 35

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GALLERY_DIR = os.path.join(REPO_ROOT, "sd", "gallery")


def hex_to_rgb(color):
    c = color.lstrip("#")
    return bytes((int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)))


def sprite_to_frame(rows, palette):
    assert len(rows) == ROWS, f"Expected {ROWS} rows, got {len(rows)}"
    buf = bytearray()
    for y, row in enumerate(rows):
        assert len(row) == COLS, f"Row {y} expected {COLS} chars, got {len(row)}: {row!r}"
        for ch in row:
            assert ch in palette, f"Unknown palette key {ch!r} at row {y}"
            buf.extend(hex_to_rgb(palette[ch]))
    return bytes(buf)


def build_pmx(entry_id, name, timing, frames):
    assert 1 <= entry_id <= 0xFFFF
    assert 10 <= timing <= 0xFFFF
    assert 1 <= len(frames) <= 255
    name_bytes = name.encode("utf-8")[:MAX_NAME_BYTES]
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
    payload = b"".join(frames)
    assert len(payload) == len(frames) * COLS * ROWS * 3
    return header + payload


def make_herz():
    palette = {
        ".": "#000000",
        "d": "#990022",
        "r": "#ff1133",
        "b": "#ff2a4d",
        "p": "#ff88aa",
        "w": "#ffffff",
    }

    small = [
        "................",
        "................",
        "................",
        "....ddd..ddd....",
        "...drrrddrrrd...",
        "..drwrrrrrrrrd..",
        "..drprrrrrrrrd..",
        "..drrrrrrrrrrd..",
        "...drrrrrrrrd...",
        "....drrrrrrd....",
        ".....drrrrd.....",
        "......drrd......",
        ".......dd.......",
        "................",
        "................",
        "................",
    ]

    medium = [
        "................",
        "................",
        "...dddd..dddd...",
        "..drrrrddrrrrd..",
        ".drwprrrrrrrrbd.",
        ".drprrrrrrrrbbd.",
        ".drrrrrrrrrrrrd.",
        ".drrrrrrrrrrrrd.",
        "..drrrrrrrrrrd..",
        "...drrrrrrrrd...",
        "....drrrrrrd....",
        ".....drrrrd.....",
        "......drrd......",
        ".......dd.......",
        "................",
        "................",
    ]

    large = [
        "................",
        "..dddd....dddd..",
        ".dbbbbddddbbbbd.",
        "dbbwppbbbbbbbbbd",
        "dbbppbbbbbbbbbbd",
        "dbbbbbbbbbbbbbbd",
        "dbbbbbbbbbbbbbbd",
        "dbbbbbbbbbbbbbbd",
        ".dbbbbbbbbbbbbd.",
        "..dbbbbbbbbbbd..",
        "...dbbbbbbbbd...",
        "....dbbbbbbd....",
        ".....dbbbbd.....",
        "......dbbd......",
        ".......dd.......",
        "................",
    ]

    frames = [
        sprite_to_frame(small, palette),
        sprite_to_frame(medium, palette),
        sprite_to_frame(large, palette),
        sprite_to_frame(medium, palette),
    ]
    return build_pmx(4, "Herz", 250, frames)


def make_lagerfeuer():
    palette = {
        ".": "#000000",
        "b": "#663311",
        "k": "#44220a",
        "e": "#cc2200",
        "o": "#ff5500",
        "g": "#ff9900",
        "y": "#ffdd22",
        "w": "#ffffaa",
        "s": "#ffdd66",
    }

    frames_art = [
        [
            "................",
            "........s.......",
            "................",
            ".......o........",
            "......oo........",
            "......ogo..o....",
            ".....ogggooo....",
            ".....oggyggo....",
            "....oggyygggo...",
            "....oggywgggo...",
            "...oggywwygggo..",
            "...oeeoyyoeeoo..",
            "..bbbkeeeeekbbb.",
            ".bbbkbbekbbbkbk.",
            "..kk..kbbk..kk..",
            "................",
        ],
        [
            "......s.........",
            "................",
            "...........s....",
            "........o.......",
            ".......ooo......",
            "....o.ogggo.....",
            "....ooogggoo....",
            ".....oggyggo....",
            "....oggyygggo...",
            "....oggywyggo...",
            "...oggywwygggo..",
            "...oeeoyyoeeoo..",
            "..bbbkeeeeekbbb.",
            ".bbbkbbekbbbkbk.",
            "..kk..kbbk..kk..",
            "................",
        ],
        [
            "..........s.....",
            ".....s..........",
            "................",
            ".........o......",
            ".......ooo......",
            "......ogggo.....",
            ".....oggggoo.o..",
            "....oggyyggooo..",
            "....oggyygggo...",
            "...oggywwygggo..",
            "...oggywwygggo..",
            "...oeeoyyoeeoo..",
            "..bbbkeeeeekbbb.",
            ".bbbkbbekbbbkbk.",
            "..kk..kbbk..kk..",
            "................",
        ],
        [
            "................",
            ".........s......",
            "....s...........",
            "........oo......",
            ".......ogoo.....",
            "......ogggo.....",
            ".....oggggoo....",
            "....ooggyggoo...",
            "....oggyygggo...",
            "....oggywyggo...",
            "...oggywwygggo..",
            "...oeeoyyoeeoo..",
            "..bbbkeeeeekbbb.",
            ".bbbkbbekbbbkbk.",
            "..kk..kbbk..kk..",
            "................",
        ],
    ]

    frames = [sprite_to_frame(art, palette) for art in frames_art]
    return build_pmx(5, "Lagerfeuer", 180, frames)


def make_space_invader():
    palette = {
        ".": "#000000",
        "g": "#00ff66",
        "c": "#00ffff",
        "l": "#00eeff",
        "y": "#ffee44",
    }

    arms_down = [
        "....g.....g.....",
        ".....g...g......",
        "....ggggggg.....",
        "...ggcgggcgg....",
        "..ggggggggggg...",
        "..g.ggggggg.g...",
        "..g.g.....g.g...",
        ".....gg.gg......",
    ]

    arms_up = [
        "....g.....g.....",
        "..g..g...g..g...",
        "..g.ggggggg.g...",
        "..gggcgggcggg...",
        "..ggggggggggg...",
        "...ggggggggg....",
        "....g.....g.....",
        "...g.......g....",
    ]

    poses = [
        (arms_down, 0, 2, 10),
        (arms_up, 1, 2, 12),
        (arms_down, 1, 3, 14),
        (arms_up, 0, 3, 15),
    ]

    frames = []
    for sprite, x_off, y_off, laser_y in poses:
        canvas = [["."] * COLS for _ in range(ROWS)]
        for sy, row in enumerate(sprite):
            for sx, ch in enumerate(row):
                if ch != ".":
                    tx = sx + x_off
                    ty = sy + y_off
                    if 0 <= tx < COLS and 0 <= ty < ROWS:
                        canvas[ty][tx] = ch
        laser_x = 7 + x_off
        if 0 <= laser_y < ROWS:
            canvas[laser_y][laser_x] = "y" if laser_y == 10 else "l"
        if 0 <= laser_y - 1 < ROWS and laser_y >= 11:
            canvas[laser_y - 1][laser_x] = "l"
        frames.append(sprite_to_frame(["".join(r) for r in canvas], palette))

    return build_pmx(6, "SpaceInvader", 350, frames)


def make_regenbogen():
    frame_count = 8
    frames = []
    for f in range(frame_count):
        buf = bytearray()
        for y in range(ROWS):
            for x in range(COLS):
                hue = ((x + y) / float(COLS) - f / float(frame_count)) % 1.0
                r, g, b = colorsys.hsv_to_rgb(hue, 1.0, 1.0)
                buf.extend((int(round(r * 255)), int(round(g * 255)), int(round(b * 255))))
        frames.append(bytes(buf))
    return build_pmx(7, "Regenbogen", 100, frames)


def make_matrix_rain():
    frame_count = 16
    # Staggered starting rows and speeds (speed 1 or 2 wraps seamlessly mod 16)
    columns = [
        (0, 1), (9, 1), (4, 2), (13, 1),
        (7, 1), (2, 2), (11, 1), (5, 1),
        (14, 2), (3, 1), (8, 1), (12, 2),
        (1, 1), (6, 1), (10, 2), (15, 1),
    ]
    tail_colors = [
        hex_to_rgb("#ccffcc"),  # head
        hex_to_rgb("#00ff44"),
        hex_to_rgb("#00bb22"),
        hex_to_rgb("#006611"),
        hex_to_rgb("#002200"),
    ]
    black = b"\x00\x00\x00"

    frames = []
    for f in range(frame_count):
        grid = [[black] * COLS for _ in range(ROWS)]
        for x, (start, speed) in enumerate(columns):
            head_y = (start + f * speed) % ROWS
            for dist, color in enumerate(tail_colors):
                y = (head_y - dist) % ROWS
                grid[y][x] = color
        frames.append(b"".join(px for row in grid for px in row))
    return build_pmx(8, "MatrixRain", 110, frames)


def main():
    os.makedirs(GALLERY_DIR, exist_ok=True)
    examples = [
        (4, "Herz", make_herz()),
        (5, "Lagerfeuer", make_lagerfeuer()),
        (6, "SpaceInvader", make_space_invader()),
        (7, "Regenbogen", make_regenbogen()),
        (8, "MatrixRain", make_matrix_rain()),
    ]
    for entry_id, name, data in examples:
        path = os.path.join(GALLERY_DIR, str(entry_id))
        with open(path, "wb") as f:
            f.write(data)
        print(f"Wrote {path}: {name!r} ({len(data)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
