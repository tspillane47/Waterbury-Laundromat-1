import {
  Group,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  CylinderGeometry,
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
// carts with a hanging pole. Positions are diagram units like the rest of the plan.

const q = new Quaternion();
const qa = new Quaternion();
const eul = new Euler();
const vec = new Vector3();
const one = new Vector3(1, 1, 1);
const sv = new Vector3();
const local = new Matrix4();
const AXIS_Y = new Vector3(0, 1, 0);

function rootAt(x, z, yaw) {
  const m = new Matrix4();
  m.compose(vec.set(x, 0, z), q.setFromAxisAngle(AXIS_Y, yaw || 0), one);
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

// A wall air conditioner. Faces +x when placed on the left wall.
function addAirConditioner(parent, materials, x, y, z, w, h, depth, slats) {
  const group = new Group();
  group.position.set(x, y, z);
  const part = (material, lx, ly, lz, bw, bh, bd) => {
    const mesh = new Mesh(new BoxGeometry(bd, bh, bw), material);
    mesh.position.set(lx, ly, lz);
    group.add(mesh);
    return mesh;
  };
  // Local x is out of the wall, z runs along it.
  part(materials.acFrame, 0.012, 0, 0, w + 0.14, h + 0.12, 0.03);
  part(materials.acBody, depth / 2 + 0.02, 0, 0, w, h, depth);
  part(materials.acBody, depth + 0.03, 0, 0, w * 0.96, h * 0.96, 0.03);
  for (let i = 0; i < slats; i++) {
    part(materials.acDark, depth + 0.052, h * 0.34 - i * (h * 0.52 / slats), -w * 0.12, w * 0.58, 0.012, 0.012);
  }
  part(materials.acDark, depth + 0.052, 0, w * 0.34, 0.1, h * 0.62, 0.012);
  part(materials.acFrame, depth + 0.054, -h * 0.34, 0, w * 0.9, 0.05, 0.01);
  parent.add(group);
}

function addAcUnits(walls, cfg, materials, zFront, zBack) {
  const x = cfg.inner.minX;
  addAirConditioner(walls.left, materials, x, 0.86, zFront * SCALE, 0.7, 0.4, 0.34, 7);
  addAirConditioner(walls.left, materials, x, 0.84, zBack * SCALE, 0.56, 0.44, 0.26, 6);
  // Power cord from the back unit down to an outlet, and a small dome camera.
  const cord = new Mesh(new BoxGeometry(0.012, 0.4, 0.012), materials.acFrame);
  cord.position.set(x + 0.012, 0.44, zBack * SCALE + 0.3);
  walls.left.add(cord);
  const dome = new Mesh(new SphereGeometry(0.06, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), materials.acFrame);
  dome.rotation.z = -Math.PI / 2;
  dome.position.set(x + 0.04, 1.02, (zFront - 120) * SCALE);
  walls.left.add(dome);
  const base = new Mesh(new CylinderGeometry(0.07, 0.07, 0.025, 14), materials.acFrame);
  base.rotation.z = Math.PI / 2;
  base.position.set(x + 0.014, 1.02, (zFront - 120) * SCALE);
  walls.left.add(base);
  const eye = new Mesh(new SphereGeometry(0.02, 8, 6), materials.black);
  eye.position.set(x + 0.075, 1.02, (zFront - 120) * SCALE);
  walls.left.add(eye);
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
  sign.position.set(wall + 0.012, 0.62, z);
  walls.left.add(sign);
  const rim = new Mesh(new BoxGeometry(0.014, 0.17, 0.68), materials.black);
  rim.position.set(wall + 0.006, 0.62, z);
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

function addMagazineStand(batches, materials, scene, cfg, zUnits) {
  const wall = cfg.inner.minX;
  const red = batches.get(materials.red);
  const redDark = batches.get(materials.redDark);
  const z = zUnits * SCALE;
  const root = rootAt(wall + 0.2, z, 0);
  // Local x points out of the wall, z runs along it.
  piece(red, root, -0.15, 0.62, 0, 0.03, 1.24, 0.62);
  piece(red, root, 0, 0.62, -0.31, 0.34, 1.24, 0.03);
  piece(red, root, 0, 0.62, 0.31, 0.34, 1.24, 0.03);
  piece(redDark, root, 0, 0.03, 0, 0.34, 0.06, 0.62);
  const tiers = [0.2, 0.55, 0.9];
  tiers.forEach((y, tier) => {
    piece(red, root, 0.02, y, 0, 0.3, 0.025, 0.6, 0, 0);
    // Slanted face board that holds the papers up.
    piece(redDark, root, 0.17, y + 0.03, 0, 0.02, 0.07, 0.6);
    for (let i = 0; i < 6; i++) {
      const color = materials.magazine[(i + tier * 2) % materials.magazine.length];
      const list = batches.get(color);
      const tilt = 0.12 + rand(i + tier * 7) * 0.05;
      piece(list, root, -0.02, y + 0.14, -0.26 + i * 0.104, 0.012, 0.22, 0.09, 0, 0);
      if (tilt > 0) piece(list, root, 0.03, y + 0.13, -0.26 + i * 0.104, 0.008, 0.2, 0.085);
    }
  });
  piece(redDark, root, 0, 1.26, 0, 0.36, 0.03, 0.66);
  const head = new Mesh(new PlaneGeometry(0.6, 0.16), materials.sevenDays);
  head.rotation.y = Math.PI / 2;
  head.position.set(wall + 0.2 + 0.184, 1.0 + 0.4, z);
  scene.add(head);
  const backing = new Mesh(new BoxGeometry(0.02, 0.18, 0.62), materials.black);
  backing.position.set(wall + 0.2 + 0.172, 1.4, z);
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

// Rolling garment cart: wire basket, four casters, and a hanging pole with clothes.
function addCart(batches, materials, scene, xUnits, zUnits, yaw, seed, loaded) {
  const steel = batches.get(materials.steel);
  const wire = batches.get(materials.wire);
  const root = rootAt(xUnits * SCALE, zUnits * SCALE, yaw);
  const L = 0.76;
  const W = 0.5;
  // Base frame and floor of the basket.
  piece(steel, root, 0, 0.13, W / 2 - 0.02, L, 0.025, 0.025);
  piece(steel, root, 0, 0.13, -W / 2 + 0.02, L, 0.025, 0.025);
  piece(steel, root, L / 2 - 0.02, 0.13, 0, 0.025, 0.025, W);
  piece(steel, root, -L / 2 + 0.02, 0.13, 0, 0.025, 0.025, W);
  piece(wire, root, 0, 0.145, 0, L - 0.05, 0.012, W - 0.05);
  // Basket rails and a grid of wire sides.
  [0.3, 0.5].forEach((y) => {
    piece(steel, root, 0, y, W / 2 - 0.02, L, 0.02, 0.02);
    piece(steel, root, 0, y, -W / 2 + 0.02, L, 0.02, 0.02);
    piece(steel, root, L / 2 - 0.02, y, 0, 0.02, 0.02, W);
    piece(steel, root, -L / 2 + 0.02, y, 0, 0.02, 0.02, W);
  });
  for (let i = 0; i < 8; i++) {
    const lx = -L / 2 + 0.04 + i * ((L - 0.08) / 7);
    piece(wire, root, lx, 0.32, W / 2 - 0.02, 0.008, 0.36, 0.008);
    piece(wire, root, lx, 0.32, -W / 2 + 0.02, 0.008, 0.36, 0.008);
  }
  for (let i = 0; i < 5; i++) {
    const lz = -W / 2 + 0.04 + i * ((W - 0.08) / 4);
    piece(wire, root, L / 2 - 0.02, 0.32, lz, 0.008, 0.36, 0.008);
    piece(wire, root, -L / 2 + 0.02, 0.32, lz, 0.008, 0.36, 0.008);
  }
  // Four uprights to the pole, joined by an end rail at each side.
  const top = 1.52;
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
    piece(steel, root, c[0] * (L / 2 - 0.02), (top + 0.13) / 2, c[1] * (W / 2 - 0.02), 0.022, top - 0.13, 0.022);
  });
  [-1, 1].forEach((side) => {
    piece(steel, root, side * (L / 2 - 0.02), top, 0, 0.022, 0.022, W);
    piece(steel, root, side * (L / 2 - 0.02), 0.95, 0, 0.018, 0.018, W);
  });
  // The hanging pole itself, a little proud of the end rails.
  piece(steel, root, 0, top + 0.012, 0, L + 0.06, 0.026, 0.026);
  [-1, 1].forEach((side) => piece(batches.get(materials.black), root, side * (L / 2 + 0.035), top + 0.012, 0, 0.03, 0.04, 0.04));
  // Push handle at one end.
  piece(steel, root, -L / 2 - 0.06, 0.92, 0, 0.022, 0.022, W - 0.1);
  piece(steel, root, -L / 2 - 0.03, 0.8, W / 2 - 0.1, 0.07, 0.022, 0.022);
  piece(steel, root, -L / 2 - 0.03, 0.8, -W / 2 + 0.1, 0.07, 0.022, 0.022);

  // Laundry in the basket.
  if (loaded) {
    for (let i = 0; i < 7; i++) {
      const list = batches.get(materials.cloth[Math.floor(rand(seed + i) * materials.cloth.length)]);
      piece(
        list, root,
        -L / 2 + 0.1 + rand(seed + i * 3) * (L - 0.2),
        0.3 + rand(seed + i * 5) * 0.12,
        (rand(seed + i * 7) - 0.5) * (W - 0.14),
        0.2 + rand(seed + i) * 0.12, 0.1, 0.2 + rand(seed + i * 11) * 0.1,
        (rand(seed + i * 13) - 0.5) * 0.5, rand(seed + i * 17) * 3
      );
    }
    // Hung garments, each on a little hanger.
    const count = 7;
    for (let i = 0; i < count; i++) {
      const lx = -L / 2 + 0.1 + i * ((L - 0.2) / (count - 1));
      const list = batches.get(materials.cloth[Math.floor(rand(seed + i * 19) * materials.cloth.length)]);
      const drop = 0.4 + rand(seed + i * 23) * 0.16;
      piece(list, root, lx, top - 0.05 - drop / 2, (rand(seed + i * 29) - 0.5) * 0.05, 0.035, drop, 0.34 + rand(seed + i) * 0.06);
      piece(steel, root, lx, top - 0.022, 0, 0.008, 0.04, 0.008);
      piece(steel, root, lx, top - 0.05, 0, 0.008, 0.008, 0.3);
    }
  } else {
    // An empty cart still has a few hangers on the pole.
    for (let i = 0; i < 3; i++) {
      const lx = -0.2 + i * 0.12;
      piece(steel, root, lx, top - 0.022, 0, 0.008, 0.04, 0.008);
      piece(steel, root, lx, top - 0.05, 0, 0.008, 0.008, 0.3);
    }
  }

  // Casters.
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
    const lx = c[0] * (L / 2 - 0.05);
    const lz = c[1] * (W / 2 - 0.03);
    const wheel = new Mesh(wheelGeo, materials.wheel);
    const spot = new Vector3(lx, 0.05, lz).applyMatrix4(root);
    wheel.position.copy(spot);
    wheel.rotation.y = yaw;
    scene.add(wheel);
    piece(batches.get(materials.black), root, lx, 0.1, lz, 0.05, 0.05, 0.05);
  });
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

// layout: { acFront, acBack, lostZ, broomZ, standZ, tables:[[x,z],...], carts:[[x,z,yaw,loaded],...] }
export function addProps(scene, options) {
  const cfg = options.room.config;
  const walls = options.room.walls;
  const layout = options.layout;
  const materials = makeMaterials();
  materials.sevenDays = textPlate(512, 128, "#16181b", "#ffffff", "SEVEN DAYS", "700 78px Arial, Helvetica, sans-serif");
  const plate = textPlate(512, 116, "#17191c", "#f2f2ee", "LOST & FOUND", "700 60px Arial, Helvetica, sans-serif");

  const batches = new Map();
  [
    materials.black, materials.steel, materials.wire, materials.tote, materials.toteLid, materials.blueBin,
    materials.red, materials.redDark, materials.tableTop, materials.tableEdge, materials.tableLeg
  ].concat(materials.cloth, materials.magazine).forEach((material) => batches.set(material, []));

  addAcUnits(walls, cfg, materials, layout.acFront, layout.acBack);
  addLostAndFound(batches, materials, walls, cfg, layout.lostZ, plate);
  addBroom(scene, materials, cfg, layout.broomZ);
  addMagazineStand(batches, materials, scene, cfg, layout.standZ);
  layout.tables.forEach((t, i) => {
    const root = addFoldingTable(batches, materials, t[0], t[1]);
    addFoldedStack(batches, materials, root, i ? 0.35 : -0.4, 0, i ? [1, 7, 0] : [0, 2, 1, 7]);
  });
  layout.carts.forEach((c, i) => addCart(batches, materials, scene, c[0], c[1], c[2], 10 + i * 31, c[3]));
  return commit(scene, batches);
}
