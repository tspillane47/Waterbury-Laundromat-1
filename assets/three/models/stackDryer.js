import { Quaternion, Vector3 } from "../../vendor/three.min.js";
import { unitBox } from "./geos.js";
import { createInstances, setInstance, flush } from "./instanceUtil.js";
import { addDoorSet } from "./doorKit.js";
import { addTopFrames } from "./topFrames.js";
import { faceWidth, faceReach, footprint } from "../storeMath.js";

const identity = new Quaternion();
const HEIGHT = 1.78;

export function addStackedDryers(scene, pairs, materials) {
  if (!pairs.length) return { handles: [], meshes: [], flush() {} };
  const meshes = [];
  const body = createInstances(unitBox, materials.enamel, pairs.length);
  pairs.forEach((pair, index) => {
    const box = footprint(pair.top);
    setInstance(
      body,
      index,
      new Vector3(box.cx, HEIGHT / 2, box.cz),
      identity,
      new Vector3(box.x1 - box.x0, HEIGHT, box.z1 - box.z0)
    );
  });
  flush(body);
  scene.add(body);
  meshes.push(body);

  const slots = [];
  const slotOf = new Map();
  pairs.forEach((pair) => {
    const radius = faceWidth(pair.top) * 0.3;
    const reach = faceReach(pair.top);
    [pair.top, pair.bottom].forEach((machine) => {
      const upper = machine.stackPosition !== "bottom";
      const slot = {
        machine,
        y: upper ? HEIGHT * 0.72 : HEIGHT * 0.3,
        radius,
        // One control band sits between the two doors. The lower dryer gets
        // its own row of start buttons just under it.
        panelY: upper ? HEIGHT * 0.5 : HEIGHT * 0.5 - 0.1,
        panelOut: reach + 0.02,
        panel: upper,
        buttonsOnly: !upper
      };
      slotOf.set(machine.id, slots.length);
      slots.push(slot);
    });
  });
  const doors = addDoorSet(scene, materials, slots, "dryer");
  meshes.push.apply(meshes, doors.meshes);

  const frameUnits = [];
  pairs.forEach((pair) => {
    const box = footprint(pair.top);
    const pad = 0.03;
    const mid = (box.z0 + box.z1) / 2;
    frameUnits.push({
      x0: box.x0 + pad,
      x1: box.x1 - pad,
      z0: box.z0 + pad,
      z1: mid - 0.02,
      y: HEIGHT + 0.008,
      body: { x0: box.x0, x1: box.x1, z0: box.z0, z1: box.z1, y0: HEIGHT * 0.5, y1: HEIGHT }
    });
    frameUnits.push({
      x0: box.x0 + pad,
      x1: box.x1 - pad,
      z0: mid + 0.02,
      z1: box.z1 - pad,
      y: HEIGHT + 0.008,
      body: { x0: box.x0, x1: box.x1, z0: box.z0, z1: box.z1, y0: 0, y1: HEIGHT * 0.5 }
    });
  });
  const frames = addTopFrames(scene, materials.status, frameUnits);
  if (frames.mesh) meshes.push(frames.mesh, frames.tint, frames.line, frames.shell);

  const handles = [];
  pairs.forEach((pair, index) => {
    const box = footprint(pair.top);
    const mid = (box.z0 + box.z1) / 2;
    [pair.top, pair.bottom].forEach((machine) => {
      const upper = machine.stackPosition !== "bottom";
      const slotIndex = slotOf.get(machine.id);
      const frameIndex = index * 2 + (upper ? 0 : 1);
      const half = upper
        ? { x1: box.x1, z1: mid }
        : { x1: box.x1, z1: box.z1 };
      handles.push({
        id: machine.id,
        machine,
        kind: "dryer",
        stackIndex: index,
        meshRoles: [
          { mesh: body, instanceId: index, stack: pair },
          { mesh: doors.meshes[0], instanceId: slotIndex }
        ],
        anchor: new Vector3(box.cx, HEIGHT + 0.05, upper ? (box.z0 + mid) / 2 : (mid + box.z1) / 2),
        number: {
          text: String(machine.paintedNumber),
          x: half.x1,
          z: half.z1,
          y: HEIGHT + 0.05,
          span: 0.16
        },
        apply(view, selected) {
          const hex = selected ? mixHex(view.color) : view.color;
          frames.paint(frameIndex, hex, view, selected);
          doors.paint(slotIndex, hex, view.fill, view.buttons);
        }
      });
    });
  });

  return {
    handles,
    meshes,
    tick: doors.tick,
    running: doors.running,
    flush() {
      doors.flush();
      frames.flush();
      flush(body);
    }
  };
}

function mixHex(hex) {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  const mix = (channel) => Math.round(channel + (255 - channel) * 0.38);
  return (mix(r) << 16) + (mix(g) << 8) + mix(b);
}
