import { assess } from "./capability.js";
import { createStatusClient } from "./statusClient.js";
import { mountCustomer } from "./customerChrome.js";
import { mountTune } from "./tune.js";

mountTune();

const cap = assess();
const params = new URLSearchParams(window.location.search);
const mock = params.get("mock") === "stale" ? "stale" : (params.get("mock") === "1" ? "live" : "");
const showDemo = params.get("mock") === "1" || params.get("demo") === "1";
const machines = window.MACHINES || [];

const demoPanel = document.getElementById("demoPanel");
if (demoPanel) demoPanel.hidden = !showDemo;

let viewApi = null;
let chrome = null;

const client = createStatusClient(machines, {
  mock,
  onChange() {
    if (chrome) chrome.refresh();
    if (viewApi) viewApi.sync();
  }
});

if (!cap.capable) {
  document.querySelectorAll("[data-camera]").forEach((button) => {
    button.disabled = true;
  });
}

chrome = mountCustomer({
  machines,
  client,
  mapEnabled: cap.capable,
  onSelect(id) {
    if (viewApi) viewApi.focus(id);
  },
  onFilter() {
    if (viewApi) viewApi.repaint();
  },
  onMode() {
    if (viewApi) viewApi.resize();
  },
  onClose() {
    if (viewApi) viewApi.clear();
  }
});

document.querySelectorAll("[data-demo]").forEach((button) => {
  button.addEventListener("click", () => runDemo(button.getAttribute("data-demo")));
});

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

const started = performance.now();
const ready = (async () => {
  if (cap.capable) {
    try {
      const view = await import("./customerView.js");
      viewApi = view.start(cap, performance.now() - started, {
        client,
        chrome,
        fillPopover: (el, id) => chrome.fillPopover(el, id),
        onPick(id) {
          chrome.openMachine(id);
        },
        onDismiss() {
          chrome.closeMachine();
        }
      });
    } catch (err) {
      console.error(err && err.stack ? err.stack : err);
      chrome.setMode("list");
      const note = document.getElementById("flatNote");
      if (note) note.hidden = false;
    }
  }
  await client.start();
  chrome.refresh();
  if (viewApi) viewApi.sync();
})();

window.__phase5 = {
  loaded: false,
  ready,
  getStatus: (id) => client.getStatus(id),
  snapshot: () => client.snapshot(),
  filter: () => chrome.getFilter(),
  setFilter: (partial) => chrome.setFilter(partial),
  mode: () => chrome.mode(),
  setMode: (name) => chrome.setMode(name),
  select: (id) => chrome.pick(id),
  openId: () => chrome.openId(),
  pose: () => (viewApi ? viewApi.pose() : null),
  stats: () => (viewApi ? viewApi.stats() : null),
  demo: runDemo
};

ready.then(() => {
  window.__phase5.loaded = true;
});

window.addEventListener("pagehide", () => client.stop());
