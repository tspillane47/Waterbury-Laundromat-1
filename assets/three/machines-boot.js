import { assessGate, readViewChoice, rememberViewChoice } from "./gate.js";
import { createStatusClient } from "./statusClient.js";
import { mountCustomer } from "./customerChrome.js";

const gate = assessGate();
const params = new URLSearchParams(window.location.search);
const mock = params.get("mock") === "stale" ? "stale" : (params.get("mock") === "1" ? "live" : "");
const showDemo = params.get("mock") === "1" || params.get("demo") === "1";
const machines = window.MACHINES || [];
const stage = document.getElementById("stage");
const flatPlan = document.getElementById("flatPlan");
const progress = document.getElementById("twinProgress");
const note = document.getElementById("twinNote");
const exitNote = document.getElementById("twinExit");
const styleButtons = document.querySelectorAll("[data-style]");

const demoPanel = document.getElementById("demoPanel");
if (demoPanel) demoPanel.hidden = !showDemo;
const demoBadge = document.getElementById("demoBadge");
if (demoBadge && showDemo) demoBadge.hidden = false;

let style = chooseStyle();
let viewApi = null;
let chrome = null;
let token = 0;
let viewReady = false;
let probeFps = null;
let switches = 0;
let disposeCount = 0;
let block3d = false;
let progressTimer = 0;
let hideFlatTimer = 0;
let starting = null;

const client = createStatusClient(machines, {
  mock,
  onChange() {
    if (chrome) chrome.refresh();
    if (viewApi) viewApi.sync();
  },
  onPayload(body) {
    if (typeof window.__applyFloorStatus === "function") window.__applyFloorStatus(body);
  }
});

chrome = mountCustomer({
  machines,
  client,
  mapEnabled: true,
  inlineDetails: () => style !== "3d" || !viewApi,
  onSelect(id) {
    if (style === "3d" && viewApi) viewApi.focus(id);
  },
  onFilter() {
    if (viewApi) viewApi.repaint();
  },
  onMode() {
    applyPanels();
  },
  onClose() {
    if (viewApi) viewApi.clear();
  }
});

styleButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const next = button.getAttribute("data-style");
    if (next === "3d") {
      block3d = false;
      if (!gate.force2d) rememberViewChoice("3d");
      setStyle("3d");
      return;
    }
    if (!gate.force3d) rememberViewChoice("flat");
    setStyle("flat");
  });
});

document.querySelectorAll("[data-demo]").forEach((button) => {
  button.addEventListener("click", () => runDemo(button.getAttribute("data-demo")));
});

applyChrome();
if (style === "flat" && !gate.ok && !gate.force2d && !readViewChoice()) {
  if (note) {
    note.hidden = false;
    note.textContent = "Showing the flat plan on this device.";
  }
}
client.start().then(() => {
  if (chrome) chrome.refresh();
  if (viewApi) viewApi.sync();
});

whenIdle(() => {
  if (style === "3d") begin3d();
});

window.__twin = {
  gate,
  style: () => style,
  ready: () => viewReady,
  switches: () => switches,
  disposeCount: () => disposeCount,
  probeFps: () => probeFps,
  using3d: () => !!viewApi,
  tier: gate.quality,
  stats: () => (viewApi ? viewApi.stats() : null),
  rectOf: (id) => (viewApi ? viewApi.rectOf(id) : null),
  select: (id) => chrome.pick(id)
};

function chooseStyle() {
  if (gate.force2d) return "flat";
  if (gate.force3d) return "3d";
  const saved = readViewChoice();
  if (saved === "flat") return "flat";
  if (saved === "3d") return gate.ok ? "3d" : "flat";
  return gate.ok ? "3d" : "flat";
}

function setStyle(next) {
  if (next === style && (next === "flat" || viewApi || starting)) return;
  style = next;
  switches += 1;
  applyChrome();
  if (next === "flat") stop3d();
  else begin3d();
}

function applyChrome() {
  styleButtons.forEach((button) => {
    const on = button.getAttribute("data-style") === style;
    button.setAttribute("aria-pressed", on ? "true" : "false");
  });
  document.querySelectorAll("[data-camera]").forEach((button) => {
    button.disabled = !(style === "3d" && viewApi);
  });
  applyPanels();
  const root = document.querySelector(".twin");
  if (root) root.classList.toggle("is-flat", style === "flat");
  if (chrome) chrome.refresh();
}

function applyPanels() {
  const mode = chrome ? chrome.mode() : "map";
  const listMode = mode === "list";
  const showCanvas = style === "3d" && !!viewApi && !listMode;
  if (stage) stage.hidden = listMode || style === "flat";
  if (listMode || style !== "3d") {
    if (hideFlatTimer) {
      window.clearTimeout(hideFlatTimer);
      hideFlatTimer = 0;
    }
  }
  if (flatPlan) {
    if (listMode) flatPlan.hidden = true;
    else if (!showCanvas) flatPlan.hidden = false;
  }
  if (showCanvas && stage) {
    stage.classList.add("is-ready");
    if (note && style === "3d") note.hidden = true;
    if (viewApi) viewApi.resize();
    if (!hideFlatTimer) {
      hideFlatTimer = window.setTimeout(() => {
        hideFlatTimer = 0;
        if (style === "3d" && viewApi && chrome && chrome.mode() !== "list" && flatPlan) {
          flatPlan.hidden = true;
        }
      }, 420);
    }
  }
}

function begin3d() {
  if (!stage || block3d) {
    fallback("The 3D view is off. Showing the flat plan.", true);
    return;
  }
  if (viewApi || starting) return;
  const mine = ++token;
  viewReady = false;
  if (stage) stage.classList.remove("is-ready");
  armProgress();
  applyPanels();
  const loadStart = performance.now();
  starting = import("./customerView.js").then((view) => {
    if (mine !== token || style !== "3d") return;
    try {
      const started = view.start(gate, performance.now() - loadStart, {
        client,
        chrome,
        pageScroll: true,
        probe: !gate.force3d,
        fillPopover: (el, id) => chrome.fillPopover(el, id),
        onPick(id) {
          chrome.openMachine(id);
        },
        onDismiss() {
          chrome.closeMachine();
        },
        onGrab(grabbed) {
          if (exitNote) exitNote.hidden = !grabbed;
          const root = document.querySelector(".twin");
          if (root) root.classList.toggle("is-orbit", grabbed);
        },
        onContextLost() {
          block3d = true;
          fallback("The 3D view stopped. Showing the flat plan.", true);
        },
        onProbe(fps) {
          probeFps = fps;
          if (gate.force3d || fps >= 24) return;
          fallback("This screen could not keep the 3D view smooth. Showing the flat plan.", true);
        }
      });
      if (mine !== token || style !== "3d") {
        started.dispose();
        disposeCount += 1;
        return;
      }
      viewApi = started;
      const canvas = stage.querySelector("canvas");
      if (canvas) canvas.setAttribute("aria-describedby", "mapSummary");
      viewReady = true;
      clearProgress();
      applyChrome();
      viewApi.sync();
    } catch (err) {
      console.error(err);
      fallback("The 3D view did not start. Showing the flat plan.", true);
    }
  }).catch((err) => {
    console.error(err);
    if (mine === token) fallback("The 3D view did not start. Showing the flat plan.", true);
  }).finally(() => {
    if (mine === token) starting = null;
  });
}

function stop3d() {
  token += 1;
  starting = null;
  clearProgress();
  if (hideFlatTimer) {
    window.clearTimeout(hideFlatTimer);
    hideFlatTimer = 0;
  }
  if (viewApi) {
    viewApi.dispose();
    viewApi = null;
    disposeCount += 1;
  }
  viewReady = false;
  if (stage) stage.classList.remove("is-ready", "is-orbit");
  if (exitNote) exitNote.hidden = true;
  const root = document.querySelector(".twin");
  if (root) root.classList.remove("is-orbit");
  applyChrome();
}

function fallback(message, store) {
  style = "flat";
  if (store && !gate.force3d && !gate.force2d) rememberViewChoice("flat");
  stop3d();
  if (note) {
    note.hidden = false;
    note.textContent = message;
  }
}

function armProgress() {
  clearProgress();
  progressTimer = window.setTimeout(() => {
    if (!viewReady && style === "3d" && progress) progress.hidden = false;
  }, 1000);
}

function clearProgress() {
  if (progressTimer) window.clearTimeout(progressTimer);
  progressTimer = 0;
  if (progress) progress.hidden = true;
}

function whenIdle(fn) {
  const start = () => {
    if (window.requestIdleCallback) window.requestIdleCallback(() => fn(), { timeout: 800 });
    else window.setTimeout(fn, 1);
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

function runDemo(name) {
  client.previewAll((machine) => {
    if (name === "idle") return { state: "idle", minutes: 0 };
    if (name === "running") return { state: "running", minutes: 4 + (machine.paintedNumber * 3) % 32 };
    if (name === "offline") {
      if (!runDemo.marked && machine.hasCard) {
        runDemo.marked = true;
        return { state: "offline", minutes: 0 };
      }
      return { state: "idle", minutes: 0 };
    }
    const roll = machine.paintedNumber % 5;
    if (roll === 1) return { state: "running", minutes: 24 };
    if (roll === 2) return { state: "running", minutes: 6 };
    if (roll === 3) return { state: "offline", minutes: 0 };
    if (roll === 4) return { state: "unknown", minutes: 0 };
    return { state: "idle", minutes: 0 };
  });
  runDemo.marked = false;
}
