import {
  emptyFilter,
  isMatch,
  summarize,
  nextLine,
  countLine,
  statusWord,
  timeLeft,
  colorCss,
  compareMachines,
  priceLine,
  priceRows,
  positionLine,
  goodForLine,
  findPhoto,
  typeWord,
  payWord,
  smsHref,
  machineTitle
} from "./customerState.js";

export function mountCustomer(opts) {
  const machines = opts.machines || [];
  const client = opts.client;
  const filter = emptyFilter();
  let mode = "map";
  let sortKey = "time";
  let openId = null;
  let stack = [];
  let ignorePop = false;
  let lastFocus = null;
  const byId = new Map(machines.map((machine) => [machine.id, machine]));

  const washersEl = document.querySelector("[data-washers]");
  const dryersEl = document.querySelector("[data-dryers]");
  const nextEl = document.getElementById("nextLine");
  const countEl = document.getElementById("matchCount");
  const mapEmpty = document.getElementById("mapEmpty");
  const listEmpty = document.getElementById("listEmpty");
  const list = document.getElementById("list");
  const rows = document.getElementById("listRows");
  const sort = document.getElementById("sort");
  const sheet = document.getElementById("sheet");
  const sheetBody = document.getElementById("sheetBody");
  const sizeSheet = document.getElementById("sizeSheet");
  const sizeChip = document.querySelector("[data-size-open]");
  const badge = document.getElementById("liveBadge");
  const badgeText = document.querySelector("[data-live-text]");
  const flatNote = document.getElementById("flatNote");
  const stage = document.getElementById("stage");

  const sideQuery = window.matchMedia("(min-width: 900px)");
  function applyLayout() {
    document.body.dataset.layout = sideQuery.matches ? "side" : "sheet";
  }
  applyLayout();
  sideQuery.addEventListener("change", applyLayout);

  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => onChip(button.getAttribute("data-filter")));
  });
  if (sizeChip) sizeChip.addEventListener("click", openSize);
  document.querySelectorAll("[data-size]").forEach((button) => {
    button.addEventListener("click", () => chooseSize(button.getAttribute("data-size")));
  });
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => setMode(button.getAttribute("data-mode")));
  });
  if (sort) {
    sort.addEventListener("change", () => {
      sortKey = sort.value;
      renderList();
    });
  }
  const closeBtn = document.querySelector("[data-close-sheet]");
  if (closeBtn) closeBtn.addEventListener("click", () => closeTop(false));
  const sizeClose = document.querySelector("[data-close-size]");
  if (sizeClose) sizeClose.addEventListener("click", () => closeSize());

  bindDrag();
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (sizeSheet && !sizeSheet.hidden) {
      event.preventDefault();
      closeSize();
      return;
    }
    if (stack.length) {
      event.preventDefault();
      closeTop(false);
    }
  });
  window.addEventListener("popstate", () => {
    if (ignorePop) {
      ignorePop = false;
      return;
    }
    closeTop(true);
  });

  const badgeTimer = setInterval(paintBadge, 1000);
  function destroy() {
    clearInterval(badgeTimer);
  }
  window.addEventListener("pagehide", destroy);

  function onChip(name) {
    if (name === "all") {
      setFilter({ type: "all", status: "all", pay: "all", size: "all" });
      return;
    }
    if (name === "washer" || name === "dryer") {
      setFilter({ type: filter.type === name ? "all" : name });
      return;
    }
    if (name === "idle" || name === "running") {
      setFilter({ status: filter.status === name ? "all" : name });
      return;
    }
    if (name === "card" || name === "coin") {
      setFilter({ pay: filter.pay === name ? "all" : name });
    }
  }

  function setFilter(partial) {
    Object.assign(filter, partial);
    paintChips();
    refresh();
    if (opts.onFilter) opts.onFilter(Object.assign({}, filter));
  }

  function paintChips() {
    const allOn = filter.type === "all" && filter.status === "all" && filter.pay === "all" && filter.size === "all";
    document.querySelectorAll("[data-filter]").forEach((button) => {
      const name = button.getAttribute("data-filter");
      let on = false;
      if (name === "all") on = allOn;
      if (name === "washer" || name === "dryer") on = filter.type === name;
      if (name === "idle" || name === "running") on = filter.status === name;
      if (name === "card" || name === "coin") on = filter.pay === name;
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (sizeChip) {
      const labels = { all: "Size", 20: "20 lb", 30: "30 lb", 40: "40 lb and up" };
      sizeChip.textContent = labels[filter.size] || "Size";
      sizeChip.setAttribute("aria-pressed", filter.size === "all" ? "false" : "true");
    }
    document.querySelectorAll("[data-size]").forEach((button) => {
      const value = button.getAttribute("data-size");
      button.setAttribute("aria-pressed", value === filter.size ? "true" : "false");
    });
  }

  function matched() {
    return machines.filter((machine) => isMatch(machine, client.getStatus(machine.id), filter));
  }

  function refresh() {
    const totals = summarize(machines, (id) => client.getStatus(id));
    if (washersEl) {
      washersEl.textContent = "Washers: " + totals.washer.idle + " not running, " + totals.washer.running + " running";
    }
    if (dryersEl) {
      dryersEl.textContent = "Dryers: " + totals.dryer.idle + " not running, " + totals.dryer.running + " running";
    }
    const line = nextLine(totals.next);
    if (nextEl) {
      nextEl.hidden = !line;
      nextEl.textContent = line;
    }
    const listMachines = matched().sort((a, b) => compareMachines(a, b, (id) => client.getStatus(id), sortKey));
    if (countEl) countEl.textContent = countLine(listMachines.length);
    const empty = listMachines.length === 0;
    if (mapEmpty) mapEmpty.hidden = !(empty && mode === "map");
    if (listEmpty) listEmpty.hidden = !(empty && mode === "list");
    renderRows(listMachines);
    if (openId) fillSheet(byId.get(openId));
    paintBadge();
    paintChips();
  }

  function renderList() {
    refresh();
  }

  function renderRows(listMachines) {
    if (!rows) return;
    const frag = document.createDocumentFragment();
    listMachines.forEach((machine) => {
      const status = client.getStatus(machine.id);
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "machine-row";
      button.dataset.id = machine.id;
      button.addEventListener("click", () => pick(machine.id, button));

      const num = document.createElement("span");
      num.className = "row-num";
      num.textContent = String(machine.paintedNumber);

      const meta = document.createElement("span");
      meta.className = "row-meta";
      meta.textContent = typeWord(machine) + ", " + machine.sizeLb + " lb";

      const state = document.createElement("span");
      state.className = "row-status";
      const dot = document.createElement("span");
      dot.className = "status-dot";
      dot.style.background = colorCss(status.color);
      dot.setAttribute("aria-hidden", "true");
      const words = document.createElement("span");
      words.textContent = statusWord(status);
      state.append(dot, words);

      const time = document.createElement("span");
      time.className = "row-time";
      time.textContent = timeLeft(status);

      const price = document.createElement("span");
      price.className = "row-price";
      price.textContent = priceLine(machine);

      button.append(num, meta, state, time, price);
      item.appendChild(button);
      frag.appendChild(item);
    });
    rows.replaceChildren(frag);
  }

  function pick(id, source) {
    lastFocus = source || document.activeElement;
    setMode("map");
    if (opts.onSelect) opts.onSelect(id);
    openMachine(id);
  }

  function setMode(next) {
    if (next === "map" && opts.mapEnabled === false) return;
    mode = next === "list" ? "list" : "map";
    document.body.dataset.mode = mode;
    if (list) list.hidden = mode !== "list";
    if (stage) stage.hidden = mode !== "map" || opts.mapEnabled === false;
    document.querySelectorAll("[data-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", button.getAttribute("data-mode") === mode ? "true" : "false");
    });
    const empty = matched().length === 0;
    if (mapEmpty) mapEmpty.hidden = !(empty && mode === "map");
    if (listEmpty) listEmpty.hidden = !(empty && mode === "list");
    if (opts.onMode) opts.onMode(mode);
  }

  function openMachine(id) {
    const machine = byId.get(id);
    if (!machine) return;
    openId = id;
    fillSheet(machine);
    showDetails();
    const closer = document.querySelector("[data-close-sheet]");
    if (closer) closer.focus({ preventScroll: true });
  }

  function fillSheet(machine) {
    if (!sheetBody || !machine) return;
    const status = client.getStatus(machine.id);
    const photo = findPhoto(machine);
    const src = photo && photo.src ? photo.src : "";
    const alt = photo && photo.alt ? photo.alt : typeWord(machine) + " photo";
    sheetBody.replaceChildren();

    const figure = document.createElement("div");
    figure.className = "photo-slot";
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = alt;
      figure.appendChild(img);
    } else {
      const hold = document.createElement("p");
      hold.className = "photo-hold";
      hold.dataset.photoPlaceholder = "true";
      hold.textContent = "Photo coming";
      figure.appendChild(hold);
    }
    sheetBody.appendChild(figure);

    addLine(sheetBody, "h2", machineTitle(machine), "sheet-title");
    addLine(sheetBody, "p", "Painted number " + machine.paintedNumber);
    addLine(sheetBody, "p", typeWord(machine));
    addLine(sheetBody, "p", machine.sizeLb + " lb");
    addLine(sheetBody, "p", machine.brand || "");

    const state = document.createElement("p");
    state.className = "sheet-status";
    const dot = document.createElement("span");
    dot.className = "status-dot";
    dot.style.background = colorCss(status.color);
    dot.setAttribute("aria-hidden", "true");
    const words = document.createElement("span");
    words.textContent = statusWord(status);
    state.append(dot, words);
    sheetBody.appendChild(state);

    const left = timeLeft(status);
    if (left) addLine(sheetBody, "p", left, "sheet-time");

    const prices = priceRows(machine);
    if (prices.length) {
      const table = document.createElement("table");
      table.className = "price-table";
      const caption = document.createElement("caption");
      caption.textContent = "Price";
      table.appendChild(caption);
      prices.forEach((row) => {
        const tr = document.createElement("tr");
        const th = document.createElement("th");
        th.scope = "row";
        th.textContent = row.label;
        const td = document.createElement("td");
        td.textContent = row.value;
        tr.append(th, td);
        table.appendChild(tr);
      });
      sheetBody.appendChild(table);
    }

    addLine(sheetBody, "p", payWord(machine));
    const place = positionLine(machine);
    if (place) addLine(sheetBody, "p", place);
    const good = goodForLine(machine);
    if (good) addLine(sheetBody, "p", good, "", "data-good-for");

    const link = document.createElement("a");
    link.id = "smsLink";
    link.className = "sms-link";
    link.href = smsHref(machineTitle(machine));
    link.textContent = "Report a problem";
    link.setAttribute("aria-label", "Report a problem by text message to 802-391-4447");
    sheetBody.appendChild(link);
  }

  function addLine(parent, tag, text, className, dataName) {
    if (!text) return;
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (tag === "h2") node.id = "sheetTitle";
    if (dataName) node.setAttribute(dataName, "true");
    node.textContent = text;
    parent.appendChild(node);
  }

  function showDetails() {
    if (!sheet) return;
    sheet.hidden = false;
    sheet.classList.add("is-open");
    if (stack[stack.length - 1] !== "details") {
      stack.push("details");
      history.pushState({ phase5: "details" }, "");
    }
  }

  function openSize() {
    if (!sizeSheet || !sizeSheet.hidden) return;
    sizeSheet.hidden = false;
    if (sizeChip) sizeChip.setAttribute("aria-expanded", "true");
  }

  function closeSize() {
    if (sizeSheet) sizeSheet.hidden = true;
    if (sizeChip) sizeChip.setAttribute("aria-expanded", "false");
  }

  function chooseSize(value) {
    setFilter({ size: value || "all" });
    closeSize();
  }

  function hide(name) {
    if (name === "details") {
      openId = null;
      if (sheet) {
        sheet.classList.remove("is-open");
        sheet.hidden = true;
        sheet.style.transform = "";
      }
      if (opts.onClose) opts.onClose();
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus({ preventScroll: true });
    }
  }

  function closeTop(fromPop) {
    const name = stack.pop();
    if (!name) return;
    hide(name);
    if (!fromPop) {
      ignorePop = true;
      history.back();
    }
  }

  function bindDrag() {
    const handle = document.querySelector("[data-sheet-handle]");
    if (!handle || !sheet) return;
    let drag = null;
    handle.addEventListener("pointerdown", (event) => {
      if (document.body.dataset.layout === "side") return;
      drag = { y: event.clientY };
      sheet.style.transition = "none";
      try { handle.setPointerCapture(event.pointerId); } catch (err) { /* synthetic events */ }
    });
    handle.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const dy = Math.max(0, event.clientY - drag.y);
      sheet.style.transform = "translateY(" + dy + "px)";
    });
    handle.addEventListener("pointerup", (event) => finishDrag(event.clientY));
    handle.addEventListener("pointercancel", () => finishDrag(drag ? drag.y : 0));
    function finishDrag(y) {
      if (!drag) return;
      const dy = y - drag.y;
      drag = null;
      sheet.style.transition = "";
      sheet.style.transform = "";
      if (dy > 64 && stack[stack.length - 1] === "details") closeTop(false);
    }
  }

  function paintBadge() {
    if (!badge || !badgeText) return;
    const snap = client.snapshot();
    badge.classList.toggle("is-stale", !!snap.stale);
    badge.classList.toggle("is-live", !snap.stale && snap.hasData);
    if (!snap.hasData) {
      badgeText.textContent = "Status unavailable";
      return;
    }
    if (snap.stale) {
      badgeText.textContent = "Offline data, last updated " + ago(snap.ageMs);
      return;
    }
    const sec = Math.max(0, Math.round((snap.ageMs || 0) / 1000));
    badgeText.textContent = "Live. Updated " + sec + " sec ago";
  }

  function ago(ms) {
    if (ms == null || ms < 45000) return "less than 1 min ago";
    const min = Math.round(ms / 60000);
    return min + " min ago";
  }

  if (opts.mapEnabled === false) {
    if (flatNote) flatNote.hidden = false;
    const mapBtn = document.querySelector("[data-mode=map]");
    if (mapBtn) {
      mapBtn.disabled = true;
      mapBtn.setAttribute("aria-disabled", "true");
    }
    setMode("list");
  } else {
    setMode("map");
  }
  paintChips();

  return {
    refresh,
    destroy,
    setMode,
    openMachine,
    pick,
    setFilter,
    getFilter: () => Object.assign({}, filter),
    mode: () => mode,
    sortKey: () => sortKey,
    openId: () => openId,
    stack: () => stack.slice()
  };
}
