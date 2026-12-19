import {
  isGif,
  decodeGif,
  rgbaToMatrixFrame,
  estimateGifTiming,
  sampleFrames,
} from "./GifDecoder.mjs";

const AWTRIX_ICONS_BASE = "https://awtrix.de/icons/";
const AWTRIX_CATALOG_URL = `${AWTRIX_ICONS_BASE}index.json`;
const MAX_VISIBLE_RESULTS = 40;
const MAX_DECODE_DIM = 512;

export function parseAwtrixSlug(input) {
  let raw = String(input || "").trim();
  if (!raw) {
    return null;
  }

  const urlMatch = /^https?:\/\/(?:www\.)?awtrix\.de\/icons\/([^?#]+)/i.exec(raw);
  if (urlMatch) {
    raw = urlMatch[1];
  } else if (/^https?:\/\//i.test(raw)) {
    return null;
  }

  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }

  raw = raw.replace(/\/+$/, "").replace(/\.(gif|jpg|jpeg|webp)$/i, "").toLowerCase();
  if (!raw || raw.includes("..") || raw.includes("/") || raw.includes("\\")) {
    return null;
  }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(raw)) {
    return null;
  }
  return raw;
}

export function parseAwtrixCatalog(json) {
  if (!json || !Array.isArray(json.icons)) {
    return [];
  }
  const items = [];
  for (const row of json.icons) {
    if (!Array.isArray(row) || row.length < 1) {
      continue;
    }
    const slug = String(row[0] || "").trim();
    if (!slug) {
      continue;
    }
    const name = String(row[1] || "").trim() || slug;
    const w = Number(row[2]) || 0;
    const h = Number(row[3]) || 0;
    const frames = Number(row[4]) || 1;
    const bytes = Number(row[5]) || 0;
    items.push({
      slug,
      name,
      w,
      h,
      frames,
      bytes,
      searchKey: `${slug} ${name}`.toLowerCase(),
    });
  }
  return items;
}

function decodeStaticBlobToRgba(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width <= 0 || height <= 0) {
          throw new Error("Invalid image dimensions");
        }
        if (width > MAX_DECODE_DIM || height > MAX_DECODE_DIM) {
          const scale = Math.min(MAX_DECODE_DIM / width, MAX_DECODE_DIM / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const offCanvas = document.createElement("canvas");
        offCanvas.width = width;
        offCanvas.height = height;
        const offCtx = offCanvas.getContext("2d");
        offCtx.drawImage(img, 0, 0, width, height);
        const rgba = offCtx.getImageData(0, 0, width, height).data;
        resolve({ rgba, width, height });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode image"));
    };
    img.src = url;
  });
}

export class AwtrixImporter {
  catalog = null;
  loadingCatalog = false;
  hubKey = "";

  constructor(app) {
    this.app = app;
    this.registerNodes();
  }

  registerNodes() {
    this.keyInput = document.querySelector("#awtrix-key");
    this.keySaveBtn = document.querySelector("#awtrix-key-save");
    this.keyClearBtn = document.querySelector("#awtrix-key-clear");
    this.keyStatusEl = document.querySelector("#awtrix-key-status");
    this.queryInput = document.querySelector("#awtrix-query");
    this.sizeFilter = document.querySelector("#awtrix-size");
    this.searchButton = document.querySelector("#awtrix-search");
    this.statusEl = document.querySelector("#awtrix-status");
    this.resultsEl = document.querySelector("#awtrix-results");

    if (!this.searchButton || !this.queryInput) {
      return;
    }

    if (this.keySaveBtn) {
      this.keySaveBtn.addEventListener("click", () => this.saveKey());
    }
    if (this.keyClearBtn) {
      this.keyClearBtn.addEventListener("click", () => this.clearKey());
    }
    if (this.keyInput) {
      this.keyInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          this.saveKey();
        }
      });
    }
    this.searchButton.addEventListener("click", () => this.search());
    if (this.sizeFilter) {
      this.sizeFilter.addEventListener("change", () => {
        if (this.catalog) {
          this.search();
        }
      });
    }
    this.queryInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this.search();
      }
    });
  }

  setKeyStatus(message) {
    if (this.keyStatusEl) {
      this.keyStatusEl.textContent = message;
    }
  }

  setStatus(message) {
    if (this.statusEl) {
      this.statusEl.textContent = message;
    }
  }

  async loadKey() {
    if (!this.keyInput) {
      return;
    }
    try {
      const response = await fetch(this.app.settings.api_endpoint + "/config/awtrix-key", {
        cache: "no-store",
      });
      if (!response.ok) {
        this.setKeyStatus("Could not load Hub key from matrix.");
        return;
      }
      const data = await response.json();
      const key = typeof data.key === "string" ? data.key.trim() : "";
      this.hubKey = key;
      this.keyInput.value = key;
      this.setKeyStatus(
        key ? "Hub key loaded from matrix." : "No Hub key saved on matrix.",
      );
    } catch (err) {
      console.warn("Failed to load AWTRIX Hub key from matrix:", err);
      this.setKeyStatus("Matrix unavailable — enter key to import.");
    }
  }

  async saveKey() {
    if (!this.keyInput) {
      return;
    }
    const key = this.keyInput.value.trim();
    if (this.keySaveBtn) {
      this.keySaveBtn.disabled = true;
    }
    try {
      const response = await fetch(this.app.settings.api_endpoint + "/config/awtrix-key", {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: key,
      });
      if (!response.ok) {
        this.setKeyStatus("Failed to save Hub key (check format).");
        return;
      }
      const data = await response.json();
      this.hubKey = typeof data.key === "string" ? data.key : key;
      this.keyInput.value = this.hubKey;
      this.setKeyStatus(
        this.hubKey ? "Hub key saved on matrix." : "Hub key cleared from matrix.",
      );
    } catch (err) {
      console.error("Failed to save AWTRIX Hub key:", err);
      this.setKeyStatus("Failed to save Hub key to matrix.");
    } finally {
      if (this.keySaveBtn) {
        this.keySaveBtn.disabled = false;
      }
    }
  }

  async clearKey() {
    if (this.keyClearBtn) {
      this.keyClearBtn.disabled = true;
    }
    try {
      const response = await fetch(this.app.settings.api_endpoint + "/config/awtrix-key", {
        method: "DELETE",
      });
      if (!response.ok) {
        this.setKeyStatus("Failed to clear Hub key on matrix.");
        return;
      }
      this.hubKey = "";
      if (this.keyInput) {
        this.keyInput.value = "";
      }
      this.setKeyStatus("Hub key cleared from matrix.");
    } catch (err) {
      console.error("Failed to clear AWTRIX Hub key:", err);
      this.setKeyStatus("Failed to clear Hub key on matrix.");
    } finally {
      if (this.keyClearBtn) {
        this.keyClearBtn.disabled = false;
      }
    }
  }

  async ensureCatalog() {
    if (this.catalog) {
      return this.catalog;
    }
    if (this.loadingCatalog) {
      return null;
    }

    this.loadingCatalog = true;
    this.searchButton.disabled = true;
    this.setStatus("Loading AWTRIX Hub icon catalog...");

    try {
      const response = await fetch(AWTRIX_CATALOG_URL, {
        mode: "cors",
        cache: "no-cache",
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const json = await response.json();
      this.catalog = parseAwtrixCatalog(json);
      return this.catalog;
    } finally {
      this.loadingCatalog = false;
      this.searchButton.disabled = false;
    }
  }

  matchesFilter(icon, sizeFilter) {
    if (sizeFilter === "16x16") {
      return icon.w === 16 && icon.h === 16;
    }
    if (sizeFilter === "8x8") {
      return icon.w === 8 && icon.h === 8;
    }
    if (sizeFilter === "12x12") {
      return icon.w === 12 && icon.h === 12;
    }
    if (sizeFilter === "animated") {
      return icon.frames > 1;
    }
    return true;
  }

  async search() {
    const rawQuery = this.queryInput.value.trim();
    const parsedSlug = parseAwtrixSlug(rawQuery);
    const sizeFilter = this.sizeFilter ? this.sizeFilter.value : "all";

    let icons;
    try {
      icons = await this.ensureCatalog();
    } catch (err) {
      console.error("Failed to load AWTRIX Hub catalog:", err);
      if (parsedSlug) {
        this.renderResults([], parsedSlug);
        this.setStatus("Catalog unavailable — you can still import by slug/URL below.");
      } else {
        this.setStatus("Failed to load AWTRIX Hub catalog (check internet connection).");
      }
      return;
    }

    if (!icons) {
      return;
    }

    const q = rawQuery.toLowerCase();
    const matches = icons.filter((icon) => {
      if (!this.matchesFilter(icon, sizeFilter)) {
        return false;
      }
      if (!q) {
        return true;
      }
      return icon.searchKey.includes(q) || (parsedSlug !== null && icon.slug === parsedSlug);
    });

    const showDirectButton =
      parsedSlug !== null && !matches.some((icon) => icon.slug === parsedSlug);

    this.renderResults(matches.slice(0, MAX_VISIBLE_RESULTS), showDirectButton ? parsedSlug : null);

    if (matches.length === 0 && !parsedSlug) {
      this.setStatus(`No AWTRIX icons found for "${rawQuery}".`);
    } else if (matches.length > MAX_VISIBLE_RESULTS) {
      this.setStatus(
        `Showing ${MAX_VISIBLE_RESULTS} of ${matches.length} icons. Refine search or size filter.`,
      );
    } else if (matches.length === 0 && parsedSlug) {
      this.setStatus(`"${parsedSlug}" not in filtered results — try direct import below.`);
    } else {
      this.setStatus(`Found ${matches.length} icon(s). Click one to import.`);
    }
  }

  renderResults(items, fallbackSlug) {
    this.resultsEl.innerHTML = "";

    for (const icon of items) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "lametric-item";
      const sizeText = icon.w && icon.h ? `${icon.w}×${icon.h}` : "";
      const animText = icon.frames > 1 ? `, ${icon.frames} frames` : "";
      card.title = `${icon.name} (${icon.slug}${sizeText ? `, ${sizeText}` : ""}${animText})`;

      if (icon.frames > 1) {
        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = "GIF";
        card.appendChild(badge);
      }

      if (sizeText) {
        const sizeBadge = document.createElement("span");
        sizeBadge.className = "icon-size-badge";
        sizeBadge.textContent = sizeText;
        card.appendChild(sizeBadge);
      }

      const img = document.createElement("img");
      img.src = `${AWTRIX_ICONS_BASE}${encodeURIComponent(icon.slug)}/preview.webp`;
      img.alt = icon.name;
      img.loading = "lazy";
      card.appendChild(img);

      const label = document.createElement("span");
      label.className = "lametric-title";
      label.textContent = icon.name;
      card.appendChild(label);

      card.addEventListener("click", () => this.importIcon(icon.slug, icon.name));
      this.resultsEl.appendChild(card);
    }

    if (fallbackSlug) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lametric-direct-btn";
      btn.textContent = `Import AWTRIX "${fallbackSlug}"`;
      btn.addEventListener("click", () => this.importIcon(fallbackSlug, fallbackSlug));
      this.resultsEl.appendChild(btn);
    }
  }

  async importIcon(slug, label) {
    const key = (this.hubKey || (this.keyInput ? this.keyInput.value : "")).trim();
    if (!key) {
      this.setStatus(
        "Enter and save your AWTRIX Hub key first (from awtrix.de/account/settings).",
      );
      if (this.keyInput) {
        this.keyInput.focus();
      }
      return;
    }

    const safeLabel = String(label || slug).trim() || slug;
    this.setStatus(`Importing "${safeLabel}" from AWTRIX Hub...`);

    let response = null;
    try {
      for (const ext of ["gif", "jpg"]) {
        const url = `${AWTRIX_ICONS_BASE}${encodeURIComponent(slug)}.${ext}`;
        const r = await fetch(url, {
          mode: "cors",
          credentials: "omit",
          cache: "no-store",
          headers: { Authorization: "Bearer " + key },
        });
        if (r.status === 401 || r.status === 403) {
          this.setStatus(
            "AWTRIX Hub key was rejected — check your key at awtrix.de/account/settings.",
          );
          return;
        }
        if (r.ok) {
          response = r;
          break;
        }
        if (r.status !== 404) {
          throw new Error(`HTTP ${r.status}`);
        }
      }

      if (!response) {
        this.setStatus(`AWTRIX icon "${slug}" not found.`);
        return;
      }

      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let decodedFrames;
      let delayEntries = [];

      if (isGif(bytes)) {
        const decoded = decodeGif(bytes);
        decodedFrames = decoded.frames.map((frame) => ({
          rgba: frame.rgba,
          width: frame.width,
          height: frame.height,
          delayMs: frame.delayMs,
        }));
        delayEntries = decoded.frames.map((frame) => ({ delayMs: frame.delayMs }));
      } else {
        const contentType = response.headers.get("Content-Type") || "image/jpeg";
        const blob = new Blob([bytes], { type: contentType });
        const imgFrame = await decodeStaticBlobToRgba(blob);
        decodedFrames = [{ ...imgFrame, delayMs: 0 }];
      }

      if (decodedFrames.length === 0) {
        this.setStatus(`No frames found in "${safeLabel}".`);
        return;
      }

      const first = decodedFrames[0];
      const hasGifTiming = delayEntries.length > 0;
      const previewTiming = hasGifTiming ? estimateGifTiming(delayEntries) : 100;
      const opts = this.app.getImportOptions
        ? this.app.getImportOptions()
        : { fit: "contain", sampling: "auto" };
      let fit = opts.fit || "contain";
      let sampling = opts.sampling || "auto";
      let crop = null;

      if (first.width !== first.height && this.app.cropModal) {
        const choice = await this.app.cropModal.open({
          name: safeLabel,
          frames: decodedFrames,
          width: first.width,
          height: first.height,
          timing: previewTiming,
          sampling,
        });
        if (choice.action === "cancel") {
          this.setStatus("Import cancelled.");
          return;
        }
        sampling = choice.sampling;
        if (choice.action === "crop") {
          crop = choice.crop;
        } else {
          fit = "contain";
        }
      }

      const cols = this.app.settings.column_count;
      const rows = this.app.settings.row_count;
      const rawFrames = decodedFrames.map((frame) =>
        rgbaToMatrixFrame(frame.rgba, frame.width, frame.height, cols, rows, {
          fit,
          sampling,
          crop:
            crop && frame.width === first.width && frame.height === first.height
              ? crop
              : null,
        }),
      );
      const sampled = sampleFrames(rawFrames, 255);
      const timing = Math.min(20000, Math.max(10, Math.round(previewTiming * sampled.scale)));

      const result = await this.app.importDecodedAnimation({
        name: safeLabel,
        timing,
        frames: sampled.frames,
        mode: "replace",
      });

      const sampledNote =
        rawFrames.length > sampled.frames.length
          ? ` (sampled from ${rawFrames.length})`
          : "";
      const cropNote = crop ? `, cropped ${crop.width}×${crop.height}` : "";
      this.setStatus(
        `Loaded "${safeLabel}" (${result.imported} frame(s)${sampledNote}${cropNote}, ${result.timing} ms) into editor.`,
      );
    } catch (err) {
      console.error(`Failed to import AWTRIX icon ${slug}:`, err);
      this.setStatus(`Import failed for "${safeLabel}": ${err.message}`);
    }
  }
}
