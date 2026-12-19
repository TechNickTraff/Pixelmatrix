import { Cell } from "./Cell.mjs";
import { CellIndex } from "./CellI.mjs";

export class Grid {
  constructor(row_count, column_count, cell_size, trackCellIndex = true) {
    this.cell_index = trackCellIndex ? new CellIndex() : null;
    this.row_count = row_count;
    this.column_count = column_count;
    this.cell_size = cell_size;
    this.hoveredCell = null;

    this.cells = [];
    for (let y = 0; y < this.row_count; y++) {
      const row = [];
      for (let x = 0; x < this.column_count; x++) {
        row.push(new Cell(x, y, cell_size));
      }
      this.cells.push(row);
    }
  }

  update(mouse, ctx, activeColor) {
    if (this.hoveredCell) {
      this.hoveredCell.onUnhover();
      this.hoveredCell = null;
    }

    if (mouse.x !== undefined && mouse.y !== undefined) {
      const x = Math.floor(mouse.x / this.cell_size);
      const y = Math.floor(mouse.y / this.cell_size);

      if (x >= 0 && x < this.column_count && y >= 0 && y < this.row_count) {
        const cell = this.cells[y][x];
        cell.onHover();
        this.hoveredCell = cell;

        if (this.cell_index) {
          this.cell_index.update(x, y);
        }

        if (mouse.isDown) {
          cell.onClick(activeColor);
        }
      }
    }

    this.draw(ctx);
  }

  draw(ctx) {
    for (let y = 0; y < this.row_count; y++) {
      for (let x = 0; x < this.column_count; x++) {
        this.cells[y][x].draw(ctx);
      }
    }
  }

  empty() {
    return this.cells.flat().every((cell) => cell.empty());
  }

  export() {
    return this.cells.flat().map((e) => e.color);
  }

  import(data) {
    for (let y = 0; y < this.row_count; y++) {
      for (let x = 0; x < this.column_count; x++) {
        this.cells[y][x].color = data[y * this.column_count + x] || "#000000";
      }
    }
  }

  copyFrom(otherGrid) {
    for (let y = 0; y < this.row_count; y++) {
      for (let x = 0; x < this.column_count; x++) {
        this.cells[y][x].color = otherGrid.cells[y][x].color;
      }
    }
  }

  importFromImage(e, onComplete) {
    if (!e.target.files || !e.target.files.length) {
      return;
    }

    const componentToHex = (c) => {
      const hex = c.toString(16);
      return hex.length === 1 ? "0" + hex : hex;
    };

    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const offCanvas = document.createElement("canvas");
        offCanvas.width = this.column_count;
        offCanvas.height = this.row_count;
        const offCtx = offCanvas.getContext("2d");
        offCtx.imageSmoothingEnabled = img.width > this.column_count || img.height > this.row_count;

        offCtx.fillStyle = "#000000";
        offCtx.fillRect(0, 0, offCanvas.width, offCanvas.height);

        const hRatio = offCanvas.width / img.width;
        const vRatio = offCanvas.height / img.height;
        const ratio = Math.min(hRatio, vRatio);
        const drawWidth = img.width * ratio;
        const drawHeight = img.height * ratio;
        const centerShiftX = (offCanvas.width - drawWidth) / 2;
        const centerShiftY = (offCanvas.height - drawHeight) / 2;

        offCtx.drawImage(
          img,
          0,
          0,
          img.width,
          img.height,
          centerShiftX,
          centerShiftY,
          drawWidth,
          drawHeight,
        );

        const pixels = offCtx.getImageData(0, 0, this.column_count, this.row_count).data;
        for (let y = 0; y < this.row_count; y++) {
          for (let x = 0; x < this.column_count; x++) {
            const idx = (y * this.column_count + x) * 4;
            const r = pixels[idx];
            const g = pixels[idx + 1];
            const b = pixels[idx + 2];
            this.cells[y][x].color = `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`;
          }
        }

        if (onComplete) {
          onComplete();
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }
}
