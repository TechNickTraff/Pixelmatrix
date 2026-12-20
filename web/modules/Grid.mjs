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
}
