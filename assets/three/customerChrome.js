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
  typeWord,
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
  let lastFocus = null;
  const byId = new Map(machines.map((machine) => [machine.id, machine]));
  // With no 3D map on screen, details open right under the list row instead.
  const inlineDetails = () => opts.mapEnabled === false || !!(opts.inlineDetails && opts.inlineDetails());

  const washersEl = document.querySelector("[data-washers]");
  const dryersEl = document.querySelector("[data-dryers]");
  const nextEl = document.getElementById("nextLine");
  const countEl = document.getElementById("matchCount");
  const mapEmpty = document.getElementById("mapEmpty");
  const listEmpty = document.getElementById("listEmpty");
  const list = document.getElementById("list");
  const rows = document.getElementById("listRows");
  const sort = document.getElementById("sort");
  const sizeSheet = document.getElementById("sizeSheet");
  const sizeChip = document.querySelector("[data-size-open]");
  const badge = document.getElementById("liveBadge");
  const badgeText = document.querySelector("[data-live-text]");
  const flatNote = document.getElementById("flatNote");
  const stage = document.getElementById("stage");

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
  const sizeClose = document.querySelector("[data-close-size]");
  if (sizeClose) sizeClose.addEventListener("click", () => closeSize());

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (sizeSheet && !sizeSheet.hidden) {
      event.preventDefault();
      closeSize();
      return;
    }
    if (openId != null) {
      event.preventDefault();
      closeMachine();
    }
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
      if (inlineDetails()) {
        const detail = document.createElement("div");
        detail.className = "row-detail";
        detail.dataset.detailFor = machine.id;
        detail.hidden = openId !== machine.id;
        if (openId === machine.id) fillPopover(detail, machine.id);
        item.appendChild(detail);
        button.setAttribute("aria-expanded", openId === machine.id ? "true" : "false");
      }
      frag.appendChild(item);
    });
    rows.replaceChildren(frag);
  }

  function pick(id, source) {
    lastFocus = source || document.activeElement;
    if (inlineDetails()) {
      toggleRowDetail(id);
      return;
    }
    setMode("map");
    if (opts.onSelect) opts.onSelect(id);
    openMachine(id);
  }

  function toggleRowDetail(id) {
    const wasOpen = openId === id;
    openId = wasOpen ? null : id;
    refresh();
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
    if (!byId.get(id)) return;
    openId = id;
  }

  function closeMachine() {
    if (openId == null) return;
    openId = null;
    if (inlineDetails()) refresh();
    if (opts.onClose) opts.onClose();
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus({ preventScroll: true });
  }

  // Builds the small callout for one machine. Short on purpose: no scrolling.
  function fillPopover(container, id) {
    const machine = byId.get(id);
    if (!container || !machine) return;
    const status = client.getStatus(machine.id);
    container.replaceChildren();

    const title = document.createElement("p");
    title.className = "pop-title";
    title.textContent = machineTitle(machine);
    const size = document.createElement("span");
    size.className = "pop-size";
    size.textContent = " " + machine.sizeLb + " lb";
    title.appendChild(size);
    container.appendChild(title);

    const state = document.createElement("p");
    state.className = "pop-status";
    const dot = document.createElement("span");
    dot.className = "pop-dot";
    dot.style.background = colorCss(status.color);
    dot.setAttribute("aria-hidden", "true");
    const left = timeLeft(status);
    const words = document.createElement("span");
    words.textContent = statusWord(status) + (left ? ", " + left : "");
    state.append(dot, words);
    container.appendChild(state);

    addLine(container, "p", priceLine(machine), "pop-price");

    const link = document.createElement("a");
    link.className = "pop-link";
    link.href = smsHref(machineTitle(machine));
    link.textContent = "Report a problem";
    link.setAttribute("aria-label", "Report a problem by text message to 802-391-4447");
    container.appendChild(link);
  }

  function addLine(parent, tag, text, className) {
    if (!text) return;
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    parent.appendChild(node);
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
    closeMachine,
    fillPopover,
    pick,
    setFilter,
    getFilter: () => Object.assign({}, filter),
    mode: () => mode,
    sortKey: () => sortKey,
    openId: () => openId
  };
}
