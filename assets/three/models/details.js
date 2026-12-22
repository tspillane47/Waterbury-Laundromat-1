import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  Matrix4,
  Quaternion,
  Vector3,
  Euler,
  DoubleSide,
  CircleGeometry
} from "../../vendor/three.min.js";
import { SCALE, cabinetHeight } from "../storeMath.js";
import { unitBox } from "./geos.js";
import { createInstances, flush } from "./instanceUtil.js";
import { addProps } from "./props.js";
import { addExtinguisher, addWetFloorSign, addExitSign, addCounterNotch } from "./safety.js";
import { addCounterExtras, addBillAcceptors } from "./counterExtras.js";
import { addBackWallDecor, addWallMurals } from "./wallArt.js";
import { createSurfTv } from "./tvSurf.js";
import { addSpiderPlant } from "./spiderPlant.js";

// Real store details taken from the owner's photos: black runner mats, the black
// bulkhead strips and posts on the islands, navy leather armchairs with a wooden
// side table, molded blue wall chairs, wall TV and fans, the hanging window plant,
// and the back wall (soap center, change machine, white office door, black door).
// Positions are diagram units like the rest of the plan. Anything not read off a
// photo is listed under "Needs owner check" in docs/3d-plan.md.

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

function piece(list, root, lx, ly, lz, w, h, d, tilt, yaw) {
  qa.setFromAxisAngle(AXIS_Y, yaw || 0);
  q.setFromEuler(eul.set(tilt || 0, 0, 0));
  qa.multiply(q);
  local.compose(vec.set(lx, ly, lz), qa, sv.set(w, h, d));
  list.push(root.clone().multiply(local));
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

function bounds(list) {
  return {
    x0: Math.min.apply(null, list.map((m) => m.x)),
    x1: Math.max.apply(null, list.map((m) => m.x + m.w)),
    z0: Math.min.apply(null, list.map((m) => m.y)),
    z1: Math.max.apply(null, list.map((m) => m.y + m.h))
  };
}

function runnerMats(machines, floor, extra) {
  const mats = [];
  const aisleMaxX = Math.min.apply(null, machines.filter((m) => m.row === "right-wall").map((m) => m.x)) - 6 - 74 - 4;
  const pick = (row, facing) => machines.filter((m) => m.row === row && m.facing === facing);
  const push = (x0, x1, z0, z1, clamp) => {
    if (clamp) x1 = Math.min(x1, aisleMaxX);
    if (x1 - x0 > 20 && z1 - z0 > 20) mats.push({ x0, x1, z0, z1 });
  };
  const frontIsland = pick("front-island", "front");
  const backIsland = pick("front-island", "back");
  const midFront = pick("middle-island", "front");
  const midBack = pick("middle-island", "back");
  const backWall = pick("back-wall", "front");
  if (frontIsland.length) {
    const b = bounds(frontIsland);
    push(b.x0 - 10, b.x1 + 10, b.z1 + 8, b.z1 + 8 + 78);
  }
  if (backIsland.length && midFront.length) {
    const a = bounds(backIsland);
    const c = bounds(midFront);
    push(Math.min(a.x0, c.x0) - 10, Math.max(a.x1, c.x1) + 10, c.z1 + 7, a.z0 - 7, true);
  }
  if (backWall.length && midBack.length) {
    const a = bounds(backWall);
    const c = bounds(midBack);
    push(Math.min(a.x0, c.x0) - 10, Math.max(a.x1, c.x1) + 10, a.z1 + 7, c.z0 - 7, true);
  }
  const wall = machines.filter((m) => m.row === "right-wall");
  const rearDryers = wall.filter((m) => m.type === "dryer" && m.stack && m.stack.indexOf("rear") === 0);
  const frontDryers = wall.filter((m) => m.type === "dryer" && m.stack && m.stack.indexOf("front") === 0);
  const washers = wall.filter((m) => m.type === "washer");
  [rearDryers, washers, frontDryers].forEach((group) => {
    if (!group.length) return;
    const b = bounds(group);
    push(b.x0 - 6 - 74, b.x0 - 6, Math.max(floor.y + 6, b.z0 - 8), Math.min(floor.y + floor.h - 6, b.z1 + 8));
  });
  (extra || []).forEach((m) => mats.push(m));
  return mats;
}

function addMats(batches, materials, list) {
  list.forEach((m) => {
    const cx = ((m.x0 + m.x1) / 2) * SCALE;
    const cz = ((m.z0 + m.z1) / 2) * SCALE;
    const w = (m.x1 - m.x0) * SCALE;
    const d = (m.z1 - m.z0) * SCALE;
    const root = rootAt(cx, cz, 0);
    piece(batches.get(materials.matEdge), root, 0, 0.0025, 0, w, 0.005, d);
    piece(batches.get(materials.matPad), root, 0, 0.0033, 0, w - 0.1, 0.0066, d - 0.1);
  });
}

function addIslandBlack(batches, materials, machines) {
  const black = batches.get(materials.black);
  const spots = { posts: [], bulkheads: [] };
  ["front-island", "middle-island"].forEach((row) => {
    const set = machines.filter((m) => m.row === row);
    if (!set.length) return;
    const b = bounds(set);
    const w = (b.x1 - b.x0) * SCALE + 0.1;
    const d = (b.z1 - b.z0) * SCALE + 0.1;
    // Black skirt under the whole island, a little wider than the machines.
    piece(black, rootAt(((b.x0 + b.x1) / 2) * SCALE, ((b.z0 + b.z1) / 2) * SCALE, 0), 0, 0.035, 0, w, 0.07, d);
    // Black bulkhead strip in the gap between the two back to back rows.
    const back = set.filter((m) => m.facing === "back");
    const front = set.filter((m) => m.facing === "front");
    if (!back.length || !front.length) return;
    const bb = bounds(back);
    const fb = bounds(front);
    const gap = fb.z0 - bb.z1;
    if (gap < 4) return;
    const top = Math.min(
      Math.min.apply(null, back.map(cabinetHeight)),
      Math.min.apply(null, front.map(cabinetHeight))
    ) + 0.035;
    piece(black, rootAt(((b.x0 + b.x1) / 2) * SCALE, ((bb.z1 + fb.z0) / 2) * SCALE, 0), 0, top / 2, 0, w - 0.1 - 0.04, top, gap * SCALE + 0.12);
    spots.bulkheads.push({ row, x: b.x0 * SCALE + 0.55, z: ((bb.z1 + fb.z0) / 2) * SCALE, top });
  });
  // Black pipe covers: a square post at the left end of each island, with a low
  // black casing wrapped around the end of the machines (photos of the front island).
  ["front-island", "middle-island"].forEach((row) => {
    const set = machines.filter((m) => m.row === row);
    if (!set.length) return;
    const b = bounds(set);
    const back = set.filter((m) => m.facing === "back");
    const front = set.filter((m) => m.facing === "front");
    const zMid = back.length && front.length ? (bounds(back).z1 + bounds(front).z0) / 2 : (b.z0 + b.z1) / 2;
    const top = Math.min.apply(null, set.map(cabinetHeight)) - 0.12;
    const depth = (b.z1 - b.z0) * SCALE;
    // Slim casing and post, as in the photos: the black ends are narrow.
    const edge = b.x0 * SCALE - 0.01;
    // Low casing only, so most of the washer side stays visible beside the post.
    piece(black, rootAt(edge - 0.045, ((b.z0 + b.z1) / 2) * SCALE, 0), 0, 0.16, 0, 0.09, 0.32, depth + 0.06);
    piece(black, rootAt(edge - 0.1, zMid * SCALE, 0), 0, 0.75, 0, 0.2, 1.5, 0.2);
    spots.posts.push({ row, x: edge - 0.1, z: zMid * SCALE, half: 0.1 });
  });
  return spots;
}

function addArmchairs(batches, materials, fixtures) {
  const leather = batches.get(materials.leather);
  const dark = batches.get(materials.black);
  const wood = batches.get(materials.tableWood);
  const chairs = fixtures.filter((item) => item.kind === "chair" && item.variant === "black");
  chairs.forEach((item, index) => {
    const cx = (item.x + item.w / 2) * SCALE;
    const cz = (item.y + item.h / 2) * SCALE;
    // Each chair turns a little toward the table between them.
    const yaw = index % 2 === 0 ? -0.2 : 0.2;
    const root = rootAt(cx, cz, yaw);
    piece(leather, root, 0, 0.27, 0.03, 0.66, 0.2, 0.74);
    piece(leather, root, 0, 0.44, -0.04, 0.64, 0.13, 0.62);
    piece(leather, root, -0.38, 0.45, 0.02, 0.15, 0.4, 0.78);
    piece(leather, root, 0.38, 0.45, 0.02, 0.15, 0.4, 0.78);
    piece(leather, root, -0.38, 0.67, -0.04, 0.17, 0.06, 0.64);
    piece(leather, root, 0.38, 0.67, -0.04, 0.17, 0.06, 0.64);
    piece(leather, root, 0, 0.7, 0.33, 0.78, 0.56, 0.15, 0.2);
    [[-0.36, -0.3], [0.36, -0.3], [-0.36, 0.32], [0.36, 0.32]].forEach((leg) => {
      piece(dark, root, leg[0], 0.085, leg[1], 0.04, 0.17, 0.04);
    });
  });
  const table = fixtures.find((item) => item.kind === "table");
  if (table) {
    const root = rootAt((table.x + table.w / 2) * SCALE, (table.y + table.h / 2) * SCALE, 0);
    piece(wood, root, 0, 0.47, 0, 0.58, 0.05, 0.48);
    [[-0.24, -0.19], [0.24, -0.19], [-0.24, 0.19], [0.24, 0.19]].forEach((leg) => {
      piece(wood, root, leg[0], 0.225, leg[1], 0.06, 0.45, 0.06);
    });
    piece(wood, root, 0, 0.14, 0, 0.46, 0.025, 0.34);
  }
}

// Four molded seats on one black beam: two seats, a small built-in platform, two
// seats. Seats sit against the left wall and face into the room.
function addWallChairs(batches, materials, fixtures, cfg) {
  const shell = batches.get(materials.shell);
  const light = batches.get(materials.shellLight);
  const dark = batches.get(materials.black);
  const chairs = fixtures.filter((item) => item.kind === "chair" && item.variant === "blue")
    .sort((a, b) => a.y - b.y);
  if (!chairs.length) return;
  const x = cfg.inner.minX + 0.3;
  const zs = chairs.map((item) => (item.y + item.h / 2) * SCALE);
  const mid = chairs.length > 3 ? (zs[1] + zs[2]) / 2 : null;
  zs.forEach((cz) => {
    // Local forward is -z, so a quarter turn makes the seat face into the room.
    const root = rootAt(x, cz, -Math.PI / 2);
    piece(shell, root, 0, 0.43, -0.02, 0.44, 0.04, 0.42, 0.03);
    piece(shell, root, -0.215, 0.46, -0.02, 0.03, 0.07, 0.4);
    piece(shell, root, 0.215, 0.46, -0.02, 0.03, 0.07, 0.4);
    piece(shell, root, 0, 0.41, 0.21, 0.4, 0.07, 0.05);
    piece(shell, root, 0, 0.62, 0.225, 0.44, 0.33, 0.035, 0.2);
    piece(shell, root, -0.2, 0.64, 0.205, 0.05, 0.3, 0.05, 0.18);
    piece(shell, root, 0.2, 0.64, 0.205, 0.05, 0.3, 0.05, 0.18);
    piece(shell, root, 0, 0.8, 0.2, 0.42, 0.04, 0.05, 0.24);
    piece(dark, root, 0, 0.37, -0.02, 0.2, 0.03, 0.26);
  });
  const z0 = zs[0] - 0.28;
  const z1 = zs[zs.length - 1] + 0.28;
  const beam = rootAt(x, (z0 + z1) / 2, -Math.PI / 2);
  piece(dark, beam, 0, 0.33, 0.03, z1 - z0, 0.05, 0.06);
  piece(dark, beam, 0, 0.33, -0.12, z1 - z0, 0.025, 0.03);
  // Platform between the middle seats: pale blue, with a raised lip and two grooves.
  if (mid !== null) {
    const root = rootAt(x, mid, -Math.PI / 2);
    piece(light, root, 0, 0.45, -0.02, 0.5, 0.04, 0.42);
    piece(light, root, 0, 0.48, -0.225, 0.5, 0.025, 0.025);
    piece(light, root, 0, 0.48, 0.185, 0.5, 0.025, 0.025);
    piece(light, root, -0.245, 0.48, -0.02, 0.025, 0.025, 0.4);
    piece(light, root, 0.245, 0.48, -0.02, 0.025, 0.025, 0.4);
    piece(light, root, 0, 0.5, 0.0, 0.46, 0.006, 0.01);
    piece(light, root, 0, 0.5, -0.12, 0.46, 0.006, 0.01);
    piece(dark, root, 0, 0.4, -0.02, 0.3, 0.03, 0.3);
  }
  // Legs under each seat group and the platform, splayed front and back, with feet.
  const stations = zs.map((cz, i) => cz).concat(mid !== null ? [mid] : []);
  stations.forEach((sz) => {
    const root = rootAt(x, sz, -Math.PI / 2);
    piece(dark, root, 0, 0.17, -0.17, 0.03, 0.4, 0.03, -0.12);
    piece(dark, root, 0, 0.17, 0.2, 0.03, 0.4, 0.03, 0.1);
    piece(dark, root, 0, 0.012, -0.0, 0.05, 0.024, 0.5);
  });
}

function addBackWall(scene, walls, cfg, materials, fixtures, tex) {
  const group = walls.back;
  const zWall = cfg.inner.minZ;
  const find = (id) => fixtures.find((item) => item.id === id);
  const box = (parent, material, x, y, z, w, h, d) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const soap = find("soap");
  if (soap) {
    const cx = (soap.x + soap.w / 2) * SCALE;
    const z = zWall + 0.2;
    box(scene, materials.cabinet, cx, 0.98, z, 0.98, 0.95, 0.34);
    const face = new Mesh(new PlaneGeometry(0.9, 0.88), tex.soap);
    face.position.set(cx, 0.98, z + 0.171);
    scene.add(face);
    box(scene, materials.black, cx, 0.5, z, 1.0, 0.06, 0.36);
  }

  const change = find("change");
  if (change) {
    const cx = (change.x + change.w / 2) * SCALE;
    const z = zWall + 0.1;
    box(scene, materials.frameGrey, cx, 1.02, z, 0.72, 0.98, 0.14);
    const face = new Mesh(new PlaneGeometry(0.6, 0.86), tex.change);
    face.position.set(cx, 1.02, z + 0.072);
    scene.add(face);
  }

  // Back door, black, left of the right wall dryer bank.
  const doorX = 830 * SCALE;
  box(group, materials.trimWhite, doorX, 0.58, zWall + 0.03, 0.74, 1.16, 0.05);
  box(group, materials.black, doorX, 0.57, zWall + 0.055, 0.62, 1.12, 0.03);
}

// Oscillating fan on a wall bracket: the blades spin and the head swings side to side.
function addFan(walls, cfg, materials, xUnits, phase) {
  const group = walls.back;
  const x = xUnits * SCALE;
  const z = cfg.inner.minZ;
  const post = new Mesh(new BoxGeometry(0.07, 0.42, 0.04), materials.black);
  post.position.set(x, 1.62 + 0.21, z + 0.03);
  group.add(post);
  const pivot = new Group();
  pivot.position.set(x, 2.1, z + 0.1);
  group.add(pivot);
  const collar = new Mesh(new CylinderGeometry(0.035, 0.035, 0.07, 10), materials.black);
  pivot.add(collar);
  const arm = new Mesh(new BoxGeometry(0.04, 0.04, 0.2), materials.black);
  arm.position.z = 0.1;
  pivot.add(arm);
  const head = new Group();
  head.position.z = 0.28;
  head.rotation.x = 0.16;
  pivot.add(head);
  const motor = new Mesh(new BoxGeometry(0.13, 0.13, 0.2), materials.black);
  head.add(motor);
  const hub = new Mesh(new SphereGeometry(0.05, 10, 8), materials.black);
  hub.position.z = 0.12;
  head.add(hub);
  const ring = new Mesh(new TorusGeometry(0.24, 0.012, 6, 28), materials.black);
  ring.position.z = 0.17;
  head.add(ring);
  const guardA = new Mesh(new BoxGeometry(0.48, 0.008, 0.008), materials.black);
  guardA.position.z = 0.18;
  head.add(guardA);
  const guardB = new Mesh(new BoxGeometry(0.008, 0.48, 0.008), materials.black);
  guardB.position.z = 0.18;
  head.add(guardB);
  const blades = new Group();
  blades.position.z = 0.14;
  head.add(blades);
  [0, 1, 2].forEach((i) => {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new Mesh(new BoxGeometry(0.085, 0.2, 0.006), materials.bladeGrey);
    blade.position.y = 0.13;
    blade.rotation.y = 0.35;
    arm.add(blade);
    blades.add(arm);
  });
  const disc = new Mesh(new CylinderGeometry(0.235, 0.235, 0.008, 24), materials.fanDisc);
  disc.rotation.x = Math.PI / 2;
  disc.position.z = 0.14;
  head.add(disc);
  return {
    tick(t) {
      pivot.rotation.y = Math.sin(t * 0.55 + phase) * 0.7;
      blades.rotation.z = -t * 13 + phase;
    }
  };
}

// TV up in the front right corner, above the dryers, angled toward the room.
function addCornerTv(scene, cfg, materials, machines) {
  const dryers = machines.filter((m) => m.type === "dryer");
  const edge = dryers.length ? Math.max.apply(null, dryers.map((m) => m.y + m.h)) : 1090;
  const wallX = cfg.inner.maxX;
  const x = wallX - 0.46;
  const z = (edge - 62) * SCALE;
  const cx = (cfg.inner.minX + cfg.inner.maxX) / 2;
  const cz = (cfg.inner.minZ + cfg.inner.maxZ) / 2;
  const yaw = Math.atan2(cx - x, cz - z);
  return createSurfTv(scene, materials.black, { x, y: 2.42, z, wallX: wallX - 0.015, yaw });
}

function loadTexture(url, onLoad) {
  const image = new Image();
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  image.onload = () => {
    map.needsUpdate = true;
    if (onLoad) onLoad();
  };
  image.src = url;
  return map;
}

function bubble(ctx, x, y, r) {
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.strokeStyle = "rgba(235,245,255,0.9)";
  ctx.fillStyle = "rgba(190,220,255,0.18)";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.66, Math.PI * 1.05, Math.PI * 1.7);
  ctx.stroke();
}

function bannerTexture(w, h) {
  return canvasMap(w, h, (ctx) => {
    ctx.fillStyle = "#1a6ec2";
    ctx.fillRect(0, 0, w, h);
    // Drawn as seen from inside, so the left edge is the street-left (high x) end.
    [[0.06, 0.62, 0.28], [0.1, 0.35, 0.16], [0.16, 0.7, 0.2], [0.03, 0.3, 0.1]].forEach((b) => bubble(ctx, b[0] * w, b[1] * h, b[2] * h * 0.5));
    [[0.76, 0.35, 0.5], [0.84, 0.6, 0.6], [0.92, 0.3, 0.42], [0.97, 0.72, 0.36], [0.69, 0.7, 0.3], [0.8, 0.15, 0.2], [0.9, 0.9, 0.26]].forEach((b) => bubble(ctx, b[0] * w, b[1] * h, b[2] * h * 0.5));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = "italic 700 " + Math.round(h * 0.62) + "px 'Snell Roundhand','Brush Script MT','Segoe Script',cursive";
    ctx.strokeStyle = "#78aef0";
    ctx.lineWidth = h * 0.11;
    ctx.strokeText("Waterbury", w * 0.33, h * 0.42);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("Waterbury", w * 0.33, h * 0.42);
    ctx.font = "italic 600 " + Math.round(h * 0.26) + "px 'Snell Roundhand','Brush Script MT','Segoe Script',cursive";
    ctx.strokeStyle = "#78aef0";
    ctx.lineWidth = h * 0.06;
    ctx.strokeText("laundromat", w * 0.36, h * 0.8);
    ctx.fillText("laundromat", w * 0.36, h * 0.8);
  });
}

function decalTexture(lines, width, height, font) {
  return canvasMap(width, height, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font;
    lines.forEach((line, i) => ctx.fillText(line, w / 2, (h * (i + 1)) / (lines.length + 1)));
  });
}

function neonTexture() {
  return canvasMap(1024, 400, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lines = [
      { text: "WATERBURY", x: w / 2, y: 104, font: "700 124px Arial, Helvetica, sans-serif" },
      { text: "laundromat", x: w / 2, y: 236, font: "italic 700 128px 'Snell Roundhand','Brush Script MT','Segoe Script',cursive" },
      { text: "Stay Fresh", x: w * 0.62, y: 340, font: "italic 600 64px 'Snell Roundhand','Brush Script MT','Segoe Script',cursive" }
    ];
    // Wide cool halo, then a tighter one, then the white tube itself.
    [[46, "rgba(110,190,255,0.95)"], [22, "rgba(170,225,255,0.95)"]].forEach((pass) => {
      ctx.shadowColor = pass[1];
      ctx.shadowBlur = pass[0];
      ctx.fillStyle = "#ffffff";
      lines.forEach((l) => { ctx.font = l.font; ctx.fillText(l.text, l.x, l.y); });
    });
    ctx.shadowColor = "rgba(255,255,255,1)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    lines.forEach((l) => {
      ctx.font = l.font;
      ctx.strokeText(l.text, l.x, l.y);
      ctx.fillText(l.text, l.x, l.y);
    });
  });
}

function haloTexture() {
  return canvasMap(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(235,248,255,0.95)");
    g.addColorStop(0.3, "rgba(150,205,255,0.5)");
    g.addColorStop(0.65, "rgba(100,170,255,0.16)");
    g.addColorStop(1, "rgba(90,160,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function addFrontArt(scene, walls, cfg, materials, tex) {
  const group = walls.front;
  const zIn = cfg.inner.maxZ;
  const windows = cfg.windows;
  if (!windows) return { tick() {} };
  const span = windows.x1 - windows.x0;
  const midX = (windows.x0 + windows.x1) / 2;
  // Painted banner above the windows. The plane faces the room, so turn it around.
  const bannerH = cfg.frontHeight - cfg.glassTop - 0.04;
  const banner = new Mesh(new PlaneGeometry(span, bannerH), tex.banner);
  banner.rotation.y = Math.PI;
  banner.position.set(midX, cfg.glassTop + bannerH / 2, zIn - 0.004);
  group.add(banner);

  const panes = cfg.panes;
  const glassZ = zIn + (cfg.thickness || 0.18) / 2;
  const glassMid = (cfg.sill + cfg.glassTop) / 2;
  // Blue LED strips around each window.
  panes.forEach((pane) => {
    const w = pane.x1 - pane.x0;
    const h = cfg.glassTop - cfg.sill;
    const z = glassZ - 0.045;
    [[(pane.x0 + pane.x1) / 2, cfg.sill + 0.03, w, 0.025], [(pane.x0 + pane.x1) / 2, cfg.glassTop - 0.03, w, 0.025]].forEach((bar) => {
      const m = new Mesh(new BoxGeometry(bar[2], bar[3], 0.02), materials.led);
      m.position.set(bar[0], bar[1], z);
      group.add(m);
    });
    [pane.x0 + 0.03, pane.x1 - 0.03].forEach((x) => {
      const m = new Mesh(new BoxGeometry(0.025, h - 0.06, 0.02), materials.led);
      m.position.set(x, glassMid, z);
      group.add(m);
    });
  });

  // Window lettering, painted on the glass. It reads backwards from inside.
  const small = panes[panes.length - 1];
  const middle = panes[1];
  const mark = (pane, texture, w, h, y) => {
    const m = new Mesh(new PlaneGeometry(w, h), texture);
    m.position.set((pane.x0 + pane.x1) / 2, y, glassZ - 0.02);
    group.add(m);
  };
  mark(small, tex.selfServe, 1.5, 0.5, glassMid + 0.28);
  mark(middle, tex.washDry, 1.6, 0.6, glassMid + 0.28);

  // Neon sign hanging in the big window on two chains.
  const big = panes[0];
  const sx = (big.x0 + big.x1) / 2 + 0.2;
  const sy = glassMid - 0.1;
  const sz = zIn - 0.28;
  const plate = new Mesh(new PlaneGeometry(1.7, 0.66), materials.acrylic);
  plate.position.set(sx, sy, sz);
  group.add(plate);
  const neon = new Mesh(new PlaneGeometry(1.64, 0.64), tex.neon);
  neon.position.set(sx, sy, sz - 0.004);
  group.add(neon);
  // White tube light spilling a cool hue behind the sign, and onto the floor inside.
  const halo = new Mesh(new PlaneGeometry(3.4, 1.8), tex.halo);
  halo.position.set(sx, sy, sz + 0.03);
  group.add(halo);
  const wash = new Mesh(new PlaneGeometry(3.4, 2.3), tex.halo.clone());
  wash.material.opacity = 0.34;
  wash.rotation.x = -Math.PI / 2;
  wash.position.set(sx, 0.009, zIn - 1.0);
  scene.add(wash);
  const glowing = [tex.halo, wash.material];
  const apex = [sx, cfg.glassTop - 0.03, sz];
  [-0.82, 0.82].forEach((dx) => {
    const from = [sx + dx, sy + 0.33, sz];
    const dxx = apex[0] - from[0];
    const dyy = apex[1] - from[1];
    const len = Math.hypot(dxx, dyy);
    const chain = new Mesh(new BoxGeometry(0.012, len, 0.012), materials.chrome);
    chain.position.set((apex[0] + from[0]) / 2, (apex[1] + from[1]) / 2, sz);
    chain.rotation.z = Math.atan2(dxx, dyy) * -1;
    group.add(chain);
  });
  const base = [0.9, 0.34];
  return {
    // The tube breathes a little.
    tick(t) {
      const k = 0.5 + 0.5 * Math.sin(t * 1.4);
      glowing[0].opacity = base[0] * (0.82 + 0.18 * k);
      glowing[1].opacity = base[1] * (0.82 + 0.18 * k);
    }
  };
}

function addWallLogo(walls, cfg, fixtures, tex) {
  const chairs = fixtures.filter((item) => item.kind === "chair" && item.variant === "blue");
  if (!chairs.length) return;
  const zc = ((Math.min.apply(null, chairs.map((c) => c.y)) + Math.max.apply(null, chairs.map((c) => c.y + c.h))) / 2) * SCALE;
  const logo = new Mesh(new PlaneGeometry(1.08, 1.08 * 287 / 512), tex.logo);
  logo.rotation.y = Math.PI / 2;
  logo.position.set(cfg.inner.minX + 0.004, 1.62, zc);
  walls.left.add(logo);
}

// Overhead light without showing any fixtures: soft elongated pools of light on the
// floor where ceiling strips would sit, and a little shade along the walls so the
// room reads as deep. Flat decals only, so it is cheap on every quality tier.
function addOverheadLight(scene, cfg, quality) {
  const inner = cfg.inner;
  const w = inner.maxX - inner.minX;
  const d = inner.maxZ - inner.minZ;
  const glow = canvasMap(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(255,244,222,1)");
    g.addColorStop(0.55, "rgba(255,244,222,0.45)");
    g.addColorStop(1, "rgba(255,244,222,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const poolMat = new MeshBasicMaterial({
    map: glow, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false
  });
  const cols = quality === "low" ? [0.25, 0.75] : [0.14, 0.38, 0.62, 0.86];
  const rows = quality === "low" ? [0.3, 0.7] : [0.14, 0.38, 0.62, 0.86];
  const geo = new CircleGeometry(1, 20);
  const count = cols.length * rows.length;
  const mesh = createInstances(geo, poolMat, count);
  mesh.renderOrder = 0;
  const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  let i = 0;
  cols.forEach((cx) => {
    rows.forEach((cz) => {
      local.compose(vec.set(inner.minX + w * cx, 0.0072, inner.minZ + d * cz), flat, sv.set(w * 0.1, d * 0.1, 1));
      mesh.setMatrixAt(i++, local);
    });
  });
  flush(mesh);
  scene.add(mesh);

  const shade = canvasMap(8, 64, (ctx, cw, ch) => {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, "rgba(0,0,0,0.42)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  });
  const shadeMat = new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false });
  const depth = 1.4;
  [
    [(inner.minX + inner.maxX) / 2, inner.minZ + depth / 2, w, 0],
    [(inner.minX + inner.maxX) / 2, inner.maxZ - depth / 2, w, Math.PI],
    [inner.minX + depth / 2, (inner.minZ + inner.maxZ) / 2, d, Math.PI / 2],
    [inner.maxX - depth / 2, (inner.minZ + inner.maxZ) / 2, d, -Math.PI / 2]
  ].forEach((edge) => {
    const m = new Mesh(new PlaneGeometry(edge[2], depth), shadeMat);
    m.rotation.set(-Math.PI / 2, 0, edge[3]);
    m.position.set(edge[0], 0.0071, edge[1]);
    scene.add(m);
  });
}

// Where the loose props go, in diagram units. The tables sit at the right ends of
// the two washer islands, long side facing the dryers.
function counterSpot(fixtures) {
  const c = fixtures.find((item) => item.kind === "counter");
  if (!c) return { x: 224, z0: 218 };
  return { x: c.x + c.shortW - c.longW / 2, z0: c.y + 64 };
}

// The coffee and a folded newspaper sit on the wooden table between the armchairs.
function tableSpots(fixtures) {
  const t = fixtures.find((item) => item.kind === "table");
  const cx = t ? (t.x + t.w / 2) * SCALE : 4.97;
  const cz = t ? (t.y + t.h / 2) * SCALE : 10.4;
  return { coffee: [cx - 0.14, 0.495, cz + 0.01], paper: [cx + 0.13, 0.495, cz - 0.01] };
}

// Magazines on the pale platform between the middle two wall seats.
function platformSpot(fixtures, cfg) {
  const chairs = fixtures.filter((item) => item.kind === "chair" && item.variant === "blue").sort((a, b) => a.y - b.y);
  const mid = chairs.length > 3 ? ((chairs[1].y + chairs[1].h / 2) + (chairs[2].y + chairs[2].h / 2)) / 2 : 900;
  return [cfg.inner.minX + 0.32, 0.503, mid * SCALE];
}

// Small black trash cans: one beside the armchair nearest the door, one at the far
// end of the blue wall seats.
function canSpots(fixtures, cfg) {
  const arm = fixtures.filter((item) => item.kind === "chair" && item.variant === "black").sort((a, b) => a.x - b.x);
  const blue = fixtures.filter((item) => item.kind === "chair" && item.variant === "blue");
  const top = blue.length ? Math.min.apply(null, blue.map((c) => c.y)) : 730;
  const out = [];
  if (arm.length) out.push([(arm[0].x - 30) * SCALE, (arm[0].y + arm[0].h / 2) * SCALE]);
  out.push([cfg.inner.minX + 0.24, (top - 6) * SCALE]);
  return out;
}

function propLayout(machines, fixtures, cfg) {
  const islandEnd = (row) => {
    const list = machines.filter((m) => m.row === row);
    if (!list.length) return null;
    return {
      x: Math.max.apply(null, list.map((m) => m.x + m.w)),
      z: (Math.min.apply(null, list.map((m) => m.y)) + Math.max.apply(null, list.map((m) => m.y + m.h))) / 2
    };
  };
  const tables = [];
  ["middle-island", "front-island"].forEach((row) => {
    const end = islandEnd(row);
    if (end) tables.push([end.x + 52, end.z]);
  });
  const chairs = fixtures.filter((item) => item.kind === "chair" && item.variant === "blue");
  const top = chairs.length ? Math.min.apply(null, chairs.map((c) => c.y)) : 730;
  const bottom = chairs.length ? Math.max.apply(null, chairs.map((c) => c.y + c.h)) : 1010;
  return {
    acFront: bottom + 30,
    acBack: top - 120,
    lostZ: top - 140,
    broomZ: top - 54,
    standZ: bottom + 34,
    tables,
    counter: counterSpot(fixtures),
    coffee: tableSpots(fixtures).coffee,
    paper: tableSpots(fixtures).paper,
    mags: platformSpot(fixtures, cfg),
    cans: canSpots(fixtures, cfg),
    smallCart: [cfg.inner.minX / SCALE + 24, bottom + 76]
  };
}

export function addStoreDetails(scene, options) {
  const cfg = options.room.config;
  const walls = options.room.walls;
  const machines = options.machines;
  const fixtures = options.fixtures;
  const floor = window.FLOOR.floor;
  const materials = {
    matEdge: std(0x15171a, 0.96, 0, 0.02),
    matPad: std(0x2c2f33, 0.96, 0, 0.02),
    black: std(0x15171a, 0.6, 0.1, 0.2),
    leather: std(0x1b2947, 0.4, 0.04, 0.55),
    tableWood: std(0x7a5233, 0.7, 0.02, 0.1),
    paper: std(0xe3d3d0, 0.8, 0, 0.1),
    shell: std(0x2f7fd0, 0.4, 0.02, 0.4),
    shellLight: std(0x66b4ec, 0.45, 0.02, 0.35),
    cabinet: std(0xeeeeea, 0.45, 0.04, 0.2),
    frameGrey: std(0x8f989f, 0.4, 0.6, 0.5),
    trimWhite: std(0xf4f1ea, 0.5, 0.02, 0.1),
    doorWhite: std(0xfbfaf6, 0.5, 0.02, 0.1),
    chrome: std(0xdfe6ea, 0.2, 1, 0.9),
    wallBlue: std(0x1a6ec2, 0.84, 0, 0.06),
    pot: std(0xa0552f, 0.8, 0, 0.1),
    leaf: std(0x3f8a3c, 0.75, 0, 0.1),
    led: new MeshBasicMaterial({ color: 0x6fdcff, toneMapped: false }),
    acrylic: new MeshBasicMaterial({ color: 0xcfe6f4, transparent: true, opacity: 0.12, depthWrite: false, side: DoubleSide }),
    bladeGrey: std(0x3b4047, 0.5, 0.2, 0.2),
    fanDisc: new MeshBasicMaterial({ color: 0x59606a, transparent: true, opacity: 0.28, depthWrite: false })
  };
  const glassText = (map) => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, opacity: 0.92 });
  const tex = {
    banner: new MeshStandardMaterial({ roughness: 0.84, map: bannerTexture(2048, 162) }),
    selfServe: glassText(decalTexture(["SELF-SERVE", "LAUNDROMAT"], 512, 170, "700 64px Arial, Helvetica, sans-serif")),
    washDry: glassText(decalTexture(["WASH, DRY", "& FOLD SERVICE"], 512, 190, "700 64px Arial, Helvetica, sans-serif")),
    halo: new MeshBasicMaterial({ map: haloTexture(), transparent: true, depthWrite: false, toneMapped: false, blending: 2, side: DoubleSide, opacity: 0.9 }),
    neon: new MeshBasicMaterial({ map: neonTexture(), transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide }),
    logo: new MeshStandardMaterial({ roughness: 0.84, map: loadTexture(new URL("../art/wall-logo.jpg", import.meta.url).href, options.onAsset) }),
    soap: new MeshStandardMaterial({
      roughness: 0.5,
      map: canvasMap(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#f2f2ee";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#1a6ec2";
        ctx.fillRect(0, 0, w, 40);
        ctx.fillStyle = "#fff";
        ctx.font = "700 26px Arial, Helvetica, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SOAP CENTER", w / 2, 29);
        const colors = ["#e45a4a", "#3d8fe0", "#f2c14e", "#5db26a", "#9a6fd0", "#ffffff"];
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 5; c++) {
            ctx.fillStyle = colors[(r * 2 + c) % colors.length];
            ctx.fillRect(14 + c * 46, 56 + r * 34, 36, 24);
          }
        }
        ctx.fillStyle = "#cfd4d8";
        ctx.fillRect(10, 200, w - 20, 40);
        for (let c = 0; c < 8; c++) {
          ctx.fillStyle = colors[c % colors.length];
          ctx.fillRect(16 + c * 29, 208, 22, 24);
        }
      })
    }),
    change: new MeshStandardMaterial({
      roughness: 0.5,
      map: canvasMap(192, 280, (ctx, w, h) => {
        ctx.fillStyle = "#17407a";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#9ec4ec";
        ctx.beginPath();
        ctx.arc(w / 2, 100, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#17407a";
        ctx.font = "700 74px Arial, Helvetica, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("$", w / 2, 128);
        ctx.fillStyle = "#fff";
        ctx.font = "700 36px Arial, Helvetica, sans-serif";
        ctx.fillText("CHANGE", w / 2, 220);
      })
    })
  };

  const batches = new Map();
  [
    materials.matEdge, materials.matPad, materials.black, materials.leather,
    materials.tableWood, materials.paper, materials.shell, materials.shellLight
  ].forEach((material) => batches.set(material, []));

  // Machine rows, then the extra mats at doors and at the wall chairs.
  const extra = [];
  const entrance = fixtures.find((item) => item.id === "entrance");
  if (entrance) extra.push({ x0: entrance.x - 8, x1: entrance.x + entrance.w + 8, z0: floor.y + floor.h - 78, z1: floor.y + floor.h - 12 });
  const office = fixtures.find((item) => item.id === "office");
  if (office) extra.push({ x0: office.x + 6, x1: office.x + office.w - 6, z0: office.y + office.h + 8, z1: office.y + office.h + 70 });
  const wallChairs = fixtures.filter((item) => item.kind === "chair" && item.variant === "blue");
  if (wallChairs.length) {
    const b = bounds(wallChairs);
    extra.push({ x0: b.x1 + 6, x1: b.x1 + 86, z0: b.z0 - 4, z1: b.z1 + 4 });
  }
  addMats(batches, materials, runnerMats(machines, floor, extra));
  const islandSpots = addIslandBlack(batches, materials, machines);
  addArmchairs(batches, materials, fixtures);
  addWallChairs(batches, materials, fixtures, cfg);
  const made = commit(scene, batches);

  addOverheadLight(scene, cfg, options.quality);
  addBackWall(scene, walls, cfg, materials, fixtures, tex);
  addBackWallDecor(walls.back, cfg, fixtures);
  addWallMurals(walls, cfg);
  addCounterNotch(scene, fixtures, cfg);
  addCounterExtras(scene, fixtures);
  const bills = addBillAcceptors(scene, cfg, fixtures);
  islandSpots.posts.forEach((post) => addExtinguisher(scene, { x: post.x, y: 1.0, z: post.z + post.half + 0.05, yaw: 0 }));
  const bulk = islandSpots.bulkheads.find((item) => item.row === "middle-island") || islandSpots.bulkheads[0];
  if (bulk) addWetFloorSign(scene, { x: bulk.x, y: bulk.top, z: bulk.z, yaw: 0.35 });
  const exit = addExitSign(walls.front, cfg);
  const fans = [addFan(walls, cfg, materials, 108, 0), addFan(walls, cfg, materials, 770, 2.1)];
  const tv = addCornerTv(scene, cfg, materials, machines);
  const paneSmall = cfg.panes[cfg.panes.length - 1];
  // Scene root, not the front wall group, so the plant keeps its size when that wall drops.
  addSpiderPlant(scene, {
    x: (paneSmall.x0 + paneSmall.x1) / 2,
    z: cfg.inner.maxZ - 0.2,
    baseY: 0.9,
    top: cfg.frontHeight - 0.02
  });
  const neon = addFrontArt(scene, walls, cfg, materials, tex);
  addWallLogo(walls, cfg, fixtures, tex);
  const props = addProps(scene, { room: options.room, layout: propLayout(machines, fixtures, cfg) });

  return {
    meshes: made.concat(props.meshes),
    tick(t) {
      fans.forEach((fan) => fan.tick(t));
      tv.tick(t);
      neon.tick(t);
      exit.tick(t);
      bills.tick(t);
      props.tick(t);
    }
  };
}
