import test from "node:test";
import assert from "node:assert/strict";
import { parseAwtrixSlug, parseAwtrixCatalog } from "./Awtrix.mjs";

test("parseAwtrixSlug extracts clean slugs from bare names and AWTRIX Hub URLs", () => {
  assert.equal(parseAwtrixSlug("flame-1"), "flame-1");
  assert.equal(parseAwtrixSlug("  Flame-1.GIF "), "flame-1");
  assert.equal(parseAwtrixSlug("https://awtrix.de/icons/flame-1"), "flame-1");
  assert.equal(parseAwtrixSlug("https://awtrix.de/icons/3d-printer-a1-printing.gif?v=1"), "3d-printer-a1-printing");
  assert.equal(parseAwtrixSlug("https://www.awtrix.de/icons/sun/"), "sun");
  assert.equal(parseAwtrixSlug("https://example.com/icons/sun"), null);
  assert.equal(parseAwtrixSlug("../secret"), null);
  assert.equal(parseAwtrixSlug("foo/bar"), null);
  assert.equal(parseAwtrixSlug(""), null);
});

test("parseAwtrixCatalog parses index.json rows and falls back to slug when name is empty", () => {
  const parsed = parseAwtrixCatalog({
    v: 1,
    icons: [
      ["flame-1", "flame_1", 8, 8, 6, 320],
      ["3d-printer-working", "", 8, 8, 8, 428],
      ["invalid"],
      ["", "empty slug", 8, 8, 1, 50],
    ],
  });

  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed[0], {
    slug: "flame-1",
    name: "flame_1",
    w: 8,
    h: 8,
    frames: 6,
    bytes: 320,
    searchKey: "flame-1 flame_1",
  });
  assert.equal(parsed[1].name, "3d-printer-working");
  assert.equal(parsed[1].searchKey, "3d-printer-working 3d-printer-working");
  assert.equal(parsed[2].slug, "invalid");
  assert.equal(parsed[2].frames, 1);

  assert.deepEqual(parseAwtrixCatalog(null), []);
  assert.deepEqual(parseAwtrixCatalog({}), []);
});
