/* Draws the 2D floor plan from window.MACHINES and window.FIXTURES.
   Live status is not shown. Almost done, later, is the last
   window.ALMOST_DONE_MINUTES of a cycle unless FasCard sends its own status. */
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.getElementById("floorSvg");
  var detailKicker = document.getElementById("floorDetailKicker");
  var detailTitle = document.getElementById("floorDetailTitle");
  var detailCopy = document.getElementById("floorDetailCopy");
  var list = document.getElementById("floorList");
  var fallback = document.getElementById("floorFallback");
  var floor = window.FLOOR;
  var machines = window.MACHINES || [];
  var fixtures = window.FIXTURES || [];
  var mode = "flat";
  var showPrices = false;
  var selectedId = null;
  var zoom = 1;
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

  function priceSentence(machine) {
    var prices = machine.prices;
    if (!prices) return "";
    if (prices.kind === "single") return money(prices.amount) + ".";
    if (prices.kind === "temps") {
      return "Cold " + money(prices.cold) + ". Warm " + money(prices.warm) + ". Hot " + money(prices.hot) + ".";
    }
    return "$0.25 for 4 minutes.";
  }

  function paySentence(machine) {
    if (machine.hasCard) return "Card. Live status coming soon.";
    return "Coin only, no live status.";
  }

  function priceTagText(machine) {
    var prices = machine.prices;
    if (!prices) return "";
    if (prices.kind === "timed") return "$0.25";
    if (prices.kind === "single") return money(prices.amount);
    return "from " + money(prices.cold);
  }

  function machineClass(machine) {
    var size = machine.type === "dryer" ? "size-dryer" : "size-" + machine.sizeLb;
    var kind = machine.type === "dryer" ? " is-dryer" : "";
    return "machine " + size + kind;
  }

  function ariaLabel(machine) {
    var kind = machine.type === "washer" ? "Washer" : "Dryer";
    var pocket = "";
    if (machine.stackPosition === "top") pocket = " Top pocket.";
    if (machine.stackPosition === "bottom") pocket = " Bottom pocket.";
    var size = machine.sizeLb ? machine.sizeLb + " pound " : "";
    return kind + " " + machine.paintedNumber + ". " + size + machine.brand + "." + pocket + " " + whereText(machine) + " " + priceSentence(machine) + " " + paySentence(machine);
  }

  function doorBar(x, y, w, h, facing) {
    var inset = Math.min(w, h) * 0.2;
    if (facing === "front") {
      return { x: x + inset, y: y + h - 7, w: w - inset * 2, h: 7 };
    }
    if (facing === "back") {
      return { x: x + inset, y: y, w: w - inset * 2, h: 7 };
    }
    return { x: x, y: y + inset, w: 7, h: h - inset * 2 };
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
    node.addEventListener("click", function () {
      select(machine.id);
    });
    node.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(machine.id);
      }
    });
  }

  function drawFlatRoom() {
    svg.appendChild(el("rect", {
      x: 0, y: 0, width: 1000, height: 1320, fill: "#f4f8fd"
    }));
    svg.appendChild(el("rect", {
      x: floor.room.x,
      y: floor.room.y,
      width: floor.room.w,
      height: floor.room.h,
      rx: 10,
      fill: "#1a4468"
    }));
    svg.appendChild(el("rect", {
      x: floor.floor.x,
      y: floor.floor.y,
      width: floor.floor.w,
      height: floor.floor.h,
      rx: 4,
      fill: "#e7f2fb"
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
    var fill = "#f4f7fb";
    var stroke = "#8aa4bb";
    var text = "#143a5c";
    if (item.variant === "soap") {
      fill = "#f8e7a8";
      stroke = "#c6a24a";
      text = "#5c4a12";
    } else if (item.variant === "change") {
      fill = "#d9ebf8";
      stroke = "#6f9bbd";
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
      fill: "#fffdf8",
      stroke: "#b8894f",
      "stroke-width": 3,
      "stroke-linejoin": "round"
    }));
    addText(group, "Service", labelX, y + item.longH * 0.58, {
      "text-anchor": "middle",
      fill: "#6a4b22",
      "font-size": 13,
      "font-weight": 800
    });
    addText(group, "counter", labelX, y + item.longH * 0.58 + 16, {
      "text-anchor": "middle",
      fill: "#6a4b22",
      "font-size": 13,
      "font-weight": 800
    });
    svg.appendChild(group);
  }

  function drawChair(item) {
    var fill = item.variant === "black" ? "#243044" : "#2f8fe0";
    var stroke = item.variant === "black" ? "#101820" : "#1d6eae";
    svg.appendChild(el("rect", {
      x: item.x, y: item.y, width: item.w, height: item.h, rx: 12,
      fill: fill, stroke: stroke, "stroke-width": 1.5
    }));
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
      fill: "#c5e4f7", stroke: "#7eafd0", "stroke-width": 1
    }));
    var mullion;
    for (mullion = item.x + 36; mullion < item.x + item.w - 8; mullion += 36) {
      group.appendChild(el("line", {
        x1: mullion, y1: item.y, x2: mullion, y2: item.y + item.h,
        stroke: "#7eafd0", "stroke-width": 1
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
      fill: "#f4f8fd"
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
      fill: "#1a4468",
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

  function drawWasher(machine) {
    var group = el("g", { class: machineClass(machine) });
    var bar = doorBar(machine.x, machine.y, machine.w, machine.h, machine.facing);
    var cx = machine.x + machine.w / 2;
    var cy = machine.y + machine.h / 2 + (machine.facing === "back" ? 4 : 0);
    var tagY = machine.facing === "back" ? machine.y + 22 : machine.y + machine.h - 18;
    group.appendChild(el("rect", {
      class: "machine-body",
      x: machine.x, y: machine.y, width: machine.w, height: machine.h, rx: 8
    }));
    group.appendChild(el("circle", {
      class: "machine-door",
      cx: cx,
      cy: cy,
      r: Math.min(machine.w, machine.h) * 0.22
    }));
    addText(group, String(machine.paintedNumber), cx, cy + 5, {
      class: "machine-number",
      "text-anchor": "middle",
      fill: "#0c3058",
      "font-size": 18,
      "font-weight": 800,
      "pointer-events": "none"
    });
    addText(group, machine.sizeLb + " lb", cx, machine.facing === "back" ? machine.y + machine.h - 12 : machine.y + 16, {
      class: "machine-size",
      "text-anchor": "middle",
      fill: "#1d5f8a",
      "font-size": 12,
      "font-weight": 800,
      "pointer-events": "none"
    });
    drawPriceTag(group, machine, cx, tagY, "middle");
    group.appendChild(el("rect", {
      class: "door-bar",
      x: bar.x, y: bar.y, width: bar.w, height: bar.h, rx: 2
    }));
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
    var bar = doorBar(top.x, top.y, top.w, top.h, top.facing);
    var marker = el("rect", {
      class: "door-bar",
      x: bar.x, y: bar.y, width: bar.w, height: bar.h, rx: 2,
      "pointer-events": "none"
    });
    svg.appendChild(marker);
  }

  function drawPocket(machine, x, y, w, h, isTop) {
    var group = el("g", { class: machineClass(machine) });
    var second = isTop ? "top" : "bottom";
    if (showPrices) second = "$0.25";
    group.appendChild(el("rect", {
      class: "machine-body",
      x: x, y: y, width: w, height: h,
      rx: 6
    }));
    addText(group, String(machine.paintedNumber), x + w / 2 + 4, y + h * 0.42, {
      class: "machine-number",
      "text-anchor": "middle",
      fill: "#0c3058",
      "font-size": 14,
      "font-weight": 800,
      "pointer-events": "none"
    });
    addText(group, second, x + w / 2 + 4, y + h * 0.78, {
      class: showPrices ? "price-tag-text" : "machine-size",
      "text-anchor": "middle",
      fill: showPrices ? "#0c3058" : "#1d5f8a",
      "font-size": 9,
      "font-weight": 800,
      "pointer-events": "none"
    });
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

  function select(id) {
    var machine = findMachine(id);
    var nodes;
    var chips;
    var i;
    var on;
    var facts;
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
    if (machine.stackPosition === "top") detailKicker.textContent = "Top pocket";
    else if (machine.stackPosition === "bottom") detailKicker.textContent = "Bottom pocket";
    else detailKicker.textContent = machine.type === "washer" ? "Washer" : "Dryer";
    detailTitle.textContent = (machine.type === "washer" ? "Washer " : "Dryer ") + machine.paintedNumber;
    facts = machine.sizeLb ? machine.sizeLb + " lb. " + machine.brand + "." : machine.brand + ".";
    detailCopy.textContent = facts + " " + whereText(machine) + " " + priceSentence(machine) + " " + paySentence(machine);
    scrollIntoFrame(id);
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
        select(event.currentTarget.getAttribute("data-id"));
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
    var nodes = svg.querySelectorAll(".machine");
    var chips = list ? list.querySelectorAll("button") : [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      nodes[i].classList.remove("is-selected");
      nodes[i].setAttribute("aria-pressed", "false");
    }
    for (i = 0; i < chips.length; i++) {
      chips[i].classList.remove("is-selected");
      chips[i].setAttribute("aria-pressed", "false");
    }
    selectedId = null;
    detailKicker.textContent = "Machines";
    detailTitle.textContent = "Select a washer or dryer";
    detailCopy.textContent = "The number, size, brand, and price show here.";
  });

  function clearSvg() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function drawFlat() {
    svg.setAttribute("viewBox", floor.viewBox);
    drawFlatRoom();
    drawFixtures();
    drawMachines();
  }

  var ISO_X = 0.86;
  var ISO_Y = 0.46;

  function project(x, y, z) {
    return {
      x: (x - y) * ISO_X,
      y: (x + y) * ISO_Y - z
    };
  }

  function lerpPoint(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  function midPoint(a, b) {
    return lerpPoint(a, b, 0.5);
  }

  function polyPoints(points) {
    var i;
    var parts = [];
    for (i = 0; i < points.length; i++) {
      parts.push(points[i].x.toFixed(1) + "," + points[i].y.toFixed(1));
    }
    return parts.join(" ");
  }

  function boxCorners(x, y, w, h, z) {
    return {
      p00: project(x, y, 0),
      p10: project(x + w, y, 0),
      p11: project(x + w, y + h, 0),
      p01: project(x, y + h, 0),
      t00: project(x, y, z),
      t10: project(x + w, y, z),
      t11: project(x + w, y + h, z),
      t01: project(x, y + h, z)
    };
  }

  function tierColors(machine) {
    var row;
    if (!showPrices) {
      if (machine && machine.type === "dryer") {
        return { front: "#e7eef6", side: "#d3dee8", top: "#f4f7fb", stroke: "#5d7590" };
      }
      return { front: "#fbfdff", side: "#d7e6f3", top: "#f7fbfe", stroke: "#24567f" };
    }
    row = {
      20: ["#d7f3ff", "#b9e2f8", "#eef9ff", "#1d6eae"],
      30: ["#c9f6ea", "#a6e4d4", "#e7fbf5", "#1c7a68"],
      40: ["#c5dcff", "#a9c6f5", "#e7f0ff", "#2457a8"],
      45: ["#ffe3a8", "#f3cf86", "#fff4d8", "#8a6232"],
      60: ["#ffd0bf", "#f3b39a", "#ffe8df", "#a14d32"]
    };
    if (!machine || machine.type === "dryer") row = ["#e4dff8", "#cdc6ee", "#f4f1fc", "#5b4d86"];
    else row = row[machine.sizeLb];
    return { front: row[0], side: row[1], top: row[2], stroke: row[3] };
  }

  function addFace(parent, points, fill, stroke, className) {
    parent.appendChild(el("polygon", {
      class: className,
      points: polyPoints(points),
      fill: fill,
      stroke: stroke,
      "stroke-width": 1.2,
      "stroke-linejoin": "round"
    }));
  }

  function drawPrism(parent, corners, colors) {
    addFace(parent, [corners.p00, corners.p01, corners.t01, corners.t00], colors.side, colors.stroke, "machine-side");
    addFace(parent, [corners.p01, corners.p11, corners.t11, corners.t01], colors.front, colors.stroke, "machine-front");
    addFace(parent, [corners.t00, corners.t10, corners.t11, corners.t01], colors.top, colors.stroke, "machine-top");
  }

  function doorFace(corners, facing) {
    if (facing === "back") return null;
    if (facing === "into-room") {
      return [corners.p00, corners.p01, corners.t01, corners.t00];
    }
    return [corners.p01, corners.p11, corners.t11, corners.t01];
  }

  function faceCenter(points) {
    return {
      x: (points[0].x + points[1].x + points[2].x + points[3].x) / 4,
      y: (points[0].y + points[1].y + points[2].y + points[3].y) / 4
    };
  }

  function splitFace(points) {
    var midA = midPoint(points[0], points[3]);
    var midB = midPoint(points[1], points[2]);
    return {
      lower: [points[0], points[1], midB, midA],
      upper: [midA, midB, points[2], points[3]]
    };
  }

  function drawDoorMark(parent, at, radius) {
    parent.appendChild(el("circle", {
      class: "machine-door",
      cx: at.x,
      cy: at.y,
      r: radius,
      "pointer-events": "none"
    }));
  }

  function drawPanel(parent, at) {
    parent.appendChild(el("rect", {
      class: "machine-panel",
      x: at.x - 9,
      y: at.y - 5,
      width: 18,
      height: 9,
      rx: 2,
      fill: "#143a5c",
      "pointer-events": "none"
    }));
    parent.appendChild(el("circle", {
      cx: at.x - 3,
      cy: at.y,
      r: 1.3,
      fill: "#9ad8ff",
      "pointer-events": "none"
    }));
    parent.appendChild(el("circle", {
      cx: at.x + 3,
      cy: at.y,
      r: 1.3,
      fill: "#9ad8ff",
      "pointer-events": "none"
    }));
  }

  function drawIsoWasher(machine) {
    var z = 64;
    var colors = tierColors(machine);
    var corners = boxCorners(machine.x, machine.y, machine.w, machine.h, z);
    var face = doorFace(corners, machine.facing);
    var group = el("g", { class: machineClass(machine) });
    var doorAt;
    var panelAt;
    var numberAt;
    var topCenter;
    drawPrism(group, corners, colors);
    if (face) {
      doorAt = lerpPoint(faceCenter(face), midPoint(face[0], face[1]), 0.2);
      panelAt = lerpPoint(faceCenter(face), midPoint(face[3], face[2]), 0.45);
      panelAt = { x: panelAt.x + 12, y: panelAt.y };
      numberAt = doorAt;
    } else {
      topCenter = faceCenter([corners.t00, corners.t10, corners.t11, corners.t01]);
      doorAt = lerpPoint(midPoint(corners.t00, corners.t10), topCenter, 0.35);
      panelAt = { x: doorAt.x + 16, y: doorAt.y + 8 };
      numberAt = doorAt;
    }
    drawDoorMark(group, doorAt, 12);
    drawPanel(group, panelAt);
    addText(group, String(machine.paintedNumber), numberAt.x, numberAt.y + 4, {
      "text-anchor": "middle",
      fill: "#0c3058",
      "font-size": 13,
      "font-weight": 800,
      "pointer-events": "none"
    });
    topCenter = faceCenter([corners.t00, corners.t10, corners.t11, corners.t01]);
    drawPriceTag(group, machine, topCenter.x, topCenter.y - 8, "middle");
    group.appendChild(el("polygon", {
      points: polyPoints([corners.t00, corners.t10, corners.t11, corners.t01]),
      fill: "transparent"
    }));
    if (face) {
      group.appendChild(el("polygon", {
        points: polyPoints(face),
        fill: "transparent"
      }));
    }
    arm(group, machine);
    svg.appendChild(group);
  }

  function drawIsoPocket(machine, facePoints, radius, extraPoints) {
    var center = faceCenter(facePoints);
    var group = el("g", { class: machineClass(machine) });
    var panelAt = lerpPoint(center, midPoint(facePoints[3], facePoints[2]), 0.55);
    group.appendChild(el("polygon", {
      class: "machine-hit",
      points: polyPoints(facePoints),
      fill: "transparent"
    }));
    if (extraPoints) {
      group.appendChild(el("polygon", {
        points: polyPoints(extraPoints),
        fill: "transparent"
      }));
    }
    drawDoorMark(group, center, radius);
    drawPanel(group, { x: panelAt.x + 11, y: panelAt.y });
    addText(group, String(machine.paintedNumber), center.x, center.y + 4, {
      "text-anchor": "middle",
      fill: "#0c3058",
      "font-size": 12,
      "font-weight": 800,
      "pointer-events": "none"
    });
    drawPriceTag(group, machine, center.x + 28, center.y - 16, "middle");
    arm(group, machine);
    svg.appendChild(group);
  }

  function drawIsoStack(parts) {
    var top = null;
    var bottom = null;
    var i;
    var colors;
    var corners;
    var face;
    var halves;
    var body;
    for (i = 0; i < parts.length; i++) {
      if (parts[i].stackPosition === "top") top = parts[i];
      if (parts[i].stackPosition === "bottom") bottom = parts[i];
    }
    if (!top || !bottom) return;
    colors = tierColors(top);
    corners = boxCorners(top.x, top.y, top.w, top.h, 132);
    face = doorFace(corners, top.facing) || [corners.p00, corners.p01, corners.t01, corners.t00];
    halves = splitFace(face);
    body = el("g", { "pointer-events": "none" });
    drawPrism(body, corners, colors);
    svg.appendChild(body);
    drawIsoPocket(bottom, halves.lower, 9);
    drawIsoPocket(top, halves.upper, 9, [corners.t00, corners.t10, corners.t11, corners.t01]);
  }

  function fixtureColors(item) {
    if (item.variant === "soap") return { front: "#f8e7a8", side: "#e4d08a", top: "#fff6d4", stroke: "#c6a24a", text: "#5c4a12" };
    if (item.variant === "change") return { front: "#d9ebf8", side: "#c3d9ec", top: "#eef6fc", stroke: "#6f9bbd", text: "#143a5c" };
    if (item.variant === "black") return { front: "#243044", side: "#1a2433", top: "#314158", stroke: "#101820", text: "#fff" };
    if (item.variant === "blue") return { front: "#2f8fe0", side: "#1d6eae", top: "#67b0ee", stroke: "#1d6eae", text: "#fff" };
    if (item.variant === "wood") return { front: "#c4925a", side: "#a87540", top: "#ddb07a", stroke: "#8a6232", text: "#fff" };
    return { front: "#f4f7fb", side: "#d5e0ea", top: "#ffffff", stroke: "#8aa4bb", text: "#143a5c" };
  }

  function drawIsoBox(x, y, w, h, z, colors, label) {
    var corners = boxCorners(x, y, w, h, z);
    var group = el("g", { "pointer-events": "none" });
    var topCenter;
    drawPrism(group, corners, colors);
    if (label) {
      topCenter = faceCenter([corners.t00, corners.t10, corners.t11, corners.t01]);
      addText(group, label, topCenter.x, topCenter.y + 4, {
        "text-anchor": "middle",
        fill: colors.text,
        "font-size": label.length > 10 ? 11 : 13,
        "font-weight": 800
      });
    }
    svg.appendChild(group);
  }

  function drawIsoCounter(item) {
    var right = item.x + item.shortW;
    var longLeft = right - item.longW;
    var bottom = item.y + item.longH;
    var bend = bottom - item.shortH;
    var colors = { front: "#fffdf8", side: "#f3e6d2", top: "#fffaf2", stroke: "#b8894f", text: "#6a4b22" };
    drawIsoBox(longLeft, item.y, item.longW, item.longH, 36, colors, "Service");
    drawIsoBox(item.x, bend, longLeft - item.x, item.shortH, 36, colors, "");
  }

  function drawIsoDoor(item) {
    var wallBottom = floor.room.y + floor.room.h;
    var hingeX = item.x;
    var radius = item.w;
    var leafA = project(hingeX, wallBottom, 0);
    var leafB = project(hingeX, wallBottom + radius, 8);
    var steps;
    var points;
    var angle;
    var spot;
    var d;
    svg.appendChild(el("line", {
      x1: leafA.x, y1: leafA.y, x2: leafB.x, y2: leafB.y,
      stroke: "#1a4468", "stroke-width": 2, "pointer-events": "none"
    }));
    points = [];
    for (steps = 0; steps <= 8; steps++) {
      angle = (Math.PI / 2) * (steps / 8);
      spot = project(hingeX + Math.cos(angle) * radius, wallBottom + Math.sin(angle) * radius, 0);
      points.push(spot.x.toFixed(1) + "," + spot.y.toFixed(1));
    }
    d = "M " + points.join(" L ");
    svg.appendChild(el("path", {
      d: d,
      fill: "none",
      stroke: "#1d6eae",
      "stroke-width": 1.5,
      "stroke-dasharray": "5 4",
      "pointer-events": "none"
    }));
  }

  function drawTiltedFixture(item) {
    var colors;
    if (item.kind === "box") {
      colors = fixtureColors(item);
      drawIsoBox(item.x, item.y, item.w, item.h, 46, colors, item.label);
    } else if (item.kind === "counter") {
      drawIsoCounter(item);
    } else if (item.kind === "chair") {
      colors = fixtureColors(item);
      drawIsoBox(item.x, item.y, item.w, item.h, 28, colors, "");
    } else if (item.kind === "table") {
      colors = fixtureColors(item);
      drawIsoBox(item.x, item.y, item.w, item.h, 18, colors, "");
    } else if (item.kind === "windows") {
      drawIsoBox(item.x, item.y, item.w, item.h, 14, {
        front: "#c5e4f7", side: "#a9d3ee", top: "#e7f6fd", stroke: "#7eafd0", text: "#143a5c"
      }, "");
    } else if (item.kind === "door") {
      drawIsoDoor(item);
    } else if (item.kind === "label") {
      var spot = project(item.x, item.y, 20);
      addText(svg, item.text, spot.x, spot.y, {
        "text-anchor": item.anchor || "middle",
        fill: "#1a4468",
        "font-size": item.size || 14,
        "font-weight": 800,
        "pointer-events": "none"
      });
    }
  }

  function depthOf(x, y, w, h) {
    return (y + (h || 0) / 2) - (x + (w || 0) / 2);
  }

  function paintBackdrop() {
    var box = svg.getBBox();
    var pad = 36;
    var vx = box.x - pad;
    var vy = box.y - pad;
    var vw = box.width + pad * 2;
    var vh = box.height + pad * 2;
    var bg = el("rect", { x: vx, y: vy, width: vw, height: vh, fill: "#f4f8fd" });
    svg.insertBefore(bg, svg.firstChild);
    svg.setAttribute("viewBox", vx + " " + vy + " " + vw + " " + vh);
  }

  function drawTilted() {
    var jobs = [];
    var stacks = {};
    var order = [];
    var i;
    var machine;
    var item;
    var roomCorners;
    var floorCorners;
    roomCorners = boxCorners(floor.room.x, floor.room.y, floor.room.w, floor.room.h, 0);
    floorCorners = boxCorners(floor.floor.x, floor.floor.y, floor.floor.w, floor.floor.h, 2);
    svg.appendChild(el("polygon", {
      points: polyPoints([roomCorners.t00, roomCorners.t10, roomCorners.t11, roomCorners.t01]),
      fill: "#1a4468"
    }));
    svg.appendChild(el("polygon", {
      points: polyPoints([floorCorners.t00, floorCorners.t10, floorCorners.t11, floorCorners.t01]),
      fill: "#e7f2fb"
    }));
    for (i = 0; i < fixtures.length; i++) {
      item = fixtures[i];
      jobs.push({
        depth: depthOf(item.x || 0, item.y || floor.room.y + floor.room.h, item.w || item.shortW || 0, item.h || item.longH || 0),
        item: item
      });
    }
    for (i = 0; i < machines.length; i++) {
      machine = machines[i];
      if (machine.stack) {
        if (!stacks[machine.stack]) {
          stacks[machine.stack] = [];
          order.push(machine.stack);
        }
        stacks[machine.stack].push(machine);
      } else {
        jobs.push({
          depth: depthOf(machine.x, machine.y, machine.w, machine.h),
          machine: machine
        });
      }
    }
    for (i = 0; i < order.length; i++) {
      machine = stacks[order[i]][0];
      jobs.push({
        depth: depthOf(machine.x, machine.y, machine.w, machine.h),
        stack: stacks[order[i]]
      });
    }
    jobs.sort(function (a, b) { return a.depth - b.depth; });
    for (i = 0; i < jobs.length; i++) {
      if (jobs[i].item) drawTiltedFixture(jobs[i].item);
      else if (jobs[i].stack) drawIsoStack(jobs[i].stack);
      else drawIsoWasher(jobs[i].machine);
    }
    paintBackdrop();
  }

  function redraw() {
    clearSvg();
    svg.classList.toggle("show-prices", showPrices);
    svg.classList.toggle("is-tilted", mode === "tilted");
    if (mode === "tilted") drawTilted();
    else drawFlat();
    if (selectedId) select(selectedId);
  }

  function applyZoom() {
    var frame = document.getElementById("floorScroll");
    svg.style.width = (100 * zoom) + "%";
    svg.style.minWidth = Math.round(760 * zoom) + "px";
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
    var priceLegend = document.getElementById("floorPriceLegend");
    var basicLegend = document.getElementById("floorLegend");
    if (flatBtn) {
      flatBtn.addEventListener("click", function () {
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
        if (priceLegend) priceLegend.hidden = !showPrices;
        if (basicLegend) basicLegend.hidden = showPrices;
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
  }

  buildList();
  bindControls();
  applyZoom();
  redraw();
})();
