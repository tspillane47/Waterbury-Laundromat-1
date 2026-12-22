import { Object3D, Quaternion, Vector3 } from "../vendor/three.min.js";

export const SCALE = 0.01;
// Width (in diagram units) of the notch cut out of the counter at the wall end.
export const COUNTER_NOTCH = 62;

const dummy = new Object3D();
const look = new Vector3();

export function isSteel(machine) {
  if (machine.type !== "washer") return false;
  // Washers 1 to 4 on the front island are white. Every other washer is stainless.
  return machine.paintedNumber > 4;
}

export function cabinetHeight(machine) {
  if (machine.type === "dryer") return machine.stack ? 1.78 : 1.05;
  const heights = { 20: 1.02, 30: 1.1, 40: 1.18, 45: 1.24, 60: 1.38 };
  return heights[machine.sizeLb] || 1.08;
}

export function cycleMinutes(machine) {
  if (machine.type === "dryer") return 40;
  const table = { 20: 30, 30: 35, 40: 40, 45: 45, 60: 45 };
  return table[machine.sizeLb] || 35;
}

export function doorNormal(facing) {
  if (facing === "back") return new Vector3(0, 0, -1);
  if (facing === "into-room") return new Vector3(-1, 0, 0);
  return new Vector3(0, 0, 1);
}

export function faceWidth(machine) {
  if (machine.facing === "into-room") return machine.h * SCALE;
  return machine.w * SCALE;
}

export function faceReach(machine) {
  if (machine.facing === "into-room") return machine.w * SCALE * 0.5;
  return machine.h * SCALE * 0.5;
}

export function footprint(machine) {
  return {
    x0: machine.x * SCALE,
    x1: (machine.x + machine.w) * SCALE,
    z0: machine.y * SCALE,
    z1: (machine.y + machine.h) * SCALE,
    cx: (machine.x + machine.w / 2) * SCALE,
    cz: (machine.y + machine.h / 2) * SCALE
  };
}

export function doorPose(machine, y, radius) {
  const box = footprint(machine);
  const normal = doorNormal(machine.facing);
  const position = new Vector3(box.cx, y, box.cz).addScaledVector(normal, faceReach(machine) + 0.014);
  dummy.position.copy(position);
  dummy.up.set(0, 1, 0);
  dummy.lookAt(look.copy(position).sub(normal));
  const right = new Vector3(1, 0, 0).applyQuaternion(dummy.quaternion);
  return {
    position,
    quaternion: dummy.quaternion.clone(),
    right,
    normal: normal.clone(),
    radius
  };
}

export function facingQuat(facing) {
  const q = new Quaternion();
  if (facing === "back") q.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  else if (facing === "into-room") q.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  return q;
}

export function resolveStatus(machine, state, minutesLeft) {
  if (!machine.hasCard) {
    return { key: "unknown", color: 0x8a9096, label: "No live status", fill: 0, minutes: null };
  }
  if (state === "offline") {
    return { key: "offline", color: 0xa33b3b, label: "Offline", fill: 0, minutes: null };
  }
  if (state === "running") {
    const minutes = Math.max(0, Math.round(Number(minutesLeft) || 0));
    const soon = minutes <= 10;
    const fill = Math.max(0.08, Math.min(1, minutes / cycleMinutes(machine)));
    return {
      key: soon ? "soon" : "running",
      color: soon ? 0xb47a2e : 0x2c64b8,
      label: minutes + " min",
      fill,
      minutes
    };
  }
  if (state === "idle") {
    return { key: "open", color: 0x2c8a4e, label: "Open", fill: 0, minutes: null };
  }
  return { key: "unknown", color: 0x8a9096, label: "No live status", fill: 0, minutes: null };
}

export function groupMachines(list) {
  const washers = [];
  const stacks = new Map();
  const singles = [];
  list.forEach((machine) => {
    if (machine.type === "washer") washers.push(machine);
    else if (machine.stack) {
      if (!stacks.has(machine.stack)) stacks.set(machine.stack, []);
      stacks.get(machine.stack).push(machine);
    } else singles.push(machine);
  });
  const pairs = [];
  stacks.forEach((parts) => {
    const top = parts.find((item) => item.stackPosition === "top") || parts[0];
    const bottom = parts.find((item) => item.stackPosition === "bottom") || parts[1];
    pairs.push({ top, bottom, x: top.x, y: top.y, w: top.w, h: top.h, facing: top.facing });
  });
  return { washers, pairs, singles };
}

export function floorBounds() {
  const floor = window.FLOOR.floor;
  return {
    minX: floor.x * SCALE,
    maxX: (floor.x + floor.w) * SCALE,
    minZ: floor.y * SCALE,
    maxZ: (floor.y + floor.h) * SCALE
  };
}

export function machineTitle(machine) {
  const kind = machine.type === "washer" ? "Washer " : "Dryer ";
  if (machine.stackPosition === "top") return kind + machine.paintedNumber + ", top";
  if (machine.stackPosition === "bottom") return kind + machine.paintedNumber + ", bottom";
  return kind + machine.paintedNumber;
}
