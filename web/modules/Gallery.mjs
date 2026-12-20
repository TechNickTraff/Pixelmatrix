import { Grid } from "./Grid.mjs";
import { decodePmx } from "./PmxCodec.mjs";

export class Gallery {
  elements = [];
  activeId = null;

  constructor(app) {
    this.app = app;
    this.registerNodes();
  }

  registerNodes() {
    this.gallery = document.querySelector("#gallery");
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

      const deleteBtn = this.createDeleteIcon();
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.delete(element);
      });

      actions.appendChild(playBtn);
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
