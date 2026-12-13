import { Quaternion, Vector3 } from "../../vendor/three.min.js";
import { unitBox } from "./geos.js";
import { createInstances, setInstance, paintInstance, flush } from "./instanceUtil.js";

const identity = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();

function writeFrame(mesh, base, unit) {
  const y = unit.y;
  const thick = 0.045;
  const midX = (unit.x0 + unit.x1) / 2;
  const midZ = (unit.z0 + unit.z1) / 2;
  const spanX = Math.max(0.08, unit.x1 - unit.x0);
  const spanZ = Math.max(0.08, unit.z1 - unit.z0);
  pos.set(midX, y, unit.z1);
  scale.set(spanX, 0.012, thick);
  setInstance(mesh, base, pos, identity, scale);
  pos.set(midX, y, unit.z0);
  setInstance(mesh, base + 1, pos, identity, scale);
  pos.set(unit.x1, y, midZ);
  scale.set(thick, 0.012, spanZ);
  setInstance(mesh, base + 2, pos, identity, scale);
  pos.set(unit.x0, y, midZ);
  setInstance(mesh, base + 3, pos, identity, scale);
}

export function addTopFrames(scene, material, units) {
  if (!units.length) return { mesh: null, paint() {}, flush() {} };
  const mesh = createInstances(unitBox, material, units.length * 4);
  mesh.renderOrder = 2;
  units.forEach((unit, index) => writeFrame(mesh, index * 4, unit));
  for (let i = 0; i < units.length * 4; i++) paintInstance(mesh, i, 0x8a9096);
  flush(mesh);
  scene.add(mesh);
  return {
    mesh,
    paint(index, hex) {
      for (let k = 0; k < 4; k++) paintInstance(mesh, index * 4 + k, hex);
    },
    flush() {
      flush(mesh);
    }
  };
}
