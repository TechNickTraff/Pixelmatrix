import { Grid } from "./Grid.mjs";
import { Swatch } from "./Swatch.mjs";
import { MouseTracker } from "./MTra.mjs";
import { Gallery } from "./Gallery.mjs";
import { encodePmx } from "./PmxCodec.mjs";
import {
  isGif,
  decodeGif,
  rgbaToMatrixFrame,
  estimateGifTiming,
  sampleFrames,
} from "./GifDecoder.mjs";
import { LaMetricImporter } from "./LaMetric.mjs";
import { AwtrixImporter } from "./Awtrix.mjs";
import { CropModal } from "./CropModal.mjs";

const MAX_FRAMES = 255;
const MAX_DECODE_DIM = 512;

function sortFilesNaturally(fileList) {
  return Array.from(fileList).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
  );
}

class App {
  instance = undefined;
  renderScheduled = false;
  activeFrameIndex = 0;
  isPreviewing = false;
  previewTimer = null;
  previewFrames = [];
  previewIndex = 0;
  brightnessTimer = null;
  lastImportFiles = null;
  lastImportCrop = null;
  lastImportCropSize = null;
  frames = [];

  settings = {
    row_count: 16,
    column_count: 16,
    cell_size: undefined,
    colors: ["#35D461", "#F9E104", "#F99D07", "#882FF6", "#37B6F6"],
    api_endpoint: "",
  };

  constructor() {
    this.registerNodes();
    this.mouse = new MouseTracker(this.canvas, () => {
      if (this.mouse.isDown && this.isPreviewing) {
        this.stopPreview();
      }
      this.scheduleRender();
    });
    this.gallery = new Gallery(this);
    this.lametric = new LaMetricImporter(this);
    this.awtrix = new AwtrixImporter(this);
    this.cropModal = new CropModal();
  }

  static getInstance(settings) {
    if (!this.instance) {
      this.instance = new App(settings);
    }

    return this.instance;
  }

  registerNodes() {
    this.app = document.querySelector("#app");
    this.canvas = document.querySelector("#canvas");
    this.image_loader = document.querySelector("#image-load");
    this.save_button = document.querySelector("#save");
    this.clear_button = document.querySelector("#clear");
    this.name_field = document.querySelector("#name");
    this.timing_field = document.querySelector("#timing");
    this.frame_counter = document.querySelector("#frame-counter");
    this.frame_list = document.querySelector("#frame-list");
    this.brightness_slider = document.querySelector("#brightness");
    this.brightness_value = document.querySelector("#brightness-value");
    this.preview_button = document.querySelector("#preview-toggle");
    this.add_frame_button = document.querySelector("#add-frame");
    this.duplicate_button = document.querySelector("#duplicate-frame");
    this.move_left_button = document.querySelector("#move-frame-left");
    this.move_right_button = document.querySelector("#move-frame-right");
    this.delete_frame_button = document.querySelector("#delete-frame");
    this.editor_hint = document.querySelector("#editor-hint");
    this.preview_status = document.querySelector("#preview-status");
    this.import_dropzone = document.querySelector("#import-dropzone");
    this.import_mode = document.querySelector("#import-mode");
    this.import_fit = document.querySelector("#import-fit");
    this.import_sampling = document.querySelector("#import-sampling");
    this.import_max_frames = document.querySelector("#import-max-frames");
    this.import_crop_button = document.querySelector("#import-crop");
    this.import_reapply_button = document.querySelector("#import-reapply");
    this.import_status = document.querySelector("#import-status");

    this.registerEventHandlers();

    this.ctx = this.canvas.getContext("2d");
  }

  registerEventHandlers() {
    this.image_loader.addEventListener(
      "change",
      (e) => this.handleLocalFileImport(e),
      false,
    );
    this.bindDropZone(this.import_dropzone);
    this.bindDropZone(this.canvas);
    this.import_crop_button.addEventListener("click", () => {
      if (this.lastImportFiles && this.lastImportFiles.length > 0) {
        this.importFiles(this.lastImportFiles, { mode: "replace", forceCrop: true });
      }
    });
    this.import_reapply_button.addEventListener("click", () => {
      if (this.lastImportFiles && this.lastImportFiles.length > 0) {
        this.importFiles(this.lastImportFiles, {
          mode: "replace",
          skipCropPrompt: true,
          useSavedCrop: true,
        });
      }
    });
    this.save_button.addEventListener("click", () => this.save());
    this.clear_button.addEventListener("click", () => this.clear());
    this.preview_button.addEventListener("click", () => this.togglePreview());
    this.add_frame_button.addEventListener("click", () => this.addFrame());
    this.duplicate_button.addEventListener("click", () => this.duplicateCurrentFrame());
    this.move_left_button.addEventListener("click", () => this.moveCurrentFrame(-1));
    this.move_right_button.addEventListener("click", () => this.moveCurrentFrame(1));
    this.delete_frame_button.addEventListener("click", () => this.deleteCurrentFrame());
    this.timing_field.addEventListener("change", () => {
      if (this.isPreviewing) {
        this.startPreview();
      }
    });
    this.brightness_slider.addEventListener("input", () => this.handleBrightnessInput());
    this.brightness_slider.addEventListener("change", () => {
      if (this.brightnessTimer !== null) {
        window.clearTimeout(this.brightnessTimer);
        this.brightnessTimer = null;
      }
      this.sendBrightness(Number(this.brightness_slider.value));
    });
    window.addEventListener("keydown", (e) => this.handleKeyDown(e));
  }

  bindDropZone(element) {
    if (!element) {
      return;
    }
    element.addEventListener("dragover", (e) => {
      e.preventDefault();
      element.classList.add("drag-over");
    });
    element.addEventListener("dragleave", (e) => {
      if (e.target === element || !element.contains(e.relatedTarget)) {
        element.classList.remove("drag-over");
      }
    });
    element.addEventListener("drop", (e) => {
      e.preventDefault();
      element.classList.remove("drag-over");
      this.handleDroppedFiles(e);
    });
  }

  handleKeyDown(e) {
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return;
    }
    if (e.key === "ArrowLeft") {
      if (this.activeFrameIndex > 0) {
        e.preventDefault();
        this.setActiveFrame(this.activeFrameIndex - 1);
      }
    } else if (e.key === "ArrowRight") {
      if (this.activeFrameIndex < this.frames.length - 1) {
        e.preventDefault();
        this.setActiveFrame(this.activeFrameIndex + 1);
      }
    } else if (e.key === " ") {
      e.preventDefault();
      this.togglePreview();
    }
  }

  createFrame() {
    return new Grid(this.settings.row_count, this.settings.column_count, this.settings.cell_size);
  }

  configure(settings = {}) {
    this.settings = { ...this.settings, ...settings };

    const cols = this.settings.column_count;
    if (!settings.cell_size) {
      this.settings.cell_size =
        window.innerWidth > 512
          ? 32
          : Math.max(12, Math.floor((window.innerWidth - 80) / cols));
    }

    this.frames = [this.createFrame()];
    this.activeFrameIndex = 0;
    this.grid = this.frames[0];
    this.swatch = new Swatch(this.settings.colors);

    this.canvas.width = this.settings.cell_size * this.settings.column_count;
    this.app.style.width = this.settings.cell_size * this.settings.column_count + 40 + "px";
    this.canvas.height = this.settings.cell_size * this.settings.row_count;
    this.updateBrightnessLabel(Number(this.brightness_slider.value));
    this.renderFrameStrip();
  }

  renderFrameStrip() {
    this.frame_list.innerHTML = "";
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < this.frames.length; i++) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "frame-chip";
      chip.setAttribute("role", "tab");
      chip.dataset.index = String(i);
      chip.textContent = String(i + 1);
      chip.addEventListener("click", () => this.setActiveFrame(i));
      fragment.appendChild(chip);
    }
    this.frame_list.appendChild(fragment);
    this.updateFrameControls();
  }

  updateFrameControls() {
    const total = this.frames.length;
    const displayIndex = this.isPreviewing ? this.previewIndex : this.activeFrameIndex;
    this.frame_counter.textContent = `Frame ${displayIndex + 1} / ${total}`;

    const chips = this.frame_list.querySelectorAll(".frame-chip");
    chips.forEach((chip, idx) => {
      const isActive = !this.isPreviewing && idx === this.activeFrameIndex;
      const isPreviewActive = this.isPreviewing && idx === this.previewIndex;
      chip.classList.toggle("active", isActive);
      chip.classList.toggle("preview-active", isPreviewActive);
      chip.setAttribute("aria-selected", String(isActive || isPreviewActive));
    });

    const targetChip = chips[displayIndex];
    if (targetChip && typeof targetChip.scrollIntoView === "function") {
      targetChip.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    const atMax = total >= MAX_FRAMES;
    this.add_frame_button.disabled = atMax;
    this.duplicate_button.disabled = atMax;
    this.delete_frame_button.disabled = total <= 1;
    this.move_left_button.disabled = this.activeFrameIndex <= 0;
    this.move_right_button.disabled = this.activeFrameIndex >= total - 1;
  }

  updateBrightnessLabel(value) {
    if (value <= 0) {
      this.brightness_value.textContent = "Off";
    } else {
      this.brightness_value.textContent = `${Math.round((value / 255) * 100)}%`;
    }
  }

  handleBrightnessInput() {
    const value = Number(this.brightness_slider.value);
    this.updateBrightnessLabel(value);
    if (this.brightnessTimer !== null) {
      window.clearTimeout(this.brightnessTimer);
    }
    this.brightnessTimer = window.setTimeout(() => {
      this.brightnessTimer = null;
      this.sendBrightness(value);
    }, 120);
  }

  async sendBrightness(value) {
    try {
      const response = await fetch(this.settings.api_endpoint + "/brightness/" + value, {
        method: "POST",
      });
      if (!response.ok) {
        return;
      }
      const status = await response.json();
      this.applyStatus(status);
    } catch (err) {
      console.warn("Failed to update brightness:", err);
    }
  }

  applyStatus(status) {
    if (!status || typeof status !== "object") {
      return;
    }
    if (typeof status.brightness === "number") {
      this.brightness_slider.value = String(status.brightness);
      this.updateBrightnessLabel(status.brightness);
    }
    if (typeof status.activeId === "number") {
      this.gallery.setActiveId(status.activeId);
    }
  }

  async fetchStatus() {
    try {
      const response = await fetch(this.settings.api_endpoint + "/status");
      if (!response.ok) {
        return;
      }
      const status = await response.json();
      this.applyStatus(status);
    } catch (err) {
      console.warn("Failed to fetch matrix status:", err);
    }
  }

  togglePreview() {
    if (this.isPreviewing) {
      this.stopPreview();
    } else {
      this.startPreview();
    }
  }

  startPreview() {
    this.stopPreview();
    if (!this.frames.some((frame) => !frame.empty())) {
      alert("Draw at least one frame to preview");
      return;
    }

    const timing = Math.max(10, parseInt(this.timing_field.value, 10) || 100);
    this.previewFrames = this.frames.slice();
    this.previewIndex = 0;
    this.isPreviewing = true;
    this.preview_button.textContent = "■ Stop Editor Preview";
    this.preview_button.classList.add("active");
    this.canvas.classList.add("previewing");
    this.editor_hint.hidden = true;
    this.preview_status.hidden = false;
    this.updatePreviewStatus();
    this.updateFrameControls();
    this.scheduleRender();

    if (this.previewFrames.length > 1) {
      this.previewTimer = window.setInterval(() => {
        this.previewIndex = (this.previewIndex + 1) % this.previewFrames.length;
        this.updatePreviewStatus();
        this.updateFrameControls();
        this.scheduleRender();
      }, timing);
    }
  }

  updatePreviewStatus() {
    this.preview_status.textContent =
      `Playing frame ${this.previewIndex + 1} / ${this.previewFrames.length} in editor — click canvas to stop`;
  }

  stopPreview() {
    if (this.previewTimer !== null) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
    if (!this.isPreviewing) {
      return;
    }
    this.isPreviewing = false;
    this.previewFrames = [];
    this.previewIndex = 0;
    this.preview_button.textContent = "▶ Play in Editor";
    this.preview_button.classList.remove("active");
    this.canvas.classList.remove("previewing");
    this.editor_hint.hidden = false;
    this.preview_status.hidden = true;
    this.updateFrameControls();
    this.scheduleRender();
  }

  addFrame() {
    this.stopPreview();
    if (this.frames.length >= MAX_FRAMES) {
      return;
    }
    const insertAt = this.activeFrameIndex + 1;
    this.frames.splice(insertAt, 0, this.createFrame());
    this.activeFrameIndex = insertAt;
    this.grid = this.frames[insertAt];
    this.renderFrameStrip();
    this.scheduleRender();
  }

  duplicateCurrentFrame() {
    this.stopPreview();
    if (this.frames.length >= MAX_FRAMES) {
      return;
    }
    const insertAt = this.activeFrameIndex + 1;
    const copy = this.createFrame();
    copy.copyFrom(this.frames[this.activeFrameIndex]);
    this.frames.splice(insertAt, 0, copy);
    this.activeFrameIndex = insertAt;
    this.grid = this.frames[insertAt];
    this.renderFrameStrip();
    this.scheduleRender();
  }

  deleteCurrentFrame() {
    this.stopPreview();
    if (this.frames.length <= 1) {
      return;
    }
    this.frames.splice(this.activeFrameIndex, 1);
    if (this.activeFrameIndex >= this.frames.length) {
      this.activeFrameIndex = this.frames.length - 1;
    }
    this.grid = this.frames[this.activeFrameIndex];
    this.renderFrameStrip();
    this.scheduleRender();
  }

  moveCurrentFrame(delta) {
    this.stopPreview();
    const target = this.activeFrameIndex + delta;
    if (target < 0 || target >= this.frames.length) {
      return;
    }
    const [frame] = this.frames.splice(this.activeFrameIndex, 1);
    this.frames.splice(target, 0, frame);
    this.activeFrameIndex = target;
    this.grid = this.frames[target];
    this.renderFrameStrip();
    this.scheduleRender();
  }

  setImportStatus(message) {
    if (this.import_status) {
      this.import_status.textContent = message;
    }
  }

  getImportOptions() {
    const mode = this.import_mode ? this.import_mode.value : "replace";
    const fit = this.import_fit ? this.import_fit.value : "contain";
    const sampling = this.import_sampling ? this.import_sampling.value : "auto";
    const rawMax = this.import_max_frames ? parseInt(this.import_max_frames.value, 10) : MAX_FRAMES;
    const maxFrames = Math.min(MAX_FRAMES, Math.max(1, Number.isFinite(rawMax) ? rawMax : MAX_FRAMES));
    if (this.import_max_frames) {
      this.import_max_frames.value = String(maxFrames);
    }
    return { mode, fit, sampling, maxFrames };
  }

  async handleLocalFileImport(e) {
    if (!e.target.files || !e.target.files.length) {
      return;
    }
    const files = sortFilesNaturally(e.target.files);
    e.target.value = "";
    await this.importFiles(files);
  }

  async handleDroppedFiles(e) {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) {
      return;
    }
    const files = sortFilesNaturally(e.dataTransfer.files);
    await this.importFiles(files);
  }

  decodeStaticImageToRgba(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width <= 0 || height <= 0) {
            throw new Error(`Invalid image dimensions in "${file.name}"`);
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
        reject(new Error(`Failed to decode image "${file.name}"`));
      };
      img.src = url;
    });
  }

  async importFiles(files, overrides = {}) {
    if (!files || files.length === 0) {
      return;
    }
    this.stopPreview();
    const opts = { ...this.getImportOptions(), ...overrides };
    const cols = this.settings.column_count;
    const rows = this.settings.row_count;
    const decodedFrames = [];
    const delayEntries = [];

    this.setImportStatus(`Decoding ${files.length} file(s)...`);

    try {
      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        if (isGif(bytes)) {
          const decoded = decodeGif(bytes);
          for (const frame of decoded.frames) {
            decodedFrames.push({
              rgba: frame.rgba,
              width: frame.width,
              height: frame.height,
              delayMs: frame.delayMs,
            });
            delayEntries.push({ delayMs: frame.delayMs });
          }
        } else {
          const imgFrame = await this.decodeStaticImageToRgba(file);
          decodedFrames.push({ ...imgFrame, delayMs: 0 });
        }
      }
    } catch (err) {
      console.error("Failed to import file(s):", err);
      this.setImportStatus(`Import failed: ${err.message || "invalid image file"}`);
      alert("Failed to import image / GIF file");
      return;
    }

    if (decodedFrames.length === 0) {
      this.setImportStatus("No frames found in selected file(s).");
      return;
    }

    const baseName = files[0].name.replace(/\.[^.]+$/, "") || "Import";
    const first = decodedFrames[0];
    const hasGifTiming = delayEntries.length > 0;
    const previewTiming = hasGifTiming ? estimateGifTiming(delayEntries) : 100;
    const sameCropDims =
      this.lastImportCrop &&
      this.lastImportCropSize &&
      this.lastImportCropSize.width === first.width &&
      this.lastImportCropSize.height === first.height;

    let activeCrop = null;
    if (overrides.forceCrop || (!overrides.skipCropPrompt && first.width !== first.height)) {
      const choice = await this.cropModal.open({
        name: baseName,
        frames: decodedFrames,
        width: first.width,
        height: first.height,
        timing: previewTiming,
        sampling: opts.sampling,
        initialCrop: overrides.forceCrop && sameCropDims ? this.lastImportCrop : null,
      });

      if (choice.action === "cancel") {
        this.setImportStatus("Import cancelled.");
        return;
      }

      if (choice.action === "crop") {
        activeCrop = choice.crop;
        opts.sampling = choice.sampling;
        if (this.import_sampling) {
          this.import_sampling.value = choice.sampling;
        }
        this.lastImportCrop = choice.crop;
        this.lastImportCropSize = { width: first.width, height: first.height };
      } else {
        opts.fit = "contain";
        opts.sampling = choice.sampling;
        if (this.import_fit) {
          this.import_fit.value = "contain";
        }
        if (this.import_sampling) {
          this.import_sampling.value = choice.sampling;
        }
        this.lastImportCrop = null;
        this.lastImportCropSize = null;
      }
    } else if (overrides.useSavedCrop && sameCropDims) {
      activeCrop = this.lastImportCrop;
    } else {
      this.lastImportCrop = null;
      this.lastImportCropSize = null;
    }

    const rawFrames = decodedFrames.map((frame) =>
      rgbaToMatrixFrame(frame.rgba, frame.width, frame.height, cols, rows, {
        fit: opts.fit,
        sampling: opts.sampling,
        crop:
          activeCrop && frame.width === first.width && frame.height === first.height
            ? activeCrop
            : null,
      }),
    );

    const sampled = sampleFrames(rawFrames, opts.maxFrames);
    const baseTiming = hasGifTiming
      ? previewTiming
      : Math.min(20000, Math.max(10, parseInt(this.timing_field.value, 10) || 100));
    const timing = Math.min(20000, Math.max(10, Math.round(baseTiming * sampled.scale)));

    const result = await this.importDecodedAnimation({
      name: baseName,
      timing: opts.mode === "append" && !hasGifTiming ? this.timing_field.value : timing,
      frames: sampled.frames,
      mode: opts.mode,
    });

    this.lastImportFiles = files;
    if (this.import_reapply_button) {
      this.import_reapply_button.disabled = false;
    }
    if (this.import_crop_button) {
      this.import_crop_button.disabled = false;
    }

    const parts = [];
    if (opts.mode === "append") {
      parts.push(`Appended ${result.imported} frame(s) (total ${result.totalFrames})`);
    } else {
      parts.push(`Imported ${result.imported} frame(s)`);
    }
    if (activeCrop) {
      parts.push(`cropped ${activeCrop.width}×${activeCrop.height}`);
    }
    if (rawFrames.length > sampled.frames.length) {
      parts.push(`sampled from ${rawFrames.length}`);
    }
    if (result.dropped > 0) {
      parts.push(`${result.dropped} skipped (255 frame limit)`);
    }
    if (hasGifTiming && opts.mode !== "append") {
      parts.push(`${result.timing} ms`);
    }
    this.setImportStatus(parts.join(" · ") + ".");
  }

  async importDecodedAnimation({ name, timing, frames, mode = "replace" }) {
    if (!Array.isArray(frames) || frames.length === 0) {
      return { imported: 0, totalFrames: this.frames.length, timing: 100, dropped: 0 };
    }
    this.stopPreview();
    const safeTiming = Math.min(20000, Math.max(10, parseInt(timing, 10) || 100));
    const safeName = String(name || "Import").trim() || "Import";

    if (mode === "append") {
      const replaceSingleEmpty = this.frames.length === 1 && this.frames[0].empty();
      const baseFrames = replaceSingleEmpty ? [] : this.frames.slice();
      const available = Math.max(0, MAX_FRAMES - baseFrames.length);
      const toAdd = frames.slice(0, available);
      const dropped = frames.length - toAdd.length;
      const startIndex = baseFrames.length;

      for (const frameData of toAdd) {
        const grid = this.createFrame();
        grid.import(frameData);
        baseFrames.push(grid);
      }

      if (baseFrames.length === 0) {
        baseFrames.push(this.createFrame());
      }

      this.frames = baseFrames;
      if (replaceSingleEmpty && !this.name_field.value.trim()) {
        this.name_field.value = safeName;
      }
      this.activeFrameIndex = Math.min(startIndex, this.frames.length - 1);
      this.grid = this.frames[this.activeFrameIndex];
      this.renderFrameStrip();
      this.scheduleRender();
      return {
        imported: toAdd.length,
        totalFrames: this.frames.length,
        timing: parseInt(this.timing_field.value, 10) || safeTiming,
        dropped,
      };
    }

    const toLoad = frames.slice(0, MAX_FRAMES);
    const dropped = frames.length - toLoad.length;
    this.id = undefined;
    this.name_field.value = safeName;
    this.timing_field.value = safeTiming;
    this.frames = toLoad.map((frameData) => {
      const grid = this.createFrame();
      grid.import(frameData);
      return grid;
    });
    this.activeFrameIndex = 0;
    this.grid = this.frames[0];
    this.renderFrameStrip();
    this.scheduleRender();
    return {
      imported: toLoad.length,
      totalFrames: this.frames.length,
      timing: safeTiming,
      dropped,
    };
  }

  async save() {
    const dump = this.export();

    if (dump.name.trim().length <= 0) {
      alert("You have to give your sketch a name");
      return;
    }

    if (Number.isNaN(dump.timing) || dump.timing < 10 || dump.timing > 20000) {
      alert("Please choose a timing between 10 and 20000");
      return;
    }

    if (dump.data.length === 0) {
      alert("At least one Frame has to contain data");
      return;
    }

    let body;
    try {
      body = encodePmx(dump, this.settings.column_count, this.settings.row_count);
    } catch (err) {
      console.error("Failed to encode PMX payload:", err);
      alert("Error during save");
      return;
    }

    try {
      const response = await fetch(this.settings.api_endpoint + "/save", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
        },
        body,
      });
      if (!response.ok) {
        alert("Error during save");
        return;
      }
      await this.gallery.fetch();
      await this.fetchStatus();
    } catch (err) {
      console.error("Save request failed:", err);
      alert("Error during save");
    }
  }

  export() {
    if (!this.frames.some((frame) => !frame.empty())) {
      return {
        id: this.id || this.gallery.getNextId(),
        name: this.name_field.value,
        timing: parseInt(this.timing_field.value, 10),
        frame_amount: 0,
        data: [],
      };
    }

    const exportedFrames = this.frames.slice(0, MAX_FRAMES).map((frame) => frame.export());
    return {
      id: this.id || this.gallery.getNextId(),
      name: this.name_field.value,
      timing: parseInt(this.timing_field.value, 10),
      frame_amount: exportedFrames.length,
      data: exportedFrames,
    };
  }

  clear() {
    this.stopPreview();
    this.id = undefined;
    this.name_field.value = "";
    this.timing_field.value = 100;
    this.frames = [this.createFrame()];
    this.activeFrameIndex = 0;
    this.grid = this.frames[0];
    this.renderFrameStrip();
    this.scheduleRender();
  }

  setActiveFrame(index) {
    this.stopPreview();
    const clamped = Math.min(this.frames.length - 1, Math.max(0, index));
    this.activeFrameIndex = clamped;
    this.grid = this.frames[clamped];
    this.updateFrameControls();
    this.scheduleRender();
  }

  scheduleRender() {
    if (this.renderScheduled) {
      return;
    }
    this.renderScheduled = true;
    requestAnimationFrame(() => {
      this.renderScheduled = false;
      this.render();
    });
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.isPreviewing && this.previewFrames.length > 0) {
      this.previewFrames[this.previewIndex].draw(this.ctx);
      return;
    }
    this.grid.update(this.mouse, this.ctx, this.swatch.color);
  }

  run() {
    this.scheduleRender();
    this.gallery.fetch();
    this.fetchStatus();
    this.awtrix.loadKey();
  }

  import(save) {
    this.stopPreview();
    this.id = save.id;
    this.name_field.value = save.name ?? "";
    this.timing_field.value = save.timing ?? 100;
    const rawFrames = Array.isArray(save.data) ? save.data : [];
    const count = Math.min(save.frame_amount || rawFrames.length, rawFrames.length, MAX_FRAMES);
    if (count > 0) {
      this.frames = [];
      for (let i = 0; i < count; i++) {
        const grid = this.createFrame();
        grid.import(rawFrames[i]);
        this.frames.push(grid);
      }
    } else {
      this.frames = [this.createFrame()];
    }
    this.activeFrameIndex = 0;
    this.grid = this.frames[0];
    this.renderFrameStrip();
    this.scheduleRender();
  }
}

const app = App.getInstance();

export default app;
