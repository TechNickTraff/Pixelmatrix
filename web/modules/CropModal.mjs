import { rgbaToMatrixFrame } from "./GifDecoder.mjs";

const MAX_SOURCE_CANVAS_W = 340;
const MAX_SOURCE_CANVAS_H = 260;
const PREVIEW_CELL_SIZE = 10;
const MATRIX_COLS = 16;
const MATRIX_ROWS = 16;

export class CropModal {
  resolver = null;
  frames = [];
  srcWidth = 0;
  srcHeight = 0;
  displayScale = 1;
  cropX = 0;
  cropY = 0;
  cropSize = 1;
  frameIndex = 0;
  timer = null;
  dragging = false;
  dragOffsetX = 0;
  dragOffsetY = 0;
  offCanvas = null;
  offCtx = null;

  constructor() {
    this.dialog = document.querySelector("#crop-dialog");
    this.titleEl = document.querySelector("#crop-title");
    this.subtitleEl = document.querySelector("#crop-subtitle");
    this.sourceCanvas = document.querySelector("#crop-source-canvas");
    this.previewCanvas = document.querySelector("#crop-preview-canvas");
    this.sizeSlider = document.querySelector("#crop-size");
    this.sizeValueEl = document.querySelector("#crop-size-value");
    this.samplingSelect = document.querySelector("#crop-sampling");
    this.centerBtn = document.querySelector("#crop-center");
    this.cancelBtn = document.querySelector("#crop-cancel");
    this.fitBtn = document.querySelector("#crop-fit");
    this.applyBtn = document.querySelector("#crop-apply");

    if (!this.dialog || !this.sourceCanvas || !this.previewCanvas) {
      return;
    }

    this.sourceCtx = this.sourceCanvas.getContext("2d");
    this.previewCtx = this.previewCanvas.getContext("2d");
    this.previewCanvas.width = MATRIX_COLS * PREVIEW_CELL_SIZE;
    this.previewCanvas.height = MATRIX_ROWS * PREVIEW_CELL_SIZE;

    this.offCanvas = document.createElement("canvas");
    this.offCtx = this.offCanvas.getContext("2d");

    this.bindEvents();
  }

  bindEvents() {
    this.sourceCanvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.sourceCanvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    this.sourceCanvas.addEventListener("pointerup", (e) => this.onPointerUp(e));
    this.sourceCanvas.addEventListener("pointercancel", (e) => this.onPointerUp(e));

    this.sizeSlider.addEventListener("input", () => this.onSizeChange());
    this.samplingSelect.addEventListener("change", () => this.render());
    this.centerBtn.addEventListener("click", () => {
      this.resetCropToCenter();
      this.render();
    });

    this.applyBtn.addEventListener("click", () => {
      this.finish({
        action: "crop",
        crop: {
          x: this.cropX,
          y: this.cropY,
          width: this.cropSize,
          height: this.cropSize,
        },
        sampling: this.samplingSelect.value,
      });
    });

    this.fitBtn.addEventListener("click", () => {
      this.finish({
        action: "fit",
        sampling: this.samplingSelect.value,
      });
    });

    this.cancelBtn.addEventListener("click", () => this.finish({ action: "cancel" }));

    this.dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.finish({ action: "cancel" });
    });

    this.dialog.addEventListener("click", (e) => {
      if (e.target === this.dialog) {
        this.finish({ action: "cancel" });
      }
    });
  }

  open({ name, frames, width, height, timing = 100, sampling = "auto", initialCrop = null }) {
    if (!this.dialog || !Array.isArray(frames) || frames.length === 0) {
      return Promise.resolve({ action: "fit", sampling });
    }

    this.stopTimer();
    this.frames = frames;
    this.srcWidth = width;
    this.srcHeight = height;
    this.frameIndex = 0;

    this.offCanvas.width = width;
    this.offCanvas.height = height;

    this.displayScale = Math.min(MAX_SOURCE_CANVAS_W / width, MAX_SOURCE_CANVAS_H / height);
    this.sourceCanvas.width = Math.max(1, Math.round(width * this.displayScale));
    this.sourceCanvas.height = Math.max(1, Math.round(height * this.displayScale));

    this.samplingSelect.value = sampling || "auto";

    const maxSquare = Math.min(width, height);
    if (
      initialCrop &&
      Number(initialCrop.width) >= 1 &&
      Number(initialCrop.height) >= 1
    ) {
      this.cropSize = Math.max(1, Math.min(maxSquare, Math.round(initialCrop.width)));
      this.cropX = this.clamp(Math.floor(Number(initialCrop.x) || 0), 0, width - this.cropSize);
      this.cropY = this.clamp(Math.floor(Number(initialCrop.y) || 0), 0, height - this.cropSize);
      const pct = Math.max(20, Math.min(100, Math.round((this.cropSize / maxSquare) * 100)));
      this.sizeSlider.value = String(pct);
      this.updateSizeLabel();
    } else {
      this.resetCropToCenter();
    }

    const safeName = String(name || "Image").trim() || "Image";
    this.titleEl.textContent = `Crop "${safeName}"`;
    if (width !== height) {
      this.subtitleEl.textContent =
        `Source is ${width}×${height} (not square) — drag the square to choose the 16×16 crop area.`;
    } else {
      this.subtitleEl.textContent =
        `Source is ${width}×${height} — drag the square to adjust the 16×16 crop area.`;
    }

    this.render();

    if (frames.length > 1) {
      const intervalMs = Math.max(30, parseInt(timing, 10) || 100);
      this.timer = window.setInterval(() => {
        this.frameIndex = (this.frameIndex + 1) % this.frames.length;
        this.render();
      }, intervalMs);
    }

    if (!this.dialog.open) {
      this.dialog.showModal();
    }

    return new Promise((resolve) => {
      this.resolver = resolve;
    });
  }

  resetCropToCenter() {
    const maxSquare = Math.min(this.srcWidth, this.srcHeight);
    this.cropSize = maxSquare;
    this.cropX = Math.floor((this.srcWidth - maxSquare) / 2);
    this.cropY = Math.floor((this.srcHeight - maxSquare) / 2);
    this.sizeSlider.value = "100";
    this.updateSizeLabel();
  }

  updateSizeLabel() {
    this.sizeValueEl.textContent = `${this.cropSize}×${this.cropSize} px`;
  }

  onSizeChange() {
    const maxSquare = Math.min(this.srcWidth, this.srcHeight);
    const pct = Number(this.sizeSlider.value) || 100;
    const nextSize = Math.max(1, Math.min(maxSquare, Math.round((maxSquare * pct) / 100)));
    const centerX = this.cropX + this.cropSize / 2;
    const centerY = this.cropY + this.cropSize / 2;

    this.cropSize = nextSize;
    this.cropX = this.clamp(Math.round(centerX - nextSize / 2), 0, this.srcWidth - nextSize);
    this.cropY = this.clamp(Math.round(centerY - nextSize / 2), 0, this.srcHeight - nextSize);
    this.updateSizeLabel();
    this.render();
  }

  pointerToSourceCoords(e) {
    const rect = this.sourceCanvas.getBoundingClientRect();
    const canvasX = ((e.clientX - rect.left) / rect.width) * this.sourceCanvas.width;
    const canvasY = ((e.clientY - rect.top) / rect.height) * this.sourceCanvas.height;
    return {
      x: canvasX / this.displayScale,
      y: canvasY / this.displayScale,
    };
  }

  onPointerDown(e) {
    const pt = this.pointerToSourceCoords(e);
    const inside =
      pt.x >= this.cropX &&
      pt.x <= this.cropX + this.cropSize &&
      pt.y >= this.cropY &&
      pt.y <= this.cropY + this.cropSize;

    if (inside) {
      this.dragOffsetX = pt.x - this.cropX;
      this.dragOffsetY = pt.y - this.cropY;
    } else {
      this.dragOffsetX = this.cropSize / 2;
      this.dragOffsetY = this.cropSize / 2;
      this.cropX = this.clamp(Math.round(pt.x - this.dragOffsetX), 0, this.srcWidth - this.cropSize);
      this.cropY = this.clamp(Math.round(pt.y - this.dragOffsetY), 0, this.srcHeight - this.cropSize);
      this.render();
    }

    this.dragging = true;
    this.sourceCanvas.setPointerCapture(e.pointerId);
  }

  onPointerMove(e) {
    if (!this.dragging) {
      return;
    }
    const pt = this.pointerToSourceCoords(e);
    const nextX = this.clamp(Math.round(pt.x - this.dragOffsetX), 0, this.srcWidth - this.cropSize);
    const nextY = this.clamp(Math.round(pt.y - this.dragOffsetY), 0, this.srcHeight - this.cropSize);
    if (nextX !== this.cropX || nextY !== this.cropY) {
      this.cropX = nextX;
      this.cropY = nextY;
      this.render();
    }
  }

  onPointerUp(e) {
    if (!this.dragging) {
      return;
    }
    this.dragging = false;
    if (this.sourceCanvas.hasPointerCapture(e.pointerId)) {
      this.sourceCanvas.releasePointerCapture(e.pointerId);
    }
  }

  clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  render() {
    const frame = this.frames[this.frameIndex];
    if (!frame) {
      return;
    }

    const w = this.sourceCanvas.width;
    const h = this.sourceCanvas.height;

    const imageData = new ImageData(new Uint8ClampedArray(frame.rgba), frame.width, frame.height);
    if (this.offCanvas.width !== frame.width || this.offCanvas.height !== frame.height) {
      this.offCanvas.width = frame.width;
      this.offCanvas.height = frame.height;
    }
    this.offCtx.putImageData(imageData, 0, 0);

    this.sourceCtx.clearRect(0, 0, w, h);
    this.sourceCtx.imageSmoothingEnabled = frame.width > w || frame.height > h;
    this.sourceCtx.drawImage(this.offCanvas, 0, 0, frame.width, frame.height, 0, 0, w, h);

    const sx = this.cropX * this.displayScale;
    const sy = this.cropY * this.displayScale;
    const sw = this.cropSize * this.displayScale;
    const sh = this.cropSize * this.displayScale;

    this.sourceCtx.fillStyle = "rgba(0, 0, 0, 0.55)";
    this.sourceCtx.fillRect(0, 0, w, sy);
    this.sourceCtx.fillRect(0, sy + sh, w, h - (sy + sh));
    this.sourceCtx.fillRect(0, sy, sx, sh);
    this.sourceCtx.fillRect(sx + sw, sy, w - (sx + sw), sh);

    this.sourceCtx.strokeStyle = "#ffffff";
    this.sourceCtx.lineWidth = 1;
    this.sourceCtx.strokeRect(sx + 1.5, sy + 1.5, Math.max(0, sw - 3), Math.max(0, sh - 3));

    this.sourceCtx.strokeStyle = "#3197EE";
    this.sourceCtx.lineWidth = 3;
    this.sourceCtx.strokeRect(sx + 0.5, sy + 0.5, Math.max(0, sw - 1), Math.max(0, sh - 1));

    const crop = {
      x: this.cropX,
      y: this.cropY,
      width: this.cropSize,
      height: this.cropSize,
    };
    const matrix = rgbaToMatrixFrame(
      frame.rgba,
      frame.width,
      frame.height,
      MATRIX_COLS,
      MATRIX_ROWS,
      { crop, sampling: this.samplingSelect.value },
    );

    this.previewCtx.fillStyle = "#000000";
    this.previewCtx.fillRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    for (let y = 0; y < MATRIX_ROWS; y++) {
      for (let x = 0; x < MATRIX_COLS; x++) {
        this.previewCtx.fillStyle = matrix[y * MATRIX_COLS + x];
        this.previewCtx.fillRect(
          x * PREVIEW_CELL_SIZE + 0.5,
          y * PREVIEW_CELL_SIZE + 0.5,
          PREVIEW_CELL_SIZE - 1,
          PREVIEW_CELL_SIZE - 1,
        );
      }
    }
  }

  stopTimer() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  finish(result) {
    this.stopTimer();
    this.dragging = false;
    if (this.dialog.open) {
      this.dialog.close();
    }
    const resolve = this.resolver;
    this.resolver = null;
    if (resolve) {
      resolve(result);
    }
  }
}
