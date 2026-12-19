export class CellIndex {
  cell_index;
  lastX = -1;
  lastY = -1;

  constructor() {
    this.cell_index = document.querySelector("#cell-index");
  }

  update(x, y) {
    if (!this.cell_index || (this.lastX === x && this.lastY === y)) {
      return;
    }
    this.lastX = x;
    this.lastY = y;
    this.cell_index.textContent = `${x}, ${y}`;
  }
}
