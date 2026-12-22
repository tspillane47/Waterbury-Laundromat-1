import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  BoxGeometry,
  CylinderGeometry,
  CircleGeometry,
  TorusGeometry,
  SphereGeometry,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  Matrix4,
  Quaternion,
  Vector3,
  Euler,
  DoubleSide
} from "../../vendor/three.min.js";
import { SCALE } from "../storeMath.js";
import { unitBox } from "./geos.js";
import { createInstances, flush } from "./instanceUtil.js";

// Loose props read off the owner's photos: two wall air conditioners and a camera,
// the lost and found corner (tote, blue crate, sign, broom), the red magazine
// stand, two off-white folding tables at the island ends, and rolling garment
// small laundry cart. Positions are diagram units like the rest of the plan.

const q = new Quaternion();
const qa = new Quaternion();
const eul = new Euler();
const vec = new Vector3();
const one = new Vector3(1, 1, 1);
const sv = new Vector3();
const local = new Matrix4();
const AXIS_Y = new Vector3(0, 1, 0);

function rootAt(x, z, yaw, scale, y) {
  const m = new Matrix4();
  const k = scale || 1;
  m.compose(vec.set(x, y || 0, z), q.setFromAxisAngle(AXIS_Y, yaw || 0), sv.set(k, k, k));
  return m;
}

// Box in the local frame of a root. tilt turns it about the local x axis.
function piece(list, root, lx, ly, lz, w, h, d, tilt, yaw) {
  qa.setFromAxisAngle(AXIS_Y, yaw || 0);
  q.setFromEuler(eul.set(tilt || 0, 0, 0));
  qa.multiply(q);
  local.compose(vec.set(lx, ly, lz), qa, sv.set(w, h, d));
  list.push(root.clone().multiply(local));
}

function std(color, rough, metal, env) {
  return new MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal || 0,
    envMapIntensity: env === undefined ? 0.3 : env
  });
}

function canvasMap(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

// Deterministic spread so the props look the same on every visit.
function rand(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const wheelGeo = new CylinderGeometry(0.045, 0.045, 0.034, 14);
wheelGeo.rotateX(Math.PI / 2);
const poleGeo = new CylinderGeometry(0.5, 0.5, 1, 10);

function makeMaterials() {
  return {
    black: std(0x15171a, 0.6, 0.1, 0.2),
    steel: std(0xc9d0d6, 0.3, 0.85, 0.7),
    wire: std(0x9aa3aa, 0.4, 0.7, 0.5),
    acBody: std(0xe9e6dd, 0.55, 0.02, 0.15),
    acFrame: std(0xf6f4ee, 0.5, 0.02, 0.12),
    acDark: std(0x4a5056, 0.6, 0.1, 0.1),
    tote: std(0x3c4044, 0.55, 0.02, 0.15),
    toteLid: std(0x1d2023, 0.5, 0.05, 0.15),
    blueBin: std(0x2c6fd1, 0.45, 0.02, 0.2),
    red: std(0xb4281f, 0.6, 0.02, 0.12),
    redDark: std(0x7a1a14, 0.65, 0.02, 0.1),
    broomHandle: std(0xb88a52, 0.7, 0, 0.1),
    bristle: std(0xd9b24c, 0.85, 0, 0.05),
    pan: std(0x3a3d41, 0.5, 0.2, 0.2),
    tableTop: std(0xf0ebdd, 0.55, 0.02, 0.15),
    tableLeg: std(0x8d969c, 0.4, 0.7, 0.4),
    tableEdge: std(0xd8d2c2, 0.6, 0.02, 0.1),
    wheel: std(0x1b1d20, 0.8, 0, 0.05),
    tideOrange: std(0xf26b21, 0.42, 0, 0.2),
    tideBlue: std(0x1f5fc0, 0.4, 0, 0.2),
    boxBlue: std(0x2f6ed0, 0.6, 0, 0.1),
    boxGreen: std(0x2a9d6a, 0.6, 0, 0.1),
    boxWhite: std(0xf6f6f1, 0.7, 0, 0.1),
    sheetWhite: std(0xfbfbf7, 0.85, 0, 0.05),
    mug: std(0xf5f2ea, 0.3, 0, 0.3),
    coffee: std(0x34200f, 0.2, 0, 0.4),
    ledRed: new MeshBasicMaterial({ color: 0xff2a18, toneMapped: false }),
    ledHalo: new MeshBasicMaterial({
      map: canvasMap(64, 64, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, "rgba(255,60,40,1)");
        g.addColorStop(0.35, "rgba(255,40,30,0.45)");
        g.addColorStop(1, "rgba(255,30,20,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true, depthWrite: false, toneMapped: false, blending: 2
    }),
    cloth: [0x3d83d8, 0xf4f1e8, 0xd9544a, 0xe3c58b, 0x5aa56a, 0x24385f, 0xb985c9, 0x8fc6e8].map((c) => std(c, 0.9, 0, 0.05)),
    magazine: [0xe9e2cf, 0xd9544a, 0x3d83d8, 0xf2c14e, 0x5aa56a, 0xf4f1e8].map((c) => std(c, 0.85, 0, 0.05))
  };
}

function textPlate(width, height, bg, fg, text, font) {
  return new MeshStandardMaterial({
    roughness: 0.55,
    map: canvasMap(width, height, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = fg;
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, h / 2 + 2);
    })
  });
}

// A wall air conditioner set flush into the wall: a thin trim plate and a body that
// stands only a few centimeters proud. Faces +x when placed on the left wall.
function addAirConditioner(parent, materials, lights, x, y, z, w, h, slats) {
  const group = new Group();
  group.position.set(x, y, z);
  const part = (material, lx, ly, lz, bw, bh, bd) => {
    const mesh = new Mesh(new BoxGeometry(bd, bh, bw), material);
    mesh.position.set(lx, ly, lz);
    group.add(mesh);
    return mesh;
  };
  part(materials.acFrame, 0.006, 0, 0, w + 0.1, h + 0.08, 0.012);
  part(materials.acBody, 0.021, 0, 0, w, h, 0.018);
  for (let i = 0; i < slats; i++) {
    part(materials.acDark, 0.031, h * 0.3 - i * (h * 0.5 / slats), -w * 0.1, w * 0.6, 0.012, 0.004);
  }
  part(materials.acDark, 0.031, 0.02, w * 0.36, 0.08, h * 0.5, 0.004);
  part(materials.acFrame, 0.031, -h * 0.36, -w * 0.1, w * 0.7, 0.04, 0.004);
  // Tiny red power light on the control strip, with a soft halo.
  const led = new Mesh(new SphereGeometry(0.007, 8, 6), materials.ledRed);
  led.position.set(0.034, -h * 0.28, w * 0.36);
  group.add(led);
  const halo = new Mesh(new PlaneGeometry(0.075, 0.075), materials.ledHalo.clone());
  halo.rotation.y = Math.PI / 2;
  halo.position.set(0.036, -h * 0.28, w * 0.36);
  group.add(halo);
  lights.push(halo.material);
  parent.add(group);
}

function addAcUnits(walls, cfg, materials, zFront, zBack) {
  const x = cfg.inner.minX;
  const lights = [];
  addAirConditioner(walls.left, materials, lights, x, 1.66, zFront * SCALE, 0.7, 0.4, 7);
  addAirConditioner(walls.left, materials, lights, x, 1.62, zBack * SCALE, 0.56, 0.44, 6);
  // Power cord from the back unit down to an outlet, and a small dome camera.
  const cord = new Mesh(new BoxGeometry(0.012, 0.4, 0.012), materials.acFrame);
  cord.position.set(x + 0.008, 1.2, zBack * SCALE + 0.36);
  walls.left.add(cord);
  const dome = new Mesh(new SphereGeometry(0.06, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), materials.acFrame);
  dome.rotation.z = -Math.PI / 2;
  dome.position.set(x + 0.04, 1.95, (zFront - 120) * SCALE);
  walls.left.add(dome);
  const base = new Mesh(new CylinderGeometry(0.07, 0.07, 0.025, 14), materials.acFrame);
  base.rotation.z = Math.PI / 2;
  base.position.set(x + 0.014, 1.95, (zFront - 120) * SCALE);
  walls.left.add(base);
  const eye = new Mesh(new SphereGeometry(0.02, 8, 6), materials.black);
  eye.position.set(x + 0.075, 1.95, (zFront - 120) * SCALE);
  walls.left.add(eye);
  return lights;
}

function addLostAndFound(batches, materials, walls, cfg, zUnits, plate) {
  const wall = cfg.inner.minX;
  const dark = batches.get(materials.black);
  const tote = batches.get(materials.tote);
  const lid = batches.get(materials.toteLid);
  const blue = batches.get(materials.blueBin);
  const z = zUnits * SCALE;

  // Blue crate against the wall, behind the tote.
  const crate = rootAt(wall + 0.2, z - 0.3, 0);
  piece(blue, crate, 0, 0.17, 0, 0.34, 0.34, 0.5);
  piece(blue, crate, 0, 0.35, -0.23, 0.36, 0.03, 0.04);
  piece(blue, crate, 0, 0.35, 0.23, 0.36, 0.03, 0.04);
  piece(blue, crate, -0.17, 0.35, 0, 0.03, 0.03, 0.5);
  piece(blue, crate, 0.17, 0.35, 0, 0.03, 0.03, 0.5);
  piece(dark, crate, 0.172, 0.28, 0, 0.012, 0.05, 0.16);

  // Big lidded tote with a bowed lid, two latches and a handle.
  const root = rootAt(wall + 0.32, z + 0.06, 0.08);
  piece(tote, root, 0, 0.19, 0, 0.5, 0.36, 0.66, 0, 0);
  piece(tote, root, 0.255, 0.19, 0, 0.02, 0.3, 0.6);
  piece(lid, root, 0, 0.385, 0, 0.54, 0.05, 0.7);
  piece(lid, root, 0, 0.425, 0, 0.46, 0.03, 0.6);
  piece(dark, root, 0.28, 0.33, -0.18, 0.02, 0.1, 0.06);
  piece(dark, root, 0.28, 0.33, 0.18, 0.02, 0.1, 0.06);
  piece(dark, root, 0, 0.455, 0, 0.3, 0.02, 0.04);

  // Sign on the wall above, white on black.
  const sign = new Mesh(new PlaneGeometry(0.66, 0.15), plate);
  sign.rotation.y = Math.PI / 2;
  sign.position.set(wall + 0.012, 1.18, z);
  walls.left.add(sign);
  const rim = new Mesh(new BoxGeometry(0.014, 0.17, 0.68), materials.black);
  rim.position.set(wall + 0.006, 1.18, z);
  walls.left.add(rim);
}

function addBroom(scene, materials, cfg, zUnits) {
  const wall = cfg.inner.minX;
  const z = zUnits * SCALE;
  const lean = 0.16;
  const baseX = wall + 0.34;
  const handle = new Mesh(poleGeo, materials.broomHandle);
  handle.scale.set(0.026, 1.3, 0.026);
  handle.position.set(baseX - Math.sin(lean) * 0.65, 0.64, z);
  handle.rotation.z = lean;
  scene.add(handle);
  const head = new Mesh(new BoxGeometry(0.1, 0.07, 0.34), materials.bristle);
  head.position.set(baseX, 0.04, z);
  scene.add(head);
  const cap = new Mesh(new BoxGeometry(0.14, 0.04, 0.36), materials.acDark);
  cap.position.set(baseX, 0.1, z);
  scene.add(cap);
  const dustpan = new Mesh(new BoxGeometry(0.2, 0.025, 0.24), materials.pan);
  dustpan.position.set(baseX + 0.06, 0.013, z + 0.36);
  dustpan.rotation.y = 0.2;
  scene.add(dustpan);
}

// The stand is 2.5 ft (0.76 m) tall including its header, so the whole model is the
// original proportions scaled down.
const STAND_SCALE = 0.52;

function addMagazineStand(batches, materials, scene, cfg, zUnits) {
  const wall = cfg.inner.minX;
  const red = batches.get(materials.red);
  const redDark = batches.get(materials.redDark);
  const z = zUnits * SCALE;
  const k = STAND_SCALE;
  const rx = wall + 0.15 * k + 0.03;
  const root = rootAt(rx, z, 0, k);
  // Local x points out of the wall, z runs along it.
  piece(red, root, -0.15, 0.62, 0, 0.03, 1.24, 0.62);
  piece(red, root, 0, 0.62, -0.31, 0.34, 1.24, 0.03);
  piece(red, root, 0, 0.62, 0.31, 0.34, 1.24, 0.03);
  piece(redDark, root, 0, 0.03, 0, 0.34, 0.06, 0.62);
  [0.2, 0.55, 0.9].forEach((y, tier) => {
    piece(red, root, 0.02, y, 0, 0.3, 0.025, 0.6);
    piece(redDark, root, 0.17, y + 0.03, 0, 0.02, 0.07, 0.6);
    for (let i = 0; i < 6; i++) {
      const list = batches.get(materials.magazine[(i + tier * 2) % materials.magazine.length]);
      piece(list, root, -0.02, y + 0.14, -0.26 + i * 0.104, 0.012, 0.22, 0.09);
      piece(list, root, 0.03, y + 0.13, -0.26 + i * 0.104, 0.008, 0.2, 0.085);
    }
  });
  piece(redDark, root, 0, 1.26, 0, 0.36, 0.03, 0.66);
  const head = new Mesh(new PlaneGeometry(0.6 * k, 0.16 * k), materials.sevenDays);
  head.rotation.y = Math.PI / 2;
  head.position.set(rx + 0.184 * k, 1.4 * k, z);
  scene.add(head);
  const backing = new Mesh(new BoxGeometry(0.02 * k, 0.18 * k, 0.62 * k), materials.black);
  backing.position.set(rx + 0.172 * k, 1.4 * k, z);
  scene.add(backing);
}

// Off-white rectangular folding table. Long side runs along z, facing the dryers.
function addFoldingTable(batches, materials, xUnits, zUnits) {
  const top = batches.get(materials.tableTop);
  const edge = batches.get(materials.tableEdge);
  const leg = batches.get(materials.tableLeg);
  const root = rootAt(xUnits * SCALE, zUnits * SCALE, Math.PI / 2);
  piece(top, root, 0, 0.74, 0, 1.52, 0.035, 0.64);
  piece(edge, root, 0, 0.715, 0.318, 1.52, 0.03, 0.012);
  piece(edge, root, 0, 0.715, -0.318, 1.52, 0.03, 0.012);
  piece(edge, root, 0.758, 0.715, 0, 0.012, 0.03, 0.64);
  piece(edge, root, -0.758, 0.715, 0, 0.012, 0.03, 0.64);
  piece(leg, root, 0, 0.7, 0.22, 1.36, 0.03, 0.03);
  piece(leg, root, 0, 0.7, -0.22, 1.36, 0.03, 0.03);
  [-0.6, 0.6].forEach((lx) => {
    piece(leg, root, lx, 0.36, 0.22, 0.03, 0.72, 0.03, 0.1);
    piece(leg, root, lx, 0.36, -0.22, 0.03, 0.72, 0.03, -0.1);
    piece(leg, root, lx, 0.24, 0, 0.026, 0.026, 0.5);
    piece(batches.get(materials.black), root, lx, 0.015, 0.27, 0.05, 0.03, 0.06);
    piece(batches.get(materials.black), root, lx, 0.015, -0.27, 0.05, 0.03, 0.06);
  });
  return root;
}

function addFoldedStack(batches, materials, root, lx, lz, kinds) {
  kinds.forEach((kind, i) => {
    const list = batches.get(materials.cloth[kind % materials.cloth.length]);
    piece(list, root, lx + (rand(i + lx * 9) - 0.5) * 0.02, 0.775 + i * 0.045, lz, 0.4, 0.04, 0.3, 0, (rand(i + 3) - 0.5) * 0.12);
  });
}

// Small rolling laundry cart: blue plastic basket on a steel frame with casters and a
// push handle. Long side runs along z, handle on the room side.
function addSmallCart(batches, materials, scene, xUnits, zUnits) {
  const steel = batches.get(materials.steel);
  const blue = batches.get(materials.blueBin);
  const dark = batches.get(materials.black);
  const root = rootAt(xUnits * SCALE, zUnits * SCALE, 0);
  const W = 0.4;
  const L = 0.5;
  // Frame and basket floor.
  piece(steel, root, 0, 0.12, L / 2 - 0.02, W, 0.022, 0.022);
  piece(steel, root, 0, 0.12, -L / 2 + 0.02, W, 0.022, 0.022);
  piece(steel, root, W / 2 - 0.02, 0.12, 0, 0.022, 0.022, L);
  piece(steel, root, -W / 2 + 0.02, 0.12, 0, 0.022, 0.022, L);
  piece(blue, root, 0, 0.145, 0, W - 0.02, 0.03, L - 0.02);
  // Basket walls with a rim and two hand holes on the long sides.
  piece(blue, root, W / 2 - 0.012, 0.31, 0, 0.024, 0.3, L);
  piece(blue, root, -W / 2 + 0.012, 0.31, 0, 0.024, 0.3, L);
  piece(blue, root, 0, 0.31, L / 2 - 0.012, W, 0.3, 0.024);
  piece(blue, root, 0, 0.31, -L / 2 + 0.012, W, 0.3, 0.024);
  piece(blue, root, W / 2 - 0.012, 0.47, 0, 0.04, 0.025, L + 0.02);
  piece(blue, root, -W / 2 + 0.012, 0.47, 0, 0.04, 0.025, L + 0.02);
  piece(blue, root, 0, 0.47, L / 2 - 0.012, W + 0.02, 0.025, 0.04);
  piece(blue, root, 0, 0.47, -L / 2 + 0.012, W + 0.02, 0.025, 0.04);
  [-1, 1].forEach((side) => {
    piece(dark, root, side * (W / 2 - 0.0), 0.38, 0, 0.03, 0.04, 0.14);
  });
  // Laundry heaped inside.
  [0, 1, 2, 3, 4].forEach((i) => {
    const list = batches.get(materials.cloth[(i * 3 + 1) % materials.cloth.length]);
    piece(list, root, (rand(i + 4) - 0.5) * 0.18, 0.46 + i * 0.012, (rand(i + 9) - 0.5) * 0.24, 0.22, 0.09, 0.2, (rand(i) - 0.5) * 0.4, rand(i + 2) * 3);
  });
  // Push handle on the room side, and a casters at the corners.
  const handleX = W / 2 + 0.03;
  piece(steel, root, handleX, 0.5, L / 2 - 0.04, 0.02, 0.46, 0.02, 0.0);
  piece(steel, root, handleX, 0.5, -L / 2 + 0.04, 0.02, 0.46, 0.02, 0.0);
  piece(steel, root, handleX, 0.73, 0, 0.022, 0.022, L - 0.04);
  piece(steel, root, W / 2 + 0.005, 0.2, L / 2 - 0.04, 0.05, 0.022, 0.022);
  piece(steel, root, W / 2 + 0.005, 0.2, -L / 2 + 0.04, 0.05, 0.022, 0.022);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
    const lx = c[0] * (W / 2 - 0.04);
    const lz = c[1] * (L / 2 - 0.04);
    const wheel = new Mesh(wheelGeo, materials.wheel);
    wheel.scale.set(0.8, 0.8, 0.8);
    wheel.position.set(xUnits * SCALE + lx, 0.04, zUnits * SCALE + lz);
    wheel.rotation.y = Math.PI / 2;
    scene.add(wheel);
    piece(dark, root, lx, 0.095, lz, 0.045, 0.04, 0.045);
  });
}

// Things sitting on the white service counter: a big orange jug of Tide, two neat
// stacks of folded laundry and two open boxes of dryer sheets, in a tidy row.
function addCounterProps(batches, materials, scene, c) {
  const X = c.x * SCALE;
  const top = 0.9575;
  const orange = batches.get(materials.tideOrange);
  const blue = batches.get(materials.tideBlue);
  const z0 = c.z0 * SCALE;

  const K = 1.3;
  const jug = rootAt(X, z0, 0.05, K, top);
  piece(orange, jug, 0, 0.115, 0, 0.1, 0.23, 0.15);
  piece(orange, jug, 0, 0.25, 0, 0.082, 0.05, 0.12);
  piece(orange, jug, 0, 0.292, 0.012, 0.05, 0.04, 0.05);
  piece(blue, jug, 0, 0.33, 0.012, 0.062, 0.035, 0.062);
  piece(orange, jug, 0, 0.205, 0.095, 0.034, 0.12, 0.02);
  piece(orange, jug, 0, 0.262, 0.078, 0.034, 0.02, 0.05);
  piece(blue, jug, 0, 0.015, 0, 0.104, 0.03, 0.154);
  const label = new Mesh(new PlaneGeometry(0.135 * K, 0.175 * K), materials.tideLabel);
  label.rotation.y = Math.PI / 2 + 0.05;
  label.position.set(X + 0.0515 * K, top + 0.13 * K, z0 - 0.003);
  scene.add(label);

  // Folded laundry, squared off.
  const towels = rootAt(X, (c.z0 + 72) * SCALE, 0.02);
  [0, 1, 3, 1, 0].forEach((kind, i) => {
    const list = batches.get(materials.cloth[kind]);
    piece(list, towels, 0, top + 0.0225 + i * 0.045, 0, 0.22, 0.043, 0.3, 0, (i % 2 ? 1 : -1) * 0.025);
  });
  const shirts = rootAt(X, (c.z0 + 120) * SCALE, -0.03);
  [2, 7, 5, 1].forEach((kind, i) => {
    const list = batches.get(materials.cloth[kind]);
    piece(list, shirts, 0, top + 0.02 + i * 0.04, 0, 0.2, 0.038, 0.25, 0, (i % 2 ? -1 : 1) * 0.02);
  });

  // Two open boxes of dryer sheets, lids standing up, sheets just peeking out.
  [[c.z0 + 180, materials.boxBlue, 0.04], [c.z0 + 226, materials.boxGreen, -0.05]].forEach((spec, n) => {
    const root = rootAt(X, spec[0] * SCALE, spec[2]);
    const body = batches.get(spec[1]);
    const white = batches.get(materials.boxWhite);
    const sheet = batches.get(materials.sheetWhite);
    piece(body, root, 0, top + 0.05, 0, 0.075, 0.1, 0.2);
    piece(body, root, -0.039, top + 0.145, 0, 0.004, 0.09, 0.2);
    piece(white, root, 0.0385, top + 0.05, 0, 0.003, 0.055, 0.15);
    piece(white, root, 0.0385, top + 0.08, 0, 0.003, 0.012, 0.15);
    piece(sheet, root, 0, top + 0.103, 0, 0.062, 0.012, 0.17);
    [-0.05, -0.005, 0.045].forEach((lz, i) => {
      piece(sheet, root, 0.004, top + 0.145, lz, 0.05, 0.075, 0.003, (i - 1) * 0.16 + n * 0.04);
    });
  });
}

// A mug of coffee with a little saucer, and wisps of steam that rise and fade.
function addCoffee(scene, materials, spot) {
  const group = new Group();
  group.position.set(spot[0], spot[1], spot[2]);
  const saucer = new Mesh(new CylinderGeometry(0.075, 0.062, 0.01, 22), materials.mug);
  saucer.position.y = 0.005;
  group.add(saucer);
  const mug = new Mesh(new CylinderGeometry(0.048, 0.042, 0.1, 22), materials.mug);
  mug.position.y = 0.06;
  group.add(mug);
  const surface = new Mesh(new CircleGeometry(0.043, 22), materials.coffee);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.1105;
  group.add(surface);
  const handle = new Mesh(new TorusGeometry(0.03, 0.0075, 8, 16, Math.PI), materials.mug);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.05, 0.062, 0);
  group.add(handle);
  group.rotation.y = 0.9;
  group.scale.setScalar(1.3);
  scene.add(group);

  const puff = canvasMap(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,0.8)");
    g.addColorStop(0.5, "rgba(255,255,255,0.28)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const wisps = [];
  const geo = new PlaneGeometry(1, 1);
  for (let i = 0; i < 7; i++) {
    const mat = new MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
    const holder = new Group();
    const a = new Mesh(geo, mat);
    const b = new Mesh(geo, mat);
    b.rotation.y = Math.PI / 2;
    holder.add(a, b);
    scene.add(holder);
    wisps.push({ holder, mat, phase: i / 7 });
  }
  const place = (t) => {
    wisps.forEach((w, i) => {
      const f = (t * 0.2 + w.phase) % 1;
      const sway = Math.sin(t * 1.3 + i * 2.1) * 0.018 * f + Math.sin(f * 6 + i) * 0.012 * f;
      w.holder.position.set(spot[0] + sway, spot[1] + 0.15 + f * 0.36, spot[2] + Math.cos(t * 1.1 + i) * 0.012 * f);
      const size = 0.06 + f * 0.13;
      w.holder.scale.set(size, size * 1.5, size);
      w.mat.opacity = 0.7 * Math.pow(Math.sin(Math.PI * f), 1.3);
    });
  };
  place(0.6);
  return { tick: place };
}

// A newspaper folded in half, lying a little crooked on the table.
function addNewspaper(scene, spot) {
  const W = 0.2;
  const D = 0.28;
  const group = new Group();
  group.position.set(spot[0], spot[1], spot[2]);
  group.rotation.y = 0.35;
  const paper = new MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.9 });
  const edge = new MeshStandardMaterial({ color: 0xd2cdbd, roughness: 0.95 });
  const print = new MeshStandardMaterial({
    roughness: 0.9,
    map: canvasMap(256, 360, (ctx, w, h) => {
      ctx.fillStyle = "#ebe7da";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1b1b1b";
      ctx.textAlign = "center";
      ctx.font = "700 34px Georgia, 'Times New Roman', serif";
      ctx.fillText("The Daily Times", w / 2, 40);
      ctx.fillRect(14, 50, w - 28, 3);
      ctx.fillRect(14, 56, w - 28, 1);
      ctx.font = "900 30px Georgia, serif";
      ctx.fillText("LOCAL NEWS", w / 2, 96);
      ctx.fillStyle = "#8d8a80";
      ctx.fillRect(14, 112, 112, 96);
      ctx.fillStyle = "#6f6c63";
      ctx.fillRect(22, 150, 96, 50);
      ctx.fillStyle = "#1b1b1b";
      for (let i = 0; i < 6; i++) ctx.fillRect(136, 114 + i * 16, 104, 5);
      for (let col = 0; col < 3; col++) {
        for (let i = 0; i < 12; i++) {
          ctx.fillRect(14 + col * 82, 226 + i * 10, 70 - ((i * 7 + col * 5) % 20), 4);
        }
      }
    })
  });
  const sheets = [[0.0, 0.006, 0], [0.004, 0.013, 0.012]];
  sheets.forEach((sh) => {
    const body = new Mesh(new BoxGeometry(W, sh[1], D), edge);
    body.position.set(sh[0], sh[1] / 2, sh[2] * 0.4);
    group.add(body);
  });
  const slab = new Mesh(new BoxGeometry(W, 0.012, D), paper);
  slab.position.y = 0.012;
  group.add(slab);
  const face = new Mesh(new PlaneGeometry(W * 0.98, D * 0.98), print);
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.0186;
  group.add(face);
  scene.add(group);
}

// One magazine: cover, pages, cover, then a masthead strip and a picture block.
function addMagazine(batches, materials, x, z, yaw, y, coverIndex, picIndex) {
  const cover = batches.get(materials.magazine[coverIndex]);
  const pages = batches.get(materials.magazine[5]);
  const white = batches.get(materials.magazine[5]);
  const pic = batches.get(materials.magazine[picIndex]);
  const w = 0.21;
  const d = 0.28;
  const root = rootAt(x, z, yaw, 1, y);
  piece(cover, root, 0, 0.002, 0, w, 0.004, d);
  piece(pages, root, 0, 0.007, 0.002, w - 0.012, 0.006, d - 0.01);
  piece(cover, root, 0, 0.012, 0, w, 0.004, d);
  piece(white, root, 0, 0.0145, -d * 0.36, w * 0.82, 0.001, 0.05);
  piece(pic, root, 0, 0.0145, d * 0.04, w * 0.62, 0.001, d * 0.42);
  piece(white, root, -w * 0.2, 0.0145, d * 0.36, w * 0.4, 0.001, 0.012);
}

// Two magazines on the platform, one overlapping the other.
function addPlatformMagazines(batches, materials, spot) {
  addMagazine(batches, materials, spot[0] + 0.01, spot[2] - 0.1, 1.5708 + 0.12, spot[1], 2, 3);
  addMagazine(batches, materials, spot[0] - 0.01, spot[2] + 0.07, 1.5708 - 0.2, spot[1] + 0.015, 1, 0);
}

// A small black trash can with a clear plastic bag folded over the rim.
function addTrashCan(scene, materials, spot) {
  const group = new Group();
  group.position.set(spot[0], 0, spot[1]);
  group.scale.setScalar(0.88);
  const H = 0.42;
  const wall = new Mesh(new CylinderGeometry(0.16, 0.128, H, 28, 1, true), materials.canBlack);
  wall.position.y = H / 2;
  wall.material.side = DoubleSide;
  group.add(wall);
  const base = new Mesh(new CircleGeometry(0.128, 24), materials.canBlack);
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.01;
  group.add(base);
  const rim = new Mesh(new TorusGeometry(0.162, 0.011, 8, 28), materials.canBlack);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = H;
  group.add(rim);
  const band = new Mesh(new TorusGeometry(0.149, 0.007, 6, 28), materials.canBlack);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.06;
  group.add(band);
  const liner = new Mesh(new CylinderGeometry(0.152, 0.12, H - 0.04, 24, 1, true), materials.bag);
  liner.position.y = (H - 0.04) / 2 + 0.02;
  group.add(liner);
  const cuff = new Mesh(new CylinderGeometry(0.176, 0.168, 0.07, 28, 1, true), materials.bag);
  cuff.position.y = H - 0.025;
  group.add(cuff);
  const cuffTop = new Mesh(new TorusGeometry(0.17, 0.006, 6, 28), materials.bag);
  cuffTop.rotation.x = Math.PI / 2;
  cuffTop.position.y = H + 0.01;
  group.add(cuffTop);
  [[0, 0.33, 0, 0.11, 0.8], [0.05, 0.3, 0.04, 0.085, 0.9], [-0.06, 0.345, -0.03, 0.07, 1]].forEach((l) => {
    const lump = new Mesh(new SphereGeometry(l[3], 12, 10), materials.bagLump);
    lump.position.set(l[0], l[1], l[2]);
    lump.scale.set(1, l[4], 1);
    group.add(lump);
  });
  const ball = new Mesh(new SphereGeometry(0.045, 10, 8), materials.boxWhite);
  ball.position.set(-0.04, 0.395, 0.06);
  ball.scale.set(1, 0.85, 1);
  group.add(ball);
  const flap = new Mesh(new BoxGeometry(0.05, 0.002, 0.06), materials.bag);
  flap.position.set(0.17, H - 0.02, 0.03);
  flap.rotation.z = -0.9;
  group.add(flap);
  scene.add(group);
}

function commit(scene, batches) {
  const made = [];
  batches.forEach((list, material) => {
    if (!list.length) return;
    const mesh = createInstances(unitBox, material, list.length);
    list.forEach((m, index) => mesh.setMatrixAt(index, m));
    flush(mesh);
    scene.add(mesh);
    made.push(mesh);
  });
  return made;
}

// layout: { acFront, acBack, lostZ, broomZ, standZ, tables:[[x,z],...], smallCart:[x,z] }
export function addProps(scene, options) {
  const cfg = options.room.config;
  const walls = options.room.walls;
  const layout = options.layout;
  const materials = makeMaterials();
  materials.canBlack = new MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.55, metalness: 0.05, side: DoubleSide });
  materials.bag = new MeshStandardMaterial({ color: 0xf1f4f6, roughness: 0.3, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false });
  materials.bagLump = new MeshStandardMaterial({ color: 0xdfe5e9, roughness: 0.35, transparent: true, opacity: 0.7, depthWrite: false });
  materials.sevenDays = textPlate(512, 128, "#16181b", "#ffffff", "SEVEN DAYS", "700 78px Arial, Helvetica, sans-serif");
  materials.tideLabel = new MeshStandardMaterial({
    roughness: 0.4,
    map: canvasMap(256, 330, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#f7822e");
      bg.addColorStop(1, "#ea5f14");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = 118;
      [[92, "#ffffff"], [72, "#f26b21"], [54, "#ffffff"], [36, "#1f5fc0"], [18, "#ffffff"]].forEach((ring) => {
        ctx.fillStyle = ring[1];
        ctx.beginPath();
        ctx.arc(cx, cy, ring[0], 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      ctx.font = "900 84px Arial Black, Arial, Helvetica, sans-serif";
      ctx.lineWidth = 12;
      ctx.strokeStyle = "#1f5fc0";
      ctx.strokeText("TIDE", cx, 280);
      ctx.fillStyle = "#ffffff";
      ctx.fillText("TIDE", cx, 280);
      ctx.font = "700 20px Arial, Helvetica, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("LAUNDRY DETERGENT", cx, 312);
    })
  });
  const plate = textPlate(512, 116, "#17191c", "#f2f2ee", "LOST & FOUND", "700 60px Arial, Helvetica, sans-serif");

  const batches = new Map();
  [
    materials.black, materials.steel, materials.wire, materials.tote, materials.toteLid, materials.blueBin,
    materials.red, materials.redDark, materials.tableTop, materials.tableEdge, materials.tableLeg,
    materials.tideOrange, materials.tideBlue, materials.boxBlue, materials.boxGreen, materials.boxWhite, materials.sheetWhite
  ].concat(materials.cloth, materials.magazine).forEach((material) => batches.set(material, []));

  const lights = addAcUnits(walls, cfg, materials, layout.acFront, layout.acBack);
  addLostAndFound(batches, materials, walls, cfg, layout.lostZ, plate);
  addBroom(scene, materials, cfg, layout.broomZ);
  addMagazineStand(batches, materials, scene, cfg, layout.standZ);
  layout.tables.forEach((t, i) => {
    const root = addFoldingTable(batches, materials, t[0], t[1]);
    addFoldedStack(batches, materials, root, i ? 0.35 : -0.4, 0, i ? [1, 7, 0] : [0, 2, 1, 7]);
  });
  addSmallCart(batches, materials, scene, layout.smallCart[0], layout.smallCart[1]);
  addCounterProps(batches, materials, scene, layout.counter);
  addNewspaper(scene, layout.paper);
  addPlatformMagazines(batches, materials, layout.mags);
  layout.cans.forEach((c) => addTrashCan(scene, materials, c));
  const coffee = addCoffee(scene, materials, layout.coffee);
  return {
    meshes: commit(scene, batches),
    // The red lights breathe slowly.
    tick: (t) => { coffee.tick(t); lights.forEach((m, i) => { m.opacity = 0.55 + 0.45 * Math.sin(t * 1.6 + i * 1.7) * Math.sin(t * 1.6 + i * 1.7); }); }
  };
}
