import { Grid } from "./Grid.mjs";
import { Swatch } from "./Swatch.mjs";
import { MouseTracker } from "./MTra.mjs";
import { Gallery } from "./Gallery.mjs";

class App {
  instance = undefined;
  renderScheduled = false;

  settings = {
    row_count: 16,
    column_count: 16,
    cell_size: undefined,
    colors: ["#35D461", "#F9E104", "#F99D07", "#882FF6", "#37B6F6"],
    api_endpoint: "",
  };

  constructor() {
    this.registerNodes();
    this.mouse = new MouseTracker(this.canvas, () => this.scheduleRender());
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

    this.registerEventHandlers();

    this.ctx = this.canvas.getContext("2d");
  }

  registerEventHandlers() {
    this.image_loader.addEventListener(
      "change",
      (e) => this.grid.importFromImage(e, () => this.scheduleRender()),
      false,
    );
    this.save_button.addEventListener("click", () => this.save());
    this.clear_button.addEventListener("click", () => this.clear());
    this.frame_selectors.forEach((el) =>
      el.addEventListener("click", () => this.setActiveFrame(Number(el.dataset.frame))),
    );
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
    this.grid = this.frames[0];
    this.swatch = new Swatch(this.settings.colors);

    this.canvas.width = this.settings.cell_size * this.settings.column_count;
    this.app.style.width = this.settings.cell_size * this.settings.column_count + 40 + "px";
    this.canvas.height = this.settings.cell_size * this.settings.row_count;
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

    const body = JSON.stringify(dump);
    if (body.length > 4000) {
      alert("File too big for arduino webserver, please upload it directly");
      const blob = new Blob([body], { type: "text/plain" });
      const fileURL = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      downloadLink.href = fileURL;
      downloadLink.download = dump.id;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      URL.revokeObjectURL(fileURL);
      downloadLink.remove();
      return;
    }

    try {
      const response = await fetch(this.settings.api_endpoint + "/save", {
        method: "POST",
        body,
      });
      if (!response.ok) {
        alert("Error during save");
        return;
      }
      await this.gallery.fetch();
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
    this.grid = this.frames[id - 1];
    this.frame_selectors.forEach((el) => {
      el.checked = Number(el.dataset.frame) === id;
    });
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
    this.grid.update(this.mouse, this.ctx, this.swatch.color);
  }

  run() {
    this.scheduleRender();
    this.gallery.fetch();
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
