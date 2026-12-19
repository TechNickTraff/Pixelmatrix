export class Swatch {
  constructor(color_array) {
    this.colors = ["#000000", ...color_array];
    this.color = this.colors[1];
    this.activeId = 1;
    this.editingId = null;
    this.registerNodes();
  }

  registerNodes() {
    this.nodes = Array.from(document.getElementsByClassName("swatch-color"));

    this.colorInput = document.createElement("input");
    this.colorInput.type = "color";
    this.colorInput.style.position = "fixed";
    this.colorInput.style.opacity = "0";
    this.colorInput.style.pointerEvents = "none";
    this.colorInput.style.width = "0";
    this.colorInput.style.height = "0";
    this.colorInput.setAttribute("aria-hidden", "true");
    this.colorInput.tabIndex = -1;
    document.body.appendChild(this.colorInput);

    this.colorInput.addEventListener("input", () => {
      if (this.editingId === null) {
        return;
      }
      const id = this.editingId;
      const value = this.colorInput.value;
      this.colors[id] = value;
      this.color = value;
      this.nodes[id].style.background = value;
      this.setActive(id);
    });

    for (let i = 0; i < this.nodes.length; i++) {
      if (i > 0) {
        this.nodes[i].style.background = this.colors[i];
      }
      this.nodes[i].addEventListener("click", (e) => this.handleColorSelect(e, i));
      this.nodes[i].addEventListener("contextmenu", (e) => this.handleColorEdit(e, i));
    }

    this.setActive(this.activeId);
  }

  setActive(id) {
    this.activeId = id;
    for (let i = 0; i < this.nodes.length; i++) {
      this.nodes[i].classList.toggle("active", i === id);
    }
  }

  handleColorSelect(e, id) {
    this.color = this.colors[id];
    this.setActive(id);
  }

  handleColorEdit(e, id) {
    e.preventDefault();
    if (id === 0) {
      return;
    }
    this.editingId = id;
    this.colorInput.value = this.colors[id];
    this.colorInput.click();
  }
}
