import { Grid } from "./Grid.mjs";
import { Swatch } from "./Swatch.mjs";
import { MouseTracker } from "./MTra.mjs";
import { Gallery } from "./Gallery.mjs";
import { encodePmx } from "./PmxCodec.mjs";

class App {
  instance = undefined;
  renderScheduled = false;
  activeFrameIndex = 0;
  isPreviewing = false;
  previewTimer = null;
  previewFrames = [];
  previewIndex = 0;
  brightnessTimer = null;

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
    this.frame_selectors = document.querySelectorAll(".frame-selector");
    this.brightness_slider = document.querySelector("#brightness");
    this.brightness_value = document.querySelector("#brightness-value");
    this.preview_button = document.querySelector("#preview-toggle");
    this.duplicate_button = document.querySelector("#duplicate-frame");
    this.editor_hint = document.querySelector("#editor-hint");
    this.preview_status = document.querySelector("#preview-status");

    this.registerEventHandlers();

    this.ctx = this.canvas.getContext("2d");
  }

  registerEventHandlers() {
    this.image_loader.addEventListener(
      "change",
      (e) => {
        this.stopPreview();
        this.grid.importFromImage(e, () => this.scheduleRender());
      },
      false,
    );
    this.save_button.addEventListener("click", () => this.save());
    this.clear_button.addEventListener("click", () => this.clear());
    this.frame_selectors.forEach((el) =>
      el.addEventListener("click", () => this.setActiveFrame(Number(el.dataset.frame))),
    );
    this.preview_button.addEventListener("click", () => this.togglePreview());
    this.duplicate_button.addEventListener("click", () => this.duplicateCurrentFrame());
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

    this.frames = Array(5);
    for (let i = 0; i < this.frames.length; i++) {
      this.frames[i] = new Grid(this.settings.row_count, this.settings.column_count, this.settings.cell_size);
    }
    this.activeFrameIndex = 0;
    this.grid = this.frames[0];
    this.swatch = new Swatch(this.settings.colors);

    this.canvas.width = this.settings.cell_size * this.settings.column_count;
    this.app.style.width = this.settings.cell_size * this.settings.column_count + 40 + "px";
    this.canvas.height = this.settings.cell_size * this.settings.row_count;
    this.updateBrightnessLabel(Number(this.brightness_slider.value));
    this.duplicate_button.disabled = false;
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
    const filled = this.frames.filter((frame) => !frame.empty());
    if (filled.length === 0) {
      alert("Draw at least one frame to preview");
      return;
    }

    const timing = Math.max(10, parseInt(this.timing_field.value, 10) || 100);
    this.previewFrames = filled;
    this.previewIndex = 0;
    this.isPreviewing = true;
    this.preview_button.textContent = "■ Stop Editor Preview";
    this.preview_button.classList.add("active");
    this.canvas.classList.add("previewing");
    this.editor_hint.hidden = true;
    this.preview_status.hidden = false;
    this.scheduleRender();

    if (filled.length > 1) {
      this.previewTimer = window.setInterval(() => {
        this.previewIndex = (this.previewIndex + 1) % this.previewFrames.length;
        this.scheduleRender();
      }, timing);
    }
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
    this.scheduleRender();
  }

  duplicateCurrentFrame() {
    this.stopPreview();
    const nextIndex = this.activeFrameIndex + 1;
    if (nextIndex >= this.frames.length) {
      return;
    }
    this.frames[nextIndex].copyFrom(this.frames[this.activeFrameIndex]);
    this.setActiveFrame(nextIndex + 1);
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
    const filled_frames = this.frames.filter((frame) => !frame.empty()).map((frame) => frame.export());

    return {
      id: this.id || this.gallery.getNextId(),
      name: this.name_field.value,
      timing: parseInt(this.timing_field.value, 10),
      frame_amount: filled_frames.length,
      data: filled_frames,
    };
  }

  clear() {
    this.stopPreview();
    this.id = undefined;
    this.name_field.value = "";
    this.timing_field.value = 100;
    this.frames = Array(5);
    for (let i = 0; i < this.frames.length; i++) {
      this.frames[i] = new Grid(this.settings.row_count, this.settings.column_count, this.settings.cell_size);
    }
    this.setActiveFrame(1);
  }

  setActiveFrame(id) {
    this.stopPreview();
    this.activeFrameIndex = id - 1;
    this.grid = this.frames[this.activeFrameIndex];
    this.frame_selectors.forEach((el) => {
      el.checked = Number(el.dataset.frame) === id;
    });
    this.duplicate_button.disabled = id >= this.frames.length;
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
  }

  import(save) {
    this.clear();
    this.id = save.id;
    this.name_field.value = save.name ?? "";
    this.timing_field.value = save.timing ?? 100;
    const count = Math.min(save.frame_amount || 0, this.frames.length);
    for (let i = 0; i < count; i++) {
      this.frames[i].import(save.data[i]);
    }
    this.setActiveFrame(1);
  }
}

const app = App.getInstance();

export default app;
