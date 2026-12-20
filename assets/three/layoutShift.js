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

// The two machine islands sit this much closer to the street than the rest, to
// match the real gap between the first row and the front armchairs.
export const ISLAND_EXTRA_SHIFT = 70;

export function shiftMachines(list) {
  const shift = layoutFrontShift();
  return (list || []).map((machine) => {
    const island = machine.row === "front-island" || machine.row === "middle-island";
    return Object.assign({}, machine, { y: machine.y + shift + (island ? ISLAND_EXTRA_SHIFT : 0) });
  });
}

// Soap, change, and the office sit on the back wall, so they move with that wall.
// The counter stays. Moving it would run into the blue chairs, which stay put.
// The four blue wall seats are one bench in the real store: two seats, a built-in
// platform, two seats. In 3D it sits closer to the door than the 2D plan draws it.
export const BENCH_Y = 730;
const BENCH_SLOT = 56;
const BENCH_SLOTS = [0, 1, 3, 4];

export function shiftBlockFixtures(list) {
  const shift = layoutFrontShift();
  const seats = (list || []).filter((item) => item.kind === "chair" && item.variant === "blue")
    .sort((a, b) => a.y - b.y);
  return (list || []).map((item) => {
    const seat = seats.indexOf(item);
    if (seat >= 0) return Object.assign({}, item, { y: BENCH_Y + BENCH_SLOTS[seat % 4] * BENCH_SLOT });
    if (item.kind !== "box") return item;
    return Object.assign({}, item, { y: item.y + shift });
  });
}
