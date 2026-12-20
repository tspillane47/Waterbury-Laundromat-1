import { Quaternion, Vector3 } from "../../vendor/three.min.js";
import { unitBox, unitCircle } from "./geos.js";
import { createInstances, setInstance, flush } from "./instanceUtil.js";
import { addDoorSet } from "./doorKit.js";
import { addTopFrames } from "./topFrames.js";
import {
  cabinetHeight,
  faceWidth,
  faceReach,
  footprint,
  isSteel
} from "../storeMath.js";

const identity = new Quaternion();
const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const pos = new Vector3();
const scale = new Vector3();

export function addFrontLoaders(scene, machines, materials) {
  if (!machines.length) return { handles: [], meshes: [], flush() {} };
  const steel = machines.filter(isSteel);
  const white = machines.filter((machine) => !isSteel(machine));
  const meshes = [];
  const bodySteel = addBodies(scene, steel, materials.steel, meshes);
  const bodyWhite = addBodies(scene, white, materials.enamel, meshes);
  const shadow = createInstances(unitCircle, materials.shadow, machines.length);
  shadow.renderOrder = 1;
  machines.forEach((machine, index) => {
    const box = footprint(machine);
    const span = Math.max(box.x1 - box.x0, box.z1 - box.z0) * 0.55;
    setInstance(shadow, index, pos.set(box.cx, 0.008, box.cz), flat, scale.set(span, span, 1));
  });
  flush(shadow);
  scene.add(shadow);
  meshes.push(shadow);

  const slots = machines.map((machine) => {
    const height = cabinetHeight(machine);
    return {
      machine,
      y: height * 0.54,
      radius: faceWidth(machine) * 0.325,
      panelY: height - 0.1,
      panelOut: faceReach(machine) + 0.02,
      soap: true
    };
  });
  const doors = addDoorSet(scene, materials, slots, "washer");
  meshes.push.apply(meshes, doors.meshes);

  const frames = addTopFrames(scene, materials.status, machines.map((machine) => {
    const box = footprint(machine);
    const pad = 0.035;
    return {
      x0: box.x0 + pad,
      x1: box.x1 - pad,
      z0: box.z0 + pad,
      z1: box.z1 - pad,
      y: cabinetHeight(machine) + 0.008
    };
  }));
  if (frames.mesh) meshes.push(frames.mesh, frames.tint, frames.line, frames.shell);

  const bodyMesh = { steel: bodySteel, white: bodyWhite };
  const handles = machines.map((machine, index) => {
    const box = footprint(machine);
    const height = cabinetHeight(machine);
    return {
      id: machine.id,
      machine,
      kind: "washer",
      meshRoles: [
        { mesh: isSteel(machine) ? bodySteel : bodyWhite, instanceId: (isSteel(machine) ? steel : white).indexOf(machine) },
        { mesh: doors.meshes[0], instanceId: index }
      ],
      anchor: new Vector3(box.cx, height + 0.05, box.cz),
      number: {
        text: String(machine.paintedNumber),
        x: box.x1,
        z: box.z1,
        y: height + 0.05,
        span: 0.22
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
      flush(bodyMesh.steel);
      flush(bodyMesh.white);
    }
  };
}

function addBodies(scene, list, material, meshes) {
  if (!list.length) return null;
  const mesh = createInstances(unitBox, material, list.length);
  list.forEach((machine, index) => {
    const box = footprint(machine);
    const height = cabinetHeight(machine);
    setInstance(
      mesh,
      index,
      pos.set(box.cx, height / 2, box.cz),
      identity,
      scale.set(box.x1 - box.x0, height, box.z1 - box.z0)
    );
  });
  flush(mesh);
  scene.add(mesh);
  meshes.push(mesh);
  return mesh;
}

function mixHex(hex) {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  const mix = (channel) => Math.round(channel + (255 - channel) * 0.38);
  return (mix(r) << 16) + (mix(g) << 8) + mix(b);
}
