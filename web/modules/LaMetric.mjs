import {
  decodeImageBytesToFrames,
  convertRgbaFramesToMatrix,
} from "./MediaImport.mjs";

const LAMETRIC_CATALOG_URL =
  "https://developer.lametric.com/api/v2/icons?page=1&page_size=2000&fields=id,title,type,url";
const LAMETRIC_THUMB_BASE = "https://developer.lametric.com/content/apps/icon_thumbs/";
const MAX_VISIBLE_RESULTS = 40;

function parseDirectId(query) {
  const match = /^#?[ia]?(\d+)$/i.exec(query.trim());
  if (!match) {
    return null;
  }
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export class LaMetricImporter {
  catalog = null;
  loadingCatalog = false;

  constructor(app) {
    this.app = app;
    this.registerNodes();
  }

  registerNodes() {
    this.queryInput = document.querySelector("#lametric-query");
    this.searchButton = document.querySelector("#lametric-search");
    this.resultsEl = document.querySelector("#lametric-results");
    this.statusEl = document.querySelector("#lametric-status");

    if (!this.searchButton || !this.queryInput) {
      return;
    }

    this.searchButton.addEventListener("click", () => this.search());
    this.queryInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this.search();
      }
    });
  }

  setStatus(message) {
    if (this.statusEl) {
      this.statusEl.textContent = message;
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
    this.setStatus("Loading LaMetric icon catalog...");

    try {
      const response = await fetch(LAMETRIC_CATALOG_URL, { mode: "cors" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const json = await response.json();
      this.catalog = Array.isArray(json.data) ? json.data : [];
      return this.catalog;
    } finally {
      this.loadingCatalog = false;
      this.searchButton.disabled = false;
    }
  }

  async search() {
    const rawQuery = this.queryInput.value.trim();
    const directId = parseDirectId(rawQuery);

    let icons;
    try {
      icons = await this.ensureCatalog();
    } catch (err) {
      console.error("Failed to load LaMetric catalog:", err);
      if (directId !== null) {
        this.renderResults([], directId);
        this.setStatus("Catalog unavailable — you can still import by ID directly.");
      } else {
        this.setStatus("Failed to load LaMetric catalog (check internet connection).");
      }
      return;
    }

    if (!icons) {
      return;
    }

    const q = rawQuery.toLowerCase();
    let matches;
    if (!q) {
      matches = icons;
    } else {
      matches = icons.filter((icon) => {
        const title = String(icon.title || "").toLowerCase();
        const idStr = String(icon.id || "");
        return title.includes(q) || (directId !== null && idStr === String(directId)) || idStr.includes(q);
      });
    }

    const showDirectButton =
      directId !== null && !matches.some((icon) => Number(icon.id) === directId);

    this.renderResults(matches.slice(0, MAX_VISIBLE_RESULTS), showDirectButton ? directId : null);

    if (matches.length === 0 && directId === null) {
      this.setStatus(`No icons found for "${rawQuery}".`);
    } else if (matches.length > MAX_VISIBLE_RESULTS) {
      this.setStatus(`Showing ${MAX_VISIBLE_RESULTS} of ${matches.length} icons. Refine search to narrow down.`);
    } else if (matches.length === 0 && directId !== null) {
      this.setStatus(`ID ${directId} not in catalog preview — try direct import below.`);
    } else {
      this.setStatus(`Found ${matches.length} icon(s). Click one to import.`);
    }
  }

  renderResults(items, fallbackDirectId) {
    this.resultsEl.innerHTML = "";

    for (const icon of items) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "lametric-item";
      card.title = `${icon.title || "Icon"} (#${icon.id})`;

      if (icon.type === "movie") {
        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = "GIF";
        card.appendChild(badge);
      }

      const img = document.createElement("img");
      img.src = icon.url;
      img.alt = icon.title || `LaMetric ${icon.id}`;
      img.loading = "lazy";
      card.appendChild(img);

      const label = document.createElement("span");
      label.className = "lametric-title";
      label.textContent = icon.title || `#${icon.id}`;
      card.appendChild(label);

      card.addEventListener("click", () => this.importIcon(icon));
      this.resultsEl.appendChild(card);
    }

    if (fallbackDirectId !== null) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lametric-direct-btn";
      btn.textContent = `Import LaMetric #${fallbackDirectId}`;
      btn.addEventListener("click", () => this.importById(fallbackDirectId));
      this.resultsEl.appendChild(btn);
    }
  }

  async importById(id) {
    this.setStatus(`Fetching LaMetric #${id}...`);
    const gifUrl = `${LAMETRIC_THUMB_BASE}${id}.gif`;
    const pngUrl = `${LAMETRIC_THUMB_BASE}${id}.png`;

    try {
      let response = await fetch(gifUrl, { mode: "cors" });
      if (!response.ok) {
        response = await fetch(pngUrl, { mode: "cors" });
      }
      if (!response.ok) {
        throw new Error(`Icon #${id} not found (HTTP ${response.status})`);
      }
      await this.importResponse(response, `LM ${id}`);
    } catch (err) {
      console.error(`Failed to import LaMetric #${id}:`, err);
      this.setStatus(`Could not import LaMetric #${id}: ${err.message}`);
    }
  }

  async importIcon(icon) {
    const label = String(icon.title || `LM ${icon.id}`).trim() || `LM ${icon.id}`;
    this.setStatus(`Importing "${label}"...`);

    try {
      const response = await fetch(icon.url, { mode: "cors" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      await this.importResponse(response, label);
    } catch (err) {
      console.error(`Failed to import LaMetric icon ${icon.id}:`, err);
      this.setStatus(`Import failed for "${label}": ${err.message}`);
    }
  }

  async importResponse(response, name) {
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const contentType = response.headers.get("Content-Type") || "image/png";
    const decoded = await decodeImageBytesToFrames(bytes, contentType);
    const converted = convertRgbaFramesToMatrix(decoded.frames, {
      cols: this.app.settings.column_count,
      rows: this.app.settings.row_count,
      hasGifTiming: decoded.hasGifTiming,
      fallbackTiming: 100,
    });
    const result = await this.app.importDecodedAnimation({
      name,
      timing: converted.timing,
      frames: converted.frames,
      mode: "replace",
    });

    if (decoded.hasGifTiming) {
      const sampledNote =
        converted.originalCount > converted.frames.length
          ? ` (sampled from ${converted.originalCount})`
          : "";
      this.setStatus(
        `Loaded "${name}" (${result.imported} frame(s)${sampledNote}, ${result.timing} ms) into editor.`,
      );
      return;
    }

    this.setStatus(`Loaded "${name}" into editor.`);
  }
}
