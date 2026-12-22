import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  PlaneGeometry,
  BoxGeometry,
  CanvasTexture,
  SRGBColorSpace,
  RepeatWrapping,
  DoubleSide,
  Quaternion,
  Vector3
} from "../vendor/three.min.js";
import { SCALE, COUNTER_NOTCH } from "./storeMath.js";
import { layoutFrontShift } from "./layoutShift.js";
import { unitBox, unitCircle } from "./models/geos.js";
import { createInstances, setInstance, flush } from "./models/instanceUtil.js";

const identity = new Quaternion();
const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const pos = new Vector3();
const scl = new Vector3();

// Heights are a low cutaway, not a measured ceiling. The footprint comes from window.FLOOR.
const SIDE_HEIGHT = 2.4;
const WAINSCOT = 1.1;
const TRIM = 0.04;
const FRONT_HEIGHT = 2.4;
const SILL = 0.4;
const GLASS_TOP = 1.75;
// Window layout read off the owner's photo, as fractions of the storefront width,
// from the low x end: big window, thin mullion, middle window, wide pier, small window.
const PANE_FRACTIONS = [[0, 0.3947], [0.4079, 0.6684], [0.7434, 1]];

export function roomConfig() {
  const src = window.FLOOR;
  const fixtures = window.FIXTURES || [];
  const room = src.room;
  const floor = src.floor;
  const windows = fixtures.find((item) => item.id === "storefront");
  const door = fixtures.find((item) => item.id === "entrance");
  const shift = layoutFrontShift() * SCALE;
  const outer = {
    minX: room.x * SCALE,
    minZ: room.y * SCALE + shift,
    maxX: (room.x + room.w) * SCALE,
    maxZ: (room.y + room.h) * SCALE
  };
  const inner = {
    minX: floor.x * SCALE,
    minZ: floor.y * SCALE + shift,
    maxX: (floor.x + floor.w) * SCALE,
    maxZ: (floor.y + floor.h) * SCALE
  };
  return {
    outer,
    inner,
    thickness: inner.minX - outer.minX,
    sideHeight: SIDE_HEIGHT,
    wainscot: WAINSCOT,
    trim: TRIM,
    frontHeight: FRONT_HEIGHT,
    sill: SILL,
    glassTop: GLASS_TOP,
    windows: windows ? {
      x0: windows.x * SCALE,
      x1: (windows.x + windows.w) * SCALE,
      z: windows.y * SCALE,
      depth: windows.h * SCALE
    } : null,
    panes: windows ? PANE_FRACTIONS.map((f) => ({
      x0: windows.x * SCALE + f[0] * windows.w * SCALE,
      x1: windows.x * SCALE + f[1] * windows.w * SCALE
    })) : [],
    door: door ? {
      x0: door.x * SCALE,
      x1: (door.x + door.w) * SCALE
    } : null,
    bounds: {
      minX: outer.minX - 0.22,
      maxX: outer.maxX + 0.22,
      minZ: outer.minZ - 0.22,
      maxZ: outer.maxZ + 0.22
    },
    layoutFrontShift: layoutFrontShift()
  };
}

function woodMap() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#c9954e";
  ctx.fillRect(0, 0, 64, 128);
  for (let x = 0; x < 64; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? "rgba(90, 52, 18, 0.28)" : "rgba(255, 236, 200, 0.14)";
    ctx.fillRect(x, 0, 2, 128);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  return map;
}

function tileMap(width, depth) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#8e908c";
  ctx.fillRect(0, 0, 256, 256);
  const cell = 128;
  let seed = 19;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const shade = 176 + ((row + col) % 2) * 10;
      ctx.fillStyle = "rgb(" + shade + "," + (shade + 1) + "," + (shade - 2) + ")";
      ctx.fillRect(col * cell + 4, row * cell + 4, cell - 8, cell - 8);
      for (let n = 0; n < 18; n++) {
        const g = 150 + Math.floor(rand() * 40);
        ctx.fillStyle = "rgba(" + g + "," + g + "," + g + ",0.35)";
        ctx.fillRect(col * cell + 8 + rand() * (cell - 20), row * cell + 8 + rand() * (cell - 20), 2, 2);
      }
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  const tile = 0.305 * 2;
  map.repeat.set(width / tile, depth / tile);
  return map;
}

function poolMap() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  glow.addColorStop(0, "rgba(255,255,255,0.9)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function materialsFor(cfg) {
  const woodTexture = woodMap();
  const floorWidth = cfg.outer.maxX - cfg.outer.minX;
  const floorDepth = cfg.outer.maxZ - cfg.outer.minZ;
  const tiles = tileMap(floorWidth, floorDepth);
  const glow = poolMap();
  const made = {
    floor: new MeshStandardMaterial({
      color: 0xd5d6d2,
      map: tiles,
      roughness: 0.38,
      metalness: 0.05,
      envMapIntensity: 0.22
    }),
    wood: new MeshStandardMaterial({
      color: 0xffffff,
      map: woodTexture,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.08
    }),
    blue: new MeshStandardMaterial({
      color: 0x1a6ec2,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.06
    }),
    trim: new MeshStandardMaterial({
      color: 0xf7f4ee,
      roughness: 0.45,
      metalness: 0.02,
      envMapIntensity: 0.08
    }),
    frame: new MeshStandardMaterial({
      color: 0x1a242c,
      roughness: 0.4,
      metalness: 0.2,
      envMapIntensity: 0.2
    }),
    glass: new MeshStandardMaterial({
      color: 0x9ec4d8,
      roughness: 0.08,
      metalness: 0.55,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: DoubleSide,
      envMapIntensity: 0.7
    }),
    counter: new MeshStandardMaterial({
      color: 0xf4f1ea,
      roughness: 0.34,
      metalness: 0.04,
      envMapIntensity: 0.15
    }),
    warm: new MeshBasicMaterial({
      color: 0xffc98a,
      map: glow,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      toneMapped: false
    }),
    cool: new MeshBasicMaterial({
      color: 0xb7d7ee,
      map: glow,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      toneMapped: false
    }),
    woodTexture,
    tiles,
    glow
  };
  return made;
}

function blankWall(nx, nz) {
  return { nx, nz, wood: [], blue: [], trim: [], frame: [], group: new Group() };
}

function pushBox(list, x, y, z, w, h, d) {
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return;
  list.push({ x, y, z, w, h, d });
}

function addCourse(wall, x, z, w, d, height, wainscot) {
  const woodH = Math.min(wainscot, height - TRIM);
  pushBox(wall.wood, x, woodH / 2, z, w, woodH, d);
  const blueH = Math.max(0.02, height - woodH - TRIM);
  pushBox(wall.blue, x, woodH + blueH / 2, z, w, blueH, d);
  pushBox(wall.trim, x, height - TRIM / 2, z, w, TRIM, d);
  // White chair rail where the wood meets the blue paint.
  if (height > woodH + TRIM * 2) pushBox(wall.trim, x, woodH + 0.015, z, w + (w > d ? 0 : 0.03), 0.03, d + (w > d ? 0.03 : 0));
}

function commitCourses(wall, mats) {
  const specs = [
    ["wood", mats.wood],
    ["blue", mats.blue],
    ["trim", mats.trim],
    ["frame", mats.frame]
  ];
  specs.forEach(([keyName, material]) => {
    const list = wall[keyName];
    if (!list.length) return;
    const mesh = createInstances(unitBox, material, list.length);
    list.forEach((box, index) => {
      setInstance(mesh, index, pos.set(box.x, box.y, box.z), identity, scl.set(box.w, box.h, box.d));
    });
    flush(mesh);
    wall.group.add(mesh);
  });
}

function addPool(scene, material, x, z, rx, rz) {
  const mesh = new Mesh(unitCircle, material);
  mesh.quaternion.copy(flat);
  mesh.position.set(x, 0.015, z);
  mesh.scale.set(rx, rz, 1);
  scene.add(mesh);
  return mesh;
}

function addCounterTops(scene, material) {
  const item = (window.FIXTURES || []).find((entry) => entry.kind === "counter");
  if (!item) return [];
  const height = 0.94;
  const thick = 0.035;
  const right = item.x + item.shortW;
  const longLeft = right - item.longW;
  const bend = item.y + item.longH - item.shortH;
  const shortW = longLeft - item.x;
  const geos = [];
  const tops = [
    {
      x: (longLeft + item.longW / 2) * SCALE,
      z: (item.y + item.longH / 2) * SCALE,
      w: item.longW * SCALE + 0.04,
      d: item.longH * SCALE + 0.04
    },
    {
      x: (item.x + COUNTER_NOTCH + (shortW - COUNTER_NOTCH) / 2) * SCALE,
      z: (bend + item.shortH / 2) * SCALE,
      w: (shortW - COUNTER_NOTCH) * SCALE + 0.04,
      d: item.shortH * SCALE + 0.04
    }
  ];
  return tops.map((top) => {
    const geo = new BoxGeometry(top.w, thick, top.d);
    geos.push(geo);
    const mesh = new Mesh(geo, material);
    mesh.position.set(top.x, height, top.z);
    scene.add(mesh);
    return mesh;
  }).concat(geos);
}

export function addRoom(scene, options) {
  const cfg = roomConfig();
  const mats = materialsFor(cfg);
  const owned = [];
  const floorW = cfg.outer.maxX - cfg.outer.minX;
  const floorD = cfg.outer.maxZ - cfg.outer.minZ;
  const floor = new Mesh(new PlaneGeometry(floorW, floorD), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((cfg.outer.minX + cfg.outer.maxX) / 2, 0, (cfg.outer.minZ + cfg.outer.maxZ) / 2);
  scene.add(floor);
  owned.push(floor);

  const thick = cfg.thickness;
  const back = blankWall(0, -1);
  const left = blankWall(-1, 0);
  const right = blankWall(1, 0);
  const front = blankWall(0, 1);
  const midX = (cfg.outer.minX + cfg.outer.maxX) / 2;
  const sideZ0 = cfg.outer.minZ + thick;
  const sideZ1 = cfg.outer.maxZ - thick;
  const sideSpan = sideZ1 - sideZ0;

  addCourse(
    back,
    midX,
    cfg.outer.minZ + thick / 2,
    floorW,
    thick,
    cfg.sideHeight,
    cfg.wainscot
  );
  addCourse(
    left,
    cfg.outer.minX + thick / 2,
    (sideZ0 + sideZ1) / 2,
    thick,
    sideSpan,
    cfg.sideHeight,
    cfg.wainscot
  );
  addCourse(
    right,
    cfg.outer.maxX - thick / 2,
    (sideZ0 + sideZ1) / 2,
    thick,
    sideSpan,
    cfg.sideHeight,
    cfg.wainscot
  );

  const wallZ = cfg.inner.maxZ + thick / 2;
  const windows = cfg.windows;
  const door = cfg.door;
  const cuts = [];
  if (door) cuts.push([door.x0, door.x1]);
  if (windows) cuts.push([windows.x0, windows.x1]);
  cuts.sort((a, b) => a[0] - b[0]);
  let cursor = cfg.outer.minX;
  cuts.forEach((span) => {
    const from = Math.max(cursor, cfg.outer.minX);
    const to = Math.min(span[0], cfg.outer.maxX);
    if (to - from > 0.02) {
      addCourse(front, (from + to) / 2, wallZ, to - from, thick, cfg.frontHeight, cfg.wainscot);
    }
    cursor = Math.max(cursor, span[1]);
  });
  if (cfg.outer.maxX - cursor > 0.02) {
    addCourse(front, (cursor + cfg.outer.maxX) / 2, wallZ, cfg.outer.maxX - cursor, thick, cfg.frontHeight, cfg.wainscot);
  }

  if (windows) {
    const glassH = cfg.glassTop - cfg.sill;
    const span = windows.x1 - windows.x0;
    const midX = (windows.x0 + windows.x1) / 2;
    const woodH = cfg.sill - 0.04;
    pushBox(front.wood, midX, woodH / 2, wallZ, span, woodH, thick);
    // Black ledge under the glass, sticking out a little into the room.
    pushBox(front.frame, midX, cfg.sill - 0.02, wallZ - 0.05, span, 0.04, thick + 0.1);
    // Blue banner wall above the glass, with a white cap.
    const bannerH = cfg.frontHeight - cfg.glassTop - TRIM;
    pushBox(front.blue, midX, cfg.glassTop + bannerH / 2, wallZ, span, bannerH, thick);
    pushBox(front.trim, midX, cfg.frontHeight - TRIM / 2, wallZ, span, TRIM, thick);
    cfg.panes.forEach((pane) => {
      const glassW = pane.x1 - pane.x0;
      const glass = new Mesh(new PlaneGeometry(glassW, glassH), mats.glass);
      glass.position.set((pane.x0 + pane.x1) / 2, cfg.sill + glassH / 2, wallZ);
      front.group.add(glass);
      owned.push(glass);
      [pane.x0, pane.x1].forEach((edge) => {
        pushBox(front.trim, edge, (cfg.sill + cfg.glassTop) / 2, wallZ, 0.05, glassH, thick);
      });
      pushBox(front.trim, (pane.x0 + pane.x1) / 2, cfg.glassTop + 0.02, wallZ, glassW, 0.05, thick);
    });
    // Piers between the windows: thin mullion, then the wide white pier.
    for (let i = 0; i < cfg.panes.length - 1; i++) {
      const gapX0 = cfg.panes[i].x1;
      const gapX1 = cfg.panes[i + 1].x0;
      const wide = gapX1 - gapX0 > 0.3;
      pushBox(front.trim, (gapX0 + gapX1) / 2, (cfg.glassTop - cfg.sill) / 2 + cfg.sill, wallZ, gapX1 - gapX0, cfg.glassTop - cfg.sill, wide ? thick : thick * 0.7);
    }
  }

  if (door) {
    const doorW = door.x1 - door.x0;
    const doorH = 2.1;
    const header = cfg.frontHeight - TRIM - doorH;
    pushBox(front.blue, (door.x0 + door.x1) / 2, doorH + header / 2, wallZ, doorW, header, thick);
    pushBox(front.trim, (door.x0 + door.x1) / 2, cfg.frontHeight - TRIM / 2, wallZ, doorW, TRIM, thick);
    const cx = (door.x0 + door.x1) / 2;
    const stile = 0.07;
    pushBox(front.frame, door.x0 + stile / 2, doorH / 2, wallZ, stile, doorH, 0.05);
    pushBox(front.frame, door.x1 - stile / 2, doorH / 2, wallZ, stile, doorH, 0.05);
    pushBox(front.frame, cx, stile / 2, wallZ, doorW, stile, 0.05);
    pushBox(front.frame, cx, doorH - stile / 2, wallZ, doorW, stile, 0.05);
    pushBox(front.frame, cx, doorH * 0.4, wallZ, doorW - stile * 2, 0.05, 0.05);
    const lite = new Mesh(new PlaneGeometry(doorW - stile * 2, doorH * 0.5), mats.glass);
    lite.position.set(cx, doorH * 0.68, wallZ);
    front.group.add(lite);
    owned.push(lite);
  }

  [back, left, right, front].forEach((wall) => {
    commitCourses(wall, mats);
    scene.add(wall.group);
  });

  const cx = (cfg.inner.minX + cfg.inner.maxX) / 2;
  const poolMode = options && options.pools ? options.pools : "all";
  const pools = [];
  if (poolMode !== "none") {
    pools.push(addPool(scene, mats.warm, cx, cfg.inner.maxZ - 2.4, 1.7, 1.7));
    pools.push(addPool(scene, mats.cool, cx + 0.6, cfg.inner.maxZ - 0.55, 3.1, 0.7));
    if (poolMode === "all") {
      pools.push(addPool(scene, mats.warm, cx, cfg.inner.minZ + 2.1, 1.7, 1.7));
      pools.push(addPool(scene, mats.warm, cx - 0.4, (cfg.inner.minZ + cfg.inner.maxZ) / 2, 1.8, 1.8));
    }
  }
  const tops = addCounterTops(scene, mats.counter);

  function update(camera) {
    const centerX = (cfg.inner.minX + cfg.inner.maxX) / 2;
    const centerZ = (cfg.inner.minZ + cfg.inner.maxZ) / 2;
    const dx = camera.position.x - centerX;
    const dz = camera.position.z - centerZ;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist;
    const nz = dz / dist;
    const tilt = dist / (dist + Math.max(0.2, camera.position.y));
    const tiltGate = Math.max(0, Math.min(1, (tilt - 0.2) / 0.22));
    [back, left, right, front].forEach((wall) => {
      const face = wall.nx * nx + wall.nz * nz;
      const drop = Math.max(0, Math.min(1, (face - 0.22) / 0.58)) * tiltGate;
      wall.group.scale.y = 1 - drop * 0.94;
    });
  }

  return {
    config: cfg,
    walls: { back: back.group, left: left.group, right: right.group, front: front.group },
    update,
    dispose() {
      owned.forEach((mesh) => {
        if (mesh.geometry && mesh.geometry !== unitCircle) mesh.geometry.dispose();
      });
      tops.forEach((item) => {
        if (item.geometry) item.geometry.dispose();
      });
      Object.keys(mats).forEach((keyName) => {
        const value = mats[keyName];
        if (value && value.dispose) value.dispose();
      });
    }
  };
}

export function addLayoutOverlay(scene, machines) {
  const rects = machines.map((machine) => ({
    x0: machine.x * SCALE,
    x1: (machine.x + machine.w) * SCALE,
    z0: machine.y * SCALE,
    z1: (machine.y + machine.h) * SCALE
  }));
  const cfg = roomConfig();
  rects.push(
    { x0: cfg.inner.minX, x1: cfg.inner.maxX, z0: cfg.inner.minZ, z1: cfg.inner.maxZ },
    { x0: cfg.outer.minX, x1: cfg.outer.maxX, z0: cfg.outer.minZ, z1: cfg.outer.maxZ }
  );
  const bars = [];
  const y = 1.92;
  const t = 0.045;
  rects.forEach((rect) => {
    const midX = (rect.x0 + rect.x1) / 2;
    const midZ = (rect.z0 + rect.z1) / 2;
    const spanX = Math.max(0.04, rect.x1 - rect.x0);
    const spanZ = Math.max(0.04, rect.z1 - rect.z0);
    bars.push([midX, y, rect.z0, spanX, 0.01, t]);
    bars.push([midX, y, rect.z1, spanX, 0.01, t]);
    bars.push([rect.x0, y, midZ, t, 0.01, spanZ]);
    bars.push([rect.x1, y, midZ, t, 0.01, spanZ]);
  });
  const material = new MeshBasicMaterial({
    color: 0xf2c14e,
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
    depthTest: false,
    depthWrite: false
  });
  const mesh = createInstances(unitBox, material, bars.length);
  mesh.renderOrder = 8;
  bars.forEach((bar, index) => {
    setInstance(mesh, index, pos.set(bar[0], bar[1], bar[2]), identity, scl.set(bar[3], bar[4], bar[5]));
  });
  flush(mesh);
  mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    setVisible(show) {
      mesh.visible = !!show;
    },
    dispose() {
      material.dispose();
    }
  };
}
