// A small callout that sits next to the tapped machine. It never covers the
// machine: it tries the right side first, then left, above, and below, and it
// keeps the side it already has while it still fits so it does not flicker
// while the camera moves.

const MARGIN = 8;
const GAP = 12;
const ORDER = ["right", "left", "above", "below"];

export function createPopover(stage, options) {
  if (getComputedStyle(stage).position === "static") stage.style.position = "relative";

  const root = document.createElement("div");
  root.className = "machine-pop";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Machine details");
  root.hidden = true;

  const body = document.createElement("div");
  body.className = "pop-body";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "pop-close";
  close.setAttribute("aria-label", "Close");
  close.textContent = "\u00d7";
  root.append(body, close);
  stage.appendChild(root);

  let side = "right";
  let openId = null;

  close.addEventListener("click", (event) => {
    event.stopPropagation();
    if (options.onClose) options.onClose();
  });
  // Keep taps on the callout from reaching the map underneath.
  ["pointerdown", "pointerup", "click", "touchstart", "touchend", "wheel"].forEach((name) => {
    root.addEventListener(name, (event) => event.stopPropagation(), { passive: true });
  });

  function show(id) {
    openId = id;
    options.fill(body, id);
    root.style.visibility = "hidden";
    root.hidden = false;
  }

  function refresh() {
    if (openId != null && !root.hidden) options.fill(body, openId);
  }

  function hide() {
    openId = null;
    root.hidden = true;
  }

  function focusClose() {
    try { close.focus({ preventScroll: true }); } catch (err) { close.focus(); }
  }

  // rect is the machine on screen, in stage pixels: { l, t, r, b }.
  function place(rect, width, height) {
    if (root.hidden) return;
    if (!rect) {
      root.style.visibility = "hidden";
      return;
    }
    root.style.visibility = "";
    const w = root.offsetWidth;
    const h = root.offsetHeight;
    const cx = (rect.l + rect.r) / 2;
    const cy = (rect.t + rect.b) / 2;

    const tries = [side].concat(ORDER.filter((name) => name !== side));
    let best = null;
    for (let i = 0; i < tries.length; i++) {
      const candidate = candidateFor(tries[i], rect, cx, cy, w, h, width, height);
      if (candidate.fits) {
        best = candidate;
        break;
      }
      if (!best || candidate.overlap < best.overlap) best = candidate;
    }

    side = best.side;
    root.dataset.side = best.side;
    root.style.left = Math.round(best.x) + "px";
    root.style.top = Math.round(best.y) + "px";
    const along = best.side === "right" || best.side === "left"
      ? cy - best.y
      : cx - best.x;
    const limit = best.side === "right" || best.side === "left" ? h : w;
    root.style.setProperty("--arrow", Math.max(16, Math.min(limit - 16, along)) + "px");
  }

  return {
    show,
    hide,
    place,
    refresh,
    focusClose,
    element: root,
    isOpen: () => !root.hidden,
    id: () => openId,
    destroy() {
      if (root.parentNode) root.parentNode.removeChild(root);
    }
  };
}

function candidateFor(name, rect, cx, cy, w, h, width, height) {
  let x;
  let y;
  if (name === "right") {
    x = rect.r + GAP;
    y = cy - 22;
  } else if (name === "left") {
    x = rect.l - GAP - w;
    y = cy - 22;
  } else if (name === "above") {
    x = cx - w / 2;
    y = rect.t - GAP - h;
  } else {
    x = cx - w / 2;
    y = rect.b + GAP;
  }
  const mainFits = name === "right" || name === "left"
    ? x >= MARGIN && x + w <= width - MARGIN
    : y >= MARGIN && y + h <= height - MARGIN;
  const cx0 = clamp(x, MARGIN, width - MARGIN - w);
  const cy0 = clamp(y, MARGIN, height - MARGIN - h);
  const overlap = overlapArea(cx0, cy0, w, h, rect);
  return {
    side: name,
    x: cx0,
    y: cy0,
    overlap,
    fits: mainFits && overlap === 0
  };
}

function overlapArea(x, y, w, h, rect) {
  const ox = Math.max(0, Math.min(x + w, rect.r) - Math.max(x, rect.l));
  const oy = Math.max(0, Math.min(y + h, rect.b) - Math.max(y, rect.t));
  return ox * oy;
}

function clamp(value, lo, hi) {
  if (hi < lo) return lo;
  return Math.max(lo, Math.min(hi, value));
}
