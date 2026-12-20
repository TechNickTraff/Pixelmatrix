import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  encodePmx,
  decodePmx,
  isPmx,
  sanitizePmxFilename,
  PMX_HEADER_SIZE,
  PMX_NAME_MAX_BYTES,
} from "./PmxCodec.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GALLERY_DIR = path.resolve(__dirname, "../../sd/gallery");

function solidFrame(hex) {
  return Array(256).fill(hex);
}

test("encodePmx and decodePmx roundtrip single and multi-frame presets", () => {
  const preset = {
    id: 42,
    name: "Rocket",
    timing: 250,
    frame_amount: 3,
    data: [solidFrame("#ff00aa"), solidFrame("#00ff11"), solidFrame("#123456")],
  };

  const encoded = encodePmx(preset);
  assert.equal(encoded.byteLength, PMX_HEADER_SIZE + 3 * 256 * 3);

  const decoded = decodePmx(encoded);
  assert.equal(decoded.id, 42);
  assert.equal(decoded.name, "Rocket");
  assert.equal(decoded.timing, 250);
  assert.equal(decoded.frame_amount, 3);
  assert.equal(decoded.cols, 16);
  assert.equal(decoded.rows, 16);
  assert.deepEqual(decoded.data, preset.data);
});

test("encodePmx truncates UTF-8 names safely to 35 bytes", () => {
  const longName = "äöü".repeat(20); // 2 bytes per char in UTF-8
  const encoded = encodePmx({
    id: 1,
    name: longName,
    timing: 100,
    data: [solidFrame("#000000")],
  });

  const decoded = decodePmx(encoded.buffer);
  const byteLength = new TextEncoder().encode(decoded.name).byteLength;
  assert.ok(byteLength <= PMX_NAME_MAX_BYTES);
  assert.equal(byteLength, 34); // 17 * 2 bytes; never splits a 2-byte char
});

test("decodePmx rejects invalid magic and mismatched length", () => {
  const valid = encodePmx({
    id: 1,
    name: "Test",
    timing: 100,
    data: [solidFrame("#000000")],
  });

  const badMagic = valid.slice();
  badMagic[0] = 0x58; // 'X'
  assert.throws(() => decodePmx(badMagic), /Invalid PMX magic/);

  const truncated = valid.slice(0, valid.length - 1);
  assert.throws(() => decodePmx(truncated), /Invalid PMX length/);
});

test("decodePmx allowPartial decodes thumbnail frame while preserving frame_amount", () => {
  const full = encodePmx({
    id: 7,
    name: "Anim",
    timing: 120,
    data: [solidFrame("#ff0000"), solidFrame("#00ff00"), solidFrame("#0000ff")],
  });

  const thumbSlice = full.subarray(0, PMX_HEADER_SIZE + 256 * 3);
  const thumb = decodePmx(thumbSlice, { allowPartial: true });
  assert.equal(thumb.id, 7);
  assert.equal(thumb.name, "Anim");
  assert.equal(thumb.frame_amount, 3);
  assert.equal(thumb.data.length, 1);
  assert.deepEqual(thumb.data[0], solidFrame("#ff0000"));

  assert.throws(() => decodePmx(full.subarray(0, PMX_HEADER_SIZE + 10), { allowPartial: true }), /Invalid partial PMX length/);
  assert.throws(() => decodePmx(full.subarray(0, PMX_HEADER_SIZE + 256 * 3 + 5), { allowPartial: true }), /Invalid partial PMX length/);
});

test("all sd/gallery binary files decode and re-encode byte-for-byte", () => {
  const expected = new Map([
    ["1", { id: 1, name: "Baum", timing: 1000, frames: 1, size: 816 }],
    ["2", { id: 2, name: "Vulkan", timing: 100, frames: 1, size: 816 }],
    ["3", { id: 3, name: "greenyellow", timing: 100, frames: 2, size: 1584 }],
    ["4", { id: 4, name: "Herz", timing: 250, frames: 4, size: 3120 }],
    ["5", { id: 5, name: "Lagerfeuer", timing: 180, frames: 4, size: 3120 }],
    ["6", { id: 6, name: "SpaceInvader", timing: 350, frames: 4, size: 3120 }],
    ["7", { id: 7, name: "Regenbogen", timing: 100, frames: 8, size: 6192 }],
    ["8", { id: 8, name: "MatrixRain", timing: 110, frames: 16, size: 12336 }],
  ]);

  const files = fs
    .readdirSync(GALLERY_DIR)
    .filter((name) => !name.startsWith("."))
    .sort((a, b) => Number(a) - Number(b));

  assert.deepEqual(files, Array.from(expected.keys()));

  for (const file of files) {
    const spec = expected.get(file);
    const raw = new Uint8Array(fs.readFileSync(path.join(GALLERY_DIR, file)));
    assert.equal(raw.byteLength, spec.size, `Unexpected size for gallery/${file}`);

    const decoded = decodePmx(raw);
    assert.equal(decoded.id, spec.id);
    assert.equal(decoded.name, spec.name);
    assert.equal(decoded.timing, spec.timing);
    assert.equal(decoded.frame_amount, spec.frames);

    const reencoded = encodePmx(decoded, decoded.cols, decoded.rows);
    assert.deepEqual(reencoded, raw, `Roundtrip mismatch for gallery/${file}`);
  }
});

test("isPmx detects valid PMX1 headers only", () => {
  const valid = encodePmx({
    id: 1,
    name: "Ok",
    timing: 100,
    data: [solidFrame("#000000")],
  });
  assert.equal(isPmx(valid), true);
  assert.equal(isPmx(valid.buffer), true);
  assert.equal(isPmx(valid.subarray(0, 10)), false);
  assert.equal(isPmx(new TextEncoder().encode("GIF89a" + "0".repeat(50))), false);
  assert.equal(isPmx(null), false);
});

test("sanitizePmxFilename produces safe .pmx filenames", () => {
  assert.equal(sanitizePmxFilename("Herz", 4), "Herz.pmx");
  assert.equal(sanitizePmxFilename("My Cool / Icon:*?\"<>|  ", 2), "My_Cool_Icon.pmx");
  assert.equal(sanitizePmxFilename("already.PMX", 3), "already.pmx");
  assert.equal(sanitizePmxFilename("   ...___   ", 9), "preset-9.pmx");
  assert.equal(sanitizePmxFilename("", 5), "preset-5.pmx");
});
