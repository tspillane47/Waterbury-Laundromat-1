// Diagram units, toward the street (larger y). The 2D plan is not changed.
// Front dryers 13 to 16 already end 46 units short of the inside front wall.
// Past 34 units those dryers cross the glass, so the slider stops there.
export const LAYOUT_FRONT_SHIFT = 30;
export const LAYOUT_FRONT_SHIFT_MAX = 34;

export function layoutFrontShift() {
  const params = new URLSearchParams(window.location.search);
  let value = LAYOUT_FRONT_SHIFT;
  if (params.has("shift")) {
    const next = Number(params.get("shift"));
    if (Number.isFinite(next)) value = next;
  }
  return Math.max(0, Math.min(LAYOUT_FRONT_SHIFT_MAX, Math.round(value)));
}

export function shiftMachines(list) {
  const shift = layoutFrontShift();
  return (list || []).map((machine) => Object.assign({}, machine, { y: machine.y + shift }));
}

// Soap, change, and the office sit on the back wall, so they move with that wall.
// The counter stays. Moving it would run into the blue chairs, which stay put.
export function shiftBlockFixtures(list) {
  const shift = layoutFrontShift();
  return (list || []).map((item) => {
    if (item.kind !== "box") return item;
    return Object.assign({}, item, { y: item.y + shift });
  });
}
