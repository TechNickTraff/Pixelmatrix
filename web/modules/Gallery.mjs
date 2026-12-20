import { Grid } from "./Grid.mjs";
import {
  encodePmx,
  decodePmx,
  isPmx,
  sanitizePmxFilename,
} from "./PmxCodec.mjs";

function triggerBinaryDownload(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class Gallery {
  elements = [];
  activeId = null;

  constructor(app) {
    this.app = app;
    this.registerNodes();
  }

  registerNodes() {
    this.gallery = document.querySelector("#gallery");
    this.uploadBtn = document.querySelector("#pmx-upload-btn");
    this.uploadInput = document.querySelector("#pmx-upload");
    this.downloadCurrentBtn = document.querySelector("#pmx-download-current");
    this.statusEl = document.querySelector("#pmx-status");

    if (this.uploadBtn && this.uploadInput) {
      this.uploadBtn.addEventListener("click", () => this.uploadInput.click());
      this.uploadInput.addEventListener("change", (e) => {
        const files = e.target.files ? Array.from(e.target.files) : [];
        e.target.value = "";
        if (files.length > 0) {
          this.uploadPmxFiles(files);
        }
      });
    }

    if (this.downloadCurrentBtn) {
      this.downloadCurrentBtn.addEventListener("click", () => this.downloadCurrentEditor());
    }
  }

  setStatus(message) {
    if (this.statusEl) {
      this.statusEl.textContent = message;
    }
  }

  setActiveId(id) {
    this.activeId = Number(id) > 0 ? Number(id) : null;
    const cards = this.gallery.querySelectorAll(".element");
    cards.forEach((card) => {
      card.classList.toggle("playing", this.activeId !== null && Number(card.dataset.id) === this.activeId);
    });
  }

  async fetch() {
    try {
      const response = await fetch(this.app.settings.api_endpoint + "/list");
      if (!response.ok) {
        throw new Error(`Response status: ${response.status}`);
      }

      const fileListing = await response.json();
      const rawFiles = Array.isArray(fileListing.files) ? fileListing.files.flat() : [];
      const files = rawFiles
        .map((name) => String(name))
        .filter((name) => /^\d+$/.test(name))
        .sort((a, b) => Number(a) - Number(b));

      const nextElements = [];
      for (const file of files) {
        try {
          const detailResponse = await fetch(
            this.app.settings.api_endpoint + "/gallery/" + file + "?thumb=1",
          );
          if (!detailResponse.ok) {
            throw new Error(`Response status: ${detailResponse.status}`);
          }
          const buffer = await detailResponse.arrayBuffer();
          const preset = decodePmx(buffer, { allowPartial: true });
          nextElements.push(preset);
        } catch (err) {
          console.error(`Failed to load gallery entry ${file}:`, err);
        }
      }

      this.elements = nextElements;
      this.updateView();
    } catch (err) {
      console.error("Failed to fetch gallery list:", err);
    }
  }

  createPlayIcon() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "play");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("role", "button");
    svg.setAttribute("aria-label", "Play on Matrix");
    const title = document.createElementNS(svgNS, "title");
    title.textContent = "Play on Matrix";
    svg.appendChild(title);

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M6.5 4.75v14.5l12-7.25-12-7.25z");
    svg.appendChild(path);

    return svg;
  }

  createDownloadIcon() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "download");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("role", "button");
    svg.setAttribute("aria-label", "Download .pmx");
    const title = document.createElementNS(svgNS, "title");
    title.textContent = "Download .pmx";
    svg.appendChild(title);

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("d", "M12 4v11m0 0-4-4m4 4 4-4M5 19h14");
    svg.appendChild(path);

    return svg;
  }

  createDeleteIcon() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "delete");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke-width", "1.5");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("role", "button");
    svg.setAttribute("aria-label", "Delete");
    const title = document.createElementNS(svgNS, "title");
    title.textContent = "Delete";
    svg.appendChild(title);

    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("d", "M6.758 17.243 12.001 12m5.243-5.243L12 12m0 0L6.758 6.757M12.001 12l5.243 5.243");
    svg.appendChild(path);

    return svg;
  }

  updateView() {
    this.gallery.innerHTML = "";
    for (const element of this.elements) {
      if (!element || !Array.isArray(element.data) || element.data.length === 0) {
        continue;
      }

      const card = document.createElement("div");
      card.className = "element";
      card.dataset.id = String(element.id);
      card.classList.toggle("playing", this.activeId !== null && Number(element.id) === this.activeId);

      const titleBar = document.createElement("div");
      titleBar.className = "title";

      const heading = document.createElement("h5");
      heading.textContent = element.name || "";

      const actions = document.createElement("div");
      actions.className = "actions";

      const playBtn = this.createPlayIcon();
      playBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.play(element);
      });

      const downloadBtn = this.createDownloadIcon();
      downloadBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.download(element);
      });

      const deleteBtn = this.createDeleteIcon();
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.delete(element);
      });

      actions.appendChild(playBtn);
      actions.appendChild(downloadBtn);
      actions.appendChild(deleteBtn);

      titleBar.appendChild(heading);
      titleBar.appendChild(actions);

      const preview = document.createElement("canvas");
      preview.className = "preview";
      preview.width = 110;
      preview.height = 110;

      card.appendChild(titleBar);
      card.appendChild(preview);
      card.addEventListener("click", () => this.import(element));

      element.el = card;
      this.gallery.appendChild(card);

      element.grid = new Grid(
        this.app.settings.row_count,
        this.app.settings.column_count,
        110 / this.app.settings.column_count,
        false,
      );
      element.grid.import(element.data[0]);
      element.grid.draw(preview.getContext("2d"));
    }
  }

  async import(element) {
    if (element.data.length < element.frame_amount) {
      try {
        const response = await fetch(this.app.settings.api_endpoint + "/gallery/" + element.id);
        if (!response.ok) {
          throw new Error(`Response status: ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        const full = decodePmx(buffer);
        element.data = full.data;
        element.frame_amount = full.frame_amount;
        element.timing = full.timing;
        element.name = full.name;
        this.app.import(full);
        return;
      } catch (err) {
        console.error(`Failed to load full gallery entry ${element.id}:`, err);
        alert("Failed to load animation");
        return;
      }
    }
    this.app.import(element);
  }

  async play(element) {
    try {
      const response = await fetch(this.app.settings.api_endpoint + "/play/" + element.id, {
        method: "POST",
      });
      if (!response.ok) {
        alert("Failed to start playback");
        return;
      }
      try {
        const status = await response.json();
        this.app.applyStatus(status);
      } catch {
        this.setActiveId(element.id);
      }
    } catch (err) {
      console.error("Play request failed:", err);
      alert("Failed to start playback");
    }
  }

  async download(element) {
    const label = element.name || String(element.id);
    this.setStatus(`Downloading "${label}"...`);
    try {
      let bytes;
      if (element.data.length < element.frame_amount) {
        const response = await fetch(this.app.settings.api_endpoint + "/gallery/" + element.id);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        bytes = new Uint8Array(await response.arrayBuffer());
      } else {
        bytes = encodePmx(
          element,
          this.app.settings.column_count,
          this.app.settings.row_count,
        );
      }
      const filename = sanitizePmxFilename(element.name, element.id);
      triggerBinaryDownload(bytes, filename);
      this.setStatus(`Downloaded "${filename}".`);
    } catch (err) {
      console.error(`Failed to download gallery entry ${element.id}:`, err);
      this.setStatus(`Download failed for "${label}": ${err.message}`);
    }
  }

  downloadCurrentEditor() {
    const dump = this.app.export();
    if (dump.data.length === 0) {
      alert("At least one Frame has to contain data");
      return;
    }
    if (Number.isNaN(dump.timing) || dump.timing < 10 || dump.timing > 20000) {
      alert("Please choose a timing between 10 and 20000");
      return;
    }

    const safeName = dump.name.trim() || "Pixelmatrix";
    try {
      const bytes = encodePmx(
        { ...dump, name: safeName },
        this.app.settings.column_count,
        this.app.settings.row_count,
      );
      const filename = sanitizePmxFilename(safeName, dump.id);
      triggerBinaryDownload(bytes, filename);
      this.setStatus(`Downloaded "${filename}".`);
    } catch (err) {
      console.error("Failed to export current animation:", err);
      this.setStatus(`Export failed: ${err.message}`);
    }
  }

  async uploadPmxFiles(files) {
    if (!files || files.length === 0) {
      return;
    }
    if (this.uploadBtn) {
      this.uploadBtn.disabled = true;
    }

    const uploadedNames = [];
    const errors = [];
    let nextId = this.getNextId();

    try {
      for (const file of files) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (!isPmx(bytes)) {
            throw new Error("not a valid PMX1 file");
          }
          const preset = decodePmx(bytes);
          const name = preset.name.trim() || file.name.replace(/\.pmx$/i, "") || `Preset ${nextId}`;
          const body = encodePmx(
            {
              id: nextId,
              name,
              timing: Math.min(20000, Math.max(10, preset.timing)),
              data: preset.data,
            },
            this.app.settings.column_count,
            this.app.settings.row_count,
          );
          const response = await fetch(this.app.settings.api_endpoint + "/save", {
            method: "POST",
            headers: {
              "Content-Type": "application/octet-stream",
            },
            body,
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          uploadedNames.push(name);
          nextId++;
        } catch (err) {
          console.error(`Failed to upload ${file.name}:`, err);
          errors.push(`${file.name} (${err.message})`);
        }
      }

      if (uploadedNames.length > 0) {
        await this.fetch();
        await this.app.fetchStatus();
      }

      const parts = [];
      if (uploadedNames.length > 0) {
        parts.push(`Uploaded ${uploadedNames.length} preset(s): ${uploadedNames.join(", ")}`);
      }
      if (errors.length > 0) {
        parts.push(`Failed: ${errors.join(", ")}`);
      }
      this.setStatus(parts.join(" · ") + (parts.length > 0 ? "." : ""));
    } finally {
      if (this.uploadBtn) {
        this.uploadBtn.disabled = false;
      }
    }
  }

  async delete(element) {
    if (!confirm("Are you sure?")) {
      return;
    }

    try {
      const response = await fetch(this.app.settings.api_endpoint + "/delete/" + element.id, {
        method: "DELETE",
      });
      if (response.ok) {
        this.elements = this.elements.filter((item) => item && item.id !== element.id);
        if (element.el) {
          element.el.remove();
        }
        if (this.app.id === element.id) {
          this.app.id = undefined;
        }
        await this.app.fetchStatus();
      } else {
        alert("Delete failed");
      }
    } catch (err) {
      console.error("Delete request failed:", err);
      alert("Delete failed");
    }
  }

  getNextId() {
    return (
      this.elements.reduce((acc, cur) => {
        const id = Number(cur && cur.id) || 0;
        return id > acc ? id : acc;
      }, 0) + 1
    );
  }
}
