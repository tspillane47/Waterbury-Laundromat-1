const ROW_NAMES = {
  "front-island": "Front island",
  "middle-island": "Middle island",
  "back-wall": "Back wall",
  "right-wall": "Right wall"
};

export function emptyFilter() {
  return { type: "all", status: "all", pay: "all", size: "all" };
}

export function isFiltering(filter) {
  return filter.type !== "all" || filter.status !== "all" || filter.pay !== "all" || filter.size !== "all";
}

export function isMatch(machine, status, filter) {
  if (filter.type === "washer" && machine.type !== "washer") return false;
  if (filter.type === "dryer" && machine.type !== "dryer") return false;
  if (filter.status === "idle" && status.kind !== "idle") return false;
  if (filter.status === "running" && status.kind !== "running" && status.kind !== "soon") return false;
  if (filter.pay === "card" && !machine.hasCard) return false;
  if (filter.pay === "coin" && machine.hasCard) return false;
  if (filter.size === "20" && machine.sizeLb !== 20) return false;
  if (filter.size === "30" && machine.sizeLb !== 30) return false;
  if (filter.size === "40" && !(machine.sizeLb >= 40)) return false;
  return true;
}

export function summarize(machines, getStatus) {
  const washer = { idle: 0, running: 0 };
  const dryer = { idle: 0, running: 0 };
  let next = null;
  machines.forEach((machine) => {
    const status = getStatus(machine.id);
    const bucket = machine.type === "dryer" ? dryer : washer;
    if (status.kind === "idle") bucket.idle += 1;
    if (status.kind === "running" || status.kind === "soon") {
      bucket.running += 1;
      if (typeof status.minutes === "number" && (!next || status.minutes < next.minutes)) {
        next = { type: machine.type, minutes: status.minutes };
      }
    }
  });
  return { washer, dryer, next };
}

export function nextLine(next) {
  if (!next) return "";
  const noun = next.type === "dryer" ? "dryer" : "washer";
  if (next.minutes <= 0) return "Next " + noun + " is finishing now";
  return "Next " + noun + " done in " + next.minutes + " min";
}

export function countLine(count) {
  return count === 1 ? "1 machine" : count + " machines";
}

export function statusWord(status) {
  if (!status) return "Status unavailable";
  if (status.kind === "running" || status.kind === "soon") return "Running";
  if (status.kind === "idle") return "Not running";
  if (status.kind === "offline") return "Offline";
  if (status.kind === "coin") return "Coin only, status not tracked";
  if (status.kind === "dryer-off") return "Dryer status not available";
  return status.label || "Status unavailable";
}

export function timeLeft(status) {
  if (!status || typeof status.minutes !== "number") return "";
  if (status.kind !== "running" && status.kind !== "soon") return "";
  return status.minutes + " min left";
}

export function colorCss(hex) {
  const value = (hex >>> 0).toString(16).padStart(6, "0").slice(-6);
  return "#" + value;
}

export function compareMachines(a, b, getStatus, key) {
  if (key === "number") return typeThenNumber(a, b);
  if (key === "size") {
    if (a.sizeLb !== b.sizeLb) return a.sizeLb - b.sizeLb;
    return typeThenNumber(a, b);
  }
  const ra = rank(getStatus(a.id));
  const rb = rank(getStatus(b.id));
  if (ra[0] !== rb[0]) return ra[0] - rb[0];
  if (ra[1] !== rb[1]) return ra[1] - rb[1];
  return typeThenNumber(a, b);
}

function rank(status) {
  if (status.kind === "running" || status.kind === "soon") {
    return [0, typeof status.minutes === "number" ? status.minutes : 999];
  }
  if (status.kind === "idle") return [1, 0];
  return [2, 0];
}

function typeThenNumber(a, b) {
  if (a.type !== b.type) return a.type === "washer" ? -1 : 1;
  return a.paintedNumber - b.paintedNumber;
}

export function money(amount) {
  return "$" + Number(amount).toFixed(2);
}

export function priceLine(machine) {
  const prices = machine.prices;
  if (!prices) return "";
  if (prices.kind === "single") return money(prices.amount);
  return priceRows(machine).map((row) => row.label + " " + row.value).join(", ");
}

export function priceRows(machine) {
  const prices = machine.prices;
  if (!prices) return [];
  if (prices.kind === "single") return [{ label: "Price", value: money(prices.amount) }];
  if (prices.kind === "temps") {
    return [
      { label: "Cold", value: money(prices.cold) },
      { label: "Warm", value: money(prices.warm) },
      { label: "Hot", value: money(prices.hot) }
    ];
  }
  if (prices.kind === "timed" && prices.steps) {
    return prices.steps.map((step) => ({
      label: step.minutes + " min",
      value: money(step.amount)
    }));
  }
  return [];
}

export function positionLine(machine) {
  const row = ROW_NAMES[machine.row] || machine.row || "";
  if (machine.stackPosition === "top") return row + ", top pocket";
  if (machine.stackPosition === "bottom") return row + ", bottom pocket";
  return row;
}

export function goodForLine(machine) {
  if (machine.goodFor == null || machine.goodFor === "") return "";
  return "Good for " + machine.goodFor;
}

export function findPhoto(machine) {
  const list = window.MACHINE_PHOTOS || [];
  let fallback = null;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item.type !== machine.type || item.sizeLb !== machine.sizeLb) continue;
    if (item.brand && item.brand !== machine.brand) continue;
    if (item.brand === machine.brand) return item;
    fallback = item;
  }
  return fallback;
}

export function machineTitle(machine) {
  const kind = machine.type === "washer" ? "Washer " : "Dryer ";
  if (machine.stackPosition === "top") return kind + machine.paintedNumber + ", top";
  if (machine.stackPosition === "bottom") return kind + machine.paintedNumber + ", bottom";
  return kind + machine.paintedNumber;
}

export function typeWord(machine) {
  return machine.type === "dryer" ? "Dryer" : "Washer";
}

export function payWord(machine) {
  return machine.hasCard ? "Card accepted" : "Coin only";
}

export function smsHref(title) {
  const body = "Problem with " + title + " at Waterbury Laundromat";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent || "");
  const number = "+18023914447";
  if (ios) return "sms:" + number + "&body=" + encodeURIComponent(body);
  return "sms:" + number + "?body=" + encodeURIComponent(body);
}

export function mixHex(hex, toward, amount) {
  const mix = (channel, dest) => Math.round(channel + (dest - channel) * amount);
  const r = mix((hex >> 16) & 255, (toward >> 16) & 255);
  const g = mix((hex >> 8) & 255, (toward >> 8) & 255);
  const b = mix(hex & 255, toward & 255);
  return (r << 16) + (g << 8) + b;
}
