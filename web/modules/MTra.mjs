export class MouseTracker {
  x = undefined;
  y = undefined;
  isDown = false;

  constructor(canvas, onChange) {
    this.canvas = canvas;
    this.onChange = onChange;

    this.canvas.addEventListener("pointerdown", (e) => {
      this.isDown = true;
      this.updatePosition(e);
      if (this.onChange) {
        this.onChange();
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      this.updatePosition(e);
      if (this.onChange) {
        this.onChange();
      }
    });

    this.canvas.addEventListener("pointerleave", () => {
      this.x = undefined;
      this.y = undefined;
      if (this.onChange) {
        this.onChange();
      }
    });

    window.addEventListener("pointerup", () => {
      this.isDown = false;
    });

    window.addEventListener("pointercancel", () => {
      this.isDown = false;
    });
  }

  updatePosition(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.clientWidth ? this.canvas.width / this.canvas.clientWidth : 1;
    const scaleY = this.canvas.clientHeight ? this.canvas.height / this.canvas.clientHeight : 1;
    this.x = (e.clientX - rect.left - this.canvas.clientLeft) * scaleX;
    this.y = (e.clientY - rect.top - this.canvas.clientTop) * scaleY;
  }
}
