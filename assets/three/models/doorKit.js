import { Quaternion, Vector3, Color, NoColorSpace } from "../../vendor/three.min.js";
import { unitCircle, unitTorus, gasketTorus, unitPlane, unitBox, buttonGeo } from "./geos.js";
import { createInstances, setInstance, paintInstance, flush } from "./instanceUtil.js";
import { doorPose, faceWidth, footprint } from "../storeMath.js";

const up = new Vector3(0, 1, 0);
const axisX = new Vector3(1, 0, 0);
const pos = new Vector3();
const scale = new Vector3();
const tilt = new Quaternion().setFromAxisAngle(axisX, Math.PI / 2);
const dataColor = new Color();

// Start button colors. Off, a soft steady glow when idle, and a bright chase
// while running (one button lit, the other two dim).
const BUTTON_OFF = 0x1f252b;
const BUTTON_IDLE = 0x2c8a60;
const BUTTON_DIM = 0x4a3d1c;
const BUTTON_LIT = 0xffe39a;
const BUTTON_STEADY = 0xe6b04c;

function buttonQuat(doorQ) {
  return doorQ.clone().multiply(tilt);
}

export function addDoorSet(scene, materials, slots, kind) {
  const count = slots.length;
  if (!count) {
    return { meshes: [], paint() {}, flush() {}, tick() {}, running: () => 0 };
  }
  const glass = createInstances(unitCircle, materials.glass, count);
  const chrome = createInstances(unitTorus, materials.chrome, count);
  const gasket = createInstances(gasketTorus, materials.rubber, count);
  const rim = createInstances(unitTorus, materials.status, count);
  const liquid = createInstances(unitPlane, materials.liquid, count);
  const handle = createInstances(unitBox, materials.chrome, count);
  const panel = createInstances(unitBox, materials.panel, count);
  const buttons = createInstances(buttonGeo, materials.button, count * 3);
  const swirl = createInstances(unitCircle, kind === "dryer" ? materials.swirlDryer : materials.swirlWasher, count);
  swirl.renderOrder = 2;
  swirl.visible = false;
  const seeds = new Float32Array(count);
  const mode = new Uint8Array(count);
  const runIdx = new Set();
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
    seeds[index] = ((index * 53) % 97) / 97;
    pos.copy(pose.position).addScaledVector(pose.normal, -0.008);
    setInstance(swirl, index, pos, pose.quaternion, scale.set(slot.radius * 0.93, slot.radius * 0.93, 1));
    swirl.setColorAt(index, dataColor.setRGB(0, seeds[index], 0, NoColorSpace));
    pos.copy(pose.position).addScaledVector(pose.normal, 0.012);
    setInstance(rim, index, pos, pose.quaternion, scale.set(slot.radius * 0.9, slot.radius * 0.9, slot.radius * 0.55));
    placeLiquid(liquid, index, pose, 0);
    pos.copy(pose.position).addScaledVector(pose.right, slot.radius + 0.055).addScaledVector(pose.normal, 0.02);
    setInstance(handle, index, pos, pose.quaternion, scale.set(0.042, slot.radius * 0.62, 0.028));
    const showPanel = slot.panel !== false;
    const showButtons = showPanel || slot.buttonsOnly === true;
    pos.set(box.cx, slot.panelY, box.cz).addScaledVector(pose.normal, slot.panelOut);
    setInstance(panel, index, pos, pose.quaternion, showPanel ? scale.set(width * 0.62, 0.07, 0.028) : scale.set(0.001, 0.001, 0.001));
    const bq = buttonQuat(pose.quaternion);
    for (let n = 0; n < 3; n++) {
      const buttonPos = pos.clone().addScaledVector(pose.normal, 0.02).addScaledVector(pose.right, (n - 1) * 0.042);
      setInstance(buttons, index * 3 + n, buttonPos, bq, showButtons ? scale.set(0.02, 0.014, 0.02) : scale.set(0.001, 0.001, 0.001));
      paintInstance(buttons, index * 3 + n, BUTTON_OFF);
    }
    const drawerPos = pos.clone().addScaledVector(pose.right, -width * 0.38).addScaledVector(pose.normal, 0.01);
    setInstance(drawer, index, drawerPos, pose.quaternion, slot.soap ? scale.set(0.1, 0.04, 0.02) : scale.set(0.001, 0.001, 0.001));
    paintInstance(rim, index, 0x8a9096);
  });

  [glass, chrome, gasket, rim, liquid, handle, panel, buttons, drawer, swirl].forEach((mesh) => {
    flush(mesh);
    scene.add(mesh);
  });

  function setButtons(index, hexes) {
    for (let n = 0; n < 3; n++) paintInstance(buttons, index * 3 + n, hexes[n]);
  }

  function steadyFor(m) {
    if (m === 2) return [BUTTON_STEADY, BUTTON_STEADY, BUTTON_STEADY];
    if (m === 1) return [BUTTON_IDLE, BUTTON_IDLE, BUTTON_IDLE];
    return [BUTTON_OFF, BUTTON_OFF, BUTTON_OFF];
  }

  function chase(index, t) {
    const lit = Math.floor(t * 2.4 + seeds[index] * 3) % 3;
    for (let n = 0; n < 3; n++) paintInstance(buttons, index * 3 + n, n === lit ? BUTTON_LIT : BUTTON_DIM);
  }

  return {
    // The swirl disc is not listed here on purpose. It is scenery only.
    meshes: [glass, chrome, gasket, rim, liquid, handle, panel, buttons, drawer],
    // state is "run", "idle", or anything else for off.
    paint(index, hex, fill, state) {
      paintInstance(rim, index, hex);
      placeLiquid(liquid, index, slots[index].pose, fill);
      const next = state === "run" ? 2 : (state === "idle" ? 1 : 0);
      if (mode[index] === next && swirl.instanceColor) {
        if (next === 2 && !materials.fxAnimated) setButtons(index, steadyFor(2));
        return;
      }
      mode[index] = next;
      if (next === 2) runIdx.add(index);
      else runIdx.delete(index);
      swirl.setColorAt(index, dataColor.setRGB(next === 2 ? 1 : 0, seeds[index], 0, NoColorSpace));
      swirl.visible = runIdx.size > 0;
      setButtons(index, steadyFor(next));
    },
    // Moves the blinking start buttons of running machines.
    tick(t) {
      if (!runIdx.size) return;
      runIdx.forEach((index) => chase(index, t));
      flush(buttons);
    },
    running: () => runIdx.size,
    flush() {
      flush(rim);
      flush(liquid);
      flush(buttons);
      flush(swirl);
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
