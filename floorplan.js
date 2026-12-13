/* Draws the floor plan from window.MACHINES and window.FIXTURES.
   Card machines can show live status from /api/status. Coin machines do not. */
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.getElementById("floorSvg");
  var detailKicker = document.getElementById("floorDetailKicker");
  var detailTitle = document.getElementById("floorDetailTitle");
  var detailCopy = document.getElementById("floorDetailCopy");
  var detailStatus = document.getElementById("floorDetailStatus");
  var liveSummary = document.getElementById("liveSummary");
  var liveOk = false;
  var liveByFascard = {};
  var clockOffset = 0;
  var popFor = null;
  var liveTimer = 0;
  var statusUrl = "/api/status";
  var list = document.getElementById("floorList");
  var fallback = document.getElementById("floorFallback");
  var floor = window.FLOOR;
  var machines = window.MACHINES || [];
  var fixtures = window.FIXTURES || [];
  var mode = "flat";
  var showPrices = false;
  var selectedId = null;
  var zoom = 1;
  var yaw = 0;
  var orbitFrame = 0;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!svg || !floor || !machines.length) {
    if (fallback) fallback.textContent = "Floor plan data did not load.";
    return;
  }
  if (fallback) fallback.hidden = true;

  svg.setAttribute("viewBox", floor.viewBox);
  if (!reduceMotion) svg.style.transition = "width 160ms ease";

  function el(name, attrs) {
    var node = document.createElementNS(NS, name);
    var key;
    if (attrs) {
      for (key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key) && attrs[key] !== undefined && attrs[key] !== null) {
          node.setAttribute(key, attrs[key]);
        }
      }
    }
    return node;
  }

  function addText(parent, value, x, y, attrs) {
    var node = el("text", attrs);
    node.setAttribute("x", x);
    node.setAttribute("y", y);
    node.textContent = value;
    parent.appendChild(node);
    return node;
  }

  function findMachine(id) {
    var i;
    for (i = 0; i < machines.length; i++) {
      if (machines[i].id === id) return machines[i];
    }
    return null;
  }

  function whereText(machine) {
    if (machine.row === "front-island" && machine.facing === "front") {
      return "Front island. Faces the front of the store.";
    }
    if (machine.row === "front-island" && machine.facing === "back") {
      return "Front island. Faces the back of the store.";
    }
    if (machine.row === "middle-island" && machine.facing === "front") {
      return "Middle island. Faces the front of the store.";
    }
    if (machine.row === "middle-island" && machine.facing === "back") {
      return "Middle island. Faces the back of the store.";
    }
    if (machine.row === "back-wall") {
      return "Back wall. Faces the front of the store.";
    }
    if (machine.type === "washer" && machine.row === "right-wall") {
      return "Right wall, between the dryers. Faces into the aisle.";
    }
    if (machine.stack && machine.stack.indexOf("rear") === 0) {
      return "Right wall, rear dryers. Faces into the aisle.";
    }
    if (machine.stack && machine.stack.indexOf("front") === 0) {
      return "Right wall, front dryers. Faces into the aisle.";
    }
    return "";
  }

  function money(amount) {
    return "$" + amount.toFixed(2);
  }

  function dryerLine(prices) {
    var i;
    var step;
    var parts = [];
    for (i = 0; i < prices.steps.length; i++) {
      step = prices.steps[i];
      parts.push(money(step.amount) + " = " + step.minutes + (i === 0 ? " min" : ""));
    }
    return parts.join(", ");
  }

  function priceSentence(machine) {
    var prices = machine.prices;
    if (!prices) return "";
    if (prices.kind === "single") return money(prices.amount) + ".";
    if (prices.kind === "temps") {
      return "Cold " + money(prices.cold) + ". Warm " + money(prices.warm) + ". Hot " + money(prices.hot) + ".";
    }
    return dryerLine(prices) + ".";
  }

  /* Estimates used only when a running machine has no start time. */
  var CYCLE_ESTIMATE = { "20": 30, "30": 35, "40": 40, "45": 45, "60": 45, "dryer": 40 };
  var defs = null;
  var demoOn = /(?:^|[?&])demo=1(?:&|$)/.test(window.location.search);
  var demoIds = [];
  var motionTimer = 0;

  function remainingMinutes(row) {
    var finish;
    var leftMs;
    if (!row) return null;
    if (row.finishAt) {
      finish = Date.parse(row.finishAt);
      if (Number.isFinite(finish)) {
        leftMs = finish - (Date.now() + clockOffset);
        return Math.max(0, Math.ceil(leftMs / 60000));
      }
    }
    if (typeof row.minutesLeft === "number") return row.minutesLeft;
    return null;
  }

  function clamp01(n) {
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  function cycleTotal(machine) {
    if (!machine) return 35;
    if (machine.type === "dryer") return CYCLE_ESTIMATE.dryer;
    return CYCLE_ESTIMATE[String(machine.sizeLb)] || 35;
  }

  function liquidFraction(machine, row) {
    var start;
    var finish;
    var now;
    var left;
    var total;
    if (!machine || !row || row.state !== "running") return 0;
    if (row.startAt && row.finishAt) {
      start = Date.parse(row.startAt);
      finish = Date.parse(row.finishAt);
      now = Date.now() + clockOffset;
      if (Number.isFinite(start) && Number.isFinite(finish) && finish > start) {
        return clamp01((finish - now) / (finish - start));
      }
    }
    left = remainingMinutes(row);
    total = cycleTotal(machine);
    if (typeof left !== "number" || !total) return 0;
    return clamp01(left / total);
  }

  function ensureDefs() {
    defs = el("defs");
    svg.appendChild(defs);
  }

  function wavePath(x, y, width, amp, depth) {
    var d = "M" + x.toFixed(1) + " " + y.toFixed(1);
    var i;
    var px;
    var py;
    for (i = 0; i <= 16; i++) {
      px = x + (width * i) / 16;
      py = y + Math.sin(i * 0.85) * amp;
      d += "L" + px.toFixed(1) + " " + py.toFixed(1);
    }
    d += "L" + (x + width).toFixed(1) + " " + (y + depth).toFixed(1);
    d += "L" + x.toFixed(1) + " " + (y + depth).toFixed(1) + "Z";
    return d;
  }

  function addDoorWater(group, cx, cy, r, id) {
    var clip = el("clipPath", { id: "glass-" + id });
    var g;
    var level;
    var depth;
    if (!defs || r < 2) return;
    clip.appendChild(el("circle", { cx: cx, cy: cy, r: r }));
    defs.appendChild(clip);
    level = cy - r * 0.1;
    depth = cy + r - level;
    g = el("g", { class: "door-water", "clip-path": "url(#glass-" + id + ")", "pointer-events": "none" });
    g.appendChild(el("path", {
      class: "wave-a",
      d: wavePath(cx - r, level, r * 2, Math.max(0.8, r * 0.14), depth),
      fill: "rgba(90,150,255,0.5)"
    }));
    g.appendChild(el("path", {
      class: "wave-b",
      d: wavePath(cx - r, level + r * 0.1, r * 2, Math.max(0.6, r * 0.09), depth),
      fill: "rgba(30,80,220,0.42)"
    }));
    g.appendChild(el("circle", { class: "bubble bubble-0", cx: cx - r * 0.22, cy: cy + r * 0.28, r: Math.max(0.5, r * 0.08), fill: "rgba(220,235,255,0.85)" }));
    g.appendChild(el("circle", { class: "bubble bubble-1", cx: cx + r * 0.16, cy: cy + r * 0.4, r: Math.max(0.4, r * 0.06), fill: "rgba(220,235,255,0.7)" }));
    g.appendChild(el("circle", { class: "bubble bubble-2", cx: cx + r * 0.05, cy: cy + r * 0.12, r: Math.max(0.35, r * 0.05), fill: "rgba(220,235,255,0.75)" }));
    group.appendChild(g);
  }

  function addStartButtons(group, panel) {
    var vertical = panel.h > panel.w;
    var i;
    var cx;
    var cy;
    var radius = Math.max(1.15, Math.min(2.2, Math.min(panel.w, panel.h) * 0.28));
    for (i = 0; i < 3; i++) {
      if (vertical) {
        cx = panel.x + panel.w / 2;
        cy = panel.y + panel.h * (0.2 + i * 0.22);
      } else {
        cx = panel.x + panel.w * (0.18 + i * 0.2);
        cy = panel.y + panel.h / 2;
      }
      group.appendChild(el("circle", {
        class: "start-bloom start-bloom-" + i,
        cx: cx, cy: cy, r: radius * 1.7,
        "pointer-events": "none"
      }));
      group.appendChild(el("circle", {
        class: "start-btn start-btn-" + i,
        cx: cx, cy: cy, r: radius,
        "pointer-events": "none"
      }));
    }
  }

  function addFlatNumber(group, x, y, w, h, label) {
    addText(group, label, x + w - 2, y + h - 2, {
      class: "machine-number",
      "text-anchor": "end",
      "font-size": 11,
      "font-weight": 800,
      "pointer-events": "none"
    });
  }

  function addFlatLiquid(group, machine, x, y, w, h) {
    var node = el("g", {
      class: "liquid",
      "pointer-events": "none",
      "data-mode": "flat",
      "data-id": machine.id,
      "data-x": x,
      "data-y": y,
      "data-w": w,
      "data-h": h
    });
    var clip;
    if (defs) {
      clip = el("clipPath", { id: "body-" + machine.id });
      clip.appendChild(el("rect", { x: x, y: y, width: w, height: h, rx: 7 }));
      defs.appendChild(clip);
      node.setAttribute("clip-path", "url(#body-" + machine.id + ")");
    }
    node.appendChild(el("rect", {
      class: "liquid-fill",
      x: x, y: y + h, width: w, height: 0,
      fill: "rgba(30,80,220,0.55)"
    }));
    node.appendChild(el("rect", {
      class: "liquid-glow",
      x: x + 1.2, y: y + h, width: Math.max(0, w - 2.4), height: 0,
      fill: "rgba(140,185,255,0.28)"
    }));
    node.appendChild(el("rect", {
      class: "liquid-line",
      x: x + 1, y: y + h, width: Math.max(0, w - 2), height: 1.3,
      fill: "rgba(220,235,255,0.95)"
    }));
    node.appendChild(el("circle", {
      class: "liquid-drip",
      cx: x + w / 2, cy: y + h - 0.6, r: 1.05,
      fill: "rgba(120,170,255,0.85)"
    }));
    group.appendChild(node);
  }

  function wrapMotion(group) {
    var motion = el("g", { class: "machine-motion" });
    while (group.firstChild) motion.appendChild(group.firstChild);
    group.appendChild(motion);
  }

  function cycleMinutes(machine, left) {
    var steps;
    var i;
    var best = null;
    if (!machine.prices || machine.prices.kind !== "timed" || typeof left !== "number") return null;
    steps = machine.prices.steps;
    for (i = 0; i < steps.length; i++) {
      if (steps[i].minutes + 0 >= left && (best === null || steps[i].minutes < best)) best = steps[i].minutes;
    }
    if (best === null) return null;
    return best;
  }

  function statusSentence(machine) {
    var row;
    var mins;
    if (!machine || !machine.hasCard || !liveOk) return "";
    row = liveByFascard[Number(machine.fascardId)];
    if (!row) return "Status unavailable";
    if (row.state === "running") {
      mins = remainingMinutes(row);
      if (mins === 0) return "Running, under 1 min left";
      if (typeof mins === "number") return "Running, about " + mins + " min left";
      return "Running";
    }
    if (row.state === "idle") return "Not running";
    if (row.state === "offline") return "Offline, out of service";
    return "Status unavailable";
  }

  function paySentence(machine) {
    var status;
    if (!machine.hasCard) return "Coin only, no live status.";
    status = statusSentence(machine);
    if (status) return "Card machine. " + status;
    return "Card machine.";
  }

  function compactPrice(machine) {
    var prices = machine.prices;
    if (!prices) return "";
    if (prices.kind === "single") return money(prices.amount);
    if (prices.kind === "temps") {
      return "Cold " + money(prices.cold) + " · Warm " + money(prices.warm) + " · Hot " + money(prices.hot);
    }
    return dryerLine(prices);
  }

  function priceTagText(machine) {
    var prices = machine.prices;
    if (!prices) return "";
    if (prices.kind === "timed") return money(prices.steps[0].amount) + " / " + prices.steps[0].minutes + " min";
    if (prices.kind === "single") return money(prices.amount);
    return "from " + money(prices.cold);
  }

  function machineClass(machine) {
    var tone = machine.type === "dryer" || machine.paintedNumber <= 4 ? "tone-white" : "tone-grey";
    var kind = machine.type === "dryer" ? " is-dryer" : "";
    return "machine " + tone + kind;
  }

  function ariaLabel(machine) {
    var kind = machine.type === "washer" ? "Washer" : "Dryer";
    var pocket = "";
    if (machine.stackPosition === "top") pocket = " Top pocket.";
    if (machine.stackPosition === "bottom") pocket = " Bottom pocket.";
    var size = machine.sizeLb ? machine.sizeLb + " pound " : "";
    return kind + " " + machine.paintedNumber + ". " + size + machine.brand + "." + pocket + " " + whereText(machine) + " " + priceSentence(machine) + " " + paySentence(machine);
  }

  function arm(node, machine) {
    var label = ariaLabel(machine);
    var tip = el("title");
    tip.textContent = label;
    node.appendChild(tip);
    node.setAttribute("data-id", machine.id);
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-pressed", "false");
    node.setAttribute("aria-label", label);
    node.addEventListener("click", function (event) {
      event.stopPropagation();
      select(machine.id, false);
    });
    node.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(machine.id, true);
      }
    });
  }

  function drawFlatRoom() {
    var defs = el("defs");
    var pattern = el("pattern", {
      id: "flatTiles",
      width: 40,
      height: 40,
      patternUnits: "userSpaceOnUse"
    });
    pattern.appendChild(el("rect", { width: 40, height: 40, fill: "#071422" }));
    pattern.appendChild(el("path", {
      d: "M40 0 H0 V40",
      fill: "none",
      stroke: "#1c4c66",
      "stroke-width": 0.6
    }));
    defs.appendChild(pattern);
    svg.appendChild(defs);
    svg.appendChild(el("rect", {
      x: floor.room.x,
      y: floor.room.y,
      width: floor.room.w,
      height: floor.room.h,
      fill: "none",
      stroke: "#7ec8e3",
      "stroke-width": 1.2
    }));
    svg.appendChild(el("rect", {
      x: floor.floor.x,
      y: floor.floor.y,
      width: floor.floor.w,
      height: floor.floor.h,
      fill: "url(#flatTiles)"
    }));
  }

  function drawFixtures() {
    var i;
    var item;
    for (i = 0; i < fixtures.length; i++) {
      item = fixtures[i];
      if (item.kind === "box") drawBox(item);
      else if (item.kind === "counter") drawCounter(item);
      else if (item.kind === "chair") drawChair(item);
      else if (item.kind === "table") drawTable(item);
      else if (item.kind === "windows") drawWindows(item);
      else if (item.kind === "door") drawDoor(item);
      else if (item.kind === "label") drawLabel(item);
    }
  }

  function drawBox(item) {
    var fill = "#10283c";
    var stroke = "#7ec8e3";
    var text = "#d7f4ff";
    if (item.variant === "soap") {
      fill = "#3d3420";
      stroke = "#c6a24a";
      text = "#f3e2b0";
    } else if (item.variant === "change") {
      fill = "#123044";
      stroke = "#7ec8e3";
    }
    var group = el("g");
    group.appendChild(el("rect", {
      x: item.x, y: item.y, width: item.w, height: item.h, rx: 8,
      fill: fill, stroke: stroke, "stroke-width": 1.5
    }));
    addText(group, item.label, item.x + item.w / 2, item.y + item.h / 2 + 5, {
      "text-anchor": "middle",
      fill: text,
      "font-size": item.label.length > 10 ? 12 : 14,
      "font-weight": 800
    });
    svg.appendChild(group);
  }

  function drawCounter(item) {
    var x = item.x;
    var y = item.y;
    var right = x + item.shortW;
    var longLeft = right - item.longW;
    var bottom = y + item.longH;
    var bend = bottom - item.shortH;
    var labelX = longLeft + item.longW / 2;
    var d = [
      "M", x, bottom,
      "H", right,
      "V", y,
      "H", longLeft,
      "V", bend,
      "H", x,
      "Z"
    ].join(" ");
    var group = el("g");
    group.appendChild(el("path", {
      d: d,
      fill: "#10283c",
      stroke: "#7ec8e3",
      "stroke-width": 1.2,
      "stroke-linejoin": "round"
    }));
    addText(group, "Service", labelX, y + item.longH * 0.58, {
      "text-anchor": "middle",
      fill: "#d7f4ff",
      "font-size": 13,
      "font-weight": 800
    });
    addText(group, "counter", labelX, y + item.longH * 0.58 + 16, {
      "text-anchor": "middle",
      fill: "#d7f4ff",
      "font-size": 13,
      "font-weight": 800
    });
    svg.appendChild(group);
  }

  function drawChair(item) {
    var group = el("g", { "pointer-events": "none" });
    var x = item.x;
    var y = item.y;
    var w = item.w;
    var h = item.h;
    if (item.variant === "black") {
      group.appendChild(el("rect", {
        x: x + 12, y: y + 2, width: w - 24, height: h * 0.58, rx: 10, fill: "#1b406c"
      }));
      group.appendChild(el("rect", {
        x: x, y: y + 8, width: 16, height: h * 0.62, rx: 8, fill: "#214e80"
      }));
      group.appendChild(el("rect", {
        x: x + w - 16, y: y + 8, width: 16, height: h * 0.62, rx: 8, fill: "#214e80"
      }));
      group.appendChild(el("rect", {
        x: x + 6, y: y + h * 0.42, width: w - 12, height: h * 0.58, rx: 14, fill: "#142c4e"
      }));
      group.appendChild(el("rect", {
        x: x + 18, y: y + h * 0.5, width: w - 36, height: 5, rx: 2, fill: "#7eadd8"
      }));
      group.appendChild(el("line", {
        x1: x + w / 2, y1: y + h * 0.56, x2: x + w / 2, y2: y + h - 6,
        stroke: "#0b1c33", "stroke-width": 1.2
      }));
      group.appendChild(el("line", {
        x1: x + w * 0.32, y1: y + h * 0.58, x2: x + w * 0.32, y2: y + h - 8,
        stroke: "#0b1c33", "stroke-width": 1
      }));
      group.appendChild(el("line", {
        x1: x + w * 0.68, y1: y + h * 0.58, x2: x + w * 0.68, y2: y + h - 8,
        stroke: "#0b1c33", "stroke-width": 1
      }));
    } else {
      group.appendChild(el("rect", {
        x: x, y: y + 4, width: 12, height: h - 8, rx: 5, fill: "#1d6eae"
      }));
      group.appendChild(el("rect", {
        x: x + 8, y: y + 7, width: w - 12, height: h - 14, rx: 10,
        fill: "#3aa0ef", stroke: "#1d6eae", "stroke-width": 1
      }));
    }
    svg.appendChild(group);
  }

  function drawTable(item) {
    var fill = item.variant === "wood" ? "#c4925a" : "#9fd0f5";
    var stroke = item.variant === "wood" ? "#8a6232" : "#1d6eae";
    svg.appendChild(el("rect", {
      x: item.x, y: item.y, width: item.w, height: item.h, rx: 6,
      fill: fill, stroke: stroke, "stroke-width": 1.5
    }));
  }

  function drawWindows(item) {
    var group = el("g");
    group.appendChild(el("rect", {
      x: item.x, y: item.y, width: item.w, height: item.h, rx: 2,
      fill: "#0c2436", stroke: "#7ec8e3", "stroke-width": 1
    }));
    var mullion;
    for (mullion = item.x + 36; mullion < item.x + item.w - 8; mullion += 36) {
      group.appendChild(el("line", {
        x1: mullion, y1: item.y, x2: mullion, y2: item.y + item.h,
        stroke: "#7ec8e3", "stroke-width": 0.8
      }));
    }
    svg.appendChild(group);
  }

  function drawDoor(item) {
    var wallTop = floor.floor.y + floor.floor.h;
    var wallBottom = floor.room.y + floor.room.h;
    var hingeX = item.x;
    var radius = item.w;
    svg.appendChild(el("rect", {
      x: item.x,
      y: wallTop,
      width: item.w,
      height: wallBottom - wallTop + 1,
      fill: "#071422"
    }));
    svg.appendChild(el("path", {
      d: "M " + hingeX + " " + wallBottom + " L " + hingeX + " " + (wallBottom + radius),
      fill: "none",
      stroke: "#1a4468",
      "stroke-width": 2
    }));
    svg.appendChild(el("path", {
      d: "M " + (hingeX + radius) + " " + wallBottom +
        " A " + radius + " " + radius + " 0 0 1 " +
        hingeX + " " + (wallBottom + radius),
      fill: "none",
      stroke: "#1d6eae",
      "stroke-width": 1.5,
      "stroke-dasharray": "5 4"
    }));
  }

  function drawLabel(item) {
    addText(svg, item.text, item.x, item.y, {
      "text-anchor": item.anchor || "middle",
      fill: "#9ad8ff",
      "font-size": item.size || 14,
      "font-weight": 800
    });
  }

  function drawPriceTag(parent, machine, x, y, anchor) {
    var text = priceTagText(machine);
    var width;
    var tagX;
    var tag;
    if (!showPrices || !text) return;
    width = Math.max(46, text.length * 6.4 + 10);
    tagX = anchor === "end" ? x - width : x - width / 2;
    tag = el("g", { class: "price-tag", "pointer-events": "none" });
    tag.appendChild(el("rect", {
      x: tagX,
      y: y - 11,
      width: width,
      height: 15,
      rx: 4,
      fill: "#0c3058"
    }));
    addText(tag, text, anchor === "end" ? x - 5 : x, y, {
      "text-anchor": anchor || "middle",
      fill: "#ffffff",
      "font-size": 9,
      "font-weight": 800
    });
    parent.appendChild(tag);
  }

  function circleHitsBox(cx, cy, r, box) {
    var nx = Math.max(box.x, Math.min(cx, box.x + box.w));
    var ny = Math.max(box.y, Math.min(cy, box.y + box.h));
    var dx = cx - nx;
    var dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function hardwareTone(machine) {
    return machine.type === "dryer" || machine.paintedNumber <= 4 ? "white" : "grey";
  }

  function faceSpan(machine) {
    if (machine.facing === "front" || machine.facing === "back") return machine.w;
    return machine.h;
  }

  function doorRadii(span, frac) {
    var glassR = span * frac * 0.5;
    return { glassR: glassR, rimR: glassR * 1.2 };
  }

  function flatDoorGeom(x, y, w, h, frac, panel) {
    var pad = 1.8;
    var areaX = x + pad;
    var areaY = y + pad;
    var areaW = w - pad * 2;
    var areaH = h - pad * 2;
    var edge;
    var glassR;
    var rimR;
    var maxR;
    var cx;
    var cy;
    var box;
    var guard;
    if (panel && panel.w >= panel.h && panel.y <= y + h * 0.45) {
      edge = panel.y + panel.h + 1.2;
      if (edge > areaY) {
        areaH -= edge - areaY;
        areaY = edge;
      }
    } else if (panel && panel.w >= panel.h && panel.y > y + h * 0.45) {
      areaH = Math.max(8, panel.y - 1.2 - areaY);
    }
    if (panel && panel.h > panel.w && panel.x <= x + w * 0.35) {
      edge = panel.x + panel.w + 1.2;
      if (edge > areaX) {
        areaW -= edge - areaX;
        areaX = edge;
      }
    }
    glassR = w * frac * 0.5;
    rimR = glassR * 1.2;
    maxR = Math.max(4, Math.min(areaW, areaH) / 2);
    if (rimR > maxR) {
      rimR = maxR;
      glassR = rimR / 1.2;
    }
    cx = areaX + areaW / 2;
    cy = areaY + areaH * 0.62;
    if (cy - rimR < areaY) cy = areaY + rimR;
    if (cy + rimR > areaY + areaH) cy = areaY + areaH - rimR;
    box = { x: x + w - 16, y: y + h - 13, w: 16, h: 13 };
    guard = 0;
    while (guard < 8 && circleHitsBox(cx, cy, rimR + 0.8, box) && rimR > 5) {
      rimR *= 0.92;
      glassR = rimR / 1.2;
      if (cy + rimR > areaY + areaH) cy = areaY + areaH - rimR;
      guard += 1;
    }
    return { cx: cx, cy: cy, glassR: glassR, rimR: rimR };
  }

  function addFlatHardware(group, cx, cy, rimR) {
    var slotH = Math.max(2.4, rimR * 0.22);
    var slotW = Math.max(1.5, rimR * 0.1);
    var barH = Math.max(2.1, rimR * 0.13);
    var barW = Math.max(3.6, rimR * 0.3);
    var hw = Math.max(1.6, rimR * 0.11);
    var hh = Math.max(1.1, rimR * 0.065);
    group.appendChild(el("rect", {
      class: "door-slot",
      x: cx + rimR * 0.72,
      y: cy - slotH / 2,
      width: slotW,
      height: slotH,
      rx: 0.55,
      "pointer-events": "none"
    }));
    group.appendChild(el("rect", {
      class: "door-handle",
      x: cx + rimR * 0.88,
      y: cy - barH / 2,
      width: barW,
      height: barH,
      rx: barH / 2,
      "pointer-events": "none"
    }));
    group.appendChild(el("rect", {
      class: "door-hinge",
      x: cx - rimR - hw * 0.2,
      y: cy - rimR * 0.36,
      width: hw,
      height: hh,
      rx: 0.45,
      "pointer-events": "none"
    }));
    group.appendChild(el("rect", {
      class: "door-hinge",
      x: cx - rimR - hw * 0.2,
      y: cy + rimR * 0.26,
      width: hw,
      height: hh,
      rx: 0.45,
      "pointer-events": "none"
    }));
  }

  function addFlatDoor(group, geom, id) {
    var cx = geom.cx;
    var cy = geom.cy;
    var glassR = geom.glassR;
    var rimR = geom.rimR;
    var hr = (glassR + rimR) * 0.5;
    var a0 = -Math.PI * 0.82;
    var a1 = -Math.PI * 0.18;
    var x0 = cx + Math.cos(a0) * hr;
    var y0 = cy + Math.sin(a0) * hr;
    var x1 = cx + Math.cos(a1) * hr;
    var y1 = cy + Math.sin(a1) * hr;
    group.appendChild(el("circle", { class: "machine-rim", cx: cx, cy: cy, r: rimR }));
    group.appendChild(el("circle", {
      class: "door-shadow",
      cx: cx,
      cy: cy,
      r: glassR + (rimR - glassR) * 0.48
    }));
    group.appendChild(el("circle", { class: "machine-glass", cx: cx, cy: cy, r: glassR }));
    addDoorWater(group, cx, cy, glassR, id);
    group.appendChild(el("path", {
      class: "door-highlight",
      d: "M " + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + hr.toFixed(2) + " " + hr.toFixed(2) + " 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2),
      "pointer-events": "none"
    }));
    addFlatHardware(group, cx, cy, rimR);
  }

  function addOrbitHardware(group, spec, rimR) {
    var pts = discPoints(spec, rimR, 0);
    var i;
    var right;
    var left;
    var top;
    var sx = 0;
    var sy = 0;
    var screenR;
    var slotW;
    var slotH;
    var barW;
    var barH;
    var hw;
    var hh;
    if (!pts.length) return;
    right = left = top = pts[0];
    for (i = 0; i < pts.length; i++) {
      sx += pts[i].x;
      sy += pts[i].y;
      if (pts[i].x > right.x) right = pts[i];
      if (pts[i].x < left.x) left = pts[i];
      if (pts[i].y < top.y) top = pts[i];
    }
    sx /= pts.length;
    sy /= pts.length;
    screenR = Math.max(4, Math.hypot(right.x - sx, right.y - sy));
    slotW = Math.max(1.6, screenR * 0.1);
    slotH = Math.max(2.4, screenR * 0.2);
    barW = Math.max(3.2, screenR * 0.3);
    barH = Math.max(1.8, screenR * 0.12);
    hw = Math.max(1.5, screenR * 0.12);
    hh = Math.max(1, screenR * 0.06);
    group.appendChild(el("rect", {
      class: "door-slot",
      x: right.x - slotW * 1.2,
      y: right.y - slotH / 2,
      width: slotW,
      height: slotH,
      rx: 0.5,
      "pointer-events": "none"
    }));
    group.appendChild(el("rect", {
      class: "door-handle",
      x: right.x - barW * 0.16,
      y: right.y - barH / 2,
      width: barW,
      height: barH,
      rx: barH / 2,
      "pointer-events": "none"
    }));
    group.appendChild(el("rect", {
      class: "door-hinge",
      x: left.x - hw * 0.3,
      y: left.y - screenR * 0.32,
      width: hw,
      height: hh,
      rx: 0.4,
      "pointer-events": "none"
    }));
    group.appendChild(el("rect", {
      class: "door-hinge",
      x: left.x - hw * 0.3,
      y: left.y + screenR * 0.22,
      width: hw,
      height: hh,
      rx: 0.4,
      "pointer-events": "none"
    }));
    group.appendChild(el("line", {
      class: "door-highlight",
      x1: top.x - screenR * 0.32,
      y1: top.y + screenR * 0.06,
      x2: top.x + screenR * 0.32,
      y2: top.y + screenR * 0.06,
      "pointer-events": "none"
    }));
  }

  function addOrbitDoor(group, spec, radii, machine) {
    var tone = hardwareTone(machine);
    var glassR = radii.glassR;
    var rimR = radii.rimR;
    addDisc(group, spec, rimR, tone === "white" ? "#d5dee6" : "#b4bec6", "machine-rim", 0);
    addDisc(group, spec, glassR + (rimR - glassR) * 0.48, "#2a333c", "door-shadow", 0);
    addDisc(group, spec, glassR, "#141c26", "machine-glass", 0);
    addOrbitDoorWater(group, spec, glassR, machine.id);
    addOrbitHardware(group, spec, rimR);
  }

  function facingPanel(machine, x, y, w, h) {
    var t = 7;
    if (machine.facing === "front") return { x: x + 6, y: y + h - t, w: w - 12, h: t };
    if (machine.facing === "back") return { x: x + 6, y: y, w: w - 12, h: t };
    return { x: x, y: y + 6, w: t, h: h - 12 };
  }

  function drawWasher(machine) {
    var group = el("g", { class: machineClass(machine) });
    var panel = facingPanel(machine, machine.x, machine.y, machine.w, machine.h);
    var geom = flatDoorGeom(machine.x, machine.y, machine.w, machine.h, 0.65, panel);
    var sizeY = geom.cy - geom.rimR - 3;
    var tagY = sizeY - 12;
    if (sizeY < machine.y + 11) sizeY = machine.y + 11;
    if (tagY < machine.y + 4) tagY = machine.y + machine.h + 12;
    group.appendChild(el("rect", {
      class: "machine-body",
      x: machine.x, y: machine.y, width: machine.w, height: machine.h, rx: 8
    }));
    addFlatLiquid(group, machine, machine.x, machine.y, machine.w, machine.h);
    addFlatDoor(group, geom, machine.id);
    group.appendChild(el("rect", {
      class: "cab-panel",
      x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: 2
    }));
    addStartButtons(group, panel);
    addFlatNumber(group, machine.x, machine.y, machine.w, machine.h, String(machine.paintedNumber));
    addText(group, machine.sizeLb + " lb", machine.x + 5, sizeY, {
      class: "machine-size",
      "text-anchor": "start",
      fill: "#08345c",
      stroke: "#f7fbff",
      "stroke-width": 0.55,
      "paint-order": "stroke fill",
      "font-size": 10,
      "font-weight": 800,
      "pointer-events": "none"
    });
    drawPriceTag(group, machine, geom.cx, tagY, "middle");
    wrapMotion(group);
    arm(group, machine);
    svg.appendChild(group);
  }

  function drawStack(parts) {
    var top = null;
    var bottom = null;
    var i;
    for (i = 0; i < parts.length; i++) {
      if (parts[i].stackPosition === "top") top = parts[i];
      if (parts[i].stackPosition === "bottom") bottom = parts[i];
    }
    if (!top || !bottom) return;
    var half = top.h / 2;
    drawPocket(top, top.x, top.y, top.w, half, true);
    drawPocket(bottom, top.x, top.y + half, top.w, half, false);
  }

  function drawPocket(machine, x, y, w, h, isTop) {
    var group = el("g", { class: machineClass(machine) });
    var second = isTop ? "top" : "bottom";
    var panel = { x: x + 3, y: y + 1, w: w - 6, h: 5 };
    var geom;
    if (showPrices) second = priceTagText(machine);
    geom = flatDoorGeom(x, y, w, h, 0.55, panel);
    group.appendChild(el("rect", {
      class: "machine-body",
      x: x, y: y, width: w, height: h,
      rx: 6
    }));
    addFlatLiquid(group, machine, x, y, w, h);
    addFlatDoor(group, geom, machine.id);
    group.appendChild(el("rect", {
      class: "cab-panel",
      x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: 1
    }));
    addStartButtons(group, panel);
    addFlatNumber(group, x, y, w, h, String(machine.paintedNumber));
    addText(group, second, x - 3, y + h * 0.62, {
      class: showPrices ? "price-tag-text" : "machine-size",
      "text-anchor": "end",
      fill: showPrices ? "#f7fbff" : "#08345c",
      stroke: showPrices ? "#0c3058" : "#f7fbff",
      "stroke-width": 0.45,
      "paint-order": "stroke fill",
      "font-size": 9,
      "font-weight": 800,
      "pointer-events": "none"
    });
    wrapMotion(group);
    arm(group, machine);
    svg.appendChild(group);
  }

  function drawMachines() {
    var stacks = {};
    var order = [];
    var i;
    var machine;
    var key;
    for (i = 0; i < machines.length; i++) {
      machine = machines[i];
      if (machine.stack) {
        if (!stacks[machine.stack]) {
          stacks[machine.stack] = [];
          order.push(machine.stack);
        }
        stacks[machine.stack].push(machine);
      } else {
        drawWasher(machine);
      }
    }
    for (i = 0; i < order.length; i++) {
      key = order[i];
      drawStack(stacks[key]);
    }
  }

  function scrollIntoFrame(id) {
    var frame = document.getElementById("floorScroll");
    var node = svg.querySelector('[data-id="' + id + '"]');
    if (!frame || !node) return;
    var box = node.getBoundingClientRect();
    var frameBox = frame.getBoundingClientRect();
    if (box.left >= frameBox.left + 8 && box.right <= frameBox.right - 8) return;
    frame.scrollLeft += box.left - frameBox.left - (frameBox.width - box.width) / 2;
  }

  function popover() {
    return document.getElementById("machinePop");
  }

  function titleText(machine) {
    var pocket = "";
    if (machine.stackPosition === "top") pocket = ", top";
    if (machine.stackPosition === "bottom") pocket = ", bottom";
    return (machine.type === "washer" ? "Washer " : "Dryer ") + machine.paintedNumber + pocket;
  }

  function fillPopover(machine) {
    var pop = popover();
    var row;
    var mins;
    var total;
    var bar;
    var fill;
    var status;
    var price;
    if (!pop || !machine) return;
    pop.querySelector(".machine-pop-title").textContent = titleText(machine);
    pop.querySelector(".machine-pop-size").textContent = machine.sizeLb ? machine.sizeLb + " lb" : "";
    pop.setAttribute("aria-label", titleText(machine));
    status = pop.querySelector(".machine-pop-status");
    mins = pop.querySelector(".machine-pop-mins");
    bar = pop.querySelector(".machine-pop-bar");
    fill = bar.querySelector("span");
    price = pop.querySelector(".machine-pop-price");
    price.textContent = compactPrice(machine);
    mins.textContent = "";
    mins.hidden = true;
    bar.hidden = true;
    if (!machine.hasCard) {
      status.textContent = "Coin only, no live status";
      return;
    }
    if (!liveOk) {
      status.textContent = "Status unavailable";
      return;
    }
    row = liveByFascard[Number(machine.fascardId)];
    if (!row) {
      status.textContent = "Status unavailable";
      return;
    }
    if (row.state === "idle") {
      status.textContent = "Not running";
      return;
    }
    if (row.state === "offline") {
      status.textContent = "Offline, out of service";
      return;
    }
    if (row.state !== "running") {
      status.textContent = "Status unavailable";
      return;
    }
    status.textContent = "Running";
    mins = remainingMinutes(row);
    var minsNode = pop.querySelector(".machine-pop-mins");
    if (mins === 0) minsNode.textContent = "under 1 min left";
    else if (typeof mins === "number") minsNode.textContent = "about " + mins + " min left";
    else minsNode.textContent = "";
    minsNode.hidden = !minsNode.textContent;
    total = cycleMinutes(machine, mins);
    if (total && typeof mins === "number") {
      bar.hidden = false;
      fill.style.width = Math.max(0, Math.min(100, ((total - mins) / total) * 100)) + "%";
    }
  }

  function placePopover() {
    var pop = popover();
    var node = selectedId ? svg.querySelector('[data-id="' + selectedId + '"]') : null;
    var planEl = document.getElementById("floorScroll");
    var box;
    var plan;
    var margin = 8;
    var gap = 10;
    var bounds;
    var width;
    var height;
    var sides;
    var i;
    var best;
    var option;
    var arrow;
    if (!pop || pop.hidden || !node) return;
    box = node.getBoundingClientRect();
    plan = planEl ? planEl.getBoundingClientRect() : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
    if (box.width < 1 && box.height < 1) return;
    if (box.bottom < plan.top || box.top > plan.bottom || box.right < plan.left || box.left > plan.right) {
      clearSelection();
      return;
    }
    bounds = {
      l: Math.max(margin, plan.left + margin),
      t: Math.max(margin, plan.top + margin),
      r: Math.min(window.innerWidth - margin, plan.right - margin),
      b: Math.min(window.innerHeight - margin, plan.bottom - margin)
    };
    width = Math.min(240, Math.max(200, bounds.r - bounds.l));
    if (width > bounds.r - bounds.l) width = Math.max(160, bounds.r - bounds.l);
    pop.style.width = width + "px";
    height = pop.offsetHeight;
    function hitsMachine(left, top) {
      return left < box.right && left + width > box.left && top < box.bottom && top + height > box.top;
    }
    function inside(left, top) {
      return left >= bounds.l - 0.5 && top >= bounds.t - 0.5 && left + width <= bounds.r + 0.5 && top + height <= bounds.b + 0.5;
    }
    function spot(side) {
      var left = box.left + box.width / 2 - width / 2;
      var top = box.top + box.height / 2 - height / 2;
      var space = 0;
      if (side === "right") {
        left = box.right + gap;
        space = bounds.r - box.right;
      } else if (side === "left") {
        left = box.left - gap - width;
        space = box.left - bounds.l;
      } else if (side === "below") {
        top = box.bottom + gap;
        space = bounds.b - box.bottom;
      } else {
        top = box.top - gap - height;
        space = box.top - bounds.t;
      }
      left = Math.min(Math.max(left, bounds.l), Math.max(bounds.l, bounds.r - width));
      top = Math.min(Math.max(top, bounds.t), Math.max(bounds.t, bounds.b - height));
      if (hitsMachine(left, top)) {
        if ((side === "below" || side === "above") && box.bottom + gap + height <= bounds.b + 0.5 && side === "below") {
          top = box.bottom + gap;
        } else if (side === "above" && box.top - gap - height >= bounds.t - 0.5) {
          top = box.top - gap - height;
        } else if (side === "right" && box.right + gap + width <= bounds.r + 0.5) {
          left = box.right + gap;
        } else if (side === "left" && box.left - gap - width >= bounds.l - 0.5) {
          left = box.left - gap - width;
        }
      }
      return { side: side, left: left, top: top, space: space, ok: inside(left, top) && !hitsMachine(left, top) };
    }
    sides = (window.innerWidth < 420) ? ["below", "above", "right", "left"] : ["right", "left", "below", "above"];
    function choose() {
      var chosen = null;
      var n;
      var candidate;
      for (n = 0; n < sides.length; n++) {
        candidate = spot(sides[n]);
        if (!candidate.ok) continue;
        if (!chosen || candidate.space > chosen.space) chosen = candidate;
      }
      return chosen;
    }
    best = choose();
    if (!best) {
      var nav = document.querySelector(".primary-nav");
      var navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
      bounds = {
        l: margin,
        t: Math.max(margin, navBottom + margin),
        r: window.innerWidth - margin,
        b: window.innerHeight - margin
      };
      best = choose();
    }
    if (!best) best = spot(sides[0]);
    pop.style.left = Math.round(best.left) + "px";
    pop.style.top = Math.round(best.top) + "px";
    pop.setAttribute("data-side", best.side);
    if (best.side === "left" || best.side === "right") {
      arrow = box.top + box.height / 2 - best.top;
      arrow = Math.min(Math.max(arrow, 14), Math.max(14, height - 14));
    } else {
      arrow = box.left + box.width / 2 - best.left;
      arrow = Math.min(Math.max(arrow, 14), Math.max(14, width - 14));
    }
    pop.style.setProperty("--arrow", Math.round(arrow) + "px");
  }

  function clearSelection() {
    var nodes = svg.querySelectorAll(".machine");
    var chips = list ? list.querySelectorAll("button") : [];
    var i;
    var pop = popover();
    for (i = 0; i < nodes.length; i++) {
      nodes[i].classList.remove("is-selected");
      nodes[i].setAttribute("aria-pressed", "false");
    }
    for (i = 0; i < chips.length; i++) {
      chips[i].classList.remove("is-selected");
      chips[i].setAttribute("aria-pressed", "false");
    }
    selectedId = null;
    popFor = null;
    if (pop) {
      pop.hidden = true;
      pop.classList.remove("is-open");
    }
  }

  function showSelection(id, fromKeyboard) {
    var machine = findMachine(id);
    var nodes;
    var chips;
    var i;
    var on;
    var pop;
    var fresh;
    if (!machine) return;
    nodes = svg.querySelectorAll(".machine");
    for (i = 0; i < nodes.length; i++) {
      on = nodes[i].getAttribute("data-id") === id;
      nodes[i].classList.toggle("is-selected", on);
      nodes[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (list) {
      chips = list.querySelectorAll("button");
      for (i = 0; i < chips.length; i++) {
        on = chips[i].getAttribute("data-id") === id;
        chips[i].classList.toggle("is-selected", on);
        chips[i].setAttribute("aria-pressed", on ? "true" : "false");
      }
    }
    selectedId = id;
    pop = popover();
    if (!pop) return;
    fresh = popFor !== id || pop.hidden;
    fillPopover(machine);
    if (fresh) {
      pop.hidden = false;
      pop.classList.remove("is-open");
      void pop.offsetWidth;
      pop.classList.add("is-open");
    }
    popFor = id;
    placePopover();
    if (fromKeyboard && fresh) {
      var closeBtn = pop.querySelector(".machine-pop-close");
      if (closeBtn) closeBtn.focus();
    }
  }

  function select(id, fromKeyboard) {
    if (!findMachine(id)) return;
    if (selectedId === id) {
      clearSelection();
      return;
    }
    showSelection(id, fromKeyboard === true);
  }

  function chipLabel(machine) {
    var kind = machine.type === "washer" ? "Washer " : "Dryer ";
    var pocket = "";
    if (machine.stackPosition === "top") pocket = ", top";
    if (machine.stackPosition === "bottom") pocket = ", bottom";
    var size = machine.sizeLb ? ", " + machine.sizeLb + " lb" : "";
    return kind + machine.paintedNumber + pocket + size;
  }

  function addGroup(title, items) {
    var group = document.createElement("div");
    var heading = document.createElement("h3");
    var chips = document.createElement("div");
    var i;
    var button;
    group.className = "floor-group";
    heading.textContent = title;
    chips.className = "floor-chips";
    items.sort(function (a, b) { return a.paintedNumber - b.paintedNumber; });
    for (i = 0; i < items.length; i++) {
      button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-id", items[i].id);
      button.setAttribute("aria-pressed", "false");
      button.textContent = chipLabel(items[i]);
      button.addEventListener("click", function (event) {
        select(event.currentTarget.getAttribute("data-id"), event.detail === 0);
      });
      chips.appendChild(button);
    }
    group.appendChild(heading);
    group.appendChild(chips);
    list.appendChild(group);
  }

  function buildList() {
    var front = [];
    var middle = [];
    var back = [];
    var rightWashers = [];
    var rearDryers = [];
    var frontDryers = [];
    var i;
    var machine;
    if (!list) return;
    for (i = 0; i < machines.length; i++) {
      machine = machines[i];
      if (machine.row === "front-island") front.push(machine);
      else if (machine.row === "middle-island") middle.push(machine);
      else if (machine.row === "back-wall") back.push(machine);
      else if (machine.type === "washer") rightWashers.push(machine);
      else if (machine.stack && machine.stack.indexOf("rear") === 0) rearDryers.push(machine);
      else frontDryers.push(machine);
    }
    addGroup("Front island", front);
    addGroup("Middle island", middle);
    addGroup("Back wall", back);
    addGroup("Right wall washers", rightWashers);
    addGroup("Rear dryers", rearDryers);
    addGroup("Front dryers", frontDryers);
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    clearSelection();
  });

  svg.addEventListener("click", function (event) {
    var node = event.target;
    if (node && node.closest && node.closest(".machine")) return;
    clearSelection();
  });

  function clearSvg() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function drawFlat() {
    ensureDefs();
    drawFlatRoom();
    drawFixtures();
    drawMachines();
    var marker = el("g", { class: "front-marker", "pointer-events": "none" });
    marker.appendChild(el("line", {
      x1: 760, y1: 1188, x2: 760, y2: 1258,
      stroke: "#0d5aaa", "stroke-width": 4, "stroke-linecap": "round"
    }));
    marker.appendChild(el("polygon", {
      points: "760,1274 748,1252 772,1252",
      fill: "#0d5aaa"
    }));
    addText(marker, "Front of store", 760, 1172, {
      "text-anchor": "middle",
      fill: "#7ee0ff",
      "font-size": 15,
      "font-weight": 800
    });
    svg.appendChild(marker);
    fitContent(16);
  }

  function fitContent(pad) {
    var box = svg.getBBox();
    var p = pad || 16;
    svg.setAttribute("viewBox", (box.x - p) + " " + (box.y - p) + " " + (box.width + p * 2) + " " + (box.height + p * 2));
  }

  var CX = floor.floor.x + floor.floor.w / 2;
  var CY = floor.floor.y + floor.floor.h / 2;
  var queue = [];

  function project(x, y, z) {
    var dx = x - CX;
    var dy = y - CY;
    var rad = yaw * Math.PI / 180;
    var cos = Math.cos(rad);
    var sin = Math.sin(rad);
    var right = dx * cos - dy * sin;
    var near = dx * sin + dy * cos;
    return {
      x: right,
      y: near * 0.34 - z,
      near: near
    };
  }

  function cameraNear() {
    var rad = yaw * Math.PI / 180;
    return { x: Math.sin(rad), y: Math.cos(rad) };
  }

  function faceVisible(normal) {
    var n;
    if (normal[2] > 0) return true;
    n = cameraNear();
    return normal[0] * n.x + normal[1] * n.y > 0.08;
  }

  function toAttr(projected) {
    var i;
    var parts = [];
    for (i = 0; i < projected.length; i++) {
      parts.push(projected[i].x.toFixed(1) + "," + projected[i].y.toFixed(1));
    }
    return parts.join(" ");
  }

  function faceStyle(role, face, paints) {
    var n;
    var dot;
    if (role === "base") {
      return { cls: "cab-base", fill: face.name === "top" ? paints.baseTop : paints.base };
    }
    if (role === "liquid") {
      return { cls: "liquid-fill", fill: face.name === "top" ? paints.top : paints.front };
    }
    if (role === "panel") {
      return { cls: "cab-panel", fill: face.name === "top" ? paints.panelTop : paints.panel };
    }
    if (face.name === "top") return { cls: "cab-top", fill: paints.top };
    n = cameraNear();
    dot = face.normal[0] * n.x + face.normal[1] * n.y;
    if (dot > 0.55) return { cls: "cab-front", fill: paints.front };
    return { cls: "cab-side", fill: paints.side };
  }

  function appendBox(group, x, y, w, h, z0, z1, paints, role) {
    var faces = [
      { name: "top", normal: [0, 0, 1], corners: [[x, y, z1], [x + w, y, z1], [x + w, y + h, z1], [x, y + h, z1]] },
      { name: "south", normal: [0, 1, 0], corners: [[x, y + h, z0], [x + w, y + h, z0], [x + w, y + h, z1], [x, y + h, z1]] },
      { name: "north", normal: [0, -1, 0], corners: [[x + w, y, z0], [x, y, z0], [x, y, z1], [x + w, y, z1]] },
      { name: "east", normal: [1, 0, 0], corners: [[x + w, y + h, z0], [x + w, y, z0], [x + w, y, z1], [x + w, y + h, z1]] },
      { name: "west", normal: [-1, 0, 0], corners: [[x, y, z0], [x, y + h, z0], [x, y + h, z1], [x, y, z1]] }
    ];
    var drawn = [];
    var i;
    var k;
    var face;
    var projected;
    var nearSum;
    var style;
    for (i = 0; i < faces.length; i++) {
      face = faces[i];
      if (!faceVisible(face.normal)) continue;
      projected = [];
      nearSum = 0;
      for (k = 0; k < face.corners.length; k++) {
        projected.push(project(face.corners[k][0], face.corners[k][1], face.corners[k][2]));
        nearSum += projected[projected.length - 1].near;
      }
      style = faceStyle(role, face, paints);
      drawn.push({ near: nearSum / projected.length, projected: projected, fill: style.fill, cls: style.cls });
    }
    drawn.sort(function (a, b) { return a.near - b.near; });
    for (i = 0; i < drawn.length; i++) {
      group.appendChild(el("polygon", {
        class: drawn[i].cls,
        points: toAttr(drawn[i].projected),
        fill: drawn[i].fill,
        stroke: role === "liquid" ? "rgba(186,214,255,0.9)" : "#7ec8e3",
        "stroke-width": role === "liquid" ? 0.8 : 0.6
      }));
    }
  }

  function worldPoly(points, attrs) {
    var projected = [];
    var i;
    var node;
    for (i = 0; i < points.length; i++) projected.push(project(points[i][0], points[i][1], points[i][2]));
    node = el("polygon", attrs);
    node.setAttribute("points", toAttr(projected));
    return node;
  }

  function enqueue(near, node) {
    queue.push({ near: near, node: node });
  }

  function footprintNear(x, y, w, h, bias) {
    return project(x + w / 2, y + h / 2, 0).near + (bias || 0);
  }

  function fitOrbit() {
    var box = svg.getBBox();
    var pad = 22;
    var cx = box.x + box.width / 2;
    var cy = box.y + box.height / 2;
    var side = Math.max(box.width, box.height) + pad * 2;
    svg.setAttribute("viewBox", (cx - side / 2) + " " + (cy - side / 2) + " " + side + " " + side);
  }

  function cabinetPaint(machine) {
    if (machine.type === "dryer" || machine.paintedNumber <= 4) {
      return {
        top: "#ffffff", front: "#e7edf2", side: "#c3ced6",
        base: "#2b3136", baseTop: "#3c444b",
        panel: "#2c343c", panelTop: "#454e57"
      };
    }
    return {
      top: "#dce3e8", front: "#aeb8c0", side: "#7f8c96",
      base: "#23282c", baseTop: "#343b41",
      panel: "#2c343c", panelTop: "#4a545e"
    };
  }

  function doorSpec(machine, z) {
    var x = machine.x;
    var y = machine.y;
    var w = machine.w;
    var h = machine.h;
    if (machine.facing === "front") {
      return { axis: "y", fixed: y + h, c1: x + w / 2, z: z, normal: [0, 1, 0] };
    }
    if (machine.facing === "back") {
      return { axis: "y", fixed: y, c1: x + w / 2, z: z, normal: [0, -1, 0] };
    }
    return { axis: "x", fixed: x, c1: y + h / 2, z: z, normal: [-1, 0, 0] };
  }

  function discPoints(spec, radius, shift) {
    var steps = 20;
    var i;
    var a;
    var x;
    var y;
    var z;
    var parts = [];
    var along = shift || 0;
    var lift = (shift || 0) * 0.6;
    for (i = 0; i < steps; i++) {
      a = (i / steps) * Math.PI * 2;
      if (spec.axis === "y") {
        x = spec.c1 + Math.cos(a) * radius + along;
        y = spec.fixed;
        z = spec.z + Math.sin(a) * radius + lift;
      } else {
        x = spec.fixed;
        y = spec.c1 + Math.cos(a) * radius + along;
        z = spec.z + Math.sin(a) * radius + lift;
      }
      parts.push(project(x, y, z));
    }
    return parts;
  }

  function addDisc(group, spec, radius, fill, className, shift) {
    group.appendChild(el("polygon", {
      class: className,
      points: toAttr(discPoints(spec, radius, shift)),
      fill: fill,
      "pointer-events": "none"
    }));
  }

  function addOrbitDoorWater(group, spec, radius, id) {
    var pts = discPoints(spec, radius, 0);
    var clip;
    var g;
    var i;
    var minX;
    var maxX;
    var minY;
    var maxY;
    var level;
    var depth;
    var cx;
    if (!defs || !pts.length) return;
    minX = maxX = pts[0].x;
    minY = maxY = pts[0].y;
    for (i = 1; i < pts.length; i++) {
      if (pts[i].x < minX) minX = pts[i].x;
      if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].y < minY) minY = pts[i].y;
      if (pts[i].y > maxY) maxY = pts[i].y;
    }
    clip = el("clipPath", { id: "glass-" + id });
    clip.appendChild(el("polygon", { points: toAttr(pts) }));
    defs.appendChild(clip);
    cx = (minX + maxX) / 2;
    level = minY + (maxY - minY) * 0.45;
    depth = Math.max(1, maxY - level);
    g = el("g", { class: "door-water", "clip-path": "url(#glass-" + id + ")", "pointer-events": "none" });
    g.appendChild(el("path", {
      class: "wave-a",
      d: wavePath(minX, level, maxX - minX, Math.max(0.8, (maxY - minY) * 0.08), depth),
      fill: "rgba(90,150,255,0.5)"
    }));
    g.appendChild(el("path", {
      class: "wave-b",
      d: wavePath(minX, level + (maxY - minY) * 0.06, maxX - minX, Math.max(0.6, (maxY - minY) * 0.05), depth),
      fill: "rgba(30,80,220,0.42)"
    }));
    g.appendChild(el("circle", { class: "bubble bubble-0", cx: cx - (maxX - minX) * 0.12, cy: level + depth * 0.45, r: 1.1, fill: "rgba(220,235,255,0.85)" }));
    g.appendChild(el("circle", { class: "bubble bubble-1", cx: cx + (maxX - minX) * 0.1, cy: level + depth * 0.62, r: 0.8, fill: "rgba(220,235,255,0.7)" }));
    g.appendChild(el("circle", { class: "bubble bubble-2", cx: cx, cy: level + depth * 0.3, r: 0.7, fill: "rgba(220,235,255,0.75)" }));
    group.appendChild(g);
  }

  function labelCorner(machine, z) {
    var corners = [
      [machine.x, machine.y],
      [machine.x + machine.w, machine.y],
      [machine.x, machine.y + machine.h],
      [machine.x + machine.w, machine.y + machine.h]
    ];
    var best = null;
    var bestScore = -1e9;
    var i;
    var p;
    var score;
    for (i = 0; i < corners.length; i++) {
      p = project(corners[i][0], corners[i][1], z);
      score = p.x + p.y * 1.15;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  function addCornerNumber(group, machine, z, spec, rimR) {
    var p = labelCorner(machine, z);
    var pts;
    var i;
    var cx;
    var cy;
    var screenR;
    var dx;
    var dy;
    var dist;
    var need;
    if (!p) return;
    if (spec && rimR) {
      pts = discPoints(spec, rimR, 0);
      if (pts.length) {
        cx = 0;
        cy = 0;
        for (i = 0; i < pts.length; i++) {
          cx += pts[i].x;
          cy += pts[i].y;
        }
        cx /= pts.length;
        cy /= pts.length;
        screenR = Math.hypot(pts[0].x - cx, pts[0].y - cy);
        dx = p.x - cx;
        dy = p.y - cy;
        dist = Math.hypot(dx, dy) || 1;
        need = screenR + 18;
        if (dist < need) {
          p = { x: cx + (dx / dist) * need, y: cy + (dy / dist) * need };
        }
      }
    }
    addText(group, String(machine.paintedNumber), p.x, p.y, {
      class: "machine-number",
      "text-anchor": "end",
      "font-size": 11,
      "font-weight": 800,
      "pointer-events": "none"
    });
  }

  function addOrbitButtons(group, panel) {
    var vertical = panel.h > panel.w;
    var i;
    var px;
    var py;
    var p;
    for (i = 0; i < 3; i++) {
      if (vertical) {
        px = panel.x + panel.w / 2;
        py = panel.y + panel.h * (0.2 + i * 0.22);
      } else {
        px = panel.x + panel.w * (0.18 + i * 0.2);
        py = panel.y + panel.h / 2;
      }
      p = project(px, py, panel.z1 + 0.6);
      group.appendChild(el("circle", {
        class: "start-bloom start-bloom-" + i,
        cx: p.x, cy: p.y, r: 3.1,
        "pointer-events": "none"
      }));
      group.appendChild(el("circle", {
        class: "start-btn start-btn-" + i,
        cx: p.x, cy: p.y, r: 1.8,
        "pointer-events": "none"
      }));
    }
  }

  function addOrbitLiquid(group, machine, x, y, w, h, z0, z1) {
    var node = el("g", {
      class: "liquid",
      "pointer-events": "none",
      "data-mode": "orbit",
      "data-id": machine.id,
      "data-x": x,
      "data-y": y,
      "data-w": w,
      "data-h": h,
      "data-z0": z0,
      "data-z1": z1
    });
    group.appendChild(node);
    paintLiquidNode(node, liquidFraction(machine, liveByFascard[Number(machine.fascardId)]));
  }

  function numberSpot(machine, doorZ, topZ) {
    var spec = doorSpec(machine, doorZ);
    var n = cameraNear();
    var faces;
    var i;
    var dot;
    var bestDot = 0.08;
    var best = null;
    if (faceVisible(spec.normal)) {
      return {
        x: spec.axis === "y" ? spec.c1 : spec.fixed,
        y: spec.axis === "y" ? spec.fixed : spec.c1,
        z: doorZ
      };
    }
    faces = [
      { normal: [0, 1, 0], x: machine.x + machine.w / 2, y: machine.y + machine.h, z: doorZ },
      { normal: [0, -1, 0], x: machine.x + machine.w / 2, y: machine.y, z: doorZ },
      { normal: [1, 0, 0], x: machine.x + machine.w, y: machine.y + machine.h / 2, z: doorZ },
      { normal: [-1, 0, 0], x: machine.x, y: machine.y + machine.h / 2, z: doorZ }
    ];
    for (i = 0; i < faces.length; i++) {
      dot = faces[i].normal[0] * n.x + faces[i].normal[1] * n.y;
      if (dot > bestDot) {
        bestDot = dot;
        best = faces[i];
      }
    }
    if (best) return { x: best.x, y: best.y, z: best.z };
    return { x: machine.x + machine.w / 2, y: machine.y + machine.h / 2, z: topZ };
  }

  function addReadout(group, machine, spot) {
    var p = project(spot.x, spot.y, spot.z);
    var text;
    var width;
    var tag;
    if (!showPrices) return;
    text = priceTagText(machine);
    if (!text) return;
    width = Math.max(42, text.length * 6.2 + 10);
    tag = el("g", { class: "price-tag", "pointer-events": "none" });
    tag.appendChild(el("rect", {
      x: p.x - width / 2,
      y: p.y - 24,
      width: width,
      height: 14,
      rx: 3,
      fill: "#0c3058"
    }));
    addText(tag, text, p.x, p.y - 13, {
      "text-anchor": "middle",
      fill: "#ffffff",
      "font-size": 10,
      "font-weight": 800
    });
    group.appendChild(tag);
  }

  function panelBox(machine, zTop) {
    var depth = Math.min(12, machine.h * 0.2);
    var x = machine.x;
    var y = machine.y;
    var w = machine.w;
    var h = machine.h;
    if (machine.facing === "front") return { x: x + 3, y: y + h - depth, w: w - 6, h: depth, z0: zTop, z1: zTop + 3.2 };
    if (machine.facing === "back") return { x: x + 3, y: y, w: w - 6, h: depth, z0: zTop, z1: zTop + 3.2 };
    return { x: x, y: y + 3, w: depth, h: h - 6, z0: zTop, z1: zTop + 3.2 };
  }

  function drawOrbitWasher(machine) {
    var paints = cabinetPaint(machine);
    var group = el("g", { class: machineClass(machine) });
    var radii = doorRadii(faceSpan(machine), 0.65);
    var body0 = 4;
    var body1 = body0 + radii.rimR * 2 + 12;
    var doorZ = body0 + radii.rimR + 3;
    var spec;
    var panel;
    appendBox(group, machine.x, machine.y, machine.w, machine.h, 0, body0, paints, "base");
    appendBox(group, machine.x, machine.y, machine.w, machine.h, body0, body1, paints, "body");
    addOrbitLiquid(group, machine, machine.x, machine.y, machine.w, machine.h, body0, body1);
    panel = panelBox(machine, body1);
    appendBox(group, panel.x, panel.y, panel.w, panel.h, panel.z0, panel.z1, paints, "panel");
    addOrbitButtons(group, panel);
    spec = doorSpec(machine, doorZ);
    if (faceVisible(spec.normal)) addOrbitDoor(group, spec, radii, machine);
    addCornerNumber(group, machine, body0 + 1.5, spec, radii.rimR);
    addReadout(group, machine, numberSpot(machine, doorZ, body1 + 2));
    wrapMotion(group);
    arm(group, machine);
    enqueue(footprintNear(machine.x, machine.y, machine.w, machine.h, 1), group);
  }

  function drawOrbitStack(top, bottom) {
    var paints = cabinetPaint(top);
    var x = top.x;
    var y = top.y;
    var w = top.w;
    var h = top.h;
    var radii = doorRadii(faceSpan(top), 0.55);
    var pocket = radii.rimR * 2 + 11;
    var base1 = 4;
    var low1 = base1 + pocket;
    var high1 = low1 + pocket;
    var lowerZ = base1 + radii.rimR + 2.4;
    var upperZ = low1 + radii.rimR + 2.4;
    var lower = el("g", { class: machineClass(bottom) });
    var upper = el("g", { class: machineClass(top) });
    var spec;
    var upperPanel;
    appendBox(lower, x, y, w, h, 0, base1, paints, "base");
    appendBox(lower, x, y, w, h, base1, low1, paints, "body");
    addOrbitLiquid(lower, bottom, x, y, w, h, base1, low1);
    spec = doorSpec(bottom, lowerZ);
    if (faceVisible(spec.normal)) addOrbitDoor(lower, spec, radii, bottom);
    addCornerNumber(lower, bottom, base1 + 1, spec, radii.rimR);
    addOrbitButtons(lower, panelBox(bottom, low1 - 3.2));
    addReadout(lower, bottom, numberSpot(bottom, lowerZ, low1));
    wrapMotion(lower);
    arm(lower, bottom);
    appendBox(upper, x, y, w, h, low1, high1, paints, "body");
    addOrbitLiquid(upper, top, x, y, w, h, low1, high1);
    upperPanel = panelBox(top, high1);
    appendBox(upper, upperPanel.x, upperPanel.y, upperPanel.w, upperPanel.h, upperPanel.z0, upperPanel.z1, paints, "panel");
    addOrbitButtons(upper, upperPanel);
    spec = doorSpec(top, upperZ);
    if (faceVisible(spec.normal)) addOrbitDoor(upper, spec, radii, top);
    addCornerNumber(upper, top, low1 + 1, spec, radii.rimR);
    addReadout(upper, top, numberSpot(top, upperZ, high1));
    wrapMotion(upper);
    arm(upper, top);
    enqueue(footprintNear(x, y, w, h, 1), lower);
    enqueue(footprintNear(x, y, w, h, 2), upper);
  }

  function drawOrbitMachines() {
    var stacks = {};
    var order = [];
    var i;
    var machine;
    var parts;
    var top;
    var bottom;
    for (i = 0; i < machines.length; i++) {
      machine = machines[i];
      if (!machine.stack) {
        drawOrbitWasher(machine);
      } else {
        if (!stacks[machine.stack]) {
          stacks[machine.stack] = [];
          order.push(machine.stack);
        }
        stacks[machine.stack].push(machine);
      }
    }
    for (i = 0; i < order.length; i++) {
      parts = stacks[order[i]];
      top = parts[0].stackPosition === "top" ? parts[0] : parts[1];
      bottom = parts[0].stackPosition === "bottom" ? parts[0] : parts[1];
      drawOrbitStack(top, bottom);
    }
  }

  function wallBlocks(nx, ny) {
    var n = cameraNear();
    return nx * n.x + ny * n.y > 0.42;
  }

  function addWallRun(x, y, w, h, alongX) {
    var wood = {
      top: "#e0c08a", front: "#c4925a", side: "#a87540",
      base: "#8a6232", baseTop: "#e0c08a", panel: "#c4925a", panelTop: "#e0c08a"
    };
    var blue = {
      top: "#4ea0e4", front: "#1b6fbf", side: "#165a9c",
      base: "#124e88", baseTop: "#4ea0e4", panel: "#1b6fbf", panelTop: "#4ea0e4"
    };
    var span = alongX ? w : h;
    var step = 150;
    var i;
    var chunk;
    var nx;
    var ny;
    var nw;
    var nh;
    var group;
    for (i = 0; i < span; i += step) {
      chunk = Math.min(step, span - i);
      if (alongX) {
        nx = x + i;
        ny = y;
        nw = chunk;
        nh = h;
      } else {
        nx = x;
        ny = y + i;
        nw = w;
        nh = chunk;
      }
      group = el("g", { "pointer-events": "none" });
      appendBox(group, nx, ny, nw, nh, 0, 14, wood, "base");
      appendBox(group, nx, ny, nw, nh, 14, 42, blue, "body");
      enqueue(footprintNear(nx, ny, nw, nh), group);
    }
  }

  function drawWalls() {
    var room = floor.room;
    if (!wallBlocks(0, -1)) addWallRun(room.x, room.y, room.w, 16, true);
    if (!wallBlocks(-1, 0)) addWallRun(room.x, room.y, 16, room.h, false);
    if (!wallBlocks(1, 0)) addWallRun(room.x + room.w - 16, room.y, 16, room.h, false);
  }

  function drawStorefront() {
    var win = null;
    var door = null;
    var i;
    var n = cameraNear();
    var opacity = n.y > 0.45 ? 0.16 : 0.78;
    var x;
    var pw;
    var group;
    var frame = {
      top: "#163044", front: "#10283c", side: "#0c2030",
      base: "#0c2030", baseTop: "#163044", panel: "#10283c", panelTop: "#163044"
    };
    for (i = 0; i < fixtures.length; i++) {
      if (fixtures[i].id === "storefront") win = fixtures[i];
      if (fixtures[i].id === "entrance") door = fixtures[i];
    }
    if (win) {
      x = win.x;
      while (x < win.x + win.w - 1) {
        pw = Math.min(92, win.x + win.w - x);
        group = el("g", { "pointer-events": "none" });
        appendBox(group, x, win.y, Math.max(6, pw), win.h, 0, 22, frame, "base");
        appendBox(group, x, win.y, 5, win.h, 22, 74, frame, "body");
        group.appendChild(worldPoly([
          [x + 5, win.y + win.h, 24],
          [x + pw - 2, win.y + win.h, 24],
          [x + pw - 2, win.y + win.h, 70],
          [x + 5, win.y + win.h, 70]
        ], { fill: "#12384c", "fill-opacity": opacity, stroke: "#7ec8e3", "stroke-width": 0.8 }));
        appendBox(group, x, win.y, pw, win.h, 70, 78, frame, "body");
        enqueue(footprintNear(x, win.y, pw, win.h), group);
        x += pw;
      }
    }
    if (door) {
      group = el("g", { "pointer-events": "none" });
      appendBox(group, door.x, floor.floor.y + floor.floor.h - 4, door.w, 18, 0, 78, frame, "body");
      group.appendChild(worldPoly([
        [door.x + 6, floor.floor.y + floor.floor.h + 12, 8],
        [door.x + door.w - 6, floor.floor.y + floor.floor.h + 12, 8],
        [door.x + door.w - 6, floor.floor.y + floor.floor.h + 12, 70],
        [door.x + 6, floor.floor.y + floor.floor.h + 12, 70]
      ], { fill: "#12384c", "fill-opacity": opacity, stroke: "#7ec8e3", "stroke-width": 0.8 }));
      enqueue(footprintNear(door.x, floor.floor.y + floor.floor.h, door.w, 16), group);
    }
  }

  function drawOrbitFixtures() {
    var i;
    var item;
    var group;
    var paints;
    var labelAt;
    for (i = 0; i < fixtures.length; i++) {
      item = fixtures[i];
      if (item.kind === "box") {
        paints = {
          top: "#163044", front: "#10283c", side: "#0c2030",
          base: "#0c2030", baseTop: "#163044", panel: "#10283c", panelTop: "#163044"
        };
        if (item.variant === "soap") {
          paints = {
            top: "#6a5830", front: "#4a3c22", side: "#3a301c",
            base: "#3a301c", baseTop: "#6a5830", panel: "#4a3c22", panelTop: "#6a5830"
          };
        } else if (item.variant === "change") {
          paints = {
            top: "#1a4560", front: "#14384e", side: "#102c40",
            base: "#102c40", baseTop: "#1a4560", panel: "#071422", panelTop: "#7ee0ff"
          };
        } else if (item.variant === "office") {
          paints = {
            top: "#1a3348", front: "#142838", side: "#0e2030",
            base: "#0e2030", baseTop: "#1a3348", panel: "#142838", panelTop: "#1a3348"
          };
        }
        group = el("g", { "pointer-events": "none" });
        appendBox(group, item.x, item.y, item.w, item.h, 0, item.variant === "office" ? 80 : 64, paints, "body");
        if (item.variant === "change") {
          appendBox(group, item.x + 18, item.y + item.h - 2, item.w - 36, 3, 28, 48, paints, "panel");
        }
        labelAt = project(item.x + item.w / 2, item.y + item.h / 2, item.variant === "office" ? 84 : 68);
        addText(group, item.label, labelAt.x, labelAt.y, {
          "text-anchor": "middle",
          fill: item.variant === "soap" ? "#f3e2b0" : "#d7f4ff",
          "font-size": item.label.length > 10 ? 12 : 14,
          "font-weight": 800
        });
        enqueue(footprintNear(item.x, item.y, item.w, item.h, 3), group);
      } else if (item.kind === "counter") {
        paints = {
          top: "#1a3344", front: "#8a6240", side: "#6e4e32",
          base: "#5c4030", baseTop: "#1a3344", panel: "#8a6240", panelTop: "#1a3344"
        };
        var right = item.x + item.shortW;
        var longLeft = right - item.longW;
        var bend = item.y + item.longH - item.shortH;
        group = el("g", { "pointer-events": "none" });
        appendBox(group, longLeft, item.y, item.longW, item.longH, 0, 42, paints, "body");
        appendBox(group, item.x, bend, longLeft - item.x, item.shortH, 0, 42, paints, "body");
        labelAt = project(longLeft + item.longW / 2, item.y + item.longH * 0.45, 48);
        addText(group, "Service", labelAt.x, labelAt.y, {
          "text-anchor": "middle", fill: "#d7f4ff", "font-size": 13, "font-weight": 800
        });
        addText(group, "counter", labelAt.x, labelAt.y + 15, {
          "text-anchor": "middle", fill: "#d7f4ff", "font-size": 13, "font-weight": 800
        });
        enqueue(footprintNear(item.x, item.y, item.shortW, item.longH, 2), group);
      } else if (item.kind === "chair" && item.variant === "blue") {
        drawShellChair(item);
      } else if (item.kind === "chair") {
        drawRecliner(item);
      } else if (item.kind === "table") {
        paints = {
          top: "#8a6240", front: "#6e4e32", side: "#5c4030",
          base: "#3e2c20", baseTop: "#8a6240", panel: "#6e4e32", panelTop: "#8a6240"
        };
        group = el("g", { "pointer-events": "none" });
        appendBox(group, item.x + 6, item.y + 6, item.w - 12, item.h - 12, 0, 16, paints, "base");
        appendBox(group, item.x, item.y, item.w, item.h, 16, 22, paints, "body");
        enqueue(footprintNear(item.x, item.y, item.w, item.h), group);
      } else if (item.kind === "label") {
        labelAt = project(item.x, item.y, 24);
        group = el("g", { "pointer-events": "none" });
        addText(group, item.text, labelAt.x, labelAt.y, {
          "text-anchor": item.anchor || "middle",
          fill: "#9ad8ff",
          "font-size": item.size || 14,
          "font-weight": 800
        });
        enqueue(project(item.x, item.y, 0).near, group);
      }
    }
  }

  function drawShellChair(item) {
    var blue = {
      top: "#8fcdf8", front: "#3aa0ef", side: "#1d6eae",
      base: "#1a242c", baseTop: "#2c3a44", panel: "#1d6eae", panelTop: "#8fcdf8"
    };
    var x = item.x;
    var y = item.y;
    var w = item.w;
    var h = item.h;
    var group = el("g", { "pointer-events": "none" });
    appendBox(group, x + 6, y + 8, 4, 4, 0, 16, blue, "base");
    appendBox(group, x + w - 10, y + 8, 4, 4, 0, 16, blue, "base");
    appendBox(group, x + 6, y + h - 12, 4, 4, 0, 16, blue, "base");
    appendBox(group, x + w - 10, y + h - 12, 4, 4, 0, 16, blue, "base");
    appendBox(group, x + 10, y + 6, w - 14, h - 10, 16, 24, blue, "body");
    appendBox(group, x, y + 3, 10, h - 6, 18, 46, blue, "body");
    enqueue(footprintNear(x, y, w, h), group);
  }

  function drawRecliner(item) {
    var leather = {
      top: "#214978", front: "#163456", side: "#102844",
      base: "#0c1c30", baseTop: "#163456", panel: "#163456", panelTop: "#214978"
    };
    var roll = {
      top: "#8eb6dc", front: "#214e80", side: "#163456",
      base: "#102844", baseTop: "#8eb6dc", panel: "#214e80", panelTop: "#8eb6dc"
    };
    var back = {
      top: "#9ec4e8", front: "#1a3d68", side: "#122848",
      base: "#0c1c30", baseTop: "#9ec4e8", panel: "#1a3d68", panelTop: "#9ec4e8"
    };
    var x = item.x;
    var y = item.y;
    var w = item.w;
    var h = item.h;
    var group = el("g", { "pointer-events": "none" });
    var seam;
    appendBox(group, x + 10, y + 8, 5, 5, 0, 12, leather, "base");
    appendBox(group, x + w - 15, y + 8, 5, 5, 0, 12, leather, "base");
    appendBox(group, x + 10, y + h - 14, 5, 5, 0, 12, leather, "base");
    appendBox(group, x + w - 15, y + h - 14, 5, 5, 0, 12, leather, "base");
    appendBox(group, x + 16, y + 2, w - 32, h * 0.62, 12, 26, leather, "body");
    appendBox(group, x, y + 2, 16, h * 0.7, 14, 32, leather, "body");
    appendBox(group, x + w - 16, y + 2, 16, h * 0.7, 14, 32, leather, "body");
    appendBox(group, x + 3, y + 6, 12, h * 0.48, 32, 40, roll, "body");
    appendBox(group, x + w - 15, y + 6, 12, h * 0.48, 32, 40, roll, "body");
    appendBox(group, x + 12, y + h - 30, w - 24, 30, 16, 68, back, "body");
    seam = project(x + w / 2, y + h - 2, 40);
    group.appendChild(el("line", {
      x1: project(x + w / 2, y + h - 2, 58).x,
      y1: project(x + w / 2, y + h - 2, 58).y,
      x2: seam.x,
      y2: project(x + w / 2, y + h - 2, 24).y,
      stroke: "#091526",
      "stroke-width": 1.3,
      "pointer-events": "none"
    }));
    group.appendChild(el("line", {
      x1: project(x + w * 0.34, y + h - 2, 56).x,
      y1: project(x + w * 0.34, y + h - 2, 56).y,
      x2: project(x + w * 0.34, y + h - 2, 26).x,
      y2: project(x + w * 0.34, y + h - 2, 26).y,
      stroke: "#091526",
      "stroke-width": 1.1,
      "pointer-events": "none"
    }));
    group.appendChild(el("line", {
      x1: project(x + w * 0.66, y + h - 2, 56).x,
      y1: project(x + w * 0.66, y + h - 2, 56).y,
      x2: project(x + w * 0.66, y + h - 2, 26).x,
      y2: project(x + w * 0.66, y + h - 2, 26).y,
      stroke: "#091526",
      "stroke-width": 1.1,
      "pointer-events": "none"
    }));
    enqueue(footprintNear(x, y, w, h, 1), group);
  }

  function drawDeck() {
    var deck = floor.floor;
    var room = floor.room;
    var pad = 28;
    var x;
    var y;
    svg.appendChild(worldPoly([
      [room.x - pad, room.y - pad, 0],
      [room.x + room.w + pad, room.y - pad, 0],
      [room.x + room.w + pad, room.y + room.h + pad, 0],
      [room.x - pad, room.y + room.h + pad, 0]
    ], { fill: "#071422" }));
    svg.appendChild(worldPoly([
      [deck.x, deck.y, 0.4],
      [deck.x + deck.w, deck.y, 0.4],
      [deck.x + deck.w, deck.y + deck.h, 0.4],
      [deck.x, deck.y + deck.h, 0.4]
    ], { fill: "#0a1c30", stroke: "#7ec8e3", "stroke-width": 1 }));
    for (x = deck.x; x <= deck.x + deck.w; x += 46) {
      svg.appendChild(worldPoly([
        [x, deck.y, 0.8],
        [x + 1.2, deck.y, 0.8],
        [x + 1.2, deck.y + deck.h, 0.8],
        [x, deck.y + deck.h, 0.8]
      ], { fill: "#1c4c66" }));
    }
    for (y = deck.y; y <= deck.y + deck.h; y += 46) {
      svg.appendChild(worldPoly([
        [deck.x, y, 0.8],
        [deck.x + deck.w, y, 0.8],
        [deck.x + deck.w, y + 1.2, 0.8],
        [deck.x, y + 1.2, 0.8]
      ], { fill: "#1c4c66" }));
    }
  }

  function drawStreetArrow() {
    var y0 = floor.room.y + floor.room.h + 16;
    var y1 = y0 + 52;
    var x = CX + 80;
    var group = el("g", { class: "front-marker", "pointer-events": "none" });
    var label;
    group.appendChild(worldPoly([
      [x - 7, y0, 3],
      [x + 7, y0, 3],
      [x + 7, y1 - 18, 3],
      [x - 7, y1 - 18, 3]
    ], { fill: "#7ee0ff" }));
    group.appendChild(worldPoly([
      [x - 18, y1 - 18, 3],
      [x + 18, y1 - 18, 3],
      [x, y1, 3]
    ], { fill: "#7ee0ff" }));
    label = project(x, y0 - 6, 18);
    addText(group, "Front of store", label.x, label.y, {
      "text-anchor": "middle",
      fill: "#7ee0ff",
      "font-size": 16,
      "font-weight": 800
    });
    enqueue(project(x, y1, 0).near, group);
  }

  function drawOrbit() {
    queue = [];
    ensureDefs();
    drawDeck();
    drawWalls();
    drawStorefront();
    drawOrbitFixtures();
    drawOrbitMachines();
    drawStreetArrow();
    queue.sort(function (a, b) { return a.near - b.near; });
    var i;
    for (i = 0; i < queue.length; i++) svg.appendChild(queue[i].node);
    fitOrbit();
  }

  function sideName() {
    var deg = ((yaw % 360) + 360) % 360;
    var q = Math.round(deg / 90) % 4;
    return ["Front", "Right side", "Back", "Left side"][q];
  }

  function updateOrbitUi() {
    var box = document.getElementById("orbitControls");
    var name = document.getElementById("orbitSide");
    var left = document.getElementById("orbitLeft");
    var right = document.getElementById("orbitRight");
    var label = sideName();
    if (box) box.hidden = mode !== "tilted";
    if (name) name.textContent = label;
    if (left) left.setAttribute("aria-label", "Turn left. Now showing the " + label.toLowerCase() + ".");
    if (right) right.setAttribute("aria-label", "Turn right. Now showing the " + label.toLowerCase() + ".");
  }

  function stopCamera() {
    if (orbitFrame) {
      cancelAnimationFrame(orbitFrame);
      orbitFrame = 0;
    }
  }

  function turnCamera(delta) {
    var start = yaw;
    var end = yaw + delta;
    var t0;
    stopCamera();
    if (reduceMotion) {
      yaw = end;
      redraw();
      return;
    }
    t0 = performance.now();
    function frame(now) {
      var t = Math.min(1, (now - t0) / 520);
      var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      yaw = start + (end - start) * eased;
      redraw();
      if (t < 1) orbitFrame = requestAnimationFrame(frame);
      else {
        yaw = end;
        orbitFrame = 0;
        redraw();
      }
    }
    orbitFrame = requestAnimationFrame(frame);
  }

  function paintLive() {
    var nodes = svg.querySelectorAll(".machine");
    var marks = svg.querySelectorAll(".status-x");
    var i;
    var machine;
    var row;
    var group;
    var box;
    var washRun = 0;
    var washCard = 0;
    var dryRun = 0;
    var dryCard = 0;
    for (i = 0; i < marks.length; i++) {
      if (marks[i].parentNode) marks[i].parentNode.removeChild(marks[i]);
    }
    for (i = 0; i < nodes.length; i++) {
      nodes[i].classList.remove("is-running");
      nodes[i].classList.remove("is-offline");
    }
    if (liveOk) {
      for (i = 0; i < machines.length; i++) {
        machine = machines[i];
        if (!machine.hasCard) continue;
        if (machine.type === "dryer") dryCard += 1;
        else washCard += 1;
        row = liveByFascard[Number(machine.fascardId)];
        group = svg.querySelector('[data-id="' + machine.id + '"]');
        if (row && row.state === "running") {
          if (machine.type === "dryer") dryRun += 1;
          else washRun += 1;
          if (group) group.classList.add("is-running");
        } else if (row && row.state === "offline" && group) {
          group.classList.add("is-offline");
          box = group.getBBox();
          addText(group, "x", box.x + box.width - 6, box.y + 11, {
            class: "status-x",
            "text-anchor": "middle",
            "font-size": 11,
            "font-weight": 800,
            "pointer-events": "none",
            "aria-hidden": "true"
          });
        }
        if (group) {
          group.setAttribute("aria-label", ariaLabel(machine));
          if (group.firstChild && group.firstChild.localName === "title") {
            group.firstChild.textContent = ariaLabel(machine);
          }
        }
      }
    }
    if (liveSummary) {
      if (liveOk) {
        liveSummary.hidden = false;
        liveSummary.textContent = "WASHERS RUNNING " + washRun + " / " + washCard + " | DRYERS RUNNING " + dryRun + " / " + dryCard;
      } else {
        liveSummary.hidden = true;
        liveSummary.textContent = "";
      }
    }
    if (selectedId) showSelection(selectedId, false);
    refreshLiquids();
  }

  function paintLiquidNode(node, fraction) {
    var mode = node.getAttribute("data-mode");
    var x;
    var y;
    var w;
    var h;
    var lh;
    var fill;
    var glow;
    var line;
    var inset;
    var z0;
    var z1;
    var zTop;
    var drip;
    if (mode === "flat") {
      x = Number(node.getAttribute("data-x"));
      y = Number(node.getAttribute("data-y"));
      w = Number(node.getAttribute("data-w"));
      h = Number(node.getAttribute("data-h"));
      lh = Math.max(0, h * fraction);
      fill = node.querySelector(".liquid-fill");
      glow = node.querySelector(".liquid-glow");
      line = node.querySelector(".liquid-line");
      if (fill) {
        fill.setAttribute("y", y + h - lh);
        fill.setAttribute("height", lh);
      }
      if (glow) {
        glow.setAttribute("y", y + h - Math.max(0, lh - 1.4));
        glow.setAttribute("height", Math.max(0, lh - 1.4));
      }
      if (line) {
        line.setAttribute("y", y + h - lh);
        line.setAttribute("opacity", fraction > 0.03 && fraction < 0.98 ? "1" : "0");
      }
      return;
    }
    x = Number(node.getAttribute("data-x"));
    y = Number(node.getAttribute("data-y"));
    w = Number(node.getAttribute("data-w"));
    h = Number(node.getAttribute("data-h"));
    z0 = Number(node.getAttribute("data-z0"));
    z1 = Number(node.getAttribute("data-z1"));
    while (node.firstChild) node.removeChild(node.firstChild);
    if (fraction < 0.02) return;
    inset = 1.3;
    zTop = z0 + Math.max(0.8, (z1 - z0) * fraction);
    appendBox(node, x + inset, y + inset, Math.max(1, w - inset * 2), Math.max(1, h - inset * 2), z0, zTop, {
      top: "rgba(170,205,255,0.8)",
      front: "rgba(30,80,220,0.55)",
      side: "rgba(30,80,220,0.55)",
      base: "rgba(30,80,220,0.4)",
      baseTop: "rgba(170,205,255,0.8)",
      panel: "rgba(30,80,220,0.55)",
      panelTop: "rgba(170,205,255,0.8)"
    }, "liquid");
    drip = project(x + w / 2, y + h / 2, z0 + 0.4);
    node.appendChild(el("circle", {
      class: "liquid-drip",
      cx: drip.x,
      cy: drip.y,
      r: 1.2,
      fill: "rgba(120,170,255,0.85)"
    }));
  }

  function refreshLiquids() {
    var nodes = svg.querySelectorAll(".liquid");
    var i;
    var node;
    var machine;
    var row;
    for (i = 0; i < nodes.length; i++) {
      node = nodes[i];
      machine = findMachine(node.getAttribute("data-id"));
      row = machine ? liveByFascard[Number(machine.fascardId)] : null;
      paintLiquidNode(node, liquidFraction(machine, row));
    }
  }

  function pulseBursts() {
    var nodes;
    var i;
    var node;
    var next;
    var now;
    if (reduceMotion || document.hidden) return;
    nodes = svg.querySelectorAll(".machine.is-running");
    now = Date.now();
    for (i = 0; i < nodes.length; i++) {
      node = nodes[i];
      next = Number(node.getAttribute("data-burst"));
      if (!next) {
        node.setAttribute("data-burst", String(now + Math.random() * 8000));
        continue;
      }
      if (now < next || node.classList.contains("is-burst")) continue;
      node.classList.add("is-burst");
      node.setAttribute("data-burst", String(now + 6000 + Math.random() * 4000));
      window.setTimeout(function (elNode) {
        if (elNode) elNode.classList.remove("is-burst");
      }, 1200, node);
    }
  }

  function setupDemo() {
    var card = [];
    var i;
    var pick;
    var held;
    var machine;
    var total;
    var mins;
    var finish;
    var start;
    var badge = document.getElementById("demoBadge");
    var samples = [28, 18, 11, 6, 2];
    if (badge) badge.hidden = false;
    for (i = 0; i < machines.length; i++) {
      if (machines[i].hasCard) card.push(machines[i]);
    }
    for (i = card.length - 1; i > 0; i--) {
      pick = Math.floor(Math.random() * (i + 1));
      held = card[i];
      card[i] = card[pick];
      card[pick] = held;
    }
    liveByFascard = {};
    demoIds = [];
    for (i = 0; i < 5 && i < card.length; i++) {
      machine = card[i];
      total = cycleTotal(machine);
      mins = samples[i];
      finish = Date.now() + mins * 60000;
      start = finish - total * 60000;
      liveByFascard[Number(machine.fascardId)] = {
        state: "running",
        minutesLeft: mins,
        finishAt: new Date(finish).toISOString(),
        startAt: new Date(start).toISOString(),
        demoMins: mins,
        demoTotal: total
      };
      demoIds.push(Number(machine.fascardId));
    }
    liveOk = true;
    clockOffset = 0;
  }

  function advanceDemo() {
    var i;
    var row;
    var finish;
    var start;
    for (i = 0; i < demoIds.length; i++) {
      row = liveByFascard[demoIds[i]];
      if (!row) continue;
      finish = Date.parse(row.finishAt) - 60000;
      if (!Number.isFinite(finish) || finish <= Date.now()) {
        finish = Date.now() + row.demoMins * 60000;
      }
      start = finish - row.demoTotal * 60000;
      row.finishAt = new Date(finish).toISOString();
      row.startAt = new Date(start).toISOString();
    }
  }

  function tickMotion() {
    var pop;
    var before;
    var machine;
    if (document.hidden) return;
    if (demoOn) advanceDemo();
    refreshLiquids();
    pulseBursts();
    if (!selectedId) return;
    machine = findMachine(selectedId);
    pop = popover();
    if (!machine || !pop) return;
    before = pop.querySelector(".machine-pop-mins").textContent;
    fillPopover(machine);
    if (before !== pop.querySelector(".machine-pop-mins").textContent) placePopover();
  }

  function stopMotion() {
    if (!motionTimer) return;
    window.clearInterval(motionTimer);
    motionTimer = 0;
  }

  function startMotion() {
    stopMotion();
    if (document.hidden) return;
    motionTimer = window.setInterval(tickMotion, 1000);
  }

  function acceptLive(body) {
    var next = {};
    var rows;
    var i;
    var row;
    var when;
    liveOk = false;
    liveByFascard = {};
    if (!body || body.ok !== true || typeof body.updatedAt !== "string" || !Array.isArray(body.machines)) {
      paintLive();
      return;
    }
    when = Date.parse(body.updatedAt);
    if (!Number.isFinite(when) || Date.now() - when > 3 * 60 * 1000) {
      paintLive();
      return;
    }
    var serverMs = Date.parse(body.serverTime);
    clockOffset = Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
    rows = body.machines;
    for (i = 0; i < rows.length; i++) {
      row = rows[i];
      if (!row || !Number.isFinite(Number(row.id))) continue;
      if (row.state !== "running" && row.state !== "idle" && row.state !== "offline" && row.state !== "unknown") continue;
      next[Number(row.id)] = {
        state: row.state,
        minutesLeft: typeof row.minutesLeft === "number" ? row.minutesLeft : null,
        finishAt: typeof row.finishAt === "string" ? row.finishAt : null,
        startAt: typeof row.startAt === "string" ? row.startAt : null
      };
    }
    liveByFascard = next;
    liveOk = true;
    paintLive();
  }

  function pullStatus() {
    if (document.hidden) return;
    fetch(statusUrl, { cache: "no-store" }).then(function (response) {
      return response.json();
    }).then(acceptLive).catch(function () {
      liveOk = false;
      liveByFascard = {};
      paintLive();
    });
  }

  function stopLive() {
    if (!liveTimer) return;
    window.clearInterval(liveTimer);
    liveTimer = 0;
  }

  function startLive() {
    stopLive();
    if (demoOn || document.hidden) return;
    if (window.__floorLiveHold) return;
    pullStatus();
    liveTimer = window.setInterval(pullStatus, 30000);
  }

  function redraw() {
    var keep = selectedId;
    clearSvg();
    svg.classList.toggle("show-prices", showPrices);
    svg.classList.toggle("is-tilted", mode === "tilted");
    if (mode === "tilted") drawOrbit();
    else drawFlat();
    if (keep) showSelection(keep, false);
    paintLive();
    growHits();
    updateOrbitUi();
  }

  function growHits() {
    var nodes = svg.querySelectorAll(".machine");
    var i;
    var node;
    var body;
    var vb;
    var box;
    var scale;
    var need;
    var padX;
    var padY;
    var hit;
    for (i = 0; i < nodes.length; i++) {
      node = nodes[i];
      body = node.querySelector(".machine-body, .cab-front, .cab-top");
      if (!body) continue;
      try { vb = body.getBBox(); } catch (err) { continue; }
      box = body.getBoundingClientRect();
      if (!box.width || !vb.width) continue;
      scale = box.width / vb.width;
      need = 36 / scale;
      padX = Math.max(0, (need - vb.width) / 2);
      padY = Math.max(0, (need - vb.height) / 2);
      hit = node.querySelector(".hit-pad");
      if (padX < 0.4 && padY < 0.4) {
        if (hit && hit.parentNode) hit.parentNode.removeChild(hit);
        continue;
      }
      if (!hit) {
        hit = el("rect", { class: "hit-pad" });
        node.insertBefore(hit, node.firstChild);
      }
      hit.setAttribute("x", String(vb.x - padX));
      hit.setAttribute("y", String(vb.y - padY));
      hit.setAttribute("width", String(vb.width + padX * 2));
      hit.setAttribute("height", String(vb.height + padY * 2));
    }
  }

  function applyZoom() {
    var frame = document.getElementById("floorScroll");
    if (zoom > 1.02) {
      svg.style.width = (100 * zoom) + "%";
      svg.style.height = "auto";
      svg.style.maxHeight = "none";
    } else {
      svg.style.width = "";
      svg.style.height = "";
      svg.style.maxHeight = "";
    }
    svg.style.minWidth = "0";
    if (frame) frame.classList.toggle("is-zoomed", zoom > 1.02);
  }

  function setPressed(button, on) {
    if (button) button.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function bindControls() {
    var flatBtn = document.getElementById("viewFlat");
    var tiltBtn = document.getElementById("viewTilted");
    var priceBtn = document.getElementById("showPrices");
    var zoomInBtn = document.getElementById("zoomIn");
    var zoomOutBtn = document.getElementById("zoomOut");
    var leftBtn = document.getElementById("orbitLeft");
    var rightBtn = document.getElementById("orbitRight");
    if (flatBtn) {
      flatBtn.addEventListener("click", function () {
        stopCamera();
        mode = "flat";
        setPressed(flatBtn, true);
        setPressed(tiltBtn, false);
        redraw();
      });
    }
    if (tiltBtn) {
      tiltBtn.addEventListener("click", function () {
        mode = "tilted";
        setPressed(flatBtn, false);
        setPressed(tiltBtn, true);
        redraw();
      });
    }
    if (priceBtn) {
      priceBtn.addEventListener("click", function () {
        showPrices = !showPrices;
        setPressed(priceBtn, showPrices);
        redraw();
      });
    }
    if (zoomInBtn) {
      zoomInBtn.addEventListener("click", function () {
        zoom = Math.min(2.25, Math.round((zoom + 0.25) * 100) / 100);
        applyZoom();
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener("click", function () {
        zoom = Math.max(0.75, Math.round((zoom - 0.25) * 100) / 100);
        applyZoom();
      });
    }
    if (leftBtn) {
      leftBtn.addEventListener("click", function () {
        if (mode !== "tilted") return;
        turnCamera(-90);
      });
    }
    if (rightBtn) {
      rightBtn.addEventListener("click", function () {
        if (mode !== "tilted") return;
        turnCamera(90);
      });
    }
  }

  buildList();
  bindControls();
  applyZoom();
  if (demoOn) setupDemo();
  redraw();
  var popRoot = popover();
  if (popRoot) {
    popRoot.querySelector(".machine-pop-close").addEventListener("click", function (event) {
      event.stopPropagation();
      clearSelection();
    });
  }
  document.addEventListener("click", function (event) {
    var target;
    if (!selectedId) return;
    target = event.target;
    if (target.closest && (target.closest(".machine") || target.closest("#machinePop") || target.closest(".floor-chips"))) return;
    clearSelection();
  });
  window.addEventListener("resize", function () {
    growHits();
    if (selectedId) placePopover();
  });
  window.addEventListener("scroll", function () {
    if (selectedId) placePopover();
  }, true);
  window.setInterval(function () {
    var machine;
    if (!selectedId) return;
    machine = findMachine(selectedId);
    if (!machine) return;
    fillPopover(machine);
    placePopover();
  }, 30000);
  document.addEventListener("visibilitychange", function () {
    document.documentElement.classList.toggle("anim-paused", document.hidden);
    if (document.hidden) {
      stopLive();
      stopMotion();
    } else {
      startLive();
      startMotion();
    }
  });
  startMotion();
  startLive();
  window.__applyFloorStatus = acceptLive;
})();
