import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";

const ROOT = process.cwd();
const WEB_DIR = path.join(ROOT, "web");
const SD_DIR = path.join(ROOT, "sd");

function minifyCss(source) {
  // Strip block comments first, then collapse whitespace carefully outside strings and parens
  // so calc(...) expressions preserve required spaces around + and -.
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  let inString = null;
  let parenDepth = 0;
  let pendingSpace = false;

  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];

    if (inString) {
      out += ch;
      if (ch === "\\" && i + 1 < noComments.length) {
        out += noComments[++i];
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      if (pendingSpace) {
        out += " ";
        pendingSpace = false;
      }
      inString = ch;
      out += ch;
      continue;
    }

    if (/\s/.test(ch)) {
      pendingSpace = out.length > 0;
      continue;
    }

    if (ch === "(") {
      if (pendingSpace && parenDepth > 0) {
        out += " ";
      }
      pendingSpace = false;
      parenDepth++;
      out += ch;
      continue;
    }

    if (ch === ")") {
      pendingSpace = false;
      parenDepth = Math.max(0, parenDepth - 1);
      out += ch;
      continue;
    }

    if (parenDepth === 0 && (ch === "{" || ch === "}" || ch === ";" || ch === ",")) {
      pendingSpace = false;
      if (ch === "}" && out.endsWith(";")) {
        out = out.slice(0, -1);
      }
      out += ch;
      continue;
    }

    if (parenDepth === 0 && ch === ":") {
      // Keep space before ':' only inside selector lists (e.g. descendant pseudo-classes),
      // drop space after ':' everywhere at top-level.
      if (pendingSpace && out.endsWith(" ")) {
        pendingSpace = false;
      } else {
        pendingSpace = false;
      }
      out += ch;
      continue;
    }

    if (pendingSpace) {
      const prev = out[out.length - 1];
      const dropBefore =
        parenDepth === 0 &&
        (prev === "{" || prev === "}" || prev === ";" || prev === "," || prev === ":");
      if (!dropBefore) {
        out += " ";
      }
      pendingSpace = false;
    }

    out += ch;
  }

  return out.trim() + "\n";
}

function shortHash(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 8);
}

function deterministicGzip(buf) {
  const gz = zlib.gzipSync(buf, { level: 9 });
  // Zero MTIME (bytes 4..7) and force OS=Unix (byte 9 = 0x03) for cross-platform determinism.
  gz[4] = 0;
  gz[5] = 0;
  gz[6] = 0;
  gz[7] = 0;
  gz[9] = 0x03;
  return gz;
}

const rawCss = fs.readFileSync(path.join(WEB_DIR, "style.css"), "utf8");
const minCss = Buffer.from(minifyCss(rawCss), "utf8");
fs.writeFileSync(path.join(SD_DIR, "style.css"), minCss);

const jsBuf = fs.readFileSync(path.join(SD_DIR, "main.mjs"));
const cssHash = shortHash(minCss);
const jsHash = shortHash(jsBuf);

const rawHtml = fs.readFileSync(path.join(WEB_DIR, "index.html"), "utf8");
const builtHtml = Buffer.from(
  rawHtml
    .replace("./style.css", `./style.css?v=${cssHash}`)
    .replace("./main.mjs", `./main.mjs?v=${jsHash}`),
  "utf8",
);
fs.writeFileSync(path.join(SD_DIR, "index.htm"), builtHtml);

let totalRaw = 0;
let totalGz = 0;
for (const name of ["index.htm", "style.css", "main.mjs"]) {
  const filePath = path.join(SD_DIR, name);
  const content = fs.readFileSync(filePath);
  const gz = deterministicGzip(content);
  fs.writeFileSync(`${filePath}.gz`, gz);
  totalRaw += content.length;
  totalGz += gz.length;
  console.log(`sd/${name}: ${content.length} B (gzip: ${gz.length} B)`);
}
console.log(`Total web payload: ${totalRaw} B raw, ${totalGz} B gzipped`);
