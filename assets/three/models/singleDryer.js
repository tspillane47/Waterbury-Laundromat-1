import { Quaternion, Vector3 } from "../../vendor/three.min.js";
import { unitBox } from "./geos.js";
import { createInstances, setInstance, flush } from "./instanceUtil.js";
import { addDoorSet } from "./doorKit.js";
import { addTopFrames } from "./topFrames.js";
import { cabinetHeight, faceWidth, faceReach, footprint } from "../storeMath.js";

const identity = new Quaternion();

export function addSingleDryers(scene, machines, materials) {
  if (!machines.length) return { handles: [], meshes: [], flush() {} };
  const meshes = [];
  const body = createInstances(unitBox, materials.enamel, machines.length);
  machines.forEach((machine, index) => {
    const box = footprint(machine);
    const height = cabinetHeight(machine);
    setInstance(
      body,
      index,
      new Vector3(box.cx, height / 2, box.cz),
      identity,
      new Vector3(box.x1 - box.x0, height, box.z1 - box.z0)
    );
  });
  flush(body);
  scene.add(body);
  meshes.push(body);

  const slots = machines.map((machine) => {
    const height = cabinetHeight(machine);
    return {
      machine,
      y: height * 0.56,
      radius: faceWidth(machine) * 0.32,
      panelY: height - 0.1,
      panelOut: faceReach(machine) + 0.02
    };
  });
  const doors = addDoorSet(scene, materials, slots, "dryer");
  meshes.push.apply(meshes, doors.meshes);
  const frames = addTopFrames(scene, materials.status, machines.map((machine) => {
    const box = footprint(machine);
    const pad = 0.03;
    return {
      x0: box.x0 + pad,
      x1: box.x1 - pad,
      z0: box.z0 + pad,
      z1: box.z1 - pad,
      y: cabinetHeight(machine) + 0.008
    };
  }));
  if (frames.mesh) meshes.push(frames.mesh, frames.tint, frames.line, frames.shell);

  const handles = machines.map((machine, index) => {
    const box = footprint(machine);
    const height = cabinetHeight(machine);
    return {
      id: machine.id,
      machine,
      kind: "dryer",
      meshRoles: [
        { mesh: body, instanceId: index },
        { mesh: doors.meshes[0], instanceId: index }
      ],
      anchor: new Vector3(box.cx, height + 0.05, box.cz),
      number: {
        text: String(machine.paintedNumber),
        x: box.x1,
        z: box.z1,
        y: height + 0.05,
        span: 0.2
      },
      apply(view, selected) {
        const hex = selected ? mixHex(view.color) : view.color;
        frames.paint(index, hex, view, selected);
        doors.paint(index, hex, view.fill, view.buttons);
      }
    };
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
