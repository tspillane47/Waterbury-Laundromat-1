import {
  Mesh,
  MeshStandardMaterial,
  CylinderGeometry,
  BoxGeometry,
  Matrix4,
  Quaternion,
  Vector3
} from "../../vendor/three.min.js";
import { unitBox } from "./geos.js";
import { createInstances, flush } from "./instanceUtil.js";

// Hanging spider plant: a fountain of long arching striped blades, and a few long
// stems that end in baby plantlets. Built from instanced thin boxes.

const UP = new Vector3(0, 1, 0);
const qa = new Quaternion();
const qb = new Quaternion();
const pos = new Vector3();
const dir = new Vector3();
const scl = new Vector3();
const m = new Matrix4();

function rand(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function std(color, rough) {
  return new MeshStandardMaterial({ color, roughness: rough, metalness: 0, envMapIntensity: 0.1 });
}

// Walks a curve from `start`, bending from elevation e0 to e1 (degrees), and pushes
// one box matrix per step into the lists given.
function arch(start, azimuth, e0, e1, length, steps, w0, w1, thick, lists, stripeList) {
  const seg = length / steps;
  let cx = start.x;
  let cy = start.y;
  let cz = start.z;
  for (let k = 0; k < steps; k++) {
    const e = ((e0 + (e1 - e0) * ((k + 0.5) / steps)) * Math.PI) / 180;
    dir.set(Math.cos(e) * Math.cos(azimuth), Math.sin(e), Math.cos(e) * Math.sin(azimuth));
    pos.set(cx + dir.x * seg * 0.5, cy + dir.y * seg * 0.5, cz + dir.z * seg * 0.5);
    qa.setFromUnitVectors(UP, dir);
    qb.setFromAxisAngle(dir, azimuth + 1.2);
    qb.multiply(qa);
    const w = w0 + (w1 - w0) * (k / Math.max(1, steps - 1));
    m.compose(pos, qb, scl.set(w, seg * 1.08, thick));
    lists.push(m.clone());
    if (stripeList) {
      m.compose(pos, qb, scl.set(w * 0.28, seg * 1.06, thick + 0.0035));
      stripeList.push(m.clone());
    }
    cx += dir.x * seg;
    cy += dir.y * seg;
    cz += dir.z * seg;
  }
  return new Vector3(cx, cy, cz);
}

function make(parent, list, material) {
  if (!list.length) return;
  const mesh = createInstances(unitBox, material, list.length);
  list.forEach((mat, i) => mesh.setMatrixAt(i, mat));
  flush(mesh);
  parent.add(mesh);
}

export function addSpiderPlant(parent, options) {
  const x = options.x;
  const z = options.z;
  const baseY = options.baseY;
  const top = options.top;
  const green = std(0x3f9430, 0.75);
  const greenDeep = std(0x2d7a26, 0.75);
  const cream = std(0xeef3d2, 0.65);
  const stemMat = std(0x6aa84a, 0.7);
  const pot = std(0xf2eee4, 0.55);
  const chain = std(0xc9d0d6, 0.3);
  chain.metalness = 0.8;

  // Hanging pot with three chains.
  const bowl = new Mesh(new CylinderGeometry(0.15, 0.1, 0.15, 20), pot);
  bowl.position.set(x, baseY, z);
  parent.add(bowl);
  const rim = new Mesh(new CylinderGeometry(0.162, 0.155, 0.025, 20), pot);
  rim.position.set(x, baseY + 0.085, z);
  parent.add(rim);
  const soil = new Mesh(new CylinderGeometry(0.14, 0.14, 0.01, 16), std(0x2c1f16, 0.9));
  soil.position.set(x, baseY + 0.08, z);
  parent.add(soil);
  [[-0.13, -0.05], [0.13, -0.05], [0, 0.12]].forEach((c) => {
    const len = top - (baseY + 0.09);
    const link = new Mesh(new BoxGeometry(0.012, len, 0.012), chain);
    link.position.set(x + c[0] * 0.55, baseY + 0.09 + len / 2, z + c[1] * 0.55);
    link.rotation.z = -c[0] * 0.18;
    parent.add(link);
  });

  const body = [];
  const bodyB = [];
  const stripes = [];
  const stems = [];
  const origin = new Vector3(x, baseY + 0.09, z);
  // The main fountain of blades.
  const blades = 46;
  for (let i = 0; i < blades; i++) {
    const az = i * 2.39996 + rand(i) * 0.3;
    const start = new Vector3(x + Math.cos(az) * 0.035, origin.y, z + Math.sin(az) * 0.035);
    const e0 = 30 + rand(i + 5) * 40;
    const e1 = -72 - rand(i + 9) * 22;
    const len = 0.5 + rand(i + 2) * 0.32;
    arch(start, az, e0, e1, len, 9, 0.085, 0.024, 0.008, i % 3 === 0 ? bodyB : body, stripes);
  }
  // Long runners with baby plantlets on the ends.
  const runners = [0.4, 1.9, 3.3, 4.5, 5.6];
  runners.forEach((az, i) => {
    const start = new Vector3(x + Math.cos(az) * 0.1, origin.y - 0.02, z + Math.sin(az) * 0.1);
    const tip = arch(start, az, 28, -78, 0.74 + i * 0.05, 9, 0.008, 0.006, 0.006, stems, null);
    const tuftBlades = 9;
    for (let j = 0; j < tuftBlades; j++) {
      const taz = az + j * 0.7 + rand(i * 7 + j) * 0.3;
      arch(tip, taz, 5 + rand(j) * 20, -58 - rand(j + 3) * 25, 0.17 + rand(j + i) * 0.06, 4, 0.05, 0.016, 0.005, j % 2 ? body : bodyB, stripes);
    }
  });
  make(parent, body, green);
  make(parent, bodyB, greenDeep);
  make(parent, stripes, cream);
  make(parent, stems, stemMat);
}
