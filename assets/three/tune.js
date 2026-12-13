import { LAYOUT_FRONT_SHIFT, LAYOUT_FRONT_SHIFT_MAX, layoutFrontShift } from "./layoutShift.js";

const FEET = 0.01 / 0.3048;

export function mountTune() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("tune") !== "1") return;
  const panel = document.createElement("form");
  panel.className = "tune";
  panel.setAttribute("aria-label", "Front shift");
  const value = layoutFrontShift();
  panel.innerHTML = [
    "<label>Front shift",
    "<input type=\"range\" min=\"0\" max=\"" + LAYOUT_FRONT_SHIFT_MAX + "\" step=\"1\" value=\"" + value + "\" aria-label=\"Front shift in diagram units\">",
    "</label>",
    "<p data-tune-value></p>",
    "<p data-tune-gap></p>",
    "<button type=\"button\" data-tune-copy>Copy value</button>"
  ].join("");
  document.body.appendChild(panel);
  const slider = panel.querySelector("input");
  const readout = panel.querySelector("[data-tune-value]");
  const gap = panel.querySelector("[data-tune-gap]");
  const copy = panel.querySelector("[data-tune-copy]");
  let timer = 0;

  function paint(next) {
    readout.textContent = next + " units (default " + LAYOUT_FRONT_SHIFT + ")";
    gap.textContent = gapLine(next);
  }

  function apply(next) {
    const url = new URL(window.location.href);
    url.searchParams.set("tune", "1");
    url.searchParams.set("shift", String(next));
    window.location.assign(url.toString());
  }

  slider.addEventListener("input", () => {
    const next = Number(slider.value);
    paint(next);
    clearTimeout(timer);
    timer = setTimeout(() => apply(next), 280);
  });
  copy.addEventListener("click", async () => {
    const text = String(slider.value);
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = "Copied";
    } catch (err) {
      copy.textContent = text;
    }
    setTimeout(() => {
      copy.textContent = "Copy value";
    }, 1200);
  });
  paint(value);
}

function gapLine(shift) {
  const floor = window.FLOOR && window.FLOOR.floor;
  const machines = window.MACHINES || [];
  const chairs = (window.FIXTURES || []).filter((item) => item.variant === "black");
  if (!floor || !machines.length || !chairs.length) return "";
  const wall = floor.y + floor.h;
  const chairNear = Math.min.apply(null, chairs.map((item) => item.y));
  const row = machines.filter((item) => item.row === "front-island" && item.facing === "front");
  const washerFront = Math.max.apply(null, row.map((item) => item.y + item.h)) + shift;
  const chairGap = chairNear - washerFront;
  const wallGap = wall - washerFront;
  return "Chair to first row " + feet(chairGap) + ". Wall to first row " + feet(wallGap) + ".";
}

function feet(units) {
  return (units * FEET).toFixed(1) + " ft";
}
