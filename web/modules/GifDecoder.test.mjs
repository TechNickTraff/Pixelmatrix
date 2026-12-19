import test from "node:test";
import assert from "node:assert/strict";
import {
  isGif,
  decodeGif,
  rgbaToMatrixFrame,
  estimateGifTiming,
  sampleFrames,
} from "./GifDecoder.mjs";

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

test("decodeGif ignores stray 0x00 padding bytes before trailer", () => {
  const original = makeTwoFrameTestGif();
  const padded = new Uint8Array(original.length + 2);
  padded.set(original.subarray(0, original.length - 1), 0);
  padded[original.length - 1] = 0x00;
  padded[original.length] = 0x00;
  padded[original.length + 1] = 0x3b;

  const decoded = decodeGif(padded);
  assert.equal(decoded.frames.length, 2);
  assert.equal(decoded.frames[0].delayMs, 150);
  assert.equal(decoded.frames[1].delayMs, 200);
});

test("rgbaToMatrixFrame cover mode fills matrix without letterbox bars", () => {
  // 4x2 image filled with bright red
  const rgba = new Uint8ClampedArray(4 * 2 * 4);
  for (let i = 0; i < 4 * 2; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 0;
    rgba[i * 4 + 2] = 0;
    rgba[i * 4 + 3] = 255;
  }

  const contain = rgbaToMatrixFrame(rgba, 4, 2, 16, 16, { fit: "contain" });
  const cover = rgbaToMatrixFrame(rgba, 4, 2, 16, 16, { fit: "cover" });

  // Top row is black letterbox in contain, filled in cover
  assert.equal(contain[0], "#000000");
  assert.equal(cover[0], "#ff0000");
  assert.equal(cover[15 * 16 + 15], "#ff0000");
});

test("rgbaToMatrixFrame respects sampling nearest vs smooth on 32x32 stripes", () => {
  const w = 32;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isWhite = x % 2 === 0;
      rgba[idx] = isWhite ? 255 : 0;
      rgba[idx + 1] = isWhite ? 255 : 0;
      rgba[idx + 2] = isWhite ? 255 : 0;
      rgba[idx + 3] = 255;
    }
  }

  const nearest = rgbaToMatrixFrame(rgba, w, h, 16, 16, { sampling: "nearest" });
  const smooth = rgbaToMatrixFrame(rgba, w, h, 16, 16, { sampling: "smooth" });

  // Box average of alternating 0 and 255 gives mid-gray (#808080)
  assert.equal(smooth[0], "#808080");
  // Nearest picks one concrete stripe pixel, never mid-gray
  assert.ok(nearest[0] === "#000000" || nearest[0] === "#ffffff");
});

test("estimateGifTiming averages positive delays and clamps to valid range", () => {
  assert.equal(estimateGifTiming([{ delayMs: 120 }, { delayMs: 120 }]), 120);
  assert.equal(estimateGifTiming([{ delayMs: 100 }, { delayMs: 200 }]), 150);
  assert.equal(estimateGifTiming([{ delayMs: 0 }, { delayMs: -5 }]), 100);
  assert.equal(estimateGifTiming([{ delayMs: 2 }]), 10);
  assert.equal(estimateGifTiming([{ delayMs: 50000 }]), 20000);
  assert.equal(estimateGifTiming([]), 100);
});

test("sampleFrames keeps arrays within limit and evenly subsamples larger ones", () => {
  const small = [1, 2, 3, 4];
  const kept = sampleFrames(small, 10);
  assert.deepEqual(kept.frames, [1, 2, 3, 4]);
  assert.equal(kept.scale, 1);

  const large = Array.from({ length: 10 }, (_, i) => i);
  const sub = sampleFrames(large, 4);
  assert.equal(sub.frames.length, 4);
  assert.deepEqual(sub.frames, [0, 2, 5, 7]);
  assert.equal(sub.scale, 2.5);
});

test("rgbaToMatrixFrame crops to the requested square region in nearest and smooth modes", () => {
  // 32x16 image: left half solid red, right half solid blue
  const w = 32;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = x < 16 ? 255 : 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = x < 16 ? 0 : 255;
      rgba[idx + 3] = 255;
    }
  }

  const cropRightNearest = rgbaToMatrixFrame(rgba, w, h, 16, 16, {
    crop: { x: 16, y: 0, width: 16, height: 16 },
    sampling: "nearest",
  });
  assert.equal(cropRightNearest[0], "#0000ff");
  assert.equal(cropRightNearest[255], "#0000ff");

  const cropLeftSmooth = rgbaToMatrixFrame(rgba, w, h, 16, 16, {
    crop: { x: 0, y: 0, width: 16, height: 16 },
    sampling: "smooth",
  });
  assert.equal(cropLeftSmooth[0], "#ff0000");
  assert.equal(cropLeftSmooth[255], "#ff0000");

  // Center crop across the seam: left 8 cols red, right 8 cols blue
  const cropCenter = rgbaToMatrixFrame(rgba, w, h, 16, 16, {
    crop: { x: 8, y: 0, width: 16, height: 16 },
    sampling: "nearest",
  });
  assert.equal(cropCenter[0], "#ff0000");
  assert.equal(cropCenter[7], "#ff0000");
  assert.equal(cropCenter[8], "#0000ff");
  assert.equal(cropCenter[15], "#0000ff");
});
