import test from "node:test";
import assert from "node:assert/strict";
import { isGif, decodeGif, rgbaToMatrixFrame } from "./GifDecoder.mjs";

function makeTwoFrameTestGif() {
  // 2x2 GIF89a, Global Color Table:
  //   0: transparent/black (0, 0, 0)
  //   1: red (255, 0, 0)
  //   2: green (0, 255, 0)
  //   3: blue (0, 0, 255)
  // Frame 0: delay=150ms, disposal=2, transparent=0, pixels=[1, 0, 0, 2]
  // Frame 1: delay=200ms, disposal=0, transparent=0, pixels=[0, 3, 1, 0]
  //
  // With minCodeSize=2 (clear=4, eoi=5, codeSize=3):
  //   Frame 0 codes: 4, 1, 0, 0, 2, 5  (6 * 3 = 18 bits -> 3 bytes)
  //     LSB-first: 100 | 001<<3 | 000<<6 | 000<<9 | 010<<12 | 101<<15
  //     = 0x0C (byte0), 0x20 (byte1), 0x02 (byte2)
  //   Frame 1 codes: 4, 0, 3, 1, 0, 5  (6 * 3 = 18 bits -> 3 bytes)
  //     LSB-first: 100 | 000<<3 | 011<<6 | 001<<9 | 000<<12 | 101<<15
  //     = 0xC4 (byte0), 0x02 (byte1), 0x02 (byte2)
  return new Uint8Array([
    // Header "GIF89a"
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    // Logical Screen Descriptor: 2x2, GCT=1 (4 colors), bg=0, aspect=0
    0x02, 0x00, 0x02, 0x00, 0x91, 0x00, 0x00,
    // Global Color Table (4 RGB triples)
    0x00, 0x00, 0x00,
    0xff, 0x00, 0x00,
    0x00, 0xff, 0x00,
    0x00, 0x00, 0xff,
    // GCE for Frame 0: disposal=2 (0x08), transparent=1 (0x01), delay=15 (150ms), transIndex=0
    0x21, 0xf9, 0x04, 0x09, 0x0f, 0x00, 0x00, 0x00,
    // Image Descriptor 0: (0,0) 2x2
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00,
    // LZW data: minCodeSize=2, blockLen=3, [4, 1, 0, 0, 2, 5]
    0x02, 0x03, 0x0c, 0x20, 0x02, 0x00,
    // GCE for Frame 1: disposal=0, transparent=1, delay=20 (200ms), transIndex=0
    0x21, 0xf9, 0x04, 0x01, 0x14, 0x00, 0x00, 0x00,
    // Image Descriptor 1: (0,0) 2x2
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00,
    // LZW data: minCodeSize=2, blockLen=3, [4, 0, 3, 1, 0, 5]
    0x02, 0x03, 0xc4, 0x02, 0x02, 0x00,
    // Trailer
    0x3b,
  ]);
}

test("isGif detects GIF87a and GIF89a headers only", () => {
  assert.equal(isGif(new TextEncoder().encode("GIF89a......")), true);
  assert.equal(isGif(new TextEncoder().encode("GIF87a......")), true);
  assert.equal(isGif(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), false);
  assert.equal(isGif(new Uint8Array([0x47, 0x49])), false);
});

test("decodeGif parses multi-frame delays, transparency, and disposal=2", () => {
  const gif = makeTwoFrameTestGif();
  const decoded = decodeGif(gif);

  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  assert.equal(decoded.frames.length, 2);

  assert.equal(decoded.frames[0].delayMs, 150);
  assert.deepEqual(Array.from(decoded.frames[0].rgba), [
    255, 0, 0, 255,
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 255, 0, 255,
  ]);

  assert.equal(decoded.frames[1].delayMs, 200);
  // Frame 0 was cleared by disposal=2 before Frame 1 drew (0,3,1,0)
  assert.deepEqual(Array.from(decoded.frames[1].rgba), [
    0, 0, 0, 0,
    0, 0, 255, 255,
    255, 0, 0, 255,
    0, 0, 0, 0,
  ]);
});

test("rgbaToMatrixFrame upscales 8x8 to 16x16 with crisp nearest-neighbor blocks", () => {
  const w = 8;
  const h = 8;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = x * 32;
      rgba[idx + 1] = y * 32;
      rgba[idx + 2] = 128;
      rgba[idx + 3] = 255;
    }
  }

  const matrix = rgbaToMatrixFrame(rgba, w, h, 16, 16);
  assert.equal(matrix.length, 256);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = (x * 32).toString(16).padStart(2, "0");
      const g = (y * 32).toString(16).padStart(2, "0");
      const expected = `#${r}${g}80`;
      assert.equal(matrix[(y * 2) * 16 + (x * 2)], expected);
      assert.equal(matrix[(y * 2) * 16 + (x * 2 + 1)], expected);
      assert.equal(matrix[(y * 2 + 1) * 16 + (x * 2)], expected);
      assert.equal(matrix[(y * 2 + 1) * 16 + (x * 2 + 1)], expected);
    }
  }
});
