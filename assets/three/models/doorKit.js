import { Quaternion, Vector3 } from "../../vendor/three.min.js";
import { unitCircle, unitTorus, gasketTorus, unitPlane, unitBox, buttonGeo } from "./geos.js";
import { createInstances, setInstance, paintInstance, flush } from "./instanceUtil.js";
import { doorPose, faceWidth, footprint } from "../storeMath.js";

const up = new Vector3(0, 1, 0);
const axisX = new Vector3(1, 0, 0);
const pos = new Vector3();
const scale = new Vector3();
const tilt = new Quaternion().setFromAxisAngle(axisX, Math.PI / 2);

function buttonQuat(doorQ) {
  return doorQ.clone().multiply(tilt);
}

export function addDoorSet(scene, materials, slots) {
  const count = slots.length;
  if (!count) {
    return { meshes: [], paint() {}, flush() {} };
  }
  const glass = createInstances(unitCircle, materials.glass, count);
  const chrome = createInstances(unitTorus, materials.chrome, count);
  const gasket = createInstances(gasketTorus, materials.rubber, count);
  const rim = createInstances(unitTorus, materials.status, count);
  const liquid = createInstances(unitPlane, materials.liquid, count);
  const handle = createInstances(unitBox, materials.chrome, count);
  const panel = createInstances(unitBox, materials.panel, count);
  const buttons = createInstances(buttonGeo, materials.chrome, count * 3);
  const drawer = createInstances(unitBox, materials.panel, count);
  glass.renderOrder = 3;
  liquid.renderOrder = 4;
  rim.renderOrder = 4;

  slots.forEach((slot, index) => {
    const pose = doorPose(slot.machine, slot.y, slot.radius);
    pose.radius = slot.radius;
    slot.pose = pose;
    const width = faceWidth(slot.machine);
    const box = footprint(slot.machine);
    setInstance(glass, index, pose.position, pose.quaternion, scale.set(slot.radius, slot.radius, 1));
    pos.copy(pose.position).addScaledVector(pose.normal, 0.008);
    setInstance(chrome, index, pos, pose.quaternion, scale.set(slot.radius * 1.06, slot.radius * 1.06, slot.radius * 1.06));
    setInstance(gasket, index, pose.position, pose.quaternion, scale.set(slot.radius * 0.94, slot.radius * 0.94, slot.radius * 0.94));
    pos.copy(pose.position).addScaledVector(pose.normal, 0.012);
    setInstance(rim, index, pos, pose.quaternion, scale.set(slot.radius * 0.9, slot.radius * 0.9, slot.radius * 0.55));
    placeLiquid(liquid, index, pose, 0);
    pos.copy(pose.position).addScaledVector(pose.right, slot.radius + 0.055).addScaledVector(pose.normal, 0.02);
    setInstance(handle, index, pos, pose.quaternion, scale.set(0.042, slot.radius * 0.62, 0.028));
    const showPanel = slot.panel !== false;
    pos.set(box.cx, slot.panelY, box.cz).addScaledVector(pose.normal, slot.panelOut);
    setInstance(panel, index, pos, pose.quaternion, showPanel ? scale.set(width * 0.62, 0.07, 0.028) : scale.set(0.001, 0.001, 0.001));
    const bq = buttonQuat(pose.quaternion);
    for (let n = 0; n < 3; n++) {
      const buttonPos = pos.clone().addScaledVector(pose.normal, 0.02).addScaledVector(pose.right, (n - 1) * 0.042);
      setInstance(buttons, index * 3 + n, buttonPos, bq, showPanel ? scale.set(0.016, 0.014, 0.016) : scale.set(0.001, 0.001, 0.001));
    }
    const drawerPos = pos.clone().addScaledVector(pose.right, -width * 0.38).addScaledVector(pose.normal, 0.01);
    setInstance(drawer, index, drawerPos, pose.quaternion, slot.soap ? scale.set(0.1, 0.04, 0.02) : scale.set(0.001, 0.001, 0.001));
    paintInstance(rim, index, 0x8a9096);
  });

  [glass, chrome, gasket, rim, liquid, handle, panel, buttons, drawer].forEach((mesh) => {
    flush(mesh);
    scene.add(mesh);
  });

  return {
    meshes: [glass, chrome, gasket, rim, liquid, handle, panel, buttons, drawer],
    paint(index, hex, fill) {
      paintInstance(rim, index, hex);
      placeLiquid(liquid, index, slots[index].pose, fill);
    },
    flush() {
      flush(rim);
      flush(liquid);
    }
  };
}

function placeLiquid(mesh, index, pose, fill) {
  const amount = Math.max(0, fill || 0);
  const radius = pose.radius;
  const half = Math.max(0.001, radius * 0.7 * amount);
  pos.copy(pose.position).addScaledVector(pose.normal, 0.016);
  pos.addScaledVector(up, -radius * 0.58 + half);
  setInstance(mesh, index, pos, pose.quaternion, scale.set(radius * 1.05, half * 2, 1));
}
