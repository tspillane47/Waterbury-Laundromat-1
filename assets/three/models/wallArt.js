import {
  Group,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  CylinderGeometry,
  TorusGeometry,
  CanvasTexture,
  SRGBColorSpace,
  MeshStandardMaterial,
  MeshBasicMaterial,
  DoubleSide
} from "../../vendor/three.min.js";
import { SCALE } from "../storeMath.js";

function canvasTex(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function std(color, rough, metal) {
  return new MeshStandardMaterial({ color, roughness: rough, metalness: metal || 0 });
}

function box(parent, material, x, y, z, w, h, d) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(" ");
  let line = "";
  words.forEach((word) => {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineH;
    } else {
      line = test;
    }
  });
  ctx.fillText(line, x, y);
  return y;
}

const SIGNS = [
  ["Do not leave your laundry unattended.", "Attendant reserves the right to inspect machines when work is stopped."],
  ["We are not responsible for lost, stolen or damaged articles.", "Please check all pockets before washing."],
  ["For the safety of your children, we ask that you please keep them off of the folding tables.", "Thank you."],
  ["Please supervise your children.", "Do not let children play in or around the machines."]
];

function signMaterial(index) {
  const map = canvasTex(256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#cfe4f6";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#7fb0dc";
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
    ctx.fillStyle = "#12467f";
    ctx.textAlign = "left";
    ctx.font = "700 24px Arial, Helvetica, sans-serif";
    const end = wrapText(ctx, SIGNS[index][0], 14, 34, w - 28, 27);
    ctx.fillStyle = "#4f7fae";
    ctx.font = "400 15px Arial, Helvetica, sans-serif";
    wrapText(ctx, SIGNS[index][1], 14, end + 30, w - 28, 18);
  });
  return new MeshStandardMaterial({ roughness: 0.5, map });
}

function shadeMaterial() {
  const map = canvasTex(128, 256, (ctx, w, h) => {
    // Dark night glass above, with the blind pulled most of the way down.
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.3);
    sky.addColorStop(0, "#0d1a30");
    sky.addColorStop(1, "#1d3454");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const top = Math.round(h * 0.26);
    ctx.fillStyle = "#d9dfe3";
    ctx.fillRect(0, top, w, h - top);
    for (let y = top + 4; y < h - 14; y += 9) {
      ctx.fillStyle = "#b5bec5";
      ctx.fillRect(0, y + 6, w, 2);
      ctx.fillStyle = "#f4f6f7";
      ctx.fillRect(0, y, w, 3);
    }
    ctx.fillStyle = "#a3acb3";
    ctx.fillRect(0, h - 12, w, 12);
    ctx.fillStyle = "#8c959c";
    ctx.fillRect(w / 2 - 4, h - 26, 8, 20);
    ctx.fillStyle = "#c9d0d5";
    ctx.fillRect(0, top - 5, w, 5);
  });
  return new MeshStandardMaterial({ roughness: 0.8, map });
}

function addClock(group, x, y, z) {
  const face = new Mesh(new CylinderGeometry(0.17, 0.17, 0.03, 28), new MeshStandardMaterial({
    roughness: 0.4,
    map: canvasTex(128, 128, (ctx, w) => {
      ctx.fillStyle = "#fdfdfb";
      ctx.fillRect(0, 0, w, w);
      ctx.fillStyle = "#1a1a1a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 14px Georgia, serif";
      for (let i = 1; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillText(String(i), 64 + Math.sin(a) * 48, 64 - Math.cos(a) * 48);
      }
    })
  }));
  face.rotation.x = Math.PI / 2;
  face.position.set(x, y, z + 0.015);
  group.add(face);
  // The canvas sits on the top cap, so lay the printed face toward the room.
  face.rotation.y = 0;
  const rim = new Mesh(new TorusGeometry(0.17, 0.012, 8, 32), std(0xd9dde0, 0.3, 0.7));
  rim.position.set(x, y, z + 0.03);
  group.add(rim);
  const black = std(0x15171a, 0.5, 0.1);
  box(group, black, x - 0.005, y + 0.04, z + 0.036, 0.008, 0.09, 0.004).rotation.z = 0.5;
  box(group, black, x, y + 0.02, z + 0.04, 0.006, 0.12, 0.004).rotation.z = -0.9;
}

// Back wall: full height white office door with a sign, four light blue notices,
// a white window with shades, and the round wall clock.
export function addBackWallDecor(group, cfg, fixtures) {
  const zWall = cfg.inner.minZ;
  const trimWhite = std(0xf6f4ee, 0.45, 0.02);
  const doorWhite = std(0xfbfaf6, 0.5, 0.02);
  const black = std(0x15171a, 0.45, 0.3);
  const chrome = std(0xdfe6ea, 0.2, 1);
  const office = fixtures.find((item) => item.id === "office");
  const cx = office ? (office.x + office.w / 2) * SCALE : 3.68;
  const doorH = 2.0;
  // Frame, slab, handle and sign.
  box(group, trimWhite, cx, (doorH + 0.08) / 2, zWall + 0.03, 1.1, doorH + 0.08, 0.05);
  box(group, doorWhite, cx, doorH / 2, zWall + 0.062, 0.9, doorH, 0.04);
  box(group, std(0xe3e2dc, 0.6, 0), cx, doorH / 2, zWall + 0.084, 0.8, doorH - 0.12, 0.006);
  box(group, black, cx + 0.34, 1.0, zWall + 0.1, 0.03, 0.12, 0.03);
  const lever = box(group, black, cx + 0.29, 1.03, zWall + 0.115, 0.13, 0.025, 0.025);
  lever.rotation.z = 0.0;
  box(group, chrome, cx + 0.34, 1.12, zWall + 0.095, 0.05, 0.05, 0.03);
  const note = new Mesh(new PlaneGeometry(0.17, 0.22), new MeshStandardMaterial({
    roughness: 0.6,
    map: canvasTex(128, 168, (ctx, w, h) => {
      ctx.fillStyle = "#fbfbf8";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#7a2418";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = "#7a2418";
      ctx.fillRect(10, 12, w - 20, 24);
      ctx.fillStyle = "#222";
      for (let i = 0; i < 9; i++) ctx.fillRect(14, 52 + i * 12, w - 28 - ((i * 17) % 30), 4);
    })
  }));
  note.position.set(cx - 0.06, 1.48, zWall + 0.089);
  group.add(note);
  // Four light blue notices, evenly spaced in one row above the door and the first
  // window, sitting between the window tops and the white cap on the wall.
  const wx0 = cx + 0.86;
  const ww = 1.46;
  const rowLeft = cx - 0.3;
  const rowRight = wx0 + ww + 0.12;
  const pitch = (rowRight - rowLeft) / 4;
  for (let i = 0; i < 4; i++) {
    const plate = new Mesh(new PlaneGeometry(0.4, 0.25), signMaterial(i));
    plate.position.set(rowLeft + pitch * (i + 0.5), 2.2, zWall + 0.006);
    group.add(plate);
  }
  // White window with two shaded panes, to the right of the door.
  const wy0 = 1.22;
  const wh = 0.74;
  const shade = shadeMaterial();
  const addWindow = (x0, w, panes) => {
    const wcx = x0 + w / 2;
    const wcy = wy0 + wh / 2;
    const f = 0.06;
    box(group, trimWhite, wcx, wy0 + f / 2, zWall + 0.035, w + 0.1, f, 0.06);
    box(group, trimWhite, wcx, wy0 + wh - f / 2, zWall + 0.035, w + 0.1, f, 0.06);
    box(group, trimWhite, x0 + f / 2 - 0.02, wcy, zWall + 0.035, f, wh, 0.06);
    box(group, trimWhite, x0 + w - f / 2 + 0.02, wcy, zWall + 0.035, f, wh, 0.06);
    box(group, trimWhite, wcx, wy0 - 0.02, zWall + 0.07, w + 0.14, 0.035, 0.1);
    const paneW = (w - 0.05 * (panes - 1)) / panes - f + 0.02;
    for (let k = 0; k < panes; k++) {
      const px = x0 + (w / panes) * (k + 0.5);
      if (k > 0) box(group, trimWhite, x0 + (w / panes) * k, wcy, zWall + 0.035, 0.05, wh, 0.06);
      const pane = new Mesh(new PlaneGeometry(paneW, wh - f * 2), shade);
      pane.position.set(px, wcy, zWall + 0.022);
      group.add(pane);
    }
  };
  addWindow(wx0, ww, 2);
  // A second, narrower window further along the blue space, before the fan.
  addWindow(wx0 + ww + 0.4, 0.85, 1);
  // Round wall clock between the soap center and the change machine.
  const soap = fixtures.find((item) => item.id === "soap");
  const change = fixtures.find((item) => item.id === "change");
  const clockX = soap && change ? ((soap.x + soap.w + change.x) / 2) * SCALE : 1.83;
  addClock(group, clockX, 2.05, zWall);
}

function bubble(ctx, x, y, r) {
  ctx.lineWidth = Math.max(2.5, r * 0.13);
  ctx.strokeStyle = "rgba(240,248,255,0.92)";
  ctx.fillStyle = "rgba(190,220,255,0.14)";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.68, Math.PI * 1.05, Math.PI * 1.7);
  ctx.stroke();
}

function wave(ctx, x, y, s) {
  ctx.strokeStyle = "rgba(240,248,255,0.9)";
  ctx.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    ctx.lineWidth = 5 - k;
    ctx.beginPath();
    ctx.arc(x, y, s * (1 - k * 0.2), Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x + s * 0.55, y - s * 0.1, s * 0.34, Math.PI * 0.2, Math.PI * 1.5);
  ctx.stroke();
}

// Painted bubbles and a wave crest, white on transparent so the wall blue shows through.
function bubbleTexture(seed, w, h) {
  const rand = seeded(seed);
  return canvasTex(w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    wave(ctx, w * (0.3 + rand() * 0.2), h * 0.82, h * 0.2);
    wave(ctx, w * (0.62 + rand() * 0.15), h * 0.88, h * 0.14);
    for (let i = 0; i < 16; i++) {
      const up = rand();
      const r = (6 + rand() * 0.07 * h) * (1.1 - up * 0.6);
      bubble(ctx, w * (0.1 + rand() * 0.8), h * (0.8 - up * 0.72), r);
    }
  });
}

function drawGarment(ctx, type, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(235,245,255,0.92)";
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, "rgba(140,170,215,0.85)");
  grad.addColorStop(1, "rgba(70,105,165,0.8)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (type === "shirt") {
    ctx.moveTo(-s * 0.18, 0); ctx.lineTo(-s * 0.5, s * 0.2); ctx.lineTo(-s * 0.4, s * 0.38);
    ctx.lineTo(-s * 0.26, s * 0.3); ctx.lineTo(-s * 0.26, s * 0.95); ctx.lineTo(s * 0.26, s * 0.95);
    ctx.lineTo(s * 0.26, s * 0.3); ctx.lineTo(s * 0.4, s * 0.38); ctx.lineTo(s * 0.5, s * 0.2);
    ctx.lineTo(s * 0.18, 0);
  } else if (type === "pants") {
    ctx.moveTo(-s * 0.22, 0); ctx.lineTo(s * 0.22, 0); ctx.lineTo(s * 0.24, s * 1.0);
    ctx.lineTo(s * 0.04, s * 1.0); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.04, s * 1.0);
    ctx.lineTo(-s * 0.24, s * 1.0);
  } else {
    ctx.moveTo(-s * 0.34, 0); ctx.lineTo(s * 0.34, 0); ctx.lineTo(s * 0.32, s * 0.85);
    ctx.lineTo(-s * 0.32, s * 0.85);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, s * 0.12); ctx.lineTo(-s * 0.1, s * 0.7);
  ctx.moveTo(s * 0.1, s * 0.14); ctx.lineTo(s * 0.14, s * 0.62);
  ctx.stroke();
  // Water drips.
  ctx.fillStyle = "rgba(235,245,255,0.9)";
  [[-0.12, 1.0], [0.1, 1.02]].forEach((d) => {
    ctx.beginPath();
    ctx.arc(s * d[0], s * (d[1] + 0.1), 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// The painted clothesline mural on the left wall above the counter.
function clotheslineTexture() {
  return canvasTex(1536, 420, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const sag = (t) => 40 + Math.sin(t * Math.PI) * 70 + t * 80;
    ctx.strokeStyle = "rgba(240,248,255,0.95)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      if (i === 0) ctx.moveTo(t * w, sag(t));
      else ctx.lineTo(t * w, sag(t));
    }
    ctx.stroke();
    // Bow at the left end.
    ctx.beginPath();
    ctx.moveTo(20, sag(0.01)); ctx.quadraticCurveTo(0, 6, 54, 12);
    ctx.moveTo(20, sag(0.01)); ctx.quadraticCurveTo(70, 8, 78, 44);
    ctx.stroke();
    const items = [["pants", 0.12, 1.5], ["shirt", 0.26, 1.2], ["towel", 0.38, 1.1], ["shirt", 0.5, 1.25], ["pants", 0.63, 1.3], ["towel", 0.76, 1.15], ["shirt", 0.88, 1.25]];
    items.forEach((it) => drawGarment(ctx, it[0], it[1] * w, sag(it[1]) + 4, 170 * (it[2] / 1.3)));
  });
}

function addMural(group, texture, w, h, x, y, z, rotY) {
  const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    opacity: 0.95
  }));
  mesh.rotation.y = rotY;
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

// Painted bubbles and the clothesline on the walls, like the real store.
export function addWallMurals(walls, cfg) {
  const lx = cfg.inner.minX + 0.006;
  const rx = cfg.inner.maxX - 0.006;
  const bz = cfg.inner.minZ + 0.006;
  // Left wall (faces +x): clothesline over the counter, bubbles by the AC and the door end.
  addMural(walls.left, clotheslineTexture(), 2.5, 0.68, lx, 1.8, 3.2, Math.PI / 2);
  addMural(walls.left, bubbleTexture(11, 512, 400), 1.6, 1.25, lx, 1.72, 7.15, Math.PI / 2);
  addMural(walls.left, bubbleTexture(23, 512, 400), 1.4, 1.1, lx, 1.62, 5.4, Math.PI / 2);
  addMural(walls.left, bubbleTexture(37, 512, 360), 1.2, 0.86, lx, 1.62, 10.5, Math.PI / 2);
  // Right wall (faces -x): near the front corner, above the machines.
  addMural(walls.right, bubbleTexture(41, 512, 400), 1.5, 1.1, rx, 1.9, 10.5, -Math.PI / 2);
  // Back wall (faces +z): over the soap center end and by the right corner.
  addMural(walls.back, bubbleTexture(53, 512, 400), 1.5, 1.05, cfg.inner.minX + 0.9, 2.0, bz, 0);
  addMural(walls.back, bubbleTexture(67, 512, 400), 1.5, 1.05, cfg.inner.maxX - 1.1, 1.95, bz, 0);
}
