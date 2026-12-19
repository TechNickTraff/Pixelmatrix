(function () {
  'use strict';

  function _arrayLikeToArray(r, a) {
    (null == a || a > r.length) && (a = r.length);
    for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e];
    return n;
  }
  function _arrayWithHoles(r) {
    if (Array.isArray(r)) return r;
  }
  function _arrayWithoutHoles(r) {
    if (Array.isArray(r)) return _arrayLikeToArray(r);
  }
  function asyncGeneratorStep(n, t, e, r, o, a, c) {
    try {
      var i = n[a](c),
        u = i.value;
    } catch (n) {
      return void e(n);
    }
    i.done ? t(u) : Promise.resolve(u).then(r, o);
  }
  function _asyncToGenerator(n) {
    return function () {
      var t = this,
        e = arguments;
      return new Promise(function (r, o) {
        var a = n.apply(t, e);
        function _next(n) {
          asyncGeneratorStep(a, r, o, _next, _throw, "next", n);
        }
        function _throw(n) {
          asyncGeneratorStep(a, r, o, _next, _throw, "throw", n);
        }
        _next(undefined);
      });
    };
  }
  function _classCallCheck(a, n) {
    if (!(a instanceof n)) throw new TypeError("Cannot call a class as a function");
  }
  function _defineProperties(e, r) {
    for (var t = 0; t < r.length; t++) {
      var o = r[t];
      o.enumerable = o.enumerable || false, o.configurable = true, "value" in o && (o.writable = true), Object.defineProperty(e, _toPropertyKey(o.key), o);
    }
  }
  function _createClass(e, r, t) {
    return r && _defineProperties(e.prototype, r), t && _defineProperties(e, t), Object.defineProperty(e, "prototype", {
      writable: false
    }), e;
  }
  function _createForOfIteratorHelper(r, e) {
    var t = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (!t) {
      if (Array.isArray(r) || (t = _unsupportedIterableToArray(r)) || e) {
        t && (r = t);
        var n = 0,
          F = function () {};
        return {
          s: F,
          n: function () {
            return n >= r.length ? {
              done: true
            } : {
              done: false,
              value: r[n++]
            };
          },
          e: function (r) {
            throw r;
          },
          f: F
        };
      }
      throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
    }
    var o,
      a = true,
      u = false;
    return {
      s: function () {
        t = t.call(r);
      },
      n: function () {
        var r = t.next();
        return a = r.done, r;
      },
      e: function (r) {
        u = true, o = r;
      },
      f: function () {
        try {
          a || null == t.return || t.return();
        } finally {
          if (u) throw o;
        }
      }
    };
  }
  function _defineProperty(e, r, t) {
    return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
      value: t,
      enumerable: true,
      configurable: true,
      writable: true
    }) : e[r] = t, e;
  }
  function _iterableToArray(r) {
    if ("undefined" != typeof Symbol && null != r[Symbol.iterator] || null != r["@@iterator"]) return Array.from(r);
  }
  function _iterableToArrayLimit(r, l) {
    var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (null != t) {
      var e,
        n,
        i,
        u,
        a = [],
        f = true,
        o = false;
      try {
        if (i = (t = t.call(r)).next, 0 === l) ; else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l); f = !0);
      } catch (r) {
        o = true, n = r;
      } finally {
        try {
          if (!f && null != t.return && (u = t.return(), Object(u) !== u)) return;
        } finally {
          if (o) throw n;
        }
      }
      return a;
    }
  }
  function _nonIterableRest() {
    throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _nonIterableSpread() {
    throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function ownKeys(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function (r) {
        return Object.getOwnPropertyDescriptor(e, r).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread2(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys(Object(t), true).forEach(function (r) {
        _defineProperty(e, r, t[r]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) {
        Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r));
      });
    }
    return e;
  }
  function _regeneratorRuntime() {
    _regeneratorRuntime = function () {
      return e;
    };
    var t,
      e = {},
      r = Object.prototype,
      n = r.hasOwnProperty,
      o = Object.defineProperty || function (t, e, r) {
        t[e] = r.value;
      },
      i = "function" == typeof Symbol ? Symbol : {},
      a = i.iterator || "@@iterator",
      c = i.asyncIterator || "@@asyncIterator",
      u = i.toStringTag || "@@toStringTag";
    function define(t, e, r) {
      return Object.defineProperty(t, e, {
        value: r,
        enumerable: true,
        configurable: true,
        writable: true
      }), t[e];
    }
    try {
      define({}, "");
    } catch (t) {
      define = function (t, e, r) {
        return t[e] = r;
      };
    }
    function wrap(t, e, r, n) {
      var i = e && e.prototype instanceof Generator ? e : Generator,
        a = Object.create(i.prototype),
        c = new Context(n || []);
      return o(a, "_invoke", {
        value: makeInvokeMethod(t, r, c)
      }), a;
    }
    function tryCatch(t, e, r) {
      try {
        return {
          type: "normal",
          arg: t.call(e, r)
        };
      } catch (t) {
        return {
          type: "throw",
          arg: t
        };
      }
    }
    e.wrap = wrap;
    var h = "suspendedStart",
      l = "suspendedYield",
      f = "executing",
      s = "completed",
      y = {};
    function Generator() {}
    function GeneratorFunction() {}
    function GeneratorFunctionPrototype() {}
    var p = {};
    define(p, a, function () {
      return this;
    });
    var d = Object.getPrototypeOf,
      v = d && d(d(values([])));
    v && v !== r && n.call(v, a) && (p = v);
    var g = GeneratorFunctionPrototype.prototype = Generator.prototype = Object.create(p);
    function defineIteratorMethods(t) {
      ["next", "throw", "return"].forEach(function (e) {
        define(t, e, function (t) {
          return this._invoke(e, t);
        });
      });
    }
    function AsyncIterator(t, e) {
      function invoke(r, o, i, a) {
        var c = tryCatch(t[r], t, o);
        if ("throw" !== c.type) {
          var u = c.arg,
            h = u.value;
          return h && "object" == typeof h && n.call(h, "__await") ? e.resolve(h.__await).then(function (t) {
            invoke("next", t, i, a);
          }, function (t) {
            invoke("throw", t, i, a);
          }) : e.resolve(h).then(function (t) {
            u.value = t, i(u);
          }, function (t) {
            return invoke("throw", t, i, a);
          });
        }
        a(c.arg);
      }
      var r;
      o(this, "_invoke", {
        value: function (t, n) {
          function callInvokeWithMethodAndArg() {
            return new e(function (e, r) {
              invoke(t, n, e, r);
            });
          }
          return r = r ? r.then(callInvokeWithMethodAndArg, callInvokeWithMethodAndArg) : callInvokeWithMethodAndArg();
        }
      });
    }
    function makeInvokeMethod(e, r, n) {
      var o = h;
      return function (i, a) {
        if (o === f) throw Error("Generator is already running");
        if (o === s) {
          if ("throw" === i) throw a;
          return {
            value: t,
            done: true
          };
        }
        for (n.method = i, n.arg = a;;) {
          var c = n.delegate;
          if (c) {
            var u = maybeInvokeDelegate(c, n);
            if (u) {
              if (u === y) continue;
              return u;
            }
          }
          if ("next" === n.method) n.sent = n._sent = n.arg;else if ("throw" === n.method) {
            if (o === h) throw o = s, n.arg;
            n.dispatchException(n.arg);
          } else "return" === n.method && n.abrupt("return", n.arg);
          o = f;
          var p = tryCatch(e, r, n);
          if ("normal" === p.type) {
            if (o = n.done ? s : l, p.arg === y) continue;
            return {
              value: p.arg,
              done: n.done
            };
          }
          "throw" === p.type && (o = s, n.method = "throw", n.arg = p.arg);
        }
      };
    }
    function maybeInvokeDelegate(e, r) {
      var n = r.method,
        o = e.iterator[n];
      if (o === t) return r.delegate = null, "throw" === n && e.iterator.return && (r.method = "return", r.arg = t, maybeInvokeDelegate(e, r), "throw" === r.method) || "return" !== n && (r.method = "throw", r.arg = new TypeError("The iterator does not provide a '" + n + "' method")), y;
      var i = tryCatch(o, e.iterator, r.arg);
      if ("throw" === i.type) return r.method = "throw", r.arg = i.arg, r.delegate = null, y;
      var a = i.arg;
      return a ? a.done ? (r[e.resultName] = a.value, r.next = e.nextLoc, "return" !== r.method && (r.method = "next", r.arg = t), r.delegate = null, y) : a : (r.method = "throw", r.arg = new TypeError("iterator result is not an object"), r.delegate = null, y);
    }
    function pushTryEntry(t) {
      var e = {
        tryLoc: t[0]
      };
      1 in t && (e.catchLoc = t[1]), 2 in t && (e.finallyLoc = t[2], e.afterLoc = t[3]), this.tryEntries.push(e);
    }
    function resetTryEntry(t) {
      var e = t.completion || {};
      e.type = "normal", delete e.arg, t.completion = e;
    }
    function Context(t) {
      this.tryEntries = [{
        tryLoc: "root"
      }], t.forEach(pushTryEntry, this), this.reset(true);
    }
    function values(e) {
      if (e || "" === e) {
        var r = e[a];
        if (r) return r.call(e);
        if ("function" == typeof e.next) return e;
        if (!isNaN(e.length)) {
          var o = -1,
            i = function next() {
              for (; ++o < e.length;) if (n.call(e, o)) return next.value = e[o], next.done = false, next;
              return next.value = t, next.done = true, next;
            };
          return i.next = i;
        }
      }
      throw new TypeError(typeof e + " is not iterable");
    }
    return GeneratorFunction.prototype = GeneratorFunctionPrototype, o(g, "constructor", {
      value: GeneratorFunctionPrototype,
      configurable: true
    }), o(GeneratorFunctionPrototype, "constructor", {
      value: GeneratorFunction,
      configurable: true
    }), GeneratorFunction.displayName = define(GeneratorFunctionPrototype, u, "GeneratorFunction"), e.isGeneratorFunction = function (t) {
      var e = "function" == typeof t && t.constructor;
      return !!e && (e === GeneratorFunction || "GeneratorFunction" === (e.displayName || e.name));
    }, e.mark = function (t) {
      return Object.setPrototypeOf ? Object.setPrototypeOf(t, GeneratorFunctionPrototype) : (t.__proto__ = GeneratorFunctionPrototype, define(t, u, "GeneratorFunction")), t.prototype = Object.create(g), t;
    }, e.awrap = function (t) {
      return {
        __await: t
      };
    }, defineIteratorMethods(AsyncIterator.prototype), define(AsyncIterator.prototype, c, function () {
      return this;
    }), e.AsyncIterator = AsyncIterator, e.async = function (t, r, n, o, i) {
      undefined === i && (i = Promise);
      var a = new AsyncIterator(wrap(t, r, n, o), i);
      return e.isGeneratorFunction(r) ? a : a.next().then(function (t) {
        return t.done ? t.value : a.next();
      });
    }, defineIteratorMethods(g), define(g, u, "Generator"), define(g, a, function () {
      return this;
    }), define(g, "toString", function () {
      return "[object Generator]";
    }), e.keys = function (t) {
      var e = Object(t),
        r = [];
      for (var n in e) r.push(n);
      return r.reverse(), function next() {
        for (; r.length;) {
          var t = r.pop();
          if (t in e) return next.value = t, next.done = false, next;
        }
        return next.done = true, next;
      };
    }, e.values = values, Context.prototype = {
      constructor: Context,
      reset: function (e) {
        if (this.prev = 0, this.next = 0, this.sent = this._sent = t, this.done = false, this.delegate = null, this.method = "next", this.arg = t, this.tryEntries.forEach(resetTryEntry), !e) for (var r in this) "t" === r.charAt(0) && n.call(this, r) && !isNaN(+r.slice(1)) && (this[r] = t);
      },
      stop: function () {
        this.done = true;
        var t = this.tryEntries[0].completion;
        if ("throw" === t.type) throw t.arg;
        return this.rval;
      },
      dispatchException: function (e) {
        if (this.done) throw e;
        var r = this;
        function handle(n, o) {
          return a.type = "throw", a.arg = e, r.next = n, o && (r.method = "next", r.arg = t), !!o;
        }
        for (var o = this.tryEntries.length - 1; o >= 0; --o) {
          var i = this.tryEntries[o],
            a = i.completion;
          if ("root" === i.tryLoc) return handle("end");
          if (i.tryLoc <= this.prev) {
            var c = n.call(i, "catchLoc"),
              u = n.call(i, "finallyLoc");
            if (c && u) {
              if (this.prev < i.catchLoc) return handle(i.catchLoc, true);
              if (this.prev < i.finallyLoc) return handle(i.finallyLoc);
            } else if (c) {
              if (this.prev < i.catchLoc) return handle(i.catchLoc, true);
            } else {
              if (!u) throw Error("try statement without catch or finally");
              if (this.prev < i.finallyLoc) return handle(i.finallyLoc);
            }
          }
        }
      },
      abrupt: function (t, e) {
        for (var r = this.tryEntries.length - 1; r >= 0; --r) {
          var o = this.tryEntries[r];
          if (o.tryLoc <= this.prev && n.call(o, "finallyLoc") && this.prev < o.finallyLoc) {
            var i = o;
            break;
          }
        }
        i && ("break" === t || "continue" === t) && i.tryLoc <= e && e <= i.finallyLoc && (i = null);
        var a = i ? i.completion : {};
        return a.type = t, a.arg = e, i ? (this.method = "next", this.next = i.finallyLoc, y) : this.complete(a);
      },
      complete: function (t, e) {
        if ("throw" === t.type) throw t.arg;
        return "break" === t.type || "continue" === t.type ? this.next = t.arg : "return" === t.type ? (this.rval = this.arg = t.arg, this.method = "return", this.next = "end") : "normal" === t.type && e && (this.next = e), y;
      },
      finish: function (t) {
        for (var e = this.tryEntries.length - 1; e >= 0; --e) {
          var r = this.tryEntries[e];
          if (r.finallyLoc === t) return this.complete(r.completion, r.afterLoc), resetTryEntry(r), y;
        }
      },
      catch: function (t) {
        for (var e = this.tryEntries.length - 1; e >= 0; --e) {
          var r = this.tryEntries[e];
          if (r.tryLoc === t) {
            var n = r.completion;
            if ("throw" === n.type) {
              var o = n.arg;
              resetTryEntry(r);
            }
            return o;
          }
        }
        throw Error("illegal catch attempt");
      },
      delegateYield: function (e, r, n) {
        return this.delegate = {
          iterator: values(e),
          resultName: r,
          nextLoc: n
        }, "next" === this.method && (this.arg = t), y;
      }
    }, e;
  }
  function _slicedToArray(r, e) {
    return _arrayWithHoles(r) || _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest();
  }
  function _toConsumableArray(r) {
    return _arrayWithoutHoles(r) || _iterableToArray(r) || _unsupportedIterableToArray(r) || _nonIterableSpread();
  }
  function _toPrimitive(t, r) {
    if ("object" != typeof t || !t) return t;
    var e = t[Symbol.toPrimitive];
    if (undefined !== e) {
      var i = e.call(t, r);
      if ("object" != typeof i) return i;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (String )(t);
  }
  function _toPropertyKey(t) {
    var i = _toPrimitive(t, "string");
    return "symbol" == typeof i ? i : i + "";
  }
  function _unsupportedIterableToArray(r, a) {
    if (r) {
      if ("string" == typeof r) return _arrayLikeToArray(r, a);
      var t = {}.toString.call(r).slice(8, -1);
      return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : undefined;
    }
  }

  var empty_color="#000000";var Cell=/*#__PURE__*/function(){function Cell(x_index,y_index,size){_classCallCheck(this,Cell);this.padding=1;this.size=size;this.x=x_index*this.size;this.y=y_index*this.size;this.color=empty_color;this.isHovered=false;}return _createClass(Cell,[{key:"empty",value:function empty(){return this.color==empty_color}},{key:"onHover",value:function onHover(){this.isHovered=true;}},{key:"onUnhover",value:function onUnhover(){this.isHovered=false;}},{key:"onClick",value:function onClick(color){this.color=color;}},{key:"draw",value:function draw(ctx){ctx.fillStyle=this.color;ctx.fillRect(this.x+this.padding,this.y+this.padding,this.size-this.padding*2,this.size-this.padding*2);if(this.isHovered){ctx.strokeStyle="#3197EE";ctx.strokeRect(this.x,this.y,this.size,this.size);}}}])}();

  var CellIndex=/*#__PURE__*/function(){function CellIndex(){_classCallCheck(this,CellIndex);_defineProperty(this,"cell_index",undefined);_defineProperty(this,"lastX",-1);_defineProperty(this,"lastY",-1);this.cell_index=document.querySelector("#cell-index");}return _createClass(CellIndex,[{key:"update",value:function update(x,y){if(!this.cell_index||this.lastX===x&&this.lastY===y){return}this.lastX=x;this.lastY=y;this.cell_index.textContent="".concat(x,", ").concat(y);}}])}();

  var Grid=/*#__PURE__*/function(){function Grid(row_count,column_count,cell_size){var trackCellIndex=arguments.length>3&&arguments[3]!==undefined?arguments[3]:true;_classCallCheck(this,Grid);this.cell_index=trackCellIndex?new CellIndex:null;this.row_count=row_count;this.column_count=column_count;this.cell_size=cell_size;this.hoveredCell=null;this.cells=[];for(var y=0;y<this.row_count;y++){var row=[];for(var x=0;x<this.column_count;x++){row.push(new Cell(x,y,cell_size));}this.cells.push(row);}}return _createClass(Grid,[{key:"update",value:function update(mouse,ctx,activeColor){if(this.hoveredCell){this.hoveredCell.onUnhover();this.hoveredCell=null;}if(mouse.x!==undefined&&mouse.y!==undefined){var x=Math.floor(mouse.x/this.cell_size);var y=Math.floor(mouse.y/this.cell_size);if(x>=0&&x<this.column_count&&y>=0&&y<this.row_count){var cell=this.cells[y][x];cell.onHover();this.hoveredCell=cell;if(this.cell_index){this.cell_index.update(x,y);}if(mouse.isDown){cell.onClick(activeColor);}}}this.draw(ctx);}},{key:"draw",value:function draw(ctx){for(var y=0;y<this.row_count;y++){for(var x=0;x<this.column_count;x++){this.cells[y][x].draw(ctx);}}}},{key:"empty",value:function empty(){return this.cells.flat().every(function(cell){return cell.empty()})}},{key:"export",value:function _export(){return this.cells.flat().map(function(e){return e.color})}},{key:"import",value:function _import(data){for(var y=0;y<this.row_count;y++){for(var x=0;x<this.column_count;x++){this.cells[y][x].color=data[y*this.column_count+x]||"#000000";}}}},{key:"importFromImage",value:function importFromImage(e,onComplete){var _this=this;if(!e.target.files||!e.target.files.length){return}var componentToHex=function componentToHex(c){var hex=c.toString(16);return hex.length===1?"0"+hex:hex};var file=e.target.files[0];var reader=new FileReader;reader.onload=function(event){var img=new Image;img.onload=function(){var offCanvas=document.createElement("canvas");offCanvas.width=_this.column_count;offCanvas.height=_this.row_count;var offCtx=offCanvas.getContext("2d");offCtx.fillStyle="#000000";offCtx.fillRect(0,0,offCanvas.width,offCanvas.height);var hRatio=offCanvas.width/img.width;var vRatio=offCanvas.height/img.height;var ratio=Math.min(hRatio,vRatio);var drawWidth=img.width*ratio;var drawHeight=img.height*ratio;var centerShiftX=(offCanvas.width-drawWidth)/2;var centerShiftY=(offCanvas.height-drawHeight)/2;offCtx.drawImage(img,0,0,img.width,img.height,centerShiftX,centerShiftY,drawWidth,drawHeight);var pixels=offCtx.getImageData(0,0,_this.column_count,_this.row_count).data;for(var y=0;y<_this.row_count;y++){for(var x=0;x<_this.column_count;x++){var idx=(y*_this.column_count+x)*4;var r=pixels[idx];var g=pixels[idx+1];var b=pixels[idx+2];_this.cells[y][x].color="#".concat(componentToHex(r)).concat(componentToHex(g)).concat(componentToHex(b));}}if(onComplete){onComplete();}};img.src=event.target.result;};reader.readAsDataURL(file);e.target.value="";}}])}();

  var Swatch=/*#__PURE__*/function(){function Swatch(color_array){_classCallCheck(this,Swatch);this.colors=["#000000"].concat(_toConsumableArray(color_array));this.color=this.colors[1];this.activeId=1;this.editingId=null;this.registerNodes();}return _createClass(Swatch,[{key:"registerNodes",value:function registerNodes(){var _this=this;this.nodes=Array.from(document.getElementsByClassName("swatch-color"));this.colorInput=document.createElement("input");this.colorInput.type="color";this.colorInput.style.position="fixed";this.colorInput.style.opacity="0";this.colorInput.style.pointerEvents="none";this.colorInput.style.width="0";this.colorInput.style.height="0";this.colorInput.setAttribute("aria-hidden","true");this.colorInput.tabIndex=-1;document.body.appendChild(this.colorInput);this.colorInput.addEventListener("input",function(){if(_this.editingId===null){return}var id=_this.editingId;var value=_this.colorInput.value;_this.colors[id]=value;_this.color=value;_this.nodes[id].style.background=value;_this.setActive(id);});var _loop=function _loop(i){if(i>0){_this.nodes[i].style.background=_this.colors[i];}_this.nodes[i].addEventListener("click",function(e){return _this.handleColorSelect(e,i)});_this.nodes[i].addEventListener("contextmenu",function(e){return _this.handleColorEdit(e,i)});};for(var i=0;i<this.nodes.length;i++){_loop(i);}this.setActive(this.activeId);}},{key:"setActive",value:function setActive(id){this.activeId=id;for(var i=0;i<this.nodes.length;i++){this.nodes[i].classList.toggle("active",i===id);}}},{key:"handleColorSelect",value:function handleColorSelect(e,id){this.color=this.colors[id];this.setActive(id);}},{key:"handleColorEdit",value:function handleColorEdit(e,id){e.preventDefault();if(id===0){return}this.editingId=id;this.colorInput.value=this.colors[id];this.colorInput.click();}}])}();

  var MouseTracker=/*#__PURE__*/function(){function MouseTracker(canvas,onChange){var _this=this;_classCallCheck(this,MouseTracker);_defineProperty(this,"x",undefined);_defineProperty(this,"y",undefined);_defineProperty(this,"isDown",false);this.canvas=canvas;this.onChange=onChange;this.canvas.addEventListener("pointerdown",function(e){_this.isDown=true;_this.updatePosition(e);if(_this.onChange){_this.onChange();}});this.canvas.addEventListener("pointermove",function(e){_this.updatePosition(e);if(_this.onChange){_this.onChange();}});this.canvas.addEventListener("pointerleave",function(){_this.x=undefined;_this.y=undefined;if(_this.onChange){_this.onChange();}});window.addEventListener("pointerup",function(){_this.isDown=false;});window.addEventListener("pointercancel",function(){_this.isDown=false;});}return _createClass(MouseTracker,[{key:"updatePosition",value:function updatePosition(e){var rect=this.canvas.getBoundingClientRect();var scaleX=this.canvas.clientWidth?this.canvas.width/this.canvas.clientWidth:1;var scaleY=this.canvas.clientHeight?this.canvas.height/this.canvas.clientHeight:1;this.x=(e.clientX-rect.left-this.canvas.clientLeft)*scaleX;this.y=(e.clientY-rect.top-this.canvas.clientTop)*scaleY;}}])}();

  var PMX_MAGIC="PMX1";var PMX_HEADER_SIZE=48;var PMX_NAME_MAX_BYTES=35;var textEncoder=new TextEncoder;var textDecoder=new TextDecoder("utf-8",{fatal:true});function truncateUtf8(bytes,maxBytes){if(bytes.length<=maxBytes){return bytes}var end=maxBytes;while(end>0&&(bytes[end]&192)===128){end-=1;}return bytes.subarray(0,end)}function parseHexColor(color){if(typeof color!=="string"||!/^#[0-9a-fA-F]{6}$/.test(color)){return [0,0,0]}return [parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16),parseInt(color.slice(5,7),16)]}function byteToHex(value){return value.toString(16).padStart(2,"0")}function encodePmx(preset){var _preset$name;var cols=arguments.length>1&&arguments[1]!==undefined?arguments[1]:16;var rows=arguments.length>2&&arguments[2]!==undefined?arguments[2]:16;var id=Number(preset.id);var timing=Number(preset.timing);var frames=preset.data;var frameAmount=Array.isArray(frames)?frames.length:0;var pixelCount=cols*rows;if(!Number.isInteger(id)||id<1||id>65535){throw new Error("Invalid PMX id: ".concat(preset.id))}if(!Number.isInteger(timing)||timing<10||timing>65535){throw new Error("Invalid PMX timing: ".concat(preset.timing))}if(frameAmount<1||frameAmount>255){throw new Error("Invalid PMX frame count: ".concat(frameAmount))}if(cols<1||cols>255||rows<1||rows>255){throw new Error("Invalid PMX dimensions: ".concat(cols,"x").concat(rows))}var totalSize=PMX_HEADER_SIZE+frameAmount*pixelCount*3;var bytes=new Uint8Array(totalSize);var view=new DataView(bytes.buffer);for(var i=0;i<4;i++){bytes[i]=PMX_MAGIC.charCodeAt(i);}view.setUint16(4,id,true);view.setUint16(6,timing,true);bytes[8]=frameAmount;bytes[9]=cols;bytes[10]=rows;bytes[11]=0;var nameBytes=truncateUtf8(textEncoder.encode(String((_preset$name=preset.name)!==null&&_preset$name!==undefined?_preset$name:"")),PMX_NAME_MAX_BYTES);bytes.set(nameBytes,12);var offset=PMX_HEADER_SIZE;for(var f=0;f<frameAmount;f++){var frame=frames[f];if(!Array.isArray(frame)||frame.length!==pixelCount){throw new Error("Frame ".concat(f," must have ").concat(pixelCount," pixels"))}for(var p=0;p<pixelCount;p++){var _parseHexColor=parseHexColor(frame[p]),_parseHexColor2=_slicedToArray(_parseHexColor,3),r=_parseHexColor2[0],g=_parseHexColor2[1],b=_parseHexColor2[2];bytes[offset++]=r;bytes[offset++]=g;bytes[offset++]=b;}}return bytes}function decodePmx(input){var bytes;if(input instanceof ArrayBuffer){bytes=new Uint8Array(input);}else if(ArrayBuffer.isView(input)){bytes=new Uint8Array(input.buffer,input.byteOffset,input.byteLength);}else {throw new Error("Expected ArrayBuffer or TypedArray")}if(bytes.byteLength<PMX_HEADER_SIZE){throw new Error("PMX file too short: ".concat(bytes.byteLength," bytes"))}var magic=String.fromCharCode(bytes[0],bytes[1],bytes[2],bytes[3]);if(magic!==PMX_MAGIC){throw new Error("Invalid PMX magic: ".concat(magic))}var view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);var id=view.getUint16(4,true);var timing=view.getUint16(6,true);var frameAmount=bytes[8];var cols=bytes[9];var rows=bytes[10];var pixelCount=cols*rows;if(id<1){throw new Error("Invalid PMX id: ".concat(id))}if(frameAmount<1){throw new Error("Invalid PMX frame count: ".concat(frameAmount))}if(cols<1||rows<1){throw new Error("Invalid PMX dimensions: ".concat(cols,"x").concat(rows))}var expectedSize=PMX_HEADER_SIZE+frameAmount*pixelCount*3;if(bytes.byteLength!==expectedSize){throw new Error("Invalid PMX length: expected ".concat(expectedSize," bytes, got ").concat(bytes.byteLength))}var nameEnd=12;while(nameEnd<PMX_HEADER_SIZE&&bytes[nameEnd]!==0){nameEnd+=1;}var name=textDecoder.decode(bytes.subarray(12,nameEnd));var data=[];var offset=PMX_HEADER_SIZE;for(var f=0;f<frameAmount;f++){var frame=new Array(pixelCount);for(var p=0;p<pixelCount;p++){var r=bytes[offset++];var g=bytes[offset++];var b=bytes[offset++];frame[p]="#".concat(byteToHex(r)).concat(byteToHex(g)).concat(byteToHex(b));}data.push(frame);}return {id:id,name:name,timing:timing,frame_amount:frameAmount,cols:cols,rows:rows,data:data}}

  var Gallery=/*#__PURE__*/function(){function Gallery(app){_classCallCheck(this,Gallery);_defineProperty(this,"elements",[]);this.app=app;this.registerNodes();}return _createClass(Gallery,[{key:"registerNodes",value:function registerNodes(){this.gallery=document.querySelector("#gallery");}},{key:"fetch",value:function(_fetch){function fetch(){return _fetch.apply(this,arguments)}fetch.toString=function(){return _fetch.toString()};return fetch}(/*#__PURE__*/_asyncToGenerator(/*#__PURE__*/_regeneratorRuntime().mark(function _callee(){var response,fileListing,rawFiles,files,nextElements,_iterator,_step,file,detailResponse,buffer,preset;return _regeneratorRuntime().wrap(function _callee$(_context){while(1)switch(_context.prev=_context.next){case 0:_context.prev=0;_context.next=3;return fetch(this.app.settings.api_endpoint+"/list");case 3:response=_context.sent;if(response.ok){_context.next=6;break}throw new Error("Response status: ".concat(response.status));case 6:_context.next=8;return response.json();case 8:fileListing=_context.sent;rawFiles=Array.isArray(fileListing.files)?fileListing.files.flat():[];files=rawFiles.map(function(name){return String(name)}).filter(function(name){return /^\d+$/.test(name)}).sort(function(a,b){return Number(a)-Number(b)});nextElements=[];_iterator=_createForOfIteratorHelper(files);_context.prev=13;_iterator.s();case 15:if((_step=_iterator.n()).done){_context.next=35;break}file=_step.value;_context.prev=17;_context.next=20;return fetch(this.app.settings.api_endpoint+"/gallery/"+file);case 20:detailResponse=_context.sent;if(detailResponse.ok){_context.next=23;break}throw new Error("Response status: ".concat(detailResponse.status));case 23:_context.next=25;return detailResponse.arrayBuffer();case 25:buffer=_context.sent;preset=decodePmx(buffer);nextElements.push(preset);_context.next=33;break;case 30:_context.prev=30;_context.t0=_context["catch"](17);console.error("Failed to load gallery entry ".concat(file,":"),_context.t0);case 33:_context.next=15;break;case 35:_context.next=40;break;case 37:_context.prev=37;_context.t1=_context["catch"](13);_iterator.e(_context.t1);case 40:_context.prev=40;_iterator.f();return _context.finish(40);case 43:this.elements=nextElements;this.updateView();_context.next=50;break;case 47:_context.prev=47;_context.t2=_context["catch"](0);console.error("Failed to fetch gallery list:",_context.t2);case 50:case "end":return _context.stop()}},_callee,this,[[0,47],[13,37,40,43],[17,30]])})))},{key:"createDeleteIcon",value:function createDeleteIcon(){var svgNS="http://www.w3.org/2000/svg";var svg=document.createElementNS(svgNS,"svg");svg.setAttribute("class","delete");svg.setAttribute("fill","none");svg.setAttribute("stroke-width","1.5");svg.setAttribute("viewBox","0 0 24 24");var path=document.createElementNS(svgNS,"path");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-linecap","round");path.setAttribute("stroke-linejoin","round");path.setAttribute("d","M6.758 17.243 12.001 12m5.243-5.243L12 12m0 0L6.758 6.757M12.001 12l5.243 5.243");svg.appendChild(path);return svg}},{key:"updateView",value:function updateView(){var _this=this;this.gallery.innerHTML="";var _iterator2=_createForOfIteratorHelper(this.elements),_step2;try{var _loop=function _loop(){var element=_step2.value;if(!element||!Array.isArray(element.data)||element.data.length===0){return 1;// continue
  }var card=document.createElement("div");card.className="element";var titleBar=document.createElement("div");titleBar.className="title";var heading=document.createElement("h5");heading.textContent=element.name||"";var deleteBtn=_this.createDeleteIcon();deleteBtn.addEventListener("click",function(e){e.stopPropagation();_this["delete"](element);});titleBar.appendChild(heading);titleBar.appendChild(deleteBtn);var preview=document.createElement("canvas");preview.className="preview";preview.width=110;preview.height=110;card.appendChild(titleBar);card.appendChild(preview);card.addEventListener("click",function(){return _this["import"](element)});element.el=card;_this.gallery.appendChild(card);element.grid=new Grid(_this.app.settings.row_count,_this.app.settings.column_count,110/_this.app.settings.column_count,false);element.grid["import"](element.data[0]);element.grid.draw(preview.getContext("2d"));};for(_iterator2.s();!(_step2=_iterator2.n()).done;){if(_loop())continue}}catch(err){_iterator2.e(err);}finally{_iterator2.f();}}},{key:"import",value:function _import(element){this.app["import"](element);}},{key:"delete",value:function(){var _delete2=_asyncToGenerator(/*#__PURE__*/_regeneratorRuntime().mark(function _callee2(element){var response;return _regeneratorRuntime().wrap(function _callee2$(_context2){while(1)switch(_context2.prev=_context2.next){case 0:if(confirm("Are you sure?")){_context2.next=2;break}return _context2.abrupt("return");case 2:_context2.prev=2;_context2.next=5;return fetch(this.app.settings.api_endpoint+"/delete/"+element.id,{method:"DELETE"});case 5:response=_context2.sent;if(response.ok){this.elements=this.elements.filter(function(item){return item&&item.id!==element.id});if(element.el){element.el.remove();}if(this.app.id===element.id){this.app.id=undefined;}}else {alert("Delete failed");}_context2.next=13;break;case 9:_context2.prev=9;_context2.t0=_context2["catch"](2);console.error("Delete request failed:",_context2.t0);alert("Delete failed");case 13:case "end":return _context2.stop()}},_callee2,this,[[2,9]])}));function _delete(_x){return _delete2.apply(this,arguments)}return _delete}()},{key:"getNextId",value:function getNextId(){return this.elements.reduce(function(acc,cur){var id=Number(cur&&cur.id)||0;return id>acc?id:acc},0)+1}}])}();

  var App=/*#__PURE__*/function(){function App(){var _this=this;_classCallCheck(this,App);_defineProperty(this,"instance",undefined);_defineProperty(this,"renderScheduled",false);_defineProperty(this,"settings",{row_count:16,column_count:16,cell_size:undefined,colors:["#35D461","#F9E104","#F99D07","#882FF6","#37B6F6"],api_endpoint:""});this.registerNodes();this.mouse=new MouseTracker(this.canvas,function(){return _this.scheduleRender()});this.gallery=new Gallery(this);}return _createClass(App,[{key:"registerNodes",value:function registerNodes(){this.app=document.querySelector("#app");this.canvas=document.querySelector("#canvas");this.image_loader=document.querySelector("#image-load");this.save_button=document.querySelector("#save");this.clear_button=document.querySelector("#clear");this.name_field=document.querySelector("#name");this.timing_field=document.querySelector("#timing");this.frame_selectors=document.querySelectorAll(".frame-selector");this.registerEventHandlers();this.ctx=this.canvas.getContext("2d");}},{key:"registerEventHandlers",value:function registerEventHandlers(){var _this2=this;this.image_loader.addEventListener("change",function(e){return _this2.grid.importFromImage(e,function(){return _this2.scheduleRender()})},false);this.save_button.addEventListener("click",function(){return _this2.save()});this.clear_button.addEventListener("click",function(){return _this2.clear()});this.frame_selectors.forEach(function(el){return el.addEventListener("click",function(){return _this2.setActiveFrame(Number(el.dataset.frame))})});}},{key:"configure",value:function configure(){var settings=arguments.length>0&&arguments[0]!==undefined?arguments[0]:{};this.settings=_objectSpread2(_objectSpread2({},this.settings),settings);var cols=this.settings.column_count;if(!settings.cell_size){this.settings.cell_size=window.innerWidth>512?32:Math.max(12,Math.floor((window.innerWidth-80)/cols));}this.frames=Array(5);for(var i=0;i<this.frames.length;i++){this.frames[i]=new Grid(this.settings.row_count,this.settings.column_count,this.settings.cell_size);}this.grid=this.frames[0];this.swatch=new Swatch(this.settings.colors);this.canvas.width=this.settings.cell_size*this.settings.column_count;this.app.style.width=this.settings.cell_size*this.settings.column_count+40+"px";this.canvas.height=this.settings.cell_size*this.settings.row_count;}},{key:"save",value:function(){var _save=_asyncToGenerator(/*#__PURE__*/_regeneratorRuntime().mark(function _callee(){var dump,body,response;return _regeneratorRuntime().wrap(function _callee$(_context){while(1)switch(_context.prev=_context.next){case 0:dump=this["export"]();if(!(dump.name.trim().length<=0)){_context.next=4;break}alert("You have to give your sketch a name");return _context.abrupt("return");case 4:if(!(Number.isNaN(dump.timing)||dump.timing<10||dump.timing>20000)){_context.next=7;break}alert("Please choose a timing between 10 and 20000");return _context.abrupt("return");case 7:if(!(dump.data.length===0)){_context.next=10;break}alert("At least one Frame has to contain data");return _context.abrupt("return");case 10:_context.prev=10;body=encodePmx(dump,this.settings.column_count,this.settings.row_count);_context.next=19;break;case 14:_context.prev=14;_context.t0=_context["catch"](10);console.error("Failed to encode PMX payload:",_context.t0);alert("Error during save");return _context.abrupt("return");case 19:_context.prev=19;_context.next=22;return fetch(this.settings.api_endpoint+"/save",{method:"POST",headers:{"Content-Type":"application/octet-stream"},body:body});case 22:response=_context.sent;if(response.ok){_context.next=26;break}alert("Error during save");return _context.abrupt("return");case 26:_context.next=28;return this.gallery.fetch();case 28:_context.next=34;break;case 30:_context.prev=30;_context.t1=_context["catch"](19);console.error("Save request failed:",_context.t1);alert("Error during save");case 34:case "end":return _context.stop()}},_callee,this,[[10,14],[19,30]])}));function save(){return _save.apply(this,arguments)}return save}()},{key:"export",value:function _export(){var filled_frames=this.frames.filter(function(frame){return !frame.empty()}).map(function(frame){return frame["export"]()});return {id:this.id||this.gallery.getNextId(),name:this.name_field.value,timing:parseInt(this.timing_field.value,10),frame_amount:filled_frames.length,data:filled_frames}}},{key:"clear",value:function clear(){this.id=undefined;this.name_field.value="";this.timing_field.value=100;this.frames=Array(5);for(var i=0;i<this.frames.length;i++){this.frames[i]=new Grid(this.settings.row_count,this.settings.column_count,this.settings.cell_size);}this.setActiveFrame(1);}},{key:"setActiveFrame",value:function setActiveFrame(id){this.grid=this.frames[id-1];this.frame_selectors.forEach(function(el){el.checked=Number(el.dataset.frame)===id;});this.scheduleRender();}},{key:"scheduleRender",value:function scheduleRender(){var _this3=this;if(this.renderScheduled){return}this.renderScheduled=true;requestAnimationFrame(function(){_this3.renderScheduled=false;_this3.render();});}},{key:"render",value:function render(){this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.grid.update(this.mouse,this.ctx,this.swatch.color);}},{key:"run",value:function run(){this.scheduleRender();this.gallery.fetch();}},{key:"import",value:function _import(save){var _save$name,_save$timing;this.clear();this.id=save.id;this.name_field.value=(_save$name=save.name)!==null&&_save$name!==undefined?_save$name:"";this.timing_field.value=(_save$timing=save.timing)!==null&&_save$timing!==undefined?_save$timing:100;var count=Math.min(save.frame_amount||0,this.frames.length);for(var i=0;i<count;i++){this.frames[i]["import"](save.data[i]);}this.setActiveFrame(1);}}],[{key:"getInstance",value:function getInstance(settings){if(!this.instance){this.instance=new App();}return this.instance}}])}();var app=App.getInstance();

  var settings={};app.configure(settings);app.run();

})();
