export function showFallback(cap) {
  const node = document.getElementById("fallback");
  const stage = document.getElementById("stage");
  const controls = document.getElementById("controls");
  if (stage) stage.hidden = true;
  if (controls) controls.hidden = true;
  if (!node) return;
  const copy = node.querySelector("[data-fallback-copy]");
  if (copy) {
    copy.textContent = cap.force2d
      ? "3D is off for this link. The floor plan is the one to use."
      : "This device cannot draw the 3D view. The floor plan still works.";
  }
  node.hidden = false;
}

export function bindControls(handlers) {
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => handlers.view(button.getAttribute("data-view")));
  });
  document.querySelectorAll("[data-state]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.state(button.getAttribute("data-machine"), button.getAttribute("data-state"));
      markPressed(button);
    });
  });
  document.querySelectorAll("[data-finish]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.finish(button.getAttribute("data-finish"));
      const row = button.parentElement;
      if (!row) return;
      row.querySelectorAll("[data-finish]").forEach((peer) => {
        peer.setAttribute("aria-pressed", peer === button ? "true" : "false");
      });
    });
  });
}

function markPressed(button) {
  const row = button.parentElement;
  if (!row) return;
  row.querySelectorAll("[data-state]").forEach((peer) => {
    peer.setAttribute("aria-pressed", peer === button ? "true" : "false");
  });
}

export function createLabels(root) {
  const map = {};
  ["washer", "dryer-top", "dryer-bottom"].forEach((id) => {
    const el = document.createElement("div");
    el.className = "float-label";
    el.hidden = true;
    root.appendChild(el);
    map[id] = el;
  });
  return map;
}

export function setLabel(el, text, tone) {
  if (!el) return;
  el.textContent = text || "";
  el.dataset.tone = tone || "";
  el.hidden = !text;
}

export function perfBox() {
  const el = document.createElement("div");
  el.className = "perf";
  document.body.appendChild(el);
  return el;
}
