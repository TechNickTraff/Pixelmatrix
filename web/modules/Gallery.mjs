import { Grid } from "./Grid.mjs";
import { decodePmx } from "./PmxCodec.mjs";

export class Gallery {
  elements = [];

  constructor(app) {
    this.app = app;
    this.registerNodes();
  }

  registerNodes() {
    this.gallery = document.querySelector("#gallery");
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
          const detailResponse = await fetch(this.app.settings.api_endpoint + "/gallery/" + file);
          if (!detailResponse.ok) {
            throw new Error(`Response status: ${detailResponse.status}`);
          }
          const buffer = await detailResponse.arrayBuffer();
          const preset = decodePmx(buffer);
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

  createDeleteIcon() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "delete");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke-width", "1.5");
    svg.setAttribute("viewBox", "0 0 24 24");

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

      const titleBar = document.createElement("div");
      titleBar.className = "title";

      const heading = document.createElement("h5");
      heading.textContent = element.name || "";

      const deleteBtn = this.createDeleteIcon();
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.delete(element);
      });

      titleBar.appendChild(heading);
      titleBar.appendChild(deleteBtn);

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

  import(element) {
    this.app.import(element);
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
